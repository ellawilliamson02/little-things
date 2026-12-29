import React, { useState } from "react";
import { Cup, Cat } from "./Art";
import { Sheet } from "./Editors";
import { id } from "./model";
import { ArrowLeft, ArrowRight, Flower2, PenLine, Plus } from "lucide-react";
import "./projects.css";

async function photo(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    scale = Math.min(1, 840 / Math.max(bitmap.width, bitmap.height));
  canvas.width = bitmap.width * scale;
  canvas.height = bitmap.height * scale;
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const data = canvas.toDataURL("image/webp", 0.75);
  if (data.length > 350000) throw Error();
  return data;
}
const fields = {
  project: [
    "name",
    "description",
    "color",
    "illustration",
    "deadline",
    "budget",
    "cover",
  ],
  note: ["note"],
  reference: ["link", "caption"],
  image: ["image", "caption"],
  expense: ["item", "cost"],
};
function Form({ kind, entry, save, close }) {
  const [error, warn] = useState(""),
    [busy, lock] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget),
      patch = {};
    lock(true);
    try {
      for (const key of fields[kind]) {
        let value = form.get(key);
        if (value instanceof File) {
          if (!value.size) continue;
          value = await photo(value);
        } else value = value.trim();
        if (value !== (entry[key] || "")) patch[key] = value;
      }
      if (form.has("clear") && !patch.cover) patch.cover = "";
      if (form.has("name") && !form.get("name").trim())
        return warn("Give your project a name.");
      if (!Object.keys(patch).length && !entry.key)
        return warn("Add something first.");
      if (save(patch)) close();
      else warn("Couldn’t store this change on your device.");
    } catch {
      warn("Try a smaller JPEG or PNG.");
    } finally {
      lock(false);
    }
  }
  const controls = fields[kind].map((k) => {
    const props = {
      name: k,
      defaultValue: entry[k] || "",
      required:
        k === "name" || (kind !== "project" && k !== "caption" && !entry[k]),
    };
    return (
      <label key={k}>
        {k[0].toUpperCase() + k.slice(1)}
        {["description", "note"].includes(k) ? (
          <textarea {...props} />
        ) : k === "illustration" ? (
          <select {...props}>
            <option value="">None</option>
            <option>Cat</option>
            <option>Cup</option>
            <option>Flower</option>
          </select>
        ) : ["cover", "image"].includes(k) ? (
          <input
            type="file"
            name={k}
            accept="image/*"
            required={props.required}
          />
        ) : ["cost", "budget"].includes(k) ? (
          <input {...props} type="number" min="0" step=".01" />
        ) : k === "link" ? (
          <input
            {...props}
            type="url"
            pattern="https?://.+"
            placeholder="https://…"
          />
        ) : (
          <input
            {...props}
            type={k === "deadline" ? "date" : k === "color" ? "color" : "text"}
            defaultValue={entry[k] || (k === "color" ? "#f6d6cb" : "")}
          />
        )}
      </label>
    );
  });
  return (
    <Sheet title={(entry.key ? "Edit " : "New ") + kind} close={close}>
      <form onSubmit={submit}>
        {kind === "project" && !entry.key ? (
          <>
            {controls[0]}
            <details>
              <summary>Cover, dates & details</summary>
              {controls.slice(1)}
            </details>
          </>
        ) : (
          controls
        )}
        {entry.cover && (
          <label>
            <input type="checkbox" name="clear" />
            Remove cover
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary">
          Save {kind}
        </button>
      </form>
    </Sheet>
  );
}
function Cover({ p }) {
  return (
    <div className="swatch" style={{ background: p.color || "#f6d6cb" }}>
      {p.cover ? (
        <img src={p.cover} alt="" />
      ) : p.illustration === "Cat" ? (
        <Cat />
      ) : p.illustration === "Cup" ? (
        <Cup />
      ) : p.illustration === "Flower" ? (
        <Flower2 size={68} strokeWidth={1.1} />
      ) : null}
    </div>
  );
}
export default function Projects({
  route,
  map,
  all,
  commit,
  toggle,
  open,
  sync,
  retry,
}) {
  const [archived, archive] = useState(false),
    [form, edit] = useState(null);
  const key = route.split("/")[2],
    p = map[key];
  const list = Object.values(map).filter((x) => x.key && !x.deleted);
  const cards = list
    .filter((x) => x.kind === "project" && !!x.archived === archived)
    .sort((a, b) => a.order - b.order);
  const entries = list.filter((x) => x.parent === key && key);
  const tasks = (k) => all.filter((t) => t.project === k && !t.deleted);
  const work = tasks(key);
  const change = (k, v) => commit({ [k]: v });
  function save(patch) {
    if (form.key) return change(form.key, patch);
    const k = id(),
      project = form.kind === "project";
    if (
      !change(k, {
        key: k,
        kind: form.kind,
        ...(project
          ? { order: Date.now(), illustration: form.illustration }
          : { parent: key }),
        ...patch,
      })
    )
      return false;
    if (project) location.hash = "/projects/" + k;
    return true;
  }
  function progress(x) {
    const a = tasks(x.key),
      n = a.filter((t) => t.done).length;
    return (
      <div className="measure">
        {x.deadline && <span>Due {x.deadline}</span>}
        {a.length > 0 && (
          <>
            <span>
              {n} of {a.length} done
            </span>
            <progress max={a.length} value={n} />
          </>
        )}
      </div>
    );
  }
  function move(from, to) {
    if (from < 0 || to < 0 || to >= cards.length || from === to) return;
    const next = [...cards];
    next.splice(to, 0, ...next.splice(from, 1));
    commit(Object.fromEntries(next.map((x, i) => [x.key, { order: i }])));
  }
  function add(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      title = f.get("task").trim(),
      k = id();
    if (
      title &&
      change(k, {
        id: k,
        title,
        project: key,
        plan: f.get("day"),
        milestone: f.has("milestone"),
        pos: (all.at(-1)?.pos || 0) + 1024,
        cat: "",
        deleted: false,
        done: "",
      })
    )
      e.currentTarget.reset();
  }
  const pencil = (x) => (
    <button aria-label={"Edit " + (x.name || x.kind)} onClick={() => edit(x)}>
      <PenLine size={16} />
    </button>
  );
  function collection(kinds) {
    return (
      <div className="pins">
        {entries
          .filter((x) => kinds.includes(x.kind))
          .map((x) => (
            <article key={x.key}>
              {x.image && (
                <img src={x.image} alt={x.caption || "Inspiration"} />
              )}
              {x.link && /^https?:\/\//.test(x.link) && (
                <a href={x.link} target="_blank" rel="noreferrer">
                  {x.link}
                </a>
              )}
              <p>
                {x.note || x.caption || x.item} {x.cost}
              </p>
              {pencil(x)}
              <button
                onClick={() => {
                  if (confirm("Remove this " + x.kind + "?"))
                    change(x.key, { deleted: true, image: null });
                }}
              >
                Remove
              </button>
            </article>
          ))}
      </div>
    );
  }
  const create = (kind) => (
    <button onClick={() => edit({ kind })}>
      <Plus size={15} />
      {kind}
    </button>
  );
  const spent = entries.reduce((a, x) => a + Number(x.cost || 0), 0);
  return (
    <main className="projects">
      <div className="studio">
        {sync && (
          <button role="status" onClick={retry}>
            {sync}
          </button>
        )}
        {!key ? (
          <>
            <div className="tools">
              <h1>Projects</h1>
              <button
                className="primary"
                onClick={() => edit({ kind: "project", illustration: "Cat" })}
              >
                ＋ New project
              </button>
            </div>
            <div className="tools">
              {["Active", "Archived"].map((x, i) => (
                <button
                  key={x}
                  aria-pressed={archived === !!i}
                  onClick={() => archive(!!i)}
                >
                  {x}
                </button>
              ))}
            </div>
            {!cards.length && (
              <div className="blank">
                <Cup />
                <p>
                  {archived
                    ? "Nothing tucked away yet."
                    : "What are you dreaming up?"}
                </p>
              </div>
            )}
            <div className="folios">
              {cards.map((x, i) => (
                <article
                  key={x.key}
                  draggable
                  onDragStart={(e) =>
                    e.dataTransfer.setData("text/plain", x.key)
                  }
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    move(
                      cards.findIndex(
                        (c) => c.key === e.dataTransfer.getData("text/plain"),
                      ),
                      i,
                    );
                  }}
                >
                  <a draggable={false} href={"#/projects/" + x.key}>
                    <Cover p={x} />
                    <h2>{x.name}</h2>
                    <p>{x.description}</p>
                    {progress(x)}
                  </a>
                  <div className="tools">
                    {pencil(x)}
                    <button
                      disabled={!i}
                      aria-label="Move earlier"
                      onClick={() => move(i, i - 1)}
                    >
                      <ArrowLeft size={16} />
                    </button>
                    <button
                      disabled={i === cards.length - 1}
                      aria-label="Move later"
                      onClick={() => move(i, i + 1)}
                    >
                      <ArrowRight size={16} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : (
          <>
            <a href="#/projects">← Projects</a>
            {p?.kind === "project" && !p.deleted ? (
              <>
                <Cover p={p} />
                <div className="tools">
                  <h1>{p.name}</h1>
                  {pencil(p)}
                  <button
                    onClick={() => change(key, { archived: !p.archived })}
                  >
                    {p.archived ? "Reopen" : "Archive"}
                  </button>
                </div>
                <p>{p.description}</p>
                {progress(p)}
                <h2>Little steps</h2>
                <form className="tools" onSubmit={add}>
                  <input name="task" placeholder="Add a task…" required />
                  <input name="day" type="date" aria-label="Plan for" />
                  <label>
                    <input type="checkbox" name="milestone" /> Milestone
                  </label>
                  <button className="primary">Add</button>
                </form>
                {work.map((t) => (
                  <div className="step" key={t.id}>
                    <input
                      type="checkbox"
                      checked={!!t.done}
                      aria-label={"Complete " + t.title}
                      onChange={() => toggle(t)}
                    />
                    <button onClick={() => open(t)}>
                      {t.milestone ? "✳ " : ""}
                      {t.done ? <s>{t.title}</s> : t.title}{" "}
                      <small>
                        {t.sub?.length > 0 &&
                          t.sub.filter((s) => s.ok).length +
                            "/" +
                            t.sub.length +
                            " steps · "}
                        {t.plan} {t.due && "Due " + t.due}
                      </small>
                    </button>
                  </div>
                ))}
                <h2>Pinboard</h2>
                <div className="tools">
                  {create("note")}
                  {create("reference")}
                  {create("image")}
                </div>
                {collection(["image", "reference", "note"])}
                <details>
                  <summary>Budget & expenses</summary>
                  <p>
                    Spent {spent.toFixed(2)} {p.budget && "of " + p.budget}
                  </p>
                  {create("expense")}
                  {collection(["expense"])}
                </details>
                <button
                  onClick={() => {
                    if (
                      confirm(
                        "Delete project and pinboard? Tasks will stay in the planner.",
                      ) &&
                      commit({
                        [key]: { deleted: true, cover: null },
                        ...Object.fromEntries(
                          entries.map((x) => [
                            x.key,
                            { deleted: true, image: null },
                          ]),
                        ),
                        ...Object.fromEntries(
                          work.map((t) => [t.id, { project: null }]),
                        ),
                      })
                    )
                      location.hash = "/projects";
                  }}
                >
                  Delete project
                </button>
              </>
            ) : (
              <p>Project unavailable or still syncing.</p>
            )}
          </>
        )}
        {form && (
          <Form
            kind={form.kind}
            entry={form}
            close={() => edit(null)}
            save={save}
          />
        )}
      </div>
    </main>
  );
}
