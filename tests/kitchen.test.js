import test from "node:test";
import assert from "node:assert/strict";
import { generateMenu, shopping, mealValues, preparation } from "../kitchen.js";
const rice = { name: "Riso", qty: 80, unit: "g", state: "crudo" };
const oil = { ...rice, name: "Olio", qty: 5 };
const pasta = { ...rice, name: "Pasta" };
const normal = { Pranzo: [[[[rice, oil]]], [[pasta]]] };
const plan = { normal, special: { ...normal, Cena: [] } };
test("Gruppi indivisibili, alternative, dispensa ed esclusioni", () => {
  const rows = generateMenu(plan);
  assert.equal(rows[0].variantCount, 2);
  assert.deepEqual(
    rows.map((x) => x.name),
    ["Riso", "Olio"],
  );
  assert.match(preparation(rows).steps, /olio/);
  assert.equal(generateMenu(plan, { cycle: 1 })[0].name, "Pasta");
  assert.throws(() => generateMenu(plan, { pantry: ["Riso"] }));
  assert.equal(generateMenu(plan, { excluded: ["olio"] })[0].name, "Pasta");
});
test("Pasto libero scambiato e quantità per stato", () => {
  const rows = generateMenu(plan, { days: 3, free: 2, swap: true });
  assert.equal(rows.find((x) => x.free).meal, "Pranzo");
  assert.deepEqual(
    [...shopping([...rows, { ...rice, state: "cotto" }]).values()].map(
      (x) => x.qty,
    ),
    [160, 10, 80, 80],
  );
});
test("Etichetta proporzionata, nessun totale parziale", () => {
  const labels = {
    [JSON.stringify(["Riso", "g", "crudo"])]: {
      base: 100,
      values: [350, 8, 78, 1],
    },
  };
  assert.deepEqual(mealValues([rice], labels).values, [280, 6.4, 62.4, 0.8]);
  assert.deepEqual(mealValues([rice, oil], labels), { missing: ["Olio"] });
});
