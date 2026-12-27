/* Sidegate.
   Every page is its own HTML file, made by data/make_data.py. <body data-page="…" data-id="…"> says which one this is:
     index.html                             the front page
     events.html, events.html#april         every event by month, or one month of it
     flipkart-grid.html                     one event
     flipkart-grid-stories.html             its stories
     flipkart-grid-resources.html           its resources
     story-prathamesh-parit.html            one story
     stories.html, resources.html           everything in one place
     signup.html, login.html, forgot.html   making an account and getting into it
     account.html, privacy.html             what is kept, and why
     404.html                               shown at any wrong address          */
{
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const link = (url, text, cls = "") => `<a href="${esc(url)}"${cls ? ` class="${cls}"` : ""} target="_blank" rel="noopener">${esc(text)}</a>`;
const host = url => new URL(url).hostname.replace("www.", "");
const items = list => `<ul class="bullets">${list.map(t => `<li>${esc(t)}</li>`).join("")}</ul>`;
const cap = s => s[0].toUpperCase() + s.slice(1);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const EVENTS = DATA.events;
const STORIES = EVENTS.flatMap(e => e.people.map(p => ({...p, event: e})));
const PAGE = document.body.dataset.page, ID = document.body.dataset.id;

/* ---------- dates ---------- */

/* Dates are "YYYY-MM-DD" text, so comparing them as text is safe in any time zone. */
const now = new Date();
const isoOf = (y, m, d) => [y, String(m).padStart(2, "0"), String(d).padStart(2, "0")].join("-");
const today = isoOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
const parts = iso => iso.split("-").map(Number);
const day = iso => { const [y, m, d] = parts(iso); return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`; };
const noYear = text => text.replace(/ \d{4}/g, "");
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const daysTo = iso => daysBetween(today, iso);
const inDays = n => n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
/* "12 to 14 Mar 2027", "28 Feb to 3 Mar 2027" */
function span(first, last = first) {
  if (first === last) return day(first);
  const [d, m, y] = day(first).split(" "), end = day(last), [, m2, y2] = end.split(" ");
  return `${d}${m === m2 && y === y2 ? "" : ` ${m}`}${y === y2 ? "" : ` ${y}`} to ${end}`;
}

/* Months are counted from year 0, so two of them can be subtracted. */
const monthNo = iso => { const [y, m] = parts(iso); return y * 12 + m; };
const thisMonth = monthNo(today);

/* The calendar runs twelve months ahead from this month. Month 0 holds what is open all year. */
const calendar = [...Array.from({length: 12}, (_, i) => { const at = thisMonth + i; return {at, month: (at - 1) % 12 + 1, year: Math.floor((at - 1) / 12)}; }), {month: 0}];
const monthName = m => m ? MONTHS[m - 1] : "All year";
const monthId = m => monthName(m).toLowerCase().replace(" ", "-");
const inCalendar = month => calendar.find(c => c.month === month);

/* An event's dates are [what, first day, last day]. `dates` have been announced, `before` are from last time.
   Two dates less than five months apart belong to the same run of an event. */
const SAME_RUN = 5;
const announcedNear = (e, at) => e.dates.some(([, first]) => Math.abs(monthNo(first) - at) < SAME_RUN);

/* The days to mark for an event. Where nothing is announced yet, last time's days stand in, moved to the coming year. */
function marksOf(e) {
  const mark = ([what, first, last = first], years) => {
    const move = iso => isoOf(...parts(iso).map((n, i) => i ? n : n + years)).replace("02-29", "02-28");
    return {what, first: move(first), last: move(last), sure: !years};
  };
  const old = e.unsure ? [] : e.before.map(d => mark(d, Math.max(0, Math.ceil((thisMonth - monthNo(d[1])) / 12))));
  return [...e.dates.map(d => mark(d, 0)), ...old.filter(m => !announcedNear(e, monthNo(m.first)))].sort((a, b) => a.first.localeCompare(b.first));
}
const MARKS = new Map(EVENTS.map(e => [e, marksOf(e)]));

/* "Opens 3 Feb, closes 16 Feb, Finale 12 to 14 Mar". A round keeps its capital, the verbs don't after the first. */
const VERBS = {opens: ["Opens", "Opened"], closes: ["Closes", "Closed"]};
const verb = (what, over = false) => VERBS[what]?.[+over] || what;
const small = what => VERBS[what] ? s => s.toLowerCase() : s => s;
const inWords = (days, over, from = 0) => days.map(([what, first, last], i) => { const word = verb(what, over(last || first)); return `${i + from ? small(what)(word) : word} ${span(first, last)}`; }).join(", ");
/* The marks of one event in one month: what is announced, then what happened last time. */
function marksText(marks) {
  const some = sure => marks.filter(m => m.sure === sure).map(m => [m.what, m.first, m.last]), sure = some(true), old = some(false);
  return noYear([sure.length ? inWords(sure, last => last < today) : "", old.length ? `Last time: ${inWords(old, () => true, 1)}` : ""].filter(Boolean).join(". "));
}

/* The next announced thing about an event, or null when there is only a guess. `on` is true while people can enter or it is running. */
function announced(e) {
  const date = what => e.dates.find(d => d[0] === what)?.[1], opens = date("opens"), closes = date("closes");
  const entry = closes || e.dates.find(d => d[0] !== "opens")?.[1];
  if (e.picked && entry < today) return null;     // only people who were picked go on from here
  const [what, first, last = first] = e.dates.find(d => (d[2] || d[1]) >= today) || [];
  if (!what) return null;
  if (what === "closes") return {what, iso: first, on: !!opens, text: `${opens ? "Open now, closes" : "Closes"} ${day(first)}`};
  if (first < today) return {what, iso: last, on: true, text: `${what} is on until ${day(last)}`};
  if (opens < today && !closes) return {what, iso: first, on: true, text: "Open now, no closing date given", noEnd: true};
  return {what, iso: first, on: false, text: `${verb(what)} ${span(first, last)}`};
}

/* The months an event is listed under: the month of its next date (this month if it is on), and later months it usually opens in. */
function monthsOf(e) {
  const a = announced(e); if (!a) return e.months;
  const here = (a.on ? thisMonth - 1 : monthNo(a.iso) - 1) % 12 + 1;
  return [here, ...e.months.filter(m => m && m !== here && !announcedNear(e, inCalendar(m).at))];
}
const mainMonth = e => monthsOf(e)[0];

/* [headline, is it announced, extra lines] */
function dateParts(e, month = mainMonth(e)) {
  const a = announced(e);
  if (a && month === mainMonth(e)) {
    const later = e.dates.filter(([what, first]) => first > a.iso || (first === a.iso && (a.noEnd || what !== a.what))).map(([what, first, last]) => `${verb(what)} ${span(first, last)}`);
    return [a.text, true, [...later, ...(e.unofficial ? ["Date from an unofficial page"] : [])]];
  }
  if (month === 0) return [e.last || "Open all year", false, []];
  if (e.unsure) return ["No new round found", false, [`Last time: ${e.last}`]];
  const last = e.last || inWords(e.dates, () => true);
  return [`Expected ${monthName(month)} ${inCalendar(month).year}`, false, [!last ? "No past dates found yet" : /^Usually/.test(last) ? last : `Last time: ${last}`]];
}
function dateHtml(e, month) {
  const [text, sure, more] = dateParts(e, month);
  return `<p class="date"><b${sure ? ' class="sure"' : ""}>${esc(text)}</b>${more.map(t => `<span>${esc(t)}</span>`).join("")}</p>`;
}

/* What one month of the calendar holds: [{e, marks, main}], in date order. A long round counts in the months where it starts and ends. */
function inMonth({at, month}, events = EVENTS) {
  const first = x => x.marks[0]?.first || "9";
  return events.map(e => ({e, main: monthsOf(e).includes(month), marks: at ? MARKS.get(e).filter(m => monthNo(m.first) === at || monthNo(m.last) === at) : []}))
    .filter(x => x.main || x.marks.length)
    .sort((a, b) => first(a).localeCompare(first(b)) || b.e.people.length - a.e.people.length);
}

/* ---------- what this browser remembers ---------- */

const read = (name, key, empty) => { try { return JSON.parse(window[name].getItem(key)) || empty; } catch { return empty; } };
const write = (name, key, value) => { try { window[name].setItem(key, JSON.stringify(value)); } catch {} };
const clear = (name, ...keys) => { try { for (const key of keys) window[name].removeItem(key); } catch {} };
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
  if (on) pulse($("nav-saved"), 6);
  if ($("remind-one")) drawRemindOne();
}
const countSaved = () => { $("nav-saved").textContent = saved.length ? `Saved (${saved.length})` : "Saved"; };

/* ---------- pieces used on several pages ---------- */

/* Small line drawings for the kinds of resource. */
const ICONS = {
  Practice: "m8 8-4 4 4 4m8-8 4 4-4 4M13.5 5l-3 14", Course: "M4 5h16v14H4zm6 4 5 3-5 3z", Book: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zm0 13a3 3 0 0 1 3-3h11",
  Reference: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14m5 12 4.5 4.5", "Write-up": "M6 3h8l4 4v14H6zm8 0v4h4M9 12h6m-6 4h6", Code: "M7 5v14M7 19c0-6 10-4 10-10M7 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4m10 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4M7 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
  Game: "M5 5h14v14H5zm4 4h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01", List: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01", Tool: "m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9", Page: "M4 5h16v14H4zm0 4h16M7 7h.01", Chat: "M4 5h16v11H11l-4 4v-4H4z",
};
ICONS.Video = ICONS.Course; ICONS.PDF = ICONS["Write-up"];
const icon = kind => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[kind]}"/></svg>`;
const kindOf = url => /discord/.test(url) ? "Chat" : /^https:\/\/(www\.)?github\.com/.test(url) ? "Code" : /youtu/.test(url) ? "Video" : /\.pdf$/i.test(url) ? "PDF" : /medium\.com|dev\.to|\/blog|geeksforgeeks|linkedin\.com/.test(url) ? "Write-up" : "Page";

const tags = e => [e.type, e.group ? `for ${e.group}` : e.women ? "women only" : "", e.colleges ? "selected colleges" : ""].filter(Boolean).join(", ");
const shortName = p => p.short ? cap(p.short) : p.name;
const isTeam = p => /^team /.test(p.short || "");
const storyCount = e => e.people.length + e.more.length;
const soonText = a => a.what === "closes" ? `Closes ${inDays(daysTo(a.iso))}` : a.on ? a.text : `${verb(a.what)} ${inDays(daysTo(a.iso))}`;
const soonest = () => EVENTS.map(e => ({e, a: announced(e)})).filter(x => x.a).sort((x, y) => x.a.iso.localeCompare(y.a.iso));

const arrow = (cls = "") => `<svg class="arrow ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m7-7-7 7 7 7"/></svg>`;

/* trail: the pages above this one, [[file, text], …]. */
const backBar = trail => `<div class="backbar"><div class="wrap">
    <a class="back" href="${trail.length ? trail[trail.length - 1][0] : "index.html"}">${arrow()}Back</a>
    ${trail.length ? `<nav class="trail" aria-label="You are here"><ol>${trail.map(([to, text]) => `<li><a href="${to}">${esc(text)}</a></li>`).join("")}</ol></nav>` : ""}</div></div>`;
/* title may hold one <em>. side goes to the right of the title. */
const head = (trail, title, under, extra = "", side = "") => `${backBar(trail)}
  <header class="head"><div class="wrap"><div><h1>${title}</h1>${under ? `<p class="lead">${esc(under)}</p>` : ""}${extra}</div>${side}</div></header>`;

/* A page torn off a wall calendar. For an event: the day once it is announced, only the month until then. For a story: the year, and how far they got. */
const tear = (top, big, cls = "") => `<p class="tear ${cls}${String(big).length > 4 ? " long" : ""}"><span>${esc(top)}</span><b>${esc(big)}</b></p>`;
const storyTear = (p, cls) => tear(p.when, p.got, cls);
function tearOff(e, cls = "") {
  const a = announced(e), month = mainMonth(e), page = (top, big) => tear(top, big, cls);
  if (a) {
    const what = !cls ? "" : a.what === "opens" || a.what === "closes" ? `${verb(a.what)} ` : a.on && !a.noEnd ? "Until " : "Starts ";     // only the big one has room for it
    return page(what + MONTHS[a.iso.slice(5, 7) - 1].slice(0, 3), +a.iso.slice(8));
  }
  return month ? page(e.unsure ? "Last ran" : "Expected", MONTHS[month - 1].slice(0, 3)) : page("Open", 365);
}

const eventTrail = e => [["events.html", "Events"], [`events.html#${monthId(mainMonth(e))}`, monthName(mainMonth(e))]];
const eventTabs = (e, here) => `<nav class="tabs" aria-label="${esc(e.name)}"><div class="wrap">${
  [["", "Details"], storyCount(e) && ["-stories", `Stories (${storyCount(e)})`], ["-resources", "Resources"]].filter(Boolean)
    .map(([end, text]) => `<a href="${e.id}${end}.html"${end === here ? ' aria-current="page"' : ""}>${text}</a>`).join("")}</div></nav>`;

const storyCard = (p, showEvent = true) => `<article class="card story">${storyTear(p)}<div><h3><a href="${p.id}.html">${esc(shortName(p))}</a></h3>
  ${showEvent ? `<p class="from">${esc(p.event.name)}</p>` : ""}<p class="hook">${esc(p.hook || p.did[0])}</p><p class="more" aria-hidden="true">Read the story</p></div></article>`;
/* One story on its own gets the full width, with more of what they did. */
const storyFeature = p => `<article class="card feature">${storyTear(p)}<div><h3><a href="${p.id}.html">${esc(shortName(p))}</a></h3><p class="result">${esc(p.result)}</p><p class="more" aria-hidden="true">Read the story</p></div>${items(p.did.slice(0, 3))}</article>`;
const storyCards = (list, showEvent) => list.length === 1 && !showEvent ? storyFeature(list[0]) : `<div class="cards${list.length === 2 ? " few" : ""}">${list.map(p => storyCard(p, showEvent)).join("")}</div>`;
const storiesOf = e => e.people.map(p => ({...p, event: e}));

/* links: [[title, address, why, kind], …]. */
const lessons = links => `<ul class="lessons">${links.map(([title, url, why, kind = kindOf(url)]) => `<li class="card">${icon(kind)}<div><h3>${link(url, title)}</h3>${why ? `<p>${esc(why)}</p>` : ""}<p class="at">${kind} at ${host(url)}</p></div></li>`).join("")}</ul>`;
/* A heading that stays beside its list while you scroll. */
const group = (id, title, under, body) => `<section class="group"${id ? ` id="${id}"` : ""}><h2>${title}${under ? ` <span>${under}</span>` : ""}</h2><div>${body}</div></section>`;
/* Things that happen in order. Each is a text, or [name, text]. */
const steps = list => `<ol class="steps">${list.map(x => typeof x === "string" ? `<li><p>${esc(x)}</p></li>` : `<li><h3>${esc(x[0])}</h3><p>${esc(x[1])}</p></li>`).join("")}</ol>`;
const advice = (title, list) => `<section class="advice"><h2>${esc(title)}</h2>${items(list)}</section>`;
/* The twelve months, with the ones an event falls in filled in. */
function monthStrip(e) {
  const at = month => { const c = inCalendar(month), marks = MARKS.get(e).filter(m => monthNo(m.first) === c.at || monthNo(m.last) === c.at); return marks.some(m => m.sure) ? "on" : marks.length || monthsOf(e).includes(month) ? "maybe" : ""; };
  const filled = MONTHS.filter((_, i) => at(i + 1));
  return filled.length ? `<p class="strip" role="img" aria-label="${filled.join(", ")}">${MONTHS.map((m, i) => `<i class="${at(i + 1)}">${m[0]}</i>`).join("")}</p>` : "";
}

const part = (title, body, cls = "") => `<section class="part ${cls}"><div class="wrap">${title ? `<h2>${title}</h2>` : ""}${body}</div></section>`;
const facts = rows => `<dl class="facts">${rows.filter(r => r[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
const options = (list, chosen) => list.map(([v, t]) => `<option value="${esc(v)}"${v === chosen ? " selected" : ""}>${esc(t)}</option>`).join("");
const typesOf = events => [["", "All types"], ...[...new Set(events.map(e => e.type))].map(t => [t, t])];
const YEARS = [["", "Any"], ["1", "First"], ["2", "Second"], ["3", "Third"], ["4", "Final"]];

/* ---------- front page ---------- */

function homePage() {
  const soon = soonest().filter(x => daysTo(x.a.iso) <= 75).slice(0, 6);
  const aims = [["bny-code-divas", "₹22 lakh", "a year, for women in final year"], ["outreachy", "$7,000", "for three months of open source work"], ["razorpay-ai-buildathon", "₹75,000", "a month, as an AI intern in Bengaluru"]];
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
      <p>${esc(e.lead)}</p><p class="more">${esc(soonText(a))}</p></div></article>`).join("")}</div>`) : ""}
    ${part("Worth aiming for", `<div class="cards">${aims.map(([id, big, small]) => { const e = EVENTS.find(x => x.id === id); return `<article class="card aim"><p class="big-figure">${big}</p><p>${small}</p><h3><a href="${id}.html">${esc(e.name)}</a></h3><p class="more" aria-hidden="true">${esc(dateParts(e)[0])}</p></article>`; }).join("")}</div>`, "tint")}
    ${part("How people got through", `<p class="lead">Short versions of real posts and articles, with links to the full ones.</p>${storyCards(picks)}
      <a class="btn line" href="stories.html">All ${STORIES.length} stories</a>`)}
    ${part("Which year are you in?", `<p class="lead">See only the events you can enter.</p><div class="buttons">${YEARS.slice(1).map(([v, t]) => `<a class="btn big line" href="events.html#year-${v}">${t} year</a>`).join("")}</div>`, "tint")}
    </main>`;
}

