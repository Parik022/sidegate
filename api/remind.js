import events from "../lib/events.js";
import {db, together} from "../lib/db.js";
import {addDays, byPress, dueFor, hourInIndia, mostPressing, todayInIndia} from "../lib/due.js";
import {hash} from "../lib/account.js";
import {followedBy} from "../lib/follow.js";
import {isReady, mailer, reminderMail, reportMail, weekMail} from "../lib/mail.js";
import {notify, vapidKeys} from "../lib/push.js";
import {toCheck, weekFor} from "../lib/week.js";

/* Vercel sends the secret as a header, and headers lose the spaces around them. */
const allowed = request => isReady() && hash((request.headers.get("authorization") || "").trim()) === hash(`Bearer ${process.env.CRON_SECRET.trim()}`);
const names = new Map(events.map(e => [e.id, e.name])), YEARS = {1: "first-year", 2: "second-year", 3: "third-year", 4: "final-year"};
/* Gmail sends about 500 emails a day. Reminders and codes come first, so Monday's email stops well before that and goes on the next day. */
const MOST_A_DAY = 400;
/* What the privacy page promises to forget, and what nobody needs any more. */
const OLD = `
  delete from codes where asked_at < now() - interval '1 day';
  delete from misses where at < now() - interval '1 day';
  delete from asks where at < now() - interval '1 day';
  delete from sessions where ends_at < now();
  delete from runs where at < now() - interval '60 days';`;

/* Works through a list, a few at a time, until it is empty or the time is up. */
async function each(queue, stopAt, work) {
  await Promise.all(Array.from({length: 4}, async () => { while (queue.length && Date.now() < stopAt) await work(queue.shift()); }));
  return queue.length;
}

/* What is new for one person or device. Each reminder is claimed in the database, so it is never sent twice.
   kept: the table that remembers it, and the column that says whose it is. */
async function newsFor(client, [table, owner], whose, row, today) {
  const lines = [];
  for (const [id, mine] of Object.entries(followedBy(row))) {
    const event = events.find(e => e.id === id), fresh = []; if (!event) continue;
    for (const d of dueFor(event, today, mine)) {
      const {rowCount} = await client.query(`insert into ${table} (${owner}, event, key) values ($1, $2, $3) on conflict do nothing`, [whose, id, d.key]);
      if (rowCount) fresh.push(d);
    }
    if (fresh.length) lines.push({id, name: names.get(id), ...mostPressing(fresh)});
  }
  return lines.sort(byPress);
}

/* Vercel calls this every hour. Everything goes out between 8 in the morning and 9 at night in India: at most one email and
   one notification a day to each person. Running it twice is safe, because everything is claimed in the database first, in
   the same transaction. What fails is tried again an hour later. */
