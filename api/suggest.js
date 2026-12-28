import {db} from "../lib/db.js";
import {emailIn, fromHere, json, tooMany} from "../lib/account.js";
import events from "../lib/events.js";
import {isReady, mailer, tipMail} from "../lib/mail.js";

const NAMES = {event: "Missing event", fix: "Correction", story: "Story"};
const text = (x, most) => typeof x === "string" ? x.trim().slice(0, most) : "";

/* The form on /suggest. What it says is kept in the database and emailed to the site's own mailbox. */
export async function POST(request) {
  if (!isReady()) return json({error: "This form is not switched on yet."}, 503);
  if (!fromHere(request)) return json({error: "Not allowed."}, 403);
  const body = await request.json().catch(() => null) || {}, about = body.about;
  if (!Object.hasOwn(NAMES, about)) return json({error: "Choose what it is about."}, 400);
  if (body.website) return json({ok: true});     // a field people can't see, so only a program fills it in
  const tip = {about, name: text(body.name, 300), link: text(body.link, 300), words: text(body.text, 4000), email: emailIn(body), event: events.find(e => e.id === body.event)?.id || ""};
  if (tip.link && !/^https?:\/\//i.test(tip.link)) tip.link = `https://${tip.link}`;
  if (tip.link && !URL.canParse(tip.link)) return json({error: "That link doesn't look right. Copy it from the address bar.", field: "link"}, 400);
  if (text(body.email, 300) && !tip.email) return json({error: "That email address doesn't look right. You can also leave it empty.", field: "email"}, 400);
  if (about === "event" ? !tip.name : !tip.words) return json({error: "Tell us a little more first.", field: about === "event" ? "name" : "text"}, 400);

  const pool = await db();
  if (await tooMany(pool, "tip", request, 20)) return json({error: "Too many messages from your network. Wait an hour and try again."}, 429);
  await pool.query("insert into tips (about, event, name, link, words, email) values ($1, $2, $3, $4, $5, $6)", [about, tip.event, tip.name, tip.link, tip.words, tip.email]);
  const event = events.find(e => e.id === tip.event)?.name || (body.event === "another" ? "another event" : "");
  /* It is safe in the database, so an email that fails is not the visitor's problem. */
  await mailer().sendMail(tipMail({...tip, title: NAMES[about], event})).catch(err => console.error("tip email failed", err.code || err.message));
  return json({ok: true});
}
