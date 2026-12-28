/* The pages that are mostly text: what we keep, about, no connection, and page not found. */
import {items} from "../util.js";
import {day} from "../dates.js";
import {COMPANIES, DATA, EVENTS, STORIES} from "../events.js";
import {group, head, tear} from "../parts.js";

const REPO = "https://github.com/Parik022/sidegate";
const out = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
const texts = list => `<div class="content wrap groups reading">${list.map(([title, body]) => group("", title, "", body)).join("")}</div>`;

const privacy = () => head([], "What we keep and why", "Sidegate works without an account. This is what is stored if you make one, and what isn't.") + texts([
  ["If you have an account", items(["Your email address, to sign you in and to send what you asked for.", "Your password, scrambled so that nobody can read it, including us.", "The events you saved, how far you got with each, and which reminders we already sent, so you never get one twice.", "A note that this browser is signed in. It lasts 90 days, or until you sign out."])],
  ["If you turn on notifications", items(["An address that your browser made for this site only, and the events you saved, so we know what to send. It says nothing about who you are.", "Turning notifications off deletes both."])],
  ["If you write to us", items(["What you wrote, and your email address if you gave one, so that we can answer you. It also reaches our mailbox as an email. Ask us and we delete both."])],
  ["For about a day", items(["The code we emailed you. It stops working after 15 minutes.", "A scrambled form of your network address when you ask for a code, type a wrong password or send us something, to stop people guessing or flooding us."])],
  ["If you do none of that", items(["Your saved events and your year of study stay in your own browser. We never see them.", "We count visits to each page. That uses no cookies and doesn't tell us who you are."])],
  ["Who else handles it", items(["Vercel runs the site and Neon keeps the database, in the United States. Gmail sends the emails. Notifications pass through the maker of your browser, locked so that only your browser can read them.", "We don't sell or share your details, and there are no ads. The companies whose events are listed here never see them."])],
  ["Getting rid of it", `<p>You can <a href="/account">delete your account</a> at any time. Your address, password, events and notifications go with it. Every reminder also has a link that stops them all.</p>`],
  ["Questions", `<p><a href="/suggest">Write to us</a>, or reply to any email from us. The code is ${out(REPO, "public on GitHub")}, so you can check all of this yourself.</p>`],
]);

/* Newest first. Only things a visitor would notice. */
const NEWS = [
  ["29 December 2026", ["Plan your year: pick your year of study and get the events most worth entering, month by month, with what to learn before each.", "My events: mark what you applied to and how far you got.", "Notifications on your phone without an account, a calendar that keeps itself up to date, and a weekly email.", "Search, a page for each company, and a form to send corrections and stories."]],
  ["28 December 2026", ["47 more events and 23 more stories, including Quantile, QuantStorm and the ISTC trading conclave.", "Accounts with a password, and a page that shows your next reminders."]],
  ["25 December 2026", ["Sidegate opened with 33 events and 31 stories."]],
];
const about = () => head([], "A side gate into <em>big companies</em>", "Most companies hire from a few campuses. Many also run hackathons, contests and programs that anyone can enter, but they are announced in a hundred different places and close within days.") + texts([
  ["What this is", `<p>One place for all of them: ${EVENTS.length} events from ${Object.keys(COMPANIES).length} companies, when each one usually opens, how it works, what it can lead to and what to learn first. Beside them are ${STORIES.length} stories from people who won or got in, because knowing how someone did it beats knowing that it exists.</p>`],
  ["Who makes it", `<p>Parikshit, an engineering student in India. Sidegate is free, has no ads, and is not connected to any of the companies it lists. The code and every date are ${out(REPO, "public on GitHub")}.</p>`],
  ["How dates are checked", `${items(["A highlighted date has been announced. Where an official page exists we read it ourselves, link it, and write down the day we checked. The newest check was on " + day(DATA.checked) + ".", "\"Expected\" means nothing is announced yet. The month comes from earlier years, and the page shows what happened last time.", "When a date comes from an unofficial page, the event says so."])}`],
  ["What gets listed", items(["Run or paid for by a company that hires, or a direct route into one.", "Open to students from many colleges, without a campus drive.", "Free to enter."])],
  ["How stories are written", `<p>Each story is a short summary, in our words, of something the person published themselves, with a link to the original. We only link profiles they shared. If one is about you and you want it changed or removed, <a href="/suggest?about=fix">tell us</a> and it will be.</p>`],
  ["What's new", NEWS.map(([when, list]) => `<section class="news"><h3>${when}</h3>${items(list)}</section>`).join("")],
  ["Say something", `<p><a href="/suggest">Suggest an event, correct a date or send your story</a>. For the code, open ${out(`${REPO}/issues/new/choose`, "an issue on GitHub")}.</p>`],
]);

const offline = () => `${head([], "You're offline", "This page isn't kept on your device yet. Pages you have opened before still work, and so do your saved events.", `<div class="buttons"><a class="btn big" href="/my-events">My events</a><a class="btn big line" href="/">Front page</a></div>`)}<div class="content"></div>`;
const lost = () => `${head([], "Page not found", "The address may be mistyped, or the page may have moved.", `<div class="buttons"><a class="btn big" href="/events">See all events</a><button class="btn big line" data-search>Search</button></div>`, tear("Page", 404, "big-tear"))}<div class="content"></div>`;

export const html = page => ({privacy, about, offline, lost})[page.name]();
