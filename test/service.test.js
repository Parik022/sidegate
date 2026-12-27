/* The whole path from form to email, on a real database and a small mail server.
   Needs TEST_DATABASE_URL, an empty Postgres database. Skipped without it. */
import test, {after, before, beforeEach, mock} from "node:test";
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

/* The clock says ten in the morning in India, because reminders wait until morning. */
const clock = (hour, days = 0) => mock.timers.setTime(Date.parse(`${START}T${String(hour).padStart(2, "0")}:00:00+05:30`) + days * 864e5);
const START = todayInIndia();
const later = days => new Date(Date.parse(todayInIndia()) + days * 864e5).toISOString().slice(0, 10);
const at = (path, options = {}) => new Request(`https://sidegate.test/api/${path}`, options);
const ask = (body, from = `10.0.0.${++ip}`) => api.login.POST(at("login", {method: "POST", body: JSON.stringify(body), headers: {"x-forwarded-for": from, host: "evil.test"}}));
const linkIn = (mail, name) => mail.text.match(new RegExp(`https://sidegate\\.test/api/${name}\\?t=[\\w-]+`))[0];
const run = (secret = "s".repeat(20)) => api.remind.GET(at("remind", {headers: {authorization: `Bearer ${secret}`}}));
const cookieOf = res => res.headers.get("set-cookie").split(";")[0];
const as = (cookie, method = "GET", body, path = "me", origin = "https://sidegate.test") => api.me[method](at(path, {method, headers: {cookie, origin}, body: body && JSON.stringify(body)}));
const rows = async sql => (await (await db()).query(sql)).rowCount;
/* Signs in and gives back the cookie. */
async function join(email, ids = []) {
  assert.equal((await ask({email, events: ids})).status, 200);
  const res = await api.enter.POST(new Request(linkIn(inbox.at(-1), "enter"), {method: "POST"}));
  assert.equal(res.status, 303);
  inbox.length = 0;
  return cookieOf(res);
}

before(async () => {
  if (!url) return;
  mock.timers.enable({apis: ["Date"]});
  server = smtp(); await new Promise(done => server.listen(0, "127.0.0.1", done));
  Object.assign(process.env, {DATABASE_URL: url, SMTP_URL: `smtp://127.0.0.1:${server.address().port}/?ignoreTLS=true`, MAIL_FROM: "Sidegate <hello@sidegate.test>", CRON_SECRET: "s".repeat(20), SITE_URL: "https://sidegate.test/"});
  api = Object.fromEntries(await Promise.all(["login", "enter", "me", "stop", "remind", "status"].map(async n => [n, await import(`../api/${n}.js`)])));
});
after(async () => { if (url) { await closeDb(); server.close(); } });
beforeEach(async () => { if (url) { clock(10); inbox.length = 0; refuse = false; await (await db()).query("truncate links, people, sessions, sent, runs"); events[0].next = {closes: later(5)}; events[1].next = null; events[2].next = null; } });

const [A, B, C] = events.map(e => e.id);

test("there is no account until the button behind the link is pressed, and the link works once", options, async () => {
  assert.equal((await ask({email: " Me@Example.com ", events: [A, "nonsense"]})).status, 200);
  assert.equal(inbox[0].to, "me@example.com");
  const enter = linkIn(inbox[0], "enter");
  assert.match(await (await api.enter.GET(new Request(enter))).text(), /me@example\.com/);
  assert.equal(await rows("select 1 from people"), 0);
  const res = await api.enter.POST(new Request(enter, {method: "POST"}));
  assert.match(res.headers.get("set-cookie"), /HttpOnly; SameSite=Lax; Secure/);
  assert.deepEqual(await (await as(cookieOf(res))).json(), {email: "me@example.com", events: [A], reminders: true});
  assert.equal((await api.enter.POST(new Request(enter, {method: "POST"}))).status, 404);
});

test("an old link does not work", options, async () => {
  await ask({email: "a@example.com"});
  await (await db()).query("update links set asked_at = now() - interval '31 minutes'");
  const enter = linkIn(inbox[0], "enter");
  assert.equal((await api.enter.GET(new Request(enter))).status, 404);
  assert.equal((await api.enter.POST(new Request(enter, {method: "POST"}))).status, 404);
});

test("the database holds no usable link or session", options, async () => {
  const cookie = await join("a@example.com");
  await ask({email: "a@example.com"});
  const {rows: [kept]} = await (await db()).query("select (select token from links) link, (select token from sessions) session");
  assert.ok(!cookie.includes(kept.session) && !linkIn(inbox[0], "enter").includes(kept.link));
  assert.equal((await as(`sidegate=${kept.session}`)).status, 401);
});

test("signing in on another device joins both lists", options, async () => {
  const laptop = await join("a@example.com", [A]), phone = await join("a@example.com", [B]);
  for (const cookie of [laptop, phone]) assert.deepEqual((await (await as(cookie)).json()).events.sort(), [A, B].sort());
  await as(phone, "PUT", {events: [B, "nonsense"]});
  assert.deepEqual((await (await as(laptop)).json()).events, [B]);
});

test("strangers and other sites can't read or change an account", options, async () => {
  const cookie = await join("a@example.com", [A]);
  for (const bad of ["", "sidegate=", "sidegate=" + "x".repeat(43)]) for (const method of ["GET", "PUT"]) assert.equal((await as(bad, method, method === "PUT" ? {events: []} : undefined)).status, 401);
  for (const [method, path] of [["PUT", "me"], ["DELETE", "me"], ["DELETE", "me?account"]]) assert.equal((await as(cookie, method, method === "PUT" ? {events: []} : undefined, path, "https://evil.test")).status, 403);
  assert.deepEqual((await (await as(cookie)).json()).events, [A]);
});

