/* Every event, by month. */
import {$, clear, esc, link, plural, read, write} from "../util.js";
import {calendar, monthId, monthName} from "../dates.js";
import {DATA, EVENTS, YEARS, announced, companiesOf, dateHtml, forYear, inMonth, inOrder, leadsTo, marksText, shortName, tags} from "../events.js";
import {eventWords, fit} from "../find.js";
import {followJump, markJump} from "../jump.js";
import {draw, group, head, jump, jumpLinks, logos, options, part, saveButton, tearOff, typesOf} from "../parts.js";

const NONE = {year: "", kind: "", type: "", who: "", text: "", story: false, open: false};
const filters = {...NONE};

const matches = e =>
  forYear(e, filters.year) &&
  (!filters.kind || e.kind === filters.kind) &&
  (!filters.type || e.type === filters.type) &&
  (filters.who !== "open" || (!e.women && !e.colleges)) &&
  (filters.who !== "women" || e.women) &&
  (!filters.story || e.people.length > 0) &&
  (!filters.open || announced(e)?.on) &&
  (!filters.text.trim() || fit(eventWords(e), filters.text));

/* The filters are part of the address, so a list can be sent to a friend: /events?year=2&type=Quant */
function fromAddress() {
  const q = new URLSearchParams(location.search);
  Object.assign(filters, NONE, Object.fromEntries([...q].filter(([k]) => k in NONE).map(([k, v]) => [k, typeof NONE[k] === "boolean" ? true : v])));
}
function toAddress() {
  const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v).map(([k, v]) => [k, v === true ? 1 : v]));
  history.replaceState(history.state, "", `/events${q.size ? `?${q}` : ""}${location.hash}`);
}

/* Whose it is, unless the name of the event already says so. */
const whose = e => { const others = companiesOf(e).filter(c => !e.name.includes(c)); return others.length ? `${others.join(", ")}. ` : ""; };
/* Pressing a row opens it where it is. The page for the event is one more press away. */
const eventRow = (e, month) => { const box = `look-${e.id}-${month}`; return `<article class="row">
  ${tearOff(e)}${logos(e)}<div class="what"><h3><button class="open" aria-expanded="false" aria-controls="${box}">${esc(e.name)}</button></h3><p class="meta">${esc(whose(e))}${esc(tags(e))}</p><p class="lead-to">${esc(e.lead)}</p></div>
  ${dateHtml(e, month)}${saveButton(e)}
  <div class="look" id="${box}" inert><div><div class="look-in"><p>${esc(e.about)}</p>
    <dl>${[["Who can apply", e.who], ["Team", e.team], ["First round", e.first?.[0] ?? e.rounds[0]?.join(". ")], ["First step", e.first?.[1] ?? e.tips[0]]].filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    <p class="buttons"><a class="btn" href="/${e.id}">Open the full page</a>${e.people.length ? `<a class="btn line" href="/${e.people.length > 1 ? `${e.id}-stories` : e.people[0].id}">${e.people.length > 1 ? `${e.people.length} stories` : `Read ${esc(shortName(e.people[0]))}'s story`}</a>` : ""}<button class="btn line" data-share="${e.id}">${draw("share")}Share</button></p></div></div></div></article>`; };
/* Events listed under another month that also have a day in this one. */
const alsoRows = (list, month) => list.length ? `<div class="also"><h3>Also in ${monthName(month)}</h3><ul>${list.map(({e, marks}) => `<li><a href="/${e.id}">${esc(e.name)}</a> <span>${esc(marksText(marks))}</span></li>`).join("")}</ul></div>` : "";

const found = () => EVENTS.filter(matches);
const groups = list => calendar.map(c => { const all = inMonth(c, list); return {...c, main: inOrder(all.filter(x => x.main).map(x => x.e)), also: all.filter(x => !x.main)}; });
const monthLinks = all => all.map(g => [monthId(g.month), g.month ? monthName(g.month).slice(0, 3) : "All year", g.main.length + g.also.length]);
const listHtml = (list, all) => list.length
  ? all.filter(g => g.main.length || g.also.length).map(g => group(monthId(g.month), monthName(g.month), g.year, g.main.map(e => eventRow(e, g.month)).join("") + alsoRows(g.also, g.month))).join("")
  : `<div class="empty"><p>No events match these filters.</p><p class="buttons"><button class="btn line" data-clear>Clear them</button><a class="btn line" href="/suggest">Suggest an event</a></p></div>`;
const countText = list => list.length === EVENTS.length ? `${list.length} events` : `${list.length} of ${EVENTS.length} events`;

