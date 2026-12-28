/* Writes calendar files that Google, Apple and Outlook can follow (RFC 5545). No database in here, so it is easy to test. */
import {MONTHS, addDays, todayInIndia} from "./due.js";

const flat = iso => iso.replaceAll("-", ""), clean = text => String(text).replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");
const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/* No line may be longer than 75 bytes. The rest goes on the next line after a space, and a letter is never cut in two. */
function fold(line) {
  let out = "", room = 75;
  for (const letter of line) { const size = Buffer.byteLength(letter); if (size > room) { out += "\r\n "; room = 74; } out += letter; room -= size; }
  return out;
}

/* One entry that takes the whole day. The end is the day after, because calendars don't count it. The id stays the same when a date moves,
   so the entry moves with it. */
function entry({id, first, last = first, title, text, url, alarm}, stamp) {
  return ["BEGIN:VEVENT", `UID:${id}@sidegate`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${flat(first)}`, `DTEND;VALUE=DATE:${flat(addDays(last, 1))}`, `SUMMARY:${clean(title)}`, `DESCRIPTION:${clean(text)}`, `URL:${url}`, "TRANSP:TRANSPARENT",
    ...(alarm ? ["BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT15H", `DESCRIPTION:${clean(title)}`, "END:VALARM"] : []), "END:VEVENT"];
}

/* The entries for one event. mine is how far this person got, so a closing date is left out once they have applied. */
export function entriesFor(e, site, [step] = ["saved"]) {
  if (step === "out") return [];
  const url = `${site}/${e.id}`, foot = `${e.lead}.\nDates can change, so check the event's own page.${e.unofficial ? " This date is from an unofficial page." : ""}\n${url}`;
  return (e.dates || []).filter(([what]) => step === "saved" || (what !== "opens" && what !== "closes")).map(([what, first, last], i) => {
    const round = what !== "opens" && what !== "closes";
    return {id: `${e.id}-${slug(what) || i}`, first, last, title: `${e.name} ${round ? `(${what})` : what}`, text: `${round && e.picked && step === "saved" ? "For the people who were picked. " : ""}${foot}`, url, alarm: what === "closes"};
  });
}

/* The next first day of the month an event usually opens in, when it has no date yet. */
function usualFor(e, today) {
  if (e.unsure || e.dates?.some(([, first, last = first]) => last >= today)) return null;
  const now = +today.slice(5, 7), months = (e.months || []).filter(m => m > 0); if (!months.length) return null;
  const month = months.sort((a, b) => (a - now + 12) % 12 - (b - now + 12) % 12)[0];
  return `${+today.slice(0, 4) + (month < now ? 1 : 0)}-${String(month).padStart(2, "0")}-01`;
}

/* list: events. progress: how far someone got, for their own calendar. Events someone chose each get a note on the first of the month they
   usually open in. In a long list one note a month names them all, so that the first of the month stays readable. */
export function calendar({name, list, progress, chosen, site, today = todayInIndia()}) {
  const stamp = `${flat(today)}T000000Z`, entries = list.flatMap(e => entriesFor(e, site, progress?.[e.id])), usual = new Map();
  for (const e of list) { const on = !["in", "out"].includes(progress?.[e.id]?.[0]) && usualFor(e, today); if (on) usual.set(on, [...(usual.get(on) || []), e]); }
  for (const [on, some] of [...usual].sort(([a], [b]) => a.localeCompare(b))) {
    const month = MONTHS[+on.slice(5, 7) - 1];
    if (chosen) for (const e of some) entries.push({id: `${e.id}-usual`, first: on, title: `${e.name} usually opens in ${month}`, text: `No date is announced yet${e.last ? `. Last time: ${e.last}` : ""}.\n${e.lead}.\n${site}/${e.id}`, url: `${site}/${e.id}`});
    else entries.push({id: `usual-${on.slice(0, 7)}`, first: on, title: `${some.length} event${some.length > 1 ? "s" : ""} usually open${some.length > 1 ? "" : "s"} in ${month}`, text: `No dates are announced yet.\n${some.map(e => e.name).join("\n")}\n${site}/events`, url: `${site}/events`});
  }
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sidegate//Events//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${clean(name)}`, "X-WR-TIMEZONE:Asia/Kolkata", `X-WR-CALDESC:${clean(`Off-campus events by big companies, from ${site}`)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H", "X-PUBLISHED-TTL:PT12H", ...entries.flatMap(x => entry(x, stamp)), "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
