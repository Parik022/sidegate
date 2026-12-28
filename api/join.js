import {db, together} from "../lib/db.js";
import {fromHere, hash, json, newToken, seal, startSession, weeklyIn} from "../lib/account.js";
import {followedBy, joined, known, setFollowed} from "../lib/follow.js";

/* The second half: the ticket and the code from the email. Makes the account, or sets the new password, and signs in. */
export async function POST(request) {
  if (!fromHere(request)) return json({error: "Not allowed."}, 403);
  const body = await request.json().catch(() => null) || {}, ticket = String(body.ticket || ""), code = String(body.code || "").replace(/\D/g, "");
  if (code.length !== 6) return json({error: "The code has six digits."}, 400);
  /* The try is counted first, so guessing many at once doesn't help. */
  const {rows: [asked]} = await (await db()).query(
    "update codes set tries = tries + 1 where ticket = $1 and tries < 5 and asked_at > now() - interval '15 minutes' returning email, code, password, tries", [hash(ticket)]);
  if (!asked) return json({error: "This code has run out. Ask for a new one.", over: true}, 410);
  if (asked.code !== seal(`${ticket} ${code}`)) return json(asked.tries < 5 ? {error: "That code isn't right. Use the one in the newest email."} : {error: "That's too many wrong codes. Ask for a new one.", over: true}, asked.tries < 5 ? 400 : 410);

  const cookie = await together(async client => {
    await client.query("delete from codes where email = $1", [asked.email]);
    const {rows: [person]} = await client.query(
      `insert into people (email, password, stop_token) values ($1, $2, $3) on conflict (email) do update set password = excluded.password returning id, events, progress, weekly`, [asked.email, asked.password, newToken()]);
    /* Anyone signed in with the old password is signed out. */
    await client.query("delete from sessions where person = $1", [person.id]);
    const before = followedBy(person);
    await setFollowed(client, person.id, before, joined(before, known(body.events)));
    await client.query("update people set weekly = $2 where id = $1", [person.id, weeklyIn(body, person.weekly)]);
    return startSession(client, person.id);
  });
  return json({ok: true}, 200, {"set-cookie": cookie});
}
