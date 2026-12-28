import {esc} from "./mail.js";

/* A small page in the site's own look, for the links inside emails. The build copies the styles to /style.css, an address that stays the same. */
const GATE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21V5.5L14 3v18z"/><path d="M17 11h4v10h-4z"/></svg>';
export const page = (title, text, {button, link = ["/events", "Browse events"], status = 200} = {}) => new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)} | Sidegate</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="/style.css"></head>
<body data-page="note"><header class="bar"><div class="wrap"><a class="brand" href="/">${GATE}Sidegate</a></div></header>
<main id="page"><header class="head"><div class="wrap"><div><h1>${esc(title)}</h1><p class="lead">${esc(text)}</p><div class="buttons">${
  button ? `<form method="post"><button class="btn big">${esc(button)}</button></form>` : `<a class="btn big" href="${link[0]}">${esc(link[1])}</a>`}</div></div></div></header></main></body></html>`,
  {status, headers: {"content-type": "text/html; charset=utf-8", "cache-control": "no-store"}});
