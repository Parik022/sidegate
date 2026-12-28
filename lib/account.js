import {createHash, createHmac, randomBytes} from "node:crypto";
import {db} from "./db.js";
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
    "select p.id, p.email, p.events, p.progress, p.reminders, p.weekly, p.stop_token, p.last_sent::text from sessions s join people p on p.id = s.person where s.token = $1 and s.ends_at > now()", [hash(token)]);
  return person || null;
}
export const endSession = async request => { const token = sessionIn(request); if (token) await (await db()).query("delete from sessions where token = $1", [hash(token)]); };

/* Changes are only taken from our own pages. */
export const fromHere = request => request.headers.get("origin") === new URL(site()).origin;

/* The year of study for Monday's email: "1" to "4", "" for any, null for no email. Anything else leaves it as it was. */
export const weeklyIn = (body, before = null) => body?.weekly === null || ["", "1", "2", "3", "4"].includes(body?.weekly) ? body.weekly : before;

/* The address of someone's own calendar. It can't be guessed, and shows nothing but their events. */
export const feedOf = me => `${me.id}.${seal(`calendar ${me.id} ${me.stop_token}`).slice(0, 32)}`;

/* So that nobody can flood us: counts what came from one network address in the last hour. */
export async function tooMany(client, what, request, most) {
  const ip = from(request);
  await client.query("delete from asks where at < now() - interval '1 day'");
  await client.query("insert into asks (what, ip) values ($1, $2)", [what, ip]);
  const {rows: [{n}]} = await client.query("select count(*)::int as n from asks where what = $1 and ip = $2 and at > now() - interval '1 hour'", [what, ip]);
  return n > most;
}
export const json = (body, status = 200, headers = {}) => Response.json(body, {status, headers: {"cache-control": "no-store", ...headers}});
