// Server-side adapter. Register these functions only behind authenticated tool access.
// Inject a pg-compatible client restricted to the private functions.
import { learnFrom } from "./learning.mjs";
import { fields, normalize } from "./metricool.mjs";
const date = (x) =>
  new Date(x).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
export function socialTools(db) {
  async function query(sql, values) {
    const res = await db.query(sql, values);
    return res.rows[0].result;
  }
  return {
    async read_social({ since }) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) throw Error("Require ISO date");
      const ctx = await query(
        "select studio_private.social_context($1::date) as result",
        [since],
      );
      for (const k of ["history", "observations", "calendar", "notes"])
        ctx[k] ??= [];
      return { ...ctx, learning: learnFrom(ctx, date(Date.now())) };
    },
    async save_learning({ topic, subject, expected, request, body }) {
      if (
        ![
          "enrichment",
          "analysis",
          "research",
          "experiment",
          "insight",
        ].includes(topic)
      )
        throw Error("Unknown topic");
      return query(
        "select studio_private.learn($1,$2,$3,$4,$5::jsonb) as result",
        [topic, subject, expected, request, JSON.stringify(body)],
      );
    },
    async match_post({ idea, expected, request, post }) {
      return query("select studio_private.match_post($1,$2,$3,$4) as result", [
        idea,
        expected,
        request,
        post,
      ]);
    },
    async propose_idea({ idea, expected, request, draft, why }) {
      return query(
        "select studio_private.propose($1,$2,$3,$4::jsonb,$5) as result",
        [idea, expected, request, JSON.stringify(draft), why],
      );
    },
    async record_social({
      brand,
      network,
      stamp,
      connectors,
      labels = {},
      covers = {},
      failure = null,
    }) {
      if (
        brand !== "9167084" ||
        !["instagram", "tiktok"].includes(network) ||
        !stamp?.endsWith("Z") ||
        !Number.isFinite(Date.parse(stamp))
      )
        throw Error("Check brand, network and UTC stamp");
      const day = date(stamp);
      let rows = [];
      if (!failure) {
        const keys =
          network === "instagram"
            ? ["IGEV", "IGPO", "IGRE", "IGST"]
            : ["TKEV", "TKPO"];
        for (const k of keys) {
          const packet = connectors?.[k],
            header = packet?.headers?.[0];
          if (
            !header ||
            packet.headers.length !== 1 ||
            !Array.isArray(packet.rows) ||
            packet.rows.length !== Number(header.rowCount)
          )
            throw Error("Incomplete " + k);
          const required = fields[k].split(" ").map((n) => k + n);
          if (k.endsWith("EV")) required.push("evdate");
          if (!required.every((c) => header.columns.includes(c)))
            throw Error("Metricool schema changed for " + k);
          for (const values of packet.rows) {
            if (values.length !== header.columns.length)
              throw Error("Incomplete record");
            const obj = Object.fromEntries(
              header.columns.map((c, i) => [c, values[i]]),
            );
            const r = normalize(k, obj, day);
            if (!r) continue;
            Object.assign(r.social, {
              periodStart: packet.periodStart ?? null,
              periodEnd: packet.periodEnd ?? null,
              definition: packet.definition ?? null,
              coverage: "validated packet",
              observedDay: day,
            });
            if (r.kind === "post") {
              const label = labels[r.entity];
              if (label)
                Object.assign(r.social, {
                  purpose: label.purpose,
                  confidence: label.confidence,
                  secondary: label.secondary,
                });
              if (covers[r.entity]) r.webp = covers[r.entity];
            }
            rows.push(r);
          }
        }
        if (
          !rows.some(
            (x) =>
              x.kind === "account" &&
              [x.views, x.followers, x.reach, x.gained, x.visits].some(
                (v) => v != null,
              ),
          )
        )
          throw Error("No usable account metrics");
      }
      await query(
        "select studio_private.collect($1,$2,$3::jsonb,$4) as result",
        [network, stamp, JSON.stringify(rows), failure],
      );
      return { network, stamp, submitted: rows.length, failure };
    },
  };
}
