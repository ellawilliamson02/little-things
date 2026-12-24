import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { makeServer } from "../scripts/social-mcp.mjs";
import { checkRequest, clientFor, resource } from "../scripts/social-auth.mjs";
import assert from "node:assert/strict";
const [a, b] = InMemoryTransport.createLinkedPair();
const server = makeServer({
  query: async (sql) => {
    assert.match(sql, /^select studio_private.social_context/);
    return {
      rows: [
        {
          result: {
            history: [],
            calendar: [],
            notes: [],
            observations: [],
            status: [],
          },
        },
      ],
    };
  },
});
const c = new Client({ name: "test", version: "1" });
await Promise.all([server.connect(a), c.connect(b)]);
const { tools } = await c.listTools();
assert.deepEqual(tools.map((t) => t.name).sort(), [
  "match_post",
  "propose_idea",
  "read_social",
  "record_social",
  "save_learning",
]);
assert.equal(tools.filter((x) => x.annotations.readOnlyHint).length, 1);
const read = await c.callTool({
  name: "read_social",
  arguments: { since: "2026-12-01" },
});
assert.equal(JSON.parse(read.content[0].text).counts.notes, 0);
for (const [name, args] of [
  ["read_social", { since: "2026-12-01", sql: "invalid" }],
  ["record_social", { brand: "wrong" }],
  ["save_learning", { topic: "context" }],
  ["match_post", {}],
  ["propose_idea", {}],
]) {
  assert.equal((await c.callTool({ name, arguments: args })).isError, true);
}
const redirect_uri = "https://chatgpt.com/connector/oauth/test";
const auth = {
  redirect_uri,
  client_id: clientFor(redirect_uri),
  scope: "social",
  resource,
  response_type: "code",
  state: "test",
  code_challenge_method: "S256",
  code_challenge: "a".repeat(43),
};
checkRequest(auth);
for (const v of [
  { resource: "https://example.org" },
  { client_id: "foo" },
  { redirect_uri: "https://example.org" },
  { code_challenge_method: "plain" },
])
  assert.throws(() => checkRequest({ ...auth, ...v }));
await c.close();
console.log(
  "Verified discovery of five tools, read, validation, redirect and PKCE requirements",
);
