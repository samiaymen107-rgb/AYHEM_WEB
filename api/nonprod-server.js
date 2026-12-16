import http from "node:http";
import { createAyhemNonprodBff } from "./nonprod-bff.js";
if (process.env.AYHEM_ENVIRONMENT !== "non-production") throw new Error("non_production_environment_required");
const handler = createAyhemNonprodBff({
  linkUrl: process.env.AYHEM_LINK_URL,
  linkToken: process.env.AYHEM_WEB_LINK_TOKEN,
  clientToken: process.env.AYHEM_WEB_TEST_CLIENT_TOKEN
});
const port = Number(process.env.PORT || 10000);
const server = http.createServer((req, res) => void handler(req, res));
server.listen(port, "0.0.0.0");
server.on("error", () => process.exit(1));
