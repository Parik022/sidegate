import {timingSafeEqual} from "node:crypto";
import events from "../lib/events.js";
import {db} from "../lib/db.js";
import {dueFor, mostPressing, todayInIndia} from "../lib/due.js";
import {isReady, mailer, reminderMail} from "../lib/mail.js";

const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/* Vercel calls this once a day. Running it twice is safe, because each reminder is claimed in the
   database first, in the same transaction as the email. A failed email is tried again the next day. */
export async function GET(request) {
  if (!isReady() || !same(request.headers.get("authorization") || "", `Bearer ${process.env.CRON_SECRET}`)) return new Response("Unauthorized", {status: 401});
  const today = todayInIndia(), stopAt = Date.now() + 50_000, pool = await db();
  const due = new Map(events.map(e => [e.id, dueFor(e, today)]).filter(([, list]) => list.length));
  const {rows: people} = await pool.query("select id, email, token, events from people where events && $1 order by id", [[...due.keys()]]);
  const done = {sent: 0, nothing_new: 0, failed: 0, left: 0};

  async function remind(person) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      const lines = [];
      for (const id of person.events) {
        const fresh = [];
        for (const d of due.get(id) || []) {
          const {rowCount} = await client.query("insert into sent (person, event, key) values ($1, $2, $3) on conflict do nothing", [person.id, id, d.key]);
          if (rowCount) fresh.push(d);
        }
        if (fresh.length) lines.push({id, name: events.find(e => e.id === id).name, ...mostPressing(fresh)});
      }
      if (lines.length) {
        lines.sort((a, b) => ["day", "week", "open", "known"].indexOf(a.kind) - ["day", "week", "open", "known"].indexOf(b.kind));
        await mailer().sendMail(reminderMail(person.email, person.token, lines));
      }
      await client.query("commit");
      done[lines.length ? "sent" : "nothing_new"]++;
    } catch (err) {
      await client.query("rollback");
      done.failed++;
      console.error("reminder failed for person", person.id, err.code || err.message);
    } finally {
      client.release();
    }
  }

  const queue = [...people];
  await Promise.all(Array.from({length: 4}, async () => { while (queue.length && Date.now() < stopAt) await remind(queue.shift()); }));
  done.left = queue.length;
  return Response.json(done, {status: done.failed ? 500 : 200});
}
