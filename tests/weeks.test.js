import test from "node:test";
import assert from "node:assert/strict";
import { currentWeek } from "../weeks.js";
test("Date di calendario e limite alla settimana 9", () => {
  const plan = { startDay: "2026-03-15", autoWeek: true };
  for (const [offset, w] of [
    [0, 1],
    [6, 1],
    [7, 2],
    [20, 3],
    [21, 4],
    [41, 6],
    [42, 7],
    [56, 9],
    [90, 9],
  ]) {
    const day = new Date(Date.parse(plan.startDay) + offset * 86400000)
      .toISOString()
      .slice(0, 10);
    assert.equal(currentWeek(plan, 3, day), w);
  }
});
test("Migrazione dei blocchi e settimana manuale", () => {
  assert.deepEqual(
    [0, 1, 2, 3].map((b) => currentWeek({}, b)),
    [1, 1, 4, 7],
  );
  assert.equal(
    currentWeek({ startDay: "2026-01-01", autoWeek: false, manualWeek: 5 }, 3),
    5,
  );
});
