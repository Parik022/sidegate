/* Which reminders are due, and what they say. No database or email in here, so it is easy to test. */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const day = iso => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
export const todayInIndia = (now = new Date()) => new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Kolkata"}).format(now);
export const hourInIndia = (now = new Date()) => Number(new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23"}).format(now));
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);
const inDays = n => n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;

/* Every date an event has announced: [what happens, the day]. */
export const datesOf = e => !e.next ? [] : [
  e.next.opens && ["opens", e.next.opens],
  e.next.closes && ["closes", e.next.closes],
  e.next.event && ["starts", e.next.event[0]],
].filter(Boolean);

/* Each reminder has a key. A key is only ever sent once to one person.
     known   the event has a date it did not have when the person asked
     open    it opened in the last three days
     week    it closes, or starts, within seven days
     day     it closes, or starts, today or tomorrow */
export function dueFor(event, today) {
  const due = [], dates = datesOf(event);
  const coming = dates.filter(([, iso]) => iso >= today);
  if (!coming.length) return due;
  const last = coming.at(-1);
  due.push({key: `known ${dates.map(d => d.join(" ")).join(", ")}`, kind: "known", text: `has new dates: ${coming.map(([what, iso]) => `${what} ${day(iso)}`).join(", ")}`});
  for (const [what, iso] of dates) {
    const left = daysBetween(today, iso);
    if (what === "opens") { if (left <= 0 && left >= -3) due.push({key: `open ${iso}`, kind: "open", text: "is open now" + (last[0] === "closes" ? `, and closes ${day(last[1])}` : "")}); continue; }
    if (left < 0 || left > 7) continue;
    due.push({key: `${left <= 1 ? "day" : "week"} ${what} ${iso}`, kind: left <= 1 ? "day" : "week", text: `${what} ${inDays(left)}, on ${day(iso)}`});
  }
  if (event.next.unofficial) for (const d of due) d.text += " (the date is from an unofficial page)";
  return due;
}

/* One line for each event: the most pressing thing about it. */
const ORDER = ["day", "week", "open", "known"];
export const byPress = (a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind);
export const mostPressing = due => [...due].sort(byPress)[0];