/* ---------- month cards on the front page ---------- */

const sheets = calendar.filter(c => c.month);
let sheetAt = Math.max(0, sheets.findIndex(c => c.month === read("sessionStorage", "month-card", 0)));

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
      <p class="on-day" aria-live="polite"></p>
      <p class="foot"><b>${count}</b><button class="flip">Turn over</button></p></div>
    <div class="face back-face" inert><p class="top"><b>${name}</b><button class="flip">Turn back</button></p>
      <ul>${list.slice(0, shown).map(x => `<li><a href="${x.e.id}.html"><b>${esc(x.e.name)}</b><span${x.marks.some(m => m.sure) || onNow(x) ? ' class="sure"' : ""}>${esc(about(x))}</span></a></li>`).join("")}</ul>
      ${list.length ? "" : `<p class="quiet">Nothing here usually happens in ${name}. It's a good month to prepare for what comes next.</p><a class="all" href="resources.html">See the resources</a>`}
      ${list.length > shown ? `<a class="all" href="events.html#${monthId(month)}">See all ${list.length}</a>` : ""}</div></div>`;
}

/* The line under a card's calendar: what is on the chosen day, or what the two colours mean. */
function dayLine(busy, d) {
  if (!d) {
    const all = Object.values(busy).flat(), key = (cls, text) => `<span><i class="key ${cls}"></i>${text}</span>`;
    return (all.some(x => x.m.sure) ? key("on", "Announced") : "") + (all.some(x => !x.m.sure) ? key("maybe", "Last time's date") : "");
  }
  const here = busy[d], names = [...new Set(here.map(x => x.e))];
  const what = e => here.filter(x => x.e === e).map(({m}) => `${small(m.what)(verb(m.what, !m.sure || m.last < today))}${m.sure ? "" : " last time"}`).join(", ");
  return names.slice(0, 2).map(e => `<span><a href="${e.id}.html">${esc(e.name)}</a> ${esc(what(e))}</span>`).join("") + (names.length > 2 ? `<button class="flip">and ${names.length - 2} more</button>` : "");
}

/* Throws the top card of a stack aside while `draw` puts the next one in its place. */
const topOf = stack => stack.querySelector(".sheet:not(.leaving)");
function toss(stack, draw, step, from = 0, ms = 380) {
  stack.querySelectorAll(".leaving").forEach(x => x.remove());
  if (calm.matches) return draw();
  const old = topOf(stack), time = {duration: ms, easing: "cubic-bezier(.2,.8,.2,1)"};
  old.inert = true; draw();
  old.classList.remove("open"); old.classList.add("leaving"); old.style.transform = ""; stack.append(old);
  old.animate([{transform: `translateX(${from}px)`, opacity: 1}, {transform: `translateX(${from - 130 * step}px) rotate(${-9 * step}deg)`, opacity: 0}], time).finished.catch(() => {}).then(() => old.remove());
  topOf(stack).animate([{transform: "translateY(14px) scale(.95)"}, {transform: "none"}], time);
}

function startDeck() {
  const stack = $("stack");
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

/* ---------- every event, by month ---------- */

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

/* Beside the title: the year as twelve squares, with how much happens in each month. */
const yearTiles = () => `<nav class="year" aria-label="Events in each month">${calendar.filter(c => c.month).map(c => { const list = inMonth(c), sure = list.some(x => x.marks.some(m => m.sure));
  return `<a href="#${monthId(c.month)}"${sure ? ' class="on"' : ""}><b>${monthName(c.month).slice(0, 3)}</b><span>${plural(list.length, "event")}</span></a>`; }).join("")}</nav>`;

const eventsPage = () => `${head([], "Every event, <em>month by month</em>", "All by big companies or a direct route to them. A highlighted date has been announced, and the rest are expected.", "", yearTiles())}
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
    ${part("Not running lately", `<ul class="rows">${DATA.stopped.map(s => `<li>${link(s.source, s.name)}<p>${esc(s.notes)}</p></li>`).join("")}</ul>`, "tint")}</main>`;

/* Pressing a row opens it where it is. The page for the event is one more press away. */
const eventRow = (e, month) => { const box = `look-${e.id}-${month}`; return `<article class="row">
  <div class="line-1"><h3><button class="open" aria-expanded="false" aria-controls="${box}">${esc(e.name)}</button></h3><p class="lead-to">${esc(e.lead)}</p><p class="meta">${esc(tags(e))}</p></div>
  ${dateHtml(e, month)}${saveButton(e)}
  <div class="look" id="${box}" inert><div><div class="look-in"><p>${esc(e.about || "")}</p>
    <dl>${[["Who can apply", e.who], ["Team", e.team], ["First round", e.rounds.length ? `${e.rounds[0][0]}. ${e.rounds[0][1]}` : ""], ["First step", e.tips[0]]].filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    <p class="buttons"><a class="btn" href="${e.id}.html">Open the full page</a>${e.people.length ? `<a class="btn line" href="${e.people.length > 1 ? e.id + "-stories" : e.people[0].id}.html">${e.people.length > 1 ? `${e.people.length} stories` : `Read ${esc(shortName(e.people[0]))}'s story`}</a>` : ""}</p></div></div></div></article>`; };
/* Events listed under another month that also have a day in this one. */
const alsoRows = (list, month) => list.length ? `<div class="also"><h3>Also in ${monthName(month)}</h3><ul>${list.map(({e, marks}) => `<li><a href="${e.id}.html">${esc(e.name)}</a> <span>${esc(marksText(marks))}</span></li>`).join("")}</ul></div>` : "";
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
  const groups = calendar.map(c => { const all = inMonth(c, found); return {...c, main: inOrder(all.filter(x => x.main).map(x => x.e)), also: all.filter(x => !x.main)}; });
  const filled = groups.filter(g => g.main.length || g.also.length);
  $("months").innerHTML = groups.map(g => `<a href="#${monthId(g.month)}"${filled.includes(g) ? "" : ' class="none"'}>${g.month ? monthName(g.month).slice(0, 3) : "All year"}</a>`).join("");
  $("list").innerHTML = found.length
    ? filled.map(g => group(monthId(g.month), monthName(g.month), g.year, g.main.map(e => eventRow(e, g.month)).join("") + alsoRows(g.also, g.month))).join("")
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
  box.innerHTML = me ? `<div class="remind"><p>${me.reminders ? `Reminders go to <b>${esc(me.email)}</b> when an event opens, gets a date or is about to close.` : "Your reminders are off."}</p><a class="btn line" href="account.html">${me.reminders ? "See your next emails" : "Turn them on"}</a></div>`
    : `<div class="remind"><div><h2>Get an email before they close</h2><p>Make a free account and we'll write to you when an event you saved opens, gets a date or is about to close.</p></div><a class="btn" href="signup.html">Create an account</a></div>`;
}
function markMonth() {
  if (!$("months")) return;
  const at = [...document.querySelectorAll(".group")].filter(s => s.getBoundingClientRect().top < 140).pop();
  document.querySelectorAll(".months a").forEach(a => {
    const on = at && a.hash === "#" + at.id;
    if (on && !a.hasAttribute("aria-current")) { const bar = $("months"); bar.scrollLeft = a.offsetLeft - bar.clientWidth / 2; }
    on ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
  });
}

/* ---------- one event ---------- */

/* Puts an announced date in Google Calendar, for people who don't want an account. */
function calendarLink(e) {
  const a = announced(e); if (!a) return "";
  const [, first, last = first] = e.dates.find(d => d[0] === a.what), flat = iso => iso.replaceAll("-", "");
  const after = new Date(Date.parse(last) + 864e5).toISOString().slice(0, 10);   // the end day is not counted
  const ask = new URLSearchParams({action: "TEMPLATE", text: `${e.name}: ${verb(a.what).toLowerCase()}`, dates: `${flat(first)}/${flat(after)}`, details: `Dates can change, so check the event's own page first. ${location.origin}/${e.id}.html`});
  return link(`https://calendar.google.com/calendar/render?${ask}`, "Add to Google Calendar", "src");
}

function eventPage(e) {
  const all = calendar.flatMap(c => inOrder(EVENTS.filter(x => mainMonth(x) === c.month))), at = all.indexOf(e);
  const src = [...new Map(e.sources.filter(u => u !== e.check?.url).map(u => [host(u), u]))].map(([h, u]) => link(u, h)).join(", ");
  const who = [e.who, e.group && `For ${e.group}`, e.women && !/wom[ae]n/i.test(e.who) && "Women only", e.colleges && !/college/i.test(e.who) && "Selected colleges only"].filter(Boolean).join(". ");
  return `${head(eventTrail(e), esc(e.name), e.about || tags(e),
      `<div class="buttons">${e.official ? link(e.official, "Go to the event's page", "btn big") : `<a class="btn big" href="${e.id}-resources.html">See the resources</a>`}${saveButton(e, "btn big line")}</div><p class="remind-one" id="remind-one"></p>`, tearOff(e, "big-tear"))}
    ${eventTabs(e, "")}
    <main>
    <section class="part first"><div class="wrap two">
      <aside class="paper"><p class="gain"><span>Can lead to</span><b>${esc(e.lead)}</b></p>
        ${facts([["Dates", monthStrip(e) + dateHtml(e) + calendarLink(e)], ["Who can apply", esc(who)], ["Team", esc(e.team)], ["Cost", esc(e.cost)], ["Good to know", esc(e.note)]])}
        <p class="proof">${e.check ? `Checked against ${link(e.check.url, "the official page")} on ${day(e.check.on)}. ${esc(e.check.open)}` : "Not checked against an official page yet, so confirm it before you apply."}${src ? ` Other sources: ${src}.` : ""}</p></aside>
      <div>${e.rounds.length ? `<section><h2>How it works</h2>${steps(e.rounds)}</section>`
        : `<section><h2>Still to add</h2><p class="lead">We haven't found how people are chosen yet. ${e.official ? "Check the event's own page for now." : ""}</p></section>`}
        ${e.tips.length ? advice("How to prepare", e.tips) : ""}
        ${e.prizes.length ? `<section><h2>What you can get</h2>${items(e.prizes)}</section>` : ""}</div>
    </div></section>
    ${e.people.length ? part("From people who did it", storyCards(storiesOf(e), false), "tint") : ""}
    <nav class="pager" aria-label="Events before and after this one">${[[all[at - 1], "Before this", ""], [all[at + 1], "After this", "right"]].map(([x, when, side]) => x
      ? `<a href="${x.id}.html" class="${side}">${arrow(side)}<span><span>${when}, ${mainMonth(x) ? "in " + monthName(mainMonth(x)) : "all year"}</span><b>${esc(x.name)}</b></span></a>` : "<span></span>").join("")}</nav></main>`;
}
/* Under the Save button once an event is saved: whether an email will come. */
function drawRemindOne() {
  $("remind-one").innerHTML = !server || !saved.includes(ID) ? ""
    : me ? (me.reminders ? `We'll email ${esc(me.email)} about this one.` : `Saved. Your reminders are off. <a href="account.html">Turn them on</a>`)
    : `Saved in this browser. <a href="signup.html">Create an account</a> to get an email before it closes.`;
}

const eventStoriesPage = e => `${head([...eventTrail(e), [`${e.id}.html`, e.name]], `${esc(e.name)} <em>stories</em>`, "From people who won, placed high or got in.", "", tearOff(e, "big-tear"))}${eventTabs(e, "-stories")}
  <main>${e.people.length ? part("", storyCards(storiesOf(e), false), "first") : ""}
  ${e.more.length ? part(e.people.length ? "More write-ups" : "Write-ups", lessons(e.more.map(([r, y, u]) => [cap(r) + (y ? `, ${y}` : ""), u, "", "Write-up"]))) : ""}</main>`;

function eventResourcesPage(e) {
  const written = e.people.map(p => [`${shortName(p)}'s story`, p.story, p.result, "Write-up"]);
  const own = [...e.own, ...written.filter(w => !e.own.some(o => o[1] === w[1]))], sets = e.learn.map(k => [k, DATA.sets[k]]);
  return `${head([...eventTrail(e), [`${e.id}.html`, e.name]], `${esc(e.name)} <em>resources</em>`, "What to use to prepare, starting with things made for this event.", "", tearOff(e, "big-tear"))}${eventTabs(e, "-resources")}
    <main class="wrap groups">${own.length ? group("", "Made for this event", "Past questions, code and stories.", lessons(own)) : ""}
    ${sets.map(([k, s]) => group(k, esc(s.title), esc(s.about), lessons(s.links.filter(r => !e.own.some(o => o[1] === r[1]))))).join("")}</main>`;
}

/* ---------- stories ---------- */

const storySection = ([title, list, kind]) => kind === "tips" ? advice(title, list) : `<section><h2>${esc(title)}</h2>${kind === "steps" ? steps(list) : list.length > 1 ? items(list) : `<p>${esc(list[0])}</p>`}</section>`;
function storyPage(p) {
  const e = p.event, others = [...STORIES.filter(x => x.event === e && x.id !== p.id), ...STORIES.filter(x => x.event !== e && x.event.type === e.type), ...STORIES.filter(x => x.event.type !== e.type)].slice(0, 3);
  return `${head([["stories.html", "Stories"], [`${e.id}-stories.html`, e.name]], esc(isTeam(p) ? shortName(p) : p.name), p.result, `${isTeam(p) ? `<p class="names">${esc(p.name)}</p>` : ""}<div class="buttons">${link(p.story, p.told ? `Read it ${p.told}` : "Read it in their words", "btn big")}</div>`, storyTear(p, "big-tear"))}
    <main><section class="part first"><div class="wrap two"><div>${p.quote ? `<p class="quote">“${esc(p.quote)}”</p>` : ""}${p.sections.map(storySection).join("")}</div>
      <aside class="paper"><p class="gain"><span>The event</span><b><a href="${e.id}.html">${esc(e.name)}</a></b><span>${esc(e.lead)}</span></p>
        ${facts([["Next round", monthStrip(e) + dateHtml(e)], ["Prepare", `<a href="${e.id}-resources.html">Resources for it</a>`], ["Their links", p.links.map(([t, u]) => link(u, t)).join("")]])}
        ${saveButton(e, "btn line")}</aside></div></section>
    ${part("More stories", storyCards(others), "tint")}</main>`;
}

/* The stories are listed by what came of them. */
const OUTCOMES = [["hired", "Got hired", "A job or an internship came out of it."], ["won", "Won", "First place, or one of the winners."], ["placed", "Placed high", "Reached the final or the top of the table."], ["in", "Got in", "Picked for a program that takes few people."]];
const newestFirst = (a, b) => (parseInt(b.when) || 0) - (parseInt(a.when) || 0);

/* Beside the title: one thing that someone did, on a card. Pressing Next shows another. */
const CARDS = ["story-prathamesh-parit", "story-team-casewizz", "story-tarun-singh", "story-archita-saha", "story-team-linear-utility", "story-harshitha-s-m", "story-sreekesh-iyer", "story-anket-kadam", "story-alessio-rubicini"].map(id => STORIES.find(s => s.id === id)).filter(Boolean);
let cardAt = 0;
const lessonCard = p => `<div class="sheet"><div class="face note"><div class="who">${storyTear(p)}<p><b>${esc(shortName(p))}</b><span>${esc(p.event.name)}</span></p></div>
  <p class="says">${esc(p.hook || p.did[0])}</p><p class="foot"><a href="${p.id}.html">Read the story</a><button class="flip" id="next-card">Next one</button></p></div></div>`;
function startCards() {
  const stack = $("cards"), draw = () => { stack.innerHTML = lessonCard(CARDS[cardAt]); };
  draw();
  stack.addEventListener("click", ev => {
    if (ev.target.id !== "next-card") return;
    cardAt = (cardAt + 1) % CARDS.length; toss(stack, draw, 1);
    topOf(stack).querySelector("#next-card").focus({preventScroll: true});
  });
}

const storiesPage = () => `${head([], "How people <em>got through</em>", `${STORIES.length} short versions of real posts and articles. Each one links to the full thing, and to the profiles people shared.`, "", `<div class="stack short" id="cards"></div>`)}
  <main class="wrap"><div class="filters"><fieldset><legend>What came of it</legend><div class="chips">${[["", "All"], ...OUTCOMES].map(([v, t]) => `<label><input type="radio" name="outcome" value="${v}"${v ? "" : " checked"}><span>${t} <small>${STORIES.filter(s => !v || s.kind === v).length}</small></span></label>`).join("")}</div></fieldset>
    <label for="s-type">Type of event<select id="s-type">${options(typesOf(STORIES.map(s => s.event)), "")}</select></label>
    <label for="s-text">Search<input id="s-text" type="search" placeholder="Name or event" autocomplete="off"></label></div><div id="stories-list" class="groups"></div></main>`;
function drawStories() {
  const text = $("s-text").value.trim().toLowerCase(), type = $("s-type").value, outcome = document.querySelector("[name=outcome]:checked").value;
  const found = STORIES.filter(s => (!type || s.event.type === type) && (!outcome || s.kind === outcome) && (!text || [s.name, s.short, s.result, s.event.name].join(" ").toLowerCase().includes(text)));
  $("stories-list").innerHTML = OUTCOMES.map(([kind, title, under]) => { const list = found.filter(s => s.kind === kind).sort(newestFirst); return list.length ? group("", title, under, storyCards(list, true)) : ""; }).join("")
    || `<p class="empty">No stories match. Try another type or name.</p>`;
}

/* ---------- resources ---------- */

/* Beside the title: a shelf with one book for each subject. */
const shelf = sets => `<nav class="shelf" aria-label="Subjects">${sets.map(([k, s]) => `<a href="#${k}">${esc(s.short)}</a>`).join("")}</nav>`;
function resourcesPage() {
  const sets = Object.entries(DATA.sets), usedBy = k => EVENTS.filter(e => e.learn.includes(k)).length;
  const own = EVENTS.filter(e => e.own.length).sort((a, b) => a.name.localeCompare(b.name));
  return `${head([], "What to <em>learn from</em>", "Free places to learn and practise, picked for the events here. Take a subject off the shelf, or go to one event's list.", `<div class="buttons"><a class="btn big line" href="#one-event">Find an event</a></div>`, shelf(sets))}
    <main><div class="wrap groups">${sets.map(([k, s]) => group(k, esc(s.title), `${esc(s.about)}<em>For ${plural(usedBy(k), "event")}</em>`, lessons(s.links))).join("")}</div>
    <section class="part tint" id="one-event"><div class="wrap"><h2>Made for one event</h2><p class="lead">Past questions, winning code and first-hand accounts, for the ones where we found some.</p>
      <ul class="picks">${own.map(e => `<li><a href="${e.id}-resources.html">${esc(e.name)}</a></li>`).join("")}</ul></div></section></main>`;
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
const NO_ANSWER = "That didn't go through. Check your connection and try again.";
/* [did it work, the answer]. Never throws, so a form always has something to say. */
async function ask(path, method = "GET", body) {
  try {
    const res = await fetch(`api/${path}`, {method, headers: body ? {"content-type": "application/json"} : {}, body: body && JSON.stringify(body)});
    return [res.ok, {status: res.status, ...await res.json().catch(() => ({}))}];
  } catch { return [false, {error: NO_ANSWER}]; }
}

/* <html class="in"> shows the links for someone who is signed in. shell.html sets it before the page is drawn. */
const signedIn = () => read("localStorage", "signed-in", false);
function setSignedIn(on) {
  if (on) write("localStorage", "signed-in", true); else { me = null; clear("localStorage", "signed-in"); }
  document.documentElement.classList.toggle("in", on);
}
function forget() { setSignedIn(false); saved = []; clear("localStorage", "saved-events", "unsent"); }

/* The account's list wins, except for changes made here that haven't reached it yet. */
async function syncSaved() {
  if (!me) return;
  write("localStorage", "unsent", true);
  const [ok, answer] = await ask("me", "PUT", {events: saved});
  if (ok) clear("localStorage", "unsent"); else if (answer.status === 401) setSignedIn(false);
}
let syncing = Promise.resolve();
const queueSync = () => { syncing = syncing.then(syncSaved); };

async function startAccounts() {
  if (!preview) {
    const [ok, answer] = await ask("login");
    server = ok && !!answer.ready;
    /* Only ask who this is when someone has signed in here. */
    if (server && (signedIn() || PAGE === "account")) {
      const [known, account] = await ask("me");
      if (known) {
        me = account; setSignedIn(true);
        if (read("localStorage", "unsent", false)) queueSync(); else { saved = me.events; write("localStorage", "saved-events", saved); }
      } else if (account.status === 401) setSignedIn(false);
    }
  }
  countSaved();
  document.querySelectorAll("[data-save]").forEach(markSave);
  if (PAGE === "events") { if (me && filters.saved) drawList(); else drawRemind(); }
  if (PAGE === "event") drawRemindOne();
  if (AUTH[PAGE] && (me || !server)) drawAuth();
  if (PAGE === "account") drawAccount();
}

/* ---------- making an account, signing in, setting a new password ---------- */

const AUTH = {
  signup: {title: "Create your account", under: "Free. Your saved events on every device, and an email before they close.", button: "Create account", fresh: true,
    other: `Already have an account? <a href="login.html">Sign in</a>`},
  login: {title: "Sign in", under: "Welcome back.", button: "Sign in", fresh: false,
    other: `New here? <a href="signup.html">Create an account</a>`},
  forgot: {title: "Set a new password", under: "We'll email you a code to check that it's you.", button: "Email me a code", fresh: true,
    other: `Remembered it? <a href="login.html">Sign in</a>`},
};

/* While a code is on its way: {ticket, email, page, at}. Kept for this tab, so switching to the mail app doesn't lose the step. */
let code = read("sessionStorage", "code", null);
if (code && (code.page !== PAGE || Date.now() - code.at > 15 * 6e4)) code = null;
const setCode = value => { code = value; value ? write("sessionStorage", "code", value) : clear("sessionStorage", "code"); };

/* Beside the form: the email they would get, about a real event. */
function sampleLetter() {
  const ahead = soonest().filter(x => daysTo(x.a.iso) >= 7), x = ahead.find(x => x.e.kind !== "experience") || ahead[0] || {e: EVENTS[0]}, {e} = x;
  const text = x.a ? `${x.a.what === "opens" ? "opens" : x.a.what === "closes" ? "closes" : "starts"} in 7 days, on ${day(x.a.iso)}` : "closes in 7 days";
  return `<aside class="promise" aria-label="What you get"><div class="letter">
      <p class="letter-top"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21V5.5L14 3v18z"/><path d="M17 11h4v10h-4z"/></svg><span><b>Sidegate</b><span>to you</span></span><span>8:40 AM</span></p>
      <p class="letter-subject">${esc(e.name)} ${esc(text)}</p>
      <p>Hello,</p><p>Here is news about an event you saved on Sidegate:</p><p><span class="as-link">${esc(e.name)}</span> ${esc(text)}.</p></div>
    <ul class="plain"><li><b>Only about events you save.</b> When one opens, gets a date or is about to close.</li><li><b>At most one email a day,</b> and never at night.</li><li><b>One press stops them.</b> Every email has the link.</li></ul></aside>`;
}

const authPage = () => `${backBar([])}<main class="auth"><div class="wrap"><section class="auth-form" id="auth" aria-live="polite"></section>${sampleLetter()}</div></main>`;
function drawAuth() {
  const a = AUTH[PAGE], off = server === false || preview, changing = PAGE === "forgot" && me;
  $("auth").innerHTML = me && !changing ? `<h1>You're signed in</h1><p class="lead">As ${esc(me.email)}.</p><p class="buttons"><a class="btn big" href="account.html">Go to your account</a></p>`
    : code ? `<h1 tabindex="-1" id="code-title">Enter the code</h1><p class="lead">We sent six digits to <b>${esc(code.email)}</b>. The email comes from Sidegate and can take a minute.</p>
      <form id="code-form" novalidate><label for="c-code">Six-digit code</label>
        <input id="c-code" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required aria-describedby="said">
        <p class="said" id="said" role="alert"></p>
        <button class="btn big">${PAGE === "forgot" ? "Set password and sign in" : "Finish"}</button></form>
      <div class="hint"><p><b>Nothing there? Look in your spam folder</b> and press "Not spam". Then your reminders will reach your inbox too.</p>
        <p><button class="linkish" id="again">Send a new code</button><button class="linkish" id="other">Use another email</button></p></div>`
    : `<h1>${a.title}</h1><p class="lead">${a.under}</p>
      <form id="auth-form" novalidate><label for="a-email">Email</label>
        <input id="a-email" name="email" type="email" autocomplete="${a.fresh ? "email" : "username"}" required maxlength="254" value="${esc(changing ? me.email : read("sessionStorage", "email", ""))}">
        <div class="label-row"><label for="a-password">${PAGE === "forgot" ? "New password" : "Password"}</label>${PAGE === "login" ? `<a href="forgot.html">Forgot it?</a>` : ""}</div>
        <div class="with-button"><input id="a-password" name="password" type="password" autocomplete="${a.fresh ? "new-password" : "current-password"}" required maxlength="200"${a.fresh ? ' aria-describedby="rule"' : ""}><button type="button" id="peek" aria-pressed="false" aria-label="Show password">Show</button></div>
        ${a.fresh ? `<p class="rule" id="rule">At least 8 characters.</p>` : ""}
        <p class="said" id="said" role="alert">${off ? preview ? "This is a preview. Accounts work on the live site." : "Accounts aren't available right now. Try again in a few minutes." : ""}</p>
        <button class="btn big"${off ? " disabled" : ""}>${a.button}</button></form>
      <p class="other">${changing ? `<a href="account.html">Keep the one you have</a>` : a.other}</p>
      ${PAGE === "signup" ? `<p class="small">We'll send a code to check your email, then reminders about the events you save. <a href="privacy.html">What we keep and why</a></p>` : ""}`;
}

/* Runs a request with the form's button switched off, and shows what went wrong beside the field it is about. */
async function send(form, path, body) {
  const button = form.querySelector(".btn"), word = button.textContent;
  complain(""); button.disabled = true; button.textContent = "One moment…";
  const [ok, answer] = await ask(path, "POST", body);
  button.disabled = false; button.textContent = word;
  if (!ok) complain(answer.error || NO_ANSWER, answer.field && $(`a-${answer.field}`) || form.querySelector("input.code"));
  return [ok, answer];
}
function complain(text, field) {
  $("said").textContent = text;
  document.querySelectorAll("#auth [aria-invalid]").forEach(x => x.removeAttribute("aria-invalid"));
  if (field) { field.setAttribute("aria-invalid", "true"); field.focus(); field.select?.(); }
}
const looksRight = email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

async function submitAuth(form) {
  const email = $("a-email").value.trim(), password = $("a-password").value;
  if (!looksRight(email)) return complain("Enter your email address, like name@example.com.", $("a-email"));
  if (!password) return complain("Enter your password.", $("a-password"));
  if (AUTH[PAGE].fresh && password.length < 8) return complain("Use at least 8 characters.", $("a-password"));
  write("sessionStorage", "email", email);
  if (PAGE === "login") {
    const [ok] = await send(form, "login", {email, password, events: saved});
    if (ok) welcome();
    return;
  }
  const [ok, answer] = await send(form, "code", {email, password});
  if (!ok) return;
  setCode({ticket: answer.ticket, email, page: PAGE, at: Date.now()});
  drawAuth(); $("c-code").focus();
}
async function submitCode(form) {
  const digits = $("c-code").value.replace(/\D/g, "");
  if (digits.length !== 6) return complain("The code has six digits.", $("c-code"));
  const [ok, answer] = await send(form, "join", {ticket: code.ticket, code: digits, events: saved});
  if (ok) { write("sessionStorage", "new-account", PAGE === "signup"); return welcome(); }
  if (answer.over) { setCode(null); drawAuth(); complain(answer.error); }
}
function welcome() { setCode(null); clear("sessionStorage", "email"); clear("localStorage", "unsent"); setSignedIn(true); location.assign("account.html"); }
function startAuth() {
  drawAuth();
  const box = $("auth");
  box.addEventListener("submit", ev => { ev.preventDefault(); ev.target.id === "code-form" ? submitCode(ev.target) : submitAuth(ev.target); });
  box.addEventListener("input", ev => { if (ev.target.id === "c-code" && ev.target.value.replace(/\D/g, "").length === 6) ev.target.form.requestSubmit(); });
  box.addEventListener("click", ev => {
    const id = ev.target.id;
    if (id === "peek") {
      const field = $("a-password"), show = field.type === "password";
      field.type = show ? "text" : "password"; ev.target.textContent = show ? "Hide" : "Show"; ev.target.setAttribute("aria-pressed", show);
    }
    if (id === "again" || id === "other") {
      setCode(null); if (id === "other") clear("sessionStorage", "email");
      drawAuth(); $(id === "other" ? "a-email" : "a-password").focus();
      if (id === "again") $("said").textContent = "Type your password again and we'll send a new code.";
    }
  });
}

/* ---------- your account ---------- */

const accountPage = () => `${head([], "Your account")}<main><section class="part first"><div class="wrap" id="account"><p class="lead">Getting your account…</p></div></section></main>`;
function drawAccount() {
  if (!me) {
    $("account").innerHTML = `<p class="lead">${server ? "You're not signed in." : preview ? "This is a preview. Accounts work on the live site." : "Accounts aren't available right now. Try again in a few minutes."}</p>
      <p class="buttons"><a class="btn big" href="login.html">Sign in</a><a class="btn big line" href="signup.html">Create an account</a></p>`;
    return;
  }
  const isNew = read("sessionStorage", "new-account", false), n = me.events.length; clear("sessionStorage", "new-account");
  const next = !me.reminders ? `<p class="lead">Your reminders are off, so nothing will be sent.</p>`
    : me.coming.length ? `<ol class="coming">${me.coming.map(c => `<li><b>${esc(noYear(day(c.on)))}</b><span><a href="${c.id}.html">${esc(c.name)}</a> ${esc(c.text)}</span></li>`).join("")}</ol>${n > me.coming.length ? `<p class="meta">The rest of your saved events have no date yet. We'll write as soon as one gets a date.</p>` : ""}`
    : `<p class="lead">${n ? "None of your saved events has a date yet. We'll write as soon as one gets a date." : `You haven't saved any events yet. <a href="events.html">Save a few</a> and their emails will be listed here.`}</p>`;
  $("account").innerHTML = `${isNew ? `<p class="welcome" role="status"><b>Your account is ready.</b> ${n ? "We'll email you about the events you saved." : "Save the events you want to hear about."}</p>` : ""}
    <div class="account"><section><h2>Your next emails</h2><div id="next">${next}</div>
        <p class="buttons"><button class="btn" id="send-list"${n ? "" : " disabled"}>Email me my list now</button><a class="btn line" href="events.html${n ? "#saved" : ""}">${n ? `See your ${n > 1 ? `${n} saved events` : "saved event"}` : "Browse events"}</a></p>
        <p class="said" id="said" role="status"></p></section>
      <section><h2>Settings</h2><p class="account-email">Signed in as <b>${esc(me.email)}</b></p>
        <label class="switch" for="reminders"><input id="reminders" type="checkbox" role="switch"${me.reminders ? " checked" : ""}><span>Email me about my saved events<small>At most one email a day.</small></span></label>
        <ul class="settings"><li><a href="forgot.html">Change your password</a></li><li><button class="linkish" id="sign-out">Sign out</button></li><li><button class="linkish" id="delete">Delete your account</button></li></ul>
        <div class="sure-delete" id="sure" hidden><p>This deletes your email address, password and saved events for good.</p><div class="buttons"><button class="btn" id="delete-yes">Yes, delete it</button><button class="btn line" id="delete-no">Keep it</button></div></div></section></div>`;
}
async function leave(everything) {
  await syncing;
  const [ok, answer] = await ask(everything ? "me?account" : "me", "DELETE");
  if (!ok && answer.status !== 401) { $("said").textContent = NO_ANSWER; return; }
  forget(); countSaved();
  $("account").innerHTML = `<p class="lead" tabindex="-1" id="bye">${everything ? "Your account and everything in it has been deleted." : "You're signed out. Your saved events are kept in your account."}</p><p class="buttons"><a class="btn big" href="events.html">Browse events</a></p>`;
  $("bye").focus();
}
async function setReminders(box) {
  box.disabled = true;
  const [ok, answer] = await ask("me", "PUT", {reminders: box.checked});
  if (ok) { me = answer; drawAccount(); }
  $("said").textContent = ok ? me.reminders ? "Reminders are on." : "Reminders are off." : answer.error || NO_ANSWER;
  if (!ok) { box.checked = !box.checked; box.disabled = false; }
  $("reminders").focus();
}
async function sendList(button) {
  button.disabled = true; $("said").textContent = "Sending…";
  await syncing;
  const [ok, answer] = await ask("send", "POST");
  $("said").textContent = ok ? `Sent to ${me.email}. If it isn't in your inbox in a minute, look in spam and press "Not spam".` : answer.error || NO_ANSWER;
  button.disabled = false;
}
function startAccount() {
  $("page").addEventListener("change", ev => { if (ev.target.id === "reminders") setReminders(ev.target); });
  $("page").addEventListener("click", ev => {
    const id = ev.target.id;
    if (id === "send-list") sendList(ev.target);
    if (id === "sign-out") leave(false);
    if (id === "delete") { $("sure").hidden = false; $("delete-no").focus(); }
    if (id === "delete-no") { $("sure").hidden = true; $("delete").focus(); }
    if (id === "delete-yes") leave(true);
  });
}

/* ---------- what we keep ---------- */

const privacyPage = () => `${head([], "What we keep and why", "Sidegate works without an account. This is what is stored if you make one, and what isn't.")}
  <main class="wrap groups reading">${[
    ["If you have an account", items(["Your email address, to sign you in and to send your reminders.", "Your password, scrambled so that nobody can read it, including us.", "The events you saved, and which reminders we already sent, so you never get one twice.", "A note that this browser is signed in. It lasts 90 days, or until you sign out."])],
    ["For a day at most", items(["The code we emailed you. It stops working after 15 minutes.", "A scrambled form of your network address when you ask for a code or type a wrong password, to stop people guessing."])],
    ["If you don't have an account", items(["The events you save stay in your own browser. We never see them.", "We count visits to each page. That uses no cookies and doesn't tell us who you are."])],
    ["Who else handles it", items(["Vercel runs the site and Neon keeps the database, in the United States. Gmail sends the emails.", "We don't sell or share your details, and there are no ads. The companies whose events are listed here never see them."])],
    ["Getting rid of it", `<p>You can <a href="account.html">delete your account</a> at any time, and everything above goes with it. Every reminder also has a link that stops them all.</p>`],
    ["Questions", `<p>Reply to any email from us, or <a href="https://github.com/Parik022/sidegate/issues/new/choose" target="_blank" rel="noopener">write on GitHub</a>. The site is a student project and its code is public there, so you can check all of this yourself.</p>`],
  ].map(([title, body]) => group("", title, "", body)).join("")}</main>`;

const lostPage = () => `${head([], "Page not found", "The address may be mistyped, or the page may have moved.", `<div class="buttons"><a class="btn big" href="events.html">See all events</a></div>`, tear("Page", 404, "big-tear"))}<main></main>`;

/* ---------- draw this page ---------- */

const theEvent = EVENTS.find(e => e.id === ID), theStory = STORIES.find(s => s.id === ID);
if (PAGE === "events") filtersFromAddress();
$("page").innerHTML = {
  home: homePage, events: eventsPage, stories: storiesPage, resources: resourcesPage,
  event: () => eventPage(theEvent), "event-stories": () => eventStoriesPage(theEvent), "event-resources": () => eventResourcesPage(theEvent),
  story: () => storyPage(theStory), signup: authPage, login: authPage, forgot: authPage, account: accountPage, privacy: privacyPage, lost: lostPage,
}[PAGE]();
countSaved();
$("checked").textContent = `Last checked ${day(DATA.checked)}.`;
const section = PAGE === "story" || PAGE === "stories" ? "stories" : PAGE === "resources" ? "resources" : PAGE.startsWith("event") ? "events" : "";
document.querySelector(`[data-nav="${section || PAGE}"]`)?.setAttribute("aria-current", section === PAGE || !section ? "page" : "true");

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

/* The month cards slide in on the first page of a visit only. */
if (!read("sessionStorage", "been-here", 0)) { document.body.classList.add("first-look"); write("sessionStorage", "been-here", 1); }
if (AUTH[PAGE]) startAuth();
if (PAGE === "account") startAccount();
if (PAGE === "home") startDeck();
if (PAGE === "stories") { drawStories(); startCards(); $("page").addEventListener("input", drawStories); }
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
  const toMonth = () => document.querySelector(".group" + (location.hash || "#none"))?.scrollIntoView({behavior: "instant"});
  if (fresh) { toMonth(); const y = scrollY; document.fonts.ready.then(() => { if (Math.abs(scrollY - y) < 5) toMonth(); }); }
}
startAccounts();
}
