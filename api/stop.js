import {db} from "../lib/db.js";
import {page} from "../lib/page.js";

export const GET = () => page("Stop the reminders?", "We'll delete your email address and stop writing to you.", {button: "Stop reminders"});

/* Mail apps with their own unsubscribe button post here too. */
export async function POST(request) {
  await (await db()).query("delete from people where token = $1", [new URL(request.url).searchParams.get("t") || ""]);
  return page("Reminders are off", "Your email address has been deleted. The events you saved are still in this browser.");
}
