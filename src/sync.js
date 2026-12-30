import { createClient } from "@supabase/supabase-js";
import { url, publishable } from "./public-config";
import { merge, id } from "./model";
export const db = createClient(url, publishable);
export function storeFor(uid) {
  const key = "lt.v1." + uid;
  const get = () =>
    JSON.parse(localStorage.getItem(key) || '{"map":{},"queue":[]}');
  let state = get(),
    busy = false,
    listener = () => {},
    problem = "";
  function publish() {
    listener({ map: state.map, count: state.queue.length, problem });
  }
  function persist(v) {
    try {
      localStorage.setItem(key, JSON.stringify(v));
      state = v;
      publish();
      return true;
    } catch {
      problem = "Storage full · edit not saved. Export before closing.";
      publish();
      return false;
    }
  }
  let typingTimer;
  function update(changes) {
    const s = get();
    const [item] = Object.keys(changes);
    const isTyping =
      Object.keys(changes).length === 1 &&
      s.map[item]?.kind === "notebook" &&
      Object.keys(changes[item]).every((k) => k === "lines" || k === "title");
    // Persist each keystroke offline. Consecutive edits to the same field
    // supersede its pending snapshot, always with a fresh id for in-flight writes.
    const previous = s.queue.at(-1)?.changes;
    if (
      isTyping &&
      previous &&
      Object.keys(previous).length === 1 &&
      previous[item] &&
      Object.keys(previous[item]).every((k) => Object.hasOwn(changes[item], k))
    )
      s.queue.pop();
    const ok = persist({
      map: merge(s.map, changes),
      queue: [...s.queue, { batch_id: id(), changes }],
    });
    if (ok) {
      clearTimeout(typingTimer);
      if (isTyping) typingTimer = setTimeout(sync, 280);
      else queueMicrotask(sync);
    }
    return ok;
  }
  async function run() {
    if (busy) return;
    if (!navigator.onLine) {
      problem = "Offline";
      publish();
      return;
    }
    busy = true;
    try {
      while (get().queue.length) {
        const batch = get().queue[0];
        const { error } = await db.rpc("apply_changes", batch);
        if (error) throw error;
        const s = get();
        if (
          !persist({
            ...s,
            queue: s.queue.filter((q) => q.batch_id !== batch.batch_id),
          })
        )
          return;
      }
      const map = {};
      for (let n = 0; ; n += 500) {
        const { data, error } = await db
          .from("planner_items")
          .select("id,body")
          .order("id")
          .range(n, n + 499)
          .retry(false);
        if (error) throw error;
        for (let r of data) map[r.id] = r.body;
        if (data.length < 500) break;
      }
      const s = get();
      problem = "";
      persist({
        map: s.queue.reduce((m, q) => merge(m, q.changes), map),
        queue: s.queue,
      });
    } catch {
      problem = "Sync paused · retry";
      publish();
    } finally {
      busy = false;
    }
  }
  function sync() {
    if (navigator.locks) return navigator.locks.request(key, run);
    return run();
  }
  return {
    get,
    update,
    sync,
    subscribe(fn) {
      listener = fn;
      publish();
      sync();
      const timer = setInterval(() => {
        if (!document.hidden) sync();
      }, 25000);
      const receive = (e) => {
        if (e.key === key) {
          state = get();
          publish();
        }
      };
      window.addEventListener("storage", receive);
      for (let k of ["focus", "offline", "online"])
        window.addEventListener(k, sync);
      return () => {
        listener = () => {};
        clearInterval(timer);
        window.removeEventListener("storage", receive);
        for (let k of ["focus", "offline", "online"])
          window.removeEventListener(k, sync);
      };
    },
  };
}
