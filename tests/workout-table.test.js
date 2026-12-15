import test from "node:test";
import assert from "node:assert/strict";
import {workoutTable, exerciseFields} from "../workout-table.js";

test("column order, training blocks, supersets across pages and variable sets",()=>{
  const header=[[15,180,"ESERCIZIO"],[150,180,"Set x Rip"],[240,180,"Rec"],[300,180,"Note:"]];
  const pages=[
    [[30,150,"Giorno 1:"],...header,[15,200,"Demo A"],[150,197,"Sett. 1.2.3. 4x9"],[150,207,"Sett. 4.5.6. 4x7"],[150,217,"Sett. 7.8.9. 4x5"],[240,196,"Max 2’"],[15,260,"Demo B"],[15,275,"SS"],[150,266,"2x12 + 6"],[240,257,"60’’"]],
    [[15,130,"Demo C"],[30,230,"Giorno 2:"],[15,270,"Demo D"],[150,267,"2x6 poi 1x9"],[30,330,"Giorno 3:"],[15,370,"Demo E"],[150,367,"1x8 x lato"]]
  ];
  const rows=workoutTable(pages).split("\n").map(line=>line.split(" | "));
  assert.equal(rows.length,5);
  assert.deepEqual(exerciseFields(rows[0][3]).blocks,["9","7","5"]);
  assert.equal(rows[0][4],"120");
  assert.equal(exerciseFields(rows[1][3],rows[1][5]).pair,1);
  assert.equal(exerciseFields(rows[2][3],rows[2][5]).pair,-1);
  assert.equal(rows[2][3],"6");
  assert.deepEqual(exerciseFields(rows[3][3]).sequence,[6,6,9]);
  assert.equal(rows[4][4],"NA");
  pages[1].pop();
  assert.equal(workoutTable(pages),null);
});
