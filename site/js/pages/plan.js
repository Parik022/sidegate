/* /plan, /first-year, /second-year, /third-year and /final-year. The address also holds the choices, so a plan can be sent to a friend. */
import {$, esc, plural} from "../util.js";
import {monthName} from "../dates.js";
import {SETS, YEARS, YEAR_PAGES} from "../events.js";
import {addToCalendar, share} from "../share.js";
import {say} from "../notice.js";
import {chips, draw, eventLines, group, head} from "../parts.js";
import {ANY, TYPES, legend, planFor, planTitle, sheet} from "../planner.js";
import {followed, my, setAll, setStep, setYear, stepOf} from "../store.js";

const yearOf = id => String(Math.max(0, YEAR_PAGES.indexOf(id)) || "");
let wish = {...ANY};

const box = (name, value, text, on) => `<label><input type="checkbox" name="${name}" value="${esc(value)}"${on ? " checked" : ""}><span>${text}</span></label>`;
const choices = () => `<form class="wishes" id="wishes">
    ${chips("year", "Your year", YEARS.map(([v, t]) => [v, v ? t : "Any year"]), wish.year)}
    <fieldset><legend>Also show</legend><div class="chips">${box("women", "1", "Women only", wish.women)}${box("colleges", "1", "Selected colleges only", wish.colleges)}</div></fieldset>
    <fieldset><legend>What you like</legend><div class="chips">${TYPES.map(([v, t]) => box("like", v, t, wish.like.includes(v))).join("")}</div></fieldset></form>`;

/* What to learn, in the order the plan needs it. */
function learning(plan) {
  const list = plan.months.flatMap((m, i) => m.learn.map(k => ({k, m, i, asks: plan.all.filter(e => e.learn.slice(0, 2).includes(k))})));
  return list.length ? `<ol class="learning">${list.map(({k, m, i, asks}) => `<li><b>${i ? `From ${monthName(m.month)}` : "Now"}</b><div><h3><a href="/resources#${k}">${esc(SETS[k].title)}</a></h3>
    <p>For ${asks.slice(0, 3).map(e => esc(e.name)).join(", ")}${asks.length > 3 ? ` and ${asks.length - 3} more` : ""}</p></div></li>`).join("")}</ol>` : "";
}
function body() {
  const plan = planFor(wish), n = plan.all.length, learn = learning(plan), list = `/events${wish.year ? `?year=${wish.year}` : ""}`;
  if (!n) return `<p class="empty">Nothing fits all of that. Try fewer choices.</p>`;
  const have = plan.all.filter(e => stepOf(e.id)).length;
  return `<div class="plan-do"><p><b>${plural(n, "event")}</b><span class="word"> picked for you</span></p>
      <button class="btn" id="save-all"${have === n ? " disabled" : ""}>${draw(have === n ? "check" : "mine")}${have === n ? "All saved" : `Save all ${n}`}</button>
      ${[["calendar", "Add to calendar"], ["share", "Share"], ["print", "Print"]].map(([k, t]) => `<button class="btn line" id="plan-${k}" aria-label="${t}">${draw(k)}<span class="word">${t}</span></button>`).join("")}</div>
    ${sheet(plan, planTitle(wish.year), {more: list})}
    ${legend()}
    ${learn ? group("", "What to learn, in order", "Two months before the first event that asks for it.", learn) : ""}
    ${plan.open.length ? group("", "Open all year", "Enter whenever you are ready.", eventLines(plan.open)) : ""}`;
}

export function html(page) {
  if (page.id) wish = {...ANY, year: yearOf(page.id)};
  const name = YEARS.find(y => y[0] === wish.year);
  return `${head([], wish.year ? `${name[1]} year, <em>month by month</em>` : "Plan your next <em>twelve months</em>",
      "Pick your year and what you like. You get the few events most worth entering each month, and what to learn before them.")}
    <div class="content wrap plan"><div id="plan-wishes">${choices()}</div><div id="plan" class="groups">${body()}</div></div>`;
}

/* The choices as an address, and back. */
const address = () => { const q = new URLSearchParams();
  if (wish.like.length) q.set("like", wish.like.map(t => TYPES.find(x => x[0] === t)[1]).join(",")); if (wish.women) q.set("women", 1); if (wish.colleges) q.set("colleges", 1);
  return `/${YEAR_PAGES[+wish.year]}${q.size ? `?${q}` : ""}`; };
function fromAddress(id) {
  const q = new URLSearchParams(location.search), like = (q.get("like") || "").split(",");
  wish = {year: yearOf(id), like: TYPES.filter(t => like.includes(t[1])).map(t => t[0]), women: q.has("women"), colleges: q.has("colleges")};
}

export function start(page) {
  fromAddress(page.id);
  if (!wish.year && my.year && !location.search) { wish.year = my.year; history.replaceState(null, "", address()); }
  if (wish.year) setYear(wish.year);
  const redraw = () => { $("plan").innerHTML = body(); };
  $("plan-wishes").innerHTML = choices(); redraw();
  $("plan-wishes").addEventListener("change", () => {
    const form = new FormData($("wishes"));
    wish = {year: form.get("year"), like: form.getAll("like"), women: form.has("women"), colleges: form.has("colleges")};
    setYear(wish.year); history.replaceState(null, "", address()); redraw();
    document.title = `${wish.year ? `${planTitle(wish.year)}: your next twelve months` : "Plan your next twelve months"} | Sidegate`;
    document.querySelector(".head h1").innerHTML = wish.year ? `${planTitle(wish.year)}, <em>month by month</em>` : "Plan your next <em>twelve months</em>";
  });
  $("plan").addEventListener("click", ev => {
    const id = ev.target.closest("button")?.id;
    if (id === "save-all") {
      const before = {...my.events}, fresh = planFor(wish).all.filter(e => !stepOf(e.id));
      fresh.forEach(e => setStep(e.id, "saved")); redraw();
      say(`${plural(fresh.length, "event")} saved. You now follow ${followed().length}.`, {text: "Undo", do: () => { setAll(before, "you"); redraw(); }});
    }
    if (id === "plan-calendar") addToCalendar(ev.target.closest("button"), `ids=${planFor(wish).all.map(e => e.id).join(",")}`, "Add this plan");
    if (id === "plan-share") share(ev.target.closest("button"));
    if (id === "plan-print") print();
  });
}
export const changed = by => { if (by !== "you") $("plan").innerHTML = body(); };
