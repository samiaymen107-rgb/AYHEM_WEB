const test = require("node:test");
const assert = require("node:assert/strict");
const handler = require("../../api/integrations/firecrawl-scrape.js");

function responseMock() {
  return {
    headers: {},
    statusCode: 200,
    body: "",
    setHeader(name, value) { this.headers[name] = value; },
    end(value) { this.body = value; },
    json() { return JSON.parse(this.body); },
  };
}

function request({ method = "POST", headers = {}, body = {} } = {}) {
  return { method, headers: { host: "ayhem.example", ...headers }, body };
}

function setConfig() {
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
  process.env.FIRECRAWL_API_KEY = "fc_test_secret";
}

test("rejects methods other than POST", async () => {
  const res = responseMock();
  await handler(request({ method: "GET" }), res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.json().error, "METHOD_NOT_ALLOWED");
});

test("requires a Supabase bearer session", async () => {
  setConfig();
  const originalFetch = global.fetch;
  let called = false;
  global.fetch = async () => { called = true; throw new Error("unexpected"); };
  try {
    const res = responseMock();
    await handler(request({ body: { url: "https://example.com" } }), res);
    assert.equal(res.statusCode, 401);
    assert.equal(res.json().error, "AUTH_REQUIRED");
    assert.equal(called, false);
  } finally {
    global.fetch = originalFetch;
  }
});

test("blocks cross-origin browser requests", async () => {
  setConfig();
  const res = responseMock();
  await handler(request({
    headers: { origin: "https://attacker.example" },
    body: { url: "https://example.com" },
  }), res);
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().error, "ORIGIN_NOT_ALLOWED");
});

test("rejects private, local, credentialed and non-HTTP URLs before upstream calls", async () => {
  setConfig();
  const originalFetch = global.fetch;
  let called = false;
  global.fetch = async () => { called = true; throw new Error("unexpected"); };
  try {
    for (const url of [
      "file:///etc/passwd",
      "http://localhost/admin",
      "http://127.0.0.1/",
      "http://192.168.1.2/",
      "http://metadata.google.internal/",
      "https://user:pass@example.com/",
    ]) {
      const res = responseMock();
      await handler(request({
        headers: { authorization: "Bearer user-token" },
        body: { url },
      }), res);
      assert.equal(res.statusCode, 400, url);
      assert.equal(res.json().error, "INVALID_URL", url);
    }
    assert.equal(called, false);
  } finally {
    global.fetch = originalFetch;
  }
});

test("validates Supabase session before scraping and returns provenance", async () => {
  setConfig();
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    if (String(url).endsWith("/auth/v1/user")) {
      return { ok: true, status: 200, json: async () => ({ id: "user-1" }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: { markdown: "# Hello\nContent", metadata: { title: "Example" } },
      }),
    };
  };
  try {
    const res = responseMock();
    await handler(request({
      headers: { authorization: "Bearer user-token" },
      body: { url: "https://example.com/article#section" },
    }), res);
    const result = res.json();
    assert.equal(res.statusCode, 200);
    assert.equal(result.ok, true);
    assert.equal(result.data.markdown, "# Hello\nContent");
    assert.equal(result.provenance.source_url, "https://example.com/article");
    assert.equal(result.provenance.verification_status, "unverified");
    assert.ok(Number.isFinite(Date.parse(result.provenance.extracted_at)));
    assert.equal(calls.length, 2);
    assert.match(calls[0].url, /auth\/v1\/user$/);
    assert.equal(calls[1].url, "https://api.firecrawl.dev/v2/scrape");
    assert.equal(calls[1].options.headers.Authorization, "Bearer fc_test_secret");
    assert.deepEqual(JSON.parse(calls[1].options.body), {
      url: "https://example.com/article",
      formats: ["markdown"],
      onlyMainContent: true,
    });
  } finally {
    global.fetch = originalFetch;
  }
});

test("maps Firecrawl rate limiting without leaking upstream response data", async () => {
  setConfig();
  const originalFetch = global.fetch;
  global.fetch = async (url) => {
    if (String(url).endsWith("/auth/v1/user")) {
      return { ok: true, status: 200, json: async () => ({ id: "user-1" }) };
    }
    return { ok: false, status: 429, json: async () => ({ secret: "do-not-return" }) };
  };
  try {
    const res = responseMock();
    await handler(request({
      headers: { authorization: "Bearer user-token" },
      body: { url: "https://example.com" },
    }), res);
    assert.equal(res.statusCode, 429);
    assert.deepEqual(res.json(), { error: "FIRECRAWL_UPSTREAM_ERROR" });
  } finally {
    global.fetch = originalFetch;
  }
});
