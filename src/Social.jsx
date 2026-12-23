import React, { useState as state, useEffect } from "react";
import {
  ArrowUpRight,
  ChevronLeft,
  Instagram,
  Music2,
  RefreshCw,
  Flower2,
} from "lucide-react";
import { db } from "./sync";
import {
  today,
  shift,
  fmt,
  diff,
  zone,
  platforms,
  purposes,
  number as num,
  latest,
  per,
  interactions,
  median,
  checkpoint,
  account,
  signed,
  id,
} from "./social";
import Calendar from "./SocialCalendar";
import "./social.css";
export function Thumb({ post: p }) {
  return p.art ? (
    <img className="thumb" alt="" src={"data:image/webp;base64," + p.art} />
  ) : (
    <span className="thumb">
      <Flower2 />
    </span>
  );
}
const pct = (x) => (x == null ? "—" : num(x * 100) + "%");
const title = (p) => p.title || p.format + " · " + fmt(p.published);
const brief = (p) => {
  const s = title(p).split("\n")[0];
  return s.length > 69 ? s.slice(0, 66).trimEnd() + "…" : s;
};
const jump = (p) => "#/social/posts/" + id(p);
const mark = (d) =>
  new Date(d).toLocaleString("en-US", {
    timeZone: zone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
async function pages(table, keys, social = false) {
  let a = [];
  for (let i = 0; ; i += 500) {
    let q = db
      .from(table)
      .select(
        table === "studio_data"
          ? "source,kind,entity,day,observed,published,format,title,url,views,reach,likes,comments,shares,saves,follows,followers,gained,lost,visits,social"
          : "*",
      );
    if (social) q = q.in("source", ["instagram", "tiktok"]);
    if (table === "studio_data") q = q.eq("provenance", "metricool_mcp");
    for (let k of keys.split(" ")) q = q.order(k);
    let { data, error } = await q.range(i, i + 499);
    if (error) throw error;
    a.push(...data);
    if (data.length < 500) return a;
  }
}
async function load() {
  let [rows, sync, art, revisions] = await Promise.all([
    pages("studio_data", "day source kind entity", true),
    pages("studio_sync", "source", true),
    pages("social_art", "source entity"),
    pages("social_revisions", "revision idea"),
  ]);
  const images = new Map(art.map((a) => [id(a), a.webp]));
  return {
    rows: rows.map((r) => ({
      ...r,
      visits: r.source === "instagram" ? null : r.visits,
      reach:
        r.source === "tiktok" && r.reach === 0 && r.views > 0 ? null : r.reach,
      art: images.get(id(r)),
      social: r.social || {},
    })),
    sync,
    revisions,
  };
}
export default function Social({ route }) {
  const [data, set] = state(),
    [error, err] = state(false),
    [busy, wait] = state(false),
    [refresh, reload] = state(0),
    [platform, filter] = state("both"),
    [span, range] = state("30"),
    [start, from] = state(shift(today(), -29)),
    [end, to] = state(today());
  useEffect(() => {
    let live = true;
    wait(true);
    err(false);
    load()
      .then((x) => {
        if (live) set(x);
      })
      .catch(() => {
        if (live) err(true);
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
    };
  }, [refresh]);
  const tab = route.split("/")[2] || "overview",
    calendar = tab === "calendar",
    platformList = Object.keys(platforms).filter(
      (k) => platform === "both" || k === platform,
    );
  const all = data?.rows.filter((r) => platformList.includes(r.source)) || [],
    posts = all.filter((r) => r.kind === "post"),
    inRange = (d) => d >= start && d <= end;
  const history = posts.filter((r) => inRange(r.published)),
    recent = latest(history);
  const selected = (data?.rows || []).filter(
    (r) => r.kind === "post" && jump(r) === route,
  );
  return (
    <main className="social">
      <div className="s-head">
        <h1>
          Social <Flower2 size={24} color="var(--accent)" />
        </h1>
        <button
          disabled={busy}
          aria-label="Reload saved data"
          title="Reload saved observations"
          onClick={() => reload(refresh + 1)}
        >
          <RefreshCw size={16} /> {busy ? "Loading…" : "Reload"}
        </button>
      </div>
      <div className="s-tabs">
        {[
          ["overview", "Overview"],
          ["posts", "Posts"],
          ["calendar", "Content Calendar"],
        ].map(([k, v]) => (
          <a
            key={k}
            aria-current={tab === k ? "page" : undefined}
            href={"#/social" + (k === "overview" ? "" : "/" + k)}
          >
            {v}
          </a>
        ))}
      </div>
      {!selected.length && (
        <div className="s-tools">
          <div className="seg">
            {[
              ["both", "Both"],
              ["instagram", "Instagram"],
              ["tiktok", "TikTok"],
            ].map(([k, n]) => (
              <button
                key={k}
                aria-pressed={platform === k}
                onClick={() => filter(k)}
              >
                {n}
              </button>
            ))}
          </div>
          {!calendar && (
            <>
              <select
                aria-label="Date range"
                value={span}
                onChange={(e) => {
                  let v = e.target.value;
                  range(v);
                  if (v !== "custom") {
                    from(shift(today(), 1 - v));
                    to(today());
                  }
                }}
              >
                {[7, 14, 30].map((x) => (
                  <option key={x} value={x}>
                    Last {x} days
                  </option>
                ))}
                <option value="custom">Custom</option>
              </select>
              {span === "custom" ? (
                <div className="dates">
                  <input
                    aria-label="Start"
                    type="date"
                    value={start}
                    max={end}
                    onChange={(e) => from(e.target.value)}
                  />
                  <input
                    aria-label="End"
                    type="date"
                    value={end}
                    max={today()}
                    onChange={(e) => to(e.target.value)}
                  />
                </div>
              ) : (
                <small>
                  {fmt(start)} – {fmt(end)} · PT
                </small>
              )}
            </>
          )}
        </div>
      )}
      {data && (
        <p className="sync-note">
          Metricool ·{" "}
          {platformList
            .map((k) => {
              const v = data.sync.find((x) => x.source === k);
              return (
                platforms[k] +
                " " +
                (v?.succeeded ? mark(v.succeeded) + " PT" : "unavailable") +
                (v?.issue ? " · " + v.issue : "")
              );
            })
            .join("  /  ")}
        </p>
      )}
      {error && (
        <p role="alert">
          Couldn’t reload Social. {data ? "Showing the last read. " : ""}Check
          your connection and membership.
        </p>
      )}
      {data && (
        <>
          {calendar ? (
            <Calendar
              posts={latest(posts)}
              platform={platform}
              revisions={data.revisions}
              reload={() => reload(refresh + 1)}
            />
          ) : !start || !end || start > end || end > today() ? (
            <p>Choose a valid range ending today or earlier.</p>
          ) : tab === "posts" ? (
            selected.length ? (
              <Detail history={selected} />
            ) : (
              <Library posts={recent} />
            )
          ) : (
            <Overview {...{ platformList, all, recent, history, start, end }} />
          )}
          <div className="coverage">
            <b>Metricool · Last successful read from source</b>
            {platformList.map((k) => {
              let s = data.sync.find((x) => x.source === k),
                a = all.filter((x) => x.source === k);
              return (
                <p key={k}>
                  {platforms[k]} ·{" "}
                  {s?.succeeded
                    ? mark(s.succeeded) + " PT"
                    : "No successful refresh"}{" "}
                  {s?.issue && (
                    <b>
                      {" "}
                      · {s.issue} on {mark(s.attempted)}
                    </b>
                  )}{" "}
                  · {latest(a.filter((x) => x.kind === "post")).length} posts
                  stored
                </p>
              );
            })}
            <small>
              Pacific dates. Today may be partial. Reload reads saved data. A
              dash means unavailable.
            </small>
          </div>
        </>
      )}
    </main>
  );
}
function Trace({ rows, field, start, end }) {
  const a = rows.filter((x) => x[field] != null);
  if (!a.length) return <small>No readings in this period.</small>;
  if (a.length === 1)
    return (
      <small>
        {fmt(a[0].day)} · One reading so far. History is accumulating.
      </small>
    );
  const vals = a.map((x) => x[field]),
    lo = Math.min(...vals),
    hi = Math.max(...vals),
    x = (r) => 6 + (348 * diff(r.day, start)) / (diff(end, start) || 1),
    y = (r) => (hi === lo ? 35 : 60 - (50 * (r[field] - lo)) / (hi - lo));
  return (
    <>
      <svg
        className="trace"
        viewBox="0 0 360 70"
        role="img"
        aria-label={field + " over time"}
      >
        {[10, 35, 60].map((j) => (
          <path key={j} stroke="var(--line)" d={"M5 " + j + "H355"} />
        ))}
        {a.map((r, i) => {
          let p = a[i - 1];
          return (
            <g key={r.day}>
              {p && diff(r.day, p.day) === 1 && (
                <line
                  stroke="var(--accent)"
                  x1={x(p)}
                  x2={x(r)}
                  y1={y(p)}
                  y2={y(r)}
                />
              )}
              <circle cx={x(r)} cy={y(r)} r="3" fill="var(--accent)">
                <title>
                  {r.day} · {num(r[field])}
                </title>
              </circle>
            </g>
          );
        })}
      </svg>
      <small>
        {fmt(a[0].day)} → {fmt(a.at(-1).day)} · {num(lo)} to {num(hi)}
      </small>
    </>
  );
}
function Audience({ k, all, start, end }) {
  const days = diff(end, start) + 1,
    a = all.filter((x) => x.source === k),
    acc = a.filter((x) => x.kind === "account"),
    cur = acc.filter((x) => x.day >= start && x.day <= end),
    prev = acc.filter((x) => x.day >= shift(start, -days) && x.day < start),
    m = account(cur),
    p = account(prev);
  const posts = latest(a.filter((x) => x.kind === "post")),
    count = (d) =>
      posts.filter((x) => x.published >= d && x.published < shift(d, days))
        .length;
  const now = count(start),
    before = count(shift(start, -days)),
    reachDays = cur.filter((r) => r.reach != null).length;
  const metric = (name, key) => {
    let v = m[key],
      w = p[key];
    return (
      <div key={key}>
        <small>{name}</small>
        <b>{key === "net" ? signed(v.value) : num(v.value)}</b>
        <small>
          {v.count}/{days} days
          {v.count === days && w.count === days
            ? " · Δ " + signed(v.value - w.value)
            : ""}
        </small>
      </div>
    );
  };
  return (
    <section className="paper">
      <div className="s-head">
        <h3>
          {k === "instagram" ? <Instagram /> : <Music2 />}
          {platforms[k]}
        </h3>
        <small>
          {now} posts · {num((now * 7) / days)}/week
        </small>
      </div>
      <div className="followers">
        {num(m.followers?.followers)} <small>followers</small>
      </div>
      <Trace rows={cur} field="followers" start={start} end={end} />
      <div className="stats">
        {metric("Net growth", "net")}
        {metric("Gained", "gains")}
        {metric("Lost", "losses")}
        {metric(k === "tiktok" ? "Video views" : "Views", "views")}
        <div>
          <small>{k === "tiktok" ? "Post reach¹" : "Daily reach¹"}</small>
          <b>{num(m.reach)}</b>
          <small>
            {reachDays}/{days} days
          </small>
        </div>
        {k === "tiktok" ? (
          metric("Profile visits", "visits")
        ) : (
          <div>
            <small>Profile visits</small>
            <b>—</b>
            <small>Deprecated</small>
          </div>
        )}
      </div>
      {days <= 120 && m.views.count > 1 && (
        <div className="viewline">
          <small>
            Daily views · {fmt(start)} – {fmt(end)}
          </small>
          <svg
            viewBox="0 0 400 42"
            role="img"
            aria-label="Daily views, missing dates shown as dots"
          >
            {Array.from({ length: Math.min(days, 120) }, (_, i) => {
              const d = shift(start, i),
                v = cur.find((r) => r.day === d)?.views,
                w = 400 / days,
                h =
                  v == null
                    ? 0
                    : Math.max(
                        1,
                        (37 * v) / Math.max(1, ...cur.map((r) => r.views || 0)),
                      );
              return v == null ? (
                <circle
                  key={d}
                  cx={w * (i + 0.5)}
                  cy={39}
                  r={1.3}
                  fill="var(--line)"
                >
                  <title>{d} · Missing</title>
                </circle>
              ) : (
                <rect
                  key={d}
                  x={w * (i + 0.14)}
                  y={40 - h}
                  width={w * 0.72}
                  height={h}
                  rx={2}
                  fill="var(--accent)"
                >
                  <title>
                    {d} · {num(v)} views
                  </title>
                </rect>
              );
            })}
          </svg>
        </div>
      )}
      <div className="prior">
        <b>Prior {days} days</b> · {before || "No recorded"} posts ·{" "}
        {num(p.views.value)} views ({p.views.count} days) ·{" "}
        {signed(p.net.value)} net ({p.net.count} days)
      </div>
      <details>
        <summary>Daily readings</summary>
        <Trace rows={cur} field="views" start={start} end={end} />
        {cur.map((r) => (
          <p key={r.day}>
            {fmt(r.day)} · {num(r.views)} views · {num(r.reach)} reach ·{" "}
            {num(r.followers)} followers · {num(r.gained)} gained /{" "}
            {num(r.lost)} lost · {num(r.social.publishedCount)} published
          </p>
        ))}
      </details>
    </section>
  );
}
function Overview({ platformList, all, recent, history, start, end }) {
  const [at, setAge] = state(7);
  const measured = checkpoint(history, at);
  const best = platformList
    .map(
      (k) =>
        recent
          .filter((p) => p.source === k && p.views > 0)
          .sort((a, b) => b.views - a.views)[0],
    )
    .filter(Boolean);
  return (
    <>
      <div className="split">
        {platformList.map((k) => (
          <Audience key={k} {...{ k, all, start, end }} />
        ))}
      </div>
      <p className="note">
        ¹ Median of reported days. TikTok reach covers videos published on those
        dates. Counts reflect returned posts. Growth and views cover recorded
        days only. Gaps prevent a full comparison.
      </p>
      <h2>Standout posts</h2>
      <p className="note">
        Most lifetime views per platform among posts published in range. Older
        posts have had longer to accumulate views.
      </p>
      <div className="split">
        {best.map((p) => (
          <a key={id(p)} href={jump(p)} className="stand paper">
            <Thumb post={p} />
            <div>
              <small>
                {platforms[p.source]} · {p.format} · {fmt(p.published)}
              </small>
              <h3>{brief(p)}</h3>
              <b>{num(p.views)} views</b> · {num(p.shares)} shares ·{" "}
              {num(p.saves)} saves
            </div>
          </a>
        ))}
      </div>
      {!best.length && <p>No posts with views in this period.</p>}
      <div className="split lower">
        <section className="paper">
          <div className="s-head">
            <h3>Format comparison</h3>
            <select
              aria-label="Age checkpoint"
              value={at}
              onChange={(e) => setAge(+e.target.value)}
            >
              {[1, 3, 7, 14].map((x) => (
                <option key={x} value={x}>
                  Day {x}
                </option>
              ))}
            </select>
          </div>
          <p>
            Median lifetime views ·{" "}
            {at === 1 ? "exactly 1 day" : at + " ± 1 days"} after publication
          </p>
          {platformList.map((k) => (
            <div key={k}>
              <b>{platforms[k]}</b>
              {[
                ...new Set(
                  recent.filter((x) => x.source === k).map((x) => x.format),
                ),
              ].map((f) => {
                const g = measured.filter(
                  (p) => p.source === k && p.format === f && p.views != null,
                );
                return (
                  <p className="s-head" key={f}>
                    {f}
                    <span>
                      {num(median(g.map((x) => x.views)))} · n={g.length}
                    </span>
                  </p>
                );
              })}
            </div>
          ))}
          <small>
            One nearest reading per post. Empty samples need future snapshots.
          </small>
        </section>
        <section className="paper">
          <h3>Content purpose</h3>
          <p>AI interpretation · primary purpose only</p>
          {purposes.concat("Unclassified").map((x) => {
            let n = recent.filter(
              (p) => (p.social.purpose || "Unclassified") === x,
            ).length;
            return (
              <div className="distribution" key={x}>
                <span>{x}</span>
                <i>
                  <em
                    style={{ width: (100 * n) / (recent.length || 1) + "%" }}
                  />
                </i>
                <b>{n}</b>
              </div>
            );
          })}
        </section>
      </div>
      <h2>What’s resonating</h2>
      {!recent.length && (
        <p>Choose a period with published posts to look for patterns.</p>
      )}
      {platformList.map((k) => {
        let a = recent.filter(
            (p) => p.source === k && per(p.shares, p.views) != null,
          ),
          p = a.sort(
            (x, y) => per(y.shares, y.views) - per(x.shares, x.views),
          )[0];
        return (
          p && (
            <p className="insight" key={k}>
              <b>{platforms[k]} · </b>
              <a href={jump(p)}>{brief(p)}</a> earned{" "}
              {num(per(p.shares, p.views))} shares per 1,000 views
              {a.length > 1
                ? " against a median of " +
                  num(median(a.map((x) => per(x.shares, x.views)))) +
                  " across " +
                  a.length +
                  " posts"
                : ". No comparison yet"}
              .{" "}
              {a.length > 1
                ? "This is a sharing signal across mixed ages, not evidence of a format advantage."
                : ""}
            </p>
          )
        );
      })}
      <a className="inklink" href="#/social/calendar">
        Explore creative ideas →
      </a>
    </>
  );
}
const metrics = {
  Views: (p) => p.views,
  Reach: (p) => p.reach,
  Likes: (p) => p.likes,
  Comments: (p) => p.comments,
  Shares: (p) => p.shares,
  Saves: (p) => p.saves,
  Follows: (p) => p.follows,
  "Avg watch (s)": (p) => p.social.watch,
  "Total watch (s)": (p) => p.social.watchTotal,
  Completion: (p) => p.social.completion,
  Search: (p) => p.social.search,
  "For You": (p) => p.social.forYou,
  "Shares / 1k views": (p) => per(p.shares, p.views),
  "Saves / 1k views": (p) => per(p.saves, p.views),
  "Likes / 1k views": (p) => per(p.likes, p.views),
  "Follows / 1k reached": (p) => per(p.follows, p.reach),
  "Interactions / 1k views": interactions,
};
const value = (p, k) =>
  ["Completion", "Search", "For You"].includes(k)
    ? pct(metrics[k](p))
    : num(metrics[k](p));
function Library({ posts }) {
  const [sort, by] = state("Published"),
    [desc, flip] = state(true),
    [format, choose] = state("All formats");
  let read = metrics[sort] || ((p) => Date.parse(p.published));
  const sorted = posts
    .filter((x) => format === "All formats" || x.format === format)
    .sort((a, b) =>
      read(a) == null
        ? 1
        : read(b) == null
          ? -1
          : (read(a) - read(b)) * (desc ? -1 : 1),
    );
  return (
    <>
      <div className="s-tools">
        <h3>{sorted.length} posts</h3>
        <select
          aria-label="Format"
          value={format}
          onChange={(e) => choose(e.target.value)}
        >
          {[...new Set(["All formats", ...posts.map((p) => p.format)])].map(
            (x) => (
              <option key={x}>{x}</option>
            ),
          )}
        </select>
        <select
          aria-label="Sort posts"
          value={sort}
          onChange={(e) => by(e.target.value)}
        >
          {["Published", ...Object.keys(metrics)].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button className="pill" onClick={() => flip(!desc)}>
          {desc ? "↓ Descending" : "↑ Ascending"}
        </button>
      </div>
      <p className="note">
        Filtered by publication date. Latest lifetime readings shown. Select a
        caption for history and rates.
      </p>
      {sorted.map((p) => (
        <div className="entry" key={id(p)}>
          <a className="entrylink" href={jump(p)}>
            <Thumb post={p} />
            <div>
              <small>
                {platforms[p.source]} · {p.format} · {p.published}
              </small>
              <strong>{title(p)}</strong>
              <small>
                AI · {p.social.purpose || "Unclassified"}{" "}
                {p.social.confidence &&
                  " · " + p.social.confidence + " confidence"}
              </small>
            </div>
          </a>
          <div className="quick">
            {[
              ...new Set([
                ...(metrics[sort] ? [sort] : []),
                "Views",
                "Reach",
                "Likes",
                "Comments",
                "Shares",
                "Saves",
                "Follows",
              ]),
            ].map((k) => (
              <div key={k}>
                <small>{k}</small>
                <b>{value(p, k)}</b>
              </div>
            ))}
          </div>
          <a
            aria-label="Original post"
            href={p.url}
            rel="noreferrer"
            target="_blank"
          >
            <ArrowUpRight size={18} />
          </a>
        </div>
      ))}
      {!sorted.length && <p>No matching posts.</p>}
    </>
  );
}
function Detail({ history }) {
  const p = history.at(-1),
    [day, set] = state(""),
    [field, select] = state("views"),
    r = history.find((x) => x.day === day) || p;
  return (
    <>
      <a className="inklink" href="#/social/posts">
        <ChevronLeft size={16} /> All posts
      </a>
      <section className="paper fullpost">
        <Thumb post={p} />
        <div>
          <small>
            {platforms[p.source]} · {p.format} · {p.published}
          </small>
          <h3>{p.social.caption || title(p)}</h3>
          <p>
            AI interpretation · {p.social.purpose || "Unclassified"} ·{" "}
            {p.social.confidence || "Unknown"} confidence
          </p>
          <a target="_blank" rel="noreferrer" href={p.url}>
            View original ↗
          </a>
        </div>
      </section>
      <div className="s-tools">
        <h3>Lifetime readings</h3>
        <select
          aria-label="Observation"
          value={r.day}
          onChange={(e) => set(e.target.value)}
        >
          {history.map((x) => (
            <option key={x.day} value={x.day}>
              {x.day} · day {diff(x.day, x.published)}
            </option>
          ))}
        </select>
      </div>
      <div className="stats detail">
        {Object.keys(metrics).map((k) => (
          <div key={k}>
            <small>{k}</small>
            <b>{value(r, k)}</b>
          </div>
        ))}
      </div>
      <p className="note">
        Interactions = likes + comments + shares. Rates use 1,000 views except
        attributed follows, which use 1,000 reached. Missing inputs and zero
        denominators are excluded.
      </p>
      {p.source === "tiktok" && (
        <p className="note">
          TikTok saves require eligible business content from Nov 19, 2026.{" "}
          {r.social.rawReach === 0 && r.views > 0
            ? "Zero reach conflicts with positive views and is withheld. "
            : ""}
          {r.social.completion == null && r.social.completionRaw != null
            ? "Completion scale unverified. Raw TKPO13 = " +
              Number(r.social.completionRaw.toPrecision(5)) +
              "."
            : ""}{" "}
          Search and For You are shares of traffic.
        </p>
      )}
      <div className="s-tools">
        <h3>Performance over time</h3>
        <select
          aria-label="History metric"
          value={field}
          onChange={(e) => select(e.target.value)}
        >
          {[
            "views",
            "reach",
            "likes",
            "comments",
            "shares",
            "saves",
            "follows",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <Trace rows={history} field={field} start={history[0].day} end={p.day} />
      <div className="stats detail">
        {[1, 3, 7, 14].map((n) => {
          let x = checkpoint(history, n)[0];
          return (
            <div key={n}>
              <small>
                Day {n} · {field}
              </small>
              <b>{num(x?.[field])}</b>
              <small>
                {x
                  ? "Read " + fmt(x.day) + " · day " + diff(x.day, p.published)
                  : "No observation"}
              </small>
            </div>
          );
        })}
      </div>
    </>
  );
}
