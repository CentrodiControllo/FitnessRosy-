// Keep the workout identity unchanged; record the first training access per local day.
const valid = t => Number.isFinite(t) && t > 0;
export function dayKey(t) {
  const d = new Date(t);
  return [d.getFullYear(), d.getMonth()+1, d.getDate()].join("-");
}
export function mergeDailyStarts(...maps) {
  const result = {};
  for (const map of maps) for (const [k,v] of Object.entries(map || {}))
    if (valid(v) && dayKey(v) === k) result[k] = Math.min(result[k] ?? v,v);
  return result;
}
export function dailyStart(session, at) {
  const key = dayKey(at);
  const known = [session.start, session.dailyStarts?.[key], ...(session.log || []).map(x=>x.time)]
    .filter(t=>valid(t) && t <= at && dayKey(t) === key);
  return Math.min(at, ...known);
}
export function resumeToday(session, at) {
  const key = dayKey(at);
  const start = dailyStart(session, at);
  if (session.dailyStarts?.[key] !== start)
    session.dailyStarts = {...session.dailyStarts, [key]: start};
  return start;
}
export function todayMinutes(session, at) {
  return Math.floor(Math.max(0,at-dailyStart(session,at))/60000);
}
// Historical sessions without first-access records are approximated from their set timestamps.
export function historyMinutes(session) {
  const ranges = {};
  function add(t) {
    if (!valid(t) || !valid(session.finish) || t > session.finish) return;
    const k=dayKey(t), a=ranges[k] ?? [t,t];
    ranges[k]=[Math.min(a[0],t),Math.max(a[1],t)];
  }
  add(session.start);
  Object.values(session.dailyStarts || {}).forEach(add);
  (session.log || []).forEach(x=>add(x.time));
  add(session.finish);
  return Math.floor(Object.values(ranges).reduce((sum,[a,b])=>sum+b-a,0)/60000);
}
export function historyEstimated(session) {
  return dayKey(session.start) !== dayKey(session.finish);
}
