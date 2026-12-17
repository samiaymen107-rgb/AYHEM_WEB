import { randomUUID, timingSafeEqual } from "node:crypto";
const SAFE_TRACE = /^[A-Za-z0-9._:-]{16,128}$/;
const SAFE_IDEMPOTENCY = /^[A-Za-z0-9._:-]{8,128}$/;
const SAFE_RECORD_ID = /^[A-Za-z0-9._:-]{1,128}$/;

function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}
function tokenMatches(header, expected) {
  const supplied = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!supplied || supplied.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}
async function readJson(req, maxBytes = 49152) {
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw Object.assign(new Error("payload_too_large"), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("invalid_json"), { status: 400 }); }
}

export function createAyhemNonprodBff({
  linkUrl, linkToken, clientToken, tenantId = "tenant-test", subjectId = "subject-test",
  fetchImpl = globalThis.fetch
} = {}) {
  const base = new URL(linkUrl);
  if (base.protocol !== "https:" || typeof linkToken !== "string" || linkToken.length < 32 ||
      typeof clientToken !== "string" || clientToken.length < 32 ||
      typeof tenantId !== "string" || !tenantId || typeof subjectId !== "string" || !subjectId ||
      typeof fetchImpl !== "function") throw new TypeError("nonprod_bff_configuration_invalid");

  async function forward({ serviceId, path, method, body, traceId, idempotencyKey, credentialContext }) {
    const response = await fetchImpl(new URL("/api/v1/federation/request", base), {
      method: "POST", redirect: "manual",
      headers: {
        authorization: `Bearer ${linkToken}`,
        "content-type": "application/json",
        accept: "application/json",
        "x-trace-id": traceId
      },
      body: JSON.stringify({
        serviceId, path, method, body, traceId, idempotencyKey, credentialContext
      }),
      signal: AbortSignal.timeout(52000)
    });
    if (response.status >= 300 && response.status < 400) throw new Error("link_redirect_blocked");
    const result = await response.json();
    if (!response.ok || !result || !Number.isInteger(result.status) || result.status < 100 || result.status > 599) {
      console.warn("AYHEM_WEB_LINK_UPSTREAM_ERROR", JSON.stringify({
        status: response.status, code: result?.code ?? null,
        upstreamStatus: result?.status ?? null, upstreamCode: result?.data?.code ?? null
      }));
      throw Object.assign(new Error("link_upstream_unavailable"), { status: 502 });
    }
    return result;
  }

  return async function handle(req, res) {
    try {
      const url = new URL(req.url || "/", "http://localhost");
      if (req.method === "GET" && url.pathname === "/healthz") {
        return send(res, 200, { ok: true, service: "AYHEM-WEB", mode: "non-production-bff" });
      }
      if (!tokenMatches(req.headers.authorization, clientToken)) return send(res, 401, { code: "UNAUTHORIZED" });

      const traceHeader = req.headers["x-trace-id"];
      const traceId = typeof traceHeader === "string" && SAFE_TRACE.test(traceHeader)
        ? traceHeader : `web-${randomUUID()}`;
      let serviceId, path, method, body, idempotencyKey, credentialContext;

      if (req.method === "POST" && url.pathname === "/api/v1/memory/records") {
        if (!(req.headers["content-type"] || "").toLowerCase().startsWith("application/json")) {
          return send(res, 415, { code: "UNSUPPORTED_MEDIA_TYPE" });
        }
        idempotencyKey = req.headers["idempotency-key"];
        if (typeof idempotencyKey !== "string" || !SAFE_IDEMPOTENCY.test(idempotencyKey)) {
          return send(res, 400, { code: "IDEMPOTENCY_KEY_REQUIRED" });
        }
        serviceId = "AYHEM-MEMORY"; path = url.pathname; method = "POST";
        body = await readJson(req);
        credentialContext = { serviceId: "AYHEM-WEB", tenantId, subjectId };
      } else if (req.method === "GET" && /^\/api\/v1\/memory\/records\/[A-Za-z0-9._:-]{1,128}$/.test(url.pathname)) {
        const recordId = url.pathname.split("/").pop();
        if (!SAFE_RECORD_ID.test(recordId)) return send(res, 400, { code: "INVALID_RECORD_ID" });
        serviceId = "AYHEM-MEMORY"; path = url.pathname; method = "GET";
        credentialContext = { serviceId: "AYHEM-WEB", tenantId, subjectId };
      } else if (req.method === "POST" &&
          ["/api/v1/cognition/assess-evidence", "/api/v1/cognition/assess-memory"].includes(url.pathname)) {
        if (!(req.headers["content-type"] || "").toLowerCase().startsWith("application/json")) {
          return send(res, 415, { code: "UNSUPPORTED_MEDIA_TYPE" });
        }
        serviceId = "AYHEM-COGNITION"; path = url.pathname; method = "POST";
        body = await readJson(req);
        idempotencyKey = req.headers["idempotency-key"] || `web-${randomUUID()}`;
        if (!SAFE_IDEMPOTENCY.test(idempotencyKey)) return send(res, 400, { code: "INVALID_IDEMPOTENCY_KEY" });
        credentialContext = { serviceId: "AYHEM-WEB" };
      } else {
        return send(res, 404, { code: "NOT_FOUND" });
      }

      const upstream = await forward({ serviceId, path, method, body, traceId, idempotencyKey, credentialContext });
      return send(res, upstream.status, upstream.data);
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 502;
      console.warn("AYHEM_WEB_BFF_ERROR", JSON.stringify({
        status, name: error?.name ?? "Error", message: error?.message ?? "unknown"
      }));
      return send(res, status, { code: status === 502 ? "UPSTREAM_UNAVAILABLE" : "REQUEST_FAILED" });
    }
  };
}
