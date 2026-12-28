import {db, together} from "../lib/db.js";
import {fromHere, json, tooMany, whoIs} from "../lib/account.js";
import {followedBy, known, seenOnDevice} from "../lib/follow.js";
import {isReady} from "../lib/mail.js";
import {notify, subscriptionIn, vapidKeys} from "../lib/push.js";

/* The key a browser needs before it can ask for notifications. */
export const GET = async () => isReady() ? json({key: (await vapidKeys()).publicKey}) : json({error: "Notifications are not switched on yet."}, 503);

/* {subscription, events, quiet, was}. Keeps this browser's address and the events it follows. With an account it follows the account's events.
   The first time it sends a notification at once, so that people see that it works. A quiet call only brings the list up to date. */
export async function POST(request) {
  if (!isReady()) return json({error: "Notifications are not switched on yet."}, 503);
  if (!fromHere(request)) return json({error: "Not allowed."}, 403);
  const body = await request.json().catch(() => null), device = subscriptionIn(body);
  if (!device) return json({error: "This browser gave us no address to send to. Try Chrome, Edge or Firefox."}, 400);
  const me = await whoIs(request), pool = await db();
  const {rows: [had]} = await pool.query("select events, progress, person from devices where endpoint = any($1)", [[device.endpoint, String(body.was || "")]]);
  if (!had && await tooMany(pool, "push", request, 60)) return json({error: "Too many tries from your network. Wait an hour and try again."}, 429);

  const before = had ? followedBy(had) : {}, after = me ? followedBy(me) : body.events ? known(body.events, before) : before;
  await together(async client => {
    if (body.was && body.was !== device.endpoint) await client.query("update devices set endpoint = $2 where endpoint = $1 and not exists (select 1 from devices where endpoint = $2)", [String(body.was), device.endpoint]);
    await client.query(`insert into devices (endpoint, keys, person, events, progress) values ($1, $2, $3, $4, $5)
      on conflict (endpoint) do update set keys = excluded.keys, person = excluded.person, events = excluded.events, progress = excluded.progress`, [device.endpoint, device.keys, me?.id ?? null, Object.keys(after), after]);
    await seenOnDevice(client, device.endpoint, before, after);
  });
  if (body.quiet === true) return json({ok: true});

  const n = Object.keys(after).length;
  const answer = await notify(device, {title: "Notifications are on", body: n ? `We'll tell you when ${n === 1 ? "the event you saved" : `one of your ${n} events`} opens, gets a date or is about to close.` : "Save the events you want to hear about, and we'll tell you before they close.", url: n ? "/my-events" : "/events", tag: "hello"}, await vapidKeys())
    .catch(err => { console.error("first notification failed", err.statusCode || err.code || err.message); return "failed"; });
  if (answer === "sent") return json({ok: true});
  await pool.query("delete from devices where endpoint = $1", [device.endpoint]);
  return json({error: answer === "gone" ? "Your browser turned the notification away. Reload the page and try again." : "The notification couldn't be sent. Try again in a few minutes."}, 502);
}

export async function DELETE(request) {
  if (!fromHere(request)) return json({error: "Not allowed."}, 403);
  const body = await request.json().catch(() => null);
  await (await db()).query("delete from devices where endpoint = $1", [String(body?.endpoint || "")]);
  return json({ok: true});
}