export async function GET(request) {
  if (!allowed(request)) return new Response("Unauthorized", {status: 401});
  const today = todayInIndia(), hour = hourInIndia(), stopAt = Date.now() + 50_000, pool = await db();
  const done = {sent: 0, pushed: 0, weekly: 0, nothing_new: 0, failed: 0, left: 0};
  let problem = null;     // only the error's code, because anyone can read it at /api/status
  /* A failure undoes that person's claims and leaves the others alone. */
  const attempt = async (who, work) => { done[await together(work).catch(err => { problem = err.code || err.statusCode || "ERROR"; console.error("failed for", who, problem, err.message); return "failed"; })]++; };

  const remind = person => attempt(`person ${person.id}`, async client => {
    const {rowCount: free} = await client.query("update people set last_sent = $2 where id = $1 and last_sent is distinct from $2", [person.id, today]);
    if (!free) return "nothing_new";
    const lines = await newsFor(client, ["sent", "person"], person.id, person, today);
    if (!lines.length) { await client.query("update people set last_sent = $2 where id = $1", [person.id, person.last_sent]); return "nothing_new"; }
    await mailer().sendMail(reminderMail(person.email, person.stop_token, lines));
    return "sent";
  });

  const keys = await vapidKeys(pool);
  const push = device => attempt("a device", async client => {
    const {rowCount: free} = await client.query("update devices set last_sent = $2 where endpoint = $1 and last_sent is distinct from $2", [device.endpoint, today]);
    if (!free) return "nothing_new";
    const lines = await newsFor(client, ["pushed", "device"], device.endpoint, device, today), [first] = lines;
    if (!first) { await client.query("update devices set last_sent = $2 where endpoint = $1", [device.endpoint, device.last_sent]); return "nothing_new"; }
    const answer = await notify(device, {title: `${first.name} ${first.text}`, body: lines.length > 1 ? `Also ${lines.slice(1, 4).map(l => `${l.name} ${l.text}`).join("; ")}${lines.length > 4 ? `, and ${lines.length - 4} more` : ""}` : events.find(e => e.id === first.id).lead, url: lines.length > 1 ? "/my-events" : `/${first.id}`, tag: today}, keys);
    if (answer === "gone") { await client.query("delete from devices where endpoint = $1", [device.endpoint]); return "nothing_new"; }
    return "pushed";
  });

  const week = new Map(), sendWeek = person => attempt(`person ${person.id}`, async client => {
    const {rowCount: free} = await client.query("update people set last_weekly = $2, last_sent = $2 where id = $1 and last_sent is distinct from $2", [person.id, today]);
    if (!free) return "nothing_new";
    await mailer().sendMail(weekMail(person.email, person.stop_token, week.get(person.weekly), YEARS[person.weekly]));
    return "weekly";
  });

  if (hour >= 8 && hour < 21) {
    const due = events.filter(e => ["saved", "next"].some(step => dueFor(e, today, [step, today]).length)).map(e => e.id);
    const {rows: people} = await pool.query("select id, email, stop_token, events, progress, last_sent::text from people where reminders and events && $1 and last_sent is distinct from $2 order by id", [due, today]);
    done.left += await each(people, stopAt, remind);
    const {rows: devices} = await pool.query(`select d.endpoint, d.keys, coalesce(p.events, d.events) as events, coalesce(p.progress, d.progress) as progress, d.last_sent::text
      from devices d left join people p on p.id = d.person where coalesce(p.events, d.events) && $1 and d.last_sent is distinct from $2`, [due, today]);
    done.left += await each(devices, stopAt, push);

    /* Monday's email, after the reminders so that nobody gets two in a day. Whoever it didn't reach gets it on Tuesday or Wednesday. */
    const since = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7, monday = addDays(today, -since);
    if (since <= 2 && hour >= 9) {
      for (const year of ["", "1", "2", "3", "4"]) { const w = weekFor(year, today); if (w) week.set(year, w); }
      const {rows: [{n}]} = await pool.query("select coalesce(sum(sent + weekly), 0)::int as n from runs where (at at time zone 'Asia/Kolkata')::date = $1", [today]);
      const {rows: readers} = await pool.query(`select id, email, stop_token, weekly from people where weekly = any($1) and (last_weekly is null or last_weekly < $2) and last_sent is distinct from $3 order by id limit $4`,
        [[...week.keys()], monday, today, Math.max(0, MOST_A_DAY - n - done.sent)]);
      done.left += await each(readers, stopAt, sendWeek);
      await report(monday, today).catch(err => console.error("weekly report failed", err.code || err.message));
    }
  }
  await pool.query(OLD);
  await pool.query("insert into runs (sent, pushed, weekly, failed, unsent, problem) values ($1, $2, $3, $4, $5, $6)", [done.sent, done.pushed, done.weekly, done.failed, done.left, problem && String(problem)]);
  return Response.json(done, {status: done.failed ? 500 : 200});
}

/* Once a week, how the site is doing, to the site's own mailbox. Only counts, nobody's name. */
async function report(monday, today) {
  await together(async client => {
    const {rowCount: free} = await client.query("insert into settings (name, value) values ('report', $1) on conflict (name) do update set value = excluded.value where settings.value <> excluded.value", [JSON.stringify(monday)]);
    if (!free) return;
    const one = async text => (await client.query(text)).rows[0], week = "> now() - interval '7 days'";
    const a = await one(`select count(*)::int as n, count(*) filter (where joined_at ${week})::int as new, count(weekly)::int as weekly, coalesce(sum(cardinality(events)), 0)::int as follows from people`);
    const d = await one(`select count(*)::int as n, count(*) filter (where joined_at ${week})::int as new from devices`);
    const r = await one(`select coalesce(sum(sent), 0)::int as sent, coalesce(sum(pushed), 0)::int as pushed, coalesce(sum(weekly), 0)::int as weekly, coalesce(sum(failed), 0)::int as failed from runs where at ${week}`);
    const t = await one(`select count(*)::int as n from tips where at ${week}`);
    const old = toCheck(today);
    const {rows: top} = await client.query("select e as id, count(*)::int as n from (select unnest(events) as e from people union all select unnest(events) from devices where person is null) x group by e order by n desc, e limit 10");
    await mailer().sendMail(reportMail([["Accounts", `${a.n}, ${a.new} new this week`], ["Events saved in accounts", a.follows], ["Phones and computers with notifications", `${d.n}, ${d.new} new this week`], ["Weekly email readers", a.weekly],
      ["Sent this week", `${r.sent} reminders, ${r.pushed} notifications, ${r.weekly} weekly emails, ${r.failed} failed`], ["Messages from the form", t.n], ["Most saved", top.length ? `\n${top.map(x => `${x.n}  ${names.get(x.id) || x.id}`).join("\n")}\n` : "nothing yet"],
      ["Events to check again", old.length ? `\n${old.slice(0, 20).map(e => `${e.name}, ${e.days === null ? "never checked" : `last checked ${e.days} days ago`} ${e.official}`.trim()).join("\n")}${old.length > 20 ? `\nand ${old.length - 20} more` : ""}` : "none this week"]]));
  });
}
