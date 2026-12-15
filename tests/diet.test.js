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
