/* The whole path from form to email, on a real database and a small mail server.
   Needs TEST_DATABASE_URL, an empty Postgres database. Skipped without it. */
import test, {after, before, beforeEach, mock} from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import events from "../lib/events.js";
import {closeDb, db} from "../lib/db.js";
import {todayInIndia} from "../lib/due.js";

const url = process.env.TEST_DATABASE_URL, options = {skip: url ? false : "TEST_DATABASE_URL is not set"};
const HOME = "https://sidegate.test", PASSWORD = "three little words";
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
const START = todayInIndia();
const clock = (hour, days = 0) => mock.timers.setTime(Date.parse(`${START}T${String(hour).padStart(2, "0")}:00:00+05:30`) + days * 864e5);
const later = days => new Date(Date.parse(START) + days * 864e5).toISOString().slice(0, 10);

const post = (name, body, {cookie = "", origin = HOME, from = `10.0.${ip >> 8}.${++ip & 255}`} = {}) =>
  api[name].POST(new Request(`${HOME}/api/${name}`, {method: "POST", body: JSON.stringify(body), headers: {origin, cookie, "x-forwarded-for": from, host: "evil.test"}}));
const me = (cookie, method = "GET", body, path = "me", origin = HOME) => api.me[method](new Request(`${HOME}/api/${path}`, {method, headers: {cookie, origin}, body: body && JSON.stringify(body)}));
const account = async cookie => (await me(cookie)).json();
const run = (secret = "s".repeat(20)) => api.remind.GET(new Request(`${HOME}/api/remind`, {headers: {authorization: `Bearer ${secret}`}}));
const sent = async () => (await (await run()).json()).sent;
const cookieOf = res => res.headers.get("set-cookie").split(";")[0];
const codeIn = mail => mail.text.match(/Subject: (\d{6}) is your/)[1];
const sql = async (text, values) => (await db()).query(text, values);

/* Asks for a code and types it in. Works for a new account and for a new password. */
async function join(email, ids = [], password = PASSWORD) {
  const {ticket} = await (await post("code", {email, password})).json();
  const res = await post("join", {ticket, code: codeIn(inbox.at(-1)), events: ids});
  assert.equal(res.status, 200);
  inbox.length = 0;
  return cookieOf(res);
}
const signIn = (email, password = PASSWORD, ids = [], more) => post("login", {email, password, events: ids}, more);

before(async () => {
  if (!url) return;
  mock.timers.enable({apis: ["Date"]});
  server = smtp(); await new Promise(done => server.listen(0, "127.0.0.1", done));
  Object.assign(process.env, {DATABASE_URL: url, SMTP_URL: `smtp://127.0.0.1:${server.address().port}/?ignoreTLS=true`, MAIL_FROM: "Sidegate <hello@sidegate.test>", CRON_SECRET: "s".repeat(20), SITE_URL: `${HOME}/`});
  api = Object.fromEntries(await Promise.all(["code", "join", "login", "me", "send", "stop", "remind", "status"].map(async n => [n, await import(`../api/${n}.js`)])));
});
after(async () => { if (url) { await closeDb(); server.close(); } });
beforeEach(async () => {
  if (!url) return;
  clock(10); inbox.length = 0; refuse = false;
  await sql("truncate codes, misses, people, sessions, sent, runs");
  events[0].dates = [["closes", later(5)]]; events[1].dates = events[2].dates = undefined;
  for (const e of events.slice(0, 3)) { e.months = []; delete e.unofficial; delete e.picked; }
});

const [A, B, C] = events.map(e => e.id);

test("an account is made only after the code from the email is typed", options, async () => {
  const {ticket} = await (await post("code", {email: " Me@Example.com ", password: PASSWORD})).json();
  assert.equal(inbox[0].to, "me@example.com");
  assert.ok(!/https?:/.test(inbox[0].text), "the code email has no links");
  assert.equal((await sql("select 1 from people")).rowCount, 0);
  const code = codeIn(inbox[0]), wrong = String((+code + 1) % 1e6).padStart(6, "0");
  assert.equal((await post("join", {ticket, code: wrong})).status, 400);
  const res = await post("join", {ticket, code: `${code.slice(0, 3)} ${code.slice(3)}`, events: [A, "nonsense"]});
  assert.match(res.headers.get("set-cookie"), /HttpOnly; SameSite=Lax; Secure/);
  const {email, events: saved, reminders} = await account(cookieOf(res));
  assert.deepEqual([email, saved, reminders], ["me@example.com", [A], true]);
  assert.equal((await post("join", {ticket, code})).status, 410, "a code works once");
});

