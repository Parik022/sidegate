/* What the search box and the lists find. */
import test from "node:test";
import assert from "node:assert/strict";

const event = (name, more) => ({id: name, name, by: [], backed: [], type: "Hackathon", kind: "offer", lead: "", about: "", who: "", months: [3], dates: [], before: [], learn: [], people: [], ...more});
globalThis.DATA = {companies: {}, sets: {dsa: {title: "Coding contests", short: "Coding contests", words: "dsa dp"}}, events: [
  event("Google Summer of Code", {by: ["Google"], type: "Open source", about: "Work on open source with a mentor."}),
  event("JPMorgan Code for Good (India)", {by: ["JPMorgan"], learn: ["dsa"], lead: "Internship and job offers"}),
  event("Goldman Sachs India Hackathon", {by: ["Goldman Sachs"], years: [3, 4]}),
  event("Google Girl Hackathon", {by: ["Google"], women: true, kind: "interview", learn: ["dsa"]}),
  event("L'Oréal Brandstorm", {by: ["L'Oréal"], type: "Case or quiz", kind: "experience", months: [1], years: [1, 2]}),
]};
const {eventWords, fit} = await import("../site/js/find.js");
const find = typed => DATA.events.map(e => [fit(eventWords(e), typed), e.name]).filter(([n]) => n).sort(([a], [b]) => b - a).map(([, name]) => name.split(" ")[1]);

test("names are found the way people type them", () => {
  assert.deepEqual(find("jp morgan"), ["Code"]);
  assert.deepEqual(find("LOREAL"), ["Brandstorm"]);
  assert.deepEqual(find("l'oreal"), ["Brandstorm"]);
  assert.deepEqual(find("summer code"), ["Summer"]);
  assert.deepEqual(find("goog"), ["Summer", "Girl"]);
  assert.deepEqual(find("xyzzy"), []);
  assert.deepEqual(find("!?"), []);
});

test("initials find an event, but not when they only sit inside others", () => {
  assert.deepEqual(find("gsoc"), ["Summer"]);
  assert.deepEqual(find("CFG"), ["Code"]);
  assert.deepEqual(find("ggh"), ["Girl"]);
  assert.deepEqual(find("sih"), []);
});

test("so do years, months, subjects and what it leads to", () => {
  assert.deepEqual(find("hackathons for women"), ["Girl"]);
  assert.deepEqual(find("2nd year"), ["Summer", "Code", "Girl", "Brandstorm"]);
  assert.deepEqual(find("january"), ["Brandstorm"]);
  assert.deepEqual(find("dsa"), ["Code", "Girl"]);
  assert.deepEqual(find("internships"), ["Summer", "Code", "Sachs"]);
  assert.deepEqual(find("mentor"), ["Summer"]);
});
