/* Free places to learn, by subject. */
import {esc, plural} from "../util.js";
import {EVENTS, SETS} from "../events.js";
import {followJump} from "../jump.js";
import {companiesOf} from "../events.js";
import {group, head, jump, lessons, logo} from "../parts.js";

/* Beside the title: a shelf with one book for each subject. */
const shelf = sets => `<nav class="shelf" aria-label="Shelf of subjects">${sets.map(([k, s]) => `<a href="#${k}">${esc(s.short)}</a>`).join("")}</nav>`;
export function html() {
  const sets = Object.entries(SETS), usedBy = k => EVENTS.filter(e => e.learn.includes(k)).length;
  const own = EVENTS.filter(e => e.own.length).sort((a, b) => a.name.localeCompare(b.name));
  return `${head([], "What to <em>learn from</em>", "Free places to learn and practise, picked for the events here. Take a subject off the shelf, or go to one event's list.", {side: shelf(sets)})}
    <div class="content">${jump("Subjects", [...sets.map(([k, s]) => [k, esc(s.short), usedBy(k)]), ["one-event", "By event", own.length]])}<div class="wrap groups">${sets.map(([k, s]) => group(k, esc(s.title), `${esc(s.about)}<em>For ${plural(usedBy(k), "event")}</em>`, lessons(s.links))).join("")}</div>
    <section class="part tint" id="one-event"><div class="wrap"><h2>Made for one event</h2><p class="lead">Past questions, winning code and first-hand accounts, for the ones where we found some.</p>
      <ul class="picks">${own.map(e => `<li><a href="/${e.id}-resources">${logo(companiesOf(e)[0])}${esc(e.name)}</a></li>`).join("")}</ul></div></section></div>`;
}
export const start = followJump;
