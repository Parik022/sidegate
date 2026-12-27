import events from "../lib/events.js";
import {db, together} from "../lib/db.js";
import {byPress, dueFor, hourInIndia, mostPressing, todayInIndia} from "../lib/due.js";
import {hash} from "../lib/account.js";
import {isReady, mailer, reminderMail} from "../lib/mail.js";

/* Vercel sends the secret as a header, and headers lose the spaces around them. */
const allowed = request => isReady() && hash((request.headers.get("authorization") || "").trim()) === hash(`Bearer ${process.env.CRON_SECRET.trim()}`);

/* Vercel calls this every hour. Emails go out between 8 in the morning and 9 at night in India, at most one
   a day to each person. Running it twice is safe, because each reminder is claimed in the database first, in
   the same transaction as the email. An email that fails is tried again an hour later. */
export async function GET(request) {
  if (!allowed(request)) return new Response("Unauthorized", {status: 401});
  const today = todayInIndia(), hour = hourInIndia(), stopAt = Date.now() + 50_000, pool = await db();
  const done = {sent: 0, nothing_new: 0, failed: 0, left: 0};
  let problem = null;     // only the error's code, because anyone can read it at /api/status

  const remind = person => together(async client => {
    const {rowCount: free} = await client.query("update people set last_sent = $2 where id = $1 and last_sent is distinct from $2", [person.id, today]);
    if (!free) return "nothing_new";
    const lines = [];
    for (const id of person.events) {
      const fresh = [];
      for (const d of due.get(id) || []) {
        const {rowCount} = await client.query("insert into sent (person, event, key) values ($1, $2, $3) on conflict do nothing", [person.id, id, d.key]);
        if (rowCount) fresh.push(d);
      }
      if (fresh.length) lines.push({id, name: events.find(e => e.id === id).name, ...mostPressing(fresh)});
    }
    if (!lines.length) { await client.query("update people set last_sent = $2 where id = $1", [person.id, person.last_sent]); return "nothing_new"; }
    await mailer().sendMail(reminderMail(person.email, person.stop_token, lines.sort(byPress)));
    return "sent";
  }).catch(err => { problem = err.code || "ERROR"; console.error("reminder failed for person", person.id, err.code || err.message); return "failed"; });

  const due = new Map(events.map(e => [e.id, dueFor(e, today)]).filter(([, list]) => list.length));
  if (hour >= 8 && hour < 21) {
    const {rows: queue} = await pool.query("select id, email, stop_token, events, last_sent::text from people where reminders and events && $1 and last_sent is distinct from $2 order by id", [[...due.keys()], today]);
    await Promise.all(Array.from({length: 4}, async () => { while (queue.length && Date.now() < stopAt) done[await remind(queue.shift())]++; }));
    done.left = queue.length;
  }
  await pool.query("delete from runs where at < now() - interval '60 days'");
  await pool.query("insert into runs (sent, failed, unsent, problem) values ($1, $2, $3, $4)", [done.sent, done.failed, done.left, problem]);
  return Response.json(done, {status: done.failed ? 500 : 200});
}
