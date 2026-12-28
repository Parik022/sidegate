/* Every company with something here, and a page for each one that has several events. */
import {andList, esc, plural} from "../util.js";
import {COMPANIES, EVENTS, SETS, comesAt, eventOf} from "../events.js";
import {followJump} from "../jump.js";
import {companyLink, eventLines, group, head, jump, logo, part, storyCards} from "../parts.js";

const WAYS = {Hackathon: "hackathons", "Coding contest": "coding contests", Quant: "quant contests", "Open source": "open source", "Student program": "programs", "Case or quiz": "case contests and quizzes"};
const inTime = ids => ids.map(eventOf).sort((a, b) => comesAt(a).localeCompare(comesAt(b)));

function one(name) {
  const c = COMPANIES[name], runs = inTime(c.events).filter(e => e.by.includes(name)), pays = inTime(c.events).filter(e => !e.by.includes(name));
  const people = [...runs, ...pays].flatMap(e => e.people), learn = [...new Set(runs.concat(pays).flatMap(e => e.learn))].slice(0, 5);
  const what = [...new Set(c.events.map(eventOf).map(e => WAYS[e.type]))];
  return `${head([["/companies", "Companies"]], esc(name), `${plural(c.events.length, "way")} in that students in India can enter without a campus drive: ${andList(what)}.`, {mark: logo(name, "large")})}
    <div class="content">${runs.length ? part(`Run by ${esc(name)}`, eventLines(runs), "first") : ""}
    ${pays.length ? part(`Backed by ${esc(name)}`, `<p class="lead">Run by student clubs and paid for by ${esc(name)}, whose people often judge the final or meet the winners.</p>${eventLines(pays)}`, runs.length ? "" : "first") : ""}
    ${people.length ? part("From people who did it", storyCards(people.slice(0, 6), true), "tint") : ""}
    ${part("What to learn for these", `<ul class="picks">${learn.map(k => `<li><a href="/resources#${k}">${esc(SETS[k].title)}</a></li>`).join("")}</ul>`)}</div>`;
}

function all() {
  const names = Object.keys(COMPANIES).sort((a, b) => a.localeCompare(b)), letters = [...new Set(names.map(n => n[0].toUpperCase()))];
  const entry = n => { const c = COMPANIES[n]; return `<li id="${c.id}">${logo(n)}<div><h3>${c.events.length > 1 ? `<a href="${companyLink(n)}">${esc(n)}</a>` : esc(n)}</h3><p>${inTime(c.events).slice(0, 4).map(e => `<a href="/${e.id}">${esc(e.name)}</a>`).join("")}${c.events.length > 4 ? `<a href="${companyLink(n)}">and ${c.events.length - 4} more</a>` : ""}</p></div></li>`; };
  return `${head([], "Companies you can <em>reach from here</em>", `${names.length} companies run or pay for the ${EVENTS.length} events on Sidegate. None of them is involved with this site.`)}
    <div class="content">${jump("Letters", letters.map(l => [`letter-${l}`, l]))}<div class="wrap groups">${letters.map(l => group(`letter-${l}`, l, "", `<ul class="companies">${names.filter(n => n[0].toUpperCase() === l).map(entry).join("")}</ul>`)).join("")}</div></div>`;
}
export const html = page => page.id ? one(page.id) : all();
export function start(page) { if (!page.id) followJump(); }
