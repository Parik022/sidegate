/* Dates are "YYYY-MM-DD" text, so comparing them as text is safe in any time zone. */
import {MONTHS} from "./util.js";

const now = new Date();
export const isoOf = (y, m, d) => [y, String(m).padStart(2, "0"), String(d).padStart(2, "0")].join("-");
export const today = isoOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
export const parts = iso => iso.split("-").map(Number);
export const day = iso => { const [y, m, d] = parts(iso); return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`; };
export const noYear = text => text.replace(/ \d{4}/g, "");
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const daysTo = iso => daysBetween(today, iso);
export const inDays = n => n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
/* "12 to 14 Mar 2027", "28 Feb to 3 Mar 2027" */
export function span(first, last = first) {
  if (first === last) return day(first);
  const [d, m, y] = day(first).split(" "), end = day(last), [, m2, y2] = end.split(" ");
  return `${d}${m === m2 && y === y2 ? "" : ` ${m}`}${y === y2 ? "" : ` ${y}`} to ${end}`;
}

/* Months are counted from year 0, so two of them can be subtracted. */
export const monthNo = iso => { const [y, m] = parts(iso); return y * 12 + m; };
export const thisMonth = monthNo(today);

/* The calendar runs twelve months ahead from this month. Month 0 holds what is open all year. */
export const calendar = [...Array.from({length: 12}, (_, i) => { const at = thisMonth + i; return {at, month: (at - 1) % 12 + 1, year: Math.floor((at - 1) / 12)}; }), {month: 0}];
export const monthName = m => m ? MONTHS[m - 1] : "All year";
export const monthId = m => monthName(m).toLowerCase().replace(" ", "-");
export const inCalendar = month => calendar.find(c => c.month === month);

/* "Opens 3 Feb, closes 16 Feb, Finale 12 to 14 Mar". A round keeps its capital, the verbs don't after the first.
   A name that ends in a number gets a colon: "Round 1: 5 Dec". */
const VERBS = {opens: ["Opens", "Opened"], closes: ["Closes", "Closed"]};
export const verb = (what, over = false) => VERBS[what]?.[+over] || what;
export const small = what => VERBS[what] ? s => s.toLowerCase() : s => s;
export const inWords = (days, over, from = 0) => days.map(([what, first, last], i) => { const word = verb(what, over(last || first)); return `${i + from ? small(what)(word) : word}${/\d$/.test(word) ? ":" : ""} ${span(first, last)}`; }).join(", ");
