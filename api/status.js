import {db} from "../lib/db.js";
import {isReady} from "../lib/mail.js";

/* When the reminders last ran and how it went, so anyone can see that they work. It says nothing about who gets them. */
export async function GET() {
  if (!isReady()) return Response.json({ready: false});
  const {rows} = await (await db()).query("select at, sent, pushed, weekly, failed, unsent, problem from runs order by at desc limit 48");
  return Response.json({ready: true, last_run: rows[0]?.at || null, last_day: rows}, {headers: {"cache-control": "public, max-age=60"}});
}
