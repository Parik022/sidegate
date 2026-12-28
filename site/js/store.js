/* The events you follow and how far you got with each, like {"honda-sozo": {step: "applied", on: "2026-12-29"}}.
   This is kept in the browser, and also in the account of anyone who is signed in (account.js). */
import {read, write} from "./util.js";
import {today} from "./dates.js";
import {eventOf} from "./events.js";

/* [step, its name, what the button to reach it says] */
export const STEPS = [
  ["saved", "Saved", "Save"],
  ["applied", "Applied", "I applied"],
  ["next", "Next round", "I got to the next round"],
  ["in", "Got in", "I got in"],
  ["out", "Not this time", "Not this time"],
];
export const stepName = step => STEPS.find(s => s[0] === step)?.[1] || "";

const load = () => {
  const kept = read("localStorage", "my-events", null);
  if (kept) return Object.fromEntries(Object.entries(kept).filter(([, x]) => stepName(x?.step)));
  /* Before December 2026 only a list of saved events was kept. */
  return Object.fromEntries(read("localStorage", "saved-events", []).map(id => [id, {step: "saved", on: today}]));
};
/* account: null until someone is signed in. accounts: null until the server has said whether accounts work. */
export const my = {events: load(), year: read("localStorage", "year", ""), account: null, accounts: null};

const listeners = new Set();
export const whenChanged = fn => listeners.add(fn);
/* by: "you" pressed something, "account" the server answered, "elsewhere" another tab did it. */
export const tell = (by, id = null) => listeners.forEach(fn => fn(id, by));
const changed = (id, by) => { write("localStorage", "my-events", my.events); tell(by, id); };

export const stepOf = id => my.events[id]?.step || "";
export const followed = () => Object.keys(my.events).filter(eventOf);
/* No step means: stop following. */
export function setStep(id, step, by = "you") {
  if (step) my.events[id] = {step, on: today}; else delete my.events[id];
  changed(id, by);
}
export function setAll(events, by = "account") { my.events = events; changed(null, by); }
export function setYear(year) { my.year = year; write("localStorage", "year", year); }
/* Another tab changed something, or the page came back from the browser's memory. */
export function reload() { my.events = load(); my.year = read("localStorage", "year", ""); tell("elsewhere"); }
