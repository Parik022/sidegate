/* A short list of choices under a button. On a phone it slides up from the bottom instead. */
import {$, calm, esc} from "./util.js";
import {draw} from "./parts.js";

/* items: [{icon, text, to}] or [{icon, text, do}] */
export function openMenu(button, title, items) {
  $("menu")?.remove();
  const menu = Object.assign(document.createElement("div"), {id: "menu", className: "menu", popover: "auto"});
  menu.setAttribute("role", "dialog"); menu.setAttribute("aria-label", title);
  menu.innerHTML = `<p>${esc(title)}</p><ul>${items.map((x, i) => `<li>${x.to ? `<a href="${esc(x.to)}"${/^https?:/.test(x.to) ? ' target="_blank" rel="noopener"' : ""}${x.file ? ` download="${esc(x.file)}"` : ""}>` : `<button data-item="${i}">`}${draw(x.icon)}<span>${esc(x.text)}${x.under ? `<small>${esc(x.under)}</small>` : ""}</span>${x.to ? "</a>" : "</button>"}</li>`).join("")}</ul>`;
  /* Inside an open dialog the menu has to live there too, or it would be out of reach. */
  (button.closest("dialog") || document.body).append(menu);
  const close = show(menu);
  if (innerWidth > 640) {
    const at = button.getBoundingClientRect(), box = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(12, Math.min(at.left, innerWidth - box.width - 12))}px`;
    menu.style.top = `${at.bottom + 8 + box.height > innerHeight && at.top > box.height + 16 ? at.top - box.height - 8 : at.bottom + 8}px`;
  }
  if (!calm.matches) menu.animate([{opacity: 0, transform: innerWidth > 640 ? "translateY(-6px)" : "translateY(100%)"}, {opacity: 1, transform: "none"}], {duration: innerWidth > 640 ? 140 : 240, easing: "cubic-bezier(.2,.8,.2,1)"});
  menu.querySelector("a, button").focus({preventScroll: true});
  menu.addEventListener("click", ev => {
    const b = ev.target.closest("[data-item]");
    if (b) items[b.dataset.item].do();
    if (b || ev.target.closest("a")) close();
  });
  menu.addEventListener("keydown", ev => {
    const step = {ArrowDown: 1, ArrowUp: -1}[ev.key]; if (!step) return;
    const all = [...menu.querySelectorAll("a, button")]; ev.preventDefault();
    all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus();
  });
  menu.addEventListener("toggle", ev => { if (ev.newState === "closed") { menu.remove(); if (document.activeElement === document.body) button.focus({preventScroll: true}); } });
}

/* Shows it above everything, and gives back what closes it. Safari 16 can't do that by itself, so there a press outside or Escape closes it. */
function show(menu) {
  if (menu.showPopover) { menu.showPopover(); return () => menu.hidePopover(); }
  const close = () => { menu.remove(); removeEventListener("pointerdown", away, true); removeEventListener("keydown", away, true); };
  const away = ev => { if (ev.key === "Escape" || (ev.type === "pointerdown" && !menu.contains(ev.target))) close(); };
  addEventListener("pointerdown", away, true); addEventListener("keydown", away, true);
  return close;
}
