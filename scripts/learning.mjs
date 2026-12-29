import {
  savedIdeas,
  latest,
  id,
  checkpoint,
  median,
  per,
  interactions,
  diff,
} from "../src/social.js";
export function learnFrom(context, today) {
  const {
    history = [],
    calendar = [],
    notes = [],
    observations = [],
  } = context;
  const posts = observations.filter((p) => p.kind === "post");
  const recent = latest(posts);
  const outcomes = [1, 3, 7, 14].flatMap((age) => {
    const sample = checkpoint(posts, age);
    return sample.map((p) => {
      const peers = sample.filter(
        (x) =>
          x.source === p.source &&
          x.format === p.format &&
          id(x) !== id(p) &&
          x.published < p.published &&
          interactions(x) != null,
      );
      const rates = Object.fromEntries(
        ["likes", "comments", "shares", "saves"].map((k) => [
          k,
          per(p[k], p.views),
        ]),
      );
      const baseline =
        peers.length >= 3
          ? {
              views: median(peers.map((x) => x.views)),
              response: median(peers.map(interactions)),
            }
          : null;
      return {
        post: id(p),
        format: p.format,
        age,
        day: p.day,
        views: p.views,
        ...rates,
        followsPerReach: per(p.follows, p.reach),
        response: interactions(p),
        baseline,
        n: peers.length,
        testOpening:
          !!baseline &&
          p.views < baseline.views &&
          interactions(p) > baseline.response,
      };
    });
  });
  const byStatus = (s) => calendar.filter((r) => r.body.status === s);
  const saved = savedIdeas([...history, ...calendar]);
  const skipped = byStatus("skipped");
  const remaining = calendar.filter(
    (r) => r.body.status === "suggested" && !saved.has(r.idea) && !r.human,
  ).length;
  const purpose = (p) =>
    notes.find((n) => n.topic === "analysis" && n.subject === id(p))?.body
      .purpose || p.social?.purpose;
  return {
    suggestionQueue: [{ remaining, refill: Math.max(0, 3 - remaining) }],
    outcomes,
    recentPurposes: recent.slice(0, 6).map(purpose),
    changes: history
      .filter((r) => r.human)
      .map((r) => ({
        idea: r.idea,
        change: r.reason,
        rank: r.body.rank,
        skip: r.body.skip,
      })),
    prefer: calendar.filter(
      (r) => saved.has(r.idea) && r.body.status !== "skipped",
    ),
    simplify: skipped.filter((r) => r.body.skip === "Too much work"),
    avoid: skipped.filter((r) => r.body.skip !== "Not right now"),
    revisitLater: skipped
      .filter((r) => r.body.skip === "Not right now")
      .map((r) => ({
        idea: r.idea,
        daysSince: diff(
          today,
          new Date(r.changed).toLocaleDateString("en-CA", {
            timeZone: "America/Los_Angeles",
          }),
        ),
      })),
    results: byStatus("completed").map((r) => ({
      idea: r.idea,
      post: recent.find((p) => id(p) === r.body.post),
      checkpoints: outcomes.filter((o) => o.post === r.body.post),
    })),
    matches: calendar
      .filter(
        (r) =>
          r.human &&
          r.body.status !== "skipped" &&
          !r.body.post &&
          r.body.publishedUrl,
      )
      .flatMap((r) => {
        const canonical = (u) => u?.split("?")[0].replace(/\/+$/, "");
        const hit = recent.filter(
          (p) => canonical(p.url) === canonical(r.body.publishedUrl),
        );
        return hit.length === 1
          ? [{ idea: r.idea, expected: r.revision, post: id(hit[0]) }]
          : [];
      }),
  };
}
