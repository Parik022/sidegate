/* The emails: reminders, Monday's email and the weekly count. */
import test from "node:test";
import assert from "node:assert/strict";
import events from "../lib/events.js";
import {A, B, C, PASSWORD, START, account, api, clock, inbox, join, later, me, options, own, post, run, sent, signIn, sql, trouble, world} from "./world.js";

world("reminders");
/* Days until the next Monday. */
const monday = () => { let d = 0; while (new Date(Date.parse(START) + d * 864e5).getUTCDay() !== 1) d++; return d; };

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
  trouble.refuse = true;
  const res = await run();
  assert.equal(res.status, 500);
  assert.equal((await res.json()).failed, 1);
  trouble.refuse = false;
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
  trouble.refuse = true; await run(); trouble.refuse = false; await run();
  const text = await (await api.status.GET()).text(), {last_day} = JSON.parse(text);
  assert.deepEqual(last_day.map(r => [r.sent, r.failed, r.problem]), [[1, 0, null], [0, 1, "EENVELOPE"]]);
  assert.ok(!text.includes("example.com"));
});

test("after applying, the closing date is no longer news but the later rounds are", options, async () => {
  events[0].dates = [["closes", later(5)], ["Hackathon", later(7)], ["Finale", later(30)]];
  const a = await join("a@example.com", {[A]: ["applied", START]});
  assert.deepEqual((await account(a)).coming.map(c => [c.on, c.text.split(",")[0]]), [[START, "has its next date in 7 days"]]);
  assert.equal(await sent(), 1);
  assert.match(inbox[0].text, /has its next date in 7 days, on .+: Hackathon/);
  await me(a, "PUT", {events: {[A]: ["out", START]}});
  clock(10, 6);
  assert.equal(await sent(), 0, "nothing more after not getting through");
});

test("Monday's email goes to those who asked, once, and stops from its own link", options, async () => {
  const at = monday();
  events[0].dates = [["closes", later(at + 5)]]; events[0].years = [2]; events[1].dates = [["opens", later(at + 3)]]; events[1].years = [1];
  const cookie = await join("a@example.com"); await join("b@example.com");
  assert.equal((await (await me(cookie, "PUT", {weekly: "2"})).json()).weekly, "2");
  const weekly = async () => (await (await run()).json()).weekly;
  clock(8, at); assert.equal(await weekly(), 0, "not before nine");
  clock(9, at); assert.equal(await weekly(), 1);
  const [mail] = inbox.filter(m => m.to === "a@example.com");
  assert.match(mail.text, /closes in 5 days/); assert.match(mail.text, /second-year students/);
  assert.ok(!mail.text.includes(events[1].name), "only what their year can enter");
  clock(12, at); assert.equal(await weekly(), 0); clock(12, at + 1); assert.equal(await weekly(), 0, "once a week");
  const stop = mail.text.match(/https:\/\/sidegate\.test\/api\/stop\?t=[\w-]+&what=weekly/)[0];
  assert.match(await (await api.stop.GET(new Request(stop))).text(), /Monday&#39;s email|Monday's email/);
  await api.stop.POST(new Request(stop, {method: "POST"}));
  const {weekly: now, reminders} = await account(cookie);
  assert.deepEqual([now, reminders], [null, true]);
});

test("someone who got a reminder on Monday gets the weekly email on Tuesday", options, async () => {
  const at = monday();
  events[0].dates = [["closes", later(at + 1)]]; events[0].years = [1, 2, 3, 4];
  const cookie = await join("a@example.com", [A]); await me(cookie, "PUT", {weekly: ""});
  const both = async () => { const {sent, weekly} = await (await run()).json(); return [sent, weekly]; };
  clock(10, at); assert.deepEqual(await both(), [1, 0]);
  clock(10, at + 1); assert.deepEqual(await both(), [0, 1]);
  clock(10, at + 3); assert.deepEqual(await both(), [0, 0]);
});

test("the site's own mailbox gets a count once a week, without anyone's name", options, async () => {
  await join("a@example.com", [A]);
  clock(9, monday()); await run(); await run();
  assert.equal(own.length, 1);
  assert.match(own[0].text, /Accounts: 1, 1 new this week/);
  assert.ok(!own[0].text.includes("a@example.com"));
});

test("the hourly run forgets what the privacy page says it forgets", options, async () => {
  await join("a@example.com", [A]);
  await sql("truncate codes, sessions");
  for (const age of ["2 hours", "25 hours"]) {
    await sql(`insert into codes (ticket, code, email, password, ip, asked_at) values ('${age}', 'x', 'b@example.com', 'x', 'x', now() - interval '${age}')`);
    await sql(`insert into misses (email, ip, at) values ('b@example.com', 'x', now() - interval '${age}')`);
    await sql(`insert into asks (what, ip, at) values ('tip', 'x', now() - interval '${age}')`);
  }
  await sql("insert into sessions (token, person, ends_at) select t, id, now() + x::interval from people, (values ('over', '-1 minute'), ('still on', '1 minute')) v (t, x)");
  await run();
  for (const table of ["codes", "misses", "asks", "sessions"]) assert.equal((await sql(`select 1 from ${table}`)).rowCount, 1, table);
});
