import React, { useState, useRef, useEffect } from "react";
import {
  ChevronUp,
  ChevronDown,
  Trash2,
  Plus,
  Copy,
  Star,
  X,
  Download,
} from "lucide-react";
import { id, when } from "./model";
export function Sheet({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="inner">
        <header>
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export const choices = ["Today", "Tomorrow", "This week", "Someday"];
export function Picks({ value, onChange, today }) {
  return (
    <div className="picks">
      {choices.map((x) => (
        <button
          type="button"
          key={x}
          aria-pressed={value === when(x, today)}
          onClick={() => onChange(when(x, today))}
        >
          {x}
        </button>
      ))}
    </div>
  );
}
export function Editor({ t, today, p, commit, close, trash, duplicate }) {
  const [a, A] = useState(t),
    [sub, S] = useState("");
  const patch = (v) => A((old) => ({ ...old, ...v }));
  const field = (k, type = "text") => ({
    value: a[k] || "",
    type,
    onChange: (e) => patch({ [k]: e.target.value }),
  });
  const add = () => {
    if (sub.trim()) {
      patch({ sub: [...(a.sub || []), { title: sub.trim(), ok: false }] });
      S("");
    }
  };
  function save(e) {
    e.preventDefault();
    if (!a.title.trim()) return;
    const b = { ...a, title: a.title.trim(), changed: true };
    if (sub.trim())
      b.sub = [...(b.sub || []), { title: sub.trim(), ok: false }];
    if (b.plan !== t.plan) b.anchor = null;
    if (b.due !== t.due) {
      b.dueAnchor = null;
      b.explicitPlan = false;
    }
    const changed = Object.fromEntries(
      Object.entries(b).filter(([k, v]) => t[k] !== v),
    );
    if (commit({ [a.id]: changed }, "Changes saved")) close();
  }
  return (
    <Sheet title="Task details" close={close}>
      <form onSubmit={save}>
        <label>
          Task
          <input required {...field("title")} />
        </label>
        {a.project && (
          <label style={{ display: "flex", alignItems: "center" }}>
            <input
              type="checkbox"
              checked={!!a.milestone}
              onChange={(e) => patch({ milestone: e.target.checked })}
            />
            Milestone
          </label>
        )}
        <Picks
          today={today}
          value={a.plan}
          onChange={(plan) => patch({ plan })}
        />
        <div className="pair">
          <label>
            Planned
            <input
              {...field("plan", "date")}
              value={a.plan === "week" ? "" : a.plan || ""}
            />
          </label>
          <label>
            Due date
            <input {...field("due", "date")} />
          </label>
        </div>
        <div className="pair">
          <label>
            List
            <select {...field("cat")}>
              <option value="">No list</option>
              {p.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Repeat
            <select {...field("repeat")}>
              <option value="">Never</option>
              {["Daily", "Weekly", "Monthly"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Notes
          <textarea
            {...field("notes")}
            placeholder="A little more detail…"
            rows="2"
          />
        </label>
        <div>
          {(a.sub || []).map((s, i) => (
            <div className="flex" key={i}>
              <input
                type="checkbox"
                aria-label="Complete step"
                checked={s.ok}
                onChange={() =>
                  patch({
                    sub: a.sub.map((v, j) =>
                      i === j ? { ...v, ok: !v.ok } : v,
                    ),
                  })
                }
              />
              <input
                aria-label="Step"
                value={s.title}
                onChange={(e) =>
                  patch({
                    sub: a.sub.map((v, j) =>
                      i === j ? { ...v, title: e.target.value } : v,
                    ),
                  })
                }
              />
              <button
                aria-label="Remove step"
                type="button"
                onClick={() => patch({ sub: a.sub.filter((_, j) => j !== i) })}
              >
                <X />
              </button>
            </div>
          ))}
          <div className="flex">
            <input
              aria-label="Add a step"
              placeholder="Add a step"
              value={sub}
              onChange={(e) => S(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <button aria-label="Add step" type="button" onClick={add}>
              <Plus />
            </button>
          </div>
        </div>
        <footer>
          <button
            type="button"
            aria-label="Delete task"
            onClick={() => trash(t)}
          >
            <Trash2 />
          </button>
          <button
            type="button"
            aria-label="Duplicate"
            onClick={() => duplicate(a)}
          >
            <Copy />
          </button>
          <button
            type="button"
            aria-label="Star task"
            aria-pressed={!!a.star}
            onClick={() => patch({ star: !a.star })}
          >
            <Star fill={a.star ? "#efc74e" : "none"} />
          </button>
          <button className="solid">Save</button>
        </footer>
      </form>
    </Sheet>
  );
}
export function Preferences({ p, save, map, close, logout, pending }) {
  const [name, N] = useState(p.name),
    [cats, C] = useState(p.categories);
  function reorder(i, n) {
    let a = [...cats];
    a.splice(i + n, 0, ...a.splice(i, 1));
    C(a);
  }
  function exportAll() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ preferences: p, items: map }, null, 2)], {
        type: "application/json",
      }),
    );
    a.download = "little-things.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  return (
    <Sheet title="Make it yours" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (
            save({
              name: name.trim() || "Ella",
              categories: cats.filter((c) => c.name.trim()),
            })
          )
            close();
        }}
      >
        <label>
          Display name
          <input
            value={name}
            onChange={(e) => N(e.target.value)}
            maxLength="36"
          />
        </label>
        <label>
          Colors
          <select
            value={p.theme}
            onChange={(e) => save({ theme: e.target.value })}
          >
            {[
              "Chocolate & Raspberry",
              "Butter & Blue",
              "Sage & Cream",
              "Midnight Espresso",
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        {Object.entries({
          art: "Illustrations",
          completed: "Show completed tasks",
          monday: "Start the week on Monday",
        }).map(([k, v]) => (
          <label className="toggle" key={k}>
            {v}
            <input
              type="checkbox"
              checked={p[k]}
              onChange={() => save({ [k]: !p[k] })}
            />
          </label>
        ))}
        <div>
          <h3>Lists</h3>
          {cats.map((c, i) => {
            const change = (v) =>
              C(cats.map((a) => (a.id === c.id ? { ...c, ...v } : a)));
            return (
              <div className="catrow" key={c.id}>
                <input
                  type="color"
                  aria-label="List color"
                  value={c.color}
                  onChange={(e) => change({ color: e.target.value })}
                />
                <input
                  aria-label="List name"
                  required
                  value={c.name}
                  onChange={(e) => change({ name: e.target.value })}
                />
                <button
                  type="button"
                  aria-label="Move list up"
                  disabled={!i}
                  onClick={() => reorder(i, -1)}
                >
                  <ChevronUp />
                </button>
                <button
                  type="button"
                  aria-label="Move list down"
                  disabled={i === cats.length - 1}
                  onClick={() => reorder(i, 1)}
                >
                  <ChevronDown />
                </button>
                <button
                  type="button"
                  aria-label="Remove list"
                  onClick={() => C(cats.filter((x) => x.id !== c.id))}
                >
                  <X />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={() =>
              C([...cats, { id: id(), name: "", color: "#b47387" }])
            }
          >
            <Plus /> New list
          </button>
        </div>
        <button className="solid">Save name & lists</button>
        <button type="button" onClick={exportAll}>
          <Download /> Export my planner
        </button>
        <button type="button" disabled={pending} onClick={logout}>
          {pending ? "Sync before signing out" : "Sign out"}
        </button>
      </form>
    </Sheet>
  );
}
