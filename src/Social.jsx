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
import Ideas, { latestIdeas } from "./Ideas";
import { total } from "./social";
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
  let legacy = false;
  let [rows, sync, art, revisions, notes] = await Promise.all([
    pages("studio_data", "day source kind entity", true),
    pages("studio_sync", "source", true),
    pages("social_art", "source entity"),
    pages("social_revisions", "revision idea"),
    pages("social_notes", "revision topic subject").catch((error) => {
      // Keep the existing board usable during a rolling schema upgrade.
      if (!["PGRST205", "42P01"].includes(error.code)) throw error;
      legacy = true;
      return [];
    }),
  ]);
  const images = new Map(art.map((a) => [id(a), a.webp]));
  return {
    rows: rows.map((r) => ({
      ...r,
      visits: r.source === "instagram" ? null : r.visits,
      reach:
        r.source === "tiktok" && r.reach === 0 && r.views > 0 ? null : r.reach,
      art: images.get(id(r)),
      social: {
        ...r.social,
        ...Object.fromEntries(
          Object.entries(
            notes.findLast((n) => n.topic === "analysis" && n.subject === id(r))
              ?.body || {},
          ).filter(
            ([k, v]) => ["purpose", "secondary", "confidence"].includes(k) && v,
          ),
        ),
      },
    })),
    sync,
    legacy,
    notes,
    revisions,
  };
}
export default function Social({ route }) {
  const [message, say] = state(""),
    [connecting, connect] = state(false),
    [requesting, request] = state(false),
    [batch, showBatch] = state(0);
  const attempted = React.useRef(false);
  async function updateBoard(action) {
    if (action === "metrics") attempted.current = true;
    if (requesting) return;
    request(true);
    say(
      action === "ideas"
        ? "Finding new ideas…"
        : action === "connect"
          ? "Opening Metricool…"
          : "Checking Instagram and TikTok…",
    );
    try {
      const {
        data: { session },
      } = await db.auth.getSession();
      const response = await fetch("/api/social/refresh", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session.access_token,
        },
        body: JSON.stringify({ action }),
      });
      if (!response.ok) throw Error();
      const result = await response.json();
      if (action === "connect") {
        if (
          !result.link?.startsWith("https://app.metricool.com/oauth/authorize?")
        )
          throw Error();
        location.assign(result.link);
        return;
      }
      if (result.connect) {
        connect(true);
        say(
          "Connect Metricool on this device to import new posts and insights. Showing the last import.",
        );
      } else if (action === "ideas") {
        if (result.count) showBatch((n) => n + 1);
        say(
          result.count
            ? result.count +
                " new " +
                (result.generated === result.count
                  ? "AI suggestions"
                  : "studio ideas") +
                " in Try next."
            : "No new ideas this time. Your board is unchanged.",
        );
      } else {
        const ok = result.updated.map((k) => platforms[k]);
        connect(false);
        say(
          ok.length === 2
            ? "Instagram and TikTok refreshed."
            : ok.length
              ? "Updated " +
                ok[0] +
                ". " +
                (ok[0] === "Instagram" ? "TikTok" : "Instagram") +
                " couldn’t refresh. Try Reload again."
              : "No new import. Check the Metricool connection.",
        );
        if (span !== "custom") {
          from(shift(today(), 1 - Number(span)));
          to(today());
        }
      }
    } catch {
      say(
        action === "ideas"
          ? "Couldn’t get new ideas. Your board is safe."
          : "Couldn’t refresh Metricool. Showing the last import.",
      );
      connect(action !== "ideas");
    } finally {
      reload((n) => n + 1);
      request(false);
    }
  }
  useEffect(() => {
    const tag = route.split("/")[3];
    if (["connected", "connection-failed"].includes(tag)) {
      location.replace("#/social/posts");
      if (tag === "connected") updateBoard("metrics");
      else {
        say("Metricool didn’t connect. Try again.");
        connect(true);
      }
    }
  }, []);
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
  useEffect(() => {
    const update = () => reload((n) => n + 1);
    window.addEventListener("focus", update);
    return () => window.removeEventListener("focus", update);
  }, []);
  const tab = ["posts", "insights"].includes(route.split("/")[2])
      ? route.split("/")[2]
      : "ideas",
    isIdeas = tab === "ideas",
    platformList = Object.keys(platforms).filter(
      (k) => platform === "both" || k === platform,
    );
  useEffect(() => {
    if (
      !requesting &&
      !connecting &&
      !/connected|connection-failed/.test(route)
    )
      say("");
    if (!route.startsWith("#/social/ideas/")) window.scrollTo(0, 0);
  }, [route]);
  useEffect(() => {
    if (
      !data ||
      isIdeas ||
      attempted.current ||
      requesting ||
      connecting ||
      busy ||
      route.includes("connection-failed")
    )
      return;
    const ig = data.sync.find((x) => x.source === "instagram")?.succeeded;
    const tk = data.sync.find((x) => x.source === "tiktok")?.succeeded;
    if (ig && (!tk || Date.parse(ig) - Date.parse(tk) > 3600000))
      updateBoard("metrics");
  }, [data, isIdeas, busy, requesting, connecting, route]);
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
          disabled={busy || requesting}
          aria-label={isIdeas ? "Reload ideas" : "Reload Metricool"}
          onClick={() => updateBoard(isIdeas ? "ideas" : "metrics")}
        >
          <RefreshCw size={16} /> {busy || requesting ? "Loading…" : "Reload"}
        </button>
      </div>
      <div className="s-tabs">
        {[
          ["ideas", "Ideas"],
          ["insights", "Insights"],
          ["posts", "Posts"],
        ].map(([k, v]) => (
          <a
            key={k}
            aria-current={tab === k ? "page" : undefined}
            href={"#/social" + (k === "ideas" ? "" : "/" + k)}
          >
            {v}
          </a>
        ))}
      </div>
      {!isIdeas && !selected.length && (
        <div className="s-tools">
          <div className="seg">
            {[
              ["both", "Both"],
              ["tiktok", "TikTok"],
              ["instagram", "Instagram"],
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
          {!isIdeas && (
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
                {[7, 14, 30, 90, 365].map((x) => (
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
      {message && (
        <p role="status" className="sync-note">
          {message}{" "}
          {connecting && !isIdeas && (
            <button
              disabled={requesting}
              onClick={() => updateBoard("connect")}
            >
              Connect Metricool ↗
            </button>
          )}
        </p>
      )}
      {data && !isIdeas && (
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
          {isIdeas ? (
            <Ideas
              batch={batch}
              legacy={data.legacy}
              notes={data.notes}
              focus={route.split("/")[3]}
              posts={latest(data.rows.filter((x) => x.kind === "post"))}
              platform={platform}
              revisions={data.revisions}
              reload={(row) => {
                set((old) => ({
                  ...old,
                  revisions:
                    row.body.status === "deleted"
                      ? old.revisions.filter((r) => r.idea !== row.idea)
                      : [
                          ...old.revisions.filter(
                            (r) =>
                              r.idea !== row.idea ||
                              r.revision !== row.revision,
                          ),
                          row,
                        ].sort((a, b) => a.revision - b.revision),
                }));
                reload((n) => n + 1);
              }}
            />
          ) : !start || !end || start > end || end > today() ? (
            <p>Choose a valid range ending today or earlier.</p>
          ) : tab === "posts" ? (
            selected.length ? (
              <>
                <Detail history={selected} />
                {!data.legacy && (
                  <Context
                    key={id(selected[0])}
                    post={selected[0]}
                    notes={data.notes}
                    reload={() => reload(refresh + 1)}
                  />
                )}
              </>
            ) : (
              <Library posts={recent} />
            )
          ) : (
            <Overview
              notes={data.notes}
              revisions={data.revisions}
              {...{ platformList, all, recent, history, start, end }}
            />
          )}
          {!isIdeas && (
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
          )}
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
function Overview({
  platformList,
  all,
  history,
  start,
  end,
  notes,
  revisions,
}) {
  const days = diff(end, start) + 1;
  const ideas = latestIdeas(revisions, notes).filter((x) =>
    ["approved", "suggested"].includes(x.body.status),
  );
  return (
    <>
      {platformList.map((k) => {
        const network = all.filter((x) => x.source === k);
        const posts = latest(
          history.filter((x) => x.source === k && x.format !== "Story"),
        );
        const accountRows = network.filter((x) => x.kind === "account");
        const current = accountRows.filter(
          (x) => x.day >= start && x.day <= end,
        );
        const follower = account(accountRows).followers;
        const gains = total(current, "gained"),
          previous = total(
            accountRows.filter(
              (x) => x.day >= shift(start, -days) && x.day < start,
            ),
            "gained",
          );
        const top = posts
          .filter((p) => p.views != null)
          .sort((a, b) => b.views - a.views)[0];
        const findings = notes.filter(
          (n, i) =>
            n.topic === "insight" &&
            i ===
              notes.findLastIndex(
                (x) => x.topic === n.topic && x.subject === n.subject,
              ) &&
            posts.some((p) => id(p) === n.subject) &&
            ideas.some((i) => i.idea === n.body.idea),
        );
        const finding = findings
          .sort((a, b) => Date.parse(a.changed) - Date.parse(b.changed))
          .at(-1);
        const idea = ideas.find((x) => x.idea === finding?.body.idea);
        const formats = [...new Set(posts.map((x) => x.format))];
        const cohorts = [7, 3, 1, 14].map((age) => ({
          age,
          rows: checkpoint(
            history.filter((x) => x.source === k && x.format !== "Story"),
            age,
          ).filter((x) => x.views != null),
        }));
        const cohort = cohorts.find(
          (c) =>
            formats.filter(
              (f) => c.rows.filter((p) => p.format === f).length >= 3,
            ).length >= 2,
        );
        return (
          <section className="reading" key={k}>
            <div className="s-head">
              <h3>
                {k === "tiktok" ? <Music2 /> : <Instagram />}
                {platforms[k]}
              </h3>
              <small>
                {num(follower?.followers)} followers{" "}
                {follower && "· " + fmt(follower.day)}{" "}
                {accountRows.filter((x) => x.followers != null).length === 1 &&
                  "· Building history"}
              </small>
            </div>
            {finding && (
              <div className="prompt">
                {finding.body.summary}{" "}
                <a href={"#/social/ideas/" + idea.idea}>{idea.body.title} →</a>
              </div>
            )}
            <div className="signals">
              {["views", "likes", "comments", "saves", "gained"].map(
                (key, i) => {
                  const v = i === 4 ? gains : total(posts, key),
                    size = i === 4 ? days : posts.length;
                  return (
                    <div key={key}>
                      <small>
                        {
                          [
                            "Views",
                            "Likes",
                            "Comments",
                            "Saves",
                            "New followers",
                          ][i]
                        }
                      </small>
                      <b>{num(v.value)}</b>
                      <small>
                        {v.count}/{size} {i === 4 ? "days" : "posts"}
                        {v.count > 0 && v.count < size ? " · partial" : ""}
                        {i === 4 &&
                        end < today() &&
                        v.count === days &&
                        previous.count === days
                          ? " · " + signed(v.value - previous.value)
                          : ""}
                      </small>
                    </div>
                  );
                },
              )}
            </div>
            <details>
              <summary>ⓘ Lifetime post totals · Pacific dates</summary>
              <p>
                First four numbers cover recorded posts published in this
                period, excluding Stories. Ages vary. New followers are account
                gains on recorded days, compared with the preceding period only
                when complete. Today may change. A dash means unavailable.
              </p>
            </details>
            {top && (
              <div className="entry">
                <a className="entrylink" href={jump(top)}>
                  <Thumb post={top} />
                  <div>
                    <small>Most views · {fmt(top.published)}</small>
                    <strong>{brief(top)}</strong>
                    <small>
                      {num(top.views)} views · {num(top.likes)} likes ·{" "}
                      {num(top.comments)} comments · {num(top.saves)} saves
                    </small>
                  </div>
                </a>
                <a href={top.url} target="_blank" rel="noreferrer">
                  Original ↗
                </a>
              </div>
            )}
            {formats.length > 0 && (
              <details>
                <summary>Compare formats</summary>
                <p>
                  {cohort
                    ? "Around day " + cohort.age
                    : "Lifetime · mixed ages"}{" "}
                  · median views
                </p>
                {formats.map((f) => {
                  let a = (cohort?.rows || posts).filter(
                    (x) => x.format === f && x.views != null,
                  );
                  return (
                    <p key={f}>
                      {f} · {num(median(a.map((x) => x.views)))} views (
                      {a.length} posts)
                    </p>
                  );
                })}
                <p>
                  {formats.length === 1 ? (
                    "Only one format in this period. Widen the dates to compare."
                  ) : idea ? (
                    <>
                      Try “{idea.body.title}” as a {formats[0].toLowerCase()}{" "}
                      and a {formats[1].toLowerCase()} with the same first
                      image. Compare saves at day seven.
                    </>
                  ) : (
                    "Compare the same sketch as a still and a reveal before picking a format."
                  )}
                </p>
              </details>
            )}
            <details>
              <summary>Advanced analytics</summary>
              <Audience {...{ k, all, start, end }} />
            </details>
          </section>
        );
      })}
    </>
  );
}
function Context({ post, notes, reload }) {
  const subject = id(post),
    last = (t) => notes.findLast((n) => n.subject === subject && n.topic === t);
  const analysis = last("analysis")?.body,
    prior = last("context");
  const [error, set] = state("");
  return (
    <details>
      <summary>Creative notes</summary>
      {analysis && (
        <p>
          {analysis.summary} · Based on {analysis.inspected} ·{" "}
          {analysis.confidence} confidence
        </p>
      )}
      <form
        key={prior?.revision}
        onSubmit={async (e) => {
          e.preventDefault();
          const { error } = await db.rpc("social_context_note", {
            s: subject,
            expected: prior?.revision || 0,
            token: crypto.randomUUID(),
            b: Object.fromEntries(new FormData(e.currentTarget)),
          });
          set(error ? "Reload to check for changes." : "Saved");
          if (!error) reload();
        }}
      >
        <textarea
          name="summary"
          required
          aria-label="Context"
          defaultValue={prior?.body.summary}
          placeholder="Anything the cover misses?"
        />
        <button>Save context</button> {error}
      </form>
    </details>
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
  "Comments / 1k views": (p) => per(p.comments, p.views),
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
      a.source !== b.source
        ? a.source === "tiktok"
          ? -1
          : 1
        : read(a) == null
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
                AI ·{" "}
                {[p.social.purpose, p.social.secondary]
                  .filter(Boolean)
                  .join(" + ") || "Unclassified"}{" "}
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
            AI interpretation ·{" "}
            {[p.social.purpose, p.social.secondary]
              .filter(Boolean)
              .join(" + ") || "Unclassified"}{" "}
            · {p.social.confidence || "Unknown"} confidence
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
