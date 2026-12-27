import { monthKey, historyKey, selectHistory, totals, monthFrequency, peak, historicalRecords, sessionComparison, exerciseSeries, groupHistory, monthlyProgress, exerciseChoices } from "./history-stats.js";
import { correctSet } from "./set-correction.js";
import { resumeToday, todayMinutes, historyMinutes, historyEstimated } from "./duration.js";
import { watchRosyUpdates, offerRosyUpdate } from "./update-check.js";
import { mountRosyAI, configureRosyAI, rosyAIButton } from "./rosy-ai.js";
import { editPortrait, showPortrait } from "./portrait.js";
import { alertControl, checkRest } from "./rest-alert.js";
import { validReleaseDate, detectReleaseDate, formatReleaseDate } from "./plan-dates.js";
import { trainingPriorLoads, priorLoads, difference, proposedLoad, validLoad } from "./loads.js";
import { pdfTools } from "./pdf-reader.js";
import { currentWeek, localDay } from "./weeks.js";
import { trainingCycles, manualCycleClose } from "./training-cycles.js";
import {
  menuFor,
  generateMenu,
  shopping,
  mealValues,
  preparation,
} from "./kitchen.js";
import { dietText, parseDiet } from "./diet.js";
import { workoutTable, exerciseFields, trainingDays, validDay } from "./workout-table.js";
import { get, set } from "./archive.js";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll('"', "&quot;");
const pages = ["Home", "Allenamento", "Alimentazione", "Progressi", "Altro"],
  icons = [House, Dumbbell, Utensils, ChartColumn, Ellipsis];
let jump;
let page = 0,
  actions = [],
  focus = 0,
  kind = 0,
  draftMeta = {},
  draft = "",
  pdf = "",
  preview = 1,
  source = [],
  busy = false;
let editing = false;
if (import.meta.env.PROD && navigator.serviceWorker) {
  watchRosyUpdates({offer:()=>offerRosyUpdate(()=>{
    if (busy || document.querySelector("dialog[open],.sessionHead")) {
      alert("Completa l’operazione o chiudi l’allenamento prima di aggiornare.");
      return false;
    }
    if (editing && !confirm("Potresti avere modifiche non salvate nel modulo aperto. Aggiornare ora?")) return false;
    return true;
  })}).catch(()=>{});
}
import config from "./firebase-config.js";
const cloud = await (await import("./cloud.js")).connect(config);
const currentAiUser = () => {
  try { return cloud.aiUser?.() ?? null; } catch { return null; }
};
configureRosyAI(currentAiUser);
const accountExit = document.createElement("button");
accountExit.type = "button";
accountExit.id = "accountExit";
accountExit.dataset.rosyLogout = "";
accountExit.textContent = "Cambia account / Esci";
document.querySelector(".displayTools").prepend(accountExit);
document.addEventListener("click", async event => {
  if (!event.target.closest("[data-rosy-logout]") || busy) return;
  if (editing && !confirm("Potresti avere modifiche non salvate nel modulo aperto. Uscire?")) return;
  busy = true;
  accountExit.disabled = true;
  try { await cloud.logout(); }
  catch (error) { alert(error.message || "Uscita non riuscita."); }
  finally { accountExit.disabled = false; busy = false; }
});
const db = cloud.key,
  now = () => Date.now(),
  date = (t) => new Date(t).toLocaleDateString("it-IT");
let d = (cloud ? structuredClone(cloud.initial) : await get(db)) ?? {
  plans: [[], []],
  history: [],
  checks: [],
  menu: [],
  cart: {},
  steps: {},
  excluded: "",
};
const emptyArchive = cloud && !cloud.initial ? JSON.stringify(d) : null;
focus = d.session?.focus ?? 0;
const active = (k) => d.plans[k].at(-1),
  btn = (label, fn, c = "") =>
    `<button class="${c}" data-i="${actions.push(fn) - 1}">${esc(label)}</button>`;
const go = (n) => {
  if (n !== 0) justFinished = null;
  if (n === 2) openFood("home");
  page = n;
  scrollTo(0, 0);
};
async function save() {
  if (d.session) {
    d.session.focus = focus;
    if (page === 1) resumeToday(d.session, now());
  }
  if (cloud?.empty && JSON.stringify(d) === emptyArchive) return;
  await (cloud ? cloud.save(d) : set(db, d));
  if (d.auto) {
    const key = db + "-snapshots",
      copies = (await get(key)) || [];
    const day = date(now());
    if (copies[0]?.day !== day)
      await set(key, [{ day, data: d }, ...copies].slice(0, 3));
  }
}
document.onclick = async (e) => {
  const b = e.target.closest("button[data-i]");
  if (!b || busy) return;
  busy = true;
  try {
    await actions[b.dataset.i](b);
    checkRest(d.session);
    await save();
    render();
  } catch (error) {
    alert(error.message);
  } finally {
    busy = false;
  }
};
function week(t) {
  const a = new Date(t);
  a.setHours(0, 0, 0, 0);
  a.setDate(a.getDate() - ((a.getDay() + 6) % 7));
  return +a;
}
function cycleState(plan = active(0)) {
  return trainingCycles(plan, d.history, d.weekClosures);
}
function closeTrainingCycle() {
  if (d.session) throw Error("Concludi la sessione prima di chiudere la settimana.");
  const plan = active(0), c = cycleState(plan);
  if (!c.current.workouts) return;
  if (!confirm("Chiudere la settimana " + c.current.number + " con " + c.current.days.length + "/" + c.schedule.length + " giorni completati? Gli allenamenti restano nello storico.")) return;
  d.weekClosures = manualCycleClose(plan, d.history, d.weekClosures, now());
}
function cycleHistory(plan = active(0), archived = false) {
  const c = cycleState(plan);
  const list = [...c.closed, ...(archived && c.current.workouts ? [c.current] : [])].reverse();
  if (!list.length) return "";
  return `<details class="cycleLog"><summary>Storico settimane · ${list.length}</summary><div class="cycleHistoryList">${list.map(w =>
    `<div class="cycleHistoryRow"><span>Sett. ${w.number}</span><b>${w.days.length}/${c.schedule.length}</b><small>${w.kind === "complete" ? "Completa" : w.kind === "manual" ? "Incompleta" : "Non conclusa"}${w.workouts > w.days.length ? " · +" + (w.workouts - w.days.length) + " extra" : ""}</small></div>`).join("")}</div></details>`;
}
function cycleSummary(c, showHistory = false, showDays = false) {
  if (!c.schedule.length) return "";
  const w = c.current;
  const extra = w.workouts - w.days.length;
  return `<div class="cyclePanel"><div class="cycleHead"><div class="cycleTitle"><b>Settimana ${w.number}</b><small>${w.days.length}/${c.schedule.length} giorni${extra ? " · +" + extra + " extra" : ""}</small></div>${w.workouts && !d.session ? `<button type="button" class="cycleClose" data-i="${actions.push(closeTrainingCycle)-1}" aria-label="Chiudi settimana">Chiudi</button>` : ""}</div><progress aria-label="Giorni completati nella settimana" max="${c.schedule.length}" value="${w.days.length}"></progress>${showDays ? `<div class="cycleDays">${c.schedule.map(day=>`<small class="${w.days.includes(day) ? "dayDone" : ""}">${w.days.includes(day) ? "✓" : "○"} G${day}</small>`).join("")}</div>` : ""}${showHistory ? cycleHistory() : ""}</div>`;
}
function days() {
  if (!active(0)) return btn("Importa scheda", () => startDay(), "primary");
  const c=cycleState();
  return c.schedule.map(day => btn("Giorno " + day, () => startDay(day), c.current.days.includes(day) ? "cycleDayDone" : "")).join("");
}
function startDay(day) {
  if (d.session) return go(1);
  if (!active(0)) {
    kind = 0;
    draft = pdf = ""; draftMeta = {};
    source = [];
    go(5);
    return;
  }
  const items = structuredClone(
    active(0).rows.filter((x) => x.day === day),
  );
  const trainingWeek = applyWeek(items);
  d.session = {
    id: crypto.randomUUID(),
    trainingWeek,
    day,
    trial: !!$("#trial")?.checked,
    items,
    start: now(),
    version: active(0).id,
    log: [],
    end: 0,
  };
  focus = 0;
  go(1);
}
import {
  createElement,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  ChevronDown,
  Check,
  House,
  Dumbbell,
  Utensils,
  ChartColumn,
  Ellipsis,
  CalendarDays,
  ChefHat,
  ShoppingCart,
  TrendingUp,
  Scale,
  Salad,
  Refrigerator,
  CalendarRange,
} from "lucide";
const icon = (a) => createElement(a).outerHTML;
function home() {
  const c = cycleState();
  const nextDay = !d.session && c.current.days.length && c.schedule.find(day => !c.current.days.includes(day));
  const goal = c.schedule.length ? cycleSummary(c, false, true) : "<p>Carica la scheda per vedere quante giornate prevede.</p>";
  const shopping = unique(d.menu.filter((x) => !x.free).map(foodKey));
  const check = d.checks.at(-1);
  const last = d.history.at(-1);
  const target = (action) => {
    go(2);
    openFood(action);
  };
  const tile = (a, label, action) =>
    `<button data-i="${actions.push(action) - 1}">${icon(a)}${label}</button>`;
  return `${last && last === justFinished && !d.session ? workoutRecap(last) : ""}<div class="welcome"><h1>${new Date().getHours() < 18 ? "Buongiorno" : "Buonasera"}${cloud.admin ? ", Admin" : ", " + esc(d.nickname?.trim() || "Rosy")}.</h1>Pronta per il tuo allenamento?</div>
 ${!active(0) && !active(1) ? planInput() : ""}<div class="board"><section class="lift"><h2>${icon(Dumbbell)} Allenamento di oggi</h2>
 ${d.session ? `<b>Giorno ${esc(d.session.day)}</b>${btn("Riprendi allenamento", () => go(1), "primary")}` : `<p>${active(0) ? "Scegli il giorno" : "Importa la scheda per iniziare"}</p>${blockPicker()}<div class="day">${days()}</div>`}${pdfTools(active(0), 0)}</section>
 <section class="cycleHome">${goal}${
   nextDay
     ? btn("Continua · Giorno " + nextDay, () => startDay(nextDay), "primary")
     : ""
 }${
   last && !d.session
     ? btn("Gestisci allenamenti", () => {
         go(1);
         jump = "trainingHistory";
       })
     : ""
 }</section>
 <section class="food wide"><h2>${icon(Utensils)} Alimentazione</h2><div class="tiles">${tile(Salad, "Genera pasto", () => target("single"))}${tile(CalendarDays, "Genera giornata", () => target("day"))}${tile(CalendarRange, "Genera settimana", () => target("week"))}${tile(ChefHat, "Meal Prep", () => target("prep"))}</div>${pdfTools(active(1), 1)}</section>
 <section class="shopping"><h2>${icon(ShoppingCart)} Lista della spesa</h2>${shopping
   .slice(0, 3)
   .map((k) => `<small>${d.cart[k] ? "✓" : "○"} ${esc(k)}</small>`)
   .join(
     "",
   )}${btn(shopping.length ? shopping.length + " articoli ›" : "Pianifica il menu ›", () => target("shopping"))}</section>
 <section><h2>${icon(TrendingUp)} Progressi recenti</h2>${
   last
     ? last.items
         .slice(0, 2)
         .map(
           (x, i) =>
             `<small>${esc(x.name)} · ${Math.max(...logs(last, i).map((a) => a.kg))} kg</small>`,
         )
         .join("")
     : "Completa il primo allenamento."
 }<br>${btn("Storico esercizi ›", () => {
   go(3);
   jump = "library";
 })}</section>
 <section class="wide"><h2>${icon(Scale)} Check personale</h2><div class="row">${check ? `<small>${esc(check.Data)}</small>${[measures[0], measures[2], measures[6]].map((k) => `<div>${k}<br><b>${esc(check[k] || "—")}</b></div>`).join("")}` : "Registra peso e misure quando vuoi."}${btn("Vedi progressi ›", () => go(3), "on")}</div></section></div>`;
}
const logs = (s, i) => s.log.filter((l) => l.i === i);
function previous(name) {
  return d.history
    .slice()
    .reverse()
    .flatMap((s) =>
      s.items.flatMap((x, i) =>
        x.name === name ? [{ x, s, sets: logs(s, i) }] : [],
      ),
    );
}
function summary(name, day) {
 const rows=previous(name).filter(r=>day==null||r.s.day===day).slice(0,3);
 return rows.map(({s,x,sets})=>`<div class="historyGraph"><h4>${esc(date(s.finish))} · Giorno ${esc(s.day)}</h4><div class="loads"><table><thead><tr><th>Serie</th><th>Peso (kg)</th><th>Ripetizioni</th></tr></thead><tbody>${sets.map((l,i)=>`<tr><th>${i+1}</th><td>${numberKg(l.kg)}</td><td>${esc(l.rep??"—")}</td></tr>`).join("")}</tbody></table></div></div>`).join("");
}

const numberKg = (n) =>
  Number.isFinite(n)
    ? n.toLocaleString("it-IT", { maximumFractionDigits: 2 })
    : "—";
