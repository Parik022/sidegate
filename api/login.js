import {db} from "../lib/db.js";
import {hash, json, known, newToken} from "../lib/account.js";
import {isReady, mailer, missing, signInMail} from "../lib/mail.js";

const EMAIL = /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\]{2,}$/;

/* The site asks this before it offers to sign people in. It names the settings still to add, never their values. */
export const GET = () => json(isReady() ? {ready: true} : {ready: false, missing: missing()});

/* Sends a sign-in link. The answer is the same whether or not there is an account. */
export async function POST(request) {
  if (!isReady()) return json({error: "Accounts are not switched on yet."}, 503);
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email.length > 254 || !EMAIL.test(email)) return json({error: "That email address doesn't look right."}, 400);

  /* The address a request came from is only kept as a hash, to stop one person sending mail to many. */
  const ip = hash(process.env.CRON_SECRET + (request.headers.get("x-forwarded-for") || "").split(",")[0].trim());
  const pool = await db(), token = newToken();
  await pool.query("delete from links where asked_at < now() - interval '1 day'");
  const {rows: [count]} = await pool.query(
    `select count(*) filter (where email = $1 and asked_at > now() - interval '10 minutes')::int as again, count(*) filter (where email = $1)::int as to_them,
            count(*) filter (where ip = $2 and asked_at > now() - interval '1 hour')::int as from_you from links where email = $1 or ip = $2`, [email, ip]);
  if (count.from_you >= 10) return json({error: "Too many tries. Wait an hour and try again."}, 429);
  if (count.again >= 3 || count.to_them >= 10) return json({error: "We already sent you a link. Check your inbox and spam folder."}, 429);
  await pool.query("insert into links (token, email, events, ip) values ($1, $2, $3, $4)", [hash(token), email, known(body.events), ip]);
  try {
    await mailer().sendMail(signInMail(email, token));
  } catch (err) {
    console.error("sign-in email failed", err.code || err.message);
    await pool.query("delete from links where token = $1", [hash(token)]);
    return json({error: "The email couldn't be sent. Try again in a few minutes."}, 502);
  }
  return json({ok: true});
}
