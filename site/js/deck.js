/* The month cards on the front page: a wall calendar you can turn, throw aside and look behind. */
import {$, calm, esc, plural, read, write} from "./util.js";
import {calendar, daysBetween, isoOf, monthId, monthName, small, thisMonth, today, verb} from "./dates.js";
import {announced, inMonth, marksText} from "./events.js";
import {arrow} from "./parts.js";

const sheets = calendar.filter(c => c.month);
let sheetAt = 0;

/* Which events fall on each day of a month: {17: [{e, mark}, …], …}. A round longer than a week marks only its first and last day. */
function busyDays(c) {
  const days = {};
  for (const {e, marks} of inMonth(c)) for (const m of marks) {
    const length = daysBetween(m.first, m.last);
    for (let d = 1; d <= new Date(c.year, c.month, 0).getDate(); d++) {
      const iso = isoOf(c.year, c.month, d);
      if (iso === m.first || iso === m.last || (length <= 7 && iso > m.first && iso < m.last)) (days[d] ??= []).push({e, m});
    }
  }
  return days;
}

/* Front: that month's calendar with every busy day filled in. Back: its events, announced dates first, then the ones to enter that month. */
function sheetHtml(c) {
  const {month, year, at} = c, busy = busyDays(c), name = monthName(month), rank = x => x.marks.some(m => m.sure) ? 0 : x.main ? 1 : 2;
  const list = inMonth(c).sort((a, b) => rank(a) - rank(b));
  const blanks = (new Date(year, month - 1, 1).getDay() + 6) % 7, length = new Date(year, month, 0).getDate();
  const cell = d => {
    const here = busy[d], isToday = isoOf(year, month, d) === today, cls = `d${isToday ? " now" : ""}`;
    if (!here) return `<span class="${cls}">${d}</span>`;
    const sure = here.some(x => x.m.sure), names = [...new Set(here.map(x => x.e.name))];
    return `<button class="${cls} ${sure ? "on" : "maybe"}" data-day="${d}" aria-pressed="false" aria-label="${d} ${name}: ${esc(names.join(", "))}">${d}${names.length > 1 ? `<span class="dots">${"<i></i>".repeat(Math.min(names.length, 4))}</span>` : ""}</button>`;
  };
  const count = list.length ? plural(list.length, "event") : "A quiet month", shown = list.length > 6 ? 5 : 6;
  const onNow = x => !x.marks.length && at === thisMonth && announced(x.e);
  const about = x => x.marks.length ? marksText(x.marks) : onNow(x)?.text || `Usually in ${name}`;
  return `<div class="sheet"><div class="face front">
      <p class="top"><b>${name}</b><span>${year}</span></p>
      <div class="days">${["M", "T", "W", "T", "F", "S", "S"].map(d => `<i aria-hidden="true">${d}</i>`).join("")}${"<span></span>".repeat(blanks)}${Array.from({length}, (_, i) => cell(i + 1)).join("")}</div>
      <p class="on-day" aria-live="polite">${dayLine(busy, 0)}</p>
      <p class="foot"><b>${count}</b><button class="flip">Turn over</button></p></div>
    <div class="face back-face" inert><p class="top"><b>${name}</b><button class="flip">Turn back</button></p>
      <ul>${list.slice(0, shown).map(x => `<li><a href="/${x.e.id}"><b>${esc(x.e.name)}</b><span${x.marks.some(m => m.sure) || onNow(x) ? ' class="sure"' : ""}>${esc(about(x))}</span></a></li>`).join("")}</ul>
      ${list.length ? "" : `<p class="quiet">Nothing here usually happens in ${name}. It's a good month to prepare for what comes next.</p><a class="all" href="/resources">See the resources</a>`}
      ${list.length > shown ? `<a class="all" href="/events#${monthId(month)}">See all ${list.length}</a>` : ""}</div></div>`;
}

/* The line under a card's calendar: what is on the chosen day, or what the two colours mean. */
function dayLine(busy, d) {
  if (!d) {
    const all = Object.values(busy).flat(), key = (cls, text) => `<span><i class="key ${cls}"></i>${text}</span>`;
    return (all.some(x => x.m.sure) ? key("on", "Announced") : "") + (all.some(x => !x.m.sure) ? key("maybe", "Last time's date") : "");
  }
  const here = busy[d], names = [...new Set(here.map(x => x.e))];
  const what = e => here.filter(x => x.e === e).map(({m}) => `${small(m.what)(verb(m.what, !m.sure || m.last < today))}${m.sure ? "" : " last time"}`).join(", ");
  return names.slice(0, 2).map(e => `<span><a href="/${e.id}">${esc(e.name)}</a> ${esc(what(e))}</span>`).join("") + (names.length > 2 ? `<button class="flip">and ${names.length - 2} more</button>` : "");
}

/* Throws the top card of a stack aside while `draw` puts the next one in its place. */
export const topOf = stack => stack.querySelector(".sheet:not(.leaving)");
export function toss(stack, draw, step, from = 0, ms = 380) {
  stack.querySelectorAll(".leaving").forEach(x => x.remove());
  if (calm.matches) return draw();
  const old = topOf(stack), time = {duration: ms, easing: "cubic-bezier(.2,.8,.2,1)"};
  old.inert = true; draw();
  old.classList.remove("open"); old.classList.add("leaving"); old.style.transform = ""; stack.append(old);
  old.animate([{transform: `translateX(${from}px)`, opacity: 1}, {transform: `translateX(${from - 130 * step}px) rotate(${-9 * step}deg)`, opacity: 0}], time).finished.catch(() => {}).then(() => old.remove());
  topOf(stack).animate([{transform: "translateY(14px) scale(.95)"}, {transform: "none"}], time);
}

export function startDeck() {
  const stack = $("stack");
  sheetAt = Math.max(0, sheets.findIndex(c => c.month === read("sessionStorage", "month-card", 0)));
  /* The first few turns are slow enough to follow. After that they get out of the way. */
  let used = read("sessionStorage", "card-turns", 0);
  const speed = slow => used > 5 ? slow * .45 : slow;
  const spent = () => { used++; write("sessionStorage", "card-turns", used); stack.style.setProperty("--flip", `${speed(550)}ms`); };
  const top = () => topOf(stack);

  /* Pointing at a day shows what is on it. Pressing it keeps it there, so its links can be reached. */
  let busy = {}, kept = 0;
  const showDay = d => { top().querySelector(".on-day").innerHTML = dayLine(busy, d); };
  function keepDay(d) {
    kept = d === kept ? 0 : d;
    top().querySelectorAll("[data-day]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.day === kept));
    showDay(kept);
  }
  const draw = () => {
    stack.innerHTML = sheetHtml(sheets[sheetAt]); busy = busyDays(sheets[sheetAt]); kept = 0; showDay(0);
    $("deck-at").textContent = `${monthName(sheets[sheetAt].month)}, ${sheetAt + 1} of ${sheets.length}`;
  };
  stack.addEventListener("pointerover", ev => { if (ev.pointerType === "mouse" && start === null) { const b = ev.target.closest("[data-day]"); if (b || ev.target.closest(".days")) showDay(b ? +b.dataset.day : kept); } });
  stack.addEventListener("focusin", ev => { const b = ev.target.closest("[data-day]"); if (b) showDay(+b.dataset.day); });

  function flip(byKeyboard) {
    const sheet = top(), open = sheet.classList.toggle("open"), [front, back] = sheet.children;
    front.inert = open; back.inert = !open; spent();
    if (byKeyboard) (open ? back.querySelector("li a, .all") : front.querySelector(".foot .flip")).focus({preventScroll: true});
  }
  const springBack = from => { if (!calm.matches) top().animate([{transform: `translateX(${from}px)`}, {transform: `translateX(${-from * .18}px)`, offset: .55}, {transform: "none"}], {duration: 360, easing: "ease-out"}); };
  function go(step, from = 0) {
    if (!sheets[sheetAt + step]) return springBack(from || -step * 22);
    sheetAt += step; write("sessionStorage", "month-card", sheets[sheetAt].month);
    toss(stack, draw, step, from, speed(380)); spent();
  }
  $("deck-prev").onclick = () => go(-1);
  $("deck-next").onclick = () => go(1);
  $("deck").addEventListener("keydown", ev => { if (ev.key === "ArrowLeft") go(-1); else if (ev.key === "ArrowRight") go(1); else return; ev.preventDefault(); if (!$("deck").contains(document.activeElement)) $("deck-next").focus(); });

  /* The card follows the finger. Past the first and last month it resists, then springs back. */
  let start = null, by = 0, dragged = false;
  const pull = x => { const out = !sheets[sheetAt + (x < 0 ? 1 : -1)]; return out ? Math.sign(x) * 70 * (1 - 1 / (Math.abs(x) / 90 + 1)) : x; };
  stack.addEventListener("pointerdown", ev => { if (ev.button) return; start = ev.clientX; by = 0; dragged = false; });
  addEventListener("pointermove", ev => {
    if (start === null) return;
    const x = ev.clientX - start;
    if (!dragged && Math.abs(x) < 8) return;
    dragged = true; by = pull(x);
    const card = top(); card.style.transition = "none";
    card.style.transform = `translateX(${by}px) rotate(${by / 45}deg)${card.classList.contains("open") ? " rotateY(180deg)" : ""}`;
  });
  const drop = ev => {
    if (start === null) return;
    const x = ev.clientX - start; start = null;
    if (!dragged) return;
    const card = top(); card.style.transform = ""; card.style.transition = "";
    if (ev.type === "pointerup" && Math.abs(x) > 60 && sheets[sheetAt + (x < 0 ? 1 : -1)]) go(x < 0 ? 1 : -1, by);
    else if (!card.classList.contains("open")) springBack(by);
    setTimeout(() => { dragged = false; });
  };
  addEventListener("pointerup", drop); addEventListener("pointercancel", drop);
  stack.addEventListener("dragstart", ev => ev.preventDefault());
  stack.addEventListener("click", ev => {
    if (dragged) { ev.preventDefault(); return; }
    const b = ev.target.closest("[data-day]");
    if (b) keepDay(+b.dataset.day);
    else if (ev.target.closest(".flip") || (ev.target.closest(".front") && !ev.target.closest("a"))) flip(ev.detail === 0);
  });
  draw(); stack.style.setProperty("--flip", `${speed(550)}ms`);
  /* One small lift on the first visit, to show that the card turns. */
  if (!used && !calm.matches) top().animate([{transform: "none"}, {transform: "rotateY(-24deg)"}, {transform: "none"}], {duration: 1100, delay: 900, easing: "ease-in-out"});
}
/* As the build writes it: this month's card, already there before any script has run. */
export const deck = () => `<section class="deck" id="deck" aria-label="Events by month"><div class="stack" id="stack">${sheetHtml(sheets[0])}</div>
  <div class="turns"><button id="deck-prev" aria-label="Previous month">${arrow()}</button><p id="deck-at" aria-live="polite">${monthName(sheets[0].month)}, 1 of ${sheets.length}</p><button id="deck-next" aria-label="Next month">${arrow("right")}</button></div></section>`;
