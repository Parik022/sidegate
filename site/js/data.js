/* Gets the events ready before any page uses them. The build puts them in globalThis.DATA: all of it when it writes the
   pages, and a light copy in the browser, where a page about one event carries the rest of that event in #here. */
import {$, inBrowser} from "./util.js";

const LISTS = ["by", "backed", "dates", "before", "sources", "rounds", "prizes", "tips", "own", "learn", "people"];
if (inBrowser) {
  const here = $("here"), more = here ? JSON.parse(here.textContent) : {};
  for (const e of DATA.events) {
    for (const key of LISTS) e[key] ??= [];
    e.months ??= [];
    if (more.event?.id === e.id) Object.assign(e, more.event);
  }
  Object.assign(DATA.sets, more.sets);
}
