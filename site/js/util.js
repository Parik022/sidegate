/* Small helpers with no knowledge of the site. */
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const inBrowser = typeof document !== "undefined";       // the build runs the same page code in Node
export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
export const link = (url, text, cls = "") => `<a href="${esc(url)}"${cls ? ` class="${cls}"` : ""} target="_blank" rel="noopener">${esc(text)}</a>`;
export const host = url => new URL(url).hostname.replace("www.", "");
export const items = list => `<ul class="bullets">${list.map(t => `<li>${esc(t)}</li>`).join("")}</ul>`;
export const cap = s => s[0].toUpperCase() + s.slice(1);
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const slug = text => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/* "Google", "Google and Meta", "Google, Meta and Uber" */
export const andList = list => list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
export const calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)") ?? {matches: true};

/* What the browser keeps. A browser that refuses (private windows, full disk) behaves as if nothing was kept. */
export const read = (name, key, empty) => { try { return JSON.parse(window[name].getItem(key)) ?? empty; } catch { return empty; } };
export const write = (name, key, value) => { try { window[name].setItem(key, JSON.stringify(value)); } catch {} };
export const clear = (name, ...keys) => { try { for (const key of keys) window[name].removeItem(key); } catch {} };
