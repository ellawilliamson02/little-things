import Notes from "./Notes";
import Calendar from "./Calendar";
import Grip from "./Grip";
import Projects from "./Projects";
import { FolderHeart } from "lucide-react";
import Social from "./Social.jsx";
import { db } from "./sync";
import { ChartNoAxesCombined } from "lucide-react";
import React, { useState as state, useRef, useEffect } from "react";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Star,
  Plus,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  MoreHorizontal,
  Repeat2,
  GripVertical,
  Check,
  Menu,
  X,
  CalendarDays,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Notebook,
  CalendarRange,
  Cloud,
  StickyNote,
} from "lucide-react";
import {
  initial,
  dateKey,
  noon,
  shift,
  first,
  fmt,
  finish,
  section,
  id,
} from "./model";
import { Editor, Preferences, Picks, Sheet } from "./Editors";
import { Brand, Cat, Cup } from "./Art";
const horizons = ["day", "This week", "Someday", "Other dates", "Completed"];
function Row({
  t,
  items,
  index,
  p,
  day,
  today,
  open,
  commit,
  toggle,
  trash,
  move,
  startDrop,
}) {
  const [editing, E] = state(false),
    [value, V] = state(""),
    [dx, D] = state(0);
  const origin = useRef(),
    cat = p.categories.find((c) => c.id === t.cat);
  function edit() {
    E(true);
    V(t.title);
  }
  function change(v) {
    return commit({ [t.id]: { changed: true, ...v } }, "Updated");
  }
  function rename() {
    if (value.trim() && value.trim() !== t.title)
      change({ title: value.trim() });
    E(false);
  }
  const sub = t.sub || [],
    late = t.due && t.due < today && !t.done;
  return (
    <div className="swipe" data-row={t.id}>
      {dx !== 0 && (
        <div className={"under " + (dx > 0 ? "right" : "left")}>
          {dx > 0 ? (t.done ? "Reopen" : "Done") : "Delete"}
        </div>
      )}
      <div
        className={"row " + (t.done ? "done" : "")}
        style={{ transform: dx ? "translateX(" + dx + "px)" : "" }}
        onTouchStart={(e) => {
          origin.current = e.target.closest("input,.grip")
            ? null
            : e.touches[0];
        }}
        onTouchMove={(e) => {
          let a = origin.current,
            b = e.touches[0];
          if (!a) return;
          if (Math.abs(a.clientY - b.clientY) > 22) {
            origin.current = null;
            D(0);
            return;
          }
          D(Math.max(-105, Math.min(105, b.clientX - a.clientX)));
        }}
        onTouchEnd={() => {
          if (dx > 72) toggle(t);
          else if (dx < -72) trash(t);
          D(0);
        }}
        onTouchCancel={() => D(0)}
      >
        <Grip
          label="Reorder task"
          selector="[data-row],[data-bucket],[data-date]"
          tap={() => move(t, items, index)}
          drop={(target) => startDrop(t, items, target)}
        />
        <button
          className="tick"
          aria-label={(t.done ? "Reopen " : "Complete ") + t.title}
          onClick={() => toggle(t)}
        >
          <span>{!!t.done && <Check size={16} />}</span>
        </button>
        <div className="body">
          {editing ? (
            <input
              className="inline"
              aria-label="Edit title"
              autoFocus
              value={value}
              onChange={(e) => V(e.target.value)}
              onBlur={rename}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") {
                  e.preventDefault();
                  E(false);
                }
              }}
            />
          ) : (
            <button
              className="task"
              onClick={edit}
              onKeyDown={(e) => {
                if (e.code === "Space") {
                  e.preventDefault();
                  toggle(t);
                }
                if (e.key === "e") edit();
              }}
            >
              {t.title}
            </button>
          )}
          <div className="meta">
            {cat && (
              <span>
                <i style={{ background: cat.color }} />
                {cat.name}
              </span>
            )}
            {t.done ? (
              <span>
                Finished{" "}
                {fmt(t.done, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </span>
            ) : (
              <>
                {t.plan && t.plan !== "week" && t.plan !== day && (
                  <span>
                    {t.plan < today ? "Planned " : ""}
                    {fmt(t.plan)}
                  </span>
                )}
                {t.due && (
                  <span className={late ? "late" : ""}>
                    {late ? "Overdue · " : "Due "}
                    {fmt(t.due)}
                  </span>
                )}
              </>
            )}
            {!!t.repeat && (
              <span>
                <Repeat2 size={13} />
                {t.repeat}
              </span>
            )}
            {!!sub.length && (
              <span>
                {sub.filter((s) => s.ok).length}/{sub.length} steps
              </span>
            )}
            {t.notes && <StickyNote size={13} />}
          </div>
        </div>
        <button
          className={"star " + (t.star ? "lit" : "")}
          aria-label={"Star " + t.title}
          aria-pressed={!!t.star}
          onClick={() => change({ star: !t.star })}
        >
          <Star size={19} fill={t.star ? "#f9ce5d" : "none"} />
        </button>
        <button
          className="more"
          aria-label={"Details for " + t.title}
          onClick={() => open(t)}
        >
          <MoreHorizontal size={21} />
        </button>
      </div>
    </div>
  );
}
export default function Planner({ store, logout }) {
  const [route, routeTo] = state(location.hash),
    [member, allow] = state(null);
  const notes = route === "#/notes";
  const projects = /^#\/projects(?:\/|$)/.test(route);
  const social = /^#\/social(?:\/|$)/.test(route);
  useEffect(() => {
    let live = true;
    const update = () => {
      routeTo(location.hash);
      N(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", update);
    db.from("studio_members")
      .select("user_id")
      .limit(1)
      .then(({ data }) => {
        if (live) allow(!!data?.length);
      });
    return () => {
      live = false;
      window.removeEventListener("hashchange", update);
    };
  }, [store]);
  const [snapshot, S] = state({
      map: store.get().map,
      count: store.get().queue.length,
    }),
    { map, count, problem } = snapshot;
  const p = { ...initial, ...map.prefs },
    [today, T] = state(dateKey()),
    [selected, select] = state(""),
    day = selected || today;
  const [panel, P] = state(null),
    [menu, N] = state(false),
    [filter, F] = state(""),
    [query, Q] = state(""),
    [fold, U] = state({}),
    [target, H] = state(""),
    [entry, A] = state(""),
    [writing, W] = state(false),
    [toast, Z] = state(null);
  const input = useRef(),
    search = useRef(),
    timer = useRef();
  useEffect(() => store.subscribe(S), [store]);
  useEffect(() => {
    const tick = () => T(dateKey()),
      i = setInterval(tick, 10000);
    const onKey = (e) => {
      if (/^#\/(social|projects|notes)/.test(location.hash)) return;
      if (
        e.target.closest("input,textarea,select,dialog") ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      )
        return;
      if (e.key === "n") {
        e.preventDefault();
        input.current.focus();
      }
      if (e.key === "/") {
        e.preventDefault();
        lookup();
      }
      if (e.key === "Escape") {
        N(false);
        F("");
        Q("");
      }
    };
    const fit = () =>
      document.documentElement.style.setProperty(
        "--lift",
        Math.max(
          0,
          innerHeight -
            (visualViewport?.height || innerHeight) -
            (visualViewport?.offsetTop || 0),
        ) + "px",
      );
    window.visualViewport?.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("scroll", fit);
    window.addEventListener("keydown", onKey);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    if (location.search.includes("add=1")) input.current?.focus();
    return () => {
      clearInterval(i);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
      window.visualViewport?.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("scroll", fit);
    };
  }, []);
  function commit(changes, msg) {
    const prev = store.get().map,
      undo = {};
    for (let [k, v] of Object.entries(changes))
      undo[k] = prev[k]
        ? Object.fromEntries(Object.keys(v).map((f) => [f, prev[k][f] ?? null]))
        : { deleted: true };
    if (!store.update(changes)) return false;
    if (msg) {
      clearTimeout(timer.current);
      Z({ msg, undo });
      timer.current = setTimeout(() => Z(null), 4900);
    }
    return true;
  }
  const all = Object.values(map)
    .filter((a) => a.id)
    .sort((a, b) => a.pos - b.pos || a.id.localeCompare(b.id));
  function add(e) {
    e.preventDefault();
    if (!entry.trim()) return;
    const key = id();
    if (
      commit(
        {
          [key]: {
            id: key,
            title: entry.trim(),
            plan: target === "someday" ? "" : target || day,
            cat: p.categories.some((c) => c.id === filter) ? filter : "",
            pos: (all.at(-1)?.pos || 0) + 1024,
            deleted: false,
            done: "",
          },
        },
        "Added",
      )
    ) {
      A("");
      input.current.focus();
      if (["Search", "Trash", "Completed", "Starred"].includes(filter)) {
        F("");
        Q("");
      }
      if (target === "week" || target === "someday")
        U({ ...fold, [target === "week" ? "This week" : "Someday"]: false });
    }
  }
  function toggle(t) {
    const row = document.querySelector(
      '[data-row="' + CSS.escape(t.id) + '"] .row',
    );
    if (!commit(finish(t, today, map), t.done ? "Reopened" : "Completed"))
      return;
    if (
      t.done ||
      !row ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const ghost = row.cloneNode(true),
      rect = row.getBoundingClientRect();
    ghost.inert = true;
    ghost.setAttribute("aria-hidden", "true");
    ghost.classList.add("celebrate");
    Object.assign(ghost.style, {
      top: rect.top + "px",
      left: rect.left + "px",
      width: rect.width + "px",
      height: rect.height + "px",
      transform: "none",
    });
    document.querySelector(".app").appendChild(ghost);
    setTimeout(() => ghost.remove(), 310);
  }
  function trash(t) {
    commit({ [t.id]: { deleted: true } }, "Moved to trash");
    P(null);
  }
  function duplicate(t) {
    const key = id();
    commit(
      {
        [key]: {
          ...t,
          id: key,
          series: null,
          occ: 0,
          done: "",
          deleted: false,
          pos: t.pos + 0.1,
        },
      },
      "Duplicated",
    );
    P(null);
  }
  function navigate(k) {
    if (social || projects || notes) {
      history.pushState(null, "", location.pathname + location.search);
      routeTo("");
    }
    F(k);
    Q("");
    N(false);
    H("");
    select("");
    window.scrollTo(0, 0);
  }
  function lookup() {
    navigate("Search");
    requestAnimationFrame(() => search.current?.focus());
  }
  function pick(d) {
    navigate("");
    select(d === today ? "" : d);
  }
  function reorder(arr, from, to) {
    if (from < 0 || to < 0 || to >= arr.length || from === to) return;
    const sorted = [...arr],
      slots = arr.map((t) => t.pos).sort((a, b) => a - b);
    sorted.splice(to, 0, ...sorted.splice(from, 1));
    commit(
      Object.fromEntries(
        sorted.map((a, i) => [a.id, { pos: slots[i] + i * 0.00001 }]),
      ),
      "Reordered",
    );
  }
  function startDrop(t, source, target) {
    const to = target.dataset.row;
    if (to === t.id) return;
    const k = target.closest("[data-bucket]")?.dataset.bucket;
    const from = source.indexOf(t);
    if (to && source.some((x) => x.id === to))
      return reorder(
        source,
        from,
        source.findIndex((x) => x.id === to),
      );
    if (filter) return;
    const date = target.dataset.date;
    if (!date && !k) return;
    const items = date
      ? live.filter((x) => x.plan === date && !x.done)
      : group(k);
    if (!date && items.includes(t))
      return reorder(items, items.indexOf(t), items.length - 1);
    const change = { changed: true, explicitPlan: true };
    if (k === "Completed") return toggle(t);
    if (t.done) change.done = "";
    const plans = {
      day,
      Someday: "",
      "This week": "week",
      Missed: shift(today, -1),
      "Other dates": shift(week, 7),
    };
    change.plan =
      date ??
      (to && ["Missed", "Other dates"].includes(k) ? map[to].plan : plans[k]);
    change.anchor = null;
    const ordered = items.filter((x) => x.id !== t.id);
    const slots = ordered.map((x) => x.pos);
    slots.push((slots.at(-1) || 0) + 1024);
    ordered.splice(
      to ? ordered.findIndex((x) => x.id === to) : ordered.length,
      0,
      t,
    );
    const patch = Object.fromEntries(
      ordered.map((x, i) => [x.id, { pos: slots[i] + i * 0.00001 }]),
    );
    Object.assign(patch[t.id], change);
    if (commit(patch, "Moved") && k) U({ ...fold, [k]: false });
  }
  const week = first(day, p.monday),
    live = all.filter((a) => !a.deleted);
  const result = all.filter((a) =>
    filter === "Trash"
      ? a.deleted
      : !a.deleted &&
        (filter === "Search"
          ? [a.title, a.notes, ...(a.sub || []).map((s) => s.title)]
              .join(" ")
              .toLowerCase()
              .includes(query.toLowerCase())
          : filter === "Starred"
            ? a.star && !a.done
            : filter === "Completed"
              ? a.done
              : filter === "Someday"
                ? !a.plan && !a.done
                : filter === "This week"
                  ? !a.done &&
                    (a.plan === "week" ||
                      (a.plan >= week && a.plan <= shift(week, 6)))
                  : a.cat === filter && !a.done),
  );
  const label = p.categories.find((c) => c.id === filter)?.name || filter;
  const group = (k) =>
    live.filter((t) => section(t, day, today, p.monday) === k);
  const showRow = (t, index, items) => (
    <Row
      key={t.id}
      {...{
        t,
        index,
        items,
        p,
        day,
        today,
        commit,
        toggle,
        trash,
        startDrop,
      }}
      open={(t) => P({ t })}
      move={(task, items, index) => P({ move: [task], items, index })}
    />
  );
  function list(k, items) {
    if (
      (!filter &&
        k !== "day" &&
        !items.length &&
        ["Other dates", "Completed"].includes(k)) ||
      (!filter && k === "Missed" && day !== today && !items.length)
    )
      return null;
    const name =
      k === "day"
        ? day === today
          ? "Today"
          : fmt(day, { weekday: "long" })
        : k;
    const hidden =
      fold[k] ??
      (k === "Completed"
        ? !p.completed
        : ["Someday", "Other dates"].includes(k));

    const done =
      k === "day" &&
      live.some((a) => a.done === day) &&
      !group("Missed").length;
    return (
      <section key={k} data-bucket={k} className="list">
        <header>
          <button
            className="heading"
            aria-expanded={!hidden}
            onClick={() => U({ ...fold, [k]: !hidden })}
          >
            {name} <small>{items.length}</small>
            <ChevronDown
              size={17}
              style={{ transform: hidden ? "rotate(-90deg)" : "" }}
            />
          </button>
          {k === "Missed" && items.length ? (
            <button onClick={() => P({ move: items })}>Move all</button>
          ) : (
            ["day", "Someday", "This week"].includes(k) && (
              <button
                aria-label={"Add to " + name}
                onClick={() => {
                  input.current.focus();
                  H(k === "day" ? day : k === "Someday" ? "someday" : "week");
                }}
              >
                <Plus size={19} />
              </button>
            )
          )}
        </header>
        {!hidden &&
          (items.length ? (
            items.map(showRow)
          ) : k === "day" ? (
            <div className="empty">
              {p.art && <Cat />}
              <span>
                {done
                  ? "That’s everything for today."
                  : "A little room in the day."}
              </span>
            </div>
          ) : (
            <p className="hint">Nothing planned yet.</p>
          ))}
      </section>
    );
  }
  const nav = (k, icon, name) => (
    <button
      key={k}
      className={!notes && !projects && !social && filter === k ? "active" : ""}
      onClick={() => (k === "Search" ? lookup() : navigate(k))}
    >
      {icon}
      {name || k}
    </button>
  );
  const destination = target === "someday" ? "" : target || day;
  return (
    <div className="app" data-theme={p.theme}>
      <div className="top">
        <button aria-label="Menu" onClick={() => N(true)}>
          <Menu />
        </button>
        <Brand />
        <button aria-label="Search" onClick={lookup}>
          <Search />
        </button>
      </div>
      {menu && <div className="veil" onClick={() => N(false)} />}
      <aside className={menu ? "open" : ""}>
        <Brand />
        <nav>
          {nav("", <CalendarDays />, "Today")}
          {nav("This week", <CalendarRange />)}
          {nav("Someday", <Cloud />)}
          {nav("Starred", <Star />)}
          {nav("Completed", <Check />)}
          <button
            className={notes ? "active" : ""}
            onClick={() => {
              N(false);
              location.hash = "/notes";
            }}
          >
            <StickyNote />
            Notes
          </button>
          {member && (
            <button
              className={projects ? "active" : ""}
              onClick={() => {
                N(false);
                location.hash = "/projects";
              }}
            >
              <FolderHeart />
              Projects
            </button>
          )}
          {member && (
            <button
              className={social ? "active" : ""}
              aria-current={social ? "page" : undefined}
              onClick={() => {
                N(false);
                location.hash = "/social";
              }}
            >
              <ChartNoAxesCombined />
              Social
            </button>
          )}
          <h4>My lists</h4>
          {p.categories.map((c) =>
            nav(c.id, <i style={{ background: c.color }} />, c.name),
          )}
          <div className="bottom">
            {nav("Trash", <Trash2 />)}
            <button
              onClick={() => {
                N(false);
                P({ settings: true });
              }}
            >
              <SlidersHorizontal />
              Settings
            </button>
          </div>
        </nav>
      </aside>
      {notes ? (
        <Notes
          {...{ map, commit }}
          sync={problem || (count ? "Saving…" : "")}
          retry={store.sync}
        />
      ) : projects ? (
        member ? (
          <Projects
            key={route}
            {...{ route, map, all, commit, toggle }}
            open={(t) => P({ t })}
            sync={problem || (count ? "Saving…" : "")}
            retry={store.sync}
          />
        ) : (
          <main>Checking studio membership…</main>
        )
      ) : social ? (
        member ? (
          <Social route={route} />
        ) : (
          <main>
            {member === null
              ? "Checking access…"
              : "Social requires a verified membership. Reconnect and refresh if you are offline."}
          </main>
        )
      ) : (
        <main className={filter ? "" : "daily"}>
          <div className="page">
            <div className="lineTop">
              <span>{p.name}’s planner</span>
              <button aria-label="Find tasks" onClick={lookup}>
                <Search size={18} /> Search <kbd>/</kbd>
              </button>
            </div>
            <div className="date">
              <div>
                <h1>{filter ? label : fmt(day, { weekday: "long" })}</h1>
                <div className="month">
                  {fmt(day, { month: "long", day: "numeric", year: "numeric" })}
                  {filter && (
                    <button onClick={() => navigate("")}>Today ↗</button>
                  )}
                </div>
              </div>
              {p.art && <Cup />}
            </div>
            {!filter && (
              <Calendar {...{ day, today, pick, live }} monday={p.monday} />
            )}
            {filter === "Search" && (
              <input
                ref={search}
                type="search"
                placeholder="Search tasks, notes and steps"
                value={query}
                onChange={(e) => Q(e.target.value)}
              />
            )}
            {(problem || count > 0) && (
              <button className="sync" onClick={store.sync}>
                {problem || "Saving…"}
                {count ? " · " + count + " pending" : ""}
              </button>
            )}
            {filter ? (
              <div className="results">
                {!result.length && <p>Nothing here yet.</p>}
                {filter === "Trash"
                  ? result.map((t) => (
                      <div className="flex" key={t.id}>
                        <span>{t.title}</span>
                        <button
                          onClick={() =>
                            commit({ [t.id]: { deleted: false } }, "Restored")
                          }
                        >
                          Restore
                        </button>
                      </div>
                    ))
                  : (filter === "Completed"
                      ? result.sort((a, b) => b.done.localeCompare(a.done))
                      : result
                    ).map(showRow)}
              </div>
            ) : (
              <div className="buckets">
                {["day", "Missed", ...horizons.slice(1)].map((k) =>
                  list(k, group(k)),
                )}
              </div>
            )}
          </div>
          <div className={"dock " + (writing ? "writing" : "")}>
            {toast && (
              <div role="status">
                {toast.msg}
                <button
                  onClick={() => {
                    if (store.update(toast.undo)) Z(null);
                  }}
                >
                  <Undo2 size={16} />
                  Undo
                </button>
              </div>
            )}
            <form
              onSubmit={add}
              onPointerDown={(e) => {
                if (e.target.closest("button") && writing) e.preventDefault();
              }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  W(false);
                  if (!entry.trim()) H("");
                }
              }}
            >
              {writing && (
                <Picks
                  value={destination}
                  today={today}
                  onChange={(d) => {
                    input.current.focus();
                    H(d || "someday");
                  }}
                />
              )}
              <div className="bar">
                <Plus />
                <input
                  ref={input}
                  aria-label="New task"
                  placeholder="Add a little thing…"
                  enterKeyHint="done"
                  value={entry}
                  onFocus={() => {
                    W(true);
                    if (!target && filter === "Someday") H("someday");
                    if (!target && filter === "This week") H("week");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") input.current.blur();
                  }}
                  onChange={(e) => A(e.target.value)}
                />
                {!writing && <kbd>N</kbd>}
                <button
                  aria-label="Add task"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => input.current.focus()}
                >
                  <ArrowRight />
                </button>
              </div>
            </form>
          </div>
        </main>
      )}
      {panel?.settings && (
        <Preferences
          {...{ p, map, logout }}
          pending={count > 0}
          save={(v) => commit({ prefs: v })}
          close={() => P(null)}
        />
      )}
      {panel?.t && (
        <Editor
          t={panel.t}
          {...{ today, p, commit, trash, duplicate }}
          close={() => P(null)}
        />
      )}
      {panel?.move && (
        <Sheet title="Move tasks" close={() => P(null)}>
          <Picks
            value={null}
            today={today}
            onChange={(d) => {
              commit(
                Object.fromEntries(
                  panel.move.map((t) => [
                    t.id,
                    { plan: d, changed: true, anchor: null },
                  ]),
                ),
                "Moved",
              );
              P(null);
            }}
          />
          {panel.items && (
            <div className="pair">
              {[-1, 1].map((n) => (
                <button
                  disabled={!panel.items[panel.index + n]}
                  key={n}
                  onClick={() => {
                    reorder(panel.items, panel.index, panel.index + n);
                    P(null);
                  }}
                >
                  {n < 0 ? <ArrowUp /> : <ArrowDown />} Move{" "}
                  {n < 0 ? "up" : "down"}
                </button>
              ))}
            </div>
          )}
        </Sheet>
      )}
    </div>
  );
}
