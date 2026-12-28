/* Which reminders are due, and what they say. No database or email in here, so it is easy to test. */

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const day = iso => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`; };
export const todayInIndia = (now = new Date()) => new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Kolkata"}).format(now);
export const hourInIndia = (now = new Date()) => Number(new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23"}).format(now));
export const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);
export const inDays = n => n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;

export const find = (e, what) => e.dates?.find(d => d[0] === what)?.[1];
export const roundsOf = e => (e.dates || []).filter(([what]) => what !== "opens" && what !== "closes");
const firstRound = e => roundsOf(e)[0]?.[1];

/* How far someone got is about one year's round. When the event opens again after that, they start over. */
export function stepNow(event, [step = "saved", on = ""] = [], today) {
  if (step === "saved" || step === "in") return step;
  const over = !event.dates?.some(([, first, last = first]) => last >= today);
  return find(event, "opens") > on || (over && daysBetween(on, today) > 120) ? "saved" : step;
}

/* The dates people need telling about: [what happens, the day, its name].
     saved           when it opens, when it closes and the first round, unless only people who were picked go on to that
     applied, next   the rounds still to come. Someone who applied only hears about rounds that are open to everyone who did
     in, out         nothing more */
export function datesOf(e, step = "saved") {
  const opens = find(e, "opens"), closes = find(e, "closes"), picked = e.picked && (opens || closes);
  if (step === "saved") return [["opens", opens], ["closes", closes], ["starts", picked ? null : firstRound(e)]].filter(d => d[1]);
  if (step === "next" || (step === "applied" && !picked)) return roundsOf(e).map(([name, first], i) => [i ? name : "starts", first, name]);
  return [];
}

/* Open, not started yet, and nobody says when it closes. */
const openEnded = (e, today) => find(e, "opens") <= today && !find(e, "closes") && firstRound(e) > today;

/* Each reminder has a key. A key is only ever sent once to one person.
     known   a date the event did not have when the person saved it
     open    it opened in the last three days, or it is open and gives no closing date
     week    it closes, or starts, within seven days
     day     it closes, or starts, today or tomorrow
     month   the month it usually opens in has begun, and no date is announced yet
   mine is how far this person got: ["applied", "2026-12-29"]. */
export function dueFor(event, today, mine) {
  const step = stepNow(event, mine, today), due = [], dates = datesOf(event, step), coming = dates.filter(([, iso]) => iso >= today);
  const note = event.unofficial ? " (the date is from an unofficial page)" : "", start = step === "saved";
  if (start && openEnded(event, today)) due.push({key: `open ${find(event, "opens")}`, kind: "open", text: `is open now. It gives no closing date, so apply soon${note}`});
  if (!coming.length) {
    const [year, month, date] = today.split("-").map(Number), justRan = dates.some(([, iso]) => daysBetween(iso, today) < 120);
    if (start && date <= 3 && event.months?.includes(month) && !event.unsure && !justRan)
      due.push({key: `month ${year}-${month}`, kind: "month", text: `usually opens in ${MONTHS[month - 1]}, but no date is announced yet${event.last ? ` (last time: ${event.last})` : ""}`});
    return due;
  }
  const closes = coming.find(([what]) => what === "closes")?.[1];
  for (const [what, iso, name = what] of coming) due.push({key: `known ${what} ${iso}`, kind: "known", date: `${name} ${day(iso)}`, text: `has a new date: ${name} ${day(iso)}${note}`});
  for (const [what, iso, name] of dates) {
    const left = daysBetween(today, iso);
    if (what === "opens") { if (left <= 0 && left >= -3 && !due.some(d => d.kind === "open")) due.push({key: `open ${iso}`, kind: "open", text: `is open now${closes ? `, and closes ${day(closes)}` : ""}${note}`}); continue; }
    if (left < 0 || left > 7) continue;
    due.push({key: `${left <= 1 ? "day" : "week"} ${what} ${iso}`, kind: left <= 1 ? "day" : "week", text: `${name ? "has its next date" : what} ${inDays(left)}, on ${day(iso)}${name ? `: ${name}` : ""}${note}`});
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
export function nextFor(event, from, had = new Set(), mine) {
  for (let i = 0; i < 366; i++) {
    const on = addDays(from, i), due = dueFor(event, on, mine).filter(d => d.kind !== "known" && !had.has(d.key));
    if (due.length) return {id: event.id, name: event.name, on, text: mostPressing(due).text};
  }
  return null;
}

/* Where an event stands today, in a few words. */
const MARKED = {applied: "Applied", next: "Next round", in: "Got in", out: "Not this time"};
export function standing(event, today, mine) {
  const step = stepNow(event, mine, today), coming = datesOf(event, step).filter(([, iso]) => iso >= today);
  if (step !== "saved") return `is marked "${MARKED[step]}"${coming.length ? `, and has its next date on ${day(coming[0][1])}: ${coming[0][2]}` : ""}`;
  if (openEnded(event, today)) return "is open now, and gives no closing date";
  if (coming.length) return coming.map(([what, iso]) => `${what} ${day(iso)}`).join(", ");
  if (event.months?.includes(0)) return "is open all year";
  const month = +today.slice(5, 7), next = [...(event.months || [])].sort((a, b) => (a - month + 12) % 12 - (b - month + 12) % 12)[0];
  return next ? `usually opens in ${MONTHS[next - 1]}, no date announced yet` : "has no date announced yet";
}
