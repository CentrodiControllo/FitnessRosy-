import test from "node:test";
import assert from "node:assert/strict";
import {
  shared,
  fresh,
  reconcile,
  localize,
  Ambiguous,
} from "../reconciliation.js";

function setup() {
  const s = fresh();
  s.plans[0].push({ id: 1, pdf: "" });
  s.session = {
    version: 1,
    start: 10,
    day: 1,
    items: [
      { name: "A", count: 2 },
      { name: "B", count: 1 },
    ],
    log: [],
    focus: 0,
    end: 0,
  };
  return [s, structuredClone(s), structuredClone(s)];
}
const set = (i, kg, time) => ({ i, kg, time, rep: "10" });
function finish(d) {
  d.session.finish = 1000;
  d.history.push(d.session);
  delete d.session;
}
test("Una serie per posizione anche con tempi di registrazione diversi", () => {
  const [b, l, r] = setup();
  l.session.log.push(set(0, 20, 14));
  r.session.log.push(set(0, 20, 16), set(0, 25, 30));
  const m = reconcile(b, l, r);
  assert.deepEqual(
    m.session.log.map((v) => v.kg),
    [20, 25],
  );
  assert.equal(m.session.focus, 1);
  assert.deepEqual(reconcile(b, m, r), m);
});
test("Stesse serie concluse offline una sola volta", () => {
  const [b, l, r] = setup();
  for (const [j, d] of [l, r].entries()) {
    d.session.log.push(
      set(0, 20, 20 + j),
      set(0, 20, 40 + j),
      set(1, 8, 60 + j),
    );
    finish(d);
  }
  const m = reconcile(b, l, r);
  assert.equal(m.history.length, 1);
  assert.equal(m.history[0].log.length, 3);
  assert.ok(!m.session);
});
test("Rileva pesi diversi, ripetizioni diverse e sessioni attive distinte", () => {
  const [b, l, r] = setup();
  l.session.log.push(set(0, 20, 20));
  r.session.log.push(set(0, 30, 20));
  assert.throws(() => reconcile(b, l, r), Ambiguous);
  r.session.log[0] = { ...l.session.log[0], rep: "7" };
  assert.throws(() => reconcile(b, l, r), Ambiguous);
  r.session.start++;
  assert.throws(() => reconcile(b, l, r), Ambiguous);
});
test("Conclusione remota con nota locale e stato precedente in ritardo", () => {
  const [b, l, r] = setup();
  l.session.items[0].memo = "Nota";
  r.session.log.push(set(0, 20, 20), set(0, 20, 30), set(1, 40, 40));
  finish(r);
  const m = reconcile(b, l, r);
  assert.ok(!m.session);
  assert.equal(m.history[0].items[0].memo, "Nota");
  assert.ok(!r.history[0].items[0].memo);
});
test("Serie distinte completano la sessione, senza contare una prova", () => {
  for (const trial of [true, false]) {
    const [b, l, r] = setup();
    for (const d of [b, l, r]) d.session.trial = trial;
    l.session.log.push(set(0, 20, 20), set(0, 30, 30));
    r.session.log.push(set(1, 40, 40));
    const m = reconcile(b, l, r);
    assert.ok(!m.session);
    assert.equal(m.history.length, trial ? 0 : 1);
  }
});
test("Nessuna resurrezione di sessioni eliminate, conserva nuove sessioni", () => {
  const [b, l, r] = setup();
  for (const d of [b, l, r]) d.history.push({ id: "old", finish: 1 });
  l.history = [];
  r.history.push({ id: "new", finish: 2 });
  assert.deepEqual(reconcile(b, l, r).history, r.history.slice(1));
});
test("Check, ricette, spesa e carichi indipendenti", () => {
  const [b, l, r] = setup();
  l.session.log.push(set(0, 25, 27));
  l.cart.A = true;
  r.cart.B = true;
  l.checks.push({ Data: "2026-03-01", kg: 80 });
  r.checks.push({ Data: "2026-03-02", kg: 79 });
  r.recipes = [{ key: "test" }];
  const m = reconcile(b, l, r);
  assert.deepEqual(m.cart, { A: true, B: true });
  assert.equal(m.checks.length, 2);
  assert.equal(m.session.log.length, 1);
  assert.deepEqual(m.recipes, r.recipes);
  l.menu = [{ name: "Pasta" }];
  r.menu = [{ name: "Riso" }];
  assert.throws(() => reconcile(b, l, r), Ambiguous);
});
test("Nessun PDF nel documento condiviso, riassociazione solo per piano", () => {
  const [b] = setup();
  b.plans[0][0].pdf = "privato";
  const wire = shared(b);
  assert.ok(!JSON.stringify(wire).includes("privato"));
  assert.deepEqual(localize(wire, b), b);
  wire.plans[0][0].id++;
  assert.equal(localize(wire, b).plans[0][0].pdf, "");
});
test("Migrazione senza base solo per progressioni compatibili", () => {
  const [, l, r] = setup();
  l.session.log.push(set(0, 25, 20));
  assert.equal(reconcile(undefined, l, r).session.log.length, 1);
  r.nickname = "X";
  assert.throws(() => reconcile(undefined, l, r), Ambiguous);
});
test("Non duplica due avvii sovrapposti, conserva ripetizioni distinte", () => {
  const [b, l, r] = setup();
  l.history.push({ id: "one", version: 1, day: 1, start: 10, finish: 40 });
  r.history.push({ id: "two", version: 1, day: 1, start: 25, finish: 60 });
  assert.throws(() => reconcile(b, l, r), Ambiguous);
  r.history[0].start = 42;
  assert.equal(reconcile(b, l, r).history.length, 2);
});

test("manual week closure syncs independently of a workout and detects conflicting closures", () => {
  const b=fresh(), l=structuredClone(b), r=structuredClone(b);
  l.weekClosures={"1":[20]};
  r.steps={Squat:5};
  assert.deepEqual(reconcile(b,l,r).weekClosures,{"1":[20]});
  assert.deepEqual(reconcile(b,l,r).steps,{Squat:5});
  r.weekClosures={"2":[30]};
  assert.deepEqual(reconcile(b,l,r).weekClosures,{"1":[20],"2":[30]});
  r.weekClosures={"1":[30]};
  assert.throws(()=>reconcile(b,l,r),Ambiguous);
});
