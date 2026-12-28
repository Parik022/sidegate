/* One event: its page, its stories and its resources. */
import {$, cap, esc, host, items, link} from "../util.js";
import {day, daysTo, inDays, span, today, verb} from "../dates.js";
import {COMPANIES, SETS, announced, companiesOf, dateParts, eventOf, likeThis, shortName, tags} from "../events.js";
import {advice, companyLink, draw, eventLines, eventTabs, eventTrail, facts, group, head, lessons, logo, monthStrip, part, saveButton, steps, storyCards, tearOff} from "../parts.js";
import {STEPS, my, setStep, stepOf} from "../store.js";
import {pushIsOn} from "../push.js";

const by = e => `<p class="by">${e.by.length ? "By" : "Backed by"} ${companiesOf(e).map(c => `<a href="${COMPANIES[c].events.length > 1 ? companyLink(c) : `/companies#${COMPANIES[c].id}`}">${esc(c)}</a>`).join(", ")}</p>`;
const mark = e => `<span class="logos">${companiesOf(e).slice(0, 2).map(c => logo(c, "large")).join("")}</span>`;

/* The dates as a line from top to bottom, with today on it. */
function dateLine(e) {
  const a = announced(e), old = e.before.length ? e.before : a ? [] : e.dates;
  const row = (cls, name, text) => `<li class="${cls}"><b>${esc(name)}</b><span>${esc(text)}</span></li>`;
  if (a || e.dates.some(d => (d[2] || d[1]) >= today)) {
    let past = true;
    return `<ol class="dateline">${e.dates.map(([what, first, last = first]) => {
      const over = last < today, now = past && !over; past = over;
      return (now ? `<li class="today"><b>Today</b></li>` : "") + row(over ? "past" : now ? "next" : "", verb(what, over), `${span(first, last)}${over ? "" : first <= today && last > first ? ", on now" : now || daysTo(first) < 30 ? `, ${inDays(daysTo(first))}` : ""}`);
    }).join("")}</ol>${e.unofficial ? `<p class="meta">From an unofficial page.</p>` : ""}`;
  }
  const [text, , more] = dateParts(e);
  return `<p class="date"><b>${esc(text)}</b></p>${old.length && !e.unsure ? `<p class="meta">Last time</p><ol class="dateline old">${old.map(([what, first, last]) => row("past", verb(what, true), span(first, last))).join("")}</ol>` : more.map(t => `<p class="meta">${esc(t)}</p>`).join("")}`;
}

const goButton = (e, cls, short) => e.official ? link(e.official, short ? "Official page" : "Go to the event's page", `btn ${cls}`) : `<a class="btn ${cls}" href="/${e.id}-resources">${short ? "Resources" : "See the resources"}</a>`;

