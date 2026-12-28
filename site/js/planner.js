/* Your next twelve months on one sheet: which events are worth entering in each month, and what to learn before them. */
import {MONTHS, esc} from "./util.js";
import {calendar, monthId, monthNo, thisMonth, verb} from "./dates.js";
import {draw} from "./parts.js";
import {DATA, EVENTS, MARKS, SETS, YEARS, announced, comesAt, forYear, mainMonth, worth} from "./events.js";

export const TYPES = [["Hackathon", "Hackathons"], ["Coding contest", "Coding contests"], ["Quant", "Quant"], ["Open source", "Open source"], ["Student program", "Programs"], ["Case or quiz", "Cases and quizzes"]];
export const ANY = {year: "", like: [], women: false, colleges: false};

/* wish: {year: "2", like: ["Quant"], women: true, colleges: false}. An empty `like` means everything.
   Gives {months: [{at, month, year, picks, more, learn}], open, all}. `picks` are the few most worth entering, in date order. */
export function planFor(wish, most = 3) {
  const fits = e => forYear(e, wish.year) && !e.unsure && (!wish.like.length || wish.like.includes(e.type)) && (wish.women || !e.women) && (wish.colleges || !e.colleges);
  const all = EVENTS.filter(fits), months = calendar.filter(c => c.month).map(c => {
    const here = all.filter(e => mainMonth(e) === c.month).sort((a, b) => worth(b, wish.year) - worth(a, wish.year));
    return {...c, picks: here.slice(0, most).sort((a, b) => comesAt(a).localeCompare(comesAt(b))), more: Math.max(0, here.length - most), learn: []};
  });
  /* Each subject is learnt once, two months before the first event that asks for it. */
  const known = new Set();
  months.forEach((m, i) => { for (const e of m.picks) for (const k of e.learn.slice(0, 2)) if (!known.has(k)) { known.add(k); months[Math.max(0, i - 2)].learn.push(k); } });
  return {months, open: all.filter(e => !mainMonth(e)), all: months.flatMap(m => m.picks)};
}

/* The day to show for an event in a month: [the day, what happens, is it announced]. */
function dayIn(e, at) {
  const a = announced(e);
  if (a) return [a.on && monthNo(a.iso) !== at ? "Now" : +a.iso.slice(8), a.on && a.what !== "closes" ? "On now" : verb(a.what), true];
  const mark = MARKS.get(e).find(m => monthNo(m.first) === at);
  return mark ? [+mark.first.slice(8), `${mark.what === "opens" || mark.what === "closes" ? verb(mark.what, true) : mark.what} last time`, false] : [MONTHS[(at - 1) % 12].slice(0, 3), "Usually opens", false];
}
/* What an event can lead to, as a small drawing after its name. The legend under the sheet says what they mean. */
export const LEADS = {offer: ["job", "Can lead to a job or internship"], interview: ["talk", "Can lead to interviews"]};

/* The drawing stays on the same line as the last word. */
const named = e => { const at = e.name.lastIndexOf(" ") + 1, [icon, text] = LEADS[e.kind] || [];
  return icon ? `${esc(e.name.slice(0, at))}<span>${esc(e.name.slice(at))}${draw(icon).replace('aria-hidden="true"', `role="img" aria-label="${text}"`)}</span>` : esc(e.name); };
const entry = (e, at) => { const [d, what, sure] = dayIn(e, at);
  return `<li><a href="/${e.id}"><b class="${sure ? "on" : "maybe"}${typeof d === "string" ? " word" : ""}">${d}</b><span><span class="name">${named(e)}</span><small>${esc(what)}</small></span></a></li>`; };

export function sheet(plan, title, {learn = true, more = ""} = {}) {
  const first = plan.months[0], last = plan.months.at(-1);
  return `<section class="planner" aria-label="${esc(title)}, the next twelve months"><header><h2>${esc(title)}</h2><p>${MONTHS[first.month - 1]} ${first.year} to ${MONTHS[last.month - 1]} ${last.year}</p></header>
    <ol>${plan.months.map(m => `<li${m.at === thisMonth ? ' class="now"' : ""}><h3>${MONTHS[m.month - 1]}${m.month === 1 || m === first ? ` <span>${m.year}</span>` : ""}</h3>
      ${m.picks.length ? `<ul>${m.picks.map(e => entry(e, m.at)).join("")}</ul>` : `<p class="free">Nothing big. Use it to learn.</p>`}
      ${more && m.more ? `<p class="rest"><a href="${more}#${monthId(m.month)}">and ${m.more} more</a></p>` : ""}
      ${learn && m.learn.length ? `<p class="learn"><b>Start learning</b> ${m.learn.slice(0, 3).map(k => `<a href="/resources#${k}">${esc(SETS[k].short)}</a>`).join(", ")}</p>` : ""}</li>`).join("")}</ol><p class="on-paper">${DATA.site}. Lighter dates are from last time, so check before you plan around them.</p></section>`;
}
export const planTitle = year => year ? `${YEARS.find(y => y[0] === year)[1]} year` : "Any year";
export const legend = () => `<p class="legend"><span><i class="key on"></i>Announced</span><span><i class="key maybe"></i>Expected, from last time's date</span>${Object.values(LEADS).map(([icon, text]) => `<span>${draw(icon)}${text}</span>`).join("")}</p>`;
