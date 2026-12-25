import test from "node:test";
import assert from "node:assert/strict";
import {dueFor, mostPressing, todayInIndia} from "../lib/due.js";

const ey = {id: "ey", next: {opens: "2026-12-08", closes: "2027-01-17"}};
const kinds = (event, today) => dueFor(event, today).map(d => d.kind);

test("reminders follow the dates", () => {
  assert.deepEqual(kinds(ey, "2026-12-01"), ["known"]);
  assert.deepEqual(kinds(ey, "2026-12-08"), ["known", "open"]);
  assert.deepEqual(kinds(ey, "2026-12-25"), ["known"]);
  assert.deepEqual(kinds(ey, "2027-01-10"), ["known", "week"]);
  assert.deepEqual(kinds(ey, "2027-01-16"), ["known", "day"]);
  assert.deepEqual(kinds(ey, "2027-01-17"), ["known", "day"]);
  assert.deepEqual(kinds(ey, "2027-01-18"), []);
  assert.deepEqual(kinds({id: "x", next: null}, "2027-01-18"), []);
});

test("a missed day still sends the week reminder, with the same key", () => {
  const key = today => dueFor(ey, today).find(d => d.kind === "week").key;
  assert.equal(key("2027-01-10"), key("2027-01-13"));
});

test("a changed deadline counts as news", () => {
  const moved = {...ey, next: {...ey.next, closes: "2027-01-24"}};
  assert.notEqual(dueFor(ey, "2026-12-25")[0].key, dueFor(moved, "2026-12-25")[0].key);
});

test("the most pressing reminder is the one shown", () => {
  assert.equal(mostPressing(dueFor(ey, "2027-01-16")).text, "closes tomorrow, on 17 Jan 2027");
  assert.equal(mostPressing(dueFor(ey, "2027-01-17")).text, "closes today, on 17 Jan 2027");
});

test("dates from unofficial pages say so", () => {
  assert.match(dueFor({...ey, next: {...ey.next, unofficial: true}}, "2027-01-16")[1].text, /unofficial/);
});

test("the day changes at midnight in India", () => {
  assert.equal(todayInIndia(new Date("2026-12-25T18:29:00Z")), "2026-12-25");
  assert.equal(todayInIndia(new Date("2026-12-25T18:31:00Z")), "2026-12-26");
});
