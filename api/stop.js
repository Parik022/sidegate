import {db} from "../lib/db.js";
import {page} from "../lib/page.js";

/* The link at the end of every email. ?what=weekly is the one in Monday's email. */
const WHAT = {
  reminders: {set: "reminders = false", ask: "Stop the reminders?", button: "Stop reminders", done: "Reminders are off", said: "We won't email you about the events you saved any more."},
  weekly: {set: "weekly = null", ask: "Stop Monday's email?", button: "Stop the weekly email", done: "The weekly email is off", said: "You'll still get reminders about the events you save, unless you turned those off."},
};
const asked = request => { const q = new URL(request.url).searchParams; return [q.get("t") || "", WHAT[q.get("what") === "weekly" ? "weekly" : "reminders"]]; };

export const GET = request => { const [, what] = asked(request); return page(what.ask, "Your account and saved events stay as they are.", {button: what.button}); };

/* Works without signing in. Mail apps with their own unsubscribe button post here too. */
export async function POST(request) {
  const [token, what] = asked(request);
  await (await db()).query(`update people set ${what.set} where stop_token = $1`, [token]);
  return page(what.done, `${what.said} You can turn it back on, or delete your account, on your account page.`, {link: ["/account", "Go to your account"]});
}
