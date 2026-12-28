/* Making an account, signing in and setting a new password. */
import {$, clear, esc, read, write} from "../util.js";
import {day, daysTo} from "../dates.js";
import {EVENTS, soonest} from "../events.js";
import {NO_ANSWER, ask, pack, setSignedIn} from "../account.js";
import {GATE, way} from "../parts.js";
import {my} from "../store.js";

let PAGE = "";
const AUTH = {
  signup: {title: "Create your account", under: "Free. Your saved events on every device, and an email before they close.", button: "Create account", fresh: true,
    other: `Already have an account? <a href="/login">Sign in</a>`},
  login: {title: "Sign in", under: "Welcome back.", button: "Sign in", fresh: false,
    other: `New here? <a href="/signup">Create an account</a>`},
  forgot: {title: "Set a new password", under: "We'll email you a code to check that it's you.", button: "Email me a code", fresh: true,
    other: `Remembered it? <a href="/login">Sign in</a>`},
};

/* While a code is on its way: {ticket, email, page, at}. Kept for this tab, so switching to the mail app doesn't lose the step. */
let code = null;
const setCode = value => { code = value; value ? write("sessionStorage", "code", value) : clear("sessionStorage", "code"); };

/* Beside the form: the email they would get, about a real event. */
function sampleLetter() {
  const ahead = soonest().filter(x => daysTo(x.a.iso) >= 7), x = ahead.find(x => x.e.kind !== "experience") || ahead[0] || {e: EVENTS[0]}, {e} = x;
  const text = x.a ? `${x.a.what === "opens" ? "opens" : x.a.what === "closes" ? "closes" : "starts"} in 7 days, on ${day(x.a.iso)}` : "closes in 7 days";
  return `<aside class="promise" aria-label="What you get"><div class="letter">
      <p class="letter-top">${GATE}<span><b>Sidegate</b><span>to you</span></span><span>8:40 AM</span></p>
      <p class="letter-subject">${esc(e.name)} ${esc(text)}</p>
      <p>Hello,</p><p>Here is news about an event you saved on Sidegate:</p><p><span class="as-link">${esc(e.name)}</span> ${esc(text)}.</p></div>
    <ul class="plain"><li><b>Only about events you save.</b> When one opens, gets a date or is about to close.</li><li><b>At most one email a day,</b> and never at night.</li><li><b>One press stops them.</b> Every email has the link.</li></ul></aside>`;
}

