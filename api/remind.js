import events from "../lib/events.js";
import {db, together} from "../lib/db.js";
import {byPress, dueFor, mostPressing, todayInIndia} from "../lib/due.js";
import {hash} from "../lib/account.js";
import {isReady, mailer, reminderMail} from "../lib/mail.js";

/* Vercel calls this once a day. Running it twice is safe, because each reminder is claimed in the
   database first, in the same transaction as the email. A failed email is tried again the next day. */
export async function GET(request) {
  if (!isReady() || hash(request.headers.get("authorization") || "") !== hash(`Bearer ${process.env.CRON_SECRET}`)) return new Response("Unauthorized", {status: 401});
  const today = todayInIndia(), stopAt = Date.now() + 50_000, pool = await db();
  const due = new Map(events.map(e => [e.id, dueFor(e, today)]).filter(([, list]) => list.length));
  const {rows: people} = await pool.query("select id, email, stop_token, events from people where reminders and events && $1 order by id", [[...due.keys()]]);
  const done = {sent: 0, nothing_new: 0, failed: 0, left: 0};

  const remind = person => together(async client => {
    const lines = [];
    for (const id of person.events) {
      const fresh = [];
      for (const d of due.get(id) || []) {
        const {rowCount} = await client.query("insert into sent (person, event, key) values ($1, $2, $3) on conflict do nothing", [person.id, id, d.key]);
        if (rowCount) fresh.push(d);
      }
      if (fresh.length) lines.push({id, name: events.find(e => e.id === id).name, ...mostPressing(fresh)});
    }
    if (lines.length) await mailer().sendMail(reminderMail(person.email, person.stop_token, lines.sort(byPress)));
    return lines.length ? "sent" : "nothing_new";
  }).catch(err => { console.error("reminder failed for person", person.id, err.code || err.message); return "failed"; });

  const queue = [...people];
  await Promise.all(Array.from({length: 4}, async () => { while (queue.length && Date.now() < stopAt) done[await remind(queue.shift())]++; }));
  done.left = queue.length;
  return Response.json(done, {status: done.failed ? 500 : 200});
}
