import test from "node:test";
import assert from "node:assert/strict";
import {dueFor, mostPressing, nextFor, standing, todayInIndia} from "../lib/due.js";

const ey = {id: "ey", name: "EY", months: [12], dates: [["opens", "2026-12-08"], ["closes", "2027-01-17"]]};
const infy = {id: "infy", name: "Infy", months: [2], last: "opened 6 Feb 2026"};
const kinds = (event, today) => dueFor(event, today).map(d => d.kind);

test("reminders follow the dates", () => {
  assert.deepEqual(kinds(ey, "2026-12-01"), ["known", "known"]);
  assert.deepEqual(kinds(ey, "2026-12-08"), ["known", "known", "open"]);
  assert.deepEqual(kinds(ey, "2026-12-25"), ["known"]);
  assert.deepEqual(kinds(ey, "2027-01-10"), ["known", "week"]);
  assert.deepEqual(kinds(ey, "2027-01-16"), ["known", "day"]);
  assert.deepEqual(kinds(ey, "2027-01-17"), ["known", "day"]);
  assert.deepEqual(kinds(ey, "2027-01-18"), []);
  assert.deepEqual(kinds({id: "x"}, "2027-01-18"), []);
});

test("an event with no date gets one reminder, when its usual month begins", () => {
  assert.deepEqual(kinds(infy, "2027-01-31"), []);
  assert.deepEqual(kinds(infy, "2027-02-01"), ["month"]);
  assert.equal(dueFor(infy, "2027-02-01")[0].key, dueFor(infy, "2027-02-03")[0].key);
  assert.deepEqual(kinds(infy, "2027-02-04"), []);
  assert.match(dueFor(infy, "2027-02-01")[0].text, /usually opens in February, but no date is announced yet \(last time: opened 6 Feb 2026\)/);
  assert.deepEqual(kinds({...infy, unsure: true}, "2027-02-01"), []);
  assert.deepEqual(kinds({...infy, dates: [["closes", "2027-01-20"]]}, "2027-02-01"), [], "it has only just run");
  assert.deepEqual(kinds(ey, "2027-12-01"), ["month"], "the next year");
});

test("the first round counts, later ones don't", () => {
  const contest = {...infy, dates: [["closes", "2027-01-15"], ["Spark", "2027-01-17"], ["Nova", "2027-03-01"]]};
  assert.deepEqual(kinds(contest, "2027-01-16"), ["known", "day"]);
  assert.deepEqual(kinds(contest, "2027-02-28"), []);
  assert.deepEqual(kinds({...contest, picked: true}, "2027-01-16"), []);
});

test("an event that is open and gives no closing date gets one reminder", () => {
  const visit = {...infy, picked: true, dates: [["opens", "2026-12-17"], ["Program", "2027-04-04", "2027-04-06"]]};
  assert.deepEqual(kinds(visit, "2026-12-16"), ["known"]);
  assert.deepEqual(kinds(visit, "2026-12-28"), ["open"]);
  assert.deepEqual(dueFor(visit, "2026-12-18"), dueFor(visit, "2027-02-01"), "the same key every day, so it is sent once");
  assert.deepEqual(kinds(visit, "2027-04-01"), ["open"]);
  assert.deepEqual(kinds(visit, "2027-04-05"), []);
  assert.deepEqual(kinds({...visit, picked: false}, "2027-04-01"), ["open", "known", "week"]);
  assert.equal(standing(visit, "2026-12-28"), "is open now, and gives no closing date");
});

test("a missed day still sends the week reminder, with the same key", () => {
  const key = today => dueFor(ey, today).find(d => d.kind === "week").key;
  assert.equal(key("2027-01-10"), key("2027-01-13"));
});

test("a changed deadline counts as news, and an unchanged one doesn't", () => {
  const known = (event, today) => dueFor(event, today).filter(d => d.kind === "known").map(d => d.key);
  const moved = {...ey, dates: [["opens", "2026-12-08"], ["closes", "2027-01-24"]]};
  assert.deepEqual(known(ey, "2026-12-01").filter(k => !known(moved, "2026-12-01").includes(k)), ["known closes 2027-01-17"]);
});

