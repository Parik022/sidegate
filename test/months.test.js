/* Which months an event is listed under, and what its calendar leaf and its date say there. */
import test, {mock} from "node:test";
import assert from "node:assert/strict";

mock.timers.enable({apis: ["Date"], now: new Date("2026-12-29T06:00:00Z")});
const event = (name, more) => ({id: name, name, by: [], backed: [], type: "Hackathon", kind: "offer", lead: "", about: "", who: "", dates: [], before: [], learn: [], people: [], ...more});
globalThis.DATA = {companies: {}, sets: {}, events: [
  event("Three a year", {months: [9, 10, 12], before: [["Winter round", "2026-12-17", "2026-12-20"]], last: "17 to 20 Dec 2026"}),
  event("Twice a year", {months: [2, 8], dates: [["opens", "2027-02-03"], ["closes", "2027-02-16"]], last: "3 to 18 Aug 2026"}),
  event("Every December", {months: [12], before: [["closes", "2026-12-10"]], last: "Closed 10 Dec 2026"}),
]};
const {dateParts, monthsOf} = await import("../site/js/events.js"), {tearOff} = await import("../site/js/parts.js");
const [three, twice, december] = DATA.events, leaf = (e, month) => tearOff(e, "", month).replace(/<[^>]+>/g, " ").trim().split(/\s+/);

test("a round that ended this month isn't expected again this month", () => {
  assert.deepEqual(monthsOf(three), [9, 10]);
  assert.equal(dateParts(december)[0], "Expected December 2027");
  assert.deepEqual(dateParts(december)[2], ["Last time: closed 10 Dec 2026"]);
});
test("the leaf shows the month the event is listed under", () => {
  assert.deepEqual(monthsOf(twice), [2, 8]);
  assert.deepEqual(leaf(twice), ["Feb", "3"]);
  assert.deepEqual(leaf(twice, 8), ["Likely", "Aug"]);
  assert.equal(dateParts(twice, 8)[0], "Expected August 2027");
  assert.deepEqual(leaf(three, 10), ["Likely", "Oct"]);
});