/* For someone who is signed in, only "forgot" makes sense: there it changes the password they have. */
function form() {
  const a = AUTH[PAGE], me = my.account, changing = PAGE === "forgot" && me;
  return me && !changing ? `<h1>You're signed in</h1><p class="lead">As ${esc(me.email)}.</p><p class="buttons"><a class="btn big" href="/account">Go to your account</a></p>`
    : code ? `<h1 tabindex="-1" id="code-title">Enter the code</h1><p class="lead">We sent six digits to <b>${esc(code.email)}</b>. The email comes from Sidegate and can take a minute.</p>
      <form id="code-form" novalidate><label for="c-code">Six-digit code</label>
        <input id="c-code" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required aria-describedby="said">
        <p class="said" id="said" role="alert"></p>
        <button class="btn big">${PAGE === "forgot" ? "Set password and sign in" : "Finish"}</button></form>
      <div class="hint"><p><b>Nothing there? Look in your spam folder</b> and press "Not spam". Then your reminders will reach your inbox too.</p>
        <p><button class="linkish" id="again">Send a new code</button><button class="linkish" id="other">Use another email</button></p></div>`
    : `<h1>${a.title}</h1><p class="lead">${a.under}</p>
      <form id="auth-form" novalidate><label for="a-email">Email</label>
        <input id="a-email" name="email" type="email" autocomplete="${a.fresh ? "email" : "username"}" required maxlength="254" value="${esc(changing ? me.email : read("sessionStorage", "email", ""))}">
        <div class="label-row"><label for="a-password">${PAGE === "forgot" ? "New password" : "Password"}</label>${PAGE === "login" ? `<a href="/forgot">Forgot it?</a>` : ""}</div>
        <div class="with-button"><input id="a-password" name="password" type="password" autocomplete="${a.fresh ? "new-password" : "current-password"}" required maxlength="200"${a.fresh ? ' aria-describedby="rule"' : ""}><button type="button" id="peek" aria-pressed="false" aria-label="Show password">Show</button></div>
        ${a.fresh ? `<p class="rule" id="rule">At least 8 characters.</p>` : ""}
        ${PAGE === "signup" ? `<label class="tick" for="a-weekly"><input id="a-weekly" type="checkbox"><span>Also send me the week's openings every Monday</span></label>` : ""}
        <p class="said" id="said" role="alert"></p>
        <button class="btn big">${a.button}</button></form>
      <p class="other">${changing ? `<a href="/account">Keep the one you have</a>` : a.other}</p>
      ${PAGE === "signup" ? `<p class="small">We'll send a code to check your email, then reminders about the events you save. <a href="/privacy">What we keep and why</a></p>` : ""}`;
}

/* Runs a request with the form's button switched off, and shows what went wrong beside the field it is about. */
async function send(form, path, body) {
  const button = form.querySelector(".btn"), word = button.textContent;
  complain(""); button.disabled = true; button.textContent = "One moment…";
  const [ok, answer] = await ask(path, "POST", body);
  button.disabled = false; button.textContent = word;
  if (!ok) complain(answer.error || NO_ANSWER, answer.field && $(`a-${answer.field}`) || form.querySelector("input.code"));
  return [ok, answer];
}
function complain(text, field) {
  $("said").textContent = text;
  document.querySelectorAll("#auth [aria-invalid]").forEach(x => x.removeAttribute("aria-invalid"));
  if (field) { field.setAttribute("aria-invalid", "true"); field.focus(); field.select?.(); }
}
const looksRight = email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

async function submitAuth(form) {
  const email = $("a-email").value.trim(), password = $("a-password").value;
  if (!looksRight(email)) return complain("Enter your email address, like name@example.com.", $("a-email"));
  if (!password) return complain("Enter your password.", $("a-password"));
  if (AUTH[PAGE].fresh && password.length < 8) return complain("Use at least 8 characters.", $("a-password"));
  write("sessionStorage", "email", email);
  if (PAGE === "login") {
    const [ok] = await send(form, "login", {email, password, events: pack(my.events)});
    if (ok) welcome();
    return;
  }
  const weekly = !!$("a-weekly")?.checked, [ok, answer] = await send(form, "code", {email, password});
  if (!ok) return;
  setCode({ticket: answer.ticket, email, page: PAGE, at: Date.now(), weekly});
  drawAuth(); $("c-code").focus();
}
async function submitCode(form) {
  const digits = $("c-code").value.replace(/\D/g, "");
  if (digits.length !== 6) return complain("The code has six digits.", $("c-code"));
  const [ok, answer] = await send(form, "join", {ticket: code.ticket, code: digits, events: pack(my.events), ...(code.weekly && {weekly: my.year})});
  if (ok) { write("sessionStorage", "new-account", PAGE === "signup"); return welcome(); }
  if (answer.over) { setCode(null); drawAuth(); complain(answer.error); }
}
function welcome() { setCode(null); clear("sessionStorage", "email"); clear("localStorage", "unsent"); setSignedIn(true); location.assign("/account"); }
const drawAuth = () => { $("auth").innerHTML = form(); };

export function html(page) {
  PAGE = page.name;
  return `<div class="content auth"><div class="wrap"><section class="auth-form">${way([])}<div id="auth" aria-live="polite">${form()}</div></section>${sampleLetter()}</div></div>`;
}
/* The account has been loaded, or turned out not to exist any more. */
export const changed = by => { if (by === "account") drawAuth(); };
export function start(page) {
  PAGE = page.name;
  code = read("sessionStorage", "code", null);
  if (code && (code.page !== PAGE || Date.now() - code.at > 15 * 6e4)) code = null;
  if (code || read("sessionStorage", "email", "")) drawAuth();
  const box = $("auth");
  box.addEventListener("submit", ev => { ev.preventDefault(); ev.target.id === "code-form" ? submitCode(ev.target) : submitAuth(ev.target); });
  box.addEventListener("input", ev => { if (ev.target.id === "c-code" && ev.target.value.replace(/\D/g, "").length === 6) ev.target.form.requestSubmit(); });
  box.addEventListener("click", ev => {
    const id = ev.target.id;
    if (id === "peek") {
      const field = $("a-password"), show = field.type === "password";
      field.type = show ? "text" : "password"; ev.target.textContent = show ? "Hide" : "Show"; ev.target.setAttribute("aria-pressed", show);
    }
    if (id === "again" || id === "other") {
      setCode(null); if (id === "other") clear("sessionStorage", "email");
      drawAuth(); $(id === "other" ? "a-email" : "a-password").focus();
      if (id === "again") $("said").textContent = "Type your password again and we'll send a new code.";
    }
  });
}