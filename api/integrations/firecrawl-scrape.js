const MAX_URL_LENGTH = 2048;
const MAX_BODY_LENGTH = 8192;
const MAX_MARKDOWN_LENGTH = 1_000_000;

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function parseBody(body) {
  if (body && typeof body === "object") return body;
  if (typeof body !== "string" || body.length > MAX_BODY_LENGTH) return null;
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

function validatePublicUrl(value) {
  if (typeof value !== "string" || value.length > MAX_URL_LENGTH) return null;
  try {
    const parsed = new URL(value);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    if (parsed.username || parsed.password) return null;
    const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (!hostname || hostname === "localhost"
      || hostname.endsWith(".localhost")
      || hostname.endsWith(".local")
      || hostname.endsWith(".internal")
      || hostname.endsWith(".test")
      || hostname.endsWith(".invalid")) return null;
    // Reject IP-literal targets; only public DNS hostnames are accepted.
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(hostname) || hostname.includes(":")) return null;
    if (!hostname.includes(".") || hostname.startsWith(".") || hostname.endsWith(".")) return null;
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return null;
  }
}

module.exports = async function firecrawlScrapeGateway(req, res) {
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

  let parsedSupabaseUrl;
  try {
    parsedSupabaseUrl = new URL(supabaseUrl);
    if (parsedSupabaseUrl.protocol !== "https:") throw new Error("HTTPS_REQUIRED");
  } catch {
    return send(res, 503, { error: "SUPABASE_URL_INVALID" });
  }

  const authorization = String(req.headers?.authorization || "");
  const tokenMatch = authorization.match(/^Bearer\s+([^\s]+)$/i);
  if (!tokenMatch) return send(res, 401, { error: "AUTH_REQUIRED" });

  const body = parseBody(req.body);
  const sourceUrl = validatePublicUrl(body?.url);
  if (!sourceUrl) return send(res, 400, { error: "INVALID_URL" });

  try {
    const authResponse = await fetch(parsedSupabaseUrl.origin + "/auth/v1/user", {
      method: "GET",
      headers: {
        apikey: supabaseKey,
        Authorization: "Bearer " + tokenMatch[1],
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!authResponse.ok) return send(res, 401, { error: "AUTH_INVALID" });

    const firecrawlResponse = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + firecrawlKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        url: sourceUrl,
        formats: ["markdown"],
        onlyMainContent: true,
      }),
      signal: AbortSignal.timeout(35000),
    });
    const result = await firecrawlResponse.json().catch(() => ({}));
    if (!firecrawlResponse.ok) {
      const status = firecrawlResponse.status === 429 ? 429 : 502;
      return send(res, status, { error: "FIRECRAWL_UPSTREAM_ERROR" });
    }

    const markdown = typeof result?.data?.markdown === "string"
      ? result.data.markdown
      : typeof result?.markdown === "string" ? result.markdown : null;
    if (markdown === null) return send(res, 502, { error: "FIRECRAWL_MARKDOWN_MISSING" });

    return send(res, 200, {
      ok: true,
      data: {
        markdown: markdown.slice(0, MAX_MARKDOWN_LENGTH),
        truncated: markdown.length > MAX_MARKDOWN_LENGTH,
        metadata: result?.data?.metadata ?? result?.metadata ?? {},
      },
      provenance: {
        source_url: sourceUrl,
        extracted_at: new Date().toISOString(),
        verification_status: "unverified",
      },
    });
  } catch {
    return send(res, 502, { error: "INTEGRATION_UPSTREAM_UNAVAILABLE" });
  }
};

module.exports.MAX_URL_LENGTH = MAX_URL_LENGTH;
module.exports.MAX_MARKDOWN_LENGTH = MAX_MARKDOWN_LENGTH;