function delta(value, old) {
  const n = difference(value, old);
  return `<span class="${n > 0 ? "gain" : n < 0 ? "drop" : ""}">${n > 0 ? "+" : ""}${numberKg(n)}</span>`;
}
function setCell(set) {
  if (!set) return "—";
  return (
    numberKg(set.kg) +
    (set.rep ? `<small>${esc(set.rep)} rip.</small>` : "") +
    (set.target ? `<small>obiettivo ${esc(set.target)}</small>` : "")
  );
}
async function editSet(s, exercise, entry, ordinal, historical = false) {
  const dialog = document.createElement("dialog");
  dialog.className = "setEditor";
  dialog.innerHTML = `<form method="dialog"><h2>Modifica serie ${ordinal}</h2><p></p><label>Peso (kg)<input name="weight" type="number" step="any" min="0" required></label><label>Ripetizioni effettive<input name="repetitions" type="number" step="1" min="0" placeholder="Non registrate"></label><div class="row"><button value="cancel" formnovalidate>Annulla</button><button class="primary" value="save">Salva</button></div>${historical ? "" : '<button class="removeSession" value="remove" formnovalidate>Elimina questa serie</button>'}</form>`;
  dialog.querySelector("p").textContent = s.items[exercise].name;
  const weight = dialog.querySelector("[name=weight]");
  const repetitions = dialog.querySelector("[name=repetitions]");
  weight.value = entry.kg;
  repetitions.value = entry.rep ?? "";
  document.body.append(dialog);
  const result = await new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue), {once:true});
    try { dialog.showModal(); } catch { resolve("cancel"); }
  });
  const change = {kg:weight.value, rep:repetitions.value};
  dialog.remove();
  if (!["remove","save"].includes(result)) return;
  if (historical ? !d.history.includes(s) : s !== d.session) throw Error("La sessione è cambiata. Riapri l’esercizio.");
  if (historical && result === "remove") return;
  if (result === "remove") {
    if (!confirm("Eliminare solo la serie " + ordinal + " di " + s.items[exercise].name + "?")) return;
    correctSet(s, exercise, entry, {remove:true});
  } else correctSet(s, exercise, entry, change);
}
function loadTable(x, done, past, draft, edit) {
  const old = past?.sets || [];
  const live = draft !== undefined;
  const count = Math.max(
    done.length,
    old.length,
    live ? Math.min(Number(x.count), Math.max(done.length + 1, 20)) : 0,
  );
  return `<div class="loads"><small>${past ? "Precedente · " + date(past.finish) + (past.crossDay ? " · Giorno " + esc(past.day) + " (altro giorno)" : "") : "Prima registrazione per questo giorno"} · kg</small>
  <table><thead><tr><th>Serie</th><th>Prima</th><th>${live ? "Oggi" : "Seduta"}</th><th>Diff. kg</th></tr></thead>
  <tbody>${Array.from({ length: count }, (_, j) => {
    const current = live && j === done.length && j < x.count;
    return `<tr ${current ? 'aria-current="step"' : ""}>
      <th>${j + 1}${done[j] ? " ✓" : ""}${edit && done[j] ? `<button type="button" class="editRecordedSet" data-i="${actions.push(() => edit(done[j], j + 1)) - 1}" aria-label="Modifica serie ${j+1}" title="Modifica serie ${j+1}">✎</button>` : ""}</th>
      <td>${setCell(old[j])}</td>
      <td>${current ? `<span id="draftKg">${numberKg(draft)}</span><small>in corso</small>` : setCell(done[j])}</td>
      <td ${current ? 'id="draftDelta"' : ""}>${delta(current ? draft : done[j]?.kg, old[j]?.kg)}</td></tr>`;
  }).join("")}</tbody></table></div>`;
}
function chart(records) {
 const points=records.slice().reverse().map(r=>({finish:r.finish,peak:peak(r.sets)})).filter(r=>r.peak!==null);
 return points.length?`<div class="historyGraph exerciseTrend"><h3>Carico massimo · sedute precedenti</h3>${graphPlot(points)}</div>`:"";
}
let justFinished;
function workoutRecap(s) {
  const completedCycle = cycleState().closed.at(-1);
  const cycleNote = completedCycle?.kind === "complete" && completedCycle.closedAt === s.finish ? " · Settimana " + completedCycle.number + " completata" : "";
  const counts = { up: 0, down: 0, same: 0 };
  const cards = s.items
    .map((x, i) => {
      const past = priorLoads(d.history.slice(0, -1), s, i)[0];
      const done = logs(s, i);
      done.forEach((v, j) => {
        const diff = difference(v.kg, past?.sets[j]?.kg);
        if (diff !== null)
          counts[diff > 0 ? "up" : diff < 0 ? "down" : "same"]++;
      });
      return `<details><summary>${esc(x.name)} · ${numberKg(Math.max(...done.map((l) => l.kg)))} kg max</summary>${exerciseGraph(s,i)}${loadTable(x, done, past)}</details>`;
    })
    .join("");
  return `<section class="workoutRecap"><h2>Allenamento completato</h2><small>Giorno ${esc(s.day)} · ${s.log.length} serie · ${date(s.finish)}${esc(cycleNote)}</small>
  <p>${counts.up + counts.down + counts.same ? `Carico aumentato in ${counts.up} serie, invariato in ${counts.same}, ridotto in ${counts.down}.` : "Prima registrazione. Al prossimo allenamento potrai confrontare i carichi."}</p>
  ${cards}${btn("Chiudi riepilogo", () => {
    justFinished = null;
  })}</section>`;
}

const historyUI = {month:"",day:"",trainingWeek:"",open:new Set(),exercises:new Set(),edit:new Set(),ranges:new Map(),limits:Object.create(null),monthOpen:new Map()};
const historyDate = h => date(h.finish)+" · "+new Date(h.finish).toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"});
const monthName=k=>k?new Date(Number(k.slice(0,4)),Number(k.slice(5))-1,1).toLocaleDateString("it-IT",{month:"long",year:"numeric"}):"Tutti i mesi";
const durationLabel=m=>m>=60?Math.floor(m/60)+" h "+m%60+" min":m+" min";
const exKey=(h,i)=>historyKey(h)+"#"+i;
function historySelect(name,label,options,selected){
 return `<label>${label}<select data-history-filter="${name}">${options.map(([v,l])=>`<option value="${esc(v)}"${v===selected?" selected":""}>${esc(l)}</option>`).join("")}</select></label>`;
}
function historyOverview(list,month){
 const t=totals(list), bins=monthFrequency(list,month), max=Math.max(1,...bins.map(b=>b.count));
 return `<div class="historyKpis"><div><small>Sedute</small><b>${t.count}</b></div><div><small>Tempo totale</small><b>${durationLabel(t.minutes)}</b></div><div><small>Media</small><b>${t.average} min</b></div><div><small>Serie</small><b>${t.sets}</b></div></div>${bins.length?`<div class="historyGraph"><h3>${month?"Frequenza per settimana":"Frequenza · ultimi 6 mesi con sedute"}</h3><div class="historyBars" role="img" aria-label="Numero di allenamenti per periodo">${bins.map(b=>`<div><b>${b.count}</b><span style="height:${Math.max(2,b.count/max*66)}px"></span><small>${esc(month?b.label:b.label.slice(5)+"/"+b.label.slice(2,4))}</small></div>`).join("")}</div></div>`:""}`;
}
function graphPlot(points,label="Carico massimo"){
 if(!points.length)return '<p class="graphEmpty">Nessun carico registrato.</p>';
 const width=Math.max(300,points.length*76+48),left=39,right=20,top=28,bottom=151;
 const max=Math.max(1,...points.map(p=>p.peak)),ceiling=Math.ceil(max*1.12*10)/10;
 const coords=points.map((v,j)=>[points.length===1?(left+width-right)/2:left+22+j*(width-left-right-44)/Math.max(1,points.length-1),bottom-v.peak/ceiling*(bottom-top)]);
 const ticks=[0,ceiling/2,ceiling];
 return `<div class="graphScroll" tabindex="0" aria-label="Grafico scorrevole"><svg class="loadTrend" viewBox="0 0 ${width} 190" width="${width}" height="190" role="img" aria-label="${esc(label)} in kg"><text x="4" y="12" class="graphTick">kg</text>${ticks.map(v=>{const y=bottom-v/ceiling*(bottom-top);return `<line x1="${left}" y1="${y}" x2="${width-right}" y2="${y}" class="graphGrid"/><text x="${left-5}" y="${y+4}" text-anchor="end" class="graphTick">${numberKg(v)}</text>`;}).join("")}${points.length>1?`<polyline points="${coords.map(c=>c.join(",")).join(" ")}" class="graphStroke"/>`:""}${coords.map(([x,y],j)=>`<circle cx="${x}" cy="${y}" r="5" class="graphDot"><title>${esc(date(points[j].finish))}: ${numberKg(points[j].peak)} kg</title></circle><text x="${x}" y="${y-11}" text-anchor="middle" class="graphValue">${numberKg(points[j].peak)}</text><text x="${x}" y="174" text-anchor="middle" class="graphTick">${esc(new Date(points[j].finish).toLocaleDateString("it-IT",{day:"2-digit",month:"2-digit"}))}</text>`).join("")}</svg></div>`;
}
function exerciseGraph(h,i,key=exKey(h,i)){
 const range=historyUI.ranges.get(key)||"6",stats=exerciseSeries(d.history,h,i,range),p=stats.points;
 if(!p.length)return '<p class="graphEmpty">Nessun carico registrato.</p>';
 const first=p[0].peak,deltaText=stats.delta===null?"—":(stats.delta>0?"+":"")+numberKg(stats.delta)+" kg";
 const percentage=stats.delta!==null&&first>0?numberKg(stats.delta/first*100)+"%":"";
 return `<div class="historyGraph exerciseTrend"><h3>Andamento carico massimo</h3><div class="historyKpis compact"><div><small>Iniziale nel periodo</small><b>${numberKg(first)} kg</b></div><div><small>Ultimo carico</small><b>${numberKg(stats.last)} kg</b></div><div><small>Variazione</small><b class="${stats.delta>0?"gain":stats.delta<0?"drop":""}">${deltaText}</b><small>${percentage}</small></div></div>
 <div class="graphRecord"><small>Record fino a questa seduta</small><b>${numberKg(stats.record)} kg</b></div>
 <div class="historyRanges" role="group" aria-label="Periodo grafico">${[["3","3 sedute"],["6","6 sedute"],["all","Tutte"]].map(([v,l])=>`<button type="button" class="${range===v?"on":""}" aria-pressed="${range===v}" data-i="${actions.push(()=>historyUI.ranges.set(key,v))-1}">${l}</button>`).join("")}</div>
 ${graphPlot(p)}${p.length===1?'<p class="graphEmpty">Prima registrazione: il grafico mostrerà il confronto dalla prossima seduta dello stesso esercizio e giorno.</p>':p.length>4?'<small>Scorri il grafico verso destra per vedere le altre sedute.</small>':""}
 <div class="graphCaption">${esc(date(p[0].finish))} – ${esc(date(p.at(-1).finish))} · ${p.length} sedute</div></div>`;
}
function historyExerciseBody(h,i){
 const x=h.items[i],sets=logs(h,i),records=historicalRecords(d.history,h,i);
 return `<div class="historyExerciseBody">${exerciseGraph(h,i)}<h4>Confronto serie</h4>${loadTable(x,sets,records[0],undefined,historyUI.edit.has(historyKey(h))?(entry,ordinal)=>editSet(h,i,entry,ordinal,true):undefined)}</div>`;
}
function historyExercises(h){
 return h.items.map((x,i)=>{
 const k=exKey(h,i),opened=historyUI.exercises.has(k),sets=logs(h,i),p=peak(sets);
 return `<details class="historyExercise" data-history-exercise="${i}" data-history-key="${esc(historyKey(h))}" ${opened?"open":""}><summary><span><b>${esc(x.name)}</b><small>${sets.length} serie · Obiettivo ${esc(x.reps||"—")} · ${p===null?"—":numberKg(p)+" kg max"}</small></span></summary>${historyExerciseBody(h,i)}</details>`;
 }).join("");
}
function historyRepeat(h){
 if(d.session)throw Error("Hai già una sessione in corso.");
 const items=structuredClone(h.items);
 for(const x of items){delete x.kg;delete x.rep;}
 d.session={id:crypto.randomUUID(),day:h.day,trainingWeek:applyWeek(items),items,start:now(),version:h.version,log:[],end:0,trial:!!$("#trial")?.checked};
 focus=0;go(1);
}
function historyBody(h){
 const k=historyKey(h),editingHistory=historyUI.edit.has(k),counts=sessionComparison(d.history,h);
 const modify=()=>{if(editingHistory)historyUI.edit.delete(k);else historyUI.edit.add(k);};
 const remove=()=>{if(confirm("Eliminare definitivamente il Giorno "+h.day+" del "+historyDate(h)+"? I carichi e i progressi di questa seduta verranno rimossi.")){const pos=d.history.indexOf(h);if(pos!==-1)d.history.splice(pos,1);historyUI.open.delete(k);historyUI.edit.delete(k);}};
 const action=(label,sign,fn,cls="")=>`<button type="button" class="historyAction ${cls}" data-i="${actions.push(fn)-1}"><span aria-hidden="true">${sign}</span>${label}</button>`;
 return `<div class="historyBody"><div class="historyActions">${action(editingHistory?"Fine modifica":"Modifica","✎",modify)}${h.version===active(0)?.id?action("Ripeti","↻",()=>historyRepeat(h)):""}${action("Elimina","🗑",remove,"dangerAction")}</div>${editingHistory?"<small class='historyHint'>Apri un esercizio e usa la matita per correggere peso e ripetizioni. Non cambia il numero di serie.</small>":""}<div class="historyComparison"><small>Confronto carico massimo vs seduta precedente</small><div class="historyKpis compact"><div><b class="gain">${counts.up}</b><small>Aumentati</small></div><div><b>${counts.same}</b><small>Invariati</small></div><div><b class="drop">${counts.down}</b><small>Ridotti</small></div></div>${counts.unknown?`<small>${counts.unknown} senza confronto</small>`:""}</div><div class="historyExercises">${historyExercises(h)}</div></div>`;
}
function historyCard(h){
 const k=historyKey(h),opened=historyUI.open.has(k);
 return `<details class="historyEntry historyCard" data-history-session="${esc(k)}" ${opened?"open":""}><summary><span class="historyDumbbell">${icon(Dumbbell)}</span><span class="historySummary"><b>Giorno ${esc(h.day)}</b><small>${esc(historyDate(h))}${h.trainingWeek?" · Sett. "+esc(h.trainingWeek):""}</small><small>${h.items.length} esercizi · ${h.log.length} serie · ${historyEstimated(h)?"circa ":""}${historyMinutes(h)} min</small></span></summary>${opened?historyBody(h):""}</details>`;
}
function trainingHistory(){
 if(!d.history.length)return "";
 const months=[...new Set(d.history.map(h=>monthKey(h.finish)).filter(Boolean))].sort().reverse();
 const days=[...new Set(d.history.map(h=>String(h.day)))].sort((a,b)=>Number(a)-Number(b));
 const weeks=[...new Set(d.history.map(h=>String(h.trainingWeek||"")).filter(Boolean))].sort((a,b)=>Number(a)-Number(b));
 const list=selectHistory(d.history,historyUI),groups=groupHistory(list,historyUI.limits);
 const cards=groups.map((g,i)=>{
  const open=historyUI.monthOpen.has(g.key)?historyUI.monthOpen.get(g.key):i===0;
  return `<details class="historyMonth" data-history-month="${esc(g.key)}" ${open?"open":""}><summary><b>${esc(g.key==="unknown"?"Data non disponibile":monthName(g.key))}</b><small>${g.count} allenamenti</small></summary><div class="historyMonthBody">${g.visible.map(historyCard).join("")}${g.remaining?`<button type="button" class="historyMore" data-history-more="${esc(g.key)}">Mostra altri ${Math.min(5,g.remaining)} allenamenti · ${g.remaining} rimanenti</button>`:""}${g.visible.length>5?`<button type="button" class="historyMore" data-history-less="${esc(g.key)}">Mostra solo i primi 5</button>`:""}</div></details>`;
 }).join("");
 return `<section id="trainingHistory"><h2>Allenamenti completati</h2><div class="historyFilters">${historySelect("month","Mese",[["","Tutti"],...months.map(k=>[k,monthName(k)])],historyUI.month)}${historySelect("day","Giorno",[["","Tutti"],...days.map(k=>[k,"Giorno "+k])],historyUI.day)}${historySelect("trainingWeek","Progressione scheda",[["","Tutte"],...weeks.map(k=>[k,"Sett. "+k])],historyUI.trainingWeek)}</div>${historyOverview(list,historyUI.month)}<div class="historyList">${cards||"<p>Nessun allenamento per questi filtri.</p>"}</div></section>`;
}
document.addEventListener("click",({target})=>{
 const more=target.closest?.("[data-history-more],[data-history-less]");
 if(!more)return;
 const key=more.dataset.historyMore||more.dataset.historyLess;
 historyUI.monthOpen.set(key,true);
 historyUI.limits[key]=more.hasAttribute("data-history-less")?5:(historyUI.limits[key]||5)+5;
 render();
});
document.addEventListener("toggle",({target})=>{
 if(!target.isConnected||!target.matches)return;
 if(target.matches("details[data-history-month]"))historyUI.monthOpen.set(target.dataset.historyMonth,target.open);
 if(target.matches("details[data-history-session]")){
   const k=target.dataset.historySession,h=d.history.find(s=>historyKey(s)===k);
   if(target.open){historyUI.open.add(k);if(h&&!target.querySelector(".historyBody"))target.insertAdjacentHTML("beforeend",historyBody(h));}
   else historyUI.open.delete(k);
 }
 if(target.matches("details[data-history-exercise]")){
   const h=d.history.find(s=>historyKey(s)===target.dataset.historyKey),i=Number(target.dataset.historyExercise);
   if(!h?.items[i])return;
   const k=exKey(h,i);
   if(target.open){historyUI.exercises.add(k);if(!target.querySelector(".historyExerciseBody"))target.insertAdjacentHTML("beforeend",historyExerciseBody(h,i));}
   else historyUI.exercises.delete(k);
 }
},true);
document.addEventListener("change",({target})=>{
 const k=target.dataset?.historyFilter;
 if(["month","day","trainingWeek"].includes(k)){historyUI[k]=target.value;historyUI.monthOpen.clear();historyUI.limits=Object.create(null);render();}
});

