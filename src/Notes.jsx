import React, { useState } from "react";
import {
  ChevronDown,
  Copy,
  Trash2,
  IndentIncrease,
  IndentDecrease,
  Plus,
  NotebookPen,
} from "lucide-react";
import { id } from "./model";
import Grip from "./Grip";
import "./notes.css";
const colors = ["#e8abb7", "#9dc6e7", "#f0c96a", "#b6ce94", "#d5bcee"];
const line = (text = "", level = 0) => ({ key: id(), text, level });

function Note({ note, patch, groups, move, fresh }) {
  const [open, toggle] = useState(fresh),
    [copied, copy] = useState("");
  const { lines, key, group } = note;
  const color = groups.find((x) => x.key === group)?.color || "var(--pink)";
  function focus(i, pos = 0) {
    requestAnimationFrame(() => {
      const el = document.getElementById(key + "-" + i);
      el?.focus();
      el?.setSelectionRange(pos, pos);
    });
  }
  function change(i, values) {
    const next = [...lines];
    next[i] = { ...next[i], ...values };
    patch({ lines: next });
  }
  function add(i, at, end) {
    const { text, level } = lines[i];
    const next = [...lines];
    next.splice(
      i,
      1,
      { ...lines[i], text: text.slice(0, at) },
      line(text.slice(end), level),
    );
    if (patch({ lines: next })) focus(i + 1);
  }
  function onKey(e, i) {
    if (e.nativeEvent.isComposing) return;
    const { selectionStart: start, selectionEnd: end } = e.currentTarget;
    if (e.key === "Tab" && !e.ctrlKey) {
      if (!i || (e.shiftKey && !lines[i].level)) return;
      e.preventDefault();
      change(i, {
        level: Math.max(0, Math.min(4, lines[i].level + (e.shiftKey ? -1 : 1))),
      });
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      add(i, start, end);
    } else if (e.key === "Backspace" && i > 0 && !start && !end) {
      e.preventDefault();
      if (lines[i].level) return change(i, { level: lines[i].level - 1 });
      const next = [...lines],
        prev = lines[i - 1];
      next.splice(i - 1, 2, { ...prev, text: prev.text + lines[i].text });
      if (patch({ lines: next })) focus(i - 1, prev.text.length);
    }
  }
  async function copyAll() {
    try {
      await navigator.clipboard.writeText(
        lines.map((x) => "  ".repeat(x.level) + "• " + x.text).join("\n"),
      );
      copy("Copied");
    } catch {
      copy("Copy failed");
    }
    setTimeout(() => copy(""), 2000);
  }
  return (
    <article data-note={key} style={{ "--tint": color }}>
      <header>
        <Grip
          label={"Move " + (note.title || "note")}
          selector="[data-note]"
          drop={(el) => move(el.dataset.note)}
        />
        {open ? (
          <input
            className="summary"
            aria-label="Note title"
            placeholder="Give it a title…"
            autoFocus={fresh}
            value={note.title}
            onChange={(e) => patch({ title: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") focus(0);
            }}
          />
        ) : (
          <button
            className="summary"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            <strong>{note.title || "Untitled note"}</strong>
            {!open && <small>{lines.find((l) => l.text)?.text}</small>}
          </button>
        )}
        <span className="label">{group}</span>
        <button
          aria-label={open ? "Collapse note" : "Expand note"}
          onClick={() => toggle(!open)}
        >
          <ChevronDown
            size={18}
            style={{ transform: open ? "rotate(180deg)" : "" }}
          />
        </button>
      </header>
      {open && (
        <div className="writingPad">
          {lines.map((l, i) => (
            <div
              className="thought"
              key={l.key}
              style={{ paddingLeft: l.level * 16 }}
            >
              <span>•</span>
              <textarea
                rows={1}
                id={key + "-" + i}
                aria-label={"Bullet " + (i + 1)}
                placeholder="Jot something down…"
                value={l.text}
                onChange={(e) => change(i, { text: e.target.value })}
                onKeyDown={(e) => onKey(e, i)}
                ref={(el) => {
                  if (el) {
                    el.style.height = "auto";
                    el.style.height = el.scrollHeight + 2 + "px";
                  }
                }}
              />
              {i > 0 && (
                <button
                  title={l.level ? "Outdent" : "Indent"}
                  onClick={() =>
                    change(i, { level: l.level ? l.level - 1 : 1 })
                  }
                >
                  {l.level ? (
                    <IndentDecrease size={16} />
                  ) : (
                    <IndentIncrease size={16} />
                  )}
                </button>
              )}
            </div>
          ))}
          <div className="tools">
            <button
              onClick={() => {
                if (patch({ lines: [...lines, line()] })) focus(lines.length);
              }}
            >
              <Plus size={16} /> Bullet
            </button>
            <button onClick={copyAll}>
              <Copy size={16} />
              {copied || "Copy all"}
            </button>
            <select
              aria-label="Note category"
              value={group}
              onChange={(e) => patch({ group: e.target.value })}
            >
              {groups.map((g) => (
                <option key={g.key}>{g.key}</option>
              ))}
            </select>
            <button
              aria-label="Delete note"
              onClick={() => {
                if (confirm("Move this note to deleted notes?"))
                  patch({ deleted: true });
              }}
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
export default function Notes({ map, commit, sync, retry }) {
  const [filter, pick] = useState(""),
    [fresh, setFresh] = useState(""),
    [adding, add] = useState(false),
    [query, search] = useState(""),
    [trash, deleted] = useState(false);
  const entries = Object.values(map).filter((x) => x.kind === "notebook");
  const categories = Object.values(map).filter((x) => x.kind === "noteGroup");
  const groups = [
    { key: "General", color: "var(--pink)" },
    ...categories.map((x) => ({ key: x.name, color: x.color })),
  ];
  const visible = entries
    .filter(
      (x) =>
        !!x.deleted === trash &&
        (!filter || x.group === filter) &&
        [x.title, ...x.lines.map((l) => l.text)]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));
  function create() {
    const key = id();
    if (
      commit({
        [key]: {
          kind: "notebook",
          key,
          title: "",
          lines: [line()],
          group: filter || "General",
          order: -Date.now(),
        },
      })
    ) {
      setFresh(key);
      search("");
      deleted(false);
    }
  }
  function move(i, k) {
    const to = visible.findIndex((x) => x.key === k);
    if (to < 0 || to === i) return;
    const next = [...visible];
    next.splice(to, 0, ...next.splice(i, 1));
    commit(
      Object.fromEntries(
        next.map((x, j) => [x.key, { order: visible[j].order }]),
      ),
    );
  }
  return (
    <main className="projects">
      <div className="notebook studio">
        <div className="tools">
          <h1>Notes</h1>
          <button className="primary" onClick={create}>
            ＋ New note
          </button>
        </div>
        {sync && (
          <button role="status" onClick={retry}>
            {sync}
          </button>
        )}
        <div className="pills">
          <button
            aria-pressed={!filter && !trash}
            onClick={() => {
              pick("");
              deleted(false);
            }}
          >
            All
          </button>
          {groups.map((g) => (
            <button
              key={g.key}
              aria-pressed={filter === g.key && !trash}
              onClick={() => {
                pick(g.key);
                deleted(false);
              }}
            >
              <i style={{ background: g.color }} />
              {g.key}
            </button>
          ))}
          <button onClick={() => add(!adding)}>＋ Category</button>
        </div>
        {adding && (
          <form
            className="tools"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget),
                name = form.get("name").trim(),
                key = id();
              if (!name) return;
              const exists = groups.find(
                (g) => g.key.toLowerCase() === name.toLowerCase(),
              );
              if (
                exists ||
                commit({
                  [key]: {
                    key,
                    kind: "noteGroup",
                    name,
                    color: form.get("color"),
                  },
                })
              ) {
                pick(exists?.key || name);
                add(false);
                deleted(false);
              }
            }}
          >
            <input
              autoFocus
              required
              maxLength={30}
              name="name"
              placeholder="Category name"
            />
            <input
              name="color"
              aria-label="Category colour"
              type="color"
              defaultValue={colors[categories.length % colors.length]}
            />
            <button>Add category</button>
          </form>
        )}
        <input
          type="search"
          placeholder="Search your notes"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {!visible.length && (
          <div className="blank">
            <NotebookPen size={42} />
            <p>
              {trash || query
                ? "No notes here."
                : "A place for little thoughts."}
            </p>
          </div>
        )}
        {visible.map((x, i) =>
          trash ? (
            <article key={x.key}>
              {x.title || x.lines[0].text || "Untitled note"}{" "}
              <button onClick={() => commit({ [x.key]: { deleted: false } })}>
                Restore
              </button>
            </article>
          ) : (
            <Note
              key={x.key}
              note={x}
              groups={groups}
              fresh={x.key === fresh}
              patch={(patch) => commit({ [x.key]: patch })}
              move={(k) => move(i, k)}
            />
          ),
        )}
        <button
          onClick={() => {
            pick("");
            deleted(!trash);
          }}
        >
          {trash ? "Back to notes" : "Deleted notes"}
        </button>
      </div>
    </main>
  );
}
