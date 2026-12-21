import test from "node:test";
import assert from "node:assert/strict";
import {correctSet} from "../set-correction.js";
import {fresh,reconcile,Ambiguous} from "../reconciliation.js";
const set=(i,kg,time)=>({i,kg,time,rep:"8",target:"8"});
function sample(){const d=fresh();d.plans[0].push({id:1,pdf:""});d.session={id:"test",version:1,start:10,day:1,items:[{name:"Calf",count:3},{name:"Adductor",count:3}],log:[set(1,0,20),set(0,30,30),set(0,30,40),set(0,30,50)],focus:1,end:100,paused:30};return d;}
test("Remove phantom Adductor set while preserving Calf and its rest",()=>{const {session:s}=sample();const old=s.log.slice(1);correctSet(s,1,s.log[0],{remove:true});assert.deepEqual(s.log,old);assert.equal(s.focus,1);assert.equal(s.end,100);assert.equal(s.paused,30);});
test("Edit only selected set, preserve original time and target",()=>{const {session:s}=sample();const old=s.log.slice(1);correctSet(s,1,s.log[0],{kg:"12.5",rep:"9"});assert.deepEqual(s.log[0],{...set(1,12.5,20),rep:"9",manualWeight:true});assert.deepEqual(s.log.slice(1),old);});
test("Removing the latest recorded set cancels only its recovery",()=>{const {session:s}=sample();correctSet(s,0,s.log.at(-1),{remove:true});assert.equal(s.end,0);assert.equal(s.paused,undefined);assert.equal(s.log.length,3);});
test("Reject incorrect exercise, stale identity and invalid fields",()=>{const {session:s}=sample();const entry=s.log[0];for(const change of [{kg:"",rep:"8"},{kg:-1,rep:"8"},{kg:2,rep:"1.5"}])assert.throws(()=>correctSet(s,1,entry,change));assert.throws(()=>correctSet(s,0,entry,{remove:true}));assert.throws(()=>correctSet(s,1,{...entry},{remove:true}));assert.equal(s.log.length,4);});
test("Sync preserves deletion when another device edits an unrelated field",()=>{const b=sample(),l=structuredClone(b),r=structuredClone(b);correctSet(l.session,1,l.session.log[0],{remove:true});r.nickname="New";const m=reconcile(b,l,r);assert.equal(m.nickname,"New");assert.deepEqual(m.session.log,l.session.log);});
test("Concurrent edit of the same deleted set raises conflict instead of resurrecting it",()=>{const b=sample(),l=structuredClone(b),r=structuredClone(b);correctSet(l.session,1,l.session.log[0],{remove:true});correctSet(r.session,1,r.session.log[0],{kg:15,rep:8});assert.throws(()=>reconcile(b,l,r),Ambiguous);});
