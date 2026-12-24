import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { database } from "../../scripts/social-db.mjs";
import { allowed, origin } from "../../scripts/social-auth.mjs";
import { makeServer } from "../../scripts/social-mcp.mjs";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (
    req.headers.origin &&
    ![origin, "https://chatgpt.com"].includes(req.headers.origin)
  )
    return res.status(403).end();
  try {
    if (!(await allowed(database, req.headers.authorization))) {
      res.setHeader(
        "WWW-Authenticate",
        'Bearer resource_metadata="' +
          origin +
          '/.well-known/oauth-protected-resource/api/social/mcp", scope="social"',
      );
      return res.status(401).json({ error: "unauthorized" });
    }
    if (req.method !== "POST") return res.status(405).end();
    if (!req.headers["content-type"]?.startsWith("application/json"))
      return res.status(415).end();
    if (JSON.stringify(req.body ?? null).length > 1600000)
      return res.status(413).end();
    const server = makeServer(database);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on("close", () => void server.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch {
    if (!res.headersSent) res.status(503).json({ error: "unavailable" });
  }
}
