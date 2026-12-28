/* Every event, by month. */
import {$, clear, esc, link, plural, read, write} from "../util.js";
import {calendar, monthId, monthName} from "../dates.js";
import {DATA, EVENTS, YEARS, announced, dateHtml, forYear, inMonth, inOrder, leadsTo, marksText, shortName, tags} from "../events.js";
import {chips, draw, group, head, logos, options, part, saveButton, tearOff, typesOf} from "../parts.js";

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
  (!filters.text || [e.name, e.about, e.who, e.lead, ...e.by, ...e.backed, ...e.people.map(p => p.name)].join(" ").toLowerCase().includes(filters.text.trim().toLowerCase()));

/* The filters are part of the address, so a list can be sent to a friend: /events?year=2&type=Quant */
function fromAddress() {
  const q = new URLSearchParams(location.search);
  Object.assign(filters, NONE, Object.fromEntries([...q].filter(([k]) => k in NONE).map(([k, v]) => [k, typeof NONE[k] === "boolean" ? true : v])));
}
function toAddress() {
  const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v).map(([k, v]) => [k, v === true ? 1 : v]));
  history.replaceState(history.state, "", `/events${q.size ? `?${q}` : ""}${location.hash}`);
}

/* Beside the title: the year as twelve squares, with how much happens in each month. */
const yearTiles = () => `<nav class="year" aria-label="Events in each month">${calendar.filter(c => c.month).map(c => { const list = inMonth(c), sure = list.some(x => x.marks.some(m => m.sure));
  return `<a href="#${monthId(c.month)}"${sure ? ' class="on"' : ""}><b>${monthName(c.month).slice(0, 3)}</b><span>${plural(list.length, "event")}</span></a>`; }).join("")}</nav>`;

/* Pressing a row opens it where it is. The page for the event is one more press away. */
const eventRow = (e, month) => { const box = `look-${e.id}-${month}`; return `<article class="row">
  ${tearOff(e)}<div class="line-1"><h3><button class="open" aria-expanded="false" aria-controls="${box}">${esc(e.name)}</button></h3><p class="lead-to">${esc(e.lead)}</p><p class="meta">${esc(tags(e))}</p></div>
  ${logos(e)}${dateHtml(e, month)}${saveButton(e)}
  <div class="look" id="${box}" inert><div><div class="look-in"><p>${esc(e.about)}</p>
    <dl>${[["Who can apply", e.who], ["Team", e.team], ["First round", e.first?.[0] ?? e.rounds[0]?.join(". ")], ["First step", e.first?.[1] ?? e.tips[0]]].filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    <p class="buttons"><a class="btn" href="/${e.id}">Open the full page</a>${e.people.length ? `<a class="btn line" href="/${e.people.length > 1 ? `${e.id}-stories` : e.people[0].id}">${e.people.length > 1 ? `${e.people.length} stories` : `Read ${esc(shortName(e.people[0]))}'s story`}</a>` : ""}<button class="btn line" data-share="${e.id}">${draw("share")}Share</button></p></div></div></div></article>`; };
/* Events listed under another month that also have a day in this one. */
const alsoRows = (list, month) => list.length ? `<div class="also"><h3>Also in ${monthName(month)}</h3><ul>${list.map(({e, marks}) => `<li><a href="/${e.id}">${esc(e.name)}</a> <span>${esc(marksText(marks))}</span></li>`).join("")}</ul></div>` : "";

const found = () => EVENTS.filter(matches);
const groups = list => calendar.map(c => { const all = inMonth(c, list); return {...c, main: inOrder(all.filter(x => x.main).map(x => x.e)), also: all.filter(x => !x.main)}; });
const monthLinks = all => all.map(g => `<a href="#${monthId(g.month)}"${g.main.length || g.also.length ? "" : ' class="none"'}>${g.month ? monthName(g.month).slice(0, 3) : "All year"}</a>`).join("");
const listHtml = (list, all) => list.length
  ? all.filter(g => g.main.length || g.also.length).map(g => group(monthId(g.month), monthName(g.month), g.year, g.main.map(e => eventRow(e, g.month)).join("") + alsoRows(g.also, g.month))).join("")
  : `<div class="empty"><p>No events match these filters.</p><p class="buttons"><button class="btn line" data-clear>Clear them</button><a class="btn line" href="/suggest">Suggest an event</a></p></div>`;
