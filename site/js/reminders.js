/* The three ways to hear about a date: on this phone, by email, in your calendar. Shown on the front page, My events and the account page. */
import {$, esc} from "./util.js";
import {change, signedIn} from "./account.js";
import {say} from "./notice.js";
import {draw} from "./parts.js";
import {pushOff, pushOn, pushState} from "./push.js";
import {followed, my} from "./store.js";

const way = (id, icon, title, under, action) => `<li>${draw(icon)}<div><h3>${title}</h3><p>${under}</p></div><div class="way-do" id="way-${id}">${action}</div></li>`;
const press = (what, text, cls = "line") => `<button class="btn ${cls}" data-way="${what}">${text}</button>`;

/* As the build writes it. drawWays() then fits it to this browser. */
export const ways = () => `<ul class="ways" id="ways">${
  way("push", "bell", "On this phone or computer", "A notification when something you saved opens or is about to close. No account needed.", press("push", "Turn on", ""))}${
  way("email", "mail", "By email", "The same news, at most one email a day. Needs a free account.", `<a class="btn line" href="/signup">Create an account</a>`)}${
  way("calendar", "calendar", "In your calendar", "The dates appear in Google, Apple or Outlook, and correct themselves when they change.", press("calendar", "Add to calendar"))}</ul>`;

const PUSH = {
  on: () => `<b class="is-on">On</b>${press("push-off", "Turn off")}`,
  off: () => press("push", "Turn on", ""),
  blocked: () => `<p>Blocked in this browser. Allow notifications for this site in its settings.</p>`,
  install: () => `<p>On an iPhone, first add Sidegate to your home screen: press Share, then "Add to Home Screen", and open it from there.</p>`,
  never: () => `<p>This browser can't show notifications.</p>`,
};
export function drawWays() {
  if (!$("ways")) return;
  $("way-push").innerHTML = PUSH[pushState()]();
  $("way-email").innerHTML = my.account ? my.account.reminders ? `<b class="is-on">On</b><p>${esc(my.account.email)}</p>` : press("email", "Turn on")
    : signedIn() ? "" : `<a class="btn line" href="/signup">Create an account</a>`;
}
/* What to ask api/calendar.js for: the account's own list keeps itself up to date, a list by name doesn't. */
export const calendarQuery = () => my.account ? `me=${my.account.feed}` : followed().length ? `ids=${followed().sort().join(",")}` : my.year ? `year=${my.year}` : "";
export const calendarName = () => my.account || followed().length ? "Add your saved events" : my.year ? "Add every date for your year" : "Add every date";

export async function pressWay(button) {
  const what = button.dataset.way;
  if (what === "calendar") return (await import("./share.js")).addToCalendar(button, calendarQuery(), calendarName());
  const word = button.textContent; button.disabled = true; button.textContent = "One moment…";
  if (what === "push") { const [, text] = await pushOn(); say(text, !followed().length && {to: "/events", text: "Save some events"}); }
  if (what === "push-off") { await pushOff(); say("Notifications are off."); }
  if (what === "email") { const [ok, answer] = await change({reminders: true}); say(ok ? "Reminder emails are on." : answer.error); }
  button.disabled = false; button.textContent = word;
  drawWays();
}