const pick = (name, label, list) => `<select id="f-${name}" name="${name}" aria-label="${label}">${options(list, filters[name])}</select>`;
const toggle = (name, text) => `<label class="toggle"><input id="f-${name}" name="${name}" type="checkbox"${filters[name] ? " checked" : ""}>${text}</label>`;
const filterForm = (list = found()) => `<div class="filters" id="filters">
    <input id="f-text" name="text" type="search" aria-label="Search the events" placeholder="Event, company or person" autocomplete="off" value="${esc(filters.text)}">
    <div class="pick-row">${pick("year", "Your year of study", YEARS.map(([v, t]) => [v, `${t} year`]))}${pick("kind", "Leads to", [["", "Any outcome"], ...Object.entries(leadsTo)])}${pick("type", "Type of event", typesOf(EVENTS))}${pick("who", "Who can apply", [["", "Anyone"], ["open", "Open to all"], ["women", "Women only"]])}${toggle("open", "Open now")}${toggle("story", "Has a story")}</div>
    <p class="count"><span id="count" role="status">${countText(list)}</span><button class="btn line" id="clear" data-clear${list.length === EVENTS.length ? " hidden" : ""}>Clear</button><button class="btn line" data-calendar="" data-name="Add these dates" id="list-calendar" aria-label="Add these dates to your calendar" title="Add these dates to your calendar">${draw("calendar")}</button></p></div>`;

export function html() {
  const list = found(), all = groups(list);
  return `${head([], "Every event, <em>month by month</em>", `${EVENTS.length} of them, all run or paid for by companies that hire. A highlighted date has been announced, and the rest are expected.`)}
  <div class="content"><div class="wrap" id="filter-box">${filterForm(list)}</div>
    ${jump("Months", monthLinks(all))}
    <div class="wrap" id="list">${listHtml(list, all)}</div>
    ${part("Not running lately", `<ul class="rows">${(DATA.stopped || []).map(s => `<li>${link(s.source, s.name)}<p>${esc(s.notes)}</p></li>`).join("")}</ul>`, "tint", "stopped")}</div>`;
}

function openRow(row, on = !row.classList.contains("is-open")) {
  for (const x of $("list").querySelectorAll(".row.is-open")) if (x !== row) openRow(x, false);
  row.classList.toggle("is-open", on);
  row.querySelector(".open").setAttribute("aria-expanded", on);
  row.querySelector(".look").inert = !on;
  $("list").classList.toggle("staged", on);
}
function drawList() {
  const list = found(), all = groups(list);
  $("count").textContent = countText(list); $("clear").hidden = list.length === EVENTS.length;
  $("jump").innerHTML = jumpLinks(monthLinks(all));
  $("list").innerHTML = listHtml(list, all);
  $("list").classList.remove("staged");
  $("list-calendar").dataset.calendar = list.length === EVENTS.length ? "" : filters.year && list.length === EVENTS.filter(e => forYear(e, filters.year)).length ? `year=${filters.year}` : `ids=${list.map(e => e.id).join(",")}`;
  $("list-calendar").hidden = !list.length;
  write("sessionStorage", "filters", filters);
  toAddress(); markJump();
}

export function start() {
  fromAddress();
  if (!location.search) Object.assign(filters, NONE, read("sessionStorage", "filters", {}));
  if (Object.keys(NONE).some(k => filters[k])) { $("filter-box").innerHTML = filterForm(); drawList(); }
  const page = $("page"), line = () => { const h = location.hash && $(location.hash.slice(1)); if (h) h.scrollIntoView(); };
  page.addEventListener("input", ev => {
    if (!(ev.target.name in NONE)) return;
    filters[ev.target.name] = ev.target.type === "checkbox" ? ev.target.checked : ev.target.value;
    drawList();
  });
  page.addEventListener("click", ev => {
    if (ev.target.closest("[data-clear]")) { Object.assign(filters, NONE); clear("sessionStorage", "filters"); $("filter-box").innerHTML = filterForm(); drawList(); $("f-text").focus(); return; }
    /* The whole row is the target, except its links and the opened part. */
    const row = ev.target.closest(".row");
    if (row && !ev.target.closest("a, .look, .save") && !String(getSelection())) openRow(row);
  });
  addEventListener("keydown", ev => { const row = ev.key === "Escape" && !document.querySelector("dialog[open], #menu") && document.querySelector(".row.is-open"); if (row) { openRow(row, false); row.querySelector(".open").focus(); } });
  line(); followJump();
}
