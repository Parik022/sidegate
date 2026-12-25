import {db} from "../lib/db.js";
import {page} from "../lib/page.js";

export const GET = () => page("Stop the reminders?", "Your account and saved events stay as they are.", {button: "Stop reminders"});

/* Works without signing in. Mail apps with their own unsubscribe button post here too. */
export async function POST(request) {
  await (await db()).query("update people set reminders = false where stop_token = $1", [new URL(request.url).searchParams.get("t") || ""]);
  return page("Reminders are off", "We won't email you about events any more. You can turn them back on, or delete your account, on your account page.", {link: ["/account.html", "Go to your account"]});
}
