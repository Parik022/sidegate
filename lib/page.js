import {esc} from "./mail.js";

/* A small page in the site's own look, for the links inside emails. */
export const page = (title, text, {button, link = ["/events.html", "Browse events"], status = 200} = {}) => new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)} | Sidegate</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><link rel="stylesheet" href="/style.css"></head>
<body><header class="bar"><div class="wrap"><a class="brand" href="/index.html">Sidegate</a></div></header>
<main id="page"><header class="head"><div class="wrap"><div><h1>${esc(title)}</h1><p class="lead">${esc(text)}</p><div class="buttons">${
  button ? `<form method="post"><button class="btn big">${esc(button)}</button></form>` : `<a class="btn big" href="${link[0]}">${esc(link[1])}</a>`}</div></div></div></header></main></body></html>`,
  {status, headers: {"content-type": "text/html; charset=utf-8", "cache-control": "no-store"}});
