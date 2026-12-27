import events from "../lib/events.js";
import {db, together} from "../lib/db.js";
import {endSession, fromHere, json, known, markSeen, noCookie, whoIs} from "../lib/account.js";
import {addDays, hourInIndia, nextFor, todayInIndia} from "../lib/due.js";

/* What the account page shows, with the next email for each saved event. */
async function show(me) {
  const pool = await db(), today = todayInIndia();
  const {rows} = await pool.query("select event, key from sent where person = $1", [me.id]);
  const had = id => new Set(rows.filter(r => r.event === id).map(r => r.key));
  const from = me.last_sent === today || hourInIndia() >= 21 ? addDays(today, 1) : today;
  const coming = events.filter(e => me.events.includes(e.id)).map(e => nextFor(e, from, had(e.id))).filter(Boolean).sort((a, b) => a.on.localeCompare(b.on));
  return {email: me.email, events: me.events, reminders: me.reminders, coming};
}
const signedOut = () => json({error: "Please sign in again."}, 401, {"set-cookie": noCookie()});

export async function GET(request) {
  const me = await whoIs(request);
  return me ? json(await show(me)) : signedOut();
}

/* {events: [...]} replaces the saved list, {reminders: true or false} turns the emails on or off. */
export async function PUT(request) {
  if (!fromHere(request)) return json({error: "Not allowed."}, 403);
  const me = await whoIs(request); if (!me) return signedOut();
  const body = await request.json().catch(() => null) || {};
  const saved = Array.isArray(body.events) ? known(body.events) : me.events;
  const reminders = typeof body.reminders === "boolean" ? body.reminders : me.reminders;
  await together(async client => {
    await client.query("update people set events = $2, reminders = $3 where id = $1", [me.id, saved, reminders]);
    await markSeen(client, me.id, saved.filter(id => !me.events.includes(id)));
  });
  return json(await show({...me, events: saved, reminders}));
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
