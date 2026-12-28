/* Search over everything: events, companies, stories, subjects and pages. It opens from the button at the top, or with / or Ctrl K. */
import {$, esc} from "./util.js";
import {COMPANIES, EVENTS, SETS, STORIES, YEARS, YEAR_PAGES, announced, companiesOf, dateParts, shortName, soonText, soonest} from "./events.js";
import {companyLink, draw, logo} from "./parts.js";
import {followed} from "./store.js";

const words = text => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9₹&]+/g, " ").trim();
/* Each thing: what it is, where it leads, the words that find it, and a second line. `name` counts most. */
const THINGS = [
  ...EVENTS.map(e => ({kind: "Events", to: `/${e.id}`, name: e.name, mark: logo(companiesOf(e)[0]), under: () => announced(e) ? soonText(announced(e)) : dateParts(e)[0],
    also: [...e.by, ...e.backed, e.type, e.kind === "offer" ? "job internship" : e.kind, e.women ? "women girls" : "", e.group, ...e.learn.map(k => SETS[k].short)].join(" ")})),
  ...Object.entries(COMPANIES).filter(([, c]) => c.events.length > 1).map(([n, c]) => ({kind: "Companies", to: companyLink(n), name: n, mark: logo(n), under: () => `${c.events.length} events`, also: "company"})),
  ...STORIES.map(p => ({kind: "Stories", to: `/${p.id}`, name: shortName(p), mark: draw("story"), under: () => p.result, also: `${p.name} ${p.event.name} ${p.event.by.join(" ")} story`})),
  ...Object.entries(SETS).map(([k, s]) => ({kind: "Resources", to: `/resources#${k}`, name: s.title, mark: draw("book"), under: () => "Free places to learn it", also: `${s.short} learn prepare`})),
  ...YEARS.slice(1).map(([v, t]) => ({kind: "Pages", to: `/${YEAR_PAGES[v]}`, name: `${t} year plan`, mark: draw("plan"), under: () => "Your next twelve months", also: `${{1: "1st", 2: "2nd", 3: "3rd", 4: "4th fourth last"}[v]} year`})),
  ...[["Women only", "/events?who=women", "girls female"], ["Open now", "/events?open=1", "closing apply today this week"], ["Quant contests", "/events?type=Quant", "trading finance"], ["My events", "/my-events", "saved applied tracker reminders notifications"], ["Suggest an event or a correction", "/suggest", "contact wrong missing help"], ["About Sidegate", "/about", "who made contact new"], ["What we keep and why", "/privacy", "privacy data delete"]]
    .map(([name, to, also]) => ({kind: "Pages", to, name, mark: draw("list"), under: () => "", also})),
].map(x => ({...x, key: ` ${words(x.name)}`, all: ` ${words(`${x.name} ${x.also}`)}`}));

/* Every word typed has to start a word of the thing. A name that starts with what was typed comes first. */
function find(text) {
  const typed = words(text); if (!typed) return [];
  const each = typed.split(" ");
  return THINGS.map(x => ({x, score: !each.every(w => x.all.includes(` ${w}`)) ? each.every(w => w.length > 2 && x.all.includes(w)) ? 1 : 0
    : x.key.startsWith(` ${typed}`) ? 8 : x.key.includes(` ${typed}`) ? 6 : each.every(w => x.key.includes(` ${w}`)) ? 5 : 3}))
    .filter(r => r.score).sort((a, b) => b.score - a.score || (a.x.kind === "Events" ? 0 : 1) - (b.x.kind === "Events" ? 0 : 1)).slice(0, 30).map(r => r.x);
}
const ORDER = ["Events", "Companies", "Stories", "Resources", "Pages"];
const row = x => `<li role="option" aria-selected="false"><a href="${x.to}" tabindex="-1">${x.mark}<span><b>${esc(x.name)}</b><span>${esc(x.under())}</span></span></a></li>`;
const list = (title, things) => things.length ? `<section role="group" aria-label="${title}"><h3>${title}</h3><ul>${things.map(row).join("")}</ul></section>` : "";

function results(text) {
  if (!text.trim()) {
    const mine = followed(), soon = soonest().filter(x => x.a.what === "closes").slice(0, 5).map(x => THINGS.find(t => t.to === `/${x.e.id}`));
    return list("Your events", mine.slice(0, 4).map(id => THINGS.find(t => t.to === `/${id}`))) + list("Closing next", soon.filter(t => !mine.includes(t.to.slice(1))));
  }
  const found = find(text), best = found[0]?.kind, kinds = [best, ...ORDER.filter(k => k !== best)];
  return found.length ? kinds.map(k => list(k, found.filter(x => x.kind === k).slice(0, k === "Events" ? 6 : 4))).join("")
    : `<p class="none">Nothing for "${esc(text.trim())}". <a href="/suggest?about=event">Tell us if it should be here</a>.</p>`;
}

export function openSearch() {
  let box = $("search");
  if (!box) {
    box = Object.assign(document.createElement("dialog"), {id: "search", className: "search"});
    box.setAttribute("aria-label", "Search");
    box.innerHTML = `<form method="dialog"><label for="search-text" class="sr">Search events, companies, stories and subjects</label>${draw("search")}<input id="search-text" type="search" placeholder="Event, company, person or subject" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="found" aria-autocomplete="list"><button class="close" aria-label="Close" value="close">${draw("close")}</button></form><div id="found" role="listbox" aria-label="Results"></div>`;
    document.body.append(box);
    const input = $("search-text"), found = $("found"), rows = () => [...found.querySelectorAll("li")];
    let at = -1;
    const pick = i => { const all = rows(); all[at]?.setAttribute("aria-selected", "false"); all[at]?.removeAttribute("id"); at = all.length ? (i + all.length) % all.length : -1;
      if (at >= 0) { all[at].setAttribute("aria-selected", "true"); all[at].id = "picked"; input.setAttribute("aria-activedescendant", "picked"); all[at].scrollIntoView({block: "nearest"}); } else input.removeAttribute("aria-activedescendant"); };
    const show = () => { found.innerHTML = results(input.value); at = -1; input.removeAttribute("aria-activedescendant"); if (input.value.trim()) pick(0); found.scrollTop = 0; };
    input.addEventListener("input", show);
    input.addEventListener("keydown", ev => {
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); pick(at < 0 && ev.key === "ArrowUp" ? -1 : at + (ev.key === "ArrowDown" ? 1 : -1)); }
      if (ev.key === "Escape") { ev.preventDefault(); box.close(); }     // a search field would only empty itself
      if (ev.key === "Enter") { ev.preventDefault(); rows()[Math.max(at, 0)]?.querySelector("a").click(); }
    });
    box.addEventListener("click", ev => { if (ev.target === box || ev.target.closest("a")) box.close(); });
    box.show = show;
  }
  if (box.open) return;
  $("search-text").value = ""; box.show(); box.showModal(); $("search-text").focus();
}
