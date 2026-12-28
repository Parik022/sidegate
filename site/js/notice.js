/* One short message at the bottom of the screen, with at most one thing to press. */
import {$, esc} from "./util.js";

let timer;
export function say(text, action) {
  let box = $("notice");
  if (!box) { box = Object.assign(document.createElement("div"), {id: "notice", className: "notice"}); box.setAttribute("role", "status"); document.body.append(box); }
  clearTimeout(timer);
  box.innerHTML = `<p>${esc(text)}</p>${action ? action.to ? `<a href="${action.to}">${esc(action.text)}</a>` : `<button>${esc(action.text)}</button>` : ""}`;
  box.classList.remove("shown"); void box.offsetWidth; box.classList.add("shown");
  const hide = () => box.classList.remove("shown"), wait = () => { timer = setTimeout(hide, action ? 7000 : 3500); };
  box.onclick = ev => { if (ev.target.closest("button")) { action.do(); hide(); } };
  box.onpointerenter = box.onfocusin = () => clearTimeout(timer);
  box.onpointerleave = wait;
  wait();
}
