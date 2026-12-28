import {db, together} from "../lib/db.js";
import {emailIn, from, fromHere, json, startSession} from "../lib/account.js";
import {followedBy, joined, known, setFollowed} from "../lib/follow.js";
import {isReady, missing} from "../lib/mail.js";
import {matches} from "../lib/password.js";

/* The site asks this before it offers accounts. It names the settings still to add, never their values. */
export const GET = () => json(isReady() ? {ready: true} : {ready: false, missing: missing()});

/* Signs in with a password. Events saved in this browser are added to the ones in the account. */
export async function POST(request) {
  if (!isReady()) return json({error: "Accounts are not switched on yet."}, 503);
  if (!fromHere(request)) return json({error: "Not allowed."}, 403);
  const body = await request.json().catch(() => null), email = emailIn(body);
  if (!email) return json({error: "That email address doesn't look right.", field: "email"}, 400);
  const password = typeof body.password === "string" ? body.password.slice(0, 200) : "", pool = await db(), ip = from(request);
  await pool.query("delete from misses where at < now() - interval '1 day'");
  const {rows: [missed]} = await pool.query(
    "select count(*) filter (where email = $1)::int as here, count(*) filter (where ip = $2)::int as from_you from misses where at > now() - interval '15 minutes' and (email = $1 or ip = $2)", [email, ip]);
  if (missed.here >= 10 || missed.from_you >= 50) return json({error: "Too many tries. Wait 15 minutes, or set a new password."}, 429);

  const {rows: [person]} = await pool.query("select id, password, events, progress from people where email = $1", [email]);
  if (!await matches(password, person?.password)) {
    await pool.query("insert into misses (email, ip) values ($1, $2)", [email, ip]);
    return json({error: "That email and password don't match.", field: "password"}, 401);
  }
  const cookie = await together(async client => {
    await client.query("delete from misses where email = $1", [email]);
    const before = followedBy(person);
    await setFollowed(client, person.id, before, joined(before, known(body.events)));
    return startSession(client, person.id);
  });
  return json({ok: true}, 200, {"set-cookie": cookie});
}
