import {$, esc} from "../util.js";
import {daysTo} from "../dates.js";
import {COMPANIES, EVENTS, STORIES, YEARS, YEAR_PAGES, eventOf, soonText, soonest} from "../events.js";
import {deck, startDeck} from "../deck.js";
import {chips, companyLink, draw, eventLines, logo, part, storyCards} from "../parts.js";
import {ANY, legend, planFor, planTitle, sheet} from "../planner.js";
import {drawWays, ways} from "../reminders.js";
import {my, setYear} from "../store.js";

/* The names people look for first. The rest are one press away. */
const WALL = ["Google", "Amazon", "Microsoft", "Apple", "NVIDIA", "Goldman Sachs", "Jane Street", "JPMorgan", "Uber", "Adobe", "Samsung", "Texas Instruments", "Honda", "Flipkart", "Qualcomm", "Walmart", "D. E. Shaw"];
const CAN_LEAD = [["bny-code-divas", "₹22 lakh", "a year, for women in final year"], ["outreachy", "$7,000", "for three months of open source work"], ["razorpay-ai-buildathon", "₹75,000", "a month, as an AI intern in Bengaluru"]];
/* Three stories from three kinds of event. */
const STARTS = ["story-prathamesh-parit", "story-tarun-singh", "story-archita-saha"];

const QUESTIONS = [
  ["Is it free?", "Yes, all of it. There are no ads, and nobody pays to be listed."],
  ["Do I need an account?", "No. You can plan your year, save events, turn on notifications and add dates to your calendar without one. An account carries your events to every device and adds reminder emails."],
  ["How sure are the dates?", `A highlighted date has been announced, and we checked it against the event's own page where there is one. Anything marked "expected" is a guess from earlier years.`],
  ["Why isn't my college's hackathon here?", "Sidegate only lists events run or paid for by companies that hire, open to students from many colleges. That keeps the list short enough to follow."],
  ["Does winning get me a job?", "Sometimes. Each event says what it can lead to, and the stories show how it went for real people. An interview or offer is a chance, never a promise."],
  ["Who makes this?", `Parikshit, an engineering student in India. The code and every date are <a href="https://github.com/Parik022/sidegate" target="_blank" rel="noopener">public on GitHub</a>, and you can <a href="/suggest">send a correction</a>. None of these companies is involved.`],
];

const myPlan = year => sheet(planFor({...ANY, year}, 2), planTitle(year), {learn: false});

export function html() {
  const soon = soonest().filter(x => daysTo(x.a.iso) <= 75).slice(0, 8).map(x => x.e), count = Object.keys(COMPANIES).length;
  return `<header class="hero"><div class="wrap">
      <div><h1>Off-campus routes into <em>big companies</em></h1>
        <p class="sub">Hackathons, contests and programs you can enter without a campus drive.</p>
        <nav class="pick-year" aria-labelledby="pick"><p id="pick">Which year are you in? Get your next twelve months.</p>
          <ul>${YEARS.slice(1).map(([v, t]) => `<li><a href="/${YEAR_PAGES[v]}" aria-label="${t} year"><span>${v === "4" ? "Final" : "Year"}</span><b>${v}</b></a></li>`).join("")}</ul></nav>
        <p class="or"><a href="/events">Browse all ${EVENTS.length} events</a><a href="/stories">Read ${STORIES.length} stories</a></p></div>
      ${deck()}
    </div></header>
    <main>
    <section class="wall"><div class="wrap"><ul aria-label="Some of the companies">${WALL.map(c => `<li><a href="${companyLink(c)}">${logo(c)}${esc(c)}</a></li>`).join("")}<li><a class="all" href="/companies">and ${count - WALL.length} more</a></li></ul></div></section>
    ${part("Open now and closing next", `${eventLines(soon)}<p class="buttons"><a class="btn line" href="/events">See all ${EVENTS.length} events</a><button class="btn line" data-calendar="" data-name="Add every date">${draw("calendar")}Add these dates to your calendar</button></p>`, "soon")}
    ${part("Your year on one page", `<p class="lead">What is worth entering in each month, picked by what it can lead to and by the stories we found. The full plan also says what to learn first.</p>
      <form class="plan-year" id="home-year">${chips("home-year", "Your year of study", YEARS.slice(1).map(([v, t]) => [v, t]), "2")}</form><div id="home-plan">${myPlan("2")}</div>${legend()}
      <p class="buttons"><a class="btn big" id="to-plan" href="/${YEAR_PAGES[2]}">Open the full plan</a></p>`, "tint")}
    ${part("How people got through", `<p class="lead">Short versions of real posts and articles, each with a link to the full one.</p>${storyCards(STARTS.map(id => STORIES.find(s => s.id === id)).filter(Boolean), true)}
      <p class="buttons"><a class="btn line" href="/stories">All ${STORIES.length} stories</a></p>`)}
    <section class="part tint hear"><div class="wrap"><div><h2>Stop finding out after it closed</h2><p class="lead">Save the events you want. Then hear when one opens, gets a date or is about to close.</p>${ways()}</div>
      <div class="phone" aria-hidden="true"><p class="clock">8:40</p>${soonest().filter(x => daysTo(x.a.iso) > 0).slice(0, 3).map(({e, a}) => `<div class="note-card">${draw("bell")}<p><b>${esc(e.name)} ${esc(soonText(a).toLowerCase())}</b><span>${esc(e.lead)}</span></p></div>`).join("")}</div></div></section>
    ${part("What one entry can lead to", `<ul class="figures">${CAN_LEAD.map(([id, big, small]) => `<li><p class="big-figure">${big}</p><p>${small}</p><a href="/${id}">${esc(eventOf(id).name)}</a></li>`).join("")}</ul>`)}
    ${part("Questions", `<div class="questions">${QUESTIONS.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div>`, "tint")}
    </main>`;
}

export function start() {
  startDeck(); drawWays();
  const show = year => { $("home-plan").innerHTML = myPlan(year); $("to-plan").href = `/${YEAR_PAGES[year]}`; };
  if (my.year && my.year !== "2") { document.querySelector(`#home-year-${my.year}`).checked = true; show(my.year); }
  $("home-year").addEventListener("change", ev => { setYear(ev.target.value); show(ev.target.value); });
}
