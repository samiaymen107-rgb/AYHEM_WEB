import http from "node:http";
import { randomUUID } from "node:crypto";
import { createAyhemNonprodBff } from "./nonprod-bff.js";
if (process.env.AYHEM_ENVIRONMENT !== "non-production") throw new Error("non_production_environment_required");
const handler = createAyhemNonprodBff({
  linkUrl: process.env.AYHEM_LINK_URL,
  linkToken: process.env.AYHEM_WEB_LINK_TOKEN,
  clientToken: process.env.AYHEM_WEB_TEST_CLIENT_TOKEN
});
const port = Number(process.env.PORT || 10000);
const server = http.createServer((req, res) => void handler(req, res));
server.listen(port, "0.0.0.0", () => {
  if (process.env.AYHEM_RUN_E2E_SELF_TEST !== "true") return;
  const traceId = `web-e2e-${randomUUID()}`;
  const base = `http://127.0.0.1:${port}`;
  const run = async () => {
    const memoryResponse = await fetch(`${base}/api/v1/memory/records`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.AYHEM_WEB_TEST_CLIENT_TOKEN}`,
        "content-type": "application/json",
        "idempotency-key": "ayhem-web-e2e-memory-v1",
        "x-trace-id": traceId
      },
      body: JSON.stringify({
        record_type: "fact.synthetic",
        source: { kind: "system", reference: "ayhem:web-e2e-selftest-v1" },
        payload: {
          evidence: [{ class: "sourced", reference: "fixture:web-e2e", statement: "Synthetic cross-service evidence for AYHEM integration test" }],
          uncertainty: "synthetic-only"
        }
      }),
      signal: AbortSignal.timeout(55000)
    });
    const memory = await memoryResponse.json();
    if (!memoryResponse.ok || !memory?.record?.record_id) {
      console.error("AYHEM_WEB_E2E_SELFTEST_FAIL", JSON.stringify({ stage: "memory_append", status: memoryResponse.status, code: memory?.code }));
      return;
    }
    const cognitionResponse = await fetch(`${base}/api/v1/cognition/assess-memory`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.AYHEM_WEB_TEST_CLIENT_TOKEN}`,
        "content-type": "application/json",
        "x-trace-id": traceId
      },
      body: JSON.stringify({ record_ids: [memory.record.record_id] }),
      signal: AbortSignal.timeout(55000)
    });
    const cognition = await cognitionResponse.json();
    if (!cognitionResponse.ok) {
      console.error("AYHEM_WEB_E2E_SELFTEST_FAIL", JSON.stringify({ stage: "cognition_memory_assessment", status: cognitionResponse.status, code: cognition?.code }));
      return;
    }
    console.info("AYHEM_WEB_E2E_SELFTEST_PASS", JSON.stringify({
      memoryStatus: memoryResponse.status,
      cognitionStatus: cognitionResponse.status,
      recordId: memory.record.record_id,
      evidenceBasis: cognition?.assessment?.evidence_basis ?? "not_returned",
      traceId
    }));
  };
  void run().catch(error => console.error("AYHEM_WEB_E2E_SELFTEST_ERROR", error?.name ?? "Error"));
});
server.on("error", () => process.exit(1));
