/* The row of links at the top of a long page: it shows where you are, and keeps that link in sight. */
import {$} from "./util.js";

function mark() {
  const links = [...document.querySelectorAll("#jump a")], bar = $("jump"), line = bar.getBoundingClientRect().bottom + 60;
  const at = links.map(a => $(a.hash.slice(1))).filter(s => s && s.getBoundingClientRect().top < line).pop();
  for (const a of links) {
    const on = at && a.hash === `#${at.id}`;
    if (on && !a.hasAttribute("aria-current")) bar.scrollLeft = a.offsetLeft - bar.clientWidth / 2 + a.offsetWidth / 2;
    on ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
  }
}
export function followJump() {
  let waiting = false;
  addEventListener("scroll", () => { if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; mark(); }); } }, {passive: true});
  mark();
}
export {mark as markJump};
