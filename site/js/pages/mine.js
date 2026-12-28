/* My events: what is coming up, and how far you got with each one. */
import {$, cap, esc, plural} from "../util.js";
import {day, daysTo, inDays, noYear, span, today} from "../dates.js";
import {EVENTS, announced, comesAt, dateParts, eventOf, forYear, soonest} from "../events.js";
import {signedIn} from "../account.js";
import {addToCalendar} from "../share.js";
import {say} from "../notice.js";
import {draw, eventLines, head, logos, options, part, tearOff} from "../parts.js";
import {calendarName, calendarQuery, drawWays, ways} from "../reminders.js";
import {STEPS, followed, my, setStep, stepName, stepOf} from "../store.js";

/* The columns, and the button that moves an event to the next one. */
const COLUMNS = [
  ["saved", "Saved", "applied", "I applied"],
  ["applied", "Applied", "next", "I'm in the next round"],
  ["next", "Next round", "in", "I got in"],
  ["done", "Result", "", ""],
];
const isDone = step => step === "in" || step === "out";

/* Every announced day still to come, for the events you follow. The closing date doesn't matter once you have applied. */
const ahead = events => events.flatMap(e => e.dates.filter(([what, first, last]) => (last || first) >= today && !(what === "closes" && stepOf(e.id) !== "saved") && !isDone(stepOf(e.id))).map(([what, first, last]) => ({e, what, first, last})))
  .sort((a, b) => a.first.localeCompare(b.first));
const happens = ({what, first, last}) => first <= today && last ? `${what}, on until ${day(last)}` : what === "opens" || what === "closes" ? `${what} ${inDays(daysTo(first))}` : `${what}, ${inDays(daysTo(first))}`;
const comingUp = list => `<ol class="coming ahead">${list.slice(0, 8).map(x => `<li><b>${esc(noYear(span(x.first, x.last)))}</b><a href="/${x.e.id}">${esc(x.e.name)}</a><span>${esc(cap(happens(x)))}</span></li>`).join("")}</ol>`;

const card = (e, column) => { const step = stepOf(e.id), [, , next, move] = COLUMNS.find(c => c[0] === column), a = announced(e);
  return `<li class="track" data-id="${e.id}" draggable="true">${tearOff(e)}<div><h3><a href="/${e.id}">${esc(e.name)}</a></h3>
    <p>${step === "in" ? "You got in." : step === "out" ? "Not this time." : step === "saved" ? esc(a ? a.text : dateParts(e)[0]) : `${stepName(step)} on ${esc(noYear(day(my.events[e.id].on)))}`}</p>
    </div>${logos(e)}<div class="track-do">${next ? `<button class="btn line" data-move="${next}">${move}</button>` : step === "in" ? `<a class="btn line" href="/suggest?about=story&event=${e.id}">Share how you did it</a>` : ""}
      <label class="move" title="Move or remove"><span class="sr">Move ${esc(e.name)}</span>${draw("more")}<select data-select>${options([...STEPS.map(s => [s[0], s[1]]), ["", "Remove"]], step)}</select></label></div></li>`; };

function body() {
  const events = followed().map(eventOf).sort((a, b) => comesAt(a).localeCompare(comesAt(b)));
  if (!events.length) return part("", `<div class="nothing"><div><h2>Nothing here yet</h2><p class="lead">Press Save on any event and it lands here. Then mark the ones you applied to, and what came of them.</p>
      <p class="buttons"><a class="btn big" href="/plan">Plan my year</a><a class="btn big line" href="/events">Browse events</a></p></div>
      <div><h3>Closing next</h3>${eventLines(soonest().filter(x => x.a.what === "closes" && forYear(x.e, my.year)).slice(0, 4).map(x => x.e))}</div></div>`, "first");
  const next = ahead(events), at = column => events.filter(e => column === "done" ? isDone(stepOf(e.id)) : stepOf(e.id) === column), got = events.filter(e => stepOf(e.id) === "in").length;
  const applied = events.filter(e => stepOf(e.id) !== "saved").length;
  return `${part("", `<div class="mine-top"><section><h2>Coming up</h2>${next.length ? comingUp(next) : `<p class="lead">None of your events has a date yet.</p>`}</section>
      <section class="score"><p><b>${events.length}</b>saved</p><p><b>${applied}</b>applied to</p><p><b>${got}</b>got in</p></section></div>`, "first")}
    <section class="part tint board-part"><div class="wrap"><h2>How far you got</h2><div class="board">${COLUMNS.map(([id, name]) => { const list = at(id);
      return `<section class="column" data-column="${id}"><h3>${name} <span>${list.length}</span></h3><ul>${list.map(e => card(e, id)).join("") || `<li class="slot">${id === "saved" ? "Events you save" : id === "applied" ? "Move one here once you've applied" : id === "next" ? "Shortlisted, or called for a test or interview" : "Got in, or not this time"}</li>`}</ul></section>`; }).join("")}</div>
      <p class="buttons"><button class="btn line" id="mine-calendar">${draw("calendar")}Add these to your calendar</button><button class="btn line" id="mine-sheet">${draw("list")}Download as a spreadsheet</button></p></div></section>
    ${part("How should we tell you?", ways())}`;
}

