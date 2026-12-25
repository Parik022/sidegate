/* The whole path from form to email, on a real database and a small mail server.
   Needs TEST_DATABASE_URL, an empty Postgres database. Skipped without it. */
import test, {after, before, beforeEach} from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import events from "../lib/events.js";
import {closeDb, db} from "../lib/db.js";
import {todayInIndia} from "../lib/due.js";

const url = process.env.TEST_DATABASE_URL, options = {skip: url ? false : "TEST_DATABASE_URL is not set"};
let server, inbox = [], refuse = false, api, ip = 0;

/* Just enough SMTP to accept a message. */
const smtp = () => net.createServer(socket => {
  let data = null, to = "", rest = "";
  socket.write("220 test\r\n");
  socket.on("error", () => {});
  socket.on("data", chunk => {
    rest += chunk;
    for (let at; (at = rest.indexOf("\r\n")) >= 0;) {
      const line = rest.slice(0, at); rest = rest.slice(at + 2);
      if (data !== null) {
        if (line !== ".") { data.push(line); continue; }
        inbox.push({to, text: data.join("\n").replace(/\n (?=\S)/g, " ").replace(/=\n/g, "").replace(/=3D/g, "=")}); data = null; socket.write("250 ok\r\n");
      } else if (/^RCPT/i.test(line)) { to = line.match(/<(.+)>/)[1]; socket.write(refuse ? "550 no\r\n" : "250 ok\r\n"); }
      else if (/^DATA/i.test(line)) { data = []; socket.write("354 go\r\n"); }
      else if (/^QUIT/i.test(line)) socket.end("221 bye\r\n");
      else socket.write("250 ok\r\n");
    }
  });
});

const later = days => new Date(Date.parse(todayInIndia()) + days * 864e5).toISOString().slice(0, 10);
const ask = (body, from = `10.0.0.${++ip}`) => api.subscribe.POST(new Request("https://sidegate.test/api/subscribe", {method: "POST", body: JSON.stringify(body), headers: {"x-forwarded-for": from, host: "evil.test"}}));
const linkIn = (mail, name) => mail.text.match(new RegExp(`https://sidegate\\.test/api/${name}\\?t=[\\w-]+`))[0];
const run = (secret = "s".repeat(20)) => api.remind.GET(new Request("https://sidegate.test/api/remind", {headers: {authorization: `Bearer ${secret}`}}));
async function join(email, ids) {
  assert.equal((await ask({email, events: ids})).status, 200);
  await api.confirm.POST(new Request(linkIn(inbox.at(-1), "confirm"), {method: "POST"}));
  inbox.length = 0;
}

before(async () => {
  if (!url) return;
  server = smtp(); await new Promise(done => server.listen(0, "127.0.0.1", done));
  Object.assign(process.env, {DATABASE_URL: url, SMTP_URL: `smtp://127.0.0.1:${server.address().port}/?ignoreTLS=true`, MAIL_FROM: "Sidegate <hello@sidegate.test>", CRON_SECRET: "s".repeat(20), SITE_URL: "https://sidegate.test/"});
  api = Object.fromEntries(await Promise.all(["subscribe", "confirm", "stop", "remind"].map(async n => [n, await import(`../api/${n}.js`)])));
});
after(async () => { if (url) { await closeDb(); server.close(); } });
beforeEach(async () => { if (url) { inbox.length = 0; refuse = false; await (await db()).query("truncate requests, people, sent"); events[0].next = {closes: later(5)}; events[1].next = null; events[2].next = null; } });

const [A, B, C] = events.map(e => e.id);

test("nobody gets reminders until they confirm, and opening the link is not enough", options, async () => {
  assert.equal((await ask({email: " Me@Example.com ", events: [A, "nonsense"]})).status, 200);
  assert.equal(inbox[0].to, "me@example.com");
  const confirm = linkIn(inbox[0], "confirm");
  assert.equal((await api.confirm.GET(new Request(confirm))).status, 200);
  assert.deepEqual(await (await run()).json(), {sent: 0, nothing_new: 0, failed: 0, left: 0});
  assert.match(await (await api.confirm.POST(new Request(confirm, {method: "POST"}))).text(), /Reminders are on/);
  assert.equal((await api.confirm.POST(new Request(confirm, {method: "POST"}))).status, 404);
  assert.equal((await (await run()).json()).sent, 1);
});

