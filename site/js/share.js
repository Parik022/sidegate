/* Sending a page to friends, and putting dates in a calendar. */
import {verb} from "./dates.js";
import {announced, eventOf, soonText} from "./events.js";
import {openMenu} from "./menu.js";
import {say} from "./notice.js";

async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); say(done); }
  catch { say(text); }   // no permission to copy, so at least show it
}

/* what: an event's id, or nothing for the page you are on */
export function share(button, what) {
  const e = eventOf(what), a = e && announced(e), url = location.origin + (e ? `/${e.id}` : location.pathname + location.search);
  const text = e ? `${e.name}${a ? ` ${soonText(a).toLowerCase()}` : ""}. ${e.lead}.` : document.title.split(" | ")[0];
  const both = encodeURIComponent(`${text}\n${url}`);
  const items = [
    {icon: "story", text: "WhatsApp", to: `https://wa.me/?text=${both}`},
    {icon: "share", text: "Telegram", to: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`},
    {icon: "copy", text: "Copy the link", do: () => copy(url, "Link copied")},
  ];
  if (navigator.share) items.push({icon: "phone", text: "More apps", do: () => navigator.share({title: document.title, text, url}).catch(() => {})});
  openMenu(button, e ? `Send ${e.name} to a friend` : "Send this page to a friend", items);
}

const flat = iso => iso.replaceAll("-", "");
/* One announced date, as a link that fills in a new Google Calendar entry. */
function googleEntry(e) {
  const a = announced(e), [, first, last = first] = e.dates.find(d => d[0] === a.what);
  const after = new Date(Date.parse(last) + 864e5).toISOString().slice(0, 10);   // the end day is not counted
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({action: "TEMPLATE", text: `${e.name}: ${verb(a.what).toLowerCase()}`, dates: `${flat(first)}/${flat(after)}`,
    details: `Dates can change, so check the event's own page first. ${location.origin}/${e.id}`})}`;
}
/* query: which dates, as api/calendar.js understands them. A calendar that is subscribed to keeps itself up to date. */
export function addToCalendar(button, query, name, id) {
  const e = eventOf(id), address = `${location.host}/api/calendar${query ? `?${query}` : ""}`;
  if (e) return openMenu(button, `Add ${e.name}`, [
    ...(announced(e) ? [{icon: "calendar", text: "Google Calendar", to: googleEntry(e)}] : []),
    {icon: "calendar", text: "Apple, Outlook or another", under: "Downloads a calendar file", to: `/api/calendar?ids=${e.id}&file`, file: `${e.id}.ics`},
  ]);
  openMenu(button, name, [
    {icon: "calendar", text: "Google Calendar", under: "Opens Google and asks to add it", to: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(`webcal://${address}`)}`},
    {icon: "phone", text: "Apple Calendar", under: "iPhone, iPad or Mac", to: `webcal://${address}`},
    {icon: "mail", text: "Outlook", to: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(`https://${address}`)}&name=${encodeURIComponent("Sidegate")}`},
    {icon: "copy", text: "Copy the address", under: "For any other calendar", do: () => copy(`https://${address}`, "Address copied")},
  ]);
}
