/* Pieces used on several pages. Each one is a function that gives HTML. */
import {MONTHS, cap, esc, host, items, link, slug} from "./util.js";
import {inCalendar, monthId, monthName, monthNo, verb} from "./dates.js";
import {COMPANIES, MARKS, announced, companiesOf, dateParts, mainMonth, monthsOf, shortName, soonText, storyCount, tags} from "./events.js";
import {stepName, stepOf} from "./store.js";

/* ---------- small drawings ---------- */

const stroke = (d, cls = "") => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const arrow = (cls = "") => stroke("M19 12H5m7-7-7 7 7 7", `arrow ${cls}`);
const DRAW = {
  more: "M5 12h.01M12 12h.01M19 12h.01", pause: "M8 5v14M16 5v14", play: "M8 5v14l11-7z",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14m5 12 4.5 4.5", calendar: "M4 6h16v14H4zm0 5h16M8 3v4m8-4v4", share: "M12 15V4m-4 4 4-4 4 4M5 12v8h14v-8", bell: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zm4 5h4",
  mail: "M3.5 6h17v12.5h-17zm.5.5 8 6.5 8-6.5", plus: "M12 5v14M5 12h14", check: "m5 12.5 4.5 4.5L19 7.5", close: "m6 6 12 12M18 6 6 18", print: "M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z", copy: "M9 9h11v11H9zM5 15H4V4h11v1", phone: "M7 3h10v18H7zm4 15h2",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01", book: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zm0 13a3 3 0 0 1 3-3h11", story: "M4 5h16v11H11l-4 4v-4H4z", mine: "M6 4h12v16l-6-4.5L6 20z", plan: "M4 5h16v14H4zm0 5h16M9.5 10v9m5-9v9", flag: "M6 21V4h11l-2 4 2 4H6", job: "M4 8h16v11H4zm5 0V5h6v3M4 13h16", talk: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M3 20c0-3.6 2.4-6 6-6s6 2.4 6 6M16 5h5v5h-2l-2 2v-2h-1z",
};
export const draw = (name, cls) => stroke(DRAW[name], cls);
export const GATE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21V5.5L14 3v18z"/><path d="M17 11h4v10h-4z"/></svg>';

/* Small line drawings for the kinds of resource. */
const ICONS = {
  Practice: "m8 8-4 4 4 4m8-8 4 4-4 4M13.5 5l-3 14", Course: "M4 5h16v14H4zm6 4 5 3-5 3z", Book: DRAW.book,
  Reference: DRAW.search, "Write-up": "M6 3h8l4 4v14H6zm8 0v4h4M9 12h6m-6 4h6", Code: "M7 5v14M7 19c0-6 10-4 10-10M7 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4m10 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4M7 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
  Game: "M5 5h14v14H5zm4 4h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01", List: DRAW.list, Tool: "m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9", Page: "M4 5h16v14H4zm0 4h16M7 7h.01", Chat: DRAW.story,
};
ICONS.Video = ICONS.Course; ICONS.PDF = ICONS["Write-up"];
const kindOf = url => /discord/.test(url) ? "Chat" : /^https:\/\/(www\.)?github\.com/.test(url) ? "Code" : /youtu/.test(url) ? "Video" : /\.pdf$/i.test(url) ? "PDF" : /medium\.com|dev\.to|\/blog|geeksforgeeks|linkedin\.com/.test(url) ? "Write-up" : "Page";

/* A company's own logo. Its name is always written nearby, so the picture needs no words. */
export const logo = (name, cls = "") => `<img class="logo${cls && ` ${cls}`}" src="${COMPANIES[name].logo}" alt="" width="32" height="32" loading="lazy" decoding="async">`;
export const logos = e => `<span class="logos">${companiesOf(e).slice(0, 3).map(c => logo(c)).join("")}</span>`;
/* A company with one event leads straight to that event. */
export const companyLink = name => { const c = COMPANIES[name]; return `/${c.events.length > 1 ? `companies/${c.id}` : c.events[0]}`; };

/* ---------- following an event ---------- */

