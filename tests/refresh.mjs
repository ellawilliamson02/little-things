import assert from "node:assert/strict";
import { importMetrics } from "../scripts/live-metricool.mjs";
import { socialTools } from "../scripts/social-tools.mjs";
import { refill } from "../scripts/fresh-ideas.mjs";
import { savedIdeas } from "../src/social.js";
import { learnFrom } from "../scripts/learning.mjs";

const a = {
  human: false,
  idea: "a",
  revision: 1,
  body: {
    status: "suggested",
    title: "Colour draft",
    purpose: "Creative taste",
  },
};
const saved = { ...a, human: true, revision: 2, reason: "Saved" };
const skipped = {
  ...saved,
  revision: 3,
  reason: "Skipped",
  body: { ...saved.body, status: "skipped", skip: "Not my style" },
};
const history = [a, saved, skipped];
assert.equal(savedIdeas([skipped, saved, a]).size, 0);
const context = { calendar: [skipped], history };
const learning = learnFrom(context, "2026-12-29");
assert.deepEqual(learning.prefer, []);
assert.deepEqual(learning.avoid, [skipped]);
let writes = [];
const tools = {
  read_social: async () => ({ ...context, learning }),
  propose_idea: async (p) => writes.push(p),
};
const result = await refill(tools, "test", async (url, opts) => {
  const payload = JSON.parse(JSON.parse(opts.body).messages[1].content);
  assert.equal(payload.dislikes[0][0], "Colour draft");
  assert.equal(payload.likes.length, 0);
  return Response.json({
    choices: [
      {
        message: {
          content: JSON.stringify({
            ideas: ["Colour draft", "A", "B", "C"].map((title) => ({
              title,
              concept: "Frame",
              reason: "Test",
              purpose: 1,
            })),
          }),
        },
      },
    ],
  });
});
assert.deepEqual(result, { count: 3, generated: 3 });
assert.deepEqual(
  writes.map((p) => p.draft.title),
  ["A", "B", "C"],
);
assert(writes.every((p) => p.expected === 0 && p.idea !== "a"));
let sync = [],
  bad = false;
const adapter = socialTools({
  async query(sql, args) {
    if (sql.includes("collect")) {
      const [source, succeeded, rows] = args;
      assert.equal(JSON.parse(rows).length, 1);
      sync.push({ source, succeeded });
    }
    return { rows: [{ result: { status: sync } }] };
  },
});
const call = async (name, { metrics, brandId }) => {
  if (name === "getBrandSettings")
    return {
      data: [
        {
          id: 9167084,
          timezone: "America/Los_Angeles",
          networksData: {
            instagramData: "fromellamargaret",
            tiktokData: "fromellamargaret",
          },
        },
      ],
    };
  assert.equal(brandId, "9167084");
  const k = metrics[0].slice(0, 4),
    ev = k.endsWith("EV");
  const rows = ev ? [[...metrics.map(() => "1"), "20261201"]] : [];
  return {
    rows,
    headers: [
      {
        rowCount: bad && k === "IGST" ? 1 : rows.length,
        columns: ev ? [...metrics, "evdate"] : metrics,
      },
    ],
  };
};
assert.deepEqual((await importMetrics(call, adapter)).updated, [
  "instagram",
  "tiktok",
]);
bad = true;
sync = [];
assert.deepEqual((await importMetrics(call, adapter)).updated, ["tiktok"]);
assert.equal(sync.length, 1);
console.log(
  "Preference replay, creation-only refill and complete/partial Metricool imports passed",
);
import { normalize } from "../scripts/metricool.mjs";
import { account } from "../src/social.js";
const fractional = normalize("TKEV", {
  evdate: "20261102",
  TKEV11: "1545.5",
  TKEV02: "3577",
  TKEV01: "2",
});
assert.equal(fractional.reach, null);
assert.equal(fractional.social.reportedReach, 1545.5);
assert.equal(account([fractional]).reach, 1545.5);
assert.equal(
  normalize("TKEV", { evdate: "20261202", TKEV11: "101.0" }).reach,
  101,
);
