/* Runs in the background of the browser: keeps the pages you have opened for when there is no connection, and shows notifications. */
const KEPT = "pages-1", ASSETS = "assets-1", MOST = 80, FIRST = ["/offline", "/", "/my-events", "/plan", "/events"];

/* Keeps a page with every file it names, so that it works on its own. */
async function keep(path) {
  const page = await fetch(path); if (!page.ok) return;
  const files = [...new Set((await page.clone().text()).match(/\/assets\/[\w.-]+/g))], assets = await caches.open(ASSETS);
  await Promise.all(files.map(async f => await assets.match(f) || assets.add(f)));
  await (await caches.open(KEPT)).put(path, page);
}
self.addEventListener("install", ev => ev.waitUntil(Promise.all(FIRST.map(path => keep(path).catch(() => {}))).then(() => self.skipWaiting())));
self.addEventListener("activate", ev => ev.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== KEPT && name !== ASSETS) await caches.delete(name);
  await self.clients.claim();
})()));

const trim = async (name, most) => { const c = await caches.open(name), all = await c.keys(); await Promise.all(all.slice(0, Math.max(0, all.length - most)).map(k => c.delete(k))); };

/* Pages asked for while someone points at their link (app.js), so that they open at once: path → [when, the answer]. */
const early = new Map();
self.addEventListener("message", ev => { const path = ev.data?.early; if (typeof path === "string" && path.startsWith("/")) early.set(path, [Date.now(), fetch(path).catch(() => null)]); });

/* A page: from the network, so it is always the newest one. After four seconds, or without a connection, the kept copy. */
async function pageFor(request, ev) {
  const kept = await caches.open(KEPT), key = new URL(request.url).pathname;
  const [when, asked] = early.get(key) || [0]; early.delete(key);
  const fresh = (Date.now() - when < 30_000 ? asked.then(res => res?.ok ? res : fetch(request)) : fetch(request)).then(res => { if (res.ok && !res.redirected) ev.waitUntil(kept.put(key, res.clone()).then(() => trim(KEPT, MOST))); return res; });
  const late = new Promise(done => setTimeout(done, 4000)).then(() => kept.match(key));
  try { return await Promise.race([fresh, late]) || await fresh; }
  catch { return await kept.match(key) || await kept.match("/offline") || Response.error(); }
}
/* Scripts, styles and fonts have their contents in their names, so a kept copy is never out of date. */
async function assetFor(request, ev) {
  const kept = await caches.open(ASSETS), have = await kept.match(request); if (have) return have;
  const res = await fetch(request);
  if (res.ok) ev.waitUntil(kept.put(request, res.clone()).then(() => trim(ASSETS, 160)));
  return res;
}
self.addEventListener("fetch", ev => {
  const {request} = ev, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/_vercel/")) return;
  if (request.mode === "navigate") ev.respondWith(pageFor(request, ev));
  else if (url.pathname.startsWith("/assets/")) ev.respondWith(assetFor(request, ev));
});

self.addEventListener("push", ev => {
  const {title = "Sidegate", body = "", url = "/my-events", tag} = ev.data?.json() || {};
  ev.waitUntil(self.registration.showNotification(title, {body, tag, icon: "/icon-192.png", badge: "/badge-96.png", data: {url}}));
});
self.addEventListener("notificationclick", ev => {
  ev.notification.close();
  ev.waitUntil((async () => {
    const url = new URL(ev.notification.data?.url || "/", location.origin).href, open = await self.clients.matchAll({type: "window"});
    const here = open.find(c => c.url === url) || open[0];
    if (!here) return self.clients.openWindow(url);
    await here.focus(); if (here.url !== url) await here.navigate(url).catch(() => self.clients.openWindow(url));
  })());
});
/* Browsers change their address now and then. The server swaps the old one for the new one. */
self.addEventListener("pushsubscriptionchange", ev => ev.waitUntil((async () => {
  const old = ev.oldSubscription, fresh = ev.newSubscription || (old && await self.registration.pushManager.subscribe(old.options));
  if (old && fresh) await fetch("/api/push", {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({subscription: fresh.toJSON(), was: old.endpoint, quiet: true})});
})()));
