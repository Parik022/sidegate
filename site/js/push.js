/* Notifications on this phone or computer. They work without an account: the server keeps this browser's address
   and the list of events it follows, and nothing about who you are. */
import {clear, read, write} from "./util.js";
import {ask, pack} from "./account.js";
import {my, whenChanged} from "./store.js";

const able = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

export const pushIsOn = () => !!read("localStorage", "push", false) && globalThis.Notification?.permission === "granted";
/* on, off, blocked (the browser was told no), install (an iPhone needs the site on its home screen first), never */
export function pushState() {
  if (isApple() && !installed()) return "install";
  if (!able()) return "never";
  if (Notification.permission === "denied") return "blocked";
  return pushIsOn() ? "on" : "off";
}

const bytes = text => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const send = (subscription, quiet = false) => ask("push", "POST", {subscription, events: pack(my.events), quiet});

/* [did it work, what to say] */
export async function pushOn() {
  if (await Notification.requestPermission() !== "granted") return [false, "Your browser is set to block notifications from this site. Allow them in its settings, then try again."];
  try {
    const worker = await navigator.serviceWorker.ready, [ok, {key}] = await ask("push");
    if (!ok) return [false, "Notifications aren't available right now. Try again in a few minutes."];
    const subscription = await worker.pushManager.getSubscription() || await worker.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: bytes(key)});
    const [kept, answer] = await send(subscription.toJSON());
    if (!kept) return [false, answer.error];
    write("localStorage", "push", true);
    return [true, "Notifications are on. We just sent you the first one."];
  } catch { return [false, "This browser couldn't turn notifications on. Try Chrome, Edge or Firefox."]; }
}
export async function pushOff() {
  clear("localStorage", "push");
  const worker = await navigator.serviceWorker?.ready, subscription = await worker?.pushManager.getSubscription();
  if (!subscription) return;
  await ask("push", "DELETE", {endpoint: subscription.endpoint});
  await subscription.unsubscribe();
}

/* The server hears about every change, a moment after the last one. */
let waiting;
whenChanged(() => {
  if (!pushIsOn()) return;
  clearTimeout(waiting);
  waiting = setTimeout(async () => {
    const worker = await navigator.serviceWorker.ready, subscription = await worker.pushManager.getSubscription();
    if (subscription) send(subscription.toJSON(), true); else clear("localStorage", "push");
  }, 1200);
});
