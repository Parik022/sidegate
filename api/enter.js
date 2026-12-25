import {db, together} from "../lib/db.js";
import {hash, markSeen, newToken, startSession} from "../lib/account.js";
import {page} from "../lib/page.js";

const tokenOf = request => hash(new URL(request.url).searchParams.get("t") || "");
const LIVE = "asked_at > now() - interval '30 minutes'";
const expired = () => page("This link has expired", "Links work once, for 30 minutes. Ask for a new one.", {link: ["/login.html", "Sign in again"], status: 404});

/* Opening the link only shows a button, because mail scanners open links too. */
export async function GET(request) {
  const {rows: [link]} = await (await db()).query(`select email from links where token = $1 and ${LIVE}`, [tokenOf(request)]);
  return link ? page("Sign in to Sidegate", `You're signing in as ${link.email}.`, {button: "Sign in"}) : expired();
}

/* Makes the account the first time. Events saved in the browser that asked are added to the ones in the account. */
export async function POST(request) {
  const cookie = await together(async client => {
    const {rows: [link]} = await client.query(`delete from links where token = $1 and ${LIVE} returning email, events`, [tokenOf(request)]);
    if (!link) return null;
    const {rows: [before]} = await client.query("select events from people where email = $1", [link.email]);
    const {rows: [person]} = await client.query(
      `insert into people (email, events, stop_token) values ($1, $2, $3) on conflict (email)
       do update set events = array(select distinct unnest(people.events || excluded.events)) returning id`, [link.email, link.events, newToken()]);
    await markSeen(client, person.id, link.events.filter(id => !before?.events.includes(id)));
    return startSession(client, person.id);
  });
  return cookie ? new Response(null, {status: 303, headers: {location: "/account.html", "set-cookie": cookie, "cache-control": "no-store"}}) : expired();
}
