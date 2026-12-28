/* Looking things up by what someone typed. The search box and the lists use the same rules, so they find the same things. */
import {SETS, companiesOf, monthsOf} from "./events.js";
import {monthName} from "./dates.js";

const words = text => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9₹&]+/g, " ").trim();
const LEADS = {offer: "job internship paid", interview: "interview", experience: "experience"};
const YEARS = {1: "first year 1st year", 2: "second year 2nd year", 3: "third year 3rd year", 4: "final year fourth year 4th year"};
const FILLER = new Set(["a", "an", "and", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with"]);

/* "gsoc" for Google Summer of Code, and "cfg" for JPMorgan Code for Good. */
const initials = name => (name.match(/\p{Lu}|\b\p{Ll}/gu) || []).join("");
const short = e => `${initials(e.name)} ${initials(companiesOf(e).reduce((name, c) => name.replace(c, ""), e.name))}`;

/* Gets three texts ready: its name, what else people would call it, and the rest of what we say about it. */
export const ready = (name, also, rest = []) => [[name], also, rest].map(list => ` ${words(list.filter(Boolean).join(" "))}`);
const once = make => { const made = new Map(); return x => { if (!made.has(x)) made.set(x, make(x)); return made.get(x); }; };
export const eventWords = once(e => ready(`${e.name} ${short(e)}`,
  [e.lead, ...companiesOf(e), e.type, LEADS[e.kind], e.women && "women girls", e.group, ...(e.years || [1, 2, 3, 4]).map(y => YEARS[y]), ...monthsOf(e).map(monthName), ...e.learn.map(k => `${SETS[k].short} ${SETS[k].words}`), ...e.people.map(p => `${p.short || ""} ${p.name}`)], [e.about, e.who]));
export const storyWords = once(p => ready(`${p.short || ""} ${p.name}`, [p.got, p.result, p.event.name, p.event.type, ...companiesOf(p.event), "story"], [p.hook, ...p.route]));

/* How well something fits, and 0 when it doesn't. Every word typed has to start a word of it. A name that starts with what was typed
   comes first. "jp morgan" finds JPMorgan, "hackathons for women" finds a hackathon for women. */
export function fit([name, also, rest], typed) {
  const asked = words(typed); if (!asked) return 0;
  const all = name + also + rest, run = asked.replaceAll(" ", ""), parts = name.trim().split(" ");
  const main = asked.split(" ").filter(w => !FILLER.has(w)), each = (main.length ? main : [asked]).map(w => w.length > 3 ? w.replace(/s$/, "") : w);
  const starts = text => each.every(w => text.includes(` ${w}`));
  if (name.startsWith(` ${asked}`)) return 8;
  if (name.includes(` ${asked}`)) return 6;
  if (starts(name) || parts.some((_, i) => parts.slice(i).join("").startsWith(run))) return 5;
  if (starts(name + also)) return 4;
  if (starts(all)) return 3;
  return each.every(w => w.length > 3 && all.includes(w)) ? 1 : 0;
}
