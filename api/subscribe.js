import {createHash, randomBytes} from "node:crypto";
import events from "../lib/events.js";
import {db} from "../lib/db.js";
import {confirmMail, isReady, mailer} from "../lib/mail.js";

const json = (body, status = 200) => Response.json(body, {status, headers: {"cache-control": "no-store"}});
const EMAIL = /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\]{2,}$/;

/* The site asks this before it shows the form. */
export const GET = () => json({ready: isReady()});

export async function POST(request) {
  if (!isReady()) return json({error: "Reminders are not switched on yet."}, 503);
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email.length > 254 || !EMAIL.test(email)) return json({error: "That email address doesn't look right."}, 400);
  const chosen = events.filter(e => Array.isArray(body.events) && body.events.includes(e.id));
  if (!chosen.length) return json({error: "Save at least one event first."}, 400);

  /* The address a request came from is only kept as a hash, to stop one person sending mail to many. */
  const from = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  const ip = createHash("sha256").update(process.env.CRON_SECRET + from).digest("hex");
  const pool = await db(), token = randomBytes(24).toString("base64url");
  await pool.query("delete from requests where asked_at < now() - interval '2 days'");
  const {rows: [count]} = await pool.query(
    `select count(*) filter (where email = $1 and asked_at > now() - interval '10 minutes')::int as again, count(*) filter (where email = $1)::int as to_them,
            count(*) filter (where ip = $2 and asked_at > now() - interval '1 hour')::int as from_you from requests where email = $1 or ip = $2`, [email, ip]);
  if (count.from_you >= 10) return json({error: "Too many tries. Wait an hour and try again."}, 429);
  if (count.again >= 2 || count.to_them >= 6) return json({error: "We already sent you a link. Check your inbox and spam folder."}, 429);
  await pool.query("insert into requests (token, email, events, ip) values ($1, $2, $3, $4)", [token, email, chosen.map(e => e.id), ip]);
  try {
    await mailer().sendMail(confirmMail(email, token, chosen.map(e => e.name)));
  } catch (err) {
    console.error("confirmation email failed", err.code || err.message);
    await pool.query("delete from requests where token = $1", [token]);
    return json({error: "The email couldn't be sent. Try again in a few minutes."}, 502);
  }
  return json({ok: true});
}