test("one person's changes don't touch another's", options, async () => {
  const a = await join("a@example.com", [A]), b = await join("b@example.com", [B]);
  await as(a, "PUT", {events: [], reminders: false});
  await as(a, "DELETE", undefined, "me?account");
  assert.deepEqual(await (await as(b)).json(), {email: "b@example.com", events: [B], reminders: true});
});

test("signing out ends that session only, deleting removes everything", options, async () => {
  const laptop = await join("a@example.com", [A]), phone = await join("a@example.com");
  await run();
  await as(laptop, "DELETE");
  assert.equal((await as(laptop)).status, 401);
  assert.equal((await as(phone)).status, 200);
  await ask({email: "a@example.com"});
  assert.match((await as(phone, "DELETE", undefined, "me?account")).headers.get("set-cookie"), /sidegate=; .*Max-Age=0/);
  assert.equal(await rows("select 1 from people union all select 1 from sessions union all select 1 from sent union all select 1 from links"), 0);
});

test("a reminder is sent once, even when two runs overlap", options, async () => {
  await join("a@example.com", [A]);
  const both = await Promise.all([run(), run()].map(async r => (await (await r).json()).sent));
  assert.equal(both[0] + both[1], 1);
  assert.equal((await (await run()).json()).sent, 0);
  assert.equal(inbox.length, 1);
  assert.match(inbox[0].text, /closes in 5 days/);
});

test("a date announced after someone saves an event is news, an old one is not", options, async () => {
  events[0].next = {closes: later(40)};
  const cookie = await join("a@example.com", [B]);
  await as(cookie, "PUT", {events: [A, B]});
  assert.equal((await (await run()).json()).sent, 0);
  events[1].next = {opens: later(20), closes: later(50)};
  assert.equal((await (await run()).json()).sent, 1);
  assert.match(inbox[0].text, /has new dates: opens/);
});

test("signing in again doesn't hide news that is still to be sent", options, async () => {
  await join("a@example.com", [B]);
  events[1].next = {closes: later(40)};
  await join("a@example.com", [B]);
  assert.equal((await (await run()).json()).sent, 1);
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

test("reminders stop from the email without signing in, and from the account", options, async () => {
  const cookie = await join("a@example.com", [A]);
  await run();
  assert.match(inbox[0].text, /List-Unsubscribe-Post: List-Unsubscribe=One-Click/);
  const stop = linkIn(inbox[0], "stop"), on = async () => (await (await as(cookie)).json()).reminders;
  await api.stop.GET(new Request(stop));
  assert.equal(await on(), true);
  await api.stop.POST(new Request(stop, {method: "POST"}));
  assert.equal(await on(), false);
  events[0].next = {closes: later(1)};
  assert.equal((await (await run()).json()).sent, 0);
  await as(cookie, "PUT", {reminders: true});
  clock(10, 1);
  assert.equal((await (await run()).json()).sent, 1);
});

test("nobody gets an email at night, or two in one day", options, async () => {
  const cookie = await join("a@example.com", [A]);
  for (const hour of [0, 7, 21, 23]) { clock(hour); assert.equal((await (await run()).json()).sent, 0, `at ${hour}`); }
  clock(8);
  assert.equal((await (await run()).json()).sent, 1);
  events[1].next = {closes: later(1)};
  await as(cookie, "PUT", {events: [A, B]});
  clock(20);
  assert.equal((await (await run()).json()).sent, 0);
  clock(8, 1);
  assert.equal((await (await run()).json()).sent, 1);
  assert.equal(inbox.length, 2);
});

test("someone with nothing new in the morning still gets an email later that day", options, async () => {
  const cookie = await join("a@example.com", [B]);
  assert.equal((await (await run()).json()).sent, 0);
  await as(cookie, "PUT", {events: [A, B]});
  clock(15);
  assert.equal((await (await run()).json()).sent, 1);
});

test("every run leaves a record that anyone can check, without naming anyone", options, async () => {
  assert.deepEqual(await (await api.status.GET()).json(), {ready: true, last_run: null, last_day: []});
  await join("a@example.com", [A]);
  refuse = true; await run(); refuse = false; await run();
  const text = await (await api.status.GET()).text(), {last_day} = JSON.parse(text);
  assert.deepEqual(last_day.map(r => [r.sent, r.failed, r.problem]), [[1, 0, null], [0, 1, "EENVELOPE"]]);
  assert.ok(!text.includes("example.com"));
});

test("it can't be used to flood an inbox, or many inboxes", options, async () => {
  const one = [];
  for (let i = 0; i < 5; i++) one.push((await ask({email: "a@example.com"})).status);
  assert.deepEqual(one, [200, 200, 200, 429, 429]);
  const many = [];
  for (let i = 0; i < 12; i++) many.push((await ask({email: `p${i}@example.com`}, "10.9.9.9")).status);
  assert.deepEqual(many.slice(9), [200, 429, 429]);
});

test("bad input is refused", options, async () => {
  for (const email of ["", "nope", "a@b", "a@example.com,b@example.com", "a@example.com\nBcc: b@example.com", 5]) assert.equal((await ask({email})).status, 400, String(email));
  assert.equal((await ask(null)).status, 400);
  for (const secret of ["wrong", "", "é".repeat(20)]) assert.equal((await run(secret)).status, 401);
  assert.equal(inbox.length, 0);
});

test("a failed sign-in email leaves nothing behind", options, async () => {
  refuse = true;
  assert.equal((await ask({email: "a@example.com"})).status, 502);
  assert.equal(await rows("select 1 from links"), 0);
});
