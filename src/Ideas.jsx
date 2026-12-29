import { savedIdeas } from "./social";
import React, { useState, useRef, useEffect } from "react";
import {
  GripVertical,
  Heart,
  Plus,
  Check,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  PenLine,
  SkipForward,
  Star,
  Shirt,
  Frame,
  Palette,
  Flower2,
  Scissors,
  Mail,
  Coffee,
  BookOpen,
} from "lucide-react";
import { purposes, id, platforms } from "./social";
import { db } from "./sync";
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
function LegacyEditor({ row, close, save }) {
  const [body, edit] = useState(row.body),
    [why, note] = useState("");
  return (
    <form
      className="paper revise"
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

const tabs = ["All ideas", "Mine", "Saved Ideas", "Made", "Skipped"];
const choices = [
  "Not my style",
  "Too much work",
  "Already done it",
  "Not right now",
];
const key = () => crypto.randomUUID();
export function latestIdeas(revisions, notes) {
  const map = new Map();
  for (let r of revisions) {
    const old = map.get(r.idea);
    const extra = notes.findLast(
      (n) => n.topic === "enrichment" && n.subject === r.idea,
    )?.body;
    const body = { ...r.body };
    if (extra && extra.expectedIdea === r.revision) {
      body.purpose = extra.purpose;
      body.direction = extra.summary;
    }
    map.set(r.idea, {
      ...r,
      body,
      mine: old?.mine ?? r.human,
      original: old?.original ?? r.body.title,
      rank: Number(body.rank ?? old?.rank ?? map.size * 100),
    });
  }
  return [...map.values()].sort(
    (a, b) => a.rank - b.rank || a.idea.localeCompare(b.idea),
  );
}
function Motif({ title }) {
  const Icon =
    [
      [/pajama|cuff/i, Shirt],
      [/frame|wall/i, Frame],
      [/color|palette/i, Palette],
      [/dot|crochet/i, Scissors],
      [/mail|envelope/i, Mail],
      [/matcha|cup/i, Coffee],
      [/page|book/i, BookOpen],
      [/star/i, Star],
    ].find(([r]) => r.test(title))?.[1] || Flower2;
  return (
    <span className="motif">
      <Icon strokeWidth={1.45} size={28} />
    </span>
  );
}
export default function Ideas({
  batch,
  legacy,
  revisions,
  notes,
  posts,
  reload,
  focus,
}) {
  const [tab, setTab] = useState(0),
    [purpose, setPurpose] = useState(""),
    [input, type] = useState(""),
    [editing, edit] = useState(),
    [notice, notify] = useState(""),
    [busy, lock] = useState(false),
    [error, warn] = useState(""),
    [target, hover] = useState();
  const drag = useRef(),
    pending = useRef();
  const [heart, setHeart] = useState(null);
  useEffect(() => {
    if (batch) {
      setTab(0);
      setPurpose("");
    }
  }, [batch]);
  const savedIds = savedIdeas(revisions);
  const all = latestIdeas(revisions, notes);
  const unfinished = all.filter(
    (r) => !["completed", "skipped"].includes(r.body.status),
  );
  const active = unfinished.filter((r) => !savedIds.has(r.idea));
  const visible = (
    tab === 2
      ? all.filter((r) => savedIds.has(r.idea))
      : tab >= 3
        ? all.filter(
            (r) => r.body.status === (tab === 3 ? "completed" : "skipped"),
          )
        : tab === 1
          ? unfinished.filter((r) => r.mine)
          : active
  ).filter(
    ({ body: b }) => !purpose || [b.purpose, b.secondary].includes(purpose),
  );
  useEffect(() => {
    if (!focus) return;
    const r = all.find((x) => x.idea === focus);
    if (r)
      setTab(
        savedIds.has(focus)
          ? 2
          : r.body.status === "completed"
            ? 3
            : r.body.status === "skipped"
              ? 4
              : 0,
      );
  }, [focus, !!all.length]);
  useEffect(() => {
    if (focus)
      document.getElementById(focus)?.scrollIntoView({ block: "center" });
  }, [focus, revisions, tab]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  async function write(r, body, why) {
    if (busy) return;
    lock(true);
    if (["Saved", "Unsaved"].includes(why)) setHeart(r.idea);
    notify("");
    warn("");
    const sig = JSON.stringify([r?.idea, r?.revision, body, why]);
    if (pending.current?.sig !== sig)
      pending.current = { sig, i: r?.idea || key(), token: key() };
    let { i, token } = pending.current;
    try {
      const { data, error } = await db.rpc("social_edit", {
        i,
        expected: r?.revision || 0,
        token,
        draft: body,
        why,
      });
      if (error || data !== (r?.revision || 0) + 1) throw error;
      pending.current = null;
      if (!r) {
        type((v) => (v === body.title ? "" : v));
        setTab(0);
        setPurpose("");
      }
      edit(null);
      if (why === "Saved")
        notify("Saved ♡ We’ll suggest more ideas like this for Ella.");
      if (why === "Skipped")
        notify("Skipped. We’ll suggest fewer ideas like this for Ella.");
      if (why === "Unsaved") notify("Removed from Saved Ideas.");
      reload({ idea: i, revision: data, human: true, reason: why, body });
    } catch {
      warn("Couldn’t save. Reload to check for changes, then try again.");
    } finally {
      setHeart(null);
      lock(false);
    }
  }
  function move(r, to) {
    const from = active.indexOf(r);
    if (from === to || to < 0 || to >= active.length) return;
    const anchor = active[to].rank,
      sign = to > from ? 1 : -1;
    const rank =
      (anchor + (active[to + sign]?.rank ?? anchor + 200 * sign)) / 2;
    write(r, { ...r.body, rank: String(rank) }, "Reordered");
  }
  function card(r) {
    const b = r.body,
      saved = savedIds.has(r.idea) !== (heart === r.idea),
      idx = active.indexOf(r);
    const patch = (obj, why) => write(r, { ...b, ...obj }, why);
    return (
      <article
        key={r.idea}
        id={r.idea}
        className={
          "slip " +
          (target === r.idea ? "landing " : "") +
          (focus === r.idea ? "chosen" : "")
        }
      >
        <div className="sliptop">
          {idx >= 0 && (
            <button
              className="handle"
              aria-label={"Move " + b.title}
              onPointerDown={(e) => {
                if (busy) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = r;
              }}
              onPointerMove={(e) => {
                if (!drag.current) return;
                hover(
                  document
                    .elementFromPoint(e.clientX, e.clientY)
                    ?.closest("article")?.id,
                );
                if (e.clientY > innerHeight - 50 || e.clientY < 60)
                  window.scrollBy(0, e.clientY < 60 ? -18 : 18);
              }}
              onPointerCancel={() => {
                drag.current = null;
                hover(null);
              }}
              onPointerUp={(e) => {
                const dest = document
                  .elementFromPoint(e.clientX, e.clientY)
                  ?.closest("article")?.id;
                if (drag.current)
                  move(
                    r,
                    active.findIndex((x) => x.idea === dest),
                  );
                hover(null);
                drag.current = null;
              }}
              onKeyDown={(e) => {
                if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                  e.preventDefault();
                  move(r, idx + (e.key === "ArrowUp" ? -1 : 1));
                }
              }}
            >
              <GripVertical size={17} />
            </button>
          )}
          <small>
            {[
              r.mine ? "Mine" : null,
              b.purpose || (!r.mine ? "Suggestion" : null),
              b.format,
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </div>
        <div className="heading">
          <Motif title={b.title} />
          <h3>{b.title}</h3>
        </div>
        {b.concept && <p>{b.concept}</p>}
        {b.reason && <p className="why">{b.reason}</p>}
        {b.skip && <small>{b.skip}</small>}
        {b.post && <a href={"#/social/posts/" + b.post}>See how it did ↗</a>}
        {editing?.idea === r.idea ? (
          <form
            className="revise"
            onSubmit={(e) => {
              e.preventDefault();
              let v = Object.fromEntries(new FormData(e.currentTarget));
              write(editing, { ...editing.body, ...v }, "Edited");
            }}
          >
            {r.mine && <small>Original · {r.original}</small>}
            <label>
              Idea
              <textarea
                name="title"
                required
                defaultValue={editing.body.title}
              />
            </label>
            <label>
              Creative notes
              <textarea
                name="direction"
                defaultValue={editing.body.direction}
              />
            </label>
            <details className="moreFields">
              <summary>Creative direction, links & timing</summary>
              <div className="revise">
                {Object.entries({
                  concept: "What to make",
                  reason: "Why try it",
                  hook: "Opening",
                  progression: "Sequence",
                  payoff: "Ending",
                  format: "Format",
                  effort: "Time",
                  purpose: "Purpose",
                  secondary: "Also",
                  platform: "Platform",
                  day: "Date",
                  link: "Inspiration link",
                  image: "Image URL",
                  publishedUrl: "Published post URL",
                }).map(([k, label]) => {
                  const options = ["purpose", "secondary"].includes(k)
                    ? purposes
                    : k === "platform"
                      ? ["tiktok", "instagram", "both"]
                      : null;
                  return (
                    <label key={k}>
                      {label}
                      {options ? (
                        <select name={k} defaultValue={editing.body[k] || ""}>
                          <option value="">None</option>
                          {options.map((x) => (
                            <option key={x} value={x}>
                              {platforms[x] || x}
                            </option>
                          ))}
                        </select>
                      ) : [
                          "title",
                          "concept",
                          "direction",
                          "reason",
                          "progression",
                        ].includes(k) ? (
                        <textarea
                          name={k}
                          required={k === "title"}
                          defaultValue={editing.body[k]}
                        />
                      ) : (
                        <input
                          name={k}
                          type={
                            k === "day"
                              ? "date"
                              : ["link", "image", "publishedUrl"].includes(k)
                                ? "url"
                                : "text"
                          }
                          defaultValue={editing.body[k]}
                        />
                      )}
                    </label>
                  );
                })}
              </div>
            </details>
            <button className="primary">Save changes</button>
            <button type="button" onClick={() => edit(null)}>
              Cancel
            </button>
            <button
              type="button"
              hidden={legacy}
              onClick={() => {
                if (confirm("Delete this idea and its history?"))
                  write(editing, { status: "deleted" }, "Removed");
              }}
            >
              Delete
            </button>
          </form>
        ) : (
          <>
            <details>
              <summary>
                Details <ChevronDown size={14} />
              </summary>
              {[
                "direction",
                "hook",
                "progression",
                "payoff",
                "effort",
                "secondary",
                "platform",
                "day",
              ].map((k) => b[k] && <p key={k}>{b[k]}</p>)}
              {/^https:\/\//.test(b.link) && (
                <a href={b.link} target="_blank" rel="noreferrer">
                  Inspiration ↗
                </a>
              )}
              {/^https:\/\//.test(b.image) && (
                <a href={b.image} target="_blank" rel="noreferrer">
                  View inspiration image ↗
                </a>
              )}
              {idx >= 0 && (
                <div>
                  <button disabled={!idx} onClick={() => move(r, idx - 1)}>
                    <ArrowUp size={15} /> Earlier
                  </button>{" "}
                  <button
                    disabled={idx === active.length - 1}
                    onClick={() => move(r, idx + 1)}
                  >
                    <ArrowDown size={15} /> Later
                  </button>
                </div>
              )}
              {b.status === "completed" && !b.post && (
                <select
                  aria-label="Link a published post"
                  value=""
                  onChange={(e) =>
                    patch({ post: e.target.value }, "Linked publication")
                  }
                >
                  <option value="">Link a published post…</option>
                  {posts.map((p) => (
                    <option key={id(p)} value={id(p)}>
                      {p.published} · {platforms[p.source]} · {p.title}
                    </option>
                  ))}
                </select>
              )}
            </details>
            <div className="actions">
              <button onClick={() => edit(r)}>
                <PenLine />
                Edit
              </button>
              {unfinished.includes(r) ? (
                <button
                  disabled={busy}
                  onClick={() => patch({ status: "completed" }, "Made")}
                >
                  <Check />
                  Made
                </button>
              ) : (
                <button
                  disabled={busy}
                  onClick={() =>
                    patch(
                      { status: "suggested", skip: "", post: "" },
                      "Restored",
                    )
                  }
                >
                  Restore
                </button>
              )}
            </div>
            {(idx >= 0 || savedIds.has(r.idea)) && (
              <div className="decisions">
                <button
                  disabled={busy}
                  aria-busy={heart === r.idea}
                  className="love"
                  aria-pressed={saved}
                  onClick={() =>
                    patch(
                      {
                        status:
                          b.status === "approved" ? "suggested" : b.status,
                      },
                      saved ? "Unsaved" : "Saved",
                    )
                  }
                >
                  <Heart size={17} fill={saved ? "currentColor" : "none"} />
                  {saved ? "Unsave" : "Save"}
                </button>
                {idx >= 0 && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      patch(
                        { status: "skipped", skip: "Not my style" },
                        "Skipped",
                      )
                    }
                  >
                    <SkipForward size={17} />
                    Skip
                  </button>
                )}
              </div>
            )}
            {b.status === "skipped" && (
              <label>
                Why skip?
                <select
                  disabled={busy}
                  value={b.skip || ""}
                  onChange={(e) =>
                    patch({ skip: e.target.value }, "Updated skip reason")
                  }
                >
                  <option value="">Just skip</option>
                  {choices.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
      </article>
    );
  }
  const home = !tab && !purpose;
  const after = active[2]?.rank ?? active.at(-1)?.rank ?? 0;
  return (
    <div className="board">
      {legacy ? (
        editing?.create ? (
          <LegacyEditor
            row={editing}
            close={() => edit(null)}
            save={(_, body, why) => write(null, body, why)}
          />
        ) : (
          <button
            className="primary"
            style={{ marginTop: 16 }}
            onClick={() =>
              edit({
                create: true,
                body: {
                  purpose: purposes[0],
                  platform: "both",
                  status: "suggested",
                },
              })
            }
          >
            Add idea
          </button>
        )
      ) : (
        <form
          className="capture"
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim())
              write(
                null,
                {
                  title: input,
                  status: "suggested",
                  rank: String((after + (active[3]?.rank ?? after + 200)) / 2),
                },
                "Added",
              );
          }}
        >
          <PenLine size={20} />
          <input
            aria-label="New idea"
            value={input}
            maxLength={900}
            placeholder="Jot down an idea…"
            onChange={(e) => type(e.target.value)}
          />
          <button aria-label="Add idea" disabled={busy}>
            <Plus />
          </button>
        </form>
      )}
      <div className="boardtabs">
        {tabs.map((x, i) => (
          <button
            key={x}
            aria-pressed={i === tab}
            onClick={() => {
              setTab(i);
              setPurpose("");
            }}
          >
            {x}
          </button>
        ))}
        <select
          aria-label="Purpose"
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
        >
          <option value="">All purposes</option>
          {purposes.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {notice && (
        <div className="ideaNotice" role="status">
          {notice}
        </div>
      )}
      {error && (
        <p className="saveError" role="alert">
          {error}
        </p>
      )}
      {home && (
        <h2>
          Try next <span>✳</span>
        </h2>
      )}
      <div className={home ? "ideaGrid priorityGrid" : "ideaGrid"}>
        {visible.slice(0, home ? 3 : undefined).map(card)}
      </div>
      {home && visible.length > 3 && (
        <>
          <h2>More ideas</h2>
          <div className="ideaGrid">{visible.slice(3).map(card)}</div>
        </>
      )}
      {!visible.length && (
        <p className="note">
          {home
            ? "You’re caught up. Fresh suggestions will appear here after the next AI update."
            : "No ideas here yet."}
        </p>
      )}
    </div>
  );
}
