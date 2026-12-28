/* The events and stories, and what can be worked out from them. `DATA` comes from the build (build/data.mjs). */
import {MONTHS, cap, esc} from "./util.js";
import {calendar, day, daysTo, inCalendar, inDays, inWords, isoOf, monthName, monthNo, noYear, parts, span, thisMonth, today, verb} from "./dates.js";

import "./data.js";
export const DATA = globalThis.DATA;
export const EVENTS = DATA.events, SETS = DATA.sets, COMPANIES = DATA.companies;
export const STORIES = EVENTS.flatMap(e => e.people.map(p => Object.assign(p, {event: e})));
export const eventOf = id => EVENTS.find(e => e.id === id);
export const storyOf = id => STORIES.find(s => s.id === id);

/* An event's dates are [what, first day, last day]. `dates` have been announced, `before` are from last time.
   Two dates less than five months apart belong to the same run of an event. */
const SAME_RUN = 5;
const announcedNear = (e, at) => e.dates.some(([, first]) => Math.abs(monthNo(first) - at) < SAME_RUN);

/* The days to mark for an event. Where nothing is announced yet, last time's days stand in, moved to the coming year. */
function marksOf(e) {
  const mark = ([what, first, last = first], years) => {
    const move = iso => isoOf(...parts(iso).map((n, i) => i ? n : n + years)).replace("02-29", "02-28");
    return {what, first: move(first), last: move(last), sure: !years};
  };
  const old = e.unsure ? [] : e.before.map(d => mark(d, Math.max(0, Math.ceil((thisMonth - monthNo(d[1])) / 12))));
  return [...e.dates.map(d => mark(d, 0)), ...old.filter(m => !announcedNear(e, monthNo(m.first)))].sort((a, b) => a.first.localeCompare(b.first));
}
export const MARKS = new Map(EVENTS.map(e => [e, marksOf(e)]));

/* The marks of one event in one month: what is announced, then what happened last time. */
export function marksText(marks) {
  const some = sure => marks.filter(m => m.sure === sure).map(m => [m.what, m.first, m.last]), sure = some(true), old = some(false);
  return noYear([sure.length ? inWords(sure, last => last < today) : "", old.length ? `Last time: ${inWords(old, () => true, 1)}` : ""].filter(Boolean).join(". "));
}

/* The next announced thing about an event, or null when there is only a guess. `on` is true while people can enter or it is running. */
export function announced(e) {
  const date = what => e.dates.find(d => d[0] === what)?.[1], opens = date("opens"), closes = date("closes");
  const entry = closes || e.dates.find(d => d[0] !== "opens")?.[1];
  if (e.picked && entry < today) return null;     // only people who were picked go on from here
  const [what, first, last = first] = e.dates.find(d => (d[2] || d[1]) >= today) || [];
  if (!what) return null;
  if (what === "closes") return {what, iso: first, on: !!opens && opens <= today, text: `${opens ? "Open now, closes" : "Closes"} ${day(first)}`};
  if (first < today) return {what, iso: last, on: true, text: `${what} is on until ${day(last)}`};
  if (opens < today && !closes) return {what, iso: first, on: true, text: "Open now, no closing date given", noEnd: true};
  return {what, iso: first, on: false, text: `${verb(what)} ${span(first, last)}`};
}
export const soonText = a => a.what === "closes" ? `Closes ${inDays(daysTo(a.iso))}` : a.on ? a.text : `${verb(a.what)} ${inDays(daysTo(a.iso))}`;
/* Every event with an announced date, soonest first: [{e, a}] */
export const soonest = () => EVENTS.map(e => ({e, a: announced(e)})).filter(x => x.a).sort((x, y) => x.a.iso.localeCompare(y.a.iso));

/* Whether this month's round of an event is already over, so that the next one in this month is a year away. */
const ranThisMonth = (e, m) => m === (thisMonth - 1) % 12 + 1 && e.before.some(([, first, last = first]) => monthNo(first) === thisMonth && last < today);
/* The months an event is listed under: the month of its next date (this month if it is on), and later months it usually opens in. */
export function monthsOf(e) {
  const a = announced(e); if (!a) { const ahead = e.months.filter(m => !ranThisMonth(e, m)); return ahead.length ? ahead : e.months; }
  const here = (a.on ? thisMonth - 1 : monthNo(a.iso) - 1) % 12 + 1;
  return [here, ...e.months.filter(m => m && m !== here && !announcedNear(e, inCalendar(m).at))];
}
export const mainMonth = e => monthsOf(e)[0];
/* Where an event comes in the next twelve months, as a number to sort by. */
export const comesAt = e => announced(e)?.iso || (mainMonth(e) ? `${isoOf(inCalendar(mainMonth(e)).year, mainMonth(e), 32)}` : "9");

