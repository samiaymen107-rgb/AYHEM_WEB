const test = require("node:test");
const assert = require("node:assert/strict");
const handler = require("../../api/integrations/firecrawl.js");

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
    await handler(request(), res);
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
  await handler(request({ headers: { origin: "https://attacker.example" } }), res);
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().error, "ORIGIN_NOT_ALLOWED");
});

test("rejects invalid query without calling upstream services", async () => {
  setConfig();
  const originalFetch = global.fetch;
  let called = false;
  global.fetch = async () => { called = true; throw new Error("unexpected"); };
  try {
    const res = responseMock();
    await handler(request({ headers: { authorization: "Bearer user-token" }, body: { query: " " } }), res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error, "INVALID_QUERY");
    assert.equal(called, false);
  } finally {
    global.fetch = originalFetch;
  }
});

test("validates the Supabase session before calling Firecrawl", async () => {
  setConfig();
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    if (String(url).endsWith("/auth/v1/user")) {
      return { ok: true, status: 200, json: async () => ({ id: "user-1" }) };
    }
    return { ok: true, status: 200, json: async () => ({ data: [{ title: "result" }] }) };
  };
  try {
    const res = responseMock();
    await handler(request({
      headers: { authorization: "Bearer user-token" },
      body: { query: "AYHEM language detection", limit: 99 },
    }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().ok, true);
    assert.equal(calls.length, 2);
    assert.match(calls[0].url, /auth\/v1\/user$/);
    assert.equal(calls[0].options.headers.Authorization, "Bearer user-token");
    assert.equal(calls[1].url, "https://api.firecrawl.dev/v2/search");
    assert.equal(calls[1].options.headers.Authorization, "Bearer fc_test_secret");
    assert.deepEqual(JSON.parse(calls[1].options.body), { query: "AYHEM language detection", limit: 5 });
  } finally {
    global.fetch = originalFetch;
  }
});
