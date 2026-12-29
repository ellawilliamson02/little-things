import Grip from "./Grip";
const stages = [
  "Request",
  "Reached out",
  "Planning",
  "Quoted",
  "Deposit paid",
  "Working",
  "Round one",
  "Round one review",
  "Revisions",
  "Round two",
  "Round two review",
  "Handover",
  "Invoice sent",
  "Invoice paid",
];
const indexOfStage = (x) => stages.indexOf(x.stage);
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
  const [view, choose] = useState("Active"),
    [sort, setSort] = useState(map.prefs?.projectSort || "Stage"),
    [stageFilter, filterBy] = useState(""),
    [form, edit] = useState(null);
  function sortBy(value) {
    setSort(value);
    commit({ prefs: { projectSort: value } });
  }
  const key = route.split("/")[2],
    p = map[key];
  const list = Object.values(map).filter((x) => x.key && !x.deleted);
  const projects = list.filter((x) => x.kind === "project");
  const cards = projects
    .filter(
      (x) =>
        (view === "All" || !!x.archived === (view === "Archived")) &&
        (!stageFilter || stageFilter === (x.stage || "No stage")),
    )
    .sort(
      (a, b) =>
        (sort === "Stage" && indexOfStage(b) - indexOfStage(a)) ||
        a.order - b.order ||
        a.key.localeCompare(b.key),
    );
  const lanes = React.useRef();
  React.useLayoutEffect(() => {
    const el = lanes.current,
      first = el?.querySelector("[data-lane]:has([data-card])");
    if (el && first) el.scrollLeft = Math.max(0, first.offsetLeft - 30);
  }, [sort, view, stageFilter, !cards.length]);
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
  function changeStage(x, stage) {
    if (stage === (x.stage || "")) return true;
    const n = stages.indexOf(stage);
    if (
      n > 4 &&
      !x.depositPaid &&
      !confirm(
        "Has the deposit been paid? Confirm to mark it paid and move into " +
          stage +
          ".",
      )
    )
      return;
    return change(x.key, {
      stage,
      depositPaid: n >= 4,
      archived:
        stage === "Invoice paid"
          ? true
          : x.stage === "Invoice paid"
            ? false
            : !!x.archived,
    });
  }
  function stage(x) {
    const i = indexOfStage(x);
    return (
      <div className="stage">
        <select
          aria-label={"Stage for " + x.name}
          value={x.stage || ""}
          onChange={(e) => changeStage(x, e.target.value)}
        >
          <option value="">No stage</option>
          {stages.map((v) => (
            <option key={v} value={v}>
              {v === "Invoice paid" ? "Invoice paid · Done" : v}
            </option>
          ))}
        </select>
        {i >= 0 && (
          <div
            className="heat"
            role="progressbar"
            aria-label="Project stage"
            aria-valuemin={1}
            aria-valuemax={stages.length}
            aria-valuenow={i + 1}
            aria-valuetext={x.stage}
          >
            {stages.map((v, n) => (
              <i
                key={v}
                title={v}
                style={
                  n <= i
                    ? {
                        background:
                          i < 4
                            ? "#c47a47"
                            : i < 11
                              ? "var(--accent)"
                              : "#538158",
                      }
                    : {}
                }
              />
            ))}
          </div>
        )}
      </div>
    );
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
    const slots = cards.map((x) => x.order).sort((a, b) => a - b);
    if (
      commit(
        Object.fromEntries(
          next.map((x, i) => [x.key, { order: slots[i] + i * 0.001 }]),
        ),
      ) &&
      sort !== "Board"
    )
      sortBy("Manual");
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
  function card(x, i) {
    return (
      <article key={x.key} data-card={x.key}>
        <div className="tools">
          {x.archived && <small>Archived</small>}
          <Grip
            label={"Move " + x.name}
            selector="[data-card],[data-lane]"
            drop={(el) => {
              const target = el.dataset.card;
              const lane = el.closest("[data-lane]")?.dataset.lane;
              if (lane != null && !changeStage(x, lane)) return;
              if (target)
                move(
                  i,
                  cards.findIndex((c) => c.key === target),
                );
              else if (lane != null) change(x.key, { order: Date.now() });
            }}
          />
        </div>
        <a draggable={false} href={"#/projects/" + x.key}>
          <Cover p={x} />
          <h2>{x.name}</h2>
          <p>{x.description}</p>
          {progress(x)}
        </a>
        {stage(x)}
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
    );
  }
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
              {["All", "Active", "Archived"].map((x) => (
                <button
                  key={x}
                  aria-pressed={view === x}
                  onClick={() => {
                    choose(x);
                    filterBy("");
                  }}
                >
                  {x}
                </button>
              ))}
            </div>
            <div className="tools stageTools">
              <select
                aria-label="Filter by stage"
                value={stageFilter}
                onChange={(e) => filterBy(e.target.value)}
              >
                <option value="">All stages</option>
                {["No stage", ...stages].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <select
                aria-label="Sort projects"
                value={sort}
                onChange={(e) => sortBy(e.target.value)}
              >
                <option value="Stage">Furthest along</option>
                <option value="Manual">My order</option>
                <option value="Board">Stage columns</option>
              </select>
            </div>
            {!cards.length && (
              <div className="blank">
                <Cup />
                <p>
                  {view === "Archived"
                    ? "Nothing tucked away yet."
                    : "What are you dreaming up?"}
                </p>
              </div>
            )}
            {sort === "Board" ? (
              <div ref={lanes} className="lanes">
                {["", ...stages]
                  .filter(
                    (v) => !stageFilter || stageFilter === (v || "No stage"),
                  )
                  .map((v) => (
                    <section key={v} data-lane={v}>
                      <h2>{v || "No stage"}</h2>
                      {cards
                        .filter((x) => (x.stage || "") === v)
                        .map((x) => card(x, cards.indexOf(x)))}
                    </section>
                  ))}
              </div>
            ) : (
              <div className="folios">{cards.map(card)}</div>
            )}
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
                {stage(p)}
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
                  <div className="step" key={t.id} data-step={t.id}>
                    <Grip
                      label={"Move " + t.title}
                      selector="[data-step]"
                      drop={(el) => {
                        const sorted = [...work],
                          dest = work.findIndex(
                            (x) => x.id === el.dataset.step,
                          );
                        if (dest < 0 || sorted[dest] === t) return;
                        sorted.splice(
                          dest,
                          0,
                          ...sorted.splice(work.indexOf(t), 1),
                        );
                        commit(
                          Object.fromEntries(
                            sorted.map((x, i) => [
                              x.id,
                              { pos: work[i].pos + i * 0.00001 },
                            ]),
                          ),
                        );
                      }}
                    />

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