function train() {
  const s = d.session;
  if (!s)
    return `<section>${active(0) ? cycleSummary(cycleState(),true) : "Importa la scheda per iniziare"}${active(0)?.info ? `<p>${esc(active(0).info)}</p>` : ""}${blockPicker()}${active(0) ? `<label class="trial"><input id="trial" type="checkbox"> Modalità prova · senza registrare i risultati</label>` : ""}<div class="day">${days()}</div>${pdfTools(active(0), 0)}</section>${trainingHistory()}${archive(0, false)}`;
  if (!s.items[focus]) focus = 0;
  const i = focus,
    x = s.items[i],
    n = logs(s, i).length,
    step = d.steps[x.name] || 2.5;
  const records = trainingPriorLoads(d.history, s, i);
  const kg = proposedLoad(x.kg, logs(s, i), records[0]?.sets);
  const adjust = (v) => {
    const field = $("#kg");
    const value = field.checkValidity() && validLoad(field.valueAsNumber) ? field.valueAsNumber : kg;
    x.kg = Math.max(0, +(value + v).toFixed(2));
  };
  const total = s.items.reduce((a, b) => a + Number(b.count), 0);
  return `<article class="sessionHead">${s.trial ? "<b>Modalità prova · non conta nei progressi</b>" : ""}<div class="row"><strong>Giorno ${esc(s.day)}${active(0)?.id === s.version ? " · Sett. " + cycleState().current.number : ""}${s.trainingWeek ? " · Prog. " + esc(s.trainingWeek) : ""}</strong><small id="duration"></small>${pdfTools(active(0), 0, x.page)}</div><div class="seriesProgress"><progress value="${s.log.length}" max="${total}"></progress><small>${s.log.length}/${total} serie</small></div>${exercisePicker(s, i)}</article>
 <section class="liveExercise"><h2>${esc(x.name)}</h2>${progression(x)}${x.sequence ? esc(x.sequence.join(" • ")) + " rip. in sequenza" : esc(x.count) + " × " + esc(x.reps)} · ${x.rest == null ? "Recupero non cronometrato" : "Recupero " + esc(x.rest) + " s"}${x.page ? " · PDF pag. " + esc(x.page) : ""}<div class="exerciseHelpRow">${x.notes ? `<details class="instructions"><summary>Note e tecnica</summary><div class="exerciseNotesText">${esc(x.notes)}</div></details>` : ""}${rosyAIButton("exercise",x.name)}</div>${loadTable(x, logs(s, i), records[0], kg, (entry, ordinal) => editSet(s, i, entry, ordinal))}
 <p class="liveSeriesCount">Serie completate ${n}/${esc(x.count)}</p><label for="kg">Carico in kg ${x.kg == null ? "(proposta)" : ""}</label>
 <div class="row liveWeight">${btn("−", () => adjust(-step))}<input id="kg" type=number min=0 step=any value="${esc(kg)}">${btn("+", () => adjust(step))}</div>
 <div class="liveStep"><span>Passo kg</span>${[1, 2.5, 5].map((a) => btn(numberKg(a), () => (d.steps[x.name] = a), step === a ? "on" : "")).join("")}</div>
 <label class="liveReps">Ripetizioni effettive<input id="rep" type=number min=0 placeholder="${esc(x.sequence?.[n] ?? x.reps)}" value="${esc(x.rep)}"></label><label>Note<input id="memo" value="${esc(x.memo)}"></label>${chart(records)}${records.length ? `<details><summary>Ultime sessioni</summary>${summary(x.name, records[0]?.day ?? s.day)}</details>` : ""}</section>
 <div class="sticky"><div class="row"><strong id="timer"></strong>${btn(
   s.paused != null ? "Riprendi" : "Pausa",
   () => {
     if (s.paused != null) {
       s.end = now() + s.paused;
       delete s.paused;
     } else s.paused = Math.max(0, s.end - now());
   },
 )}${btn("+15 s", () => {
   if (s.paused != null) s.paused += 15000;
   else s.end = Math.max(now(), s.end) + 15000;
 })}</div>${
   n < x.count
     ? btn(
         "Serie completata",
         () => {
           if (
             !$("#kg").value ||
             !$("#kg").checkValidity() ||
             !$("#rep").checkValidity()
           )
             throw Error("Controlla i valori");
           const manualWeight = validLoad(x.kg);
           adjust(0);
           s.log.push({
             i,
             kg: x.kg,
             manualWeight,
             rep: $("#rep").value,
             ...(x.blocks ? { target: x.reps } : {}),
             time: now(),
           });
           delete x.kg;
           x.rep = "";
           delete s.paused;
           s.end = x.rest > 0 ? now() + x.rest * 1000 : 0;
           const partner = i + x.pair;
           if (
             x.pair &&
             s.items[partner] &&
             logs(s, partner).length < s.items[partner].count
           ) {
             focus = partner;
             scrollTo(0, 0);
           } else if (n + 1 === x.count) {
             focus = s.items.findIndex((a, j) => logs(s, j).length < a.count);
             if (focus < 0) {
               s.finish = now();
               resumeToday(s, s.finish);
               if (!s.trial) {
                 d.history.push(s);
                 justFinished = s;
               } else
                 alert(
                   "Prova terminata. Conteggio e progressi sono invariati.",
                 );
               delete d.session;
               focus = 0;
               go(0);
             } else scrollTo(0, 0);
           }
         },
         "primary",
       )
     : ""
 }</div>${
   s.log.length
     ? btn("Annulla ultima serie", () => {
         const undone = s.log.pop();
         focus = undone.i;
         s.items[focus].kg = undone.kg;
         s.items[focus].rep = undone.rep;
         delete s.paused;
         s.end = 0;
       })
     : ""
 } ${btn("Interrompi", () => {
   if (confirm("Terminare senza contare la sessione?")) {
     if (!s.trial) (d.interrupted ??= []).push(s);
     delete d.session;
   }
 })}`;
}
function tick() {
  checkRest(d.session);
  if (!$("#timer") || !d.session) return;
  if (document.visibilityState === "visible") resumeToday(d.session, now());
  const remaining = d.session.paused ?? d.session.end - now();
  const finished =
    d.session.end > 0 && d.session.paused == null && remaining <= 0;
  $("#timer").classList.toggle("restDone", finished);
  $("#timer").textContent = finished
    ? "Recupero finito"
    : "Recupero · " + Math.max(0, Math.ceil(remaining / 1000)) + " s";
  $("#duration").textContent =
    "Durata oggi " + todayMinutes(d.session, now()) + " min";
}
setInterval(tick, 500);
document.addEventListener("visibilitychange", tick);
document.oninput = (e) => {
  const meta=e.target.dataset.planMeta;
  if(meta==="planName"||meta==="releaseDate"){
    const index=e.target.dataset.planIndex;
    const target=index===""?draftMeta:incoming?.[Number(index)];
    if(target)target[meta]=e.target.value;
    return;
  }
  if (e.target.id === "searchFood") {
    const term = e.target.value.toLowerCase().trim();
    for (const label of document.querySelectorAll(".stock label"))
      label.hidden = !label.textContent.toLowerCase().includes(term);
    return;
  }

  const x = d.session?.items[focus],
    id = e.target.id;
  if (id === "draft") {
    draft = e.target.value;
    if ($("#workout-summary"))
      $("#workout-summary").innerHTML = workoutSummary();
    $("#ok").checked = false;
    verifyDraft();
    return;
  }
  if (page === 1 && x && ["kg", "rep", "memo"].includes(id)) {
    if (id === "kg" && $("#draftKg")) {
      const kg = e.target.checkValidity() ? e.target.valueAsNumber : NaN;
      const before = trainingPriorLoads(d.history, d.session, focus)[0]?.sets[
        logs(d.session, focus).length
      ];
      $("#draftKg").textContent = numberKg(kg);
      $("#draftDelta").innerHTML = delta(kg, before?.kg);
    }
    if (id === "kg") {
      if (!e.target.checkValidity() || !validLoad(e.target.valueAsNumber)) return;
      x.kg = e.target.valueAsNumber;
    } else x[id] = e.target.value;
    save().catch(() => {
      $("#status").textContent =
        "Salvataggio locale non riuscito · esporta backup";
    });
  }
};
function planMetadataFields(p, suffix = "") {
  return `<div class="planMetadata"><label>Nome piano (facoltativo)<input data-plan-meta="planName" data-plan-index="${suffix}" maxlength="80" value="${esc(p.planName || "")}"></label><label>Data di rilascio del PDF<input type="date" data-plan-meta="releaseDate" data-plan-index="${suffix}" value="${esc(validReleaseDate(p.releaseDate))}"></label><small>Verifica la data sul PDF; lascia vuoto se non indicata.</small></div>`;
}
function cleanPlanMeta(p) {
  return {planName: String(p.planName || "").trim().slice(0, 80), releaseDate: validReleaseDate(p.releaseDate)};
}
async function dateFromPDF(p) {
  if (!p.pdf) return detectReleaseDate(p.text);
  let task;
  try {
    const lib = await import("pdfjs-dist");
    lib.GlobalWorkerOptions.workerSrc = worker;
    const data = Uint8Array.from(atob(p.pdf.split(",")[1]), c => c.charCodeAt(0));
    task = lib.getDocument({data, isEvalSupported:false});
    const document = await task.promise, lines = [];
    for (let i=1;i<=document.numPages;i++) {
      const content = await (await document.getPage(i)).getTextContent();
      lines.push(content.items.map(t=>t.str+(t.hasEOL?"\n":" ")).join(""));
    }
    return detectReleaseDate(lines.join("\n"));
  } catch { return ""; }
  finally { if(task) await task.destroy().catch(()=>{}); }
}
async function editPlanMeta(p) {
  const dialog=document.createElement("dialog");
  dialog.className="planMetadataEditor";
  dialog.innerHTML=`<form method="dialog"><h2>Dati del piano</h2><label>Nome piano<input name="planName" maxlength="80"></label><label>Data di rilascio del PDF<input name="releaseDate" type="date"></label>${p.pdf?'<button type="button" class="detectRelease">Rileva dal PDF</button>':""}<small class="dateStatus">Controlla la data originale prima di salvare.</small><div class="row"><button value="cancel" formnovalidate>Annulla</button><button value="save" class="primary">Salva dati</button></div></form>`;
  const form=dialog.querySelector("form"), name=form.elements.planName, release=form.elements.releaseDate;
  name.value=p.planName||"";release.value=validReleaseDate(p.releaseDate);
  const detect=dialog.querySelector(".detectRelease");
  if(detect)detect.onclick=async()=>{
    detect.disabled=true;
    const value=await dateFromPDF(p);
    if(value)release.value=value;
    dialog.querySelector(".dateStatus").textContent=value?"Data trovata: verifica prima di salvare.":"Data non riconosciuta. Inseriscila manualmente dal PDF.";
    detect.disabled=false;
  };
  document.body.append(dialog);
  await new Promise(resolve=>{dialog.addEventListener("close",resolve,{once:true});dialog.showModal();});
  if(dialog.returnValue==="save")Object.assign(p,cleanPlanMeta({planName:name.value,releaseDate:release.value}));
  dialog.remove();
}
function archive(k, showActive = true) {
  const plans=d.plans[k];
  if(!plans.length)return "";
  const card=(p,i)=>{
    const current=i===plans.length-1, next=plans[i+1];
    const label=p.planName?.trim() || (k?"Dieta ":"Scheda allenamento ")+(i+1);
    return `<section class="planArchiveCard"><div class="planArchiveTitle"><b>${esc(label)}</b><small>${current?"Attiva":"Archiviata"}</small></div><small>Rilascio PDF: ${formatReleaseDate(p.releaseDate)||"non indicata"}</small><small>Attivazione: ${date(p.id)}${next?" · fino al "+date(next.id):""}</small><div class="planArchiveActions">${!current||showActive?pdfTools(p,k):""}${btn("Modifica dati",()=>editPlanMeta(p))}</div>${!k && !current ? cycleHistory(p,true) : ""}<details><summary>Dettagli</summary><pre>${esc(p.text)}</pre></details></section>`;
  };
  return `<div class="planArchive">${card(plans.at(-1),plans.length-1)}${plans.length>1?`<details class="planOlder"><summary>Archivio ${k?"diete":"schede"} (${plans.length-1})</summary>${plans.slice(0,-1).reverse().map((p,i)=>card(p,plans.length-2-i)).join("")}</details>`:""}</div>`;
}
const formats = [
  "Giorno (1–7) | Esercizio | Serie | Ripetizioni | Recupero (s) | Note facoltative",
  "Pasto | Gruppo | Alimento | Quantità | Unità | Crudo/cotto/NA | Kcal | Proteine | Carboidrati | Grassi",
];
function parse() {
  const rows = draft
    .trim()
    .split("\n")
    .filter((a) => a.trim())
    .map((line, i) => {
      const a = line.split("|").map((v) => v.trim());
      const num = (j) => Number(a[j]?.replace(",", "."));
      if (
        a.length >= (kind ? 10 : 5) &&
        a.length <= (kind ? 10 : 6) &&
        a.slice(0, kind ? 10 : 5).every(Boolean)
      ) {
        if (
          !kind &&
          validDay(num(0)) &&
          Number.isInteger(num(2)) &&
          num(2) > 0 &&
          (a[4] === "NA" || (Number.isFinite(num(4)) && num(4) >= 0))
        )
          return {
            day: num(0),
            name: a[1],
            count: num(2),
            reps: a[3],
            rest: a[4] === "NA" ? null : num(4),
            ...exerciseFields(a[3], a[5]),
            notes: a[5],
          };
        if (
          kind &&
          num(3) > 0 &&
          Number.isFinite(num(3)) &&
          [6, 7, 8, 9].every((j) => Number.isFinite(num(j)) && num(j) >= 0)
        )
          return {
            meal: a[0],
            group: a[1],
            name: a[2],
            qty: num(3),
            unit: a[4],
            state: a[5],
            macros: [6, 7, 8, 9].map(num),
          };
      }
      throw Error("Riga " + (i + 1) + " incompleta o non valida");
    });
  if (!rows.length)
    throw Error(kind ? "Inserisci la dieta" : "Inserisci almeno un esercizio");
  if (!kind)
    rows.forEach((row, i) => {
      if (row.sequence && row.sequence.length !== row.count)
        throw Error("Controlla la sequenza alla riga " + (i + 1));
      if (row.pair) {
        const other = rows[i + row.pair];
        if (
          other?.pair !== -row.pair ||
          other.day !== row.day ||
          other.count !== row.count
        )
          throw Error("Controlla la superserie alla riga " + (i + 1));
      }
    });
  return rows;
}
function workoutSummary() {
  try {
    const rows = parse();
    const schedule = trainingDays(rows);
    return `<b>${schedule.length === 1 ? "1 giorno" : schedule.length + " giorni"} nella scheda</b>` + schedule
      .map((day) => {
        const group = rows.filter((row) => row.day === day);
        return `<details><summary>Giorno ${day} · ${group.length} esercizi</summary>${group
          .map(
            (x) =>
              `<p>${esc(x.name)} · ${x.count} × ${esc(x.reps)}<small>${x.rest == null ? "Recupero non cronometrato" : x.rest + " s"} · ${esc(x.notes)}</small></p>`,
          )
          .join("")}</details>`;
      })
      .join("");
  } catch {
    return "";
  }
}
function editor() {
  if (kind && pdf && dietDraft) return dietReview();
  const recognized = !kind && pdf && draft.includes("[p.");
  return `<h2>${kind ? "Dieta" : "Allenamento"} · Verifica</h2><label>PDF locale<input type=file accept="application/pdf" id="file"></label>${planMetadataFields(draftMeta)}<div class="grid">${pdf ? `<section>Pagina ${preview}/${source.length} ${btn("‹", () => (preview = Math.max(1, preview - 1)))}${btn("›", () => (preview = Math.min(source.length, preview + 1)))}<canvas></canvas>${btn("Leggi pagina con OCR", scan)}<small>Il testo riconosciuto si aggiunge alla bozza. Elimina eventuali duplicati.</small></section>` : ""}<section>${recognized ? `<h2>Scheda riconosciuta</h2><p>Apri i giorni rilevati e confrontali con il PDF. Le ripetizioni separate da / seguono i blocchi di tre settimane. SS indica una superserie. NA lascia il timer spento.</p>` : ""}${kind ? "" : `<div id="workout-summary">${workoutSummary()}</div>`}Una riga per voce, separa i campi con |<p>${formats[kind]}</p>${kind ? "Macro in grammi e kcal per porzione. Stesso pasto e gruppo = alternative. Solo dieta giornaliera ripetibile senza vincoli aggiuntivi o frequenze." : ""}
 ${manual()}<textarea id="draft" rows=11>${esc(draft)}</textarea><small>${source.length ? "Testo non verificato. Correggi ordine, omissioni e formato. Per le scansioni usa OCR." : "Inserimento manuale disponibile."}</small><small id="verify"></small><label><input id="ok" type=checkbox> Ho verificato ogni riga e tutti i vincoli del piano.</label>${btn(
   "Conferma e attiva",
   () => {
     const rows = parse();
     if (!$("#ok").checked) throw Error("Conferma la verifica");
     if (!kind && d.session)
       throw Error("Concludi la sessione prima di cambiare scheda");
     if (kind) stash();
     d.plans[kind].push({ ...cleanPlanMeta(draftMeta), id: now(), pdf, text: draft, rows });
     if (!kind) d.block = 0;
     if (kind) {
       d.menu = [];
       d.cart = {};
     }
     draft = pdf = ""; draftMeta = {};
     source = [];
     go(kind + 1);
   },
   "primary",
 )}</section></div>`;
}
let doc;
async function readPDF(file, type) {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = worker;
  const data = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(data.slice(0, 5)) !== "%PDF-")
    throw Error("PDF non valido");
  const nextDoc = await lib.getDocument({ data, isEvalSupported: false })
    .promise;
  const lines = [],
    pages = [];
  for (let i = 1; i <= nextDoc.numPages; i++) {
    const sheet = await nextDoc.getPage(i);
    const content = await sheet.getTextContent();
    pages.push(
      content.items
        .filter((t) => t.str?.trim())
        .map((t) => [
          Math.round(t.transform[4]),
          Math.round(sheet.view[3] - t.transform[5]),
          t.str.trim(),
          t.width,
        ]),
    );
    lines.push(
      content.items.map((t) => t.str + (t.hasEOL ? "\n" : " ")).join(""),
    );
  }
  pdf = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(new Blob([file], { type: "application/pdf" }));
  });
  doc = nextDoc;
  source = lines;
  draftMeta = {releaseDate: detectReleaseDate(lines.join("\n"))};
  kind = type;
  go(5);
  const clean = type ? dietText(pages) : "";
  dietDraft = !!(
    type &&
    /Piano alimentare con pasto libero/i.test(clean) &&
    /CATEGORIA ALIMENTO Grammi/i.test(clean)
  );
  draft = dietDraft
    ? clean
        .slice(Math.max(0, clean.indexOf("VERDURE:")))
        .split("\nPER QUALSIASI")[0]
    : (!type && workoutTable(pages)) || source.join("\n");
  preview = 1;
  render();
}
const unique = (a) => [...new Set(a)];
const foodKey = (x) => [x.name, x.unit, x.state].join(" · ");
let foodView = "home",
  foodDay = 1,
  foodMessage = "";
