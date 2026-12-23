import React, { useState } from "react";
import { db } from "./sync";
import { today, shift, platforms, purposes, id, fmt } from "./social";
import { Thumb } from "./Social.jsx";
const options = {
  platform: ["instagram", "tiktok", "both"],
  purpose: purposes,
  secondary: ["", ...purposes],
  status: ["suggested", "approved", "completed", "skipped"],
};
const labels = {
  day: "Publication date",
  platform: "Platform",
  format: "Format",
  status: "Status",
  title: "Working title",
  hook: "Opening hook or first frame",
  concept: "Creative concept",
  progression: "Visual progression",
  payoff: "Payoff",
  purpose: "Primary purpose",
  secondary: "Secondary purpose",
  reason: "Why try this?",
  effort: "Production effort",
};
function Editor({ row, close, save }) {
  const [body, edit] = useState(row.body),
    [why, note] = useState("");
  return (
    <form
      className="paper editor"
      onSubmit={(e) => {
        e.preventDefault();
        save(row, body, why || "Edited by planner owner");
      }}
    >
      <h3>{row.revision ? "Edit idea" : "New idea"}</h3>
      {Object.entries(labels).map(([k, label]) => {
        let props = {
          required: k !== "secondary",
          value: body[k] || "",
          onChange: (e) => edit({ ...body, [k]: e.target.value }),
        };
        return (
          <label
            key={k}
            className={
              [
                "title",
                "concept",
                "progression",
                "hook",
                "payoff",
                "reason",
              ].includes(k)
                ? "wide"
                : ""
            }
          >
            {label}
            {options[k] ? (
              <select {...props}>
                {options[k].map((x) => (
                  <option key={x} value={x}>
                    {platforms[x] || x || "None"}
                  </option>
                ))}
              </select>
            ) : ["day", "title", "format", "effort"].includes(k) ? (
              <input type={k === "day" ? "date" : "text"} {...props} />
            ) : (
              <textarea {...props} />
            )}
          </label>
        );
      })}
      <label className="wide">
        Revision note
        <input value={why} onChange={(e) => note(e.target.value)} />
      </label>
      <div className="s-tools wide">
        <button className="primary">Save idea</button>
        <button type="button" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
export default function Calendar({ posts, platform, revisions, reload }) {
  const [editing, set] = useState(),
    [busy, wait] = useState(false),
    [msg, say] = useState(""),
    [offset, move] = useState(0);
  const start = shift(today(), offset),
    days = Array.from({ length: 14 }, (_, i) => shift(start, i));
  const current = [
    ...new Map(revisions.map((r) => [r.idea, r])).values(),
  ].filter(
    (x) => platform === "both" || [platform, "both"].includes(x.body.platform),
  );
  function open(row) {
    say("");
    set(row);
    window.scrollTo(0, 0);
  }
  function blank(day) {
    return {
      idea: crypto.randomUUID(),
      revision: 0,
      body: { day, platform, status: "suggested", purpose: purposes[0] },
    };
  }
  async function save(row, body, why) {
    if (busy) return;
    wait(true);
    const { error } = await db.rpc("social_edit", {
      i: row.idea,
      expected: row.revision,
      token: crypto.randomUUID(),
      draft: body,
      why,
    });
    wait(false);
    if (error) {
      say(
        "Could not save. Check your connection and reload before retrying a changed idea.",
      );
      return;
    }
    set(null);
    say("Saved for " + body.day + ". Human edits are protected.");
    move(
      Math.floor(
        (Date.parse(body.day) - Date.parse(today())) / (14 * 86400000),
      ) * 14,
    );
    reload();
  }
  const published = (p) => (
    <a className="published" key={id(p)} href={"#/social/posts/" + id(p)}>
      <Thumb post={p} />
      <span>
        <small>
          Published · {platforms[p.source]} · {fmt(p.published)}
        </small>
        {p.title || p.format}
      </span>
    </a>
  );
  return (
    <>
      <div className="s-tools">
        <h3>
          {fmt(start)} – {fmt(days[13])}
        </h3>
        <button className="pill" onClick={() => move(offset - 14)}>
          ← Earlier
        </button>
        <button onClick={() => move(0)}>Today</button>
        <button className="pill" onClick={() => move(offset + 14)}>
          Later →
        </button>
        <button className="primary" onClick={() => open(blank(start))}>
          + New idea
        </button>
      </div>
      <p className="note">
        A two-week plan in Pacific time. Suggestions are creative hypotheses.
        Approval only updates this calendar.
      </p>
      {msg && <p role="status">{msg}</p>}
      {editing ? (
        <Editor
          key={editing.idea}
          row={editing}
          close={() => set(null)}
          save={save}
        />
      ) : (
        <>
          {offset === 0 && posts.length > 0 && (
            <div className="recent">
              {posts
                .filter((x) => x.published < start)
                .slice(0, 3)
                .map(published)}
            </div>
          )}
          <div className="fortnight">
            {days.map((day) => (
              <section
                key={day}
                className={"daycard " + (day === today() ? "now" : "")}
              >
                <div className="s-head">
                  <b>
                    {new Date(day + "T12:00Z").toLocaleDateString("en-US", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      timeZone: "UTC",
                    })}
                  </b>
                  <button
                    aria-label={"Add idea " + day}
                    onClick={() => open(blank(day))}
                  >
                    +
                  </button>
                </div>
                {posts.filter((p) => p.published === day).map(published)}
                {current
                  .filter((x) => x.body.day === day)
                  .map((r) => {
                    let d = r.body;
                    return (
                      <details className="idea" key={r.idea}>
                        <summary>
                          <small>
                            {r.human ? "Human" : "AI"} · {d.status}
                          </small>
                          <strong>{d.title}</strong>
                          <small>
                            {platforms[d.platform] || "Both"} · {d.format}
                          </small>
                        </summary>
                        {Object.keys(labels)
                          .filter(
                            (k) =>
                              ![
                                "day",
                                "title",
                                "platform",
                                "format",
                                "status",
                              ].includes(k) && d[k],
                          )
                          .map((k) => (
                            <p key={k}>
                              <b>{labels[k]}</b> {d[k]}
                            </p>
                          ))}
                        <div className="s-tools">
                          <button onClick={() => open(r)}>Edit / move</button>
                          <button
                            onClick={() =>
                              open({ ...r, body: blank(day).body })
                            }
                          >
                            Replace
                          </button>
                          {["approved", "completed", "skipped"]
                            .filter((s) => s !== d.status)
                            .map((s) => (
                              <button
                                disabled={busy}
                                key={s}
                                onClick={() =>
                                  save(r, { ...d, status: s }, "Marked " + s)
                                }
                              >
                                {
                                  {
                                    approved: "Approve",
                                    completed: "Complete",
                                    skipped: "Skip",
                                  }[s]
                                }
                              </button>
                            ))}
                        </div>
                        <details>
                          <summary>Revision history ({r.revision})</summary>
                          {revisions
                            .filter((x) => x.idea === r.idea)
                            .reverse()
                            .map((x) => (
                              <p key={x.revision}>
                                v{x.revision} · {x.human ? "Human" : "AI"} ·{" "}
                                {x.body.title} · {x.body.day} · {x.body.status}{" "}
                                · {x.reason}
                              </p>
                            ))}
                        </details>
                      </details>
                    );
                  })}
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
