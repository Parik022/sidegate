/* Your account: what will be sent and how, and leaving. */
import {$, clear, esc, plural, read} from "../util.js";
import {day, noYear} from "../dates.js";
import {YEARS} from "../events.js";
import {NO_ANSWER, ask, change, forget, settled, signedIn} from "../account.js";
import {head, options} from "../parts.js";
import {drawWays, ways} from "../reminders.js";
import {followed, my} from "../store.js";

export const html = () => `${head([], "Your account")}<div class="content"><section class="part first"><div class="wrap" id="account"><p class="lead">Getting your account…</p></div></section></div>`;

function coming(me) {
  if (!me.reminders) return `<p class="lead">Reminder emails are off, so none will be sent.</p>`;
  const n = followed().length;
  if (!me.coming.length) return `<p class="lead">${n ? "None of your events has a date yet. We'll write as soon as one gets a date." : `You haven't saved any events yet. <a href="/plan">Plan your year</a> and their emails will be listed here.`}</p>`;
  return `<ol class="coming">${me.coming.slice(0, 8).map(c => `<li><b>${esc(noYear(day(c.on)))}</b><span><a href="/${c.id}">${esc(c.name)}</a> ${esc(c.text)}</span></li>`).join("")}</ol>${n > me.coming.length ? `<p class="meta">Your other events have no date yet. We'll write as soon as one gets a date.</p>` : ""}`;
}
export function draw() {
  const me = my.account, box = $("account"); if (!box) return;
  if (!me) { if (!signedIn()) box.innerHTML = `<p class="lead">You're not signed in.</p><p class="buttons"><a class="btn big" href="/login">Sign in</a><a class="btn big line" href="/signup">Create an account</a></p>`; return; }
  const isNew = read("sessionStorage", "new-account", false), n = followed().length; clear("sessionStorage", "new-account");
  box.innerHTML = `${isNew ? `<p class="welcome" role="status"><b>Your account is ready.</b> ${n ? "We'll email you about the events you saved." : "Save the events you want to hear about."}</p>` : ""}
    <div class="account"><section><h2>Your next emails</h2><div>${coming(me)}</div>
        <p class="buttons"><button class="btn" id="send-list"${n ? "" : " disabled"}>Email me my list now</button><a class="btn line" href="/my-events">${n ? `My ${plural(n, "event")}` : "My events"}</a></p>
        <p class="said" id="said" role="status"></p></section>
      <section><h2>Settings</h2><p class="account-email">Signed in as <b>${esc(me.email)}</b></p>
        <label class="switch" for="reminders"><input id="reminders" type="checkbox" role="switch"${me.reminders ? " checked" : ""}><span>Email me about my events<small>When one opens, gets a date or is about to close. At most one email a day.</small></span></label>
        <label class="switch" for="weekly"><input id="weekly" type="checkbox" role="switch"${me.weekly === null ? "" : " checked"}><span>Send me the week on Mondays<small>What closes and opens in the next ten days.</small></span></label>
        <label class="weekly-year" for="weekly-year"${me.weekly === null ? " hidden" : ""}>For<select id="weekly-year">${options(YEARS.map(([v, t]) => [v, v ? `${t} year` : "Any year"]), me.weekly || "")}</select></label>
        <ul class="settings"><li><a href="/forgot">Change your password</a></li><li><button class="linkish" id="sign-out">Sign out</button></li><li><button class="linkish" id="delete">Delete your account</button></li></ul>
        <div class="sure-delete" id="sure" hidden><p>This deletes your email address, password and events for good.</p><div class="buttons"><button class="btn" id="delete-yes">Yes, delete it</button><button class="btn line" id="delete-no">Keep it</button></div></div></section></div>
    <section class="more-ways"><h2>Other ways to hear</h2>${ways()}</section>`;
  drawWays();
}
async function leave(everything) {
  await settled();
  const [ok, answer] = await ask(everything ? "me?account" : "me", "DELETE");
  if (!ok && answer.status !== 401) { $("said").textContent = NO_ANSWER; return; }
  forget();
  $("account").innerHTML = `<p class="lead" tabindex="-1" id="bye">${everything ? "Your account and everything in it has been deleted." : "You're signed out. Your events are kept in your account."}</p><p class="buttons"><a class="btn big" href="/events">Browse events</a></p>`;
  $("bye").focus();
}
async function set(control, settings, said) {
  const id = control.id; control.disabled = true;
  const [ok, answer] = await change(settings);
  draw(); $("said").textContent = ok ? said : answer.error || NO_ANSWER; $(id).focus();
}
async function sendList(button) {
  button.disabled = true; $("said").textContent = "Sending…";
  await settled();
  const [ok, answer] = await ask("send", "POST");
  $("said").textContent = ok ? `Sent to ${my.account.email}. If it isn't in your inbox in a minute, look in spam and press "Not spam".` : answer.error || NO_ANSWER;
  button.disabled = false;
}
export function start() {
  draw();
  $("page").addEventListener("change", ev => {
    const {id, checked, value} = ev.target;
    if (id === "reminders") set(ev.target, {reminders: checked}, checked ? "Reminder emails are on." : "Reminder emails are off.");
    if (id === "weekly") set(ev.target, {weekly: checked ? my.year || "" : null}, checked ? "You'll get the week every Monday." : "No more Monday emails.");
    if (id === "weekly-year") set(ev.target, {weekly: value}, "Saved.");
  });
  $("page").addEventListener("click", ev => {
    const id = ev.target.id;
    if (id === "send-list") sendList(ev.target);
    if (id === "sign-out") leave(false);
    if (id === "delete") { $("sure").hidden = false; $("delete-no").focus(); }
    if (id === "delete-no") { $("sure").hidden = true; $("delete").focus(); }
    if (id === "delete-yes") leave(true);
  });
}
export const changed = by => { if (by === "account" && !$("bye")) draw(); };