function openFood(view) {
  foodView = view;
  foodMessage = "";
  scrollTo(0, 0);
}
const quantity = (x) => esc(x.qty) + " " + esc(x.unit);
const foodState = (x) =>
  ["NA", "come da piano", ""].includes(x.state) ? "" : " · " + esc(x.state);
function foodTotal(rows) {
  const result = mealValues(rows, d.labels);
  if (!result.values)
    return (
      "Etichette da aggiungere · " +
      unique(result.missing).length +
      " voci senza dati"
    );
  return [" kcal", " g proteine", " g carboidrati", " g grassi"]
    .map((unit, i) => result.values[i].toLocaleString("it-IT") + unit)
    .join(" · ");
}
function mealLabel(x) {
  return JSON.stringify([x.name, x.unit, x.state]);
}
function labelsForm(rows) {
  const items = rows.filter((x) => !x.macros);
  if (!items.length) return "";
  return `<details class="labels"><summary>Valori da etichetta</summary><small>Usa solo dati dello stesso alimento, unità e stato di cottura. Inserisci i valori riferiti alla quantità di base. Il calcolo è una stima.</small>
 ${items
   .map((x) => {
     const key = mealLabel(x),
       saved = d.labels?.[key];
     return `<fieldset><legend>${esc(x.name)}${foodState(x)}</legend><div class="fieldgrid">${["Base in " + x.unit, "kcal", "Proteine (g)", "Carboidrati (g)", "Grassi (g)"].map((label, i) => `<label>${esc(label)}<input type="number" step="any" min="0" value="${esc(i ? saved?.values[i - 1] : (saved?.base ?? (x.unit === "g" ? 100 : 1)))}"></label>`).join("")}</div>${btn(
       "Salva valori",
       (b) => {
         const fields = [...b.closest("fieldset").querySelectorAll("input")];
         const [base, ...values] = fields.map((f) => +f.value);
         if (
           !base ||
           fields.some(
             (f) =>
               !f.value || !f.checkValidity() || !Number.isFinite(+f.value),
           )
         )
           throw Error(
             "Inserisci la quantità di base e tutti i valori. Usa zero solo se indicato.",
           );
         (d.labels ??= {})[key] = {
           base,
           values,
           source: "Etichetta personale",
           updated: now(),
         };
         foodMessage = "Valori salvati per " + x.name;
       },
     )}${
       saved
         ? btn("Rimuovi valori", () => {
             delete d.labels[key];
             foodMessage = "Valori rimossi";
           })
         : ""
     }</fieldset>`;
   })
   .join("")}</details>`;
}
function currentTitle() {
  return (
    d.menuName ||
    (unique(d.menu.map((x) => x.day)).length > 1
      ? "Settimana"
      : unique(d.menu.map((x) => x.meal)).length > 1
        ? "Giornata"
        : d.menu[0]?.meal || "Menu")
  );
}
function stash() {
  if (d.menu.length) {
    const menu = d.menu.map((x) => {
      if (!x.linked) return x;
      const { choices, ...row } = x;
      return row;
    });
    (d.savedMenus ??= []).unshift({
      diet: active(1).id,
      menu,
      menuName: currentTitle(),
      cart: d.cart,
      free: d.free,
      swap: d.swap,
      excluded: d.excluded,
      menuStock: d.menuStock,
      step: d.step,
      created: d.created,
    });
  }
  d.step = null;
  d.created = null;
  d.menuName = "";
}
function alternatives(data, x, cycle) {
  return generateMenu(active(1), {
    only: x.meal,
    free: x.day === data.free ? 1 : 0,
    swap: data.swap,
    pantry: data.menuStock || [],
    excluded: (data.excluded || "")
      .toLowerCase()
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean),
    cycle,
  }).map((row) => ({ ...row, day: x.day }));
}
function restoreMenu(entry) {
  const cache = new Map();
  const menu = entry.menu.map((x) => {
    if (!x.linked) return x;
    const key = JSON.stringify([x.day, x.meal]);
    if (!cache.has(key)) cache.set(key, alternatives(entry, x, x.variant));
    const choices = cache.get(key).find((r) => r.group === x.group)?.choices;
    if (!choices?.[x.selected])
      throw Error("Alternativa non disponibile per questa dieta.");
    return { ...x, choices };
  });
  d.savedMenus.splice(d.savedMenus.indexOf(entry), 1);
  stash();
  const { diet, ...fields } = entry;
  Object.assign(d, fields, {
    menu,
    step: entry.step ?? null,
    created: entry.created ?? null,
    menuStock: entry.menuStock || [],
  });
  foodDay = 1;
  openFood("menu");
}
function libraryMenus() {
  return (d.savedMenus || [])
    .map(
      (
        entry,
      ) => `<section><h3>${esc(entry.menuName)}</h3><small>${entry.created ? date(entry.created) + " · " : ""}${unique(entry.menu.map((x) => x.day)).length} giorni</small>
 ${entry.diet === active(1).id ? btn("Apri piano", () => restoreMenu(entry), "primary") : `<details><summary>Dieta precedente · Consulta</summary>${entry.menu.map((x) => `<p>Giorno ${x.day} · ${esc(x.meal)} · ${x.free ? "Libero" : esc(x.name) + " " + quantity(x) + foodState(x)}</p>`).join("")}</details>`}
 ${btn("Elimina", () => {
   if (confirm("Eliminare questo piano salvato?"))
     d.savedMenus.splice(d.savedMenus.indexOf(entry), 1);
 })}</section>`,
    )
    .join("");
}
function groups() {
  const result = new Map();
  for (const x of d.menu) {
    const k = JSON.stringify([x.day, x.meal]);
    if (!result.has(k)) result.set(k, []);
    result.get(k).push(x);
  }
  return [...result.values()];
}
function guide() {
  const all = groups(),
    meal = all[d.step],
    first = meal[0];
  const last = d.step === all.length - 1;
  const variants = Array.from({ length: first.variantCount || 0 }, (_, i) =>
    alternatives(d, first, i),
  );
  const next = () => {
    foodDay = first.day;
    if (last) {
      d.step = null;
      openFood("menu");
      foodMessage = "Piano completato · Ritrovalo in I miei piani";
    } else {
      d.step++;
      scrollTo(0, 0);
    }
  };
  return `<section class="dish" id="guide"><small>Giorno ${first.day} · Pasto ${d.step + 1} di ${all.length}</small><h2>${esc(first.meal)}</h2>
 ${
   first.free
     ? "Pasto libero"
     : `${
         variants.length > 1
           ? `<h3>Scegli una combinazione</h3>${variants
               .map((v, i) =>
                 btn(
                   (i === first.variant ? "✓ " : "") +
                     (i === first.variant ? meal : v)
                       .map((x) => x.name)
                       .join(" + "),
                   () => {
                     if (i === first.variant) return;
                     const before = shopping(d.menu);
                     d.menu.splice(d.menu.indexOf(first), meal.length, ...v);
                     updateCart(before);
                     jump = "guide";
                   },
                   i === first.variant ? "combo on" : "combo",
                 ),
               )
               .join("")}`
           : ""
       }
 <p>Le quantità seguono la dieta. Puoi cambiare gli alimenti dove sono previste alternative.</p>
 ${meal.some((x) => x.choices?.length > 1) ? meal.map((x) => (x.linked && x.choices.length > 1 ? choicePicker(x, true) : "")).join("") : ""}
 <h3>Nel piatto</h3>${meal.map((x) => `<div class="ingredient"><span>${esc(x.name)}${foodState(x)}</span><strong>${quantity(x)}</strong></div>`).join("")}`
 }
 <p>${btn(last ? "Completa piano" : "Conferma e vai a " + all[d.step + 1][0].meal, next, "primary")}</p>
 ${
   d.step
     ? btn("Precedente", () => {
         d.step--;
         scrollTo(0, 0);
       })
     : ""
 } ${btn("Salva e chiudi", () => openFood("home"))}
 <small>Salvataggio automatico. I pasti ancora da scegliere hanno una proposta iniziale.</small></section>`;
}
function nutrition() {
  const plan = active(1);
  if (!plan)
    return `<section class="food menuHero"><h2>Inizia dalla tua dieta</h2><p>Importa il piano del preparatore per generare pasti e spesa.</p>${btn(
      "Inserisci dieta",
      () => {
        kind = 1;
        draft = pdf = ""; draftMeta = {};
        source = [];
        go(5);
      },
      "primary",
    )}</section>${planInput()}`;
  const days = unique(d.menu.map((x) => x.day));
  const activeDay = days.includes(foodDay) ? foodDay : 1;
  const list = shopping(d.menu);
  const meals = Object.keys(menuFor(plan, 1, 0, false));
  const footer = `<details class="planInfo"><summary>Dieta attiva e archivio</summary><p>${esc(plan.info)}</p>${archive(1)}</details>`;
  const back = btn("‹ Alimentazione", () => openFood("home"), "back");
  const tile = (svg, title, sub, view) =>
    `<button class="foodTile" data-i="${actions.push(() => openFood(view)) - 1}">${icon(svg)}<span>${title}</span><small>${sub}</small></button>`;
  const panel = `<section class="myPlans"><h2>I miei piani</h2>${pdfTools(plan, 1)}
 ${
   d.menu.length
     ? `<small>${d.step != null ? "IN COMPILAZIONE" : "PIANO ATTIVO"} · Salvataggio automatico</small><h3>${esc(currentTitle())}</h3>
 ${btn("Apri menu", () => openFood("menu"), "primary")} ${btn(
   "Rinomina",
   () => {
     const name = prompt("Nome del piano", currentTitle());
     if (name?.trim()) d.menuName = name.trim().slice(0, 80);
   },
 )}
 ${d.step != null ? btn("Continua le scelte", () => openFood("guide"), "on") : ""}`
     : "<p>Qui ritroverai i menu che crei.</p>"
 }
 ${d.savedMenus?.length ? btn("Altri piani (" + d.savedMenus.length + ")", () => openFood("library")) : ""}
 ${btn("Componi tu", () => openFood("compose"), "on")}</section>`;
  const home =
    panel +
    `<section class="food menuHero"><small>DIETA ATTIVA · ${date(plan.id)}</small><h2>Cosa mangiamo oggi?</h2><div class="menuButtons">${btn("Singolo pasto", () => openFood("single"))}${btn("Giornata", () => openFood("day"), "on")}</div></section>
 <div class="foodTiles">${tile(CalendarRange, "Settimana", "Pianifica 7 giorni", "week")}${tile(Refrigerator, "Frigorifero", "Usa quello che hai", "fridge")}${tile(ChefHat, "Meal Prep", "Organizza la cucina", "prep")}${tile(ShoppingCart, "Spesa", list.size ? list.size + " voci da controllare" : "Lista dal menu", "shopping")}</div>`;
  const intro = foodView === "home" ? home : back;
  if (foodView === "library")
    return (
      back +
      "<h2>Altri piani</h2><p>Aprendo un piano, quello attivo resterà salvato qui.</p>" +
      (libraryMenus() || "Nessun altro piano.")
    );
  if (foodView === "guide" && d.step != null) return back + guide();
  if (foodView === "compose")
    return (
      back +
      `<section><h2>Componi tu</h2><p>Parti dalla colazione e scegli un pasto alla volta.</p>${btn("Una giornata", () => openFood("customDay"), "primary")} ${btn("Una settimana", () => openFood("customWeek"), "primary")}</section>`
    );
  const plans = () =>
    `<p>Prima genera un pasto o un menu. Qui troverai le quantità calcolate dal piano.</p>${btn("Pianifica oggi", () => openFood("day"), "primary")}`;
  if (foodView === "shopping") {
    const sorted = [...list].sort((a, b) =>
      a[1].name.localeCompare(b[1].name, "it"),
    );
    return (
      intro +
      `<section class="shoppingList"><h2>Lista della spesa</h2>${
        list.size
          ? `<small id="cartCount">${sorted.filter(([k]) => d.cart[k]).length} di ${list.size} acquistati · ${days.length} giorni</small>
   ${sorted.map(([key, x]) => `<label><input type="checkbox" data-key="${esc(key)}" ${d.cart[key] ? "checked" : ""}><span>${esc(x.name)}${foodState(x)}</span><strong>${quantity(x)}</strong></label>`).join("")}
   <small>Le quantità si aggiornano quando cambi gli ingredienti. I pasti liberi sono esclusi.</small>`
          : plans()
      }</section>`
    );
  }
  if (foodView === "prep") {
    const count = Math.min(days.length, d.prep || 2);
    return (
      intro +
      `<section><h2>Meal Prep</h2>${
        list.size
          ? `<p>Quante volte vuoi cucinare?</p>${[1, 2, 3]
              .filter((n) => n <= days.length)
              .map((n) =>
                btn(
                  n + " " + (n === 1 ? "volta" : "volte"),
                  () => (d.prep = n),
                  count === n ? "on" : "",
                ),
              )
              .join("")}
   <small>Le quantità sono raggruppate per sessione. Verifica quali cibi preparare al momento e quali congelare.</small>
   ${Array.from({ length: count }, (_, i) => {
     const portion = d.menu.filter(
       (x) => !x.free && Math.floor(((x.day - 1) * count) / days.length) === i,
     );
     if (!portion.length) return "";
     return `<h3>Sessione ${i + 1} · Giorni ${unique(portion.map((x) => Number(x.day))).join(", ")}</h3>${[...shopping(portion).values()].map((x) => `<div class="ingredient"><span>${esc(x.name)}${foodState(x)}<small>${x.count} ${x.count === 1 ? "porzione" : "porzioni"}</small></span><strong>${quantity(x)}</strong></div>`).join("")}`;
   }).join("")}${btn("Apri la spesa", () => openFood("shopping"), "primary")}`
          : plans()
      }</section>`
    );
  }
  if (
    ["single", "day", "week", "fridge", "customDay", "customWeek"].includes(
      foodView,
    )
  ) {
    const fridge = foodView === "fridge",
      single = foodView === "single" || fridge,
      week = foodView === "week" || foodView === "customWeek",
      custom = foodView.startsWith("custom");
    const options = menuFor(plan, 1, 0, false);
    const names = unique(
      Object.values(options)
        .flat(Infinity)
        .map((x) => x.name),
    ).sort((a, b) => a.localeCompare(b, "it"));
    function generate(manual = false) {
      const pantry = fridge
        ? [...document.querySelectorAll(".stock input:checked")].map(
            (el) => el.value,
          )
        : [];
      const excluded = $("#excluded")
        .value.toLowerCase()
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean);
      const free = Number($("#free")?.value || 0),
        swap = !!$("#swap")?.checked;
      const only = single ? $("#meal").value : undefined;
      if (fridge && !pantry.length)
        throw Error("Seleziona gli alimenti che hai in casa.");
      const next = generateMenu(plan, {
        days: week ? 7 : 1,
        only,
        free,
        swap,
        pantry,
        excluded,
        cycle: d.offset || 0,
      });
      stash();
      d.created = now();
      d.menuName =
        $("#planName").value.trim() ||
        (week ? "Settimana" : only || "Giornata") +
          " · " +
          date(d.created) +
          " " +
          new Date(d.created).toLocaleTimeString("it-IT", {
            hour: "2-digit",
            minute: "2-digit",
          });
      d.excluded = $("#excluded").value;
      if (fridge) d.stock = pantry;
      d.menuStock = pantry;
      d.free = free;
      d.swap = swap;
      d.offset = (d.offset || 0) + 1;
      d.menu = next;
      d.cart = {};
      foodDay = 1;
      d.step = custom || manual === true ? 0 : null;
      openFood(d.step != null ? "guide" : "menu");
    }
    return (
      intro +
      `<section class="planner"><h2>${fridge ? "Cosa hai in frigorifero?" : week ? "Organizza la settimana" : single ? "Quale pasto vuoi preparare?" : "Il menu di oggi"}</h2>
   <label>Nome del piano<input id="planName" maxlength="80" placeholder="Facoltativo"></label>
   ${single ? `<label>Pasto<select id="meal">${meals.map((m) => `<option>${esc(m)}</option>`).join("")}</select></label>` : `<p>${week ? "Sette giorni" : "Una giornata"} con i pasti previsti dalla dieta.</p>`}
   ${fridge ? `<p>Seleziona tutto quello che puoi usare, inclusi i condimenti. Il piatto deve avere tutti gli ingredienti previsti.</p><input id="searchFood" type="search" placeholder="Cerca tra gli alimenti della dieta"><div class="stock">${names.map((n) => `<label><input type="checkbox" value="${esc(n)}" ${d.stock?.includes(n) ? "checked" : ""}> ${esc(n)}</label>`).join("")}</div>` : ""}
   ${plan.special && !fridge ? `<label>Pasto libero<select id="free"><option value="0">Nessuno</option>${Array.from({ length: week ? 7 : 1 }, (_, i) => `<option value="${i + 1}">${week ? "Giorno " + (i + 1) : "Oggi"}</option>`).join("")}</select></label><label><input id="swap" type=checkbox> Se previsto, sposta il pasto libero a pranzo</label>` : ""}
   <label>Alimenti da escludere<input id="excluded" value="${esc(d.excluded)}" placeholder="Separa i nomi con una virgola"></label><small>Il filtro cerca il nome degli alimenti. Non identifica gli allergeni nascosti.</small>
   ${!single && !custom ? btn("Scegli pasto per pasto", () => generate(true), "on") : ""}
   ${btn(custom ? "Inizia a scegliere" : fridge ? "Trova un piatto" : week ? "Genera settimana" : single ? "Genera pasto" : "Genera giornata", generate, "primary")}
   </section>${footer}`
    );
  }
  const rows = d.menu.filter((x) => x.day === activeDay);
  return (
    intro +
    `<div class="mealPlan">${
      rows.length
        ? `<h2>${esc(currentTitle())}</h2><small>Giorno ${activeDay} · Salvataggio automatico</small>
 ${btn(
   d.step != null ? "Continua le scelte" : "Modifica pasto per pasto",
   () => {
     d.step ??= groups().findIndex((m) => m[0].day === activeDay);
     openFood("guide");
   },
 )}
 ${
   days.length > 1
     ? `<div class="dayTabs">${days
         .map((day) =>
           btn(
             day,
             () => {
               foodDay = day;
               foodMessage = "";
             },
             activeDay === day ? "on" : "",
           ),
         )
         .join("")}</div>`
     : ""
 }
 ${foodMessage ? `<small role="status">${esc(foodMessage)}</small>` : ""}
 ${unique(rows.map((x) => x.meal))
   .map((m) => mealCard(rows.filter((x) => x.meal === m)))
   .join("")}
 <section><h3>Totale pianificato</h3>${foodTotal(rows)}<p>${btn("Lista della spesa", () => openFood("shopping"))} ${btn("Meal Prep", () => openFood("prep"))}</p></section>`
        : `<section><h3>Il tuo primo menu</h3>Scegli Giornata per vedere i pasti di oggi, oppure Singolo pasto per iniziare da una ricetta.</section>`
    }
 ${cookbook()}${footer}</div>`
  );
}
function mealCard(meal) {
  const first = meal[0];
  if (first.free)
    return `<section><small>${esc(first.meal)}</small><h2>Pasto libero</h2></section>`;
  const key = JSON.stringify([
    active(1).id,
    meal.map((x) => [x.name, x.qty, x.unit, x.state]),
  ]);
  const saved = d.recipes?.find((r) => r.key === key);
  const dish = saved || preparation(meal);
  const id = "meal-" + d.menu.indexOf(first);
  return `<section class="dish" id="${id}"><div class="row"><small>${icon(Utensils)} ${esc(first.meal)}</small><small>${dish.minutes ? "≈ " + esc(dish.minutes) + " min" : "Tempo secondo confezione"}</small></div>
 <h2>${saved?.star ? "★ " : ""}${esc(dish.title)}</h2>
 ${meal.map((x) => `<div class="ingredient"><span>${esc(x.name)}${foodState(x)}</span><strong>${quantity(x)}</strong></div>`).join("")}
 <small class="nutrients">${foodTotal(meal)}</small>
 ${rosyAIButton("recipe",meal.map(x=>x.name).join(", "))}
 <details class="method"><summary>${icon(ChefHat)} Come si prepara</summary><ol>${dish.steps
   .split("\n")
   .filter(Boolean)
   .map((step) => `<li>${esc(step)}</li>`)
   .join(
     "",
   )}</ol><small>${saved ? "Ricetta personale" : "Proposta di preparazione · segui le indicazioni del piano."}</small></details>
 ${
   meal.some((x) => x.choices?.length > 1)
     ? `<details><summary>Sostituisci ingredienti</summary>${meal
         .map((x) =>
           x.linked
             ? choicePicker(x)
             : x.choices.length > 1
               ? btn("Sostituisci", () => {
                   const before = shopping(d.menu);
                   Object.assign(
                     x,
                     x.choices[
                       (x.choices.findIndex((a) => a.name === x.name) + 1) %
                         x.choices.length
                     ],
                   );
                   updateCart(before);
                 })
               : "",
         )
         .join("")}</details>`
     : ""
 }
 ${
   first.variantCount > 1
     ? btn("Cambia piatto", () => {
         const next = generateMenu(active(1), {
           only: first.meal,
           free: first.day === d.free ? 1 : 0,
           swap: d.swap,
           pantry: d.menuStock || [],
           excluded: (d.excluded || "")
             .toLowerCase()
             .split(",")
             .map((a) => a.trim())
             .filter(Boolean),
           cycle: first.variant + 1,
         }).map((x) => ({ ...x, day: first.day }));
         const before = shopping(d.menu);
         d.menu.splice(d.menu.indexOf(first), meal.length, ...next);
         jump = id;
         updateCart(before);
       })
     : ""
 }
 ${recipe(meal, dish, key, saved)}
 ${labelsForm(meal)}</section>`;
}
function updateCart(before) {
  for (const [key, item] of shopping(d.menu))
    if (before.get(key)?.qty !== item.qty) delete d.cart[key];
  foodMessage = "Piatto e lista della spesa aggiornati.";
}

