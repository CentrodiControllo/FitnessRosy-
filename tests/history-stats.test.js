import test from "node:test";
import assert from "node:assert/strict";
import {selectHistory,totals,monthFrequency,sessionComparison,exerciseSeries,historicalRecords} from "../history-stats.js";
const t=(d,h=10)=>+new Date(2026,11,d,h);
const h=(d,kg,day=1,trainingWeek=7)=>({id:String(d)+day,day,trainingWeek,start:t(d),finish:t(d,11),items:[{name:"Adductor",count:1}],log:[{i:0,kg,time:t(d,11)}]});
const history=[h(12,30),h(5,20),h(19,40),h(18,99,2)];
test("Filters are combined; totals include only selected sessions",()=>{const a=selectHistory(history,{month:"2026-12",day:"1",trainingWeek:"7"});assert.deepEqual(a.map(s=>s.log[0].kg),[40,30,20]);assert.deepEqual(totals(a),{count:3,minutes:180,average:60,sets:3});assert.equal(monthFrequency(a,"2026-12").reduce((n,b)=>n+b.count,0),3);});
test("Chart excludes future sessions and other workout days",()=>{assert.equal(historicalRecords(history,history[0],0)[0].sets[0].kg,20);const s=exerciseSeries(history,history[2],0,"all");assert.deepEqual(s.points.map(p=>p.peak),[20,30,40]);assert.equal(s.record,40);assert.equal(s.delta,20);assert.deepEqual(sessionComparison(history,history[2]),{up:1,down:0,same:0,unknown:0});});
test("Zero is a valid load and first session is not an increase",()=>{const a=h(1,0);assert.equal(exerciseSeries([a],a,0).last,0);assert.equal(sessionComparison([a],a).unknown,1);});