function details(e) {
  const src = [...new Map(e.sources.filter(u => u !== e.check?.url).map(u => [host(u), u]))].map(([h, u]) => link(u, h)).join(", ");
  const who = [e.who, e.group && `For ${e.group}`, e.women && !/wom[ae]n/i.test(e.who) && "Women only", e.colleges && !/college/i.test(e.who) && "Selected colleges only"].filter(Boolean).join(". ");
  return `${head(eventTrail(e), esc(e.name), e.about || tags(e), {mark: mark(e), by: by(e), side: tearOff(e, "big-tear"), more:
      `<div class="buttons">${goButton(e, "big")}${saveButton(e, "btn big line")}<button class="btn big line" data-calendar="" data-id="${e.id}">${draw("calendar")}Calendar</button><button class="btn big line" data-share="${e.id}">${draw("share")}Share</button></div>
       <div id="where"></div>`})}
    ${eventTabs(e, "")}
    <div class="content">
    <section class="part first"><div class="wrap two">
      <aside class="paper"><p class="gain"><span>Can lead to</span><b>${esc(e.lead)}</b></p>
        ${facts([["Dates", dateLine(e) + monthStrip(e)], ["Who can apply", esc(who)], ["Team", esc(e.team)], ["Cost", esc(e.cost)], ["Good to know", esc(e.note)]])}
        <p class="proof">${e.check ? `Checked against ${link(e.check.url, "the official page")} on ${day(e.check.on)}. ${esc(e.check.open)}` : "Not checked against an official page yet, so confirm it before you apply."}${src ? ` Other sources: ${src}.` : ""} <a href="/suggest?about=fix&event=${e.id}">Something wrong? Tell us</a>.</p></aside>
      <div>${e.rounds.length ? `<section><h2>How it works</h2>${steps(e.rounds)}</section>`
        : `<section><h2>Still to add</h2><p class="lead">We haven't found how people are chosen yet. ${e.official ? "Check the event's own page for now." : ""} If you took part, <a href="/suggest?about=fix&event=${e.id}">tell us how it went</a>.</p></section>`}
        ${e.tips.length ? advice("How to prepare", e.tips) : ""}
        ${e.prizes.length ? `<section><h2>What you can get</h2>${items(e.prizes)}</section>` : ""}</div>
    </div></section>
    ${e.people.length ? part("From people who did it", storyCards(e.people, false), "tint") : ""}
    ${part("More like this", eventLines(likeThis(e, 4)))}</div>
    <div class="action-bar">${goButton(e, "", true)}${saveButton(e, "btn line")}<button class="btn line" data-share="${e.id}" aria-label="Share">${draw("share")}</button></div>`;
}

/* Under the buttons once an event is saved: how far you got, and whether you will hear about it. */
function drawWhere(id) {
  const step = stepOf(id), box = $("where"); if (!box) return;
  const told = pushIsOn() || my.account?.reminders;
  box.innerHTML = !step ? "" : `<fieldset class="where"><legend>How far did you get?</legend><div class="chips">${STEPS.map(([v, t]) => `<label><input type="radio" name="where" value="${v}"${v === step ? " checked" : ""}><span>${t}</span></label>`).join("")}</div></fieldset>
    <p class="meta">${step === "in" ? `Well done. <a href="/suggest?about=story&event=${id}">Tell the next person how you did it</a>.` : step === "out" ? `It happens to nearly everyone. <a href="/${id}-resources">Get ready for next time</a>.` : told ? "We'll tell you when something happens." : `<a href="/my-events#ways">Get told before it closes</a>, on this phone or by email.`}</p>`;
}

const storiesPage = e => `${head([...eventTrail(e), [`/${e.id}`, e.name]], `${esc(e.name)} <em>stories</em>`, "From people who won, placed high or got in.", {mark: mark(e)})}${eventTabs(e, "-stories")}
  <div class="content">${e.people.length ? part("How they did it", storyCards(e.people, false), "first") : ""}
  ${e.more.length ? part(e.people.length ? "More write-ups" : "Write-ups", lessons(e.more.map(([r, y, u]) => [cap(r) + (y ? `, ${y}` : ""), u, "", "Write-up"]))) : ""}
  ${part("Did you take part?", `<p class="lead">The next person would love to know how it went, win or not. A few lines are enough.</p><p class="buttons"><a class="btn line" href="/suggest?about=story&event=${e.id}">Share your story</a></p>`, "tint")}</div>`;

function resourcesPage(e) {
  const written = e.people.map(p => [`${shortName(p)}'s story`, p.story, p.result, "Write-up"]);
  const own = [...e.own, ...written.filter(w => !e.own.some(o => o[1] === w[1]))];
  return `${head([...eventTrail(e), [`/${e.id}`, e.name]], `${esc(e.name)} <em>resources</em>`, "What to use to prepare, starting with things made for this event.", {mark: mark(e)})}${eventTabs(e, "-resources")}
    <div class="content wrap groups">${own.length ? group("", "Made for this event", "Past questions, code and stories.", lessons(own)) : ""}
    ${e.learn.map(k => group(k, esc(SETS[k].title), esc(SETS[k].about), lessons(SETS[k].links.filter(r => !e.own.some(o => o[1] === r[1]))))).join("")}</div>`;
}

export const html = page => ({event: details, "event-stories": storiesPage, "event-resources": resourcesPage})[page.name](eventOf(page.id));
export function start(page) {
  if (page.name !== "event") return;
  drawWhere(page.id);
  $("page").addEventListener("change", ev => { if (ev.target.name === "where") { setStep(page.id, ev.target.value); document.querySelector(`[name=where][value="${ev.target.value}"]`)?.focus(); } });
}
export const changed = (by, page) => { if (page.name === "event") drawWhere(page.id); };
