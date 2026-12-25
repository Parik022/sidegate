import {randomBytes} from "node:crypto";
import events from "../lib/events.js";
import {db} from "../lib/db.js";
import {dueFor, todayInIndia} from "../lib/due.js";
import {page} from "../lib/page.js";

const tokenOf = request => new URL(request.url).searchParams.get("t") || "";
const expired = () => page("This link has expired", "Links work for two days and only once. Save your events and ask for reminders again.", {status: 404});

/* Opening the link only shows a button, because mail scanners open links too. */
export async function GET(request) {
  const {rowCount} = await (await db()).query("select 1 from requests where token = $1 and asked_at > now() - interval '2 days'", [tokenOf(request)]);
  return rowCount ? page("Turn on your reminders?", "We'll email you when a saved event opens, gets a date or is about to close.", {button: "Turn on reminders"}) : expired();
}

export async function POST(request) {
  const client = await (await db()).connect();
  try {
    await client.query("begin");
    const {rows: [asked]} = await client.query("delete from requests where token = $1 and asked_at > now() - interval '2 days' returning email, events", [tokenOf(request)]);
    if (!asked) { await client.query("rollback"); return expired(); }
    const {rows: [person]} = await client.query(
      `insert into people (email, token, events) values ($1, $2, $3) on conflict (email) do update set events = excluded.events returning id`,
      [asked.email, randomBytes(24).toString("base64url"), asked.events]);
    /* They can already see today's dates on the site, so only later changes count as news. */
    for (const e of events.filter(e => asked.events.includes(e.id)))
      for (const due of dueFor(e, todayInIndia()).filter(d => d.kind === "known"))
        await client.query("insert into sent (person, event, key) values ($1, $2, $3) on conflict do nothing", [person.id, e.id, due.key]);
    await client.query("commit");
    return page("Reminders are on", `We'll write to you about ${asked.events.length === 1 ? "one event" : `${asked.events.length} events`}. Every email has a link to stop.`);
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}
