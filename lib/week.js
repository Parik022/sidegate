/* What goes in Monday's email. No database or email in here, so it is easy to test. */
import events from "./events.js";
import {MONTHS, day, daysBetween, find, inDays, roundsOf} from "./due.js";

const AHEAD = 10, MOST = 8;
const fits = (e, year) => !year || !e.years?.length || e.years.includes(+year);
const forWho = e => e.women ? ", for women" : e.colleges ? ", for some colleges" : "";

/* The next thing that matters about an event in the coming days: [the day, what to say], or nothing. */
function soon(e, today) {
  const opens = find(e, "opens"), closes = find(e, "closes"), first = roundsOf(e)[0]?.[1], within = iso => iso && iso >= today && daysBetween(today, iso) <= AHEAD;
  if (within(closes)) return [closes, `closes ${inDays(daysBetween(today, closes))}, on ${day(closes)}`];
  if (within(opens)) return [opens, `opens ${inDays(daysBetween(today, opens))}, on ${day(opens)}`];
  if (opens < today && daysBetween(opens, today) <= 7 && closes > today) return [closes, `opened on ${day(opens)}, and closes on ${day(closes)}`];
  if (!opens && !closes && within(first)) return [first, `starts ${inDays(daysBetween(today, first))}, on ${day(first)}`];
  return null;
}

/* year: "1" to "4", or "" for any. Gives {lines, usual, story}, or nothing if there is nothing to say. */
export function weekFor(year, today, all = events) {
  const mine = all.filter(e => fits(e, year)), ahead = mine.map(e => ({e, at: soon(e, today)})).filter(x => x.at).sort((a, b) => a.at[0].localeCompare(b.at[0]));
  const lines = ahead.slice(0, MOST).map(({e, at}) => ({id: e.id, name: e.name, text: `${at[1]}${forWho(e)}`, lead: e.lead}));
  /* In the first week of a month: what usually opens in it and has no date yet. */
  const month = +today.slice(5, 7), worth = {offer: 0, interview: 1};
  const usual = +today.slice(8) > 7 ? [] : mine.filter(e => e.months?.includes(month) && !e.unsure && !e.dates?.some(d => daysBetween(d[1], today) < 120))
    .sort((a, b) => (worth[a.kind] ?? 2) - (worth[b.kind] ?? 2)).slice(0, 6).map(e => ({id: e.id, name: e.name}));
  if (!lines.length && !usual.length) return null;
  const told = [...ahead.map(x => x.e), ...mine.filter(e => usual.some(u => u.id === e.id))].filter(e => e.story);
  /* Another one each week, so that nobody gets the same story twice in a row. */
  const story = told.length ? told[Math.floor(Date.parse(today) / 6048e5) % told.length] : null;
  return {lines, usual, more: ahead.length - lines.length, month: MONTHS[month - 1], story: story && {id: story.story[0], name: story.story[1], text: story.story[2]}};
}

/* For whoever keeps the site right: the events that may have news. Either a date is coming and nobody has looked for three weeks,
   or it usually opens this month or the next, has no date, and nobody has looked for ten days. The one left longest comes first.
   days is null for an event nobody could check, which mostly means that we know of no official page. */
export function toCheck(today, all = events) {
  const month = +today.slice(5, 7), soon = [month, month % 12 + 1], age = e => e.checked ? daysBetween(e.checked, today) : Infinity;
  const coming = e => e.dates?.some(([, first, last = first]) => last >= today);
  return all.filter(e => coming(e) ? age(e) > 21 : age(e) > 10 && soon.some(m => e.months?.includes(m)))
    .sort((a, b) => (a.checked || "").localeCompare(b.checked || "")).map(e => ({name: e.name, official: e.official || "", days: e.checked ? age(e) : null}));
}
