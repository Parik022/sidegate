import {createHash, createHmac, randomBytes} from "node:crypto";
import events from "./events.js";
import {db} from "./db.js";
import {dueFor, todayInIndia} from "./due.js";
import {site} from "./mail.js";

const DAYS = 90;
export const newToken = () => randomBytes(32).toString("base64url");
/* Sessions and tickets are stored as hashes, so a copy of the database can't be used to sign in. */
export const hash = text => createHash("sha256").update(text).digest("hex");
export const seal = text => createHmac("sha256", process.env.CRON_SECRET).update(text).digest("hex");

const EMAIL = /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\]{2,}$/;
export const emailIn = body => {
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  return email.length <= 254 && EMAIL.test(email) ? email : "";
};
/* The address a request came from is only kept as a hash, to stop one person trying many accounts. */
export const from = request => seal((request.headers.get("x-forwarded-for") || "").split(",")[0].trim());

const cookie = (value, seconds) => `sidegate=${value}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Lax${site().startsWith("https") ? "; Secure" : ""}`;
export const noCookie = () => cookie("", 0);
const sessionIn = request => (request.headers.get("cookie") || "").match(/(?:^|;\s*)sidegate=([\w-]{20,})/)?.[1];

export async function startSession(client, person) {
  const token = newToken();
  await client.query("delete from sessions where ends_at < now()");
  await client.query("insert into sessions (token, person, ends_at) values ($1, $2, now() + make_interval(days => $3))", [hash(token), person, DAYS]);
  return cookie(token, DAYS * 86400);
}
export async function whoIs(request) {
  const token = sessionIn(request); if (!token) return null;
  const {rows: [person]} = await (await db()).query(
    "select p.id, p.email, p.events, p.reminders, p.stop_token, p.last_sent::text from sessions s join people p on p.id = s.person where s.token = $1 and s.ends_at > now()", [hash(token)]);
  return person || null;
}
export const endSession = async request => { const token = sessionIn(request); if (token) await (await db()).query("delete from sessions where token = $1", [hash(token)]); };

/* Changes are only taken from our own pages. */
export const fromHere = request => request.headers.get("origin") === new URL(site()).origin;

export const known = ids => Array.isArray(ids) ? events.filter(e => ids.includes(e.id)).map(e => e.id) : [];

/* Adds the events saved in this browser to the ones in the account. */
export async function addEvents(client, person, before, ids) {
  const fresh = ids.filter(id => !before.includes(id));
  await client.query("update people set events = $2 where id = $1", [person, [...before, ...fresh]]);
  await markSeen(client, person, fresh);
}
/* People can already see today's dates on the site, so only later changes to them count as news. */
export async function markSeen(client, person, ids) {
  for (const e of events.filter(e => ids.includes(e.id)))
    for (const due of dueFor(e, todayInIndia()).filter(d => d.kind === "known" || d.kind === "month"))
      await client.query("insert into sent (person, event, key) values ($1, $2, $3) on conflict do nothing", [person, e.id, due.key]);
}
export const json = (body, status = 200, headers = {}) => Response.json(body, {status, headers: {"cache-control": "no-store", ...headers}});