test("the most pressing reminder is the one shown", () => {
  assert.equal(mostPressing(dueFor(ey, "2027-01-16")).text, "closes tomorrow, on 17 Jan 2027");
  assert.equal(mostPressing(dueFor(ey, "2027-01-17")).text, "closes today, on 17 Jan 2027");
  assert.equal(mostPressing(dueFor(ey, "2026-12-01")).text, "has new dates: opens 8 Dec 2026, closes 17 Jan 2027");
  assert.equal(mostPressing(dueFor(ey, "2026-12-25")).text, "has a new date: closes 17 Jan 2027");
});

test("dates from unofficial pages say so", () => {
  for (const d of dueFor({...ey, unofficial: true}, "2027-01-16")) assert.match(d.text, /unofficial/);
});

test("the next email is found by looking ahead", () => {
  assert.deepEqual(nextFor(ey, "2026-12-25"), {id: "ey", name: "EY", on: "2027-01-10", text: "closes in 7 days, on 17 Jan 2027"});
  assert.equal(nextFor(ey, "2027-01-11", new Set(["week closes 2027-01-17"])).on, "2027-01-16");
  assert.equal(nextFor(infy, "2026-12-25").on, "2027-02-01");
  assert.equal(nextFor({id: "x", name: "X"}, "2026-12-25"), null);
});

test("where an event stands is said in a few words", () => {
  assert.equal(standing(ey, "2026-12-25"), "closes 17 Jan 2027");
  assert.equal(standing({months: [2, 8]}, "2026-12-25"), "usually opens in February, no date announced yet");
  assert.equal(standing({months: [2, 8]}, "2026-05-25"), "usually opens in August, no date announced yet");
  assert.equal(standing({months: [0]}, "2026-12-25"), "is open all year");
});

test("the day changes at midnight in India", () => {
  assert.equal(todayInIndia(new Date("2026-12-25T18:29:00Z")), "2026-12-25");
  assert.equal(todayInIndia(new Date("2026-12-25T18:31:00Z")), "2026-12-26");
});

test("how far someone got decides what they hear about", () => {
  const e = {...ey, dates: [...ey.dates, ["Prototype", "2027-01-20"], ["Finale", "2027-03-15"]]}, on = "2026-12-20";
  const said = (step, today) => dueFor(e, today, [step, on]).filter(d => d.kind !== "known").map(d => d.text);
  assert.deepEqual(said("saved", "2027-01-16"), ["closes tomorrow, on 17 Jan 2027", "starts in 4 days, on 20 Jan 2027"]);
  assert.deepEqual(said("applied", "2027-01-16"), ["has its next date in 4 days, on 20 Jan 2027: Prototype"]);
  assert.deepEqual(said("next", "2027-03-14"), ["has its next date tomorrow, on 15 Mar 2027: Finale"]);
  for (const step of ["in", "out"]) assert.deepEqual(dueFor(e, "2027-01-16", [step, on]), []);
  assert.deepEqual(dueFor({...e, picked: true}, "2027-01-16", ["applied", on]), [], "only people who were picked go on");
  assert.equal(standing(e, "2027-01-16", ["applied", on]), 'is marked "Applied", and has its next date on 20 Jan 2027: Prototype');
});

test("when an event opens again, everyone but those who got in starts over", () => {
  const next = {...ey, dates: [["opens", "2027-12-08"], ["closes", "2028-01-17"]]}, on = "2026-12-20";
  for (const step of ["applied", "next", "out"]) assert.deepEqual(dueFor(next, "2027-12-08", [step, on]).map(d => d.kind), ["known", "known", "open"], step);
  assert.deepEqual(dueFor(next, "2027-12-08", ["in", on]), []);
  assert.deepEqual(dueFor(infy, "2027-02-01", ["out", "2026-02-20"]).map(d => d.kind), ["month"], "no date yet, but a year has gone by");
  assert.deepEqual(dueFor(infy, "2027-02-01", ["out", "2027-01-20"]), []);
});
