import {randomInt} from "node:crypto";
import {db} from "../lib/db.js";
import {emailIn, from, fromHere, hash, json, newToken, seal} from "../lib/account.js";
import {codeMail, isReady, mailer} from "../lib/mail.js";
import {scramble, weakness} from "../lib/password.js";

/* The first half of making an account or setting a new password. Emails a code to the address, and gives this browser
   a ticket. Both are needed to finish, so a code is no use to anyone but the person who typed the password.
   The answer is the same whether or not there is an account. */
export async function POST(request) {
  if (!isReady()) return json({error: "Accounts are not switched on yet."}, 503);
  if (!fromHere(request)) return json({error: "Not allowed."}, 403);
  const body = await request.json().catch(() => null), email = emailIn(body);
  if (!email) return json({error: "That email address doesn't look right.", field: "email"}, 400);
  const weak = weakness(body.password, email);
  if (weak) return json({error: weak, field: "password"}, 400);

  const pool = await db(), ip = from(request);
  await pool.query("delete from codes where asked_at < now() - interval '1 day'");
  /* A whole hostel can share one address, so the limit for an address is high and the one for an inbox is low. */
  const {rows: [count]} = await pool.query(
    `select count(*) filter (where email = $1 and asked_at > now() - interval '10 minutes')::int as again, count(*) filter (where email = $1)::int as to_them,
            count(*) filter (where ip = $2 and asked_at > now() - interval '1 hour')::int as from_you from codes where email = $1 or ip = $2`, [email, ip]);
  if (count.from_you >= 40) return json({error: "Too many tries from your network. Wait an hour and try again."}, 429);
  if (count.again >= 3 || count.to_them >= 10) return json({error: "We already sent you a code. Check your inbox and spam folder, or try again in 10 minutes."}, 429);

  const ticket = newToken(), code = String(randomInt(1e6)).padStart(6, "0");
  await pool.query("insert into codes (ticket, code, email, password, ip) values ($1, $2, $3, $4, $5)", [hash(ticket), seal(`${ticket} ${code}`), email, await scramble(body.password), ip]);
  const {rowCount: exists} = await pool.query("select 1 from people where email = $1", [email]);
  try {
    await mailer().sendMail(codeMail(email, code, !exists));
  } catch (err) {
    console.error("code email failed", err.code || err.message, err.responseCode || "");
    await pool.query("delete from codes where ticket = $1", [hash(ticket)]);
    return json({error: /limit|quota/i.test(err.response || "") ? "We've sent as many emails as we can today. Try again tomorrow." : "The email couldn't be sent. Try again in a few minutes."}, 502);
  }
  return json({ticket});
}