/* Two bookmarks sit on top of each other. Saving blurs one into the other. */
const bookmark = '<span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 4h12v16l-6-4.5L6 20z"/></svg><svg viewBox="0 0 24 24"><path d="M6 4h12v16l-6-4.5L6 20z"/></svg></span>';
export const saveButton = (e, cls = "") => { const step = stepOf(e.id);
  return `<button class="save ${cls}" data-save="${e.id}" aria-pressed="${!!step}" aria-label="${stepName(step) || "Save"} ${esc(e.name)}">${bookmark}<span class="word">${stepName(step) || "Save"}</span></button>`; };

/* ---------- page furniture ---------- */

/* The way back. trail: the pages above this one, [[address, text], …]. */
export const way = trail => `<div class="way"><a class="back" href="${trail.length ? trail.at(-1)[0] : "/"}">${arrow()}<span>Back</span></a>${
  trail.length ? `<nav class="trail" aria-label="You are here"><ol>${trail.map(([to, text]) => `<li><a href="${to}">${esc(text)}</a></li>`).join("")}</ol></nav>` : ""}</div>`;
/* The top of a page. title may hold one <em>. mark stands before it (a logo), by right under it, side at the right edge, and more below everything. */
export const head = (trail, title, under = "", {mark = "", by = "", side = "", more = ""} = {}) => `<header class="head${trail.length ? "" : " top"}"><div class="wrap">${way(trail)}
    <div class="name">${mark}<div><h1>${title}</h1>${by}</div></div>${side && `<div class="side">${side}</div>`}${under ? `<p class="lead">${esc(under)}</p>` : ""}${more && `<div class="more">${more}</div>`}</div></header>`;
/* Places on a long page, in a row that stays at the top. list: [[id, name, how many], …] */
export const jumpLinks = list => list.map(([id, name, n]) => `<a href="#${id}"${n === 0 ? ' class="none"' : ""}>${name}${n ? ` <small>${n}</small>` : ""}</a>`).join("");
export const jump = (label, list) => `<nav class="jump" aria-label="${label}"><div class="wrap" id="jump">${jumpLinks(list)}</div></nav>`;
export const part = (title, body, cls = "", id = "") => `<section class="part ${cls}"${id ? ` id="${id}"` : ""}><div class="wrap">${title ? `<h2>${title}</h2>` : ""}${body}</div></section>`;
/* A heading that stays beside its list while you scroll. */
export const group = (id, title, under, body) => `<section class="group"${id ? ` id="${id}"` : ""}><h2>${title}${under ? ` <span>${under}</span>` : ""}</h2><div>${body}</div></section>`;
export const facts = rows => `<dl class="facts">${rows.filter(r => r[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
export const options = (list, chosen) => list.map(([v, t]) => `<option value="${esc(v)}"${v === chosen ? " selected" : ""}>${esc(t)}</option>`).join("");
export const typesOf = events => [["", "All types"], ...[...new Set(events.map(e => e.type))].map(t => [t, t])];
/* One choice out of a few, as buttons. list: [[value, text], …] */
export const chips = (name, legend, list, chosen, cls = "") => `<fieldset class="${cls}"><legend>${legend}</legend><div class="chips">${list.map(([v, t]) =>
  `<label><input type="radio" name="${name}" id="${name}-${slug(v) || 0}" value="${esc(v)}"${v === chosen ? " checked" : ""}><span>${t}</span></label>`).join("")}</div></fieldset>`;

/* ---------- paper ---------- */

/* A page torn off a wall calendar. For an event: the day once it is announced, only the month until then. For a story: the year, and how far they got. */
export const tear = (top, big, cls = "") => `<p class="tear ${cls}${String(big).length > 4 ? " long" : ""}"><span>${esc(top)}</span><b>${esc(big)}</b></p>`;
export const storyTear = (p, cls) => tear(p.when, p.got, cls);
export function tearOff(e, cls = "", month = mainMonth(e)) {
  const a = month === mainMonth(e) && announced(e);
  if (a) {
    const what = !cls ? "" : a.what === "opens" || a.what === "closes" ? `${verb(a.what)} ` : a.on && !a.noEnd ? "Until " : "Starts ";     // only the big one has room for it
    return tear(what + MONTHS[a.iso.slice(5, 7) - 1].slice(0, 3), +a.iso.slice(8), cls);
  }
  return month ? tear(e.unsure ? cls ? "Last ran" : "Last" : cls ? "Expected" : "Likely", MONTHS[month - 1].slice(0, 3), `${cls} guess`) : tear("Open", 365, cls);
}
/* The twelve months, with the ones an event falls in filled in. */
export function monthStrip(e) {
  const at = month => { const c = inCalendar(month), marks = MARKS.get(e).filter(m => monthNo(m.first) === c.at || monthNo(m.last) === c.at); return marks.some(m => m.sure) ? "on" : marks.length || monthsOf(e).includes(month) ? "maybe" : ""; };
  const filled = MONTHS.filter((_, i) => at(i + 1));
  return filled.length ? `<p class="strip" role="img" aria-label="${filled.join(", ")}">${MONTHS.map((m, i) => `<i class="${at(i + 1)}">${m[0]}</i>`).join("")}</p>` : "";
}

/* ---------- events and stories in lists ---------- */

/* One event as a line: its calendar page, what it is, when, and Save. */
function eventLine(e, {under = e.lead, button = true} = {}) {
  const a = announced(e), [text] = dateParts(e);
  return `<li class="event-line">${tearOff(e)}<div><h3><a href="/${e.id}">${esc(e.name)}</a></h3><p>${esc(under)}</p>
    <p${a ? ' class="sure"' : ""}>${esc(a ? soonText(a) : text)}</p></div>${logos(e)}${button ? saveButton(e) : ""}</li>`;
}
export const eventLines = (list, more) => `<ul class="event-lines">${list.map(e => eventLine(e, more)).join("")}</ul>`;

export const eventTrail = e => [["/events", "Events"], [`/events#${monthId(mainMonth(e))}`, monthName(mainMonth(e))]];
export const eventTabs = (e, here) => `<nav class="tabs" aria-label="${esc(e.name)}"><div class="wrap">${
  [["", "Details"], storyCount(e) && ["-stories", `Stories (${storyCount(e)})`], ["-resources", "Resources"]].filter(Boolean)
    .map(([end, text]) => `<a href="/${e.id}${end}"${end === here ? ' aria-current="page"' : ""}>${text}</a>`).join("")}</div></nav>`;

