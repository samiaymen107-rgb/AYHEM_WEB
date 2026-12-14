const MAX_QUERY_LENGTH = 500;
const MAX_RESULTS = 5;

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function parseBody(body) {
  if (body && typeof body === "object") return body;
  if (typeof body !== "string" || body.length > 4096) return null;
  try { return JSON.parse(body); } catch { return null; }
}

function isSameOrigin(req) {
  const origin = req.headers?.origin;
  const host = req.headers?.host;
  if (!origin) return true;
  if (!host) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === String(host).toLowerCase()
      && (parsed.protocol === "https:" || parsed.hostname === "localhost");
  } catch {
    return false;
  }
}

module.exports = async function firecrawlGateway(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return send(res, 405, { error: "METHOD_NOT_ALLOWED" });
  }

  if (!isSameOrigin(req)) {
    return send(res, 403, { error: "ORIGIN_NOT_ALLOWED" });
  }

  const supabaseUrl = String(process.env.SUPABASE_URL || "").trim().replace(/\/$/, "");
  const supabaseKey = String(process.env.SUPABASE_PUBLISHABLE_KEY || "").trim();
  const firecrawlKey = String(process.env.FIRECRAWL_API_KEY || "").trim();
  if (!supabaseUrl || !supabaseKey || !firecrawlKey) {
    return send(res, 503, { error: "INTEGRATION_NOT_CONFIGURED" });
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(supabaseUrl);
    if (parsedUrl.protocol !== "https:") throw new Error("HTTPS_REQUIRED");
  } catch {
    return send(res, 503, { error: "SUPABASE_URL_INVALID" });
  }

  const authorization = String(req.headers?.authorization || "");
  const tokenMatch = authorization.match(/^Bearer\s+([^\s]+)$/i);
  if (!tokenMatch) return send(res, 401, { error: "AUTH_REQUIRED" });

  const body = parseBody(req.body);
  const query = typeof body?.query === "string" ? body.query.trim() : "";
  if (!query || query.length > MAX_QUERY_LENGTH) {
    return send(res, 400, { error: "INVALID_QUERY" });
  }
  const limit = Number.isInteger(body?.limit)
    ? Math.max(1, Math.min(MAX_RESULTS, body.limit))
    : 5;

  try {
    const authResponse = await fetch(parsedUrl.origin + "/auth/v1/user", {
      method: "GET",
      headers: {
        apikey: supabaseKey,
        Authorization: "Bearer " + tokenMatch[1],
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!authResponse.ok) return send(res, 401, { error: "AUTH_INVALID" });

    const firecrawlResponse = await fetch("https://api.firecrawl.dev/v2/search", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + firecrawlKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query, limit }),
      signal: AbortSignal.timeout(20000),
    });
    const result = await firecrawlResponse.json().catch(() => ({}));
    if (!firecrawlResponse.ok) {
      const status = firecrawlResponse.status === 429 ? 429 : 502;
      return send(res, status, { error: "FIRECRAWL_UPSTREAM_ERROR" });
    }
    return send(res, 200, { ok: true, data: result?.data ?? result });
  } catch {
    return send(res, 502, { error: "INTEGRATION_UPSTREAM_UNAVAILABLE" });
  }
};

module.exports.MAX_QUERY_LENGTH = MAX_QUERY_LENGTH;
module.exports.MAX_RESULTS = MAX_RESULTS;
