import {timingSafeEqual} from "node:crypto";
import {db} from "../lib/db.js";
import {feedOf} from "../lib/account.js";
import {calendar} from "../lib/calendar.js";
import events from "../lib/events.js";
import {followedBy} from "../lib/follow.js";
import {isReady, site} from "../lib/mail.js";

const YEARS = {1: "first year", 2: "second year", 3: "third year", 4: "final year"};
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/* A calendar to follow: ?year=2, ?ids=honda-sozo,quantile, ?me=<someone's own address from their account>, or everything.
   Calendars ask again a few times a day, so a date that changes here changes there. &file downloads it instead. */
export async function GET(request) {
  const q = new URL(request.url).searchParams, me = q.get("me"), ids = q.get("ids"), year = YEARS[q.get("year")] && q.get("year");
  let made, own = false;
  if (me) {
    const [id] = me.split("."), {rows: [person]} = isReady() && /^\d{1,15}\.[0-9a-f]{32}$/.test(me) ? await (await db()).query("select id, stop_token, events, progress from people where id = $1", [id]) : {rows: []};
    if (!person || !same(feedOf(person), me)) return new Response("This calendar is gone. Add it again from your account on Sidegate.", {status: 404});
    const progress = followedBy(person);
    own = true; made = {name: "My Sidegate events", list: events.filter(e => progress[e.id]), progress, chosen: true};
  } else if (ids) {
    const list = events.filter(e => ids.split(",").includes(e.id));
    made = {name: list.length === 1 ? list[0].name : "Sidegate events", list, chosen: true};
  } else made = {name: `Sidegate${year ? `, ${YEARS[year]}` : ""}`, list: events.filter(e => !year || !e.years?.length || e.years.includes(+year))};
  return new Response(calendar({...made, site: site()}), {headers: {
    "content-type": "text/calendar; charset=utf-8",
    "content-disposition": `${q.has("file") ? "attachment" : "inline"}; filename="${ids && made.list.length === 1 ? made.list[0].id : "sidegate"}.ics"`,
    "cache-control": own ? "private, no-store" : "public, max-age=3600, s-maxage=21600",
  }});
}
export const HEAD = async request => { const res = await GET(request); return new Response(null, {status: res.status, headers: res.headers}); };