const lastTime = text => `Last time: ${text.replace(/^(Closed|Opened|Registration|Stage|It)\b/, w => w.toLowerCase())}`;
/* [headline, is it announced, extra lines] */
export function dateParts(e, month = mainMonth(e)) {
  const a = announced(e);
  if (a && month === mainMonth(e)) {
    const later = e.dates.filter(([what, first]) => first > a.iso || (first === a.iso && (a.noEnd || what !== a.what))).map(([what, first, last]) => `${verb(what)} ${span(first, last)}`);
    return [a.text, true, [...later, ...(e.unofficial ? ["Date from an unofficial page"] : [])]];
  }
  if (month === 0) return [e.last || "Open all year", false, []];
  if (e.unsure) return ["No new round found", false, [lastTime(e.last)]];
  const last = e.last || inWords(e.dates, () => true);
  return [`Expected ${monthName(month)} ${inCalendar(month).year + ranThisMonth(e, month)}`, false, [!last ? "No past dates found yet" : /^Usually/.test(last) ? last : lastTime(last)]];
}
export function dateHtml(e, month) {
  const [text, sure, more] = dateParts(e, month);
  return `<p class="date"><b${sure ? ' class="sure"' : ""}>${esc(text)}</b>${more.map(t => `<span>${esc(t)}</span>`).join("")}</p>`;
}

/* What one month of the calendar holds: [{e, marks, main}], in date order. A long round counts in the months where it starts and ends. */
export function inMonth({at, month}, events = EVENTS) {
  const first = x => x.marks[0]?.first || "9";
  return events.map(e => ({e, main: monthsOf(e).includes(month), marks: at ? MARKS.get(e).filter(m => monthNo(m.first) === at || monthNo(m.last) === at) : []}))
    .filter(x => x.main || x.marks.length)
    .sort((a, b) => first(a).localeCompare(first(b)) || b.e.people.length - a.e.people.length);
}
/* Within a month: announced dates first, then events with a story, then events with a past date. */
export const inOrder = list => list.sort((a, b) => (announced(a)?.iso || "9").localeCompare(announced(b)?.iso || "9") || (b.people.length > 0) - (a.people.length > 0) || !!b.last - !!a.last);

/* ---------- words about an event or a story ---------- */

export const YEARS = [["", "Any", "any year"], ["1", "First", "first year"], ["2", "Second", "second year"], ["3", "Third", "third year"], ["4", "Final", "final year"]];
export const YEAR_PAGES = ["plan", "first-year", "second-year", "third-year", "final-year"];
export const forYear = (e, year) => !+year || !e.years || e.years.includes(+year);
export const companiesOf = e => [...(e.by || []), ...(e.backed || [])];
export const leadsTo = {offer: "Job, internship or pay", interview: "Interviews", experience: "Experience"};
export const tags = e => [e.type, e.group ? `for ${e.group}` : e.women ? "women only" : "", e.colleges ? "selected colleges" : ""].filter(Boolean).join(", ");
export const shortName = p => p.short ? cap(p.short) : p.name;
export const isTeam = p => /^team /.test(p.short || "");
export const storyCount = e => e.people.length + (e.more.length ?? e.more);

/* How much an event is worth to someone planning a year: what it can lead to, whether someone wrote down how they did it, and how sure the date is. */
export const worth = (e, year) => ({offer: 6, interview: 4, experience: 2}[e.kind]) + 2 * (e.people.length > 0) + (announced(e) ? 1 : 0) + (+year && e.years?.length < 3 ? 1 : 0) - (e.unsure ? 8 : 0) - (e.colleges ? 2 : 0);
/* Events most like this one: same company, then same kind, what comes soonest first. */
export function likeThis(e, count = 3) {
  const near = x => 6 * companiesOf(x).some(c => companiesOf(e).includes(c)) + 4 * (x.type === e.type) + 2 * (x.kind === e.kind) + x.learn.filter(k => e.learn.includes(k)).length + (announced(x) ? 2 : 0) + (x.people.length ? 1 : 0) - (x.women && !e.women ? 5 : 0) - (x.unsure ? 6 : 0);
  return EVENTS.filter(x => x !== e).sort((a, b) => near(b) - near(a) || comesAt(a).localeCompare(comesAt(b))).slice(0, count);
}
export {calendar};