/* The way someone got through, as stops on a line. */
export const route = p => `<ol class="route">${p.route.map((stop, i) => `<li${i === p.route.length - 1 ? ' class="goal"' : ""}>${esc(stop)}</li>`).join("")}</ol>`;
const storyCard = (p, showEvent = true) => `<article class="story-card"><div class="story-top">${storyTear(p)}<div><h3><a href="/${p.id}">${esc(shortName(p))}</a></h3>
  ${showEvent ? `<p class="from">${esc(p.event.name)}</p>` : `<p class="from">${esc(p.result)}</p>`}</div>${showEvent && companiesOf(p.event)[0] ? logo(companiesOf(p.event)[0]) : ""}</div>${route(p)}<p class="hook">${esc(p.hook)}</p></article>`;
export const storyCards = (list, showEvent) => `<div class="story-cards">${list.map(p => storyCard(p, showEvent)).join("")}</div>`;

/* ---------- reading ---------- */

/* links: [[title, address, why, kind], …]. */
export const lessons = links => `<ul class="lessons">${links.map(([title, url, why, kind = kindOf(url)]) => `<li>${stroke(ICONS[kind])}<div><h3>${link(url, title)}</h3>${why ? `<p>${esc(why)}</p>` : ""}<p class="at">${kind} at ${host(url)}</p></div></li>`).join("")}</ul>`;
/* Things that happen in order. Each is a text, or [name, text]. */
export const steps = list => `<ol class="steps">${list.map(x => typeof x === "string" ? `<li><p>${esc(x)}</p></li>` : `<li><h3>${esc(x[0])}</h3><p>${esc(x[1])}</p></li>`).join("")}</ol>`;
export const advice = (title, list) => `<section class="advice"><h2>${esc(title)}</h2>${items(list)}</section>`;
export {cap, tags};
