/* A form for the three things people want to tell us: an event is missing, a date is wrong, or how they got in. */
import {$, clear, esc, read, write} from "../util.js";
import {EVENTS, eventOf} from "../events.js";
import {NO_ANSWER, ask} from "../account.js";
import {chips, head, options} from "../parts.js";
import {my} from "../store.js";

const ABOUT = {
  event: {tab: "Missing event", send: "Suggest it", done: "Thank you. We'll check it against its official page and add it if it fits.",
    fields: [["name", "What is it called?", "text", "Say, Code Gladiators"], ["link", "A link to it", "url", "https://"], ["text", "Anything else we should know?", "area", "Who can enter, when it closes, what it can lead to", true]]},
  fix: {tab: "Wrong detail", send: "Send the correction", done: "Thank you. We'll check it and correct the page.",
    fields: [["event", "Which event?", "event"], ["text", "What is wrong, and what is right?", "area", "The closing date moved to 20 January"], ["link", "Where can we check it?", "url", "https://", true]]},
  story: {tab: "My story", send: "Send my story", done: "Thank you, and well done. We'll write a short version and link to you. If you left your email, we'll show it to you first.",
    fields: [["event", "Which event?", "event"], ["name", "Your name, as it should appear", "text", "Leave it out if you'd rather not say", true], ["text", "How did it go?", "area", "What you did, which rounds there were, and what you would tell someone starting now"], ["link", "Your post or profile, if you have one", "url", "https://", true]]},
};
let about = "event", chosen = "";

const field = ([name, label, kind, hint, optional]) => `<label for="s-${name}">${label}${optional ? " <span>Optional</span>" : ""}</label>${
  kind === "area" ? `<textarea id="s-${name}" name="${name}" rows="5" maxlength="4000"${optional ? "" : " required"} placeholder="${esc(hint)}"></textarea>`
  : kind === "event" ? `<select id="s-event" name="event" required>${options([["", "Choose an event"], ...[...EVENTS].sort((a, b) => a.name.localeCompare(b.name)).map(e => [e.id, e.name]), ["another", "Another one"]], chosen)}</select>`
  : `<input id="s-${name}" name="${name}" type="${kind}" maxlength="300" placeholder="${esc(hint)}" autocomplete="off"${optional ? "" : " required"}>`}`;
const form = () => { const a = ABOUT[about]; return `${a.fields.map(field).join("")}
  <label for="s-email">Your email <span>Optional, only to reply to you</span></label><input id="s-email" name="email" type="email" autocomplete="email" maxlength="254" value="${esc(my.account?.email || "")}">
  <p class="trap" aria-hidden="true"><label for="s-website">Leave this empty</label><input id="s-website" name="website" tabindex="-1" autocomplete="off"></p>
  <p class="said" id="said" role="alert"></p><button class="btn big">${a.send}</button>`; };

export const html = () => `${head([], "Tell us something", "Sidegate is kept right by the people who use it. Everything you send is read by a person.")}
  <div class="content wrap suggest"><div id="tell">${chips("about", "What is it about?", Object.entries(ABOUT).map(([k, a]) => [k, a.tab]), about)}<form id="suggest" novalidate>${form()}</form></div>
  <aside class="paper"><h2>What helps most</h2><ul class="bullets"><li>A link to the official page. We can only list what we can check.</li><li>For a story: the rounds, in order, and what you would do differently.</li><li>Not winning is a story too. Many offers here went to people who didn't place.</li></ul></aside></div>`;

export function start() {
  const q = new URLSearchParams(location.search), kept = read("sessionStorage", "suggest", {});
  if (ABOUT[q.get("about")]) about = q.get("about");
  if (eventOf(q.get("event"))) chosen = q.get("event");
  document.querySelector(`#about-${about}`).checked = true;
  const draw = () => { $("suggest").innerHTML = form(); for (const [k, v] of Object.entries(kept)) if ($(`s-${k}`) && v && !$(`s-${k}`).value) $(`s-${k}`).value = v; };
  draw();
  $("tell").addEventListener("input", ev => {
    if (ev.target.name === "about") { about = ev.target.value; draw(); return; }
    kept[ev.target.name] = ev.target.value; write("sessionStorage", "suggest", kept);     // nothing typed is lost by looking something up
  });
  $("suggest").addEventListener("submit", async ev => {
    ev.preventDefault();
    const body = {about, ...Object.fromEntries(new FormData(ev.target))}, empty = ABOUT[about].fields.find(f => !f[4] && !body[f[0]]?.trim());
    document.querySelectorAll("#suggest [aria-invalid]").forEach(x => x.removeAttribute("aria-invalid"));
    const wrong = (text, name) => { $("said").textContent = text; const f = $(`s-${name}`); if (f) { f.setAttribute("aria-invalid", "true"); f.focus(); } };
    if (empty) return wrong(empty[2] === "event" ? "Choose the event it is about." : `Fill in "${empty[1]}" first.`, empty[0]);
    const button = ev.target.querySelector(".btn"); button.disabled = true; button.textContent = "Sending…";
    const [ok, answer] = await ask("suggest", "POST", body);
    if (!ok) { button.disabled = false; button.textContent = ABOUT[about].send; return wrong(answer.error || NO_ANSWER, answer.field); }
    clear("sessionStorage", "suggest"); for (const k of Object.keys(kept)) delete kept[k];
    $("tell").innerHTML = `<div class="sent" tabindex="-1" id="sent"><h2>Sent</h2><p class="lead">${ABOUT[about].done}</p><p class="buttons"><a class="btn" href="/events">Back to the events</a><a class="btn line" href="/suggest">Send something else</a></p></div>`;
    $("sent").focus();
  });
}
