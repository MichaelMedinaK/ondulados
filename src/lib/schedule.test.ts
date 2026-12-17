import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, hourFraction, layoutOverlaps, mondayOf, todayKey, totalHours, uncoveredRanges, weekDates } from "./schedule";
import { shiftSchema } from "./validations";

test("the week runs from Monday to Sunday", () => {
  // 2026-12-13 es domingo y 2026-12-14 es lunes.
  assert.equal(mondayOf("2026-12-13"), "2026-12-07");
  assert.equal(mondayOf("2026-12-14"), "2026-12-14");
  assert.deepEqual(weekDates("2026-12-28"), [
    "2026-12-28",
    "2026-12-29",
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
    "2027-01-03",
  ]);
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
});

test("today uses the business time zone", () => {
  // 01:00 UTC todavía es el día anterior en Buenos Aires.
  assert.equal(todayKey("America/Argentina/Buenos_Aires", new Date("2026-12-11T01:00:00Z")), "2026-12-10");
});

test("uncovered ranges are the opening hours no shift covers", () => {
  assert.deepEqual(uncoveredRanges([]), [{ startHour: 8, endHour: 24 }]);
  assert.deepEqual(
    uncoveredRanges([
      { startHour: 12, endHour: 18 },
      { startHour: 8, endHour: 14 },
    ]),
    [{ startHour: 18, endHour: 24 }],
  );
  assert.deepEqual(uncoveredRanges([{ startHour: 8, endHour: 24 }]), []);
});

test("shifts stay within 08:00 and 00:00 with a positive duration", () => {
  const shift = { userId: "u1", date: "2026-12-14", startHour: 16, endHour: 24 };
  assert.equal(shiftSchema.safeParse(shift).success, true);
  assert.equal(shiftSchema.safeParse({ ...shift, startHour: 7 }).success, false);
  assert.equal(shiftSchema.safeParse({ ...shift, endHour: 25 }).success, false);
  assert.equal(shiftSchema.safeParse({ ...shift, startHour: 18, endHour: 18 }).success, false);
  assert.equal(shiftSchema.safeParse({ ...shift, date: "2026-02-30" }).success, false);
});

test("overlapping shifts share lanes and sequential ones keep the full width", () => {
  const laid = layoutOverlaps([
    { id: "a", startHour: 8, endHour: 14 },
    { id: "b", startHour: 10, endHour: 16 },
    { id: "c", startHour: 14, endHour: 18 },
    { id: "d", startHour: 20, endHour: 24 },
  ]);
  const byId = Object.fromEntries(laid.map(({ item, lane, lanes }) => [item.id, { lane, lanes }]));
  assert.deepEqual(byId.a, { lane: 0, lanes: 2 });
  assert.deepEqual(byId.b, { lane: 1, lanes: 2 });
  // c arranca cuando termina a, pero b sigue activo: mismo grupo, reutiliza el carril 0.
  assert.deepEqual(byId.c, { lane: 0, lanes: 2 });
  assert.deepEqual(byId.d, { lane: 0, lanes: 1 });
});

test("hour fraction and total hours", () => {
  // 21:30 UTC son las 18:30 en Buenos Aires.
  assert.equal(hourFraction("America/Argentina/Buenos_Aires", new Date("2026-12-11T21:30:00Z")), 18.5);
  assert.equal(totalHours([{ startHour: 8, endHour: 10 }, { startHour: 18, endHour: 24 }]), 8);
});