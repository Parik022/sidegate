import {db, together} from "../lib/db.js";
import {endSession, fromHere, json, known, markSeen, noCookie, whoIs} from "../lib/account.js";

const show = ({email, events, reminders}) => ({email, events, reminders});
const signedOut = () => json({error: "Please sign in again."}, 401, {"set-cookie": noCookie()});

export async function GET(request) {
  const me = await whoIs(request);
  return me ? json(show(me)) : signedOut();
}

/* {events: [...]} replaces the saved list, {reminders: true or false} turns the emails on or off. */
export async function PUT(request) {
  if (!fromHere(request)) return json({error: "Not allowed."}, 403);
  const me = await whoIs(request); if (!me) return signedOut();
  const body = await request.json().catch(() => null) || {};
  const events = Array.isArray(body.events) ? known(body.events) : me.events;
  const reminders = typeof body.reminders === "boolean" ? body.reminders : me.reminders;
  await together(async client => {
    await client.query("update people set events = $2, reminders = $3 where id = $1", [me.id, events, reminders]);
    await markSeen(client, me.id, events.filter(id => !me.events.includes(id)));
  });
  return json(show({...me, events, reminders}));
}

/* Signs out, or with ?account deletes everything we have about the person. */
export async function DELETE(request) {
  if (!fromHere(request)) return json({error: "Not allowed."}, 403);
  if (new URL(request.url).searchParams.has("account")) {
    const me = await whoIs(request); if (!me) return signedOut();
    await together(async client => { await client.query("delete from links where email = $1", [me.email]); await client.query("delete from people where id = $1", [me.id]); });
  } else await endSession(request);
  return json({ok: true}, 200, {"set-cookie": noCookie()});
}
