import { mergeDailyStarts } from "./duration.js";
// Canonical wire form. A private PDF never enters the common ancestor or Firestore.
export const fresh = () => ({
  plans: [[], []],
  history: [],
  checks: [],
  menu: [],
  cart: {},
  steps: {},
  excluded: "",
});
export function shared(data) {
  if (!data) return fresh();
  return JSON.parse(
    JSON.stringify({
      ...data,
      plans: data.plans.map((list) => list.map((p) => ({ ...p, pdf: "" }))),
    }),
  );
}
export function localize(data, ...sources) {
  return {
    ...data,
    plans: data.plans.map((list, k) =>
      list.map((p) => {
        const pdf = sources
          .map((s) => s?.plans[k].find((o) => o.id === p.id)?.pdf)
          .find(Boolean);
        return { ...p, pdf: pdf || "" };
      }),
    ),
  };
}
export function equal(a, b) {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]))
  );
}
export class Ambiguous extends Error {}
function unsafe() {
  throw new Ambiguous("Modifiche incompatibili");
}
function pick(base, local, remote, both = unsafe) {
  if (equal(local, remote) || equal(base, remote)) return local;
  if (equal(base, local)) return remote;
  return both(base, local, remote);
}
function fields(b, l, r, resolve = (_, a, x, y) => pick(a, x, y)) {
  const entries = [];
  for (const key of new Set([b, l, r].flatMap((o) => Object.keys(o || {})))) {
    const value = resolve(
      key,
      ...[b, l, r].map((o) =>
        Object.hasOwn(o || {}, key) ? o[key] : undefined,
      ),
    );
    if (value !== undefined) entries.push([key, value]);
  }
  return Object.fromEntries(entries);
}
const identity = (s) => s?.id || JSON.stringify([s.version, s.day, s.start]);
function collection(b = [], l = [], r = [], key, merge = unsafe) {
  const maps = [b, l, r].map((list) => {
    const m = new Map(list.map((v) => [key(v), v]));
    if (m.size !== list.length || m.has(undefined)) unsafe();
    return m;
  });
  const result = [];
  for (const id of new Set([...maps[2].keys(), ...maps[1].keys()])) {
    const value = pick(...maps.map((m) => m.get(id)), (a, x, y) =>
      x && y ? merge(a, x, y) : unsafe(),
    );
    if (value) result.push(value);
  }
  return result;
}
const entries = (s, i) => s?.log.filter((v) => v.i === i) || [];
function sameSet(a, b) {
  return (
    a &&
    b &&
    a.i === b.i &&
    a.kg === b.kg &&
    String(a.rep ?? "") === String(b.rep ?? "") &&
    a.target === b.target
  );
}
function mergeWorkout(b, l, r) {
  if (
    !l ||
    !r ||
    identity(l) !== identity(r) ||
    l.items.length !== r.items.length
  )
    unsafe();
  if (b && identity(b) !== identity(l)) unsafe();
  const added = [];
  const log = [];
  const items = l.items.map((item, i) => {
    const a = entries(b, i),
      x = entries(l, i),
      y = entries(r, i);
    if (item.name !== r.items[i].name || item.count !== r.items[i].count)
      unsafe();
    const sets = pick(a, x, y, () => {
      // A set has a logical slot (workout, exercise, ordinal), even on retries.
      if (x.length < a.length || y.length < a.length) unsafe();
      return Array.from({ length: Math.max(x.length, y.length) }, (_, j) => {
        if (x[j] && y[j] && !sameSet(x[j], y[j])) unsafe();
        return y[j] || x[j];
      });
    });
    if (sets.length > item.count) unsafe();
    log.push(...sets);
    added[i] = sets.length;
    return fields(b?.items[i], item, r.items[i], (k, old, v, w) => {
      if ((k === "kg" || k === "rep") && x.length !== y.length) {
        // A completed set consumes its own draft. Preserve unrelated edits.
        const [short, long, draft, next] =
          x.length < y.length ? [x, y, v, w] : [y, x, w, v];
        if (sets.length === short.length) return draft;
        if (
          !equal(draft, old) &&
          draft !== undefined &&
          draft !== "" &&
          !equal(draft, long[short.length]?.[k]) &&
          !equal(draft, next)
        )
          unsafe();
        return next;
      }
      return pick(old, v, w);
    });
  });
  log.sort((x, y) => x.time - y.time);
  const recent = (l.log.at(-1)?.time || 0) > (r.log.at(-1)?.time || 0) ? l : r;
  const session = fields(b, l, r, (k, a, x, y) => {
    if (k === "log") return log;
    if (k === "dailyStarts") return mergeDailyStarts(a, x, y);
    if (k === "items") return items;
    if (k === "finish") return Math.max(x || 0, y || 0) || undefined;
    if (["focus", "end", "paused"].includes(k)) {
      const timer =
        equal(b?.log, l.log) && !equal(b?.log, r.log)
          ? r
          : equal(b?.log, r.log) && !equal(b?.log, l.log)
            ? l
            : recent;
      return k === "focus"
        ? timer[k]
        : equal(l.log, r.log)
          ? pick(a, x, y, () => timer[k])
          : timer[k];
    }
    return pick(a, x, y);
  });
  if (session.finish && added.some((n, i) => n !== Number(items[i].count)))
    unsafe();
  if (!session.finish && added.every((n, i) => n === Number(items[i].count))) {
    session.finish = log.at(-1)?.time;
    if (!session.finish) unsafe();
  }
  if (
    !session.finish &&
    added[session.focus] >= Number(items[session.focus]?.count)
  )
    session.focus = added.findIndex((n, i) => n < items[i].count);
  return session;
}
function mergeHistory(b, l, r) {
  return collection(b, l, r, identity, mergeWorkout).sort(
    (a, b) => a.finish - b.finish,
  );
}
function sessionState(b, l, r, history, interrupted) {
  const active = pick(b.session, l.session, r.session, (base, x, y) => {
    if (x && y) return mergeWorkout(base, x, y);
    const ongoing = x || y;
    const final = [...history, ...interrupted].find(
      (s) => identity(s) === identity(ongoing),
    );
    if (!base || !final || !final.finish) unsafe();
    // A disconnected device may still show an earlier prefix of a finished workout.
    const combined = mergeWorkout(base, ongoing, final);
    if (!equal(combined.log, final.log)) unsafe();
    const index = history.indexOf(final);
    if (index >= 0) history[index] = combined;
    return undefined;
  });
  if (
    active &&
    [...history, ...interrupted].some((s) => identity(s) === identity(active))
  )
    unsafe();
  return active;
}
const foodKeys = [
  "menu",
  "cart",
  "menuName",
  "created",
  "step",
  "free",
  "swap",
  "menuStock",
  "offset",
  "excluded",
  "stock",
];
function food(s) {
  return Object.fromEntries(
    foodKeys.filter((k) => Object.hasOwn(s, k)).map((k) => [k, s[k]]),
  );
}
const mapFields = (a, x, y) => fields(a, x, y);
export function reconcile(b, l, r) {
  if (!b) {
    if (equal(l, r)) return l;
    // Older clients never stored a common ancestor. Only combine provable
    // prefixes of one workout; never guess whether absent records were deleted.
    const { session: x, ...left } = l,
      { session: y, ...right } = r;
    if (!x || !y || !equal(left, right) || identity(x) !== identity(y))
      unsafe();
    const [short, long] = x.log.length <= y.log.length ? [x, y] : [y, x];
    if (!short.log.every((v, i) => sameSet(v, long.log[i]))) unsafe();
    const session = mergeWorkout(undefined, x, y);
    if (session.finish) unsafe();
    return { ...l, session };
  }
  if (equal(l, r) || equal(b, r)) return l;
  if (equal(b, l)) return r;
  // Independently started but overlapping copies cannot be identified safely.
  const known = new Set(b.history.map(identity));
  const additions = (side) =>
    side.history.filter((s) => !known.has(identity(s)));
  const leftNew = additions(l),
    rightNew = additions(r);
  for (const x of leftNew)
    for (const y of rightNew) {
      if (
        identity(x) !== identity(y) &&
        x.day === y.day &&
        x.version === y.version &&
        x.start < y.finish &&
        y.start < x.finish
      )
        unsafe();
    }
  const history = [...pick(b.history, l.history, r.history, mergeHistory)];
  const interrupted = pick(
    b.interrupted,
    l.interrupted,
    r.interrupted,
    (a, x, y) => collection(a, x, y, identity),
  );
  let session = sessionState(b, l, r, history, interrupted || []);
  if (session?.finish) {
    if (!session.trial) history.push(session);
    session = undefined;
  }
  if (
    history.some((s) =>
      interrupted?.some((stop) => identity(stop) === identity(s)),
    )
  )
    unsafe();
  const plans = b.plans.map((p, i) => pick(p, l.plans[i], r.plans[i]));
  if (session && session.version !== plans[0].at(-1)?.id) unsafe();
  const menu = pick(food(b), food(l), food(r), (a, x, y) => {
    if (!equal(x.menu, y.menu) || x.created !== y.created) unsafe();
    return fields(a, x, y, (k, u, v, w) =>
      pick(u, v, w, k === "cart" ? mapFields : unsafe),
    );
  });
  for (const s of [l, r]) {
    if (
      s.plans[1].at(-1)?.id !== plans[1].at(-1)?.id &&
      !equal(food(s), food(b))
    )
      unsafe();
  }
  const result = fields(b, l, r, (k, a, x, y) => {
    if (foodKeys.includes(k)) return undefined;
    switch (k) {
      case "plans":
        return plans;
      case "session":
        return session;
      case "history":
        return history;
      case "interrupted":
        return interrupted;
      case "checks":
        return pick(a, x, y, (u, v, w) =>
          collection(u, v, w, (c) => c.id || JSON.stringify(c)),
        );
      case "recipes":
        return pick(a, x, y, (u, v, w) => collection(u, v, w, (c) => c.key));
      case "weekClosures":
      case "labels":
      case "steps":
        return pick(a, x, y, mapFields);
      case "period":
      case "block":
        return pick(a, x, y, () => y);
      default:
        return pick(a, x, y);
    }
  });
  return { ...result, ...menu };
}
