import { randomUUID } from "node:crypto";

const SAFE_IDEMPOTENCY = /^[A-Za-z0-9._:-]{8,128}$/;
const SAFE_TRACE = /^[A-Za-z0-9._:-]{16,128}$/;
const SAFE_RECORD_ID = /^[A-Za-z0-9._:-]{1,128}$/;
const MAX_BODY_BYTES = 16 * 1024;

function send(res, status, body) {
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store, max-age=0");
  res.setHeader("x-content-type-options", "nosniff");
  return res.status(status).end(JSON.stringify(body));
}

function bearerToken(value) {
  if (typeof value !== "string" || !value.startsWith("Bearer ")) return "";
  const token = value.slice(7).trim();
  return token.length >= 40 && token.length <= 8192 ? token : "";
}

async function readBody(req) {
  if (req.body !== undefined) {
    const serialized = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
    if (Buffer.byteLength(serialized || "", "utf8") > MAX_BODY_BYTES) {
      throw Object.assign(new Error("payload_too_large"), { status: 413 });
    }
    return typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error("payload_too_large"), { status: 413 });
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export function allowedOperation(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  if (body.operation === "memory.append") {
    const payload = body.payload;
    if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
        payload.record_type !== "fact.synthetic" ||
        payload.source?.kind !== "system" ||
        payload.source?.reference !== "ayhem:web:vercel-preview-e2e-v1" ||
        payload.payload?.uncertainty !== "synthetic-only") return null;
    return { path: "/api/v1/memory/records", method: "POST", body: payload };
  }
  if (body.operation === "cognition.assess-memory") {
    const ids = body.payload?.record_ids;
    if (!Array.isArray(ids) || ids.length !== 1 ||
        typeof ids[0] !== "string" || !SAFE_RECORD_ID.test(ids[0])) return null;
    return { path: "/api/v1/cognition/assess-memory", method: "POST", body: { record_ids: ids } };
  }
  return null;
}

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  if (process.env.VERCEL_ENV !== "preview" ||
      process.env.AYHEM_NONPROD_GATEWAY_ENABLED !== "true") {
    return send(res, 404, { code: "NOT_FOUND" });
  }
  if (req.method !== "POST") {
    res.setHeader("allow", "POST");
    return send(res, 405, { code: "METHOD_NOT_ALLOWED" });
  }

  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin) {
    try {
      if (!host || new URL(origin).host !== host) {
        return send(res, 403, { code: "ORIGIN_NOT_ALLOWED" });
      }
    } catch {
      return send(res, 403, { code: "ORIGIN_NOT_ALLOWED" });
    }
  }

  const accessToken = bearerToken(req.headers.authorization);
  if (!accessToken) return send(res, 401, { code: "AUTHENTICATION_REQUIRED" });

  const supabaseUrl = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const bffUrl = process.env.AYHEM_WEB_BFF_URL;
  const clientToken = process.env.AYHEM_WEB_TEST_CLIENT_TOKEN;
  if (!supabaseUrl || !publishableKey || !bffUrl ||
      typeof clientToken !== "string" || clientToken.length < 32) {
    return send(res, 503, { code: "PREVIEW_GATEWAY_NOT_CONFIGURED" });
  }

  let operation;
  try {
    operation = allowedOperation(await readBody(req));
  } catch (error) {
    return send(res, Number.isInteger(error?.status) ? error.status : 400, { code: "INVALID_REQUEST_BODY" });
  }
  if (!operation) return send(res, 400, { code: "UNSUPPORTED_OR_NON_SYNTHETIC_OPERATION" });

  let authBase;
  let bffBase;
  try {
    authBase = new URL(supabaseUrl);
    bffBase = new URL(bffUrl);
    if (authBase.protocol !== "https:" || bffBase.protocol !== "https:" ||
        authBase.username || authBase.password || bffBase.username || bffBase.password) {
      throw new Error("https_required");
    }
  } catch {
    return send(res, 503, { code: "PREVIEW_GATEWAY_CONFIGURATION_INVALID" });
  }

  try {
    const authResponse = await fetch(new URL("/auth/v1/user", authBase.origin), {
      method: "GET",
      redirect: "manual",
      headers: {
        apikey: publishableKey,
        authorization: `Bearer ${accessToken}`,
        accept: "application/json"
      },
      signal: AbortSignal.timeout(8000)
    });
    if (!authResponse.ok) return send(res, 401, { code: "INVALID_OR_EXPIRED_SESSION" });
    const user = await authResponse.json();
    if (!user || typeof user.id !== "string" || !user.id) {
      return send(res, 401, { code: "INVALID_OR_EXPIRED_SESSION" });
    }

    const incomingKey = req.headers["idempotency-key"];
    const idempotencyKey = typeof incomingKey === "string" && SAFE_IDEMPOTENCY.test(incomingKey)
      ? incomingKey : `vercel-${randomUUID()}`;
    const incomingTrace = req.headers["x-trace-id"];
    const traceId = typeof incomingTrace === "string" && SAFE_TRACE.test(incomingTrace)
      ? incomingTrace : `vercel-${randomUUID()}`;

    const upstream = await fetch(new URL(operation.path, bffBase.origin), {
      method: operation.method,
      redirect: "manual",
      headers: {
        authorization: `Bearer ${clientToken}`,
        "content-type": "application/json",
        accept: "application/json",
        "idempotency-key": idempotencyKey,
        "x-trace-id": traceId
      },
      body: JSON.stringify(operation.body),
      signal: AbortSignal.timeout(52000)
    });
    if (upstream.status >= 300 && upstream.status < 400) {
      return send(res, 502, { code: "UPSTREAM_REDIRECT_BLOCKED" });
    }
    const data = await upstream.json().catch(() => null);
    if (!data || !upstream.ok) {
      console.warn("AYHEM_VERCEL_PREVIEW_GATEWAY_UPSTREAM_ERROR", JSON.stringify({
        status: upstream.status,
        code: typeof data?.code === "string" ? data.code : "UPSTREAM_ERROR"
      }));
      return send(res, upstream.ok ? 502 : upstream.status, {
        code: typeof data?.code === "string" ? data.code : "UPSTREAM_UNAVAILABLE"
      });
    }
    return send(res, upstream.status, data);
  } catch (error) {
    const timeout = error?.name === "TimeoutError" || error?.name === "AbortError";
    console.warn("AYHEM_VERCEL_PREVIEW_GATEWAY_ERROR", JSON.stringify({
      name: typeof error?.name === "string" ? error.name : "Error",
      timeout
    }));
    return send(res, timeout ? 504 : 502, {
      code: timeout ? "GATEWAY_TIMEOUT" : "UPSTREAM_UNAVAILABLE"
    });
  }
}
