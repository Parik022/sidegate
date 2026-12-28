/* npm run build. Checks data/, then writes the whole site into public/.
     public/*.html        one file per page, with its text already in it
     public/assets/       scripts, styles, font, logos and the light copy of the data. Each has its contents in its name
     public/pictures/     what WhatsApp and others show when a link is shared
     lib/events.js        the dates, for the reminders and the calendar
   --quick leaves the pictures as they are. */
import {createHash} from "node:crypto";
import {cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from "node:fs";
import esbuild from "esbuild";

process.env.TZ = "Asia/Kolkata";     // a page says "in 5 days", and that is counted from today in India
const quick = process.argv.includes("--quick"), began = Date.now();
export const SITE = process.env.SITE_URL?.replace(/\/$/, "") || "https://sidegate-six.vercel.app", REPO = "https://github.com/Parik022/sidegate";
const root = new URL("../", import.meta.url), at = path => new URL(path, root), out = (path, text) => writeFileSync(at(`public/${path}`), text);
const named = (name, text, end) => { const path = `assets/${name}.${createHash("sha256").update(text).digest("hex").slice(0, 8)}.${end}`; out(path, text); return `/${path}`; };

const {events, everything, forServer, light} = await import("./data.mjs");

/* ---------- files that every page shares ---------- */

for (const old of ["assets", ...(quick ? [] : ["pictures"])]) rmSync(at(`public/${old}`), {recursive: true, force: true});
mkdirSync(at("public/assets"), {recursive: true}); mkdirSync(at("public/pictures"), {recursive: true}); mkdirSync(at("public/companies"), {recursive: true});
for (const f of [...readdirSync(at("public")), ...readdirSync(at("public/companies")).map(f => `companies/${f}`)]) if (f.endsWith(".html")) rmSync(at(`public/${f}`));

const made = await esbuild.build({
  entryPoints: ["site/js/app.js", "site/css/style.css"], absWorkingDir: at(".").pathname, outdir: "public/assets", bundle: true, minify: true, metafile: true, logLevel: "warning",
  format: "esm", splitting: true, target: ["chrome109", "safari16.4", "firefox115"], entryNames: "[name].[hash]", chunkNames: "[name].[hash]", assetNames: "[name].[hash]", loader: {".woff2": "file"}, publicPath: "/assets",
});
const files = Object.entries(made.metafile.outputs).map(([path, o]) => [path.replace("public", ""), o]);
const fileFor = source => files.find(([, o]) => o.entryPoint === source)[0];
const font = files.find(([path]) => path.endsWith(".woff2"))[0];
/* A script and everything it needs, so that the browser can ask for all of it at once. */
const needs = path => { const all = new Set([path]); for (const p of all) for (const i of files.find(([f]) => f === p)[1].imports) if (i.kind === "import-statement") all.add(i.path.replace("public", "")); return [...all]; };

/* All logos in one file. A page shows one with <use href="…#google">. */
const logos = Object.values(everything.companies).filter(c => c.logo).map(c => readFileSync(at(`site/logos/${c.logo}.svg`), "utf8").replace(/<svg[^>]*viewBox="([^"]+)"[^>]*>/, `<symbol id="${c.id}" viewBox="$1">`).replace("</svg>", "</symbol>").trim());
everything.logos = light.logos = named("logos", `<svg xmlns="http://www.w3.org/2000/svg">${logos.join("")}</svg>\n`, "svg");
everything.site = light.site = new URL(SITE).host;
const data = named("data", `globalThis.DATA=${JSON.stringify(light)};`, "js");
writeFileSync(at("lib/events.js"), `/* Made by npm run build, from data/events */\nexport default [\n${forServer.map(e => JSON.stringify(e)).join(",\n")}\n];\n`);

/* ---------- pages ---------- */

const rest = Object.fromEntries(events.map(e => [e.id, JSON.stringify(e)]));      // taken before the page code links stories to their events
globalThis.DATA = everything;
const {PAGES} = await import("../site/js/pages.js");
const {day, today} = await import("../site/js/dates.js");
const {YEARS, YEAR_PAGES, shortName, isTeam} = await import("../site/js/events.js");
const {esc, plural} = await import("../site/js/util.js");

const intro = "Hackathons, contests and programs by big companies that students can enter off campus, month by month, with stories from people who got in.";
const stories = events.flatMap(e => e.people), companies = Object.entries(everything.companies);
/* address: [what draws it, id, title, description, {quiet: not for search engines, picture, more: what only this page's script needs, trail}] */
const pages = {
  index: ["home", "", "Sidegate: off-campus routes into big companies", intro],
  plan: ["plan", "plan", "Plan your next twelve months", "Pick your year of study and get the hackathons, contests and programs most worth entering, month by month, with what to learn first.", {picture: "plan"}],
  ...Object.fromEntries(YEARS.slice(1).map(([v, name, said]) => [YEAR_PAGES[v], ["plan", YEAR_PAGES[v], `${name} year: hackathons, contests and programs month by month`, `What ${said} students in India can enter in the next twelve months, picked by what each one can lead to, with what to learn before it.`, {picture: YEAR_PAGES[v]}]])),
  events: ["events", "", "All events by month", `${events.length} hackathons, contests and programs by big companies, with dates, rounds and who can enter.`],
  "my-events": ["mine", "", "My events", "The events you saved, what you applied to and what comes next.", {quiet: true}],
  stories: ["stories", "", "Stories from people who got in", `${stories.length} people and teams on how they won, placed high or got in, with links to their full write-ups.`],
  resources: ["resources", "", "Free resources to prepare", "Free places to learn and practise for hackathons, coding contests, quant tests and student programs."],
  companies: ["companies", "", "Companies you can reach", `${companies.length} companies whose hackathons, contests and programs are open to students off campus.`],
  ...Object.fromEntries(companies.filter(([, c]) => c.events.length > 1).map(([name, c]) => [`companies/${c.id}`, ["companies", name, `${name}: hackathons, contests and programs for students`, `Every way into ${name} that students in India can enter without a campus drive, with dates and stories.`, {picture: `company-${c.id}`, trail: [["Companies", "companies"], [name, `companies/${c.id}`]]}]])),
  suggest: ["suggest", "", "Suggest an event or send a correction", "Tell us about an event that is missing, a date that is wrong, or how you got in."],
  about: ["about", "", "About Sidegate", "What Sidegate is, who makes it, how dates are checked and what is new."],
  privacy: ["privacy", "", "What we keep and why", "What Sidegate stores about you, who can see it and how to delete it."],
  signup: ["signup", "", "Create your account", "Keep your events on every device, and get an email before they close.", {quiet: true}],
  login: ["login", "", "Sign in", "Sign in to see your events and reminders.", {quiet: true}],
  forgot: ["forgot", "", "Set a new password", "Set a new password for your account.", {quiet: true}],
  account: ["account", "", "Your account", "Your events and reminders.", {quiet: true}],
  offline: ["offline", "", "You're offline", intro, {quiet: true}],
  404: ["lost", "", "Page not found", intro, {quiet: true}],
};
for (const e of events) {
  const n = e.name, trail = [["Events", "events"], [n, e.id]], more = `{"event":${rest[e.id]}}`, sets = Object.fromEntries(e.learn.map(k => [k, everything.sets[k]]));
  pages[e.id] = ["event", e.id, `${n}: dates, rounds and who can enter`, e.about, {picture: e.id, more, trail}];
  pages[`${e.id}-resources`] = ["event-resources", e.id, `How to prepare for ${n}`, `What to use to prepare for ${n}, with past questions and code where we found them.`, {picture: e.id, more: `{"event":${rest[e.id]},"sets":${JSON.stringify(sets)}}`, trail}];
  if (e.people.length || e.more.length) pages[`${e.id}-stories`] = ["event-stories", e.id, `${n} stories`, `Write-ups from people who took part in ${n}.`, {picture: e.id, more, trail}];
  for (const p of e.people) { const who = isTeam(p) ? shortName(p) : p.name;
    pages[p.id] = ["story", p.id, `${who}, ${n}`, `${p.result}. What they did for ${n}, in short.`, {picture: p.id, more, trail: [["Stories", "stories"], [who, p.id]]}]; }
}

/* Text inside a script tag can't be allowed to close it. */
const inScript = text => text.replace(/</g, "\\u003c");
const FIRST = `try{if(localStorage.getItem("signed-in")==="true")document.documentElement.classList.add("in")}catch{}`;     // shows the right links before the page is drawn
const policy = readFileSync(at("vercel.json"), "utf8"), firstHash = `sha256-${createHash("sha256").update(FIRST).digest("base64")}`;
if (!policy.includes(firstHash)) throw new Error(`vercel.json must allow the first script: '${firstHash}'`);

const shell = readFileSync(at("site/shell.html"), "utf8"), css = fileFor("site/css/style.css"), js = fileFor("site/js/app.js");
const NAV = {event: "events", "event-stories": "events", "event-resources": "events", story: "stories"};
/* Which script draws which page, as pages.js says. */
const FILES = Object.fromEntries(Object.entries(PAGES).map(([page, load]) => [page, `site/js/${String(load).match(/pages\/\w+\.js/)[0]}`]));
const pageOf = {};
for (const [path, [page, id, title, description, {quiet, picture, more, trail} = {}]] of Object.entries(pages)) {
  const code = await PAGES[page](), address = `${SITE}/${path === "index" ? "" : path}`, full = path === "index" ? title : `${title} | Sidegate`;
  const load = [...new Set([...needs(js), ...needs(fileFor(FILES[page]))])].filter(f => f !== js);
  /* For search engines: where a page sits, and what the site is called. */
  const facts = path === "index" ? {"@type": "WebSite", name: "Sidegate", url: `${SITE}/`} : trail && {"@type": "BreadcrumbList", itemListElement: trail.map(([name, to], i) => ({"@type": "ListItem", position: i + 1, name, item: `${SITE}/${to}`}))};
  const values = {
    title: esc(full), description: esc(description), address, picture: `${SITE}/pictures/${picture || "sidegate"}.png`, font, css, js, data, repo: REPO, page, id: esc(id), built: today, checked: day(everything.checked),
    robots: quiet ? '<meta name="robots" content="noindex">\n' : `<link rel="canonical" href="${address}">\n`,
    first: `<script>${FIRST}</script>\n${load.map(f => `<link rel="modulepreload" href="${f}">\n`).join("")}`, facts: facts ? `<script type="application/ld+json">${inScript(JSON.stringify({"@context": "https://schema.org", ...facts}))}</script>\n` : "",
    html: `${code.html({name: page, id})}${more ? `<script type="application/json" id="here">${inScript(more)}</script>` : ""}`,
  };
  const section = NAV[page] || page;
  let text = shell.replace(/\{(\w+)\}/g, (all, key) => { if (!(key in values)) throw new Error(`shell.html: {${key}}`); return values[key]; });
  text = text.replaceAll(` data-nav="${section}"`, ` data-nav="${section}" aria-current="${section === page && page !== "plan" || path === "plan" ? "page" : "true"}"`);
  out(`${path}.html`, text); pageOf[path] = text.length;
}

/* ---------- everything else ---------- */

const listed = Object.entries(pages).filter(([, p]) => !p[4]?.quiet).map(([path]) => path);
out("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map(p => `<url><loc>${SITE}/${p === "index" ? "" : p}</loc></url>\n`).join("")}</urlset>\n`);
/* Google Calendar asks here first whether it may read /api/calendar. */
out("robots.txt", `User-agent: *\nAllow: /\nAllow: /api/calendar\nDisallow: /api/\nSitemap: ${SITE}/sitemap.xml\n`);
cpSync(at("site/sw.js"), at("public/sw.js"));
cpSync(at(`public${fileFor("site/css/style.css")}`), at("public/style.css"));     // for lib/page.js
const {icons, pictures} = await import("./pictures.mjs");
icons(at("public/"));
out("manifest.webmanifest", JSON.stringify({name: "Sidegate", short_name: "Sidegate", id: "/", start_url: "/my-events", scope: "/", display: "standalone", background_color: "#ffffff", theme_color: "#ffffff", lang: "en", categories: ["education"],
  description: "Off-campus hackathons, contests and programs by big companies, month by month.",
  icons: [{src: "/icon-192.png", sizes: "192x192", type: "image/png"}, {src: "/icon-512.png", sizes: "512x512", type: "image/png"}, {src: "/icon-mask.png", sizes: "512x512", type: "image/png", purpose: "maskable"}],
  shortcuts: [{name: "My events", url: "/my-events"}, {name: "All events", url: "/events"}, {name: "Plan my year", url: "/plan"}]}, null, 1));
const drawn = quick ? 0 : await pictures(at("public/pictures/"));

const size = Object.values(pageOf).reduce((a, b) => a + b, 0) / Object.keys(pageOf).length;
console.log(`${plural(events.length, "event")} (${events.filter(e => e.dates.length).length} with dates announced), ${plural(stories.length, "story").replace("storys", "stories")}, ${Object.keys(pages).length} pages of ${Math.round(size / 1024)} KB on average, ${drawn} new pictures, ${((Date.now() - began) / 1000).toFixed(1)} s`);
