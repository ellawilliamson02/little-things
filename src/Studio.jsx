import { createPortal } from "react-dom";
import React, { useState, useEffect, useRef } from "react";
import { ChartNoAxesCombined, X } from "lucide-react";
import { db } from "./sync";
import "./studio.css";

const zone = "America/Los_Angeles",
  today = () => new Date().toLocaleDateString("en-CA", { timeZone: zone });
const number = (n) => (n == null ? "—" : n.toLocaleString("en-US"));
const cash = (n, c) =>
  n == null
    ? "—"
    : (n / 100).toLocaleString("en-US", { style: "currency", currency: c });
const sum = (a, k) =>
  a.length && a.every((x) => x[k] != null)
    ? a.reduce((v, x) => v + x[k], 0)
    : null;
const ratio = (a, b) =>
  a == null || !b ? "—" : ((100 * a) / b).toFixed(1) + "%";
function median(a) {
  const v = a.filter((x) => x != null).sort((x, y) => x - y);
  return v.length
    ? (v[Math.floor(v.length / 2)] + v[Math.floor((v.length - 1) / 2)]) / 2
    : null;
}
function groups(rows, key) {
  return Object.entries(Object.groupBy(rows, key));
}
const age = (p) => (Date.parse(p.day) - Date.parse(p.published)) / 86400000;
function Grid({ labels, rows }) {
  return rows.length ? (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {labels.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j}>
                  {typeof v === "number" ? number(v) : (v ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p>No observations in this range.</p>
  );
}
function Plot({ rows, field }) {
  const points = rows.filter((x) => x[field] != null);
  if (!points.length) return <p>No {field} reported.</p>;
  const values = points.map((x) => x[field]),
    lo = Math.min(...values),
    hi = Math.max(...values);
  const start = Date.parse(rows[0].day),
    span = Date.parse(rows.at(-1).day) - start;
  return (
    <>
      <svg viewBox="0 0 320 68" role="img" aria-label={field + " by day"}>
        {[10, 34, 58].map((y) => (
          <path key={y} d={"M6 " + y + "H314"} stroke="var(--line)" />
        ))}
        {points.map((x, i) => {
          const px = (p) =>
              8 + (304 * (Date.parse(p.day) - start)) / (span || 1),
            py = (p) =>
              hi === lo ? 34 : 58 - (48 * (p[field] - lo)) / (hi - lo),
            prev = points[i - 1];
          return (
            <g key={x.day}>
              {prev &&
                Date.parse(x.day) - Date.parse(prev.day) === 86400000 && (
                  <line
                    x1={px(prev)}
                    y1={py(prev)}
                    x2={px(x)}
                    y2={py(x)}
                    stroke="var(--accent)"
                  />
                )}
              <circle cx={px(x)} cy={py(x)} r="3" fill="var(--accent)">
                <title>
                  {x.day} · {number(x[field])}
                </title>
              </circle>
            </g>
          );
        })}
      </svg>
      <p>
        {points.length === 1
          ? "Only one reading"
          : number(values[0]) + " → " + number(values.at(-1))}{" "}
        · {points[0].day} to {points.at(-1).day}
      </p>
    </>
  );
}
async function read(days) {
  const date = new Date(today() + "T00:00Z");
  date.setUTCDate(date.getUTCDate() - days + 1);
  const rows = [];
  for (let i = 0; ; i += 500) {
    const { data, error } = await db
      .from("studio_data")
      .select("*")
      .gte("day", date.toISOString().slice(0, 10))
      .order("day")
      .order("source")
      .order("kind")
      .order("entity")
      .range(i, i + 499);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 500) break;
  }
  const { data, error } = await db
    .from("studio_sync")
    .select("*")
    .order("source");
  if (error || !data.length) throw Error();
  return { rows, status: data };
}
export default function Studio({ closeMenu }) {
  const dialog = useRef(),
    [member, setMember] = useState(false),
    [open, show] = useState(false),
    [days, range] = useState(30),
    [platform, filter] = useState("All"),
    [result, set] = useState(null),
    [post, choose] = useState(""),
    [at, setAge] = useState(7);
  useEffect(() => {
    let live = true;
    db.from("studio_members")
      .select("user_id")
      .limit(1)
      .then(({ data }) => {
        if (live) setMember(!!data?.length);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    let live = true;
    set(null);
    read(days)
      .then((v) => {
        if (live) set(v);
      })
      .catch(() => {
        if (live) set({ error: true });
      });
    return () => {
      live = false;
    };
  }, [open, days]);
  if (!member) return null;
  const rows = result?.rows || [],
    social = rows.filter((x) => platform === "All" || x.source === platform),
    accounts = social.filter((x) => x.kind === "account"),
    posts = social.filter((x) => x.kind === "post");
  const id = (p) => p.source + p.entity,
    latest = (a) => groups(a, id).map(([, v]) => v.at(-1));
  const recent = latest(posts).sort((a, b) =>
      b.published.localeCompare(a.published),
    ),
    selected = recent.find((x) => id(x) === post) || recent[0],
    history = posts.filter((x) => id(x) === id(selected));
  const forms = latest(rows.filter((x) => x.kind === "form")),
    sales = rows.filter((x) => x.kind === "sales");
  const timeline = groups(
    [...recent, ...rows.filter((x) => ["sales", "signups"].includes(x.kind))],
    (x) => x.published || x.day,
  )
    .filter(
      ([d]) =>
        d >=
        new Date(Date.parse(today()) - (days - 1) * 86400000)
          .toISOString()
          .slice(0, 10),
    )
    .sort(([a], [b]) => b.localeCompare(a));
  return (
    <>
      <button
        onClick={() => {
          closeMenu();
          show(true);
          dialog.current.showModal();
        }}
      >
        <ChartNoAxesCombined />
        Studio
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          aria-label="Studio"
          className="studio"
          onClose={() => {
            show(false);
            set(null);
          }}
        >
          <div className="toolbar">
            <h2>Studio</h2>
            <button
              aria-label="Close Studio"
              onClick={() => dialog.current.close()}
            >
              <X />
            </button>
          </div>
          <div className="tools">
            <select
              aria-label="Date range"
              value={days}
              onChange={(e) => range(+e.target.value)}
            >
              {[7, 30, 90].map((d) => (
                <option value={d} key={d}>
                  Last {d} days
                </option>
              ))}
            </select>
            <select
              aria-label="Platform"
              value={platform}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="All">Both platforms</option>
              <option value="instagram">Instagram</option>
              <option value="tiktok">TikTok</option>
            </select>
          </div>
          {!result ? (
            <p>Reading Studio…</p>
          ) : result.error ? (
            <p>Couldn’t read Studio. Reconnect or check access and reopen.</p>
          ) : (
            <>
              <p>
                Pacific time · Today is partial. A dash means unavailable.
                Platform filters apply to social data.
              </p>
              <div className="tiles">
                {groups(sales, (x) => x.mode + x.currency).map(([key, a]) => (
                  <article key={key}>
                    <strong>
                      {a[0].mode === "payment"
                        ? "One-time orders"
                        : "Subscription payments"}
                    </strong>
                    <h2>{cash(sum(a, "gross"), a[0].currency)}</h2>
                    <p>
                      {sum(a, "orders")} paid · gross before fees and refunds
                    </p>
                  </article>
                ))}
                {forms.map((f) => (
                  <article key={f.entity}>
                    <strong>{f.title}</strong>
                    <h2>{f.completed}</h2>
                    <p>Lifetime completions · {number(f.views)} views</p>
                  </article>
                ))}
              </div>
              <h3>Audience</h3>
              <div className="tiles">
                {groups(accounts, (x) => x.source).map(([s, a]) => {
                  const last = a.findLast((x) => x.followers != null);
                  return (
                    <article key={s}>
                      <strong>{s}</strong>
                      <h2>
                        {number(last?.followers)} <small>followers</small>
                      </h2>
                      <Plot rows={a} field="followers" />
                    </article>
                  );
                })}
              </div>
              <details>
                <summary>Daily account metrics</summary>
                <Grid
                  labels={[
                    "Day",
                    "Platform",
                    "Followers",
                    "Gained",
                    "Lost",
                    "Views",
                    "Reach",
                    "Profile visits",
                  ]}
                  rows={accounts
                    .slice()
                    .reverse()
                    .map((x) => [
                      x.day,
                      x.source,
                      x.followers,
                      x.gained,
                      x.lost,
                      x.views,
                      x.reach,
                      x.visits,
                    ])}
                />
              </details>
              <h3>Recent posts</h3>
              <p>
                Latest lifetime totals observed in range. Select a date to
                inspect a post.
              </p>
              <Grid
                labels={[
                  "Published",
                  "Original",
                  "Format",
                  "Views",
                  "Reach",
                  "Likes",
                  "Comments",
                  "Shares",
                  "Saves",
                  "Follows",
                  "Likes / views",
                  "Observed",
                ]}
                rows={recent.map((x) => [
                  <button
                    aria-pressed={x === selected}
                    onClick={() => choose(id(x))}
                  >
                    {x.published}
                  </button>,
                  <a href={x.url} target="_blank" rel="noreferrer">
                    {x.source} ↗
                  </a>,
                  x.format,
                  x.views,
                  x.reach,
                  x.likes,
                  x.comments,
                  x.shares,
                  x.saves,
                  x.follows,
                  ratio(x.likes, x.views),
                  x.day,
                ])}
              />
              {selected && (
                <article>
                  <strong>
                    {selected.source} · {selected.published} · Lifetime views
                  </strong>
                  <Plot rows={history} field="views" />
                  {history.length === 1 && (
                    <p>Growth needs a second daily observation.</p>
                  )}
                </article>
              )}
              <h3>Video & slideshow</h3>
              <select
                aria-label="Post age"
                value={at}
                onChange={(e) => setAge(+e.target.value)}
              >
                {[...new Set([1, 7, 30, ...posts.map(age)])]
                  .sort((a, b) => a - b)
                  .map((n) => (
                    <option key={n} value={n}>
                      Day {n} after publication
                    </option>
                  ))}
              </select>
              <p>
                Median lifetime views at the same calendar age. Missing views
                excluded.
              </p>
              <Grid
                labels={["Platform", "Format", "Median views", "Sample"]}
                rows={["instagram", "tiktok"]
                  .filter((s) => platform === "All" || s === platform)
                  .flatMap((s) =>
                    ["Video", "Slideshow"].map((f) => {
                      const a = posts.filter(
                        (x) =>
                          x.source === s &&
                          x.format === f &&
                          age(x) === at &&
                          x.views != null,
                      );
                      return [s, f, median(a.map((x) => x.views)), a.length];
                    }),
                  )}
              />
              <h3>Product interest</h3>
              <p>Tally · lifetime figures as of each observation</p>
              <Grid
                labels={[
                  "Form",
                  "Views",
                  "Starts",
                  "Completed",
                  "Completed / starts",
                  "Completed / views",
                  "As of",
                ]}
                rows={forms.map((x) => [
                  x.title,
                  x.views,
                  x.starts,
                  x.completed,
                  ratio(x.completed, x.starts),
                  ratio(x.completed, x.views),
                  x.day,
                ])}
              />
              <h3>Paid orders</h3>
              <p>
                Stripe · reported products only. Gross before refunds and fees.
              </p>
              <Grid
                labels={["Product", "Type", "Orders", "Gross", "Refunds"]}
                rows={groups(sales, (x) =>
                  [x.entity, x.mode, x.currency].join("/"),
                ).map(([, a]) => {
                  const x = a[0];
                  return [
                    x.title,
                    x.mode === "payment" ? "One-time" : "Subscription",
                    sum(a, "orders"),
                    cash(sum(a, "gross"), x.currency),
                    cash(sum(a, "refunds"), x.currency),
                  ];
                })}
              />
              <h3>Shared timeline</h3>
              <p>Activity on the same day does not establish attribution.</p>
              <Grid
                labels={[
                  "Day",
                  "Posts published",
                  "Form completions",
                  "One-time orders",
                  "Subscription payments",
                ]}
                rows={timeline.map(([d, a]) => [
                  d,
                  a.filter((x) => x.kind === "post").length || null,
                  sum(
                    a.filter((x) => x.kind === "signups"),
                    "completed",
                  ),
                  ...["payment", "subscription"].map((m) =>
                    sum(
                      a.filter((x) => x.mode === m),
                      "orders",
                    ),
                  ),
                ])}
              />
              <h3>Last successful refresh</h3>
              {result.status.map((x) => (
                <p key={x.source}>
                  {x.source} ·{" "}
                  {x.succeeded
                    ? new Date(x.succeeded).toLocaleString("en-US", {
                        timeZone: zone,
                      })
                    : "Never"}{" "}
                  {x.issue && <b> · {x.issue}</b>}
                </p>
              ))}
            </>
          )}
        </dialog>,
        document.querySelector(".app"),
      )}
    </>
  );
}
