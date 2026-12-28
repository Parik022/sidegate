/* Every story, and the page for one of them. */
import {$, esc, items, link} from "../util.js";
import {STORIES, dateHtml, isTeam, shortName, storyOf} from "../events.js";
import {fit, storyWords} from "../find.js";
import {advice, chips, draw, facts, group, head, monthStrip, options, part, route, saveButton, steps, storyCards, storyTear, typesOf} from "../parts.js";
import {topOf, toss} from "../deck.js";

const section = ([title, list, kind]) => kind === "tips" ? advice(title, list) : `<section><h2>${esc(title)}</h2>${kind === "steps" ? steps(list) : list.length > 1 ? items(list) : `<p>${esc(list[0])}</p>`}</section>`;

function one(p) {
  const e = p.event, others = [...STORIES.filter(x => x.event === e && x.id !== p.id), ...STORIES.filter(x => x.event !== e && x.event.type === e.type), ...STORIES.filter(x => x.event.type !== e.type)].slice(0, 3);
  return `${head([["/stories", "Stories"], [`/${e.id}-stories`, e.name]], esc(isTeam(p) ? shortName(p) : p.name), p.result,
      `${isTeam(p) ? `<p class="names">${esc(p.name)}</p>` : ""}<div class="buttons">${link(p.story, p.told ? `Read it ${p.told}` : "Read it in their words", "btn big")}<button class="btn big line" data-share="">${draw("share")}Share</button></div>`, storyTear(p, "big-tear"))}
    <div class="content"><section class="part first"><div class="wrap">${route(p).replace("route", "route wide")}</div>
      <div class="wrap two"><div>${p.quote ? `<p class="quote">“${esc(p.quote)}”</p>` : ""}${p.sections.map(section).join("")}</div>
      <aside class="paper"><p class="gain"><span>The event</span><b><a href="/${e.id}">${esc(e.name)}</a></b><span>${esc(e.lead)}</span></p>
        ${facts([["Next round", dateHtml(e) + monthStrip(e)], ["Prepare", `<a href="/${e.id}-resources">Resources for it</a>`], ["Their links", p.links.map(([t, u]) => link(u, t)).join("")]])}
        ${saveButton(e, "btn line")}</aside></div></section>
    ${part("More stories", storyCards(others, true), "tint")}</div>`;
}

/* The stories are listed by what came of them. */
const OUTCOMES = [["hired", "Got hired", "A job or an internship came out of it."], ["won", "Won", "First place, or one of the winners."], ["placed", "Placed high", "Reached the final or the top of the table."], ["in", "Got in", "Picked for a program that takes few people."]];
const newestFirst = (a, b) => (parseInt(b.when) || 0) - (parseInt(a.when) || 0);

/* Beside the title: one thing that someone did, on a card. Pressing Next shows another. */
const CARDS = ["story-prathamesh-parit", "story-team-casewizz", "story-tarun-singh", "story-archita-saha", "story-team-linear-utility", "story-harshitha-s-m", "story-sreekesh-iyer", "story-anket-kadam", "story-alessio-rubicini"].map(storyOf).filter(Boolean);
let cardAt = 0;
const lessonCard = p => `<div class="sheet"><div class="face note"><div class="who">${storyTear(p)}<p><b>${esc(shortName(p))}</b><span>${esc(p.event.name)}</span></p></div>
  <p class="says">${esc(p.hook)}</p><p class="foot"><a href="/${p.id}">Read the story</a><button class="flip" id="next-card">Next one</button></p></div></div>`;

const listed = (type, outcome, text) => {
  const found = STORIES.filter(s => (!type || s.event.type === type) && (!outcome || s.kind === outcome) && (!text || fit(storyWords(s), text)));
  return OUTCOMES.map(([kind, title, under]) => { const list = found.filter(s => s.kind === kind).sort(newestFirst); return list.length ? group("", title, under, storyCards(list, true)) : ""; }).join("")
    || `<div class="empty"><p>No stories match. Try another type or name.</p></div>`;
};
const all = () => `${head([], "How people <em>got through</em>", `${STORIES.length} short versions of real posts and articles. Each one links to the full thing, and to the profiles people shared.`, "", `<div class="stack short" id="cards">${lessonCard(CARDS[0])}</div>`)}
  <div class="content wrap"><div class="filters">${chips("outcome", "What came of it", [["", "All"], ...OUTCOMES].map(([v, t]) => [v, `${t} <small>${STORIES.filter(s => !v || s.kind === v).length}</small>`]), "")}
    <label for="s-type">Type of event<select id="s-type">${options(typesOf(STORIES.map(s => s.event)), "")}</select></label>
    <label for="s-text">Search<input id="s-text" type="search" placeholder="Name, event or company" autocomplete="off"></label></div><div id="stories-list" class="groups">${listed("", "", "")}</div></div>
  ${part("Got in somewhere?", `<p class="lead">Two minutes from you can save someone a year of guessing. Send us a link to your post, or a few lines.</p><p class="buttons"><a class="btn big" href="/suggest?about=story">Share your story</a></p>`, "tint")}`;

export const html = page => page.name === "story" ? one(storyOf(page.id)) : all();
export function start(page) {
  if (page.name === "story") return;
  const stack = $("cards");
  stack.addEventListener("click", ev => {
    if (ev.target.id !== "next-card") return;
    cardAt = (cardAt + 1) % CARDS.length; toss(stack, () => { stack.innerHTML = lessonCard(CARDS[cardAt]); }, 1);
    topOf(stack).querySelector("#next-card").focus({preventScroll: true});
  });
  const draw = () => { $("stories-list").innerHTML = listed($("s-type").value, document.querySelector("[name=outcome]:checked").value, $("s-text").value.trim()); };
  document.querySelector(".filters").addEventListener("input", draw);
  const asked = new URLSearchParams(location.search).get("text"); if (asked) $("s-text").value = asked;     // from the search box
  if ($("s-type").value || $("s-text").value || !document.querySelector("#outcome-0").checked) draw();     // the browser put old choices back
}
