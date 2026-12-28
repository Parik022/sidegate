/* What the tests that need a database share: a small mail server, a stand-in for the notification service, a clock, and calls to the API.
   Needs TEST_DATABASE_URL, a Postgres database. Each test file gets a corner of its own in it, so that they can run at the same time. */
import {after, before, beforeEach, mock} from "node:test";
import assert from "node:assert/strict";
import {createDecipheriv, createECDH, hkdfSync, randomBytes} from "node:crypto";
import {EventEmitter} from "node:events";
import https from "node:https";
import net from "node:net";
import pg from "pg";
import events from "../lib/events.js";
import {closeDb, db} from "../lib/db.js";
import {todayInIndia} from "../lib/due.js";

const url = process.env.TEST_DATABASE_URL;
export const options = {skip: url ? false : "TEST_DATABASE_URL is not set"}, HOME = "https://sidegate.test", PASSWORD = "three little words";
/* inbox: emails to people. own: emails to the site's own mailbox. pushes: notifications. */
export const inbox = [], own = [], pushes = [], api = {};
/* What goes wrong: refuse is true when no email is taken, pushFails is the answer to every notification. */
export const trouble = {refuse: false, pushFails: null};
let server, ip = 0;

/* Just enough SMTP to accept a message. What goes to the site's own mailbox is kept apart. */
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
        (to === "hello@sidegate.test" ? own : inbox).push({to, text: data.join("\n").replace(/\n (?=\S)/g, " ").replace(/=\n/g, "").replace(/=3D/g, "=")}); data = null; socket.write("250 ok\r\n");
      } else if (/^RCPT/i.test(line)) { to = line.match(/<(.+)>/)[1]; socket.write(trouble.refuse ? "550 no\r\n" : "250 ok\r\n"); }
      else if (/^DATA/i.test(line)) { data = []; socket.write("354 go\r\n"); }
      else if (/^QUIT/i.test(line)) socket.end("221 bye\r\n");
      else socket.write("250 ok\r\n");
    }
  });
});

/* A browser that asked for notifications, with its own key. It can only read what was locked for it (RFC 8291). */
const browsers = new Map();
export function browser(name) {
  const key = createECDH("prime256v1"), auth = randomBytes(16), mine = key.generateKeys(), endpoint = `https://fcm.googleapis.com/fcm/send/${name}`;
  browsers.set(endpoint, body => {
    const salt = body.subarray(0, 16), theirs = body.subarray(21, 86), locked = body.subarray(86);
    const secret = Buffer.from(hkdfSync("sha256", key.computeSecret(theirs), auth, Buffer.concat([Buffer.from("WebPush: info\0"), mine, theirs]), 32));
    const part = (what, size) => Buffer.from(hkdfSync("sha256", secret, salt, `Content-Encoding: ${what}\0`, size)), open = createDecipheriv("aes-128-gcm", part("aes128gcm", 16), part("nonce", 12));
    open.setAuthTag(locked.subarray(-16));
    return JSON.parse(Buffer.concat([open.update(locked.subarray(0, -16)), open.final()]).toString().replace(/\x02\0*$/, ""));
  });
  return {endpoint, keys: {p256dh: mine.toString("base64url"), auth: auth.toString("base64url")}};
}
/* Stands in for the service that Chrome uses. */
function pushService({hostname, path, headers}, answered) {
  const asked = new EventEmitter(), parts = [];
  return Object.assign(asked, {write: part => parts.push(part), destroy() {}, end() {
    const answer = new EventEmitter(); answer.statusCode = trouble.pushFails || 201; answered(answer);
    if (!trouble.pushFails) { assert.match(headers.Authorization, /^vapid t=.+, k=.+/); const to = `https://${hostname}${path}`; pushes.push({to, ...browsers.get(to)(Buffer.concat(parts))}); }
    setImmediate(() => answer.emit("end"));
  }});
}

/* The clock says ten in the morning in India, because reminders wait until morning. */
export const START = todayInIndia();
export const clock = (hour, days = 0) => mock.timers.setTime(Date.parse(`${START}T${String(hour).padStart(2, "0")}:00:00+05:30`) + days * 864e5);
export const later = days => new Date(Date.parse(START) + days * 864e5).toISOString().slice(0, 10);

export const post = (name, body, {cookie = "", origin = HOME, from = `10.0.${ip >> 8}.${++ip & 255}`} = {}) =>
  api[name].POST(new Request(`${HOME}/api/${name}`, {method: "POST", body: JSON.stringify(body), headers: {origin, cookie, "x-forwarded-for": from, host: "evil.test"}}));
export const me = (cookie, method = "GET", body, path = "me", origin = HOME) => api.me[method](new Request(`${HOME}/api/${path}`, {method, headers: {cookie, origin}, body: body && JSON.stringify(body)}));
export const account = async cookie => (await me(cookie)).json();
export const names = async cookie => Object.keys((await account(cookie)).events);
export const run = (secret = "s".repeat(20)) => api.remind.GET(new Request(`${HOME}/api/remind`, {headers: {authorization: `Bearer ${secret}`}}));
export const sent = async () => (await (await run()).json()).sent;
export const cookieOf = res => res.headers.get("set-cookie").split(";")[0];
export const codeIn = mail => mail.text.match(/Subject: (\d{6}) is your/)[1];
export const sql = async (text, values) => (await db()).query(text, values);

/* Asks for a code and types it in. Works for a new account and for a new password. */
export async function join(email, ids = [], password = PASSWORD) {
  const {ticket} = await (await post("code", {email, password})).json();
  const res = await post("join", {ticket, code: codeIn(inbox.at(-1)), events: ids});
  assert.equal(res.status, 200);
  inbox.length = 0;
  return cookieOf(res);
}
export const signIn = (email, password = PASSWORD, ids = [], more) => post("login", {email, password, events: ids}, more);

/* name: this file's corner of the database. */
export function world(name) {
  before(async () => {
    if (!url) return;
    const own = new pg.Client({connectionString: url}); await own.connect();
    await own.query(`drop schema if exists ${name} cascade; create schema ${name}`); await own.end();
    mock.timers.enable({apis: ["Date"]});
    mock.method(https, "request", pushService);
    server = smtp(); await new Promise(done => server.listen(0, "127.0.0.1", done));
    Object.assign(process.env, {DATABASE_URL: `${url}${url.includes("?") ? "&" : "?"}options=-c%20search_path%3D${name}`, SMTP_URL: `smtp://127.0.0.1:${server.address().port}/?ignoreTLS=true`, MAIL_FROM: "Sidegate <hello@sidegate.test>", CRON_SECRET: "s".repeat(20), SITE_URL: `${HOME}/`});
    Object.assign(api, Object.fromEntries(await Promise.all(["calendar", "code", "join", "login", "me", "push", "send", "stop", "remind", "status", "suggest"].map(async n => [n, await import(`../api/${n}.js`)]))));
  });
  after(async () => { if (url) { await closeDb(); server.close(); } });
  beforeEach(async () => {
    if (!url) return;
    clock(10); inbox.length = 0; trouble.refuse = false;
    await sql("truncate codes, misses, people, sessions, sent, runs, devices, pushed, tips, asks, settings");
    own.length = pushes.length = 0; trouble.pushFails = null;
    events[0].dates = [["closes", later(5)]]; events[1].dates = events[2].dates = undefined;
    for (const e of events.slice(0, 3)) { e.months = []; delete e.unofficial; delete e.picked; }
  });
}

export const [A, B, C] = events.map(e => e.id);
