import test from "node:test";
import assert from "node:assert/strict";
import {selectHistory,totals,monthFrequency,sessionComparison,exerciseSeries,historicalRecords} from "../history-stats.js";
const t=(d,h=10)=>+new Date(2026,11,d,h);
const h=(d,kg,day=1,trainingWeek=7)=>({id:String(d)+day,day,trainingWeek,start:t(d),finish:t(d,11),items:[{name:"Adductor",count:1}],log:[{i:0,kg,time:t(d,11)}]});
const history=[h(12,30),h(5,20),h(19,40),h(18,99,2)];
test("Filters are combined; totals include only selected sessions",()=>{const a=selectHistory(history,{month:"2026-12",day:"1",trainingWeek:"7"});assert.deepEqual(a.map(s=>s.log[0].kg),[40,30,20]);assert.deepEqual(totals(a),{count:3,minutes:180,average:60,sets:3});assert.equal(monthFrequency(a,"2026-12").reduce((n,b)=>n+b.count,0),3);});
test("Chart excludes future sessions and other workout days",()=>{assert.equal(historicalRecords(history,history[0],0)[0].sets[0].kg,20);const s=exerciseSeries(history,history[2],0,"all");assert.deepEqual(s.points.map(p=>p.peak),[20,30,40]);assert.equal(s.record,40);assert.equal(s.delta,20);assert.deepEqual(sessionComparison(history,history[2]),{up:1,down:0,same:0,unknown:0});});
test("Zero is a valid load and first session is not an increase",()=>{const a=h(1,0);assert.equal(exerciseSeries([a],a,0).last,0);assert.equal(sessionComparison([a],a).unknown,1);});

import {groupHistory,monthlyProgress,exerciseChoices,shiftMonth} from "../history-stats.js";
test("12 workouts: five visible, five more, filters do not lose sessions",()=>{
 const a=Array.from({length:12},(_,i)=>h(i+1,i+5));
 let g=groupHistory(a)[0];assert.equal(g.count,12);assert.equal(g.visible.length,5);assert.equal(g.remaining,7);assert.equal(g.visible[0].log[0].kg,16);
 g=groupHistory(a,{"2026-12":10})[0];assert.equal(g.remaining,2);assert.equal(groupHistory(a,{"2026-12":15})[0].visible.length,12);
});
test("Calendar months include missing months and cross year",()=>{
 const jan={...h(4,5),start:+new Date(2027,0,4,10),finish:+new Date(2027,0,4,11)};
 const r=monthlyProgress([h(4,20),jan],"2027-01",3);
 assert.deepEqual(r.map(s=>[s.key,s.count,s.average]),[["2026-11",0,0],["2026-12",1,60],["2027-01",1,60]]);
 assert.equal(shiftMonth("2027-01",-1),"2026-12");
});
test("Exercise selector uses most recent session and keeps days separate",()=>{
 const a=exerciseChoices(history);assert.equal(a.length,2);
 assert.equal(a.find(x=>x.day===1).h.finish,history[2].finish);
 assert.equal(a.find(x=>x.day===2).h.finish,history[3].finish);
});
