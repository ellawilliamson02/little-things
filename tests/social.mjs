import assert from "node:assert/strict";
import { normalize } from "../scripts/metricool.mjs";
import {
  account,
  median,
  per,
  interactions,
  checkpoint,
  shift,
} from "../src/social.js";
assert.equal(per(null, 500), null);
assert.equal(per(0, 500), 0);
assert.equal(per(3, 0), null);
assert.equal(
  interactions({ likes: 8, comments: 1, shares: 1, views: 250 }),
  40,
);
assert.equal(
  interactions({ likes: 8, comments: null, shares: 1, views: 250 }),
  null,
);
assert.equal(median([null, 0, 8, 50, 2]), 5);
const published = "2026-03-07",
  rows = [0, 2, 3, 6, 7, 9, 15].map((n) => ({
    published,
    day: shift(published, n),
    entity: "a",
    source: "instagram",
  }));
assert.deepEqual(
  [1, 3, 7, 14].map((n) => checkpoint(rows, n)[0]?.day),
  [undefined, "2026-03-10", "2026-03-14", "2026-03-22"],
);
const a = normalize("TKEV", {
  evdate: "20261219",
  TKEV02: "55",
  TKEV12: "28",
  TKEV09: "0",
});
assert.equal(a.views, 28);
assert.equal(a.visits, 0);
assert.equal(
  normalize("IGEV", { evdate: "20261219", IGEV07: "0" }).visits,
  null,
);
assert.equal(
  account([
    { gained: null, lost: 0 },
    { gained: 4, lost: 2 },
  ]).net.value,
  2,
);
const v = {
  TKPO01: "20261118",
  TKPO07: "10",
  TKPO11: "0",
  TKPO13: "0.002",
  TKPO16: "0.75",
  TKPO21: "0.05",
  TKPO23: "0",
};
const p = normalize("TKPO", v, published);
assert.equal(p.saves, null);
assert.equal(p.reach, null);
assert.equal(p.social.completion, null);
assert.equal(p.social.forYou, 0.75);
assert.equal(
  normalize("TKPO", { ...v, TKPO01: "20261119" }, published).saves,
  0,
);
assert.equal(
  normalize("TKPO", { ...v, TKPO16: "75" }, published).social.forYou,
  null,
);
console.log("Social calculations passed");