export const html = () => `${head([], "My events", "What you saved, what you applied to, and what comes next.", {more: `<p class="kept" id="kept"></p>`})}<div class="content" id="mine">${part("", `<p class="lead">Getting your events…</p>`, "first")}</div>`;

const csv = rows => rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\r\n");
function download() {
  const rows = followed().map(eventOf).map(e => [e.name, stepName(stepOf(e.id)), my.events[e.id].on, dateParts(e)[0], e.lead, `${location.origin}/${e.id}`]);
  const file = new Blob(["\ufeff", csv([["Event", "How far", "Since", "Date", "Can lead to", "Page"], ...rows])], {type: "text/csv"});
  const a = Object.assign(document.createElement("a"), {href: URL.createObjectURL(file), download: "my-events.csv"});
  a.click(); URL.revokeObjectURL(a.href);
}

export function redraw() {
  $("mine").innerHTML = body(); drawWays();
  $("kept").innerHTML = my.account ? `Kept in your account, ${esc(my.account.email)}.` : signedIn() || !followed().length ? "" : `Kept in this browser only. <a href="/signup">Create an account</a> to have them everywhere.`;
}
export function start() {
  redraw();
  const move = (id, step) => {
    const e = eventOf(id), before = stepOf(id);
    if (before === step) return;
    setStep(id, step); redraw();
    const undo = {text: "Undo", do: () => { setStep(id, before); redraw(); }};
    say(step === "in" ? `Well done. ${e.name} is yours.` : step === "out" ? `Noted. ${plural(EVENTS.length, "event")} to go.` : step ? `${e.name}: ${stepName(step).toLowerCase()}` : `${e.name} removed`, step === "in" ? {text: "Share how you did it", to: `/suggest?about=story&event=${id}`} : undo);
    document.querySelector(`.track[data-id="${id}"] a`)?.focus({preventScroll: true});
  };
  const mine = $("mine"), idOf = el => el.closest(".track").dataset.id;
  mine.addEventListener("click", ev => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.move) move(idOf(b), b.dataset.move);
    if (b.id === "mine-calendar") addToCalendar(b, calendarQuery(), calendarName());
    if (b.id === "mine-sheet") download();
  });
  mine.addEventListener("change", ev => { if ("select" in ev.target.dataset) move(idOf(ev.target), ev.target.value); });
  /* With a mouse, a card can also be dragged to another column. */
  let held = null;
  mine.addEventListener("dragstart", ev => { const card = ev.target.closest?.(".track"); if (!card) return; held = card.dataset.id; ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", eventOf(held).name); mine.classList.add("dragging"); });
  mine.addEventListener("dragend", () => { held = null; mine.classList.remove("dragging"); mine.querySelectorAll(".over").forEach(x => x.classList.remove("over")); });
  mine.addEventListener("dragover", ev => { const c = held && ev.target.closest(".column"); if (!c) return; ev.preventDefault(); mine.querySelectorAll(".over").forEach(x => x !== c && x.classList.remove("over")); c.classList.add("over"); });
  mine.addEventListener("drop", ev => { const c = held && ev.target.closest(".column"); if (!c) return; ev.preventDefault(); move(held, c.dataset.column === "done" ? "in" : c.dataset.column); });
}
export const changed = by => { if (by !== "you") redraw(); };
