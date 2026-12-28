/* What goes in Monday's email, and in a calendar. */
import test from "node:test";
import assert from "node:assert/strict";
import {toCheck, weekFor} from "../lib/week.js";
import {calendar} from "../lib/calendar.js";

const event = (id, more) => ({id, name: id.toUpperCase(), kind: "offer", lead: "A job", years: [1, 2, 3, 4], ...more});
const today = "2027-02-01";     // a Monday

test("the week has what closes and opens in ten days, the nearest first", () => {
  const {lines, usual, more} = weekFor("2", today, [event("late", {dates: [["closes", "2027-02-20"]]}), event("b", {dates: [["opens", "2027-02-09"], ["closes", "2027-03-01"]]}), event("a", {dates: [["opens", "2027-01-01"], ["closes", "2027-02-03"]], women: true}),
    event("fresh", {dates: [["opens", "2027-01-29"], ["closes", "2027-02-28"]]}), event("third", {years: [3], dates: [["closes", "2027-02-02"]]}), event("contest", {dates: [["Round 1", "2027-02-04"]]})]);
  assert.deepEqual(lines.map(l => [l.id, l.text]), [["a", "closes in 2 days, on 3 Feb 2027, for women"], ["contest", "starts in 3 days, on 4 Feb 2027"], ["b", "opens in 8 days, on 9 Feb 2027"], ["fresh", "opened on 29 Jan 2027, and closes on 28 Feb 2027"]]);
  assert.deepEqual([usual, more], [[], 0]);
});

test("a long week is cut short and says so, an empty one sends nothing", () => {
  const many = Array.from({length: 11}, (_, i) => event(`e${i}`, {dates: [["closes", `2027-02-0${1 + i % 9}`]]}));
  const week = weekFor("", today, many);
  assert.deepEqual([week.lines.length, week.more], [8, 3]);
  assert.equal(weekFor("", today, [event("x", {dates: [["closes", "2027-06-01"]]})]), null);
});

test("the first Monday of a month also says what usually opens in it", () => {
  const all = [event("fun", {kind: "experience", months: [2]}), event("job", {months: [2]}), event("ran", {months: [2], dates: [["closes", "2027-01-10"]]}), event("other", {months: [3]}), event("unsure", {months: [2], unsure: true})];
  assert.deepEqual(weekFor("1", today, all).usual.map(u => u.id), ["job", "fun"]);
  assert.equal(weekFor("1", "2027-02-08", all), null);
});

test("the report names the events to look at again, the one left longest first", () => {
  const all = [event("coming", {dates: [["closes", "2027-03-01"]], checked: "2027-01-05"}), event("just looked", {dates: [["closes", "2027-03-01"]], checked: "2027-01-20"}),
    event("usual", {months: [3], checked: "2027-01-10"}), event("never", {months: [2]}), event("not yet", {months: [4], checked: "2026-12-01"}), event("over", {months: [2], dates: [["closes", "2027-01-31"]], checked: "2027-01-30"})];
  assert.deepEqual(toCheck(today, all).map(e => [e.name, e.days]), [["NEVER", null], ["COMING", 27], ["USUAL", 22]]);
});

const lines = text => text.replace(/\r\n /g, "").split("\r\n");
test("a calendar file is one that calendars accept", () => {
  const long = event("long", {name: "Größe, a; very \\ long ₹ name ".repeat(4), dates: [["opens", "2027-02-03"], ["closes", "2027-02-28"], ["Final", "2027-03-30", "2027-04-02"]]});
  const text = calendar({name: "Mine", list: [long], chosen: true, site: "https://x.test", today});
  assert.ok(text.endsWith("END:VCALENDAR\r\n") && !/[^\r]\n/.test(text), "every line ends the way it should");
  for (const line of text.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, line);
  const all = lines(text);
  assert.ok(all.includes("DTSTART;VALUE=DATE:20270330") && all.includes("DTEND;VALUE=DATE:20270403"), "the last day counts");
  assert.ok(all.some(l => l.startsWith("SUMMARY:Größe\\, a\\; very \\\\ long ₹ name")));
  assert.deepEqual(all.filter(l => l.startsWith("UID:")), ["UID:long-opens@sidegate", "UID:long-closes@sidegate", "UID:long-final@sidegate"]);
  assert.equal(all.filter(l => l === "BEGIN:VALARM").length, 1, "only the closing date rings");
});

test("events without a date get a note on the first of their usual month", () => {
  const list = [event("a", {months: [2]}), event("b", {months: [1, 9]}), event("c", {months: [1]}), event("unsure", {months: [1], unsure: true})];
  const chosen = lines(calendar({name: "x", list, chosen: true, site: "https://x.test", today})), all = lines(calendar({name: "x", list: list.slice(1), site: "https://x.test", today}));
  assert.deepEqual(chosen.filter(l => /^(SUMMARY|DTSTART)/.test(l)), ["DTSTART;VALUE=DATE:20270201", "SUMMARY:A usually opens in February", "DTSTART;VALUE=DATE:20270901", "SUMMARY:B usually opens in September", "DTSTART;VALUE=DATE:20280101", "SUMMARY:C usually opens in January"]);
  assert.deepEqual(all.filter(l => l.startsWith("SUMMARY")), ["SUMMARY:1 event usually opens in September", "SUMMARY:1 event usually opens in January"]);
});

test("someone's own calendar leaves out what no longer matters to them", () => {
  const e = event("e", {dates: [["opens", "2027-02-03"], ["closes", "2027-02-10"], ["Final", "2027-03-01"]], picked: true}), uids = step => lines(calendar({name: "x", list: [e], progress: {e: [step, today]}, chosen: true, site: "https://x.test", today})).filter(l => l.startsWith("UID:"));
  assert.equal(uids("saved").length, 3);
  assert.deepEqual(uids("applied"), ["UID:e-final@sidegate"]);
  assert.deepEqual(uids("out"), []);
});
