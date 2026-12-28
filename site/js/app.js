/* Runs on every page. The page itself is already in the HTML: this makes it respond, and adds what this browser knows. */
import {$, calm, read, write} from "./util.js";
import {today} from "./dates.js";
import {eventOf} from "./events.js";
import {loadAccount} from "./account.js";
import {HAS_DATES, PAGES} from "./pages.js";
import {say} from "./notice.js";
import {followed, my, reload, setStep, stepName, stepOf, whenChanged} from "./store.js";
import {pushIsOn} from "./push.js";

const {page: name, id = "", built} = document.body.dataset, here = {name, id};

/* ---------- saving an event, from any page ---------- */

function pulse(el, ring) {
  if (el && !calm.matches) el.animate([{transform: "scale(1)", boxShadow: "0 0 0 0 rgb(255 90 31/.55)"}, {transform: "scale(1.07)", offset: .35}, {transform: "scale(1)", boxShadow: `0 0 0 ${ring}px rgb(255 90 31/0)`}], {duration: 420, easing: "ease-out"});
}
function markSave(b) {
  const step = stepOf(b.dataset.save), word = stepName(step) || "Save";
  b.querySelector(".word").textContent = word; b.setAttribute("aria-pressed", !!step);
  b.setAttribute("aria-label", `${word} ${eventOf(b.dataset.save).name}`);
}
function mark() {
  document.querySelectorAll("[data-save]").forEach(markSave);
  const n = followed().length;
  document.querySelectorAll(".mine-count").forEach(x => { x.textContent = n || ""; x.hidden = !n; });
}
function toggleSave(id, button) {
  const before = stepOf(id);
  setStep(id, before ? "" : "saved");
  if (!before) { pulse(button, 14); document.querySelectorAll(".mine-count").forEach(x => pulse(x, 6)); }
  const told = pushIsOn() || my.account?.reminders;
  if (before) say(`${eventOf(id).name} removed`, {text: "Undo", do: () => setStep(id, before)});
  else say(told ? "Saved. We'll tell you when something happens." : "Saved to My events.", told ? undefined : {text: "Get told before it closes", to: "/my-events#ways"});
}

/* ---------- things that can be pressed on any page ---------- */

const openSearch = async () => (await import("./search.js")).openSearch();
document.addEventListener("click", async ev => {
  const on = attribute => ev.target.closest(`[${attribute}]`);
  let b;
  if (b = on("data-save")) return toggleSave(b.dataset.save, b);
  if (on("data-search")) return openSearch();
  if (b = on("data-share")) return (await import("./share.js")).share(b, b.dataset.share);
  if (b = on("data-calendar")) return (await import("./share.js")).addToCalendar(b, b.dataset.calendar, b.dataset.name, b.dataset.id);
  if (b = on("data-way")) return (await import("./reminders.js")).pressWay(b);
});
document.addEventListener("keydown", ev => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName) || ev.target.isContentEditable;
  if ((ev.key === "k" && (ev.metaKey || ev.ctrlKey)) || (ev.key === "/" && !typing && !document.querySelector("dialog[open]"))) { ev.preventDefault(); openSearch(); }
});

/* ---------- moving between pages ---------- */

/* Remember which pages were opened by a link on this site, for the Back button. */
const openedHere = read("sessionStorage", "opened-here", []);
document.addEventListener("click", ev => {
  const a = ev.target.closest("a[href]");
  if (!a || a.target || a.matches(".back") || a.origin !== location.origin) return;
  if (!openedHere.includes(a.pathname)) { openedHere.push(a.pathname); write("sessionStorage", "opened-here", openedHere); }
});
/* Back returns to the page you came from. Opened from a shared link, it goes one level up instead. */
document.addEventListener("click", ev => {
  if (!ev.target.closest(".back")) return;
  let fromHere = openedHere.includes(location.pathname) || !!window.navigation?.canGoBack;
  try { fromHere ||= new URL(document.referrer).host === location.host; } catch {}
  if (fromHere && history.length > 1 && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) { ev.preventDefault(); history.back(); }
});
/* Start loading a page as soon as someone points at its link, so it opens at once. */
const fetched = new Set([location.pathname]);
const early = ev => {
  const a = ev.target.closest?.("a[href]");
  if (!a || a.target || a.origin !== location.origin || a.pathname.startsWith("/api/") || fetched.has(a.pathname)) return;
  fetched.add(a.pathname);
  const worker = navigator.serviceWorker?.controller;
  if (worker) worker.postMessage({early: a.pathname}); else document.head.append(Object.assign(document.createElement("link"), {rel: "prefetch", href: a.pathname}));
};
for (const type of ["pointerover", "touchstart", "focusin"]) document.addEventListener(type, early, {passive: true});

/* An event's calendar page flies from the list to the top of its own page, and back. */
const tearFor = url => { const path = url && new URL(url).pathname; return path && [...document.querySelectorAll(`#page a[href="${CSS.escape(path)}"], #page a[href="${path}"]`)].map(a => a.closest("li, article, .row")?.querySelector(".tear")).find(t => t && t.getBoundingClientRect().bottom > 0 && t.getBoundingClientRect().top < innerHeight); };
const fly = (url, transition) => {
  const tear = document.querySelector(".big-tear") || tearFor(url); if (!tear) return;
  tear.style.viewTransitionName = "tear"; transition.finished.finally(() => { tear.style.viewTransitionName = ""; });
};
addEventListener("pageswap", ev => { if (ev.viewTransition && ev.activation) fly(ev.activation.entry.url, ev.viewTransition); });
addEventListener("pagereveal", ev => { if (ev.viewTransition && window.navigation?.activation?.from) fly(navigation.activation.from.url, ev.viewTransition); });

/* ---------- this page ---------- */

const page = await PAGES[name]();
if (HAS_DATES.has(name) && built !== today) $("page").innerHTML = page.html(here);
/* The month cards slide in on the first page of a visit only. */
if (!read("sessionStorage", "been-here", 0)) { document.body.classList.add("first-look"); write("sessionStorage", "been-here", 1); }
mark();
page.start?.(here);
whenChanged((id, by) => { mark(); page.changed?.(by, here); });
document.documentElement.classList.add("ready");
loadAccount();

addEventListener("storage", ev => { if (ev.key === "my-events") reload(); });
addEventListener("pageshow", ev => { if (ev.persisted) reload(); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
/* Visits are counted by Vercel Web Analytics: no cookies, and nothing that names a person. */
if (location.protocol === "https:") document.head.append(Object.assign(document.createElement("script"), {defer: true, src: "/_vercel/insights/script.js"}));
