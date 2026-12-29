export const id = () => crypto.randomUUID();
export const initial = {
  name: "Ella",
  monday: true,
  art: true,
  completed: false,
  theme: "Chocolate & Raspberry",
  categories: ["Life", "Work", "From Ella Margaret", "Fashion", "Errands"].map(
    (name, i) => ({
      id: "c" + i,
      name,
      color: ["#93ad81", "#77b2d6", "#ef719d", "#dba122", "#b794c7"][i],
    }),
  ),
};
export const dateKey = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export const noon = (s) => new Date(s + "T12:00:00");
export function shift(s, n) {
  const d = noon(s);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}
export const first = (s, mon) =>
  shift(s, -((noon(s).getDay() + (mon ? 6 : 0)) % 7));
export const fmt = (s, o = { month: "short", day: "numeric" }) =>
  noon(s).toLocaleDateString("en-US", o);
export const when = (pick, today) =>
  pick === "Today"
    ? today
    : pick === "Tomorrow"
      ? shift(today, 1)
      : pick === "This week"
        ? "week"
        : pick === "Someday"
          ? ""
          : pick;
export function following(s, rule, anchor) {
  if (rule === "Monthly") {
    let d = noon(s);
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    d.setDate(
      Math.min(
        anchor || noon(s).getDate(),
        new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
      ),
    );
    return dateKey(d);
  }
  return shift(s, rule === "Weekly" ? 7 : 1);
}
export function finish(t, today, map) {
  const patches = { [t.id]: { done: t.done ? "" : today } };
  const next = (t.series || t.id) + "~" + ((t.occ || 0) + 1);
  if (t.done) {
    if (map[next] && !map[next].done && !map[next].changed)
      patches[next] = { deleted: true };
    return patches;
  }
  if (t.repeat && (!map[next] || map[next].deleted)) {
    let date = t.plan && t.plan !== "week" ? t.plan : today;
    let due = t.due,
      anchor = t.anchor || noon(date).getDate(),
      dueAnchor = t.dueAnchor || (due ? noon(due).getDate() : 0);
    do {
      date = following(date, t.repeat, anchor);
      if (due) due = following(due, t.repeat, dueAnchor);
    } while (date <= today);
    patches[next] = {
      ...t,
      id: next,
      series: t.series || t.id,
      occ: (t.occ || 0) + 1,
      anchor,
      dueAnchor,
      plan: date,
      due,
      done: "",
      deleted: false,
      changed: false,
      sub: (t.sub || []).map((x) => ({ ...x, ok: false })),
    };
  }
  return patches;
}
export function section(t, day, today, mon) {
  if (t.done) return "Completed";
  if (t.plan === day) return "day";
  if (day === today && t.plan && t.plan < today) return "Earlier plans";
  if (
    !t.explicitPlan &&
    (t.due === day || (day === today && t.due && t.due < today))
  )
    return "day";
  if (!t.plan) return "Someday";
  if (
    t.plan === "week" ||
    (t.plan >= first(day, mon) && t.plan <= shift(first(day, mon), 6))
  )
    return "This week";
  return "Other dates";
}
export function merge(map, patches) {
  const out = { ...map };
  for (const [k, v] of Object.entries(patches)) out[k] = { ...map[k], ...v };
  return out;
}
