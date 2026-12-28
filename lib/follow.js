/* The events someone follows, and how far they got with each: {"honda-sozo": ["applied", "2026-12-29"]}. */
import events from "./events.js";
import {dueFor, todayInIndia} from "./due.js";

/* From the first step to the last. "in" and "out" are both the end. */
const STEPS = ["saved", "applied", "next", "out", "in"];
const isDay = on => /^\d{4}-\d\d-\d\d$/.test(on) && !Number.isNaN(Date.parse(on)) && on <= todayInIndia();

/* Takes what a browser sent and keeps only what makes sense. An open page from before there were steps sends a list of names. */
export function known(given, before = {}) {
  if (Array.isArray(given)) given = Object.fromEntries(given.map(id => [id, before[id] || ["saved"]]));
  if (!given || typeof given !== "object") return {};
  return Object.fromEntries(events.filter(e => Object.hasOwn(given, e.id)).map(({id}) => {
    const [step, on] = Array.isArray(given[id]) ? given[id] : [];
    return [id, [STEPS.includes(step) ? step : "saved", isDay(on) ? on : todayInIndia()]];
  }));
}
/* A row of people or devices. Accounts from before there were steps only have the names. */
export const followedBy = row => Object.fromEntries((row.events || []).map(id => [id, row.progress?.[id] || ["saved", todayInIndia()]]));

/* Two lists for one person, from two browsers. The step further along wins. */
export function joined(a, b) {
  const all = {...a};
  for (const [id, x] of Object.entries(b)) if (!all[id] || STEPS.indexOf(x[0]) > STEPS.indexOf(all[id][0])) all[id] = x;
  return all;
}
const changedIn = (before, after) => Object.keys(after).filter(id => before[id]?.[0] !== after[id][0]);

/* People can already see today's dates on the site, so only later changes to them count as news. */
function seenNow(before, after) {
  return changedIn(before, after).flatMap(id => dueFor(events.find(e => e.id === id), todayInIndia(), after[id]).filter(d => d.kind === "known" || d.kind === "month").map(d => [id, d.key]));
}
export async function setFollowed(client, person, before, after) {
  await client.query("update people set events = $2, progress = $3 where id = $1", [person, Object.keys(after), after]);
  for (const [id, key] of seenNow(before, after)) {
    await client.query("insert into sent (person, event, key) values ($1, $2, $3) on conflict do nothing", [person, id, key]);
    await client.query("insert into pushed (device, event, key) select endpoint, $2, $3 from devices where person = $1 on conflict do nothing", [person, id, key]);
  }
}
export async function seenOnDevice(client, device, before, after) {
  for (const [id, key] of seenNow(before, after)) await client.query("insert into pushed (device, event, key) values ($1, $2, $3) on conflict do nothing", [device, id, key]);
}
