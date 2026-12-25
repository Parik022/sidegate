/* Sidegate.
   Every page is its own HTML file. <body data-page="…" data-id="…"> says which one this is:
     index.html                      the front page
     events.html, events.html#april  the calendar, or one month of it
     flipkart-grid.html              one event
     flipkart-grid-stories.html      its stories
     flipkart-grid-resources.html    its resources
     story-prathamesh-parit.html     one story
     stories.html, resources.html    everything in one place
     login.html, account.html        signing in, and what is kept
     404.html                        shown at any wrong address          */
{
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const link = (url, text, cls = "") => `<a href="${esc(url)}"${cls ? ` class="${cls}"` : ""} target="_blank" rel="noopener">${esc(text)}</a>`;
const host = url => new URL(url).hostname.replace("www.", "");
const items = list => `<ul>${list.map(t => `<li>${esc(t)}</li>`).join("")}</ul>`;
const cap = s => s[0].toUpperCase() + s.slice(1);

const EVENTS = DATA.events;
const STORIES = EVENTS.flatMap(e => e.people.map(p => ({...p, event: e})));
const PAGE = document.body.dataset.page, ID = document.body.dataset.id;

/* ---------- dates ---------- */

/* Dates are "YYYY-MM-DD" text, so comparing them as text is safe in any time zone. */
const now = new Date();
const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
const day = iso => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`; };
const daysTo = iso => { const [y, m, d] = iso.split("-").map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5); };
const inDays = n => n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;

/* The calendar runs twelve months ahead from this month. Month 0 holds what is open all year. */
const calendar = [...Array.from({length: 12}, (_, i) => { const m = now.getMonth() + i; return {month: m % 12 + 1, year: now.getFullYear() + Math.floor(m / 12)}; }), {month: 0}];
const monthName = m => m ? MONTHS[m - 1] : "All year";
const monthId = m => monthName(m).toLowerCase().replace(" ", "-");
const yearOf = month => calendar.find(c => c.month === month).year;

/* The next announced date that has not passed, or null when there is only a guess. */
function announced(e) {
  const n = e.next; if (!n) return null;
  if (n.opens && n.opens > today) return {iso: n.opens, verb: "Opens"};
  if (n.closes && n.closes >= today) return {iso: n.closes, verb: n.opens ? "Open now, closes" : "Closes"};
  if (n.event && n.event[0] >= today) return {iso: n.event[0], verb: n.eventName || "Runs from"};
  return null;
}
/* An announced event sits in the month of its date, or in this month if it is open now. */
function monthsOf(e) {
  const a = announced(e); if (!a) return e.months;
  return [e.next.opens && e.next.opens <= today ? now.getMonth() + 1 : +a.iso.slice(5, 7)];
}
/* [headline, is it announced, extra lines] */
function dateParts(e, month) {
  if (month === 0) return [e.last, false, []];
  const a = announced(e), n = e.next;
  if (a) return [`${a.verb} ${day(a.iso)}`, true, [
    a.verb === "Opens" && n.closes ? `Closes ${day(n.closes)}` : "",
    a.verb.includes("lose") && n.event ? `Program starts ${day(n.event[0])}` : "",
    n.extra || "", n.unofficial ? "Date from an unofficial page" : ""].filter(Boolean)];
  if (e.unsure) return ["No new round found", false, [`Last time: ${e.last}`]];
  const passed = n && (n.opens && n.closes ? `${day(n.opens)} to ${day(n.closes)}` : n.closes ? `Closed ${day(n.closes)}` : `${n.eventName || "Ran"} ${day(n.event[0])}`);
  const last = passed || e.last;
  return [`Expected ${MONTHS[month - 1]} ${yearOf(month)}`, false, [!last ? "No past dates found yet" : last.startsWith("Usually") ? last : `Last time: ${last}`]];
}
function dateHtml(e, month = monthsOf(e)[0]) {
  const [text, sure, more] = dateParts(e, month);
  return `<p class="date"><b${sure ? ' class="sure"' : ""}>${esc(text)}</b>${more.map(t => `<span>${esc(t)}</span>`).join("")}</p>`;
}

/* ---------- what this browser remembers ---------- */

const read = (name, key, empty) => { try { return JSON.parse(window[name].getItem(key)) || empty; } catch { return empty; } };
const write = (name, key, value) => { try { window[name].setItem(key, JSON.stringify(value)); } catch {} };
let saved = read("localStorage", "saved-events", []);
const NO_FILTERS = {year: "", kind: "", type: "", who: "", text: "", story: false, saved: false};
const filters = {...NO_FILTERS, ...read("sessionStorage", "filters", {})};

/* Two bookmarks sit on top of each other. Saving blurs one into the other. */
const bookmark = '<span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 4h12v16l-6-4.5L6 20z"/></svg><svg viewBox="0 0 24 24"><path d="M6 4h12v16l-6-4.5L6 20z"/></svg></span>';
const saveButton = (e, cls = "") => { const on = saved.includes(e.id); return `<button class="save ${cls}" data-save="${e.id}" aria-pressed="${on}" aria-label="${on ? "Saved" : "Save"} ${esc(e.name)}">${bookmark}<span class="word">${on ? "Saved" : "Save"}</span></button>`; };
const calm = matchMedia("(prefers-reduced-motion: reduce)");
function pulse(el, ring) {
  if (!calm.matches) el.animate([{transform: "scale(1)", boxShadow: "0 0 0 0 rgb(255 90 31/.55)"}, {transform: "scale(1.07)", offset: .35}, {transform: "scale(1)", boxShadow: `0 0 0 ${ring}px rgb(255 90 31/0)`}], {duration: 420, easing: "ease-out"});
}
function markSave(b) {
  const on = saved.includes(b.dataset.save), word = on ? "Saved" : "Save";
  b.querySelector(".word").textContent = word; b.setAttribute("aria-pressed", on);
  b.setAttribute("aria-label", `${word} ${EVENTS.find(e => e.id === b.dataset.save).name}`);
}
function toggleSave(id) {
  const on = !saved.includes(id);
  saved = on ? [...saved, id] : saved.filter(x => x !== id);
  write("localStorage", "saved-events", saved);
  countSaved(); if (me) queueSync();
  if ($("list") && filters.saved) return drawList();
  document.querySelectorAll(`[data-save="${id}"]`).forEach(b => { markSave(b); if (on) pulse(b, 14); });
  if (on) pulse($("nav-saved"), 10);
}
const countSaved = () => { $("nav-saved").textContent = saved.length ? `Saved (${saved.length})` : "Saved"; };

/* ---------- pieces used on several pages ---------- */

const tags = e => [e.type, e.group ? `for ${e.group}` : e.women ? "women only" : "", e.colleges ? "selected colleges" : ""].filter(Boolean).join(", ");
const shortName = p => p.short || p.name;
const hasStories = e => e.people.length + e.more.length > 0;
const soonText = a => `${a.verb.replace("Open now, closes", "Closes")} ${inDays(daysTo(a.iso))}`;

const arrow = (cls = "") => `<svg class="arrow ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m7-7-7 7 7 7"/></svg>`;

/* trail: the pages above this one, [[file, text], …]. title may hold one <em>. side goes to the right of the title. */
const head = (trail, title, under, extra = "", side = "") => `<div class="backbar"><div class="wrap">
    <a class="back" href="${trail.length ? trail[trail.length - 1][0] : "index.html"}">${arrow()}Back</a>
    ${trail.length ? `<nav class="trail" aria-label="You are here"><ol>${trail.map(([to, text]) => `<li><a href="${to}">${esc(text)}</a></li>`).join("")}</ol></nav>` : ""}</div></div>
  <header class="head"><div class="wrap"><div><h1>${title}</h1>${under ? `<p class="lead">${esc(under)}</p>` : ""}${extra}</div>${side}</div></header>`;

/* A page torn off a wall calendar: the day once it is announced, only the month until then. */
function tearOff(e, cls = "") {
  const a = announced(e), month = monthsOf(e)[0];
  if (a) return `<p class="tear ${cls}"><span>${MONTHS[a.iso.slice(5, 7) - 1].slice(0, 3)}</span><b>${+a.iso.slice(8)}</b></p>`;
  return month ? `<p class="tear ${cls}"><span>${e.unsure ? "Last ran" : "Expected"}</span><b>${MONTHS[month - 1].slice(0, 3)}</b></p>` : `<p class="tear ${cls}"><span>Open</span><b>365</b></p>`;
}

const eventTrail = e => [["events.html", "Events"], [`events.html#${monthId(monthsOf(e)[0])}`, monthName(monthsOf(e)[0])]];
const eventTabs = (e, here) => `<nav class="tabs" aria-label="${esc(e.name)}"><div class="wrap">${
  [["", "Details"], hasStories(e) && ["-stories", `Stories (${e.people.length + e.more.length})`], ["-resources", "Resources"]].filter(Boolean)
    .map(([end, text]) => `<a href="${e.id}${end}.html"${end === here ? ' aria-current="page"' : ""}>${text}</a>`).join("")}</div></nav>`;

const storyCard = (p, showEvent = true) => `<article class="card story">
  ${showEvent ? `<p class="from">${esc(p.event.name)}</p>` : ""}<h3><a href="${p.id}.html">${esc(cap(shortName(p)))}</a></h3>
  <p class="result">${esc(p.result)}</p><p>${esc(p.did[0])}</p><p class="more" aria-hidden="true">Read the story</p></article>`;
/* One story on its own gets the full width, with more of what they did. */
const storyFeature = p => `<article class="card feature"><div><h3><a href="${p.id}.html">${esc(cap(shortName(p)))}</a></h3><p class="result">${esc(p.result)}</p><p class="more" aria-hidden="true">Read the story</p></div>${items(p.did.slice(0, 3))}</article>`;
const storyCards = (list, showEvent) => `<div class="cards">${list.map(p => storyCard(p, showEvent)).join("")}</div>`;

const resourceRows = list => `<ul class="res">${list.map(([title, url, why]) => `<li>${link(url, title)}<p>${esc(why || host(url))}</p></li>`).join("")}</ul>`;
const part = (title, body, cls = "") => `<section class="part ${cls}"><div class="wrap">${title ? `<h2>${title}</h2>` : ""}${body}</div></section>`;
const facts = rows => `<dl class="facts">${rows.filter(r => r[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
const options = (list, chosen) => list.map(([v, t]) => `<option value="${esc(v)}"${v === chosen ? " selected" : ""}>${esc(t)}</option>`).join("");
const typesOf = events => [["", "All types"], ...[...new Set(events.map(e => e.type))].map(t => [t, t])];
const YEARS = [["", "Any"], ["1", "First"], ["2", "Second"], ["3", "Third"], ["4", "Final"]];

/* ---------- front page ---------- */

function homePage() {
  const soon = EVENTS.map(e => ({e, a: announced(e)})).filter(x => x.a && daysTo(x.a.iso) <= 60).sort((x, y) => x.a.iso.localeCompare(y.a.iso)).slice(0, 6);
  const aims = [["bny-code-divas", "₹22 lakh", "a year, for women in final year"], ["razorpay-ai-buildathon", "₹75,000", "a month, as an AI intern in Bengaluru"], ["hackcellence", "₹75,000", "a month, for final-year interns"]];
  /* Three stories from three kinds of event, winners first. */
  const picks = [];
  for (const s of [...STORIES].sort((a, b) => b.result.startsWith("Won") - a.result.startsWith("Won") || b.links.length - a.links.length))
    if (picks.length < 3 && !picks.some(p => p.event.type === s.event.type)) picks.push(s);
  return `<header class="hero"><div class="wrap">
      <div><h1>Off-campus routes into <em>big companies</em></h1>
        <p class="sub">Hackathons, contests and programs you can enter without a campus drive.</p>
        <p class="lead">${EVENTS.length} events and ${STORIES.length} stories, for engineering students in India.</p>
        <div class="buttons"><a class="btn big" href="events.html">Browse events</a><a class="btn big line" href="stories.html">Read stories</a></div></div>
      <section class="deck" id="deck" aria-label="Events by month"><div class="stack" id="stack"></div>
        <div class="turns"><button id="deck-prev" aria-label="Previous month">${arrow()}</button><p id="deck-at" aria-live="polite"></p><button id="deck-next" aria-label="Next month">${arrow("right")}</button></div></section>
    </div></header>
    <main>
    ${soon.length ? part("Coming up", `<div class="cards">${soon.map(({e, a}) => `<article class="card dated">${tearOff(e)}<div><h3><a href="${e.id}.html">${esc(e.name)}</a></h3>
      <p>${esc(e.lead)}</p><p class="more">${soonText(a)}</p></div></article>`).join("")}</div>`) : ""}
    ${part("Worth aiming for", `<div class="cards">${aims.map(([id, big, small]) => { const e = EVENTS.find(x => x.id === id); return `<article class="card aim"><p class="big-figure">${big}</p><p>${small}</p><h3><a href="${id}.html">${esc(e.name)}</a></h3><p class="more" aria-hidden="true">${esc(dateParts(e, monthsOf(e)[0])[0])}</p></article>`; }).join("")}</div>`, "tint")}
    ${part("How people got through", `<p class="lead">Short versions of what they wrote themselves, with links to the full posts and their profiles.</p>${storyCards(picks)}
      <a class="btn line" href="stories.html">All ${STORIES.length} stories</a>`)}
    ${part("Which year are you in?", `<p class="lead">See only the events you can enter.</p><div class="buttons">${YEARS.slice(1).map(([v, t]) => `<a class="btn big line" href="events.html#year-${v}">${t} year</a>`).join("")}</div>`, "tint")}
    </main>`;
}

/* ---------- month cards on the front page ---------- */

const sheets = calendar.filter(c => c.month);
let sheetAt = Math.max(0, sheets.findIndex(c => c.month === read("sessionStorage", "month-card", 0)));

/* Front: that month's calendar with announced days filled in. Back: its events. */
function sheetHtml({month, year}) {
  const list = inOrder(EVENTS.filter(e => monthsOf(e).includes(month)));
  const marked = new Set(list.map(e => announced(e)?.iso).filter(iso => iso && +iso.slice(5, 7) === month).map(iso => +iso.slice(8)));
  const blanks = (new Date(year, month - 1, 1).getDay() + 6) % 7, days = new Date(year, month, 0).getDate();
  const isNow = month === now.getMonth() + 1 && year === now.getFullYear();
  const count = list.length ? `${list.length} event${list.length === 1 ? "" : "s"}` : "A quiet month", shown = list.length > 6 ? 5 : 6;
  return `<div class="sheet"><button class="face front" aria-label="${monthName(month)} ${year}, ${count}. Turn the card over to see them.">
      <span class="top"><b>${monthName(month)}</b><span>${year}</span></span>
      <span class="days">${["M", "T", "W", "T", "F", "S", "S"].map(d => `<i>${d}</i>`).join("")}${"<span></span>".repeat(blanks)}${Array.from({length: days}, (_, i) => `<span class="d${marked.has(i + 1) ? " on" : ""}${isNow && i + 1 === now.getDate() ? " now" : ""}">${i + 1}</span>`).join("")}</span>
      <span class="foot"><b>${count}</b><span class="flip">Turn over</span></span></button>
    <div class="face back-face" inert><p class="top"><b>${monthName(month)}</b><button class="flip">Turn back</button></p>
      <ul>${list.slice(0, shown).map(e => { const a = announced(e); return `<li><a href="${e.id}.html"><b>${esc(e.name)}</b><span${a ? ' class="sure"' : ""}>${a ? `${a.verb.replace("Open now, closes", "Closes")} ${day(a.iso).replace(/ \d{4}$/, "")}` : esc(e.lead)}</span></a></li>`; }).join("")}</ul>
      ${list.length ? "" : `<p class="quiet">Nothing here usually opens in ${monthName(month)}. It's a good month to prepare for what comes next.</p><a class="all" href="resources.html">See the resources</a>`}
      ${list.length > shown ? `<a class="all" href="events.html#${monthId(month)}">See all ${list.length}</a>` : ""}</div></div>`;
}

function startDeck() {
  const stack = $("stack"), ease = "cubic-bezier(.2,.8,.2,1)";
  /* The first few turns are slow enough to follow. After that they get out of the way. */
  let used = read("sessionStorage", "card-turns", 0);
  const speed = slow => used > 5 ? slow * .45 : slow;
  const spent = () => { used++; write("sessionStorage", "card-turns", used); stack.style.setProperty("--flip", `${speed(550)}ms`); };
  const top = () => stack.querySelector(".sheet:not(.leaving)");
  const draw = () => { stack.innerHTML = sheetHtml(sheets[sheetAt]); $("deck-at").textContent = `${monthName(sheets[sheetAt].month)}, ${sheetAt + 1} of ${sheets.length}`; };
  function flip(byKeyboard) {
    const sheet = top(), open = sheet.classList.toggle("open"), [front, back] = sheet.children;
    front.inert = open; back.inert = !open; spent();
    if (byKeyboard) (open ? back.querySelector("a, button") : front).focus({preventScroll: true});
  }
  const springBack = from => { if (!calm.matches) top().animate([{transform: `translateX(${from}px)`}, {transform: `translateX(${-from * .18}px)`, offset: .55}, {transform: "none"}], {duration: 360, easing: "ease-out"}); };
  function go(step, from = 0) {
    stack.querySelectorAll(".leaving").forEach(x => x.remove());
    if (!sheets[sheetAt + step]) return springBack(from || -step * 22);
    const old = top();
    sheetAt += step; write("sessionStorage", "month-card", sheets[sheetAt].month);
    if (calm.matches) return draw();
    old.inert = true; draw();
    const next = top(), time = {duration: speed(380), easing: ease};
    old.classList.remove("open"); old.classList.add("leaving"); old.style.transform = ""; stack.append(old);
    old.animate([{transform: `translateX(${from}px)`, opacity: 1}, {transform: `translateX(${from - 130 * step}px) rotate(${-9 * step}deg)`, opacity: 0}], time).finished.catch(() => {}).then(() => old.remove());
    next.animate([{transform: "translateY(14px) scale(.95)"}, {transform: "none"}], time);
    spent();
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
    if (ev.target.closest(".front, .flip")) flip(ev.detail === 0);
  });
  draw(); stack.style.setProperty("--flip", `${speed(550)}ms`);
  /* One small lift on the first visit, to show that the card turns. */
  if (!used && !calm.matches) top().animate([{transform: "none"}, {transform: "rotateY(-24deg)"}, {transform: "none"}], {duration: 1100, delay: 900, easing: "ease-in-out"});
}

/* ---------- the calendar ---------- */

/* Within a month: announced dates first, then events with a story, then events with a past date. */
function inOrder(list) {
  return list.sort((a, b) => (announced(a)?.iso || "9").localeCompare(announced(b)?.iso || "9") || (b.people.length > 0) - (a.people.length > 0) || !!b.last - !!a.last);
}

const matches = e =>
  (!filters.year || !e.years || e.years.includes(+filters.year)) &&
  (!filters.kind || e.kind === filters.kind) &&
  (!filters.type || e.type === filters.type) &&
  (filters.who !== "open" || (!e.women && !e.colleges)) &&
  (filters.who !== "women" || e.women) &&
  (!filters.story || e.people.length > 0) &&
  (!filters.saved || saved.includes(e.id)) &&
  (!filters.text || [e.name, e.about, e.who, e.lead, ...e.people.map(p => p.name)].join(" ").toLowerCase().includes(filters.text.trim().toLowerCase()));

/* events.html#saved and events.html#year-2 open the list already filtered. */
function filtersFromAddress() {
  const [what, value] = location.hash.slice(1).split("-");
  if (what === "saved") Object.assign(filters, NO_FILTERS, {saved: true});
  if (what === "year") Object.assign(filters, NO_FILTERS, {year: YEARS.some(y => y[0] === value) ? value : ""});
}

const eventsPage = () => `${head([], "Every event, <em>month by month</em>", "All by big companies or a direct route to them. A highlighted date has been announced, and the rest are expected.")}
  <main><div class="wrap"><div class="filters">
      <fieldset><legend>Your year of study</legend><div class="chips">${YEARS.map(([v, t]) => `<label><input type="radio" name="year" id="f-year-${v || 0}" value="${v}"${v === filters.year ? " checked" : ""}><span>${t}</span></label>`).join("")}</div></fieldset>
      <label for="f-text">Search<input id="f-text" type="search" placeholder="Event or person" autocomplete="off" value="${esc(filters.text)}"></label>
      <details class="more-filters"${filters.kind || filters.type || filters.who || filters.story ? " open" : ""}><summary><span id="more-word">More filters</span></summary><div>
        <label for="f-kind">Leads to<select id="f-kind">${options([["", "Anything"], ["offer", "Job, internship or pay"], ["interview", "Interviews"], ["experience", "Experience"]], filters.kind)}</select></label>
        <label for="f-type">Type<select id="f-type">${options(typesOf(EVENTS), filters.type)}</select></label>
        <label for="f-who">Who can apply<select id="f-who">${options([["", "All events"], ["open", "Open to everyone"], ["women", "Women only"]], filters.who)}</select></label>
        <div class="checks"><label for="f-story"><input id="f-story" type="checkbox"${filters.story ? " checked" : ""}>Has a story</label></div></div></details>
    </div>
    <p class="count"><span id="count" role="status"></span> <button class="btn line" id="clear">Clear filters</button></p></div>
    <nav class="months" aria-label="Months"><div class="wrap" id="months"></div></nav>
    <div class="wrap" id="remind" hidden></div>
    <div class="wrap" id="list"></div>
    ${part("Not running lately", `<ul class="res">${DATA.stopped.map(s => `<li>${link(s.source, s.name)}<p>${esc(s.notes)}</p></li>`).join("")}</ul>`, "tint")}</main>`;

/* Pressing a row opens it where it is. The page for the event is one more press away. */
const eventRow = (e, month) => { const box = `look-${e.id}-${month}`; return `<article class="row">
  <div class="line-1"><h3><button class="open" aria-expanded="false" aria-controls="${box}">${esc(e.name)}</button></h3><p class="lead-to">${esc(e.lead)}</p><p class="meta">${esc(tags(e))}</p></div>
  ${dateHtml(e, month)}${saveButton(e)}
  <div class="look" id="${box}" inert><div><div class="look-in"><p>${esc(e.about || "")}</p>
    <dl>${[["Who can apply", e.who], ["Team", e.team], ["First round", e.rounds.length ? `${e.rounds[0][0]}. ${e.rounds[0][1]}` : ""], ["First step", e.tips[0]]].filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    <p class="buttons"><a class="btn" href="${e.id}.html">Open the full page</a>${e.people.length ? `<a class="btn line" href="${e.people.length > 1 ? e.id + "-stories" : e.people[0].id}.html">${e.people.length > 1 ? `${e.people.length} stories` : `Read ${esc(cap(shortName(e.people[0])))}'s story`}</a>` : ""}</p></div></div></div></article>`; };
function openRow(row, on = !row.classList.contains("is-open")) {
  for (const x of $("list").querySelectorAll(".row.is-open")) if (x !== row) openRow(x, false);
  row.classList.toggle("is-open", on);
  row.querySelector(".open").setAttribute("aria-expanded", on);
  row.querySelector(".look").inert = !on;
  $("list").classList.toggle("staged", on);
}

function drawList() {
  const found = EVENTS.filter(matches);
  $("count").textContent = found.length === EVENTS.length ? `${found.length} events` : `${found.length} of ${EVENTS.length} events`;
  $("clear").hidden = found.length === EVENTS.length;
  $("list").classList.remove("staged");
  const more = ["kind", "type", "who", "story"].filter(k => filters[k]).length;
  $("more-word").textContent = more ? `More filters (${more})` : "More filters";
  const groups = calendar.map(c => ({...c, events: inOrder(found.filter(e => monthsOf(e).includes(c.month)))}));
  $("months").innerHTML = groups.map(g => `<a href="#${monthId(g.month)}"${g.events.length ? "" : ' class="none"'}>${g.month ? monthName(g.month).slice(0, 3) : "All year"}</a>`).join("");
  $("list").innerHTML = found.length
    ? groups.filter(g => g.events.length).map(g => `<section class="month" id="${monthId(g.month)}"><h2>${monthName(g.month)}${g.year ? ` <span>${g.year}</span>` : ""}</h2><div>${g.events.map(e => eventRow(e, g.month)).join("")}</div></section>`).join("")
    : `<p class="empty">${filters.saved && !saved.length ? "You haven't saved any events yet. Press Save beside an event to keep it here." : "No events match these filters."}</p>`;
  write("sessionStorage", "filters", filters);
  drawRemind();
  markMonth();
}

/* Above the saved events: how to get reminders, or where they go. */
function drawRemind() {
  const box = $("remind"); if (!box) return;
  box.hidden = !(server && filters.saved && saved.length);
  if (box.hidden) return;
  box.innerHTML = me ? `<div class="remind"><p>${me.reminders ? `Reminders go to <b>${esc(me.email)}</b> when an event opens, gets a date or is about to close.` : "Your reminders are off."}</p><a class="btn line" href="account.html">${me.reminders ? "Change this" : "Turn them on"}</a></div>`
    : `<div class="remind"><div><h2>Get an email before they close</h2><p>Sign in and we'll write to you when an event you saved opens, gets a date or is about to close.</p></div><a class="btn" href="login.html">Sign in for reminders</a></div>`;
}

/* ---------- accounts ---------- */

/* On claude.ai the site is only files. There the account pages can be looked at but not used. */
const preview = /claude|frame\.localhost$/.test(location.hostname);

/* Visits are counted by Vercel Web Analytics: no cookies, and nothing that names a person. */
if (!preview && location.protocol === "https:") {
  const counter = document.createElement("script");
  counter.defer = true; counter.src = "/_vercel/insights/script.js";
  document.head.append(counter);
}
let server = null, me = null;   // server is null until it has answered
const call = (path, method = "GET", body) => fetch(`api/${path}`, {method, headers: body ? {"content-type": "application/json"} : {}, body: body && JSON.stringify(body)});
const signedIn = () => read("localStorage", "signed-in", false);
function forget() { me = null; saved = []; for (const key of ["signed-in", "saved-events", "unsent"]) localStorage.removeItem(key); }

/* The account's list wins, except for changes made here that haven't reached it yet. */
async function syncSaved() {
  if (!me) return;
  write("localStorage", "unsent", true);
  try {
    const res = await call("me", "PUT", {events: saved});
    if (res.ok) localStorage.removeItem("unsent"); else if (res.status === 401) { me = null; localStorage.removeItem("signed-in"); drawAccountLink(); }
  } catch {}
}
let syncing = Promise.resolve();
const queueSync = () => { syncing = syncing.then(syncSaved); };

function drawAccountLink() {
  const a = $("nav-account");
  a.hidden = !server && !preview;
  a.textContent = me ? "Account" : "Sign in"; a.href = me ? "account.html" : "login.html";
  if (PAGE === "login" || PAGE === "account") a.setAttribute("aria-current", "page");
}
async function startAccounts() {
  if (PAGE === "login" && !preview) drawLogin();
  if (!preview) try {
    server = !!(await (await call("login")).json()).ready;
    /* Only ask who this is when someone has signed in here, or has just come from a sign-in link. */
    if (server && (signedIn() || PAGE === "account")) {
      const res = await call("me");
      if (res.ok) {
        me = await res.json(); write("localStorage", "signed-in", true);
        if (read("localStorage", "unsent", false)) queueSync(); else { saved = me.events; write("localStorage", "saved-events", saved); }
      } else if (res.status === 401) localStorage.removeItem("signed-in");
    }
  } catch { server ??= false; }
  drawAccountLink(); countSaved();
  document.querySelectorAll("[data-save]").forEach(markSave);
  if (PAGE === "events") { if (me && filters.saved) drawList(); else drawRemind(); }
  if (PAGE === "login" && (me || !server) && !sentTo) drawLogin();
  if (PAGE === "account") drawAccount();
}

const lostPage = () => `${head([], "Page not found")}<main><section class="part first"><div class="wrap"><p class="lead">The address may be mistyped, or the page may have moved.</p><p class="buttons"><a class="btn big" href="events.html">See all events</a></p></div></section></main>`;

const loginPage = () => `${head([], "Sign in")}<main><section class="part first"><div class="wrap split" id="login"></div></section></main>`;
let sentTo = "";
function drawLogin() {
  const n = saved.length;
  $("login").innerHTML = `${sentTo ? `<div id="link-sent" tabindex="-1"><h2>Check your inbox</h2><p class="lead">We sent a link to <b>${esc(sentTo)}</b>. Open it to finish signing in. It works for 30 minutes.</p>
      <p class="lead"><b>Not there in a minute? Look in spam</b> and press "Not spam", so your reminders reach your inbox too.</p>
      <p><button class="linkish" id="again">Use another address</button></p></div>`
    : me ? `<div><h2>You're signed in</h2><p class="lead">As ${esc(me.email)}.</p><p class="buttons"><a class="btn big" href="account.html">Go to your account</a></p></div>`
    : `<form id="login-form"><h2>Get a sign-in link by email</h2><p class="lead">There's no password. The first time, this makes your account.</p>
      <label for="l-email">Your email</label><input id="l-email" type="email" autocomplete="email" required maxlength="254" aria-describedby="l-said">
      <button class="btn big"${server !== false && !preview ? "" : " disabled"}>Send me a link</button><p class="said" id="l-said" role="alert">${server !== false && !preview ? "" : preview ? "This is a preview. Sign-in starts working once Sidegate is online." : "Sign-in isn't available right now. Try again later."}</p></form>`}
    <div><h2>What an account does</h2>${items([n ? `Keeps ${n === 1 ? "the event" : `the ${n} events`} you saved here, on every device.` : "Keeps the events you save, on every device.", "Emails you when one opens, gets a date or is about to close.", "Keeps your email address and saved events. It never asks for your name or a password.", "Can be deleted by you at any time."])}</div>`;
}
async function askForLink(form) {
  const button = form.querySelector("button"), email = $("l-email").value.trim();
  button.disabled = true; $("l-said").textContent = "";
  let error = "";
  try { const res = await call("login", "POST", {email, events: saved}); if (!res.ok) error = (await res.json()).error; }
  catch { error = "That didn't go through. Check your connection and try again."; }
  if (error) { $("l-said").textContent = error; button.disabled = false; return; }
  sentTo = email; drawLogin(); $("link-sent").focus();
}

const accountPage = () => `${head([], "Your account")}<main><section class="part first"><div class="wrap" id="account"><p class="lead">Getting your account…</p></div></section></main>`;
function drawAccount() {
  if (!me) { $("account").innerHTML = `<p class="lead">${server ? "You're not signed in." : preview ? "This is a preview. Accounts start working once Sidegate is online." : "Accounts aren't available right now. Try again later."}</p><p class="buttons"><a class="btn big" href="login.html">Sign in</a></p>`; return; }
  $("account").innerHTML = `${facts([["Email", esc(me.email)], ["Saved events", `<a href="events.html#saved">${me.events.length ? `See your ${me.events.length === 1 ? "saved event" : `${me.events.length} saved events`}` : "None yet"}</a>`]])}
    <label class="switch" for="a-reminders"><input id="a-reminders" type="checkbox" role="switch"${me.reminders ? " checked" : ""}><span>Email me about my saved events<small>When one opens, gets a date or is about to close. At most one email a day.</small></span></label>
    <p class="said" id="a-said" role="status"></p>
    <div class="buttons"><button class="btn line" id="sign-out">Sign out</button><button class="btn line" id="delete">Delete my account</button></div>
    <div class="sure-delete" id="sure" hidden><p>This deletes your email address and saved events for good.</p><div class="buttons"><button class="btn" id="delete-yes">Yes, delete it</button><button class="btn line" id="delete-no">Keep it</button></div></div>`;
}
async function leave(everything) {
  await syncing;
  const said = $("a-said");
  try { const res = await call(everything ? "me?account" : "me", "DELETE"); if (!res.ok && res.status !== 401) throw 0; }
  catch { said.textContent = "That didn't go through. Try again."; return; }
  forget(); countSaved(); drawAccountLink();
  $("account").innerHTML = `<p class="lead" tabindex="-1" id="bye">${everything ? "Your account and everything in it has been deleted." : "You're signed out. Your saved events are kept in your account."}</p><p class="buttons"><a class="btn big" href="events.html">Browse events</a></p>`;
  $("bye").focus();
}
async function setReminders(box) {
  box.disabled = true;
  try { const res = await call("me", "PUT", {reminders: box.checked}); if (!res.ok) throw 0; me = await res.json(); $("a-said").textContent = me.reminders ? "Reminders are on." : "Reminders are off."; }
  catch { box.checked = !box.checked; $("a-said").textContent = "That didn't save. Try again."; }
  box.disabled = false; box.focus();
}

/* ---------- one event ---------- */

function eventPage(e) {
  const month = monthsOf(e)[0];
  const all = calendar.flatMap(c => inOrder(EVENTS.filter(x => monthsOf(x)[0] === c.month))), at = all.indexOf(e);
  const src = [...new Map(e.sources.map(u => [host(u), u]))];
  const lists = [e.prizes.length && ["What you can get", e.prizes], e.tips.length && ["How to prepare", e.tips]].filter(Boolean);
  return `${head(eventTrail(e), esc(e.name), e.about || tags(e),
      `<div class="buttons">${e.official ? link(e.official, "Go to the event's page", "btn big") : `<a class="btn big" href="${e.id}-resources.html">See the resources</a>`}${saveButton(e, "btn big line")}</div>`, tearOff(e, "big-tear"))}
    ${eventTabs(e, "")}
    <main>
    ${part("", facts([["Can lead to", esc(e.lead)], ["Dates", dateHtml(e)], ["Who can apply", esc(e.who) + (e.group ? `. For ${e.group}` : e.women ? ". Women only" : "") + (e.colleges ? ". Selected colleges only" : "")],
      ["Team", esc(e.team)], ["Cost", esc(e.cost)], ["Good to know", e.note ? esc(e.note) : ""],
      ["Checked", e.check ? `Against ${link(e.check.url, "the official page", "src")} on ${day(e.check.on)}. ${esc(e.check.open)}` : "Not against an official page yet. These facts come from other sites, so confirm them before you apply."],
      ["Source", src.map(([h, u]) => link(u, h, "src")).join(", ")]]), "first")}
    ${e.rounds.length ? part("How it works", `<ol class="stages">${e.rounds.map(([t, d]) => `<li class="card"><h3>${esc(t)}</h3><p>${esc(d)}</p></li>`).join("")}</ol>`)
      : part("Still to add", `<p class="lead">We haven't found how people are chosen yet. ${e.official ? "Check the event's own page for now." : ""}</p>`)}
    ${lists.length ? `<section class="part tint"><div class="wrap split">${lists.map(([t, l]) => `<div><h2>${t}</h2>${items(l)}</div>`).join("")}</div></section>` : ""}
    ${e.people.length ? part("From people who did it", e.people.length > 1 ? storyCards(e.people.map(p => ({...p, event: e})), false) : storyFeature(e.people[0])) : ""}
    <nav class="pager" aria-label="Events before and after this one">${[[all[at - 1], "Before this", ""], [all[at + 1], "After this", "right"]].map(([x, when, side]) => x
      ? `<a href="${x.id}.html" class="${side}">${arrow(side)}<span><span>${when}, ${monthsOf(x)[0] ? "in " + monthName(monthsOf(x)[0]) : "all year"}</span><b>${esc(x.name)}</b></span></a>` : "<span></span>").join("")}</nav></main>`;
}

const eventStoriesPage = e => `${head([...eventTrail(e), [`${e.id}.html`, e.name]], `${esc(e.name)} <em>stories</em>`, "From people who won, placed high or got in.")}${eventTabs(e, "-stories")}
  <main>${e.people.length ? part("", e.people.length > 1 ? storyCards(e.people.map(p => ({...p, event: e})), false) : storyFeature(e.people[0]), "first") : ""}
  ${e.more.length ? part(e.people.length ? "More write-ups" : "Write-ups", resourceRows(e.more.map(([r, y, u]) => [cap(r) + (y ? `, ${y}` : ""), u, ""]))) : ""}</main>`;

function eventResourcesPage(e) {
  const written = e.people.map(p => [`${cap(shortName(p))}'s story`, p.story, p.result]);
  const own = [...e.own, ...written.filter(w => !e.own.some(o => o[1] === w[1]))];
  return `${head([...eventTrail(e), [`${e.id}.html`, e.name]], `${esc(e.name)} <em>resources</em>`, "What to use to prepare, starting with things made for this event.")}${eventTabs(e, "-resources")}
    <main>${own.length ? part("Made for this event", resourceRows(own)) : ""}
    ${e.learn.map((k, i) => part(esc(DATA.sets[k][0]), resourceRows(DATA.sets[k][1].filter(r => !e.own.some(o => o[1] === r[1]))), i % 2 === (own.length ? 0 : 1) ? "tint" : "")).join("")}</main>`;
}

/* ---------- stories ---------- */

function storyPage(p) {
  const e = p.event, others = [...STORIES.filter(x => x.event === e && x.id !== p.id), ...STORIES.filter(x => x.event !== e && x.event.type === e.type), ...STORIES.filter(x => x.event.type !== e.type)].slice(0, 3);
  return `${head([["stories.html", "Stories"], [`${e.id}-stories.html`, e.name]], esc(p.name), p.result, `<div class="buttons">${link(p.story, "Read it in their words", "btn big")}</div>`)}
    <main><section class="part first"><div class="wrap story-body"><div>${p.quote ? `<p class="quote">“${esc(p.quote)}”</p>` : ""}${p.sections.map(([h, list]) => `<section><h2>${esc(h)}</h2>${items(list)}</section>`).join("")}</div>
      <aside>${facts([["Event", `<a href="${e.id}.html">${esc(e.name)}</a>`], ["Next round", dateHtml(e)], ["Prepare", `<a href="${e.id}-resources.html">Resources for it</a>`],
        ["Their links", p.links.length ? p.links.map(([t, u]) => link(u, t)).join("") : "None in this write-up"]])}</aside></div></section>
    ${part("More stories", storyCards(others), "tint")}</main>`;
}

const storiesPage = () => `${head([], "How people <em>got through</em>", "In short. Each story links to the full write-up and to the profiles they shared.")}
  <main class="wrap"><div class="filters"><label for="s-type">Type of event<select id="s-type">${options(typesOf(STORIES.map(s => s.event)), "")}</select></label>
    <label for="s-text">Search<input id="s-text" type="search" placeholder="Name or event" autocomplete="off"></label></div><div id="stories-list"></div></main>`;
function drawStories() {
  const text = $("s-text").value.trim().toLowerCase(), type = $("s-type").value;
  const found = STORIES.filter(s => (!type || s.event.type === type) && (!text || [s.name, s.short, s.result, s.event.name].join(" ").toLowerCase().includes(text)));
  $("stories-list").innerHTML = found.length ? storyCards(found) : `<p class="empty">No stories match. Try another type or name.</p>`;
}

/* ---------- resources ---------- */

function resourcesPage() {
  const byName = EVENTS.filter(e => e.own.length).sort((a, b) => a.name.localeCompare(b.name));
  return `${head([], "What to <em>learn from</em>", "Free places to learn and practise. For one event, open its own list.")}
    <main>${part("For one event", `<ul class="picks">${byName.map(e => `<li><a href="${e.id}-resources.html">${esc(e.name)}</a></li>`).join("")}</ul>`)}
    ${Object.values(DATA.sets).map(([t, list], i) => part(esc(t), resourceRows(list), i % 2 ? "" : "tint")).join("")}</main>`;
}

/* ---------- months bar ---------- */

function markMonth() {
  if (!$("months")) return;
  const at = [...document.querySelectorAll(".month")].filter(s => s.getBoundingClientRect().top < 140).pop();
  document.querySelectorAll(".months a").forEach(a => {
    const on = at && a.hash === "#" + at.id;
    if (on && !a.hasAttribute("aria-current")) { const bar = $("months"); bar.scrollLeft = a.offsetLeft - bar.clientWidth / 2; }
    on ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
  });
}

/* ---------- draw this page ---------- */

const theEvent = EVENTS.find(e => e.id === ID), theStory = STORIES.find(s => s.id === ID);
if (PAGE === "events") filtersFromAddress();
$("page").innerHTML = {
  home: homePage, events: eventsPage, stories: storiesPage, resources: resourcesPage,
  event: () => eventPage(theEvent), "event-stories": () => eventStoriesPage(theEvent), "event-resources": () => eventResourcesPage(theEvent),
  story: () => storyPage(theStory), lost: lostPage, login: loginPage, account: accountPage,
}[PAGE]();
countSaved();
$("checked").textContent = `Last checked ${day(DATA.checked)}.`;
const section = PAGE === "story" || PAGE === "stories" ? "stories" : PAGE === "resources" ? "resources" : ["home", "lost", "login", "account"].includes(PAGE) ? "" : "events";
document.querySelector(`[data-nav="${section}"]`)?.setAttribute("aria-current", ["events", "stories", "resources"].includes(PAGE) ? "page" : "true");

$("page").addEventListener("click", ev => {
  const s = ev.target.closest("[data-save]"); if (s) return toggleSave(s.dataset.save);
  /* The whole row is the target, except its links and the opened part. */
  const row = ev.target.closest(".row");
  if (row && !ev.target.closest("a, .look") && !String(getSelection())) openRow(row);
});
/* Remember which pages were opened by a link on this site, for the Back button. */
const pageName = url => new URL(url).pathname.split("/").pop();
const openedHere = read("sessionStorage", "opened-here", []);
document.addEventListener("click", ev => {
  const a = ev.target.closest("a[href]");
  if (!a || a.target || a.matches(".back")) return;
  const name = pageName(a.href);
  if (!openedHere.includes(name)) { openedHere.push(name); write("sessionStorage", "opened-here", openedHere); }
});

/* Back returns to the page you came from. Opened from a shared link, it goes one level up instead. */
document.querySelector(".back")?.addEventListener("click", ev => {
  let fromHere = openedHere.includes(pageName(location.href)) || !!window.navigation?.canGoBack;
  try { fromHere ||= new URL(document.referrer).host === location.host; } catch {}
  fromHere &&= history.length > 1;
  if (fromHere && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) { ev.preventDefault(); history.back(); }
});
/* Start loading a page as soon as someone points at its link, so it opens at once. */
const fetched = new Set();
const early = ev => {
  const a = ev.target.closest?.("a[href]"), url = a && !a.target && a.href.split("#")[0];
  if (!url || fetched.has(url) || url === location.href.split("#")[0]) return;
  fetched.add(url);
  document.head.append(Object.assign(document.createElement("link"), {rel: "prefetch", href: url}));
};
for (const type of ["pointerover", "touchstart", "focusin"]) document.addEventListener(type, early, {passive: true});

/* The entrance plays on the first page of a visit only. */
if (!read("sessionStorage", "been-here", 0)) { document.body.classList.add("first-look"); write("sessionStorage", "been-here", 1); }
if (PAGE === "login") $("page").addEventListener("submit", ev => { ev.preventDefault(); askForLink(ev.target); });
if (PAGE === "login") $("page").addEventListener("click", ev => { if (ev.target.id === "again") { sentTo = ""; drawLogin(); $("l-email").focus(); } });
if (PAGE === "account") {
  $("page").addEventListener("change", ev => { if (ev.target.id === "a-reminders") setReminders(ev.target); });
  $("page").addEventListener("click", ev => {
    const id = ev.target.id;
    if (id === "sign-out") leave(false);
    if (id === "delete") { $("sure").hidden = false; $("delete-no").focus(); }
    if (id === "delete-no") { $("sure").hidden = true; $("delete").focus(); }
    if (id === "delete-yes") leave(true);
  });
}
if (PAGE === "home") startDeck();
if (PAGE === "stories") { drawStories(); $("page").addEventListener("input", drawStories); }
if (PAGE === "events") {
  addEventListener("keydown", ev => { const row = ev.key === "Escape" && document.querySelector(".row.is-open"); if (row) { openRow(row, false); row.querySelector(".open").focus(); } });
  const redraw = () => { $("page").innerHTML = eventsPage(); drawList(); };
  drawList();
  $("page").addEventListener("input", ev => {
    const key = ev.target.name || ev.target.id.split("-")[1];
    filters[key] = ev.target.type === "checkbox" ? ev.target.checked : ev.target.value;
    drawList();
  });
  $("page").addEventListener("click", ev => { if (ev.target.id === "clear") { Object.assign(filters, NO_FILTERS); redraw(); $("f-year-0").focus(); } });
  addEventListener("hashchange", () => { if (/^#(saved|year-)/.test(location.hash)) { filtersFromAddress(); redraw(); scrollTo(0, 0); } });
  let waiting = false;
  addEventListener("scroll", () => { if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; markMonth(); }); } }, {passive: true});
  /* The list is drawn by this script, so line up a linked month here, and once more when the fonts arrive. */
  const fresh = performance.getEntriesByType("navigation")[0]?.type !== "back_forward";
  const toMonth = () => document.querySelector(".month" + (location.hash || "#none"))?.scrollIntoView({behavior: "instant"});
  if (fresh) { toMonth(); const y = scrollY; document.fonts.ready.then(() => { if (Math.abs(scrollY - y) < 5) toMonth(); }); }
}
startAccounts();
}
