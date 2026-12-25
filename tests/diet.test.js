import test from "node:test";
import assert from "node:assert/strict";
import { parseDiet, linesOf } from "../diet.js";
const text = `Colazione:
• Latte 100g
OPPURE
• Yogurt 150g
Spuntino 1:
• Kiwi 90g OPPURE Pera 110g
Pranzo:
• Petto di pollo 120g OPPURE 1 uovo + albume 60g *vedi alternative in tabella
• Pasta 90g (ALTERNATIVE: PANE 130G OPPUREPATATE 310G)
Spuntino 2:
• Mela 160g
Cena:
• Petto di pollo 120g *vedi alternative del pranzo
Spuntino 3:
• Pane 35g OPPURE Frutto 20
*ALTERNATIVE AI 120G DI POLLO:
CATEGORIA ALIMENTO Grammi
PESCE Orata 125
Piano alimentare con pasto libero:
Colazione:
• Come gli altri giorni
Spuntino 1:
• Come gli altri giorni
Pranzo:
• Pane 85g
Spuntino 2:
• Latte 140g
Cena: pasto libero`;
test("preserves complete meals, linked ingredients, table alternatives and free day", () => {
  const { normal, special, warnings } = parseDiet(text);
  assert.equal(normal.Colazione.length, 2);
  assert.equal(normal["Spuntino 1"][0][0].length, 2);
  assert.equal(normal.Pranzo[0][0][2].qty, 125);
  assert.equal(normal.Pranzo[0][0][1][1].qty, 60);
  assert.equal(normal.Pranzo[0][1][2].qty, 310);
  assert.deepEqual(normal.Cena[0][0], normal.Pranzo[0][0]);
  assert.deepEqual(special.Cena, []);
  assert.deepEqual(warnings, ["Frutto 20"]);
  assert.throws(() => parseDiet(text.replace("Latte 100g", "Latte")));
});
test("rebuilds split PDF lines in reading order", () => {
  assert.deepEqual(
    linesOf([
      [22, 5, "te", 5],
      [5, 5, "Lat", 17],
      [5, 25, "Kiwi", 15],
    ]),
    ["Latte", "Kiwi"],
  );
});

test("recognizes the revised protein table, optional headings and no mandatory third snack", () => {
  const revised = `VERDURE: Note del piano
Colazione:
• Latte 100g
• Cereali 30g o snack da massimo 200kcal es. 1 esempio o 2 esempi
Spuntino 1:
• Confettura q.b. OPPURE Mela 80g
Pranzo:
• Petto di pollo 100g OPPURE Legumi 90g (peso da cotti o in scatola) *vedi altre alternative
Spuntino 2:
• Yogurt 120g
Cena:
• Petto di pollo 100g OPPURE Vedi le alternative del pranzo o in tabella
*Alternative a 100g di petto di pollo
CATEGORIA ALIMENTO Grammi
PESCE Orata 125
Piano alimentare con pasto libero o pizza a cena
Colazione:
• Come gli altri giorni
Spuntino 1 (opzionale)
• Come gli altri giorni
Pranzo:
• Petto di pollo 100g OPPURE *vedi le alternative degli altri giorni
Spuntino 2 (opzionale) :
• Come gli altri giorni
Cena: pasto libero
Di seguito ti riporto delle utili informazioni`;
  const plan = parseDiet(revised);
  assert.equal(Object.keys(plan.normal).length, 5);
  assert.deepEqual(plan.normal.Cena[0][0], plan.normal.Pranzo[0][0]);
  assert.deepEqual(plan.special.Pranzo[0][0], plan.normal.Pranzo[0][0]);
  assert.equal(plan.normal.Pranzo[0][0][1].state, "peso da cotti o in scatola");
  assert.equal(plan.normal.Colazione[0][1].length, 2);
  assert.match(plan.normal.Colazione[0][1][1].name, /massimo 200kcal.*esempio/);
  assert.deepEqual(plan.warnings, ["Confettura q.b."]);
  assert.match(plan.info, /Spuntino 1 \(opzionale\)/);
  assert.deepEqual(plan.special.Cena, []);
});