const measures = [
  "Peso (kg)",
  "Torace",
  "Vita",
  "Braccio",
  "Coscia",
  "Fianchi",
  "Massa grassa (%)",
];
const progressUI={month:"",exercise:""};
function monthlyBars(rows,field,title,unit){
 const max=Math.max(1,...rows.map(r=>r[field]));
 return `<div class="historyGraph monthlyGraph"><h3>${title}</h3><div class="historyBars" role="img" aria-label="${title}">${rows.map(r=>`<div><b>${r[field]}</b><span style="height:${r[field]?Math.max(3,r[field]/max*85):2}px"></span><small>${esc(r.key.slice(5)+"/"+r.key.slice(2,4))}</small></div>`).join("")}</div><small>${unit}</small></div>`;
}
function workoutProgress(){
 const choices=exerciseChoices(d.history);
 const end=progressUI.month||monthKey(now());
 const rows=monthlyProgress(d.history,end,6),current=rows.at(-1),past=rows.at(-2);
 const months=[...new Set([monthKey(now()),...d.history.map(h=>monthKey(h.finish)).filter(Boolean)])].sort().reverse();
 if(!choices.some(o=>o.key===progressUI.exercise))progressUI.exercise=choices[0]?.key||"";
 const selected=choices.find(o=>o.key===progressUI.exercise);
 const compare=(v,p)=>`<small class="${v>p?"gain":v<p?"drop":""}">${v-p>0?"+":""}${v-p} vs mese prec.</small>`;
 return `<section id="workoutProgress"><h2>Progressi allenamento</h2><label>Mese di riferimento<select data-progress="month">${months.map(m=>`<option value="${esc(m)}" ${m===end?"selected":""}>${esc(monthName(m))}</option>`).join("")}</select></label>
 <div class="historyKpis compact"><div><small>Sedute</small><b>${current.count}</b>${compare(current.count,past.count)}</div><div><small>Tempo totale</small><b>${durationLabel(current.minutes)}</b></div><div><small>Durata media</small><b>${current.count?current.average+" min":"—"}</b></div></div>
 ${monthlyBars(rows,"count","Frequenza mensile","Sedute per mese")}${monthlyBars(rows,"average","Durata media per mese","Minuti per seduta · 0 = nessuna seduta o durata non registrata")}
 <h3 id="exerciseProgress">Progressi per esercizio</h3>${selected?`<label>Scegli esercizio<select data-progress="exercise">${choices.map(o=>`<option value="${esc(o.key)}" ${o.key===progressUI.exercise?"selected":""}>${esc(o.name)} · Giorno ${esc(o.day)}${o.occurrence>1?" · "+o.occurrence+"ª posizione":""}</option>`).join("")}</select></label>${exerciseGraph(selected.h,selected.i,"progress:"+selected.key)}<h4>Ultima seduta · ${esc(date(selected.h.finish))}</h4>${loadTable(selected.h.items[selected.i],logs(selected.h,selected.i),historicalRecords(d.history,selected.h,selected.i)[0])}`:"<p>Completa un allenamento per visualizzare i progressi degli esercizi.</p>"}</section>`;
}
document.addEventListener("change",({target})=>{
 const k=target.dataset?.progress;
 if(k==="month"||k==="exercise"){progressUI[k]=target.value;render();}
});