test("a code stops working after 15 minutes or five wrong tries, and only works in the browser that asked", options, async () => {
  const ask = async () => { const {ticket} = await (await post("code", {email: "a@example.com", password: PASSWORD})).json(); return {ticket, code: codeIn(inbox.at(-1))}; };
  const old = await ask();
  await sql("update codes set asked_at = now() - interval '16 minutes'");
  assert.equal((await post("join", old)).status, 410);
  const guessed = await ask(), wrong = guessed.code === "000000" ? "000001" : "000000";
  const guesses = [];
  for (let i = 0; i < 5; i++) guesses.push((await post("join", {...guessed, code: wrong})).status);
  assert.deepEqual(guesses, [400, 400, 400, 400, 410]);
  assert.equal((await post("join", guessed)).status, 410);
  await sql("truncate codes");
  const mine = await ask(), theirs = await ask();
  assert.notEqual((await post("join", {ticket: theirs.ticket, code: mine.code})).status === 200, mine.code !== theirs.code);
  assert.equal((await post("join", {ticket: "made up", code: mine.code})).status, 410);
});

test("signing in with a password joins the lists from both devices", options, async () => {
  const laptop = await join("a@example.com", [A]), res = await signIn("A@example.com", PASSWORD, [B, "nonsense"]);
  assert.equal(res.status, 200);
  const phone = cookieOf(res);
  for (const cookie of [laptop, phone]) assert.deepEqual((await account(cookie)).events.sort(), [A, B].sort());
  await me(phone, "PUT", {events: [B, "nonsense"]});
  assert.deepEqual((await account(laptop)).events, [B]);
});

test("a wrong password and an unknown address get the same answer", options, async () => {
  await join("a@example.com");
  const answers = await Promise.all([signIn("a@example.com", "not this one"), signIn("nobody@example.com")].map(async r => { r = await r; return [r.status, await r.text(), r.headers.get("set-cookie")]; }));
  assert.deepEqual(answers[0], answers[1]);
  assert.equal(answers[0][0], 401);
});

test("passwords can't be guessed one after another", options, async () => {
  await join("a@example.com");
  for (let i = 0; i < 10; i++) assert.equal((await signIn("a@example.com", `guess ${i}`)).status, 401);
  assert.equal((await signIn("a@example.com")).status, 429);
  await join("a@example.com", [], "a brand new password");
  await sql("update misses set at = now() - interval '16 minutes'");
  assert.equal((await signIn("a@example.com", "a brand new password")).status, 200);
});

test("a new password signs everyone else out and keeps the events", options, async () => {
  const thief = await join("a@example.com", [A]);
  const owner = await join("a@example.com", [B], "another password");
  assert.equal((await me(thief)).status, 401);
  assert.deepEqual((await account(owner)).events, [A, B]);
  assert.equal((await signIn("a@example.com")).status, 401);
  assert.equal((await signIn("a@example.com", "another password")).status, 200);
});

test("weak passwords are refused with a reason", options, async () => {
  for (const password of ["", "short", "password123", "aaaaaaaaaa", "a@example.com", "x".repeat(201), 12345678]) {
    const res = await post("code", {email: "a@example.com", password});
    assert.equal(res.status, 400, String(password));
    assert.equal((await res.json()).field, "password");
  }
  assert.equal(inbox.length, 0);
});

test("someone who joined before there were passwords can set one", options, async () => {
  await sql("insert into people (email, events, stop_token) values ('old@example.com', $1, 'x')", [[A]]);
  assert.equal((await signIn("old@example.com", "")).status, 401);
  assert.deepEqual((await account(await join("old@example.com"))).events, [A]);
});

test("the database holds no usable password, code or session", options, async () => {
  const cookie = await join("a@example.com");
  const {ticket} = await (await post("code", {email: "a@example.com", password: PASSWORD})).json();
  const {rows: [kept]} = await sql("select c.ticket, c.code, c.password, p.password as now, s.token from codes c, people p, sessions s");
  const all = Object.values(kept).join(" ");
  for (const secret of [ticket, codeIn(inbox[0]), PASSWORD, cookie.split("=")[1]]) assert.ok(!all.includes(secret));
  assert.notEqual(kept.password, kept.now, "the same password looks different each time");
  assert.equal((await me(`sidegate=${kept.token}`)).status, 401);
});

test("strangers and other sites can't read or change an account", options, async () => {
  const cookie = await join("a@example.com", [A]), evil = {origin: "https://evil.test"};
  for (const bad of ["", "sidegate=", "sidegate=" + "x".repeat(43)]) for (const method of ["GET", "PUT"]) assert.equal((await me(bad, method, method === "PUT" ? {events: []} : undefined)).status, 401);
  for (const [method, path] of [["PUT", "me"], ["DELETE", "me"], ["DELETE", "me?account"]]) assert.equal((await me(cookie, method, method === "PUT" ? {events: []} : undefined, path, evil.origin)).status, 403);
  for (const name of ["code", "join", "login", "send"]) assert.equal((await post(name, {email: "a@example.com", password: PASSWORD}, {cookie, ...evil})).status, 403, name);
  assert.deepEqual((await account(cookie)).events, [A]);
});

test("one person's changes don't touch another's", options, async () => {
  const a = await join("a@example.com", [A]), b = await join("b@example.com", [B]);
  await me(a, "PUT", {events: [], reminders: false});
  await me(a, "DELETE", undefined, "me?account");
  const {events: saved, reminders} = await account(b);
  assert.deepEqual([saved, reminders], [[B], true]);
});

test("signing out ends that session only, deleting removes everything", options, async () => {
  const laptop = await join("a@example.com", [A]), phone = cookieOf(await signIn("a@example.com"));
  await run();
  await me(laptop, "DELETE");
  assert.equal((await me(laptop)).status, 401);
  assert.equal((await me(phone)).status, 200);
  await post("code", {email: "a@example.com", password: PASSWORD}); await signIn("a@example.com", "wrong one");
  assert.match((await me(phone, "DELETE", undefined, "me?account")).headers.get("set-cookie"), /sidegate=; .*Max-Age=0/);
  for (const table of ["people", "sessions", "sent", "codes", "misses"]) assert.equal((await sql(`select 1 from ${table}`)).rowCount, 0, table);
});

test("a reminder is sent once, even when two runs overlap", options, async () => {
  await join("a@example.com", [A]);
  const both = await Promise.all([sent(), sent()]);
  assert.equal(both[0] + both[1], 1);
  assert.equal(await sent(), 0);
  assert.equal(inbox.length, 1);
  assert.match(inbox[0].text, /closes in 5 days/);
});

test("nobody gets an email at night, or two in one day", options, async () => {
  const cookie = await join("a@example.com", [A]);
  for (const hour of [0, 7, 21, 23]) { clock(hour); assert.equal(await sent(), 0, `at ${hour}`); }
  clock(8);
  assert.equal(await sent(), 1);
  events[1].dates = [["closes", later(1)]];
  await me(cookie, "PUT", {events: [A, B]});
  clock(20);
  assert.equal(await sent(), 0);
  clock(8, 1);
  assert.equal(await sent(), 1);
  assert.equal(inbox.length, 2);
});

test("someone with nothing new in the morning still gets an email later that day", options, async () => {
  const cookie = await join("a@example.com", [B]);
  assert.equal(await sent(), 0);
  await me(cookie, "PUT", {events: [A, B]});
  clock(15);
  assert.equal(await sent(), 1);
});