test("a reminder is sent once, even when two runs overlap", options, async () => {
  await join("a@example.com", [A]);
  const both = await Promise.all([run(), run()].map(async r => (await (await r).json()).sent));
  assert.equal(both[0] + both[1], 1);
  assert.equal((await (await run()).json()).sent, 0);
  assert.equal(inbox.length, 1);
  assert.match(inbox[0].text, /closes in 5 days/);
});

test("a date announced after someone signs up is news, an old one is not", options, async () => {
  events[0].next = {closes: later(40)};
  await join("a@example.com", [A, B]);
  assert.equal((await (await run()).json()).sent, 0);
  events[1].next = {opens: later(20), closes: later(50)};
  assert.equal((await (await run()).json()).sent, 1);
  assert.match(inbox[0].text, /has new dates: opens/);
});

test("several events share one email", options, async () => {
  events[1].next = {closes: later(1)};
  await join("a@example.com", [A, B, C]);
  assert.equal((await (await run()).json()).sent, 1);
  assert.equal(inbox.length, 1);
  assert.match(inbox[0].text, /closes tomorrow, on .+ and 1 more/);
});

test("an email that fails is tried again on the next run", options, async () => {
  await join("a@example.com", [A]);
  refuse = true;
  const res = await run();
  assert.equal(res.status, 500);
  assert.equal((await res.json()).failed, 1);
  refuse = false;
  assert.equal((await (await run()).json()).sent, 1);
});

test("stopping deletes the address, by link and by the mail app's own button", options, async () => {
  await join("a@example.com", [A]);
  await run();
  assert.match(inbox[0].text, /List-Unsubscribe-Post: List-Unsubscribe=One-Click/);
  const stop = linkIn(inbox[0], "stop");
  await api.stop.GET(new Request(stop));
  assert.equal((await (await db()).query("select 1 from people")).rowCount, 1);
  await api.stop.POST(new Request(stop, {method: "POST"}));
  assert.equal((await (await db()).query("select 1 from people union all select 1 from sent")).rowCount, 0);
});

test("asking again replaces the list only after confirming", options, async () => {
  await join("a@example.com", [A]);
  await ask({email: "a@example.com", events: [B]});
  const listed = async () => (await (await db()).query("select events from people")).rows[0].events;
  assert.deepEqual(await listed(), [A]);
  await api.confirm.POST(new Request(linkIn(inbox[0], "confirm"), {method: "POST"}));
  assert.deepEqual(await listed(), [B]);
});

test("it can't be used to flood an inbox, or many inboxes", options, async () => {
  const one = [];
  for (let i = 0; i < 4; i++) one.push((await ask({email: "a@example.com", events: [A]})).status);
  assert.deepEqual(one, [200, 200, 429, 429]);
  const many = [];
  for (let i = 0; i < 12; i++) many.push((await ask({email: `p${i}@example.com`, events: [A]}, "10.9.9.9")).status);
  assert.deepEqual(many.slice(9), [200, 429, 429]);
});

test("bad input and strangers are refused", options, async () => {
  for (const email of ["", "nope", "a@b", "a@example.com,b@example.com", "a@example.com\nBcc: b@example.com", 5]) assert.equal((await ask({email, events: [A]})).status, 400, String(email));
  assert.equal((await ask({email: "a@example.com", events: ["nonsense"]})).status, 400);
  assert.equal((await ask(null)).status, 400);
  assert.equal((await run("wrong")).status, 401);
  assert.equal(inbox.length, 0);
});

test("a failed confirmation email leaves nothing behind", options, async () => {
  refuse = true;
  assert.equal((await ask({email: "a@example.com", events: [A]})).status, 502);
  assert.equal((await (await db()).query("select 1 from requests")).rowCount, 0);
});
