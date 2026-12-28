/* Notifications. Each browser that asked for them has a row in devices. */
import {generateVAPIDKeys, sendNotification} from "web-push";
import {db} from "./db.js";
import {site} from "./mail.js";

/* Browsers only give addresses at these services. Nobody can use us to send requests anywhere else. */
const SERVICES = [/\.googleapis\.com$/, /\.google\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
export function subscriptionIn(body) {
  const {endpoint, keys: {p256dh, auth} = {}} = body?.subscription || {};
  if (![endpoint, p256dh, auth].every(x => typeof x === "string") || endpoint.length > 1000 || !/^[\w-]{80,100}={0,2}$/.test(p256dh) || !/^[\w-]{20,30}={0,2}$/.test(auth)) return null;
  const url = URL.canParse(endpoint) ? new URL(endpoint) : null;
  return url?.protocol === "https:" && !url.port && !url.username && SERVICES.some(s => s.test(url.hostname)) ? {endpoint, keys: {p256dh, auth}} : null;
}

/* Made the first time they are needed, and kept for good: a browser only listens to the key it was given. */
export async function vapidKeys(client) {
  const pool = client || await db(), read = async () => (await pool.query("select value from settings where name = 'push keys'")).rows[0]?.value;
  const kept = await read(); if (kept) return kept;
  await pool.query("insert into settings (name, value) values ('push keys', $1) on conflict do nothing", [generateVAPIDKeys()]);
  return read();
}

/* note: {title, body, url, tag}. Says "sent", or "gone" when the browser no longer wants them, and throws for anything else. */
export async function notify(device, note, keys) {
  try {
    await sendNotification({endpoint: device.endpoint, keys: device.keys}, JSON.stringify(note), {vapidDetails: {subject: site(), ...keys}, TTL: 86400, timeout: 8000});
    return "sent";
  } catch (err) {
    if ([400, 401, 403, 404, 410].includes(err.statusCode)) return "gone";
    throw err;
  }
}
