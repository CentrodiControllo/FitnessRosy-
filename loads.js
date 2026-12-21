// Match the same occurrence when a movement appears twice in one workout.
export function priorLoads(history, session, index, limit = 6) {
  const name = session.items[index].name;
  const occurrence = session.items
    .slice(0, index)
    .filter((x) => x.name === name).length;
  const records = [];
  for (let k = history.length - 1; k >= 0 && records.length < limit; k--) {
    const past = history[k];
    if (past.day !== session.day) continue;
    let seen = 0;
    const i = past.items.findIndex(
      (x) => x.name === name && seen++ === occurrence,
    );
    if (i < 0) continue;
    const sets = past.log.filter((l) => l.i === i);
    if (sets.length) records.push({ finish: past.finish, sets });
  }
  return records;
}

export function difference(value, old) {
  if (!Number.isFinite(value) || !Number.isFinite(old)) return null;
  return Math.round((value - old) * 100) / 100;
}

// Choose the next draft without changing a recorded set. Valid zero is never
// discarded if entered in the current workout; older unmarked zeros do not
// reset a positive load halfway through an otherwise identical session.
export const validLoad = value => Number.isFinite(value) && value >= 0;
export function proposedLoad(draft, done, previous = []) {
  if (validLoad(draft)) return draft;
  const last = done.findLast(set => validLoad(set.kg));
  if (!last) return validLoad(previous[0]?.kg) ? previous[0].kg : 0;
  const past = previous[done.length];
  const followsHistory = done.every((set, i) => set.manualWeight !== true && set.kg === previous[i]?.kg);
  if (followsHistory && validLoad(past?.kg) &&
      (past.kg !== 0 || last.kg === 0 || typeof past.manualWeight === "boolean")) return past.kg;
  return last.kg;
}
