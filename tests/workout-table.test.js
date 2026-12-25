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

test("una o più giornate, anche su pagine separate", () => {
  const page = label => [[15,35,label],[15,60,"Esercizio"],[150,60,"Set x Rip"],
    [240,60,"Rec"],[300,60,"Note"],[15,90,"Squat"],[150,90,"2x8"],[240,90,"45s"]];
  for (let n=1;n<=7;n++) {
    const pages = Array.from({length:n}, (_,i) => page("Giorno "+(i+1)));
    assert.deepEqual(workoutTable(pages).split("\n").map(line=>Number(line.split("|")[0])),
      pages.map((_,i)=>i+1));
  }
  assert.match(workoutTable([page("Seduta B - Gambe")]),/^2 \|/);
  assert.equal(workoutTable([page("Giorno 8")]),null);
  assert.equal(workoutTable([page("Giorno 1"),[[15,30,"Giorno 2"]]]),null);
});

test("imports composed sets as complete blocks without changing the source target", () => {
  const page = [
    [20, 40, "Giorno 1:"], [15, 60, "Esercizio"], [150, 60, "Set x Rip"], [240, 60, "Rec"], [300, 60, "Note:"],
    [15, 90, "Demo cluster"], [150, 87, "2x (5x5)"], [240, 87, "Max 3’"], [300, 87, "Recuperi interni come da PDF."],
    [15, 140, "Demo A"], [15, 155, "SS"], [150, 146, "4x8"], [240, 137, "90’’"]
  ];
  const next = [[400, 10, "16 dicembre 2026"], [15, 35, "Demo B"], [300, 35, "Note del secondo esercizio"]];
  const rows = workoutTable([page, next]).split("\n").map(line => line.split(" | "));
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0].slice(0, 5), ["1", "Demo cluster", "2", "5×5", "180"]);
  assert.match(rows[0][5], /blocco completo/);
  assert.equal(rows[1][4], "NA");
  assert.equal(rows[2][4], "90");
  assert.doesNotMatch(rows[2][5], /dicembre 2026/);
  assert.equal(exerciseFields(rows[2][3], rows[2][5]).pair, -1);
  assert.equal(workoutTable([page.map(row => row[2] === "2x (5x5)" ? [row[0], row[1], "0x(5x5)"] : row), next]), null);
});
