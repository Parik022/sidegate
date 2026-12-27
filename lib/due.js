/* Which reminders are due, and what they say. No database or email in here, so it is easy to test. */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const day = iso => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`; };
export const todayInIndia = (now = new Date()) => new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Kolkata"}).format(now);
export const hourInIndia = (now = new Date()) => Number(new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23"}).format(now));
export const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);
const inDays = n => n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;

const find = (e, what) => e.dates?.find(d => d[0] === what)?.[1];
const firstRound = e => e.dates?.find(d => d[0] !== "opens" && d[0] !== "closes")?.[1];

/* The dates people need telling about: when it opens, when it closes and the first round. [what happens, the day]
   The first round is left out when only people who were picked go on to it. */
export function datesOf(e) {
  const opens = find(e, "opens"), closes = find(e, "closes");
  return [["opens", opens], ["closes", closes], ["starts", e.picked && (opens || closes) ? null : firstRound(e)]].filter(d => d[1]);
}

/* Open, not started yet, and nobody says when it closes. */
const openEnded = (e, today) => find(e, "opens") <= today && !find(e, "closes") && firstRound(e) > today;

/* Each reminder has a key. A key is only ever sent once to one person.
     known   a date the event did not have when the person saved it
     open    it opened in the last three days, or it is open and gives no closing date
     week    it closes, or starts, within seven days
     day     it closes, or starts, today or tomorrow
     month   the month it usually opens in has begun, and no date is announced yet */
export function dueFor(event, today) {
  const due = [], dates = datesOf(event), coming = dates.filter(([, iso]) => iso >= today), note = event.unofficial ? " (the date is from an unofficial page)" : "";
  if (openEnded(event, today)) due.push({key: `open ${find(event, "opens")}`, kind: "open", text: `is open now. It gives no closing date, so apply soon${note}`});
  if (!coming.length) {
    const [year, month, date] = today.split("-").map(Number), justRan = dates.some(([, iso]) => daysBetween(iso, today) < 120);
    if (date <= 3 && event.months?.includes(month) && !event.unsure && !justRan)
      due.push({key: `month ${year}-${month}`, kind: "month", text: `usually opens in ${MONTHS[month - 1]}, but no date is announced yet${event.last ? ` (last time: ${event.last})` : ""}`});
    return due;
  }
  const closes = coming.find(([what]) => what === "closes")?.[1];
  for (const [what, iso] of coming) due.push({key: `known ${what} ${iso}`, kind: "known", date: `${what} ${day(iso)}`, text: `has a new date: ${what} ${day(iso)}${note}`});
  for (const [what, iso] of dates) {
    const left = daysBetween(today, iso);
    if (what === "opens") { if (left <= 0 && left >= -3 && !due.some(d => d.kind === "open")) due.push({key: `open ${iso}`, kind: "open", text: `is open now${closes ? `, and closes ${day(closes)}` : ""}${note}`}); continue; }
    if (left < 0 || left > 7) continue;
    due.push({key: `${left <= 1 ? "day" : "week"} ${what} ${iso}`, kind: left <= 1 ? "day" : "week", text: `${what} ${inDays(left)}, on ${day(iso)}${note}`});
  }
  return due;
}

/* One line for each event: the most pressing thing about it. Several new dates share a line. */
const ORDER = ["day", "week", "open", "month", "known"];
export const byPress = (a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind);
export function mostPressing(due) {
  const [first] = [...due].sort(byPress), news = due.filter(d => d.kind === "known");
  return first.kind === "known" && news.length > 1 ? {...first, text: first.text.replace(`a new date: ${first.date}`, `new dates: ${news.map(d => d.date).join(", ")}`)} : first;
}

/* The next day this event will be in an email, going by what is known now. */
export function nextFor(event, from, had = new Set()) {
  for (let i = 0; i < 366; i++) {
    const on = addDays(from, i), due = dueFor(event, on).filter(d => d.kind !== "known" && !had.has(d.key));
    if (due.length) return {id: event.id, name: event.name, on, text: mostPressing(due).text};
  }
  return null;
}

/* Where an event stands today, in a few words. */
export function standing(event, today) {
  const coming = datesOf(event).filter(([, iso]) => iso >= today);
  if (openEnded(event, today)) return "is open now, and gives no closing date";
  if (coming.length) return coming.map(([what, iso]) => `${what} ${day(iso)}`).join(", ");
  if (event.months?.includes(0)) return "is open all year";
  const month = +today.slice(5, 7), next = [...(event.months || [])].sort((a, b) => (a - month + 12) % 12 - (b - month + 12) % 12)[0];
  return next ? `usually opens in ${MONTHS[next - 1]}, no date announced yet` : "has no date announced yet";
}
