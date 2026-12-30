export const zone = "America/Los_Angeles";
export const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: zone });
export const shift = (d, n) =>
  new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
export const diff = (a, b) => (Date.parse(a) - Date.parse(b)) / 86400000;
export const fmt = (d) =>
  new Date(d + "T12:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: zone,
  });
export const number = (n) =>
  n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const platforms = { tiktok: "TikTok", instagram: "Instagram" };
export const purposes = [
  "Discovery and inspiration",
  "Creative taste",
  "Personal connection",
  "Product desire",
  "Process and anticipation",
];
export const per = (n, d) => (n == null || !(d > 0) ? null : (1000 * n) / d);
export const interactions = (p) =>
  [p.likes, p.comments, p.shares].every((v) => v != null)
    ? per(p.likes + p.comments + p.shares, p.views)
    : null;
export const median = (a) => {
  let b = a.filter((x) => x != null).sort((x, y) => x - y);
  return b.length
    ? (b[Math.floor(b.length / 2)] + b[Math.floor((b.length - 1) / 2)]) / 2
    : null;
};
export const id = (p) => p.source + "/" + p.entity;
export function latest(rows) {
  const m = new Map();
  for (const r of rows)
    if (!m.has(id(r)) || m.get(id(r)).day < r.day) m.set(id(r), r);
  return [...m.values()].sort((a, b) => b.published.localeCompare(a.published));
}
export function checkpoint(rows, target) {
  const m = new Map(),
    gap = (x) => Math.abs(diff(x.day, x.published) - target);
  for (const p of rows) {
    const age = diff(p.day, p.published);
    if (
      age < 1 ||
      gap(p) > (target === 1 ? 0 : 1) ||
      (target === 3 && age === 1)
    )
      continue;
    const old = m.get(id(p));
    if (!old || gap(old) > gap(p) || (gap(old) === gap(p) && p.day < old.day))
      m.set(id(p), p);
  }
  return [...m.values()];
}
export function total(rows, key) {
  let a = rows.map((x) => x[key]).filter((x) => x != null);
  return {
    value: a.length ? a.reduce((x, y) => x + y, 0) : null,
    count: a.length,
  };
}
export const compare = (v, w) => (v == null || w == null ? null : v - w);
export function account(rows) {
  const flows = rows.filter((x) => x.gained != null && x.lost != null);
  return {
    followers: rows.findLast((x) => x.followers != null),
    net: total(
      flows.map((x) => ({ n: x.gained - x.lost })),
      "n",
    ),
    gains: total(rows, "gained"),
    losses: total(rows, "lost"),
    views: total(rows, "views"),
    visits: total(rows, "visits"),
    reach: median(rows.map((x) => x.reach ?? x.social?.reportedReach)),
  };
}
export const signed = (x) => (x > 0 ? "+" + number(x) : number(x));

// Replay human decisions independently of publication and workflow changes.
export function savedIdeas(history) {
  const saved = new Set();
  for (const r of [...history].sort((a, b) => a.revision - b.revision)) {
    if (!r.human) continue;
    if (r.reason === "Unsaved" || r.body.status === "skipped")
      saved.delete(r.idea);
    else if (r.reason === "Saved" || r.body.status === "approved")
      saved.add(r.idea);
  }
  return saved;
}
