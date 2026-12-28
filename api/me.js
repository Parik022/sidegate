import events from "../lib/events.js";
import {db, together} from "../lib/db.js";
import {endSession, feedOf, fromHere, json, noCookie, weeklyIn, whoIs} from "../lib/account.js";
import {followedBy, known, setFollowed} from "../lib/follow.js";
import {addDays, hourInIndia, nextFor, todayInIndia} from "../lib/due.js";

/* What the account page shows, with the next email for each saved event. */
async function show(me) {
  const pool = await db(), today = todayInIndia(), mine = followedBy(me);
  const {rows} = await pool.query("select event, key from sent where person = $1", [me.id]);
  const had = id => new Set(rows.filter(r => r.event === id).map(r => r.key));
  const from = me.last_sent === today || hourInIndia() >= 21 ? addDays(today, 1) : today;
  const coming = events.filter(e => mine[e.id]).map(e => nextFor(e, from, had(e.id), mine[e.id])).filter(Boolean).sort((a, b) => a.on.localeCompare(b.on));
  return {email: me.email, events: mine, reminders: me.reminders, weekly: me.weekly, coming, feed: feedOf(me)};
}
const signedOut = () => json({error: "Please sign in again."}, 401, {"set-cookie": noCookie()});

export async function GET(request) {
  const me = await whoIs(request);
  return me ? json(await show(me)) : signedOut();
}

/* {events: {...}} replaces the list, {reminders: true or false} turns the emails on or off, {weekly: a year or null} is Monday's email. */
export async function PUT(request) {
  if (!fromHere(request)) return json({error: "Not allowed."}, 403);
  const me = await whoIs(request); if (!me) return signedOut();
  const body = await request.json().catch(() => null) || {};
  const before = followedBy(me), after = body.events && typeof body.events === "object" ? known(body.events, before) : before;
  const reminders = typeof body.reminders === "boolean" ? body.reminders : me.reminders, weekly = weeklyIn(body, me.weekly);
  await together(async client => {
    await setFollowed(client, me.id, before, after);
    await client.query("update people set reminders = $2, weekly = $3 where id = $1", [me.id, reminders, weekly]);
  });
  return json(await show({...me, events: Object.keys(after), progress: after, reminders, weekly}));
}

/* Signs out, or with ?account deletes everything we have about the person. */
export async function DELETE(request) {
  if (!fromHere(request)) return json({error: "Not allowed."}, 403);
  if (new URL(request.url).searchParams.has("account")) {
    const me = await whoIs(request); if (!me) return signedOut();
    await together(async client => { for (const table of ["codes", "misses", "people"]) await client.query(`delete from ${table} where email = $1`, [me.email]); });
  } else await endSession(request);
  return json({ok: true}, 200, {"set-cookie": noCookie()});
}
