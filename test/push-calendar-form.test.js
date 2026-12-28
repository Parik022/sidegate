/* Notifications, calendars and the form on /suggest. */
import test from "node:test";
import assert from "node:assert/strict";
import events from "../lib/events.js";
import {A, B, HOME, START, account, api, browser, clock, join, later, me, options, own, post, pushes, run, sent, sql, trouble, world} from "./world.js";

world("others");
const pushed = async () => (await (await run()).json()).pushed;
/* A calendar as an app would read it, with its long lines put back together. */
const ics = async query => { const res = await api.calendar.GET(new Request(`${HOME}/api/calendar${query}`)); return [res.status, (await res.text()).replace(/\r\n /g, ""), res]; };

test("a phone gets notifications without an account, once each", options, async () => {
  const phone = browser("one"), {key} = await (await api.push.GET()).json();
  assert.equal(key, (await (await api.push.GET()).json()).key, "the key stays the same");
  assert.equal((await post("push", {subscription: phone, events: {[A]: ["saved", START]}})).status, 200);
  assert.match(pushes[0].title, /are on/);
  assert.equal(await pushed(), 1); assert.equal(await pushed(), 0);
  assert.match(pushes[1].title, /closes in 5 days/); assert.equal(pushes[1].url, `/${A}`);
  events[1].dates = [["closes", later(2)]];
  await post("push", {subscription: phone, events: {[A]: ["saved", START], [B]: ["saved", START]}, quiet: true});
  assert.equal(pushes.length, 2, "a quiet call sends nothing");
  clock(20); assert.equal(await pushed(), 0, "one a day");
  clock(8, 1); assert.equal(await pushed(), 1); assert.match(pushes[2].title, /closes tomorrow/);
  assert.equal((await api.push.DELETE(new Request(`${HOME}/api/push`, {method: "DELETE", headers: {origin: HOME}, body: JSON.stringify({endpoint: phone.endpoint})}))).status, 200);
  assert.equal((await sql("select 1 from devices")).rowCount + (await sql("select 1 from pushed")).rowCount, 0);
});

test("a phone with an account follows the account, and goes with it", options, async () => {
  const phone = browser("one");
  const cookie = await join("a@example.com", [B]);
  await post("push", {subscription: phone, events: {}}, {cookie});
  await me(cookie, "PUT", {events: {[A]: ["saved", START]}});
  assert.equal(await pushed(), 1);
  await me(cookie, "DELETE", undefined, "me?account");
  assert.equal((await sql("select 1 from devices")).rowCount, 0);
});

test("a phone that no longer wants notifications is forgotten, one that can't be reached is tried again", options, async () => {
  const phone = browser("one"), other = browser("two");
  await post("push", {subscription: phone, events: [A]});
  trouble.pushFails = 500; assert.equal((await run()).status, 500);
  trouble.pushFails = null; assert.equal(await pushed(), 1);
  clock(10, 4); trouble.pushFails = 410; assert.equal(await pushed(), 0);
  assert.equal((await sql("select 1 from devices")).rowCount, 0);
  assert.equal((await post("push", {subscription: other, events: [A]})).status, 502, "the first one didn't arrive");
  assert.equal((await sql("select 1 from devices")).rowCount, 0);
});

test("a browser that changes its address keeps its list", options, async () => {
  const phone = browser("one"), other = browser("two");
  await post("push", {subscription: phone, events: [A]}); await run();
  await post("push", {subscription: other, was: phone.endpoint, quiet: true});
  const {rows} = await sql("select endpoint, events from devices");
  assert.deepEqual(rows, [{endpoint: other.endpoint, events: [A]}]);
  assert.equal(await pushed(), 0, "nothing is sent again");
});