test("a date announced after someone saves an event is news, an old one is not", options, async () => {
  events[0].dates = [["closes", later(40)]];
  const cookie = await join("a@example.com", [B]);
  await me(cookie, "PUT", {events: [A, B]});
  assert.equal(await sent(), 0);
  events[1].dates = [["opens", later(20)], ["closes", later(50)]];
  assert.equal(await sent(), 1);
  assert.match(inbox[0].text, /has new dates: opens .+, closes/);
  clock(10, 1);
  events[1].dates.push(["Round 1", later(60)]);
  assert.equal(await sent(), 1);
  assert.match(inbox[1].text, /has a new date: starts/);
});

test("signing in again doesn't hide news that is still to be sent", options, async () => {
  await join("a@example.com", [B]);
  events[1].dates = [["closes", later(40)]];
  await signIn("a@example.com", PASSWORD, [B]);
  assert.equal(await sent(), 1);
});

test("several events share one email", options, async () => {
  events[1].dates = [["closes", later(1)]];
  await join("a@example.com", [A, B, C]);
  assert.equal(await sent(), 1);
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
  assert.equal(await sent(), 1);
});

test("reminders stop from the email without signing in, and from the account", options, async () => {
  const cookie = await join("a@example.com", [A]);
  await run();
  assert.match(inbox[0].text, /List-Unsubscribe-Post: List-Unsubscribe=One-Click/);
  const stop = inbox[0].text.match(/https:\/\/sidegate\.test\/api\/stop\?t=[\w-]+/)[0], on = async () => (await account(cookie)).reminders;
  await api.stop.GET(new Request(stop));
  assert.equal(await on(), true);
  await api.stop.POST(new Request(stop, {method: "POST"}));
  assert.equal(await on(), false);
  events[0].dates = [["closes", later(1)]];
  assert.equal(await sent(), 0);
  await me(cookie, "PUT", {reminders: true});
  clock(10, 1);
  assert.equal(await sent(), 1);
});

test("the account shows when the next email comes, and that is when it does", options, async () => {
  events[0].dates = [["closes", later(9)]];
  const cookie = await join("a@example.com", [A, B]);
  const {coming} = await account(cookie);
  assert.deepEqual(coming.map(c => [c.id, c.on]), [[A, later(2)]]);
  clock(10, 1); assert.equal(await sent(), 0);
  clock(10, 2); assert.equal(await sent(), 1);
  assert.ok(inbox[0].text.includes(coming[0].text));
  assert.deepEqual((await account(cookie)).coming.map(c => c.on), [later(8)]);
});

test("people can have their list emailed now, three times a day", options, async () => {
  const cookie = await join("a@example.com", [A]), codes = [];
  for (let i = 0; i < 4; i++) codes.push((await post("send", {}, {cookie})).status);
  assert.deepEqual(codes, [200, 200, 200, 429]);
  assert.match(inbox[0].text, /Your saved events/);
  assert.equal((await post("send", {})).status, 401);
  assert.equal(await sent(), 1, "it doesn't use up the day's reminder");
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
  const one = [], many = [], ask = (email, from) => post("code", {email, password: PASSWORD}, {from});
  for (let i = 0; i < 5; i++) one.push((await ask("a@example.com")).status);
  assert.deepEqual(one, [200, 200, 200, 429, 429]);
  for (let i = 0; i < 42; i++) many.push((await ask(`p${i}@example.com`, "10.9.9.9")).status);
  assert.deepEqual(many.slice(39), [200, 429, 429]);
});

test("bad input is refused", options, async () => {
  for (const email of ["", "nope", "a@b", "a@example.com,b@example.com", "a@example.com\nBcc: b@example.com", 5]) assert.equal((await post("code", {email, password: PASSWORD})).status, 400, String(email));
  for (const name of ["code", "join", "login"]) assert.equal((await post(name, null)).status, 400, name);
  for (const secret of ["wrong", "", "é".repeat(20)]) assert.equal((await run(secret)).status, 401);
  assert.equal(inbox.length, 0);
});

test("a code email that fails leaves nothing behind", options, async () => {
  refuse = true;
  assert.equal((await post("code", {email: "a@example.com", password: PASSWORD})).status, 502);
  assert.equal((await sql("select 1 from codes")).rowCount, 0);
});