function progress() {
  return `${workoutProgress()}<section><h2>Check personale</h2>Circonferenze in cm<form><label>Data<input name="Data" type=date required value="${new Date().toLocaleDateString("sv-SE")}"></label><div class="grid">${measures.map((m) => `<label>${m}<input name="${m}" type=number min=0 step=any></label>`).join("")}</div><label>Note<input name="Note"></label></form>${btn(
    "Salva check",
    () => {
      const form = $("form");
      if (!form.reportValidity()) return;
      d.checks.push(Object.fromEntries(new FormData(form)));
    },
    "primary",
  )}</section>${measures
    .map((m) => {
      const rows = d.checks
        .filter((r) => r[m])
        .sort((a, b) => a.Data.localeCompare(b.Data));
      return rows.length
        ? `<section>${m}${rows.map((r) => `<small>${esc(r.Data)} · ${esc(r[m])}</small><progress max="${Math.max(...rows.map((a) => +a[m])) || 1}" value="${+r[m]}"></progress>`).join("")}</section>`
        : "";
    })
    .join(
      "",
    )}${d.checks.map((r) => esc(r.Data + " " + r.Note)).join("<br>")}<details class="historyGraph"><summary>Frequenza per settimana o anno</summary>${frequency()}</details><details id="library" class="historyGraph"><summary>Biblioteca esercizi · spiegazioni IA</summary>${unique(d.plans[0].flatMap(p=>p.rows.map(x=>x.name))).map(name=>`<div class="libraryExercise"><b>${esc(name)}</b>${rosyAIButton("exercise",name)}</div>`).join("")}</details>`;
}
async function hash(text) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
}
async function backup() {
  return exportData(d);
}
async function exportData(source) {
  const data = JSON.stringify(source),
    a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ version: 1, data, hash: await hash(data) })]),
  );
  a.download = "rosy-" + now() + ".backup";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function accountPanel() {
  if (cloud.conflict)
    return `<section><h2>Modifiche incompatibili</h2>Esporta le copie prima di scegliere. Caricando la versione del server sostituirai i dati locali. Una copia preventiva resterà su questo dispositivo.${btn("Esporta backup locale", backup)}${cloud.alternatives.map((copy, i) => btn("Esporta altra copia " + (i + 1), () => exportData(copy))).join("")}${
      cloud.alternatives.length
        ? btn("Mantieni copia locale", async () => {
            if (
              confirm(
                "Conservare questa copia al posto delle altre finestre? Il confronto con Firebase resta attivo.",
              )
            )
              await cloud.keepLocalBranch();
          })
        : ""
    }${btn("Carica versione del server", async () => {
      if (confirm("Usare la versione del server?")) await cloud.reloadServer();
    })}</section>`;
  return `<section><h2>${cloud.admin ? "Amministratore · Archivio di Rosy" : "Account Fitness Rosy"}</h2>Rosy e l’amministratore possono consultare e modificare l’archivio condiviso, inclusa la foto della testata. I PDF restano sul dispositivo.</section>`;
}
function more() {
  return `${accountPanel()}<section><h2>Personalizzazione</h2>${btn("Cambia immagine", async () => {
    const value = await editPortrait(d.portrait, !!cloud);
    if (!value || value === d.portrait) return;
    if (cloud && !(await cloud.fits({ ...d, portrait: value })))
      throw Error("Spazio insufficiente per la foto. Immagine invariata.");
    d.portrait = value;
  }, "primary")}${d.portrait ? btn("Ripristina immagine originale", () => {
    if (confirm("Ripristinare l’immagine predefinita?")) delete d.portrait;
  }) : ""}</section>${planInput()}<section><label>Nome sulla dashboard<input id="nickname" placeholder="Rosy" value="${esc(d.nickname)}"></label>${btn("Salva nome", () => (d.nickname = $("#nickname").value.trim()))}</section><section><h2>Documenti</h2><small>La prima volta scegli una scheda o una dieta. Puoi provare un esempio fittizio prima di importare il tuo PDF.</small>${[
    "Scheda allenamento",
    "Dieta",
  ]
    .map(
      (label, k) =>
        btn(label, () => {
          kind = k;
          draft = pdf = ""; draftMeta = {};
          source = [];
          go(5);
        }) + archive(k),
    )
    .join(
      "",
    )}</section><section><h2>Archivio locale</h2><p><a href="./aggiorna.html">Aggiorna Fitness Rosy</a></p>I PDF rimangono nel browser su questo dispositivo. Usa soltanto dispositivi personali. ${cloud ? '<button type="button" data-rosy-logout>Esci</button> Archivio persistente per dispositivo personale.' : "Nessun accesso protetto o sincronizzazione."} Conserva le copie in uno spazio privato, il file non è cifrato.<p>${btn(d.auto ? "Disattiva copie locali" : "Attiva copie locali", () => (d.auto = !d.auto))}${btn(
    "Recupera copia locale",
    async () => {
      const copies = (await get(db + "-snapshots")) || [];
      if (!copies.length) throw Error("Non ci sono ancora copie");
      const choice = prompt(
        copies.map((c, i) => i + 1 + " · " + c.day).join("\n") +
          "\nNumero copia",
      );
      if (
        copies[+choice - 1] &&
        confirm("Sostituire i dati con la copia scelta?")
      ) {
        await set(db + "-precedente", d);
        d = copies[+choice - 1].data;
        go(0);
      }
    },
  )}<small>Opzionale. Una copia al primo salvataggio del giorno, ultime tre giornate. La cancellazione del browser elimina anche le copie.</small></p><p>${btn("Esporta backup", backup)}</p><label>Ripristina copia personale<input type=file id="restore" accept=".backup"></label></section>`;
}
document.addEventListener("input", ({ target }) => {
  // Unsaved forms (check, recipe, import, etc.) must survive a remote snapshot.
  if (
    target.matches("input,textarea,select") &&
    !target.matches("#kg,#memo,#rep,#trial,[data-key],#file,#bundle,#messageEditor input")
  )
    editing = true;
});
function render() {
  document.body.classList.toggle("liveWorkout", page === 1 && !!d.session);
  const restToolbar = $("#restToolbar");
  if (restToolbar && !restToolbar.firstElementChild) restToolbar.innerHTML = alertControl();
  showPortrait(d.portrait);
  editing = false;
  actions = [];
  $("main").innerHTML =
    (page ? `<h1>${pages[page] || "Importazione"}</h1>` : "") +
    [home, train, nutrition, progress, more, editor, reviewPlans, pdfChoice][
      page
    ]();
  $("nav").innerHTML = pages
    .map(
      (p, i) =>
        `<button data-i="${actions.push(() => go(i)) - 1}" class="${page === i ? "on" : ""}"><span>${icon(icons[i])}</span>${p}</button>`,
    )
    .join("");
  // The navigation remains usable even if an optional assistant fails.
  try { mountRosyAI($("main"), page, currentAiUser()); }
  catch (error) { console.warn("Assistente IA non disponibile", error); }
  if (!cloud)
    $("#status").textContent =
      "Solo locale · " + (navigator.onLine ? "Online" : "Offline");
  if (jump) {
    const dest = jump;
    jump = null;
    document.getElementById(dest)?.scrollIntoView();
  }
  if ($("#exerciseList"))
    $("#exerciseList").onclick = () => {
      const grid = $("#exerciseGrid");
      grid.hidden = !grid.hidden;
      $("#exerciseList").setAttribute("aria-expanded", String(!grid.hidden));
      if (!grid.hidden) $(".sessionHead").scrollIntoView({ block: "start" });
    };
  verifyDraft();
  tick();
  if ($("main canvas")) {
    const canvas = $("main canvas");
    doc.getPage(preview).then((p) => {
      const viewport = p.getViewport({ scale: 1.3 });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      p.render({ canvas, viewport });
    });
  }
}
document.onchange = async (e) => {
  const t = e.target;
  if (t.id === "ok") verifyDraft();
  try {
    if (["file", "bundle"].includes(t.id) && t.files.length) {
      const file = t.files[0];
      t.value = "";
      await importFile(file, t.id);
      return;
    }
    if (["trainingWeek", "trainingStart", "autoWeek"].includes(t.id)) {
      const plan = active(0);
      const old = currentWeek(plan, d.block);
      if (t.id === "trainingWeek") {
        plan.manualWeek = Number(t.value);
        plan.autoWeek = false;
      } else if (t.id === "trainingStart") {
        if (!t.value || !t.checkValidity()) {
          t.value = plan.startDay || "";
          throw Error("Scegli una data di inizio valida, fino a oggi.");
        }
        plan.startDay = t.value;
        plan.autoWeek = true;
      } else {
        plan.manualWeek = old;
        plan.autoWeek = t.checked;
      }
      d.block = Math.ceil(currentWeek(plan, d.block) / 3);
      const trial = $("#trial")?.checked;
      const expanded = t.closest(".weekPicker").querySelector("details").open;
      render();
      if ($("#trial")) $("#trial").checked = trial;
      $(".weekPicker details").open = expanded;
      await save();
      return;
    }
    if (t.dataset.choice != null) {
      jump = t.closest(".dish").id;
      changeGroup(d.menu[Number(t.dataset.choice)], Number(t.value));
      await save();
      render();
      return;
    }

    if (t.dataset.key) {
      d.cart[t.dataset.key] = t.checked;
      const checks = [...document.querySelectorAll("input[data-key]")];
      $("#cartCount").textContent =
        checks.filter((i) => i.checked).length +
        " di " +
        checks.length +
        " acquistati";

      await save();
    }
    if (t.id === "restore" && t.files.length) {
      const file = t.files[0];
      t.value = "";
      if ((await file.slice(0, 5).text()) === "%PDF-")
        return await importFile(file, "restore");
      const obj = JSON.parse(await file.text());
      if (obj?.version === "plans-1") return await loadPlans(obj);
      if (obj.version !== 1 || (await hash(obj.data)) !== obj.hash)
        throw Error("Copia non valida");
      const next = JSON.parse(obj.data);
      if (
        !next ||
        !Array.isArray(next.plans) ||
        !next.plans.every(Array.isArray) ||
        !Array.isArray(next.menu) ||
        !next.cart ||
        !next.steps ||
        (next.session &&
          (!Array.isArray(next.session.items) ||
            !next.session.items.length ||
            !Array.isArray(next.session.log)))
      )
        throw Error("Archivio incompleto");
      if (
        !Array.isArray(next.history) ||
        !Array.isArray(next.checks) ||
        next.plans.length !== 2 ||
        next.plans
          .flat()
          .some(
            (p) =>
              p.pdf &&
              !/^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/.test(p.pdf),
          )
      )
        throw Error("Formato non valido");
      if (
        confirm(
          "Ripristinare " +
            next.history.length +
            " sessioni e " +
            next.checks.length +
            " check sostituendo i dati locali?",
        )
      ) {
        await set(db + "-precedente", d);
        d = next;
        focus = d.session?.focus ?? 0;
        await save();
        go(0);
        render();
      }
    }
  } catch (err) {
    alert(
      err instanceof SyntaxError
        ? "Archivio illeggibile. Verifica il file selezionato."
        : err.message,
    );
  }
};
if (!cloud)
  window.ononline = window.onoffline = () =>
    ($("#status").textContent =
      "Solo locale · " + (navigator.onLine ? "Online" : "Offline"));
