import {randomUUID} from "node:crypto";
import events from "../lib/events.js";
import {db} from "../lib/db.js";
import {fromHere, json, whoIs} from "../lib/account.js";
import {followedBy} from "../lib/follow.js";
import {standing, todayInIndia} from "../lib/due.js";
import {listMail, mailer} from "../lib/mail.js";

/* Emails someone their own saved events now, so they can see that our emails reach them. */
export async function POST(request) {
  if (!fromHere(request)) return json({error: "Not allowed."}, 403);
  const me = await whoIs(request); if (!me) return json({error: "Please sign in again."}, 401);
  if (!me.events.length) return json({error: "Save an event first, then we'll have something to send."}, 400);
  const pool = await db();
  const {rows: [had]} = await pool.query("select count(*)::int as today from sent where person = $1 and event = '' and at > now() - interval '1 day'", [me.id]);
  if (had.today >= 3) return json({error: "You've had this three times today. Try again tomorrow."}, 429);
  const mine = followedBy(me), lines = events.filter(e => mine[e.id]).map(e => ({id: e.id, name: e.name, text: standing(e, todayInIndia(), mine[e.id])}));
  try {
    await mailer().sendMail(listMail(me.email, me.stop_token, lines));
  } catch (err) {
    console.error("list email failed", err.code || err.message);
    return json({error: "The email couldn't be sent. Try again in a few minutes."}, 502);
  }
  await pool.query("delete from sent where person = $1 and event = '' and at < now() - interval '1 day'", [me.id]);
  await pool.query("insert into sent (person, event, key) values ($1, '', $2)", [me.id, `list ${randomUUID()}`]);
  return json({ok: true});
}
