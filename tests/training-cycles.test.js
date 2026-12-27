import test from "node:test";
import assert from "node:assert/strict";
import { trainingCycles, manualCycleClose } from "../training-cycles.js";
const plan = {id: 42, rows: [1,2,3].map(day => ({day}))};
const w = (day, finish, extras = {}) => ({id: String(finish), version: 42, day, finish, ...extras});
test("closes after distinct planned days across calendar boundaries; repetitions stay extras", () => {
  const rows = [w(1,1),w(1,2),w(2,8*86400000),w(3,10*86400000),w(1,12*86400000)];
  const s = trainingCycles(plan, rows.slice().reverse());
  assert.equal(s.closed.length,1);
  assert.deepEqual(s.closed[0].days,[1,2,3]);
  assert.equal(s.closed[0].workouts,4);
  assert.equal(s.current.number,2);
  assert.deepEqual(s.current.days,[1]);
  assert.equal(s.total,5);
});
test("manual partial closing with two days starts a new week, without losing history", () => {
  const rows = [w(1,10),w(2,20)];
  const marker = manualCycleClose(plan, rows, undefined, 25);
  const s = trainingCycles(plan,[...rows,w(1,30),w(2,40),w(3,50)], marker);
  assert.equal(s.closed.length,2);
  assert.deepEqual(s.closed.map(x=>[x.kind,x.days.length,x.workouts]),[["manual",2,2],["complete",3,3]]);
  assert.equal(s.current.number,3);
  assert.equal(s.total,5);
  assert.throws(()=>manualCycleClose(plan,rows,marker,28),/Nessun/);
});
test("one day can close; trials, interrupted workouts and other plans do not count", () => {
  const rows=[w(1,10),w(2,20,{trial:true}),w(3,30,{version:99}),w(2,undefined)];
  const marker=manualCycleClose(plan,rows,{},15);
  assert.equal(trainingCycles(plan,rows,marker).closed[0].workouts,1);
  assert.equal(trainingCycles({...plan,id:100},rows,marker).current.number,1);
});
test("ignores redundant closure events after an automatic close and supports different schedules", () => {
  const rows=[w(1,10),w(2,20),w(3,30),w(1,40)];
  const s=trainingCycles(plan,rows,{"42":[30,31,31]});
  assert.equal(s.closed.length,1);
  assert.equal(s.current.number,2);
  assert.deepEqual(s.current.days,[1]);
  const two={...plan,rows:[{day:1},{day:3}]};
  assert.equal(trainingCycles(two,[w(1,10),w(3,20)]).current.number,2);
});
test("legacy history is reconstructed without mutating sessions", () => {
  const rows=[w(2,10),w(1,20),w(3,30)];
  const before=JSON.stringify(rows);
  assert.equal(trainingCycles(plan,rows).closed.length,1);
  assert.equal(JSON.stringify(rows),before);
});
