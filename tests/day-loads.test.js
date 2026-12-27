import test from "node:test";
import assert from "node:assert/strict";
import {trainingPriorLoads,proposedLoad} from "../loads.js";
const exercise={name:"Pressa 45°"};
const session=(day,version,items=[exercise])=>({id:"current",day,version,items});
const workout=(id,day,version,finish,weights,items=[exercise],index=0)=>({id,day,version,finish,items,log:weights.map(kg=>({i:index,kg,manualWeight:false}))});
const day1=workout("a",1,1,1,[50,52.5,50]);
const day3=workout("b",3,1,2,[40,40,37.5,40]);
test("same plan: day 1 and day 3 retain independent series weights",()=>{
 const history=[day3,day1];
 const first=trainingPriorLoads(history,session(1,1),0)[0];
 const third=trainingPriorLoads(history,session(3,1),0)[0];
 assert.deepEqual(first.sets.map(s=>s.kg),[50,52.5,50]);
 assert.deepEqual(third.sets.map(s=>s.kg),[40,40,37.5,40]);
 assert.equal(proposedLoad(undefined,[],first.sets),50);
 assert.equal(proposedLoad(undefined,[first.sets[0]],first.sets),52.5);
 assert.equal(proposedLoad(undefined,[],third.sets),40);
});
test("new plan: older matching day outranks more recent other day",()=>{
 const history=[day1,day3,workout("c",3,2,3,[42.5])];
 const result=trainingPriorLoads(history,session(1,2),0);
 assert.equal(result[0].sets[0].kg,50);
 assert.equal(result[0].day,1);
 assert.equal(result[0].crossDay,undefined);
 assert.equal(trainingPriorLoads(history,session(3,2),0)[0].sets[0].kg,42.5);
});
test("same-day archive order is newest first, current plan takes precedence",()=>{
 const history=[day3,day1,workout("c",1,3,4,[55]),workout("d",1,2,3,[51])];
 assert.deepEqual(trainingPriorLoads(history,session(1,4),0).map(r=>r.sets[0].kg),[55,51,50]);
 assert.equal(trainingPriorLoads(history,session(1,2),0)[0].sets[0].kg,51);
});
test("only absent matching-day history permits labelled cross-day suggestion",()=>{
 const h=trainingPriorLoads([day3],session(1,2),0)[0];
 assert.equal(h.sets[0].kg,40);assert.equal(h.crossDay,true);assert.equal(h.day,3);
 assert.deepEqual(trainingPriorLoads([day3],session(1,2,[exercise,exercise]),1),[]);
});
test("trial records, empty logs and current session are not selected",()=>{
 const history=[day1,{...day1,id:"trial",trial:true,finish:5,log:[{i:0,kg:90}]},{...day1,id:"empty",finish:6,log:[]}, {...day1,id:"current",finish:7,log:[{i:0,kg:100}]}];
 assert.equal(trainingPriorLoads(history,session(1,2),0)[0].sets[0].kg,50);
});
test("repeat exercises use the corresponding occurrence on the matching day",()=>{
 const h=workout("two",1,1,3,[25],[exercise,exercise],1);
 assert.equal(trainingPriorLoads([day3,h],session(1,2,[exercise,exercise]),1)[0].sets[0].kg,25);
});
