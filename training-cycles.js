import { trainingDays } from "./workout-table.js";

// This is the attendance cycle, not the trainer's progression block or a
// Monday-to-Sunday calendar week. Existing sessions remain unchanged.
export function trainingCycles(plan, history = [], closures = {}) {
  const schedule = trainingDays(plan?.rows);
  const closed = [];
  let days = new Set(), workouts = 0, first = null, last = null, total = 0;
  const snapshot = (kind, at = last) => ({
    number: closed.length + 1,
    days: [...days].sort((a, b) => a - b),
    workouts, first, last, closedAt: at, kind,
  });
  const close = (kind, at) => {
    closed.push(snapshot(kind, at));
    days = new Set(); workouts = 0; first = last = null;
  };
  if (plan && schedule.length) {
    const markers = Array.isArray(closures?.[String(plan.id)])
      ? closures[String(plan.id)] : [];
    const events = [
      ...history.filter(h => h.version === plan.id && !h.trial &&
        Number.isFinite(h.finish) && h.finish > 0 && schedule.includes(h.day))
        .map(h => ({at: h.finish, day: h.day, start: h.start, key: String(h.id ?? h.start ?? "")})),
      ...[...new Set(markers)].filter(t => Number.isFinite(t) && t > 0)
        .map(at => ({at, manual: true, key: ""})),
    ].sort((a, b) => a.at - b.at || Number(!!a.manual) - Number(!!b.manual) ||
      (Number(a.start) || 0) - (Number(b.start) || 0) || a.key.localeCompare(b.key));
    for (const event of events) {
      if (event.manual) {
        // An automatic closure or a simultaneous closure on another device
        // must not create an empty week.
        if (workouts) close("manual", event.at);
      } else {
        first ??= event.at;
        last = event.at;
        total++;
        workouts++;
        days.add(event.day);
        if (days.size === schedule.length) close("complete", event.at);
      }
    }
  }
  return { schedule, closed, current: snapshot("open"), total };
}

export function manualCycleClose(plan, history, closures, at = Date.now()) {
  const state = trainingCycles(plan, history, closures);
  if (!plan || !state.current.workouts) throw Error("Nessun allenamento da chiudere.");
  if (!Number.isFinite(at) || at <= 0) throw Error("Data chiusura non valida.");
  const key = String(plan.id);
  const markers = Array.isArray(closures?.[key]) ? closures[key] : [];
  return {...closures, [key]: [...markers, Math.max(at, state.current.last)]};
}
