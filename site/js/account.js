/* Talking to the server about your account. Nothing here draws anything. */
import {clear, read, write} from "./util.js";
import {my, setAll, tell, whenChanged} from "./store.js";

export const NO_ANSWER = "That didn't go through. Check your connection and try again.";
/* [did it work, the answer]. Never throws, so a form always has something to say. */
export async function ask(path, method = "GET", body) {
  try {
    const res = await fetch(`/api/${path}`, {method, headers: body ? {"content-type": "application/json"} : {}, body: body && JSON.stringify(body)});
    return [res.ok, {status: res.status, ...await res.json().catch(() => ({}))}];
  } catch { return [false, {error: NO_ANSWER}]; }
}

/* On the way to the server and back, an event is [step, since when]. */
export const pack = events => Object.fromEntries(Object.entries(events).map(([id, x]) => [id, [x.step, x.on]]));
const unpack = events => Object.fromEntries(Object.entries(events).map(([id, [step, on]]) => [id, {step, on}]));

/* <html class="in"> shows the links for someone who is signed in. shell.html sets it before the page is drawn. */
export const signedIn = () => read("localStorage", "signed-in", false);
export function setSignedIn(on) {
  if (on) write("localStorage", "signed-in", true); else { my.account = null; clear("localStorage", "signed-in", "unsent"); }
  document.documentElement.classList.toggle("in", on);
}
/* After signing out nothing of the account stays in this browser. */
export function forget() { setSignedIn(false); setAll({}, "account"); }

/* The account's list wins, except for changes made here that haven't reached it yet. */
let syncing = Promise.resolve();
async function sync() {
  const [ok, answer] = await ask("me", "PUT", {events: pack(my.events)});
  if (ok) { clear("localStorage", "unsent"); my.account = answer; } else if (answer.status === 401) setSignedIn(false);
}
export const settled = () => syncing;
whenChanged((id, by) => {
  if (by !== "you" || !signedIn()) return;
  write("localStorage", "unsent", true);
  if (my.account) syncing = syncing.then(sync);
});

export async function change(settings) {
  const [ok, answer] = await ask("me", "PUT", settings);
  if (ok) my.account = answer;
  return [ok, answer];
}

/* Only asks who this is when someone has signed in here. Ends by telling the page, whatever the answer was. */
export async function loadAccount() {
  if (!signedIn()) return;
  const [ok, answer] = await ask("me");
  if (ok) my.account = answer; else if (answer.status === 401) setSignedIn(false);
  if (ok && !read("localStorage", "unsent", false)) return setAll(unpack(answer.events));
  if (ok) { syncing = syncing.then(sync); await syncing; }
  tell("account");
}
