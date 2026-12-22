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

 // Training suggestions may follow an identical exercise to another day.
 // Keep same-plan/same-day history preferred; don't confuse repeated names.
export function trainingPriorLoads(history, session, index, limit=6) {
  const past=history.filter(h=>!h.trial&&h!==session&&(!session.id||h.id!==session.id)).slice().sort((a,b)=>a.finish-b.finish);
  const preferred=priorLoads(past.filter(h=>h.version===session.version),session,index,limit);
  if(preferred.length)return preferred.map(r=>({...r,day:session.day}));
  const name=session.items[index].name;
  const unique=session.items.filter(x=>x.name===name).length===1;
  for(const record of past.slice().reverse()){
    if(record.day===session.day){
      if(priorLoads([record],session,index,1).length)
        return priorLoads(past,session,index,limit).map(r=>({...r,day:session.day}));
    }else if(unique&&record.items.filter(x=>x.name===name).length===1){
      const i=record.items.findIndex(x=>x.name===name);
      const sets=record.log.filter(l=>l.i===i);
      if(sets.length)return [{finish:record.finish,sets,day:record.day,crossDay:true}];
    }
  }
  return [];
}