function manual() {
  const labels = formats[kind].split(" | ");
  return `<details><summary>Aggiungi una riga guidata</summary><div class="grid">${labels.map((l, i) => `<label>${esc(l)}<input id="field${i}" autocomplete=off></label>`).join("")}</div>${btn(
    "Aggiungi alla verifica",
    () => {
      const values = labels.map((_, i) => $("#field" + i).value.trim());
      if (values.some((v, i) => v.includes("|") || (!v && (kind || i < 5))))
        throw Error("Completa i campi obbligatori");
      draft = (draft.trim() + "\n" + values.join(" | ")).trim();
    },
  )}</details>${btn("Esempio fittizio", () => {
    if (draft && !confirm("Sostituire il testo in bozza con dati di prova?"))
      return;
    pdf = "";
    source = [];
    draft = kind
      ? "Colazione | Frutta | Mela | 100 | g | crudo | 52 | 0.3 | 14 | 0.2\nColazione | Frutta | Pera | 90 | g | crudo | 51 | 0.3 | 14 | 0.1\nColazione | Latticini | Yogurt | 125 | g | NA | 80 | 5 | 6 | 4"
      : "1 | Panca piana | 3 | 10 | 90\n1 | Rematore | 2 | 10 | 60\n2 | Leg press | 3 | 8 | 90\n3 | Crunch | 3 | 12 | 60";
  })}${btn("Controlla righe", () => {
    const rows = parse();
    alert(
      rows.length +
        " righe complete. Verifica anche il contenuto prima di confermare.",
    );
  })}`;
}
function recipe(meal, dish, key, old) {
  const title = dish.title;
  return `<details class="saveRecipe"><summary>${old ? "Modifica ricetta" : "Salva nel ricettario"}</summary>
 <label>Nome<input value="${esc(title)}"></label><label>Minuti<input type=number min=1 value="${esc(dish.minutes)}"></label>
 <label>Procedimento con i soli ingredienti previsti<textarea>${esc(dish.steps)}</textarea></label>
 <label><input type=checkbox ${old?.star ? "checked" : ""}> Preferita</label>
 ${btn("Salva ricetta", (b) => {
   const [name, time, text, star] = b
     .closest("details")
     .querySelectorAll("input,textarea");
   if (!name.value.trim() || !(+time.value > 0) || !text.value.trim())
     throw Error("Completa nome, tempo e procedimento");
   foodMessage = "Ricetta salvata";
   d.recipes = [
     ...(d.recipes || []).filter((r) => r.key !== key),
     {
       key,
       title: name.value,
       minutes: time.value,
       steps: text.value,
       star: star.checked,
       plan: active(1).id,
       ingredients: meal.map(
         (x) => x.name + " " + x.qty + " " + x.unit + " " + x.state,
       ),
       total: foodTotal(meal),
     },
   ];
 })}</details>`;
}
function cookbook() {
  const list = (d.recipes || [])
    .filter((r) => r.plan === active(1).id)
    .sort((a, b) => Number(b.star) - Number(a.star));
  return `<section><h2>Ricettario personale</h2>${list.length ? list.map((r) => `<details><summary>${r.star ? "★ " : ""}${esc(r.title)} · ${esc(r.minutes)} min</summary>${esc(r.ingredients.join(", "))}<p>${esc(r.steps)}</p><small>${esc(r.total)}</small></details>`).join("") : "Scegli Salva nel ricettario sotto un piatto per ritrovarlo qui."}</section>`;
}
function frequency() {
  const counts = new Map();
  for (const s of d.history) {
    const key =
      d.period === "annual"
        ? new Date(s.finish).getFullYear()
        : d.period === "monthly"
          ? date(s.finish).slice(3)
          : date(week(s.finish));
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return `<section><h2>Frequenza allenamenti</h2>${["Settimana", "Mese", "Anno"].map((m, i) => btn(m, () => (d.period = ["weekly", "monthly", "annual"][i]))).join("")}${[...counts].map(([k, v]) => `<small>${k} · ${v}</small><progress max="${Math.max(...counts.values())}" value="${v}"></progress>`).join("")}</section>`;
}

async function scan(button) {
  const pageNumber = preview;
  button.textContent = "Lettura in corso…";
  let reader;
  try {
    const { createWorker } = await import("tesseract.js");
    const root = new URL("./", document.baseURI).href;
    reader = await createWorker("ita", 1, {
      workerPath: root + "ocr.js",
      workerBlobURL: false,
      corePath: root + "ocr-core.js",
      langPath: root,
    });
    const p = await doc.getPage(pageNumber);
    const canvas = document.createElement("canvas");
    const viewport = p.getViewport({
      scale: Math.min(2.5, 2400 / Math.max(p.view[2], p.view[3])),
    });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await p.render({ canvas, viewport }).promise;
    const { data } = await reader.recognize(canvas);
    if (!data.text.trim())
      throw Error("Nessun testo rilevato. Puoi trascriverlo manualmente.");
    if (!draftMeta.releaseDate) draftMeta.releaseDate = detectReleaseDate(data.text);
    draft = ($("#draft").value.trim() + "\n" + data.text.trim()).trim();
  } finally {
    button.textContent = "Leggi pagina con OCR";
    if (reader) await reader.terminate();
  }
}
function verifyDraft() {
  if ($("#diet-summary")) return showDiet();
  const target = $("#verify");
  if (!target) return;
  try {
    const rows = parse();
    target.textContent =
      rows.length +
      " righe complete · " +
      ($("#ok").checked ? "verificate" : "da verificare");
    target.style.color = $("#ok").checked ? "#51ffb2" : "#65cdff";
  } catch (err) {
    target.textContent =
      source.length && !draft.includes("|")
        ? "Il testo del PDF non è ancora diviso in campi. Per caricare entrambi i piani già organizzati seleziona il file .fitness dalla Home."
        : err.message;
    target.style.color = draft.trim() ? "#ffbb6e" : "#ff9595";
  }
}

let incoming;
let selectedPDF;
function planInput() {
  return `<section class="import"><h2>Importa piani privati</h2>
  <label>Pacchetto .fitness o singolo PDF<input type="file" id="bundle"></label>
  <small>Il pacchetto contiene entrambi i piani già organizzati. Con un PDF singolo dovrai sistemare e verificare le righe.</small>
  <small>${cloud ? "I piani confermati saranno sincronizzati. PDF solo locali." : "Solo locale · i dati restano su questo dispositivo."}</small></section>`;
}
function pdfChoice() {
  const open = async (type) => {
    await readPDF(selectedPDF, type);
    selectedPDF = null;
  };
  return `<section><h2>Hai scelto un PDF</h2><p>${esc(selectedPDF.name)}</p>
    <p>Quale piano contiene?</p>
    ${btn("Scheda di allenamento", () => open(0), "primary")}
    ${btn("Dieta", () => open(1), "primary")}
    <p>Se hai già il pacchetto .fitness, puoi caricare i due piani insieme senza riscrivere le righe.</p>
    ${btn("Scegli un altro file", () => {
      selectedPDF = null;
      go(0);
    })}</section>`;
}
async function importFile(file, from) {
  const header = await file.slice(0, 5).text();
  if (header === "%PDF-") {
    if (from === "file") return readPDF(file, kind);
    selectedPDF = file;
    go(7);
    render();
    return;
  }
  let box;
  try {
    box = JSON.parse(await file.text());
  } catch {
    throw Error(
      "File non riconosciuto. Scegli un PDF o il pacchetto .fitness scaricato.",
    );
  }
  if (box?.version === "plans-1") return loadPlans(box);
  if (box?.version === 1)
    throw Error("Questo è un backup. Usa Altro → Ripristina copia personale.");
  throw Error("Scegli un pacchetto .fitness valido oppure un PDF.");
}
async function loadPlans(box) {
  if (box.version !== "plans-1" || (await hash(box.data)) !== box.hash)
    throw Error("Archivio dei piani non valido");
  const pair = JSON.parse(box.data);
  if (
    !Array.isArray(pair) ||
    pair.length !== 2 ||
    pair.some(
      (p) =>
        !/^data:application\/pdf;base64,JVBERi0[A-Za-z0-9+/=]+$/.test(p.pdf) ||
        typeof p.text !== "string",
    ) ||
    !Array.isArray(pair[0].rows) || !pair[0].rows.length ||
    pair[0].rows.some(
      (x) =>
        !x.name ||
        !Number.isInteger(x.count) ||
        x.count < 1 ||
        !(x.rest === null || (Number.isFinite(x.rest) && x.rest >= 0)) ||
        !validDay(x.day) ||
        ![1, -1, undefined].includes(x.pair),
    ) ||
    !pair[1].normal
  )
    throw Error("Contenuto dei piani non valido");
  for (const menu of [pair[1].normal, pair[1].special])
    for (const options of Object.values(menu))
      for (const groups of options)
        for (const group of groups)
          for (const item of group.flat())
            if (!item.name || !Number.isFinite(item.qty) || item.qty <= 0)
              throw Error("Quantità o alimento non valido");
  for (const p of pair) Object.assign(p, cleanPlanMeta({...p, releaseDate:validReleaseDate(p.releaseDate)||await dateFromPDF(p)}));
  incoming = pair;
  go(6);
  render();
}
function reviewPlans() {
  return `<h2>Verifica i due piani</h2><p>Apri gli originali e confronta le voci prima di attivarli. I piani precedenti resteranno in archivio. Il nuovo piano sostituirà il menu e la lista della spesa.</p>${incoming.map((p, i) => `<section><h2>${i ? "Alimentazione" : "Allenamento · " + trainingDays(p.rows).length + " gg · " + p.rows.length + " esercizi"}</h2>${pdfTools(p, i)}${planMetadataFields(p,String(i))}<p>${esc(p.info)}</p><details><summary>Controlla dati estratti</summary><pre>${esc(p.text)}</pre></details><label><input id="confirm${i}" type=checkbox> Ho verificato questo piano</label></section>`).join("")}${btn(
    "Attiva i due piani",
    () => {
      if (!$("#confirm0").checked || !$("#confirm1").checked)
        throw Error("Verifica entrambi i piani");
      if (d.session) throw Error("Concludi prima la sessione");
      if (
        incoming.every((p, i) => active(i)?.text === p.text) &&
        incoming.some((p, i) => !active(i).pdf)
      ) {
        incoming.forEach((p, i) => {active(i).pdf=p.pdf;if(p.releaseDate)active(i).releaseDate=p.releaseDate;if(p.planName)active(i).planName=p.planName;});
        incoming = null;
        go(0);
        return;
      }
      if (incoming.every((p, i) => active(i)?.pdf === p.pdf))
        throw Error("Questi piani sono già attivi");
      const id = now();
      stash();
      incoming.forEach((p, i) => d.plans[i].push({ ...p, ...cleanPlanMeta(p), id }));
      d.menu = [];
      d.cart = {};
      d.block = 0;
      d.free = 0;
      incoming = null;
      go(0);
    },
    "primary",
  )}${btn("Annulla", () => {
    incoming = null;
    go(0);
  })}`;
}
function applyWeek(items) {
  const plan = active(0);
  if (!plan?.rows.some((x) => x.blocks)) return;
  const w = currentWeek(plan, d.block);
  for (const x of items)
    if (x.blocks) x.reps = x.blocks[Math.floor((w - 1) / 3)];
  return w;
}
const ranges = ["1–3", "4–6", "7–9"];
function blockPicker() {
  const plan = active(0);
  if (!plan?.rows.some((x) => x.blocks)) return "";
  const w = currentWeek(plan, d.block);
  return `<div class="weekPicker">
 <label>Progressione della scheda<select id="trainingWeek">${Array.from({ length: 9 }, (_, i) => `<option value="${i + 1}" ${w === i + 1 ? "selected" : ""}>Settimana ${i + 1} · Blocco ${ranges[Math.floor(i / 3)]}</option>`).join("")}</select></label>
 <small>${plan.autoWeek ? "Automatica · " + (w === 9 ? "Resta alla settimana 9" : "Avanza ogni 7 giorni") : "Manuale · La settimana resta fissa"}</small>
 <details><summary>Data di inizio e avanzamento</summary>
 <label>Inizio della settimana 1<input type="date" id="trainingStart" max="${localDay()}" value="${esc(plan.startDay || "")}"></label>
 <small>Imposta la data per attivare il calcolo automatico. Se scegli una settimana a mano, il calcolo si ferma.</small>
 ${plan.startDay ? `<label><input id="autoWeek" type="checkbox" ${plan.autoWeek ? "checked" : ""}> Avanza automaticamente</label>` : ""}
 </details></div>`;
}
function progression(x) {
  if (!x.blocks) return "";
  return `<div class="progression">${x.blocks
    .map(
      (r, i) =>
        `<button aria-pressed="${x.reps === r}" data-i="${
          actions.push(() => {
            x.reps = r;
          }) - 1
        }"><small>Sett. ${ranges[i]}</small>${esc(x.count)} × ${esc(r)}</button>`,
    )
    .join(
      "",
    )}</div><small>Cambia solo questo esercizio per la sessione in corso.</small>`;
}
function changeGroup(x, index) {
  const before = shopping(d.menu);
  const match = (a) =>
    a.day === x.day && a.meal === x.meal && a.group === x.group;
  const first = d.menu.findIndex(match);
  d.menu.splice(
    first,
    d.menu.filter(match).length,
    ...x.choices[index].map((item, part) => ({
      ...x,
      ...item,
      group: x.group,
      part,
      selected: index,
    })),
  );
  updateCart(before);
}
function choicePicker(x, guided = false) {
  if (x.part || x.choices.length < 2) return "";
  return `<label>${guided ? "Scegli · " : "Al posto di "}${esc(x.name)}<select data-choice="${d.menu.indexOf(x)}">${x.choices.map((parts, i) => `<option value="${i}" ${i === x.selected ? "selected" : ""}>${esc(parts.map((a) => a.name + " " + a.qty + " " + a.unit).join(" + "))}</option>`).join("")}</select></label>`;
}
let dietDraft = false;
function dietReview() {
  return `<h2>Dieta · Verifica</h2><label>PDF locale<input type=file accept="application/pdf" id="file"></label>${planMetadataFields(draftMeta)}<div class="grid dietReview">
 <section><div class="row">${btn("‹", () => (preview = Math.max(1, preview - 1)))}Pagina ${preview} di ${source.length}${btn("›", () => (preview = Math.min(source.length, preview + 1)))}</div><canvas></canvas></section>
 <section><h2>Piano alimentare</h2><div id="diet-summary"></div>
 <details><summary>Correggi testo estratto</summary><textarea id="draft" rows=11>${esc(draft)}</textarea></details>
 <small id="verify"></small><label><input id="ok" type=checkbox> Ho confrontato i pasti e le quantità con il PDF e verificato le voci escluse.</label>
 ${btn(
   "Conferma e attiva",
   () => {
     const plan = parseDiet(draft);
     if (!$("#ok").checked)
       throw Error("Conferma la verifica del piano alimentare");
     if (active(1)?.pdf === pdf && active(1)?.text === draft)
       throw Error("Questo piano è già attivo");
     if (
       d.menu.length &&
       !confirm(
         "Attivando la nuova dieta il menu precedente resterà consultabile in Altri piani. Continuare?",
       )
     )
       return;
     stash();
     d.plans[1].push({ ...plan, ...cleanPlanMeta(draftMeta), id: now(), pdf, text: draft });
     d.menu = [];
     d.cart = {};
     d.free = 0;
     d.swap = false;
     d.offset = 0;
     draft = pdf = ""; draftMeta = {};
     source = [];
     dietDraft = false;
     go(2);
   },
   "primary",
 )}</section></div>`;
}
function showDiet() {
  const target = $("#diet-summary");
  const format = (part) =>
    [part]
      .flat()
      .map(
        (x) =>
          esc(x.name) +
          " " +
          x.qty +
          " " +
          esc(x.unit) +
          (x.state === "come da piano" ? "" : " · " + esc(x.state)),
      )
      .join(" + ");
  try {
    const plan = parseDiet(draft);
    const meals = (title, menu) =>
      `<h3>${title}</h3>${Object.entries(menu)
        .map(
          ([name, variants]) =>
            `<details><summary>${esc(name)} · ${variants.length ? variants.length + " schemi" : "pasto libero"}</summary>${variants.map((groups, i) => `<h4>Schema ${i + 1}</h4>${groups.map((group) => `<p>${group.map(format).join(" <em>oppure</em> ")}</p>`).join("")}`).join("")}</details>`,
        )
        .join("")}`;
    target.innerHTML = `<small>${plan.tableCount} alternative in tabella · Apri i pasti per verificare le porzioni.</small>
  ${meals("Giornata ordinaria", plan.normal)}${meals("Con pasto libero", plan.special)}
  <p class="attention">${plan.warnings.length ? "Voci escluse per quantità o unità da chiarire · " + esc(plan.warnings.join(", ")) + ". " : ""}Consulta il PDF per gli esempi di ricette, i panini e le note del preparatore. Le varianti tra parentesi non vengono generate.</p>`;
    $("#verify").textContent = $("#ok").checked
      ? "Verifica confermata"
      : "Verifica necessaria";
    $("#verify").style.color = $("#ok").checked ? "#51ffb2" : "#65cdff";
  } catch (err) {
    target.textContent =
      "Controlla il testo estratto prima di attivare la dieta.";
    $("#verify").textContent = err.message;
    $("#verify").style.color = "#ffbb6e";
  }
}
function exercisePicker(s, i) {
  const max = s.items.length;
  const choose = (j) => {
    focus = j;
    scrollTo(0, 0);
  };
  const arrow = (j, svg, label) =>
    `<button aria-label="${label}" ${j < 0 || j >= max ? "disabled" : ""} data-i="${actions.push(() => choose(j)) - 1}">${icon(svg)}</button>`;
  return `<div class="exerciseNav">
 ${arrow(i - 1, ChevronLeft, "Esercizio precedente")}
 <button id="exerciseList" aria-expanded="false" aria-controls="exerciseGrid">${icon(LayoutGrid)} Esercizio ${i + 1} di ${max} ${icon(ChevronDown)}</button>
 ${arrow(i + 1, ChevronRight, "Esercizio successivo")}</div>
 <div id="exerciseGrid" hidden>${s.items
   .map((a, j) => {
     const done = logs(s, j).length,
       complete = done === a.count;
     return `<button data-i="${actions.push(() => choose(j)) - 1}" aria-current="${i === j}" class="exerciseTile ${complete ? "done" : ""} ${i === j ? "on" : ""}">
 <span>${complete ? icon(Check) : String(j + 1).padStart(2, "0")}</span>
 <div>${esc(a.name)}<small>${complete ? "Completato" : done + " / " + a.count + " serie"}${a.pair ? " · SS" : ""}</small></div></button>`;
   })
   .join("")}</div>`;
}

render();
cloud?.subscribe((updated, changed) => {
  if (
    busy ||
    editing ||
    page >= 5 ||
    $("dialog[open],input:focus,textarea:focus,select:focus")
  )
    return false;
  if (changed) {
    const same =
      d.session &&
      d.session.start === updated.session?.start &&
      d.session.id === updated.session?.id;
    const trial = $("#trial")?.checked;
    if (justFinished)
      justFinished = updated.history.find(
        (h) => h.start === justFinished.start,
      );
    d = updated;
    if (
      !same ||
      (d.session &&
        logs(d.session, focus).length >= d.session.items[focus]?.count)
    )
      focus = d.session?.focus ?? 0;
    if (
      page === 2 &&
      ((foodView === "guide" && !groups()[d.step]) ||
        (!d.menu.length && foodView === "menu"))
    )
      openFood("home");
    render();
    if (trial && $("#trial")) $("#trial").checked = true;
  } else if (page === 4) render();
  return true;
});

