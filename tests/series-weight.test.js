import test from "node:test";
import assert from "node:assert/strict";
import {proposedLoad} from "../loads.js";
const a=(kg,manualWeight=false)=>({kg,manualWeight});
test("first explicit load becomes the default even when old sets contained zero",()=>{
 const past=[{kg:30},{kg:0},{kg:0}];
 assert.equal(proposedLoad(42.5,[],past),42.5);
 assert.equal(proposedLoad(undefined,[a(42.5,true)],past),42.5);
 assert.equal(proposedLoad(undefined,[a(30,true)],past),30);
});
test("changing a later set keeps all completed weights and carries the changed weight forward",()=>{
 const done=[a(42.5,true),a(35,true)];
 assert.equal(proposedLoad(undefined,done,[a(42.5),a(42.5),a(42.5)]),35);
 assert.deepEqual(done.map(s=>s.kg),[42.5,35]);
 assert.equal(proposedLoad(0,done,[]),0);
 assert.equal(proposedLoad(undefined,[...done,a(0,true)],[]),0);
});
test("next workout remembers each recorded load if the user does not override",()=>{
 const past=[a(42.5,true),a(35,true),a(35,false),a(0,true)];
 assert.equal(proposedLoad(undefined,[],past),42.5);
 assert.equal(proposedLoad(undefined,[a(42.5)],past),35);
 assert.equal(proposedLoad(undefined,[a(42.5),a(35),a(35)],past),0);
 assert.equal(proposedLoad(undefined,[a(42.5,true)],past),42.5);
});
test("legacy zero does not reset a positive current load; all-zero exercise stays zero",()=>{
 assert.equal(proposedLoad(undefined,[a(30)],[{kg:30},{kg:0}]),30);
 assert.equal(proposedLoad(undefined,[a(0)],[{kg:0},{kg:0}]),0);
 assert.equal(proposedLoad(NaN,[a(25)],[]),25);
 assert.equal(proposedLoad(-1,[],[]),0);
});
