// Keep corrections scoped to the exact recorded set, never to the draft or another exercise.
export function correctSet(session, exerciseIndex, entry, change) {
  const pos = session?.log.indexOf(entry) ?? -1;
  if (pos < 0 || entry.i !== exerciseIndex || !session.items[exerciseIndex])
    throw Error("Serie non più disponibile. Riapri l’esercizio.");
  if (change.remove) {
    const wasLast = pos === session.log.length - 1;
    session.log.splice(pos, 1);
    if (wasLast) {
      session.end = 0;
      delete session.paused;
    }
    return;
  }
  const kg = Number(change.kg);
  const rep = String(change.rep ?? "").trim();
  if (String(change.kg ?? "").trim() === "" || !Number.isFinite(kg) || kg < 0 ||
      (rep !== "" && (!Number.isInteger(Number(rep)) || Number(rep) < 0)))
    throw Error("Controlla peso e ripetizioni.");
  session.log[pos] = {...entry, kg, rep, ...(kg !== entry.kg ? {manualWeight:true} : {})};
}
