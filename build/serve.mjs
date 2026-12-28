/* npm run dev. A stand-in for Vercel on your own computer: the pages from public/, the functions from api/ and the
   headers from vercel.json. The functions need the settings listed in CONTRIBUTING.md. */
import {existsSync, readFileSync, statSync} from "node:fs";
import http from "node:http";

const PORT = +process.env.PORT || 8124, root = new URL("../", import.meta.url), HERE = `http://localhost:${PORT}`;
process.env.SITE_URL ||= HERE;
const TYPES = {html: "text/html; charset=utf-8", css: "text/css", js: "text/javascript", svg: "image/svg+xml", png: "image/png", ico: "image/x-icon", woff2: "font/woff2", xml: "application/xml", txt: "text/plain", webmanifest: "application/manifest+json"};
const rules = JSON.parse(readFileSync(new URL("vercel.json", root), "utf8")).headers.map(r => [new RegExp(`^${r.source}$`), r.headers.map(h => [h.key, h.value])]);

http.createServer(async (req, res) => {
  const url = new URL(req.url, HERE), name = url.pathname.match(/^\/api\/(\w+)$/)?.[1];
  for (const [match, headers] of rules) if (match.test(url.pathname)) for (const [key, value] of headers) res.setHeader(key, value);
  if (name && existsSync(new URL(`api/${name}.js`, root))) {
    try {
      const work = (await import(`../api/${name}.js`))[req.method], parts = [];
      for await (const part of req) parts.push(part);
      const answer = work ? await work(new Request(url, {method: req.method, headers: req.headers, body: parts.length ? Buffer.concat(parts) : undefined})) : new Response(null, {status: 405});
      res.writeHead(answer.status, Object.fromEntries(answer.headers));
      return res.end(Buffer.from(await answer.arrayBuffer()));
    } catch (err) { console.error(name, err); res.writeHead(500); return res.end(); }
  }
  const path = decodeURIComponent(url.pathname), is = file => existsSync(file) && statSync(file).isFile();
  if (path.endsWith(".html")) { res.writeHead(308, {location: path.replace(/(index)?\.html$/, "") || "/"}); return res.end(); }
  const file = [path === "/" ? "index.html" : path.slice(1), `${path.slice(1)}.html`].map(f => new URL(`public/${f}`, root)).find(f => f.href.startsWith(new URL("public/", root).href) && is(f));
  res.writeHead(file ? 200 : 404, {"content-type": TYPES[(file?.pathname || ".html").split(".").pop()] || "application/octet-stream"});
  res.end(readFileSync(file || new URL("public/404.html", root)));
}).listen(PORT, () => console.log(`Sidegate is at ${HERE}`));