const countText = list => list.length === EVENTS.length ? `${list.length} events` : `${list.length} of ${EVENTS.length} events`;

const filterForm = () => `<div class="filters" id="filters">
    ${chips("year", "Your year of study", YEARS.map(([v, t]) => [v, t]), filters.year)}
    <label for="f-text">Search<input id="f-text" name="text" type="search" placeholder="Event, company or person" autocomplete="off" value="${esc(filters.text)}"></label>
    <details class="more-filters"${filters.kind || filters.type || filters.who || filters.story || filters.open ? " open" : ""}><summary><span id="more-word">More filters</span></summary><div>
      <label for="f-kind">Leads to<select id="f-kind" name="kind">${options([["", "Anything"], ...Object.entries(leadsTo)], filters.kind)}</select></label>
      <label for="f-type">Type<select id="f-type" name="type">${options(typesOf(EVENTS), filters.type)}</select></label>
      <label for="f-who">Who can apply<select id="f-who" name="who">${options([["", "All events"], ["open", "Open to everyone"], ["women", "Women only"]], filters.who)}</select></label>
      <div class="checks"><label for="f-open"><input id="f-open" name="open" type="checkbox"${filters.open ? " checked" : ""}>Open now</label><label for="f-story"><input id="f-story" name="story" type="checkbox"${filters.story ? " checked" : ""}>Has a story</label></div></div></details></div>`;

export function html() {
  const list = found(), all = groups(list);
  return `${head([], "Every event, <em>month by month</em>", "All run or paid for by companies that hire. A highlighted date has been announced, and the rest are expected.", "", yearTiles())}
  <div class="content"><div class="wrap" id="filter-box">${filterForm()}</div>
    <div class="wrap"><p class="count"><span id="count" role="status">${countText(list)}</span><button class="btn line" id="clear" data-clear hidden>Clear filters</button><button class="btn line" data-calendar="" data-name="Add these dates" id="list-calendar">${draw("calendar")}Add to calendar</button></p></div>
    <nav class="months" aria-label="Months"><div class="wrap" id="months">${monthLinks(all)}</div></nav>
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
  const list = found(), all = groups(list), more = ["kind", "type", "who", "story", "open"].filter(k => filters[k]).length;
  $("count").textContent = countText(list);
  $("clear").hidden = list.length === EVENTS.length;
  $("more-word").textContent = more ? `More filters (${more})` : "More filters";
  $("months").innerHTML = monthLinks(all);
  $("list").innerHTML = listHtml(list, all);
  $("list").classList.remove("staged");
  $("list-calendar").dataset.calendar = list.length === EVENTS.length ? "" : filters.year && list.length === EVENTS.filter(e => forYear(e, filters.year)).length ? `year=${filters.year}` : `ids=${list.map(e => e.id).join(",")}`;
  $("list-calendar").hidden = !list.length;
  write("sessionStorage", "filters", filters);
  toAddress(); markMonth();
}
function markMonth() {
  const at = [...document.querySelectorAll(".group")].filter(s => s.getBoundingClientRect().top < 140).pop();
  document.querySelectorAll(".months a").forEach(a => {
    const on = at && a.hash === "#" + at.id;
    if (on && !a.hasAttribute("aria-current")) { const bar = $("months"); bar.scrollLeft = a.offsetLeft - bar.clientWidth / 2; }
    on ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
  });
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
    if (ev.target.closest("[data-clear]")) { Object.assign(filters, NONE); clear("sessionStorage", "filters"); $("filter-box").innerHTML = filterForm(); drawList(); $("year-0").focus(); return; }
    /* The whole row is the target, except its links and the opened part. */
    const row = ev.target.closest(".row");
    if (row && !ev.target.closest("a, .look, .save") && !String(getSelection())) openRow(row);
  });
  addEventListener("keydown", ev => { const row = ev.key === "Escape" && !document.querySelector("dialog[open], #menu") && document.querySelector(".row.is-open"); if (row) { openRow(row, false); row.querySelector(".open").focus(); } });
  let waiting = false;
  addEventListener("scroll", () => { if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; markMonth(); }); } }, {passive: true});
  line(); markMonth();
}
