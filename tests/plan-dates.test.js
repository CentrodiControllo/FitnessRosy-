import test from "node:test";
import assert from "node:assert/strict";
import {validReleaseDate,detectReleaseDate,formatReleaseDate} from "../plan-dates.js";
import {trainingPriorLoads,proposedLoad} from "../loads.js";
test("recognizes explicitly marked release, not birth date",()=>{
 assert.equal(detectReleaseDate("Data di nascita: 12/01/1980\nData di rilascio: 8/12/2026"),"2026-12-08");
 assert.equal(detectReleaseDate("Dieta del 9 dicembre 2026"),"2026-12-09");
 assert.equal(detectReleaseDate("Data: 2026-12-10"),"2026-12-10");
 assert.equal(detectReleaseDate("Data: 2026-12-10\nData nascita: 01/01/1981"),"");
 assert.equal(detectReleaseDate("Data di rilascio: 31/02/2026"),"");
 assert.equal(detectReleaseDate("Data di rilascio: 10/12/2026\nData emissione: 11/12/2026"),"");
 assert.equal(detectReleaseDate("Data di nascita: 10/12/1986"),"");
 assert.equal(validReleaseDate("2026-02-29"),"");
 assert.equal(formatReleaseDate("2026-12-10"),"10/12/2026");
});
const session={day:3,version:2,items:[{name:"Panca"}]};
const old={day:1,version:1,finish:1,items:[{name:"Panca"}],log:[{i:0,kg:35},{i:0,kg:40}]};
test("moves historical weights with exercise to another day",()=>{
 const r=trainingPriorLoads([old],session,0)[0];
 assert.equal(r.day,1);assert.equal(r.crossDay,true);
 assert.equal(proposedLoad(undefined,[],r.sets),35);
 assert.equal(proposedLoad(undefined,[{kg:35}],r.sets),40);
});
test("prefer current day in current plan; don't match uncertain duplicates",()=>{
 const same={...old,day:3,version:2,finish:2,log:[{i:0,kg:50}]};
 assert.equal(trainingPriorLoads([same,{...old,finish:3}],session,0)[0].sets[0].kg,50);
 assert.equal(trainingPriorLoads([old],{...session,items:[{name:"Panca"},{name:"Panca"}]},0).length,0);
 assert.equal(trainingPriorLoads([{...old,items:[{name:"Panca"},{name:"Panca"}]}],session,0).length,0);
 assert.equal(trainingPriorLoads([{...old,trial:true}],session,0).length,0);
 assert.equal(trainingPriorLoads([old],{...session,items:[{name:"Panca inclinata"}]},0).length,0);
});
