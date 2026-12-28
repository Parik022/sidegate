/* Reads everything in data/ and checks it. Stops with a clear message if an event has a mistake.
   CONTRIBUTING.md explains what goes in an event file. */
import {existsSync, readFileSync, readdirSync} from "node:fs";
import assert from "node:assert/strict";
import {slug} from "../site/js/util.js";

const DATA = new URL("../data/", import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, DATA), "utf8"));

const TYPES = ["Hackathon", "Coding contest", "Quant", "Open source", "Student program", "Case or quiz"], KINDS = ["offer", "interview", "experience"], OUTCOMES = ["hired", "won", "placed", "in"];
const NEEDED = ["name", "type", "kind", "lead", "about", "who", "months"];
/* What an event may also say. Text is empty when it is left out, and a list has nothing in it. */
const TEXT = ["last", "note", "official", "team", "cost", "group"], LISTS = ["by", "backed", "dates", "before", "sources", "rounds", "prizes", "tips", "own", "learn", "people", "more"], OTHER = ["years", "women", "colleges", "picked", "unofficial", "unsure", "check"];

const sets = read("resources.json"), companies = read("companies.json");

function checkDates(where, dates) {
  for (const [what, ...days] of dates) {
    assert(what === "opens" || what === "closes" || /^[A-Z0-9]/.test(what), `${where}: a round's name starts with a capital, got "${what}"`);
    for (const d of days) assert(/^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)), `${where}: "${d}" is not a date`);
    assert(days.length && days.every((d, i) => !i || days[i - 1] <= d), `${where}: ${what} ends before it starts`);
  }
}

function readEvent(file) {
  const id = file.replace(".json", ""), given = read(`events/${file}`);
  const unknown = Object.keys(given).filter(k => ![...NEEDED, ...TEXT, ...LISTS, ...OTHER].includes(k));
  assert(!unknown.length, `${file}: unknown ${unknown}`);
  for (const key of NEEDED) assert(given[key] && (!Array.isArray(given[key]) || given[key].length), `${file}: ${key} is missing`);
  const e = {id, ...given};
  for (const key of TEXT) e[key] ??= "";
  for (const key of LISTS) e[key] ??= [];
  assert(TYPES.includes(e.type) && KINDS.includes(e.kind), `${file}: type or kind`);
  assert(e.months.every(m => m >= 0 && m <= 12), `${file}: months`);
  assert(e.by.length + e.backed.length, `${file}: say which company runs it ("by") or pays for it ("backed")`);
  for (const c of [...e.by, ...e.backed]) assert(companies[c], `${file}: "${c}" is not in companies.json`);
  checkDates(file, e.dates); checkDates(file, e.before);
  assert(e.dates.every((d, i) => !i || e.dates[i - 1][1] <= d[1]), `${file}: dates are out of order`);
  for (const k of e.learn) assert(sets[k], `${file}: learn has "${k}", which is not in resources.json`);
  for (const [, url] of JSON.stringify(given).matchAll(/"(https?:[^"]*)"/g)) assert(url.startsWith("https://") && !url.includes(" "), `${file}: ${url}`);
  for (const p of e.people) {
    const missing = ["name", "when", "got", "kind", "result", "route", "did", "story"].filter(k => !p[k]);
    assert(!missing.length && OUTCOMES.includes(p.kind), `${file}: ${p.name}'s story needs ${missing.join(", ") || "a kind"}`);
    assert(p.route.length > 2 && p.route.length < 6 && p.route.every(stop => stop.length <= 28), `${file}: ${p.name}'s route is three to five short stops`);
    p.id = `story-${p.page || slug(p.short || p.name)}`; delete p.page;
    p.hook ||= p.did[0]; p.links ||= []; p.sections ||= [["What they did", p.did]];
  }
  return e;
}

export const events = readdirSync(new URL("events/", DATA)).filter(f => f.endsWith(".json")).sort().map(readEvent);
const ids = events.flatMap(e => [e.id, ...e.people.map(p => p.id)]), twice = ids.filter((id, i) => ids.indexOf(id) !== i);
assert(!twice.length, `two pages share an address: ${twice}`);

/* Each company gets the events it runs, then the ones it pays for. */
for (const [name, logo] of Object.entries(companies)) {
  const c = companies[name] = {id: slug(name), logo};
  assert(existsSync(new URL(`../site/logos/${logo}`, import.meta.url)), `companies.json: no picture site/logos/${logo}`);
  c.events = [...events.filter(e => e.by.includes(name)), ...events.filter(e => e.backed.includes(name))].map(e => e.id);
  assert(c.events.length, `companies.json: nothing here is by ${name}`);
}

export const everything = {checked: events.map(e => e.check?.on || "").sort().at(-1), sets, companies, stopped: read("stopped.json"), events};

/* What every page loads: enough for the lists, the search, the plan and the calendar. A page about one event also carries the rest of that event. */
const LIGHT = ["id", "name", "by", "backed", "type", "kind", "lead", "about", "who", "team", "group", "women", "colleges", "years", "months", "dates", "before", "last", "picked", "unofficial", "unsure", "official", "learn"];
const filled = v => v && (!Array.isArray(v) || v.length) || v === 0;
export const light = {
  checked: everything.checked, companies,
  sets: Object.fromEntries(Object.entries(sets).map(([k, s]) => [k, {title: s.title, short: s.short, words: s.words}])),
  events: events.map(e => ({...Object.fromEntries(LIGHT.filter(k => filled(e[k])).map(k => [k, e[k]])),
    first: [e.rounds[0]?.join(". ") || "", e.tips[0] || ""], more: e.more.length,
    people: e.people.map(({id, name, short, when, got, kind, result, route, hook}) => ({id, name, short, when, got, kind, result, route, hook}))})),
};
/* For the server: only what the emails and the calendar need. `story` is the one a weekly email points to: [address, who, what came of it],
   and `checked` is the day somebody last looked at the official page. */
const story = e => e.people[0] && [e.people[0].id, e.people[0].team || e.people[0].name, e.people[0].result];
export const forServer = events.map(e => ({...e, story: story(e), checked: e.check?.on})).map(e => Object.fromEntries(["id", "name", "type", "kind", "lead", "years", "women", "colleges", "months", "dates", "last", "picked", "unofficial", "unsure", "story", "checked", "official"].filter(k => filled(e[k])).map(k => [k, e[k]])));