test("we only send to the services browsers use", options, async () => {
  const phone = browser("one");
  for (const endpoint of ["http://fcm.googleapis.com/x", "https://evil.test/x", "https://fcm.googleapis.com.evil.test/x", "https://fcm.googleapis.com:8443/x", "https://127.0.0.1/x", "nope", 5])
    assert.equal((await post("push", {subscription: {...phone, endpoint}, events: [A]})).status, 400, String(endpoint));
  assert.equal((await post("push", {subscription: {...phone, keys: {}}})).status, 400);
  assert.equal(pushes.length, 0);
});

test("a calendar has what was asked for", options, async () => {
  events[1].months = [+later(40).slice(5, 7)]; events[0].years = [2]; events[1].years = [2];
  const [status, one, res] = await ics(`?ids=${A},${B}&file`);
  assert.equal(status, 200);
  assert.match(res.headers.get("content-type"), /text\/calendar/); assert.match(res.headers.get("content-disposition"), /^attachment/);
  assert.match(one, new RegExp(`UID:${A}-closes@sidegate`)); assert.match(one, new RegExp(`DTSTART;VALUE=DATE:${later(5).replaceAll("-", "")}`));
  assert.match(one, new RegExp(`UID:${B}-usual@sidegate`));
  const [, first] = await ics("?year=1"), [, second] = await ics("?year=2");
  assert.ok(second.includes(`UID:${A}-closes@`) && !first.includes(`UID:${A}-closes@`));
  assert.match(second, /usually opens? in/);
});

test("someone's own calendar needs their own address, and follows their list", options, async () => {
  const cookie = await join("a@example.com", [A]), {feed} = await account(cookie);
  const [status, text, res] = await ics(`?me=${feed}`);
  assert.equal(status, 200); assert.match(text, new RegExp(`UID:${A}-closes@`)); assert.match(res.headers.get("cache-control"), /no-store/);
  await me(cookie, "PUT", {events: {[A]: ["applied", START]}});
  assert.ok(!(await ics(`?me=${feed}`))[1].includes("-closes@"), "a closing date doesn't matter once you have applied");
  const [id, mark] = feed.split(".");
  for (const bad of [`${id}.${"0".repeat(32)}`, `${+id + 1}.${mark}`, id, "x.y", ""]) assert.equal((await ics(`?me=${bad}`))[0], bad ? 404 : 200, bad);
});

test("a message from the form is kept and emailed to the site's own mailbox", options, async () => {
  assert.equal((await post("suggest", {about: "fix", event: A, text: "The date moved", link: "example.com/x", email: "me@example.com"})).status, 200);
  const {rows: [tip]} = await sql("select about, event, link, words, email from tips");
  assert.deepEqual(tip, {about: "fix", event: A, link: "https://example.com/x", words: "The date moved", email: "me@example.com"});
  assert.match(own[0].text, /Reply-To: me@example.com/); assert.match(own[0].text, /The date moved/);
  trouble.refuse = true;
  assert.equal((await post("suggest", {about: "event", name: "Code Gladiators", link: "https://example.com"})).status, 200, "kept even when the email fails");
  assert.equal((await sql("select 1 from tips")).rowCount, 2);
});

test("the form refuses nonsense, robots and floods", options, async () => {
  for (const [body, field] of [[{about: "event"}, "name"], [{about: "story", event: A}, "text"], [{about: "event", name: "x", email: "nope"}, "email"], [{about: "event", name: "x", link: "a b"}, "link"], [{about: "constructor"}, undefined], [null, undefined]]) {
    const res = await post("suggest", body); assert.equal(res.status, 400); assert.equal((await res.json()).field, field);
  }
  assert.equal((await post("suggest", {about: "event", name: "x", website: "spam"})).status, 200);
  assert.equal((await sql("select 1 from tips")).rowCount, 0);
  const many = []; for (let i = 0; i < 22; i++) many.push((await post("suggest", {about: "event", name: "x"}, {from: "10.9.9.8"})).status);
  assert.deepEqual(many.slice(19), [200, 429, 429]);
});
