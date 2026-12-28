import nodemailer from "nodemailer";

let sender;
export const mailer = () => sender ??= nodemailer.createTransport(process.env.SMTP_URL, {from: process.env.MAIL_FROM});
export const missing = () => ["DATABASE_URL", "SMTP_URL", "MAIL_FROM", "CRON_SECRET"].filter(name => !process.env[name]?.trim());
export const isReady = () => !missing().length;

/* Never taken from the request, so nobody can make us send links to another site. */
export const site = () => (process.env.SITE_URL || `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`).replace(/\/$/, "");

export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/* Plain on purpose. A big heading and one coloured button is what phishing emails look like, and spam filters know it. */
const wrap = body => `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:16px;color:#120d0b;font:16px/1.6 Arial,sans-serif"><div style="max-width:560px">${body}</div></body></html>`;
const para = html => `<p style="margin:0 0 16px">${html}</p>`;
const link = (url, text = url) => `<a href="${esc(url)}" style="color:#c93d05">${esc(text)}</a>`;

/* No links at all in this one. The code goes in the subject, so it can be read without opening the email. */
export function codeMail(email, code, isNew) {
  const why = isNew ? `Use this code to finish making your Sidegate account for ${email}:` : `Use this code to set a new password for your Sidegate account, ${email}:`;
  const foot = "It works for 15 minutes. If you didn't ask for it, you can ignore this email and nothing will change.";
  return {to: email, subject: `${code} is your Sidegate code`, text: `Hello,\n\n${why}\n\n${code}\n\n${foot}\n\nSidegate`,
    html: wrap(para("Hello,") + para(esc(why)) + `<p style="margin:0 0 16px;font-size:28px;font-weight:bold;letter-spacing:4px">${code}</p>` + para(foot) + para("Sidegate"))};
}

/* parts: what the email says, each one [plain text, HTML]. Every email about events ends with a link that stops them, and mail apps show it as a button too. */
function eventsMail(email, token, subject, parts, what = "") {
  const stop = `${site()}/api/stop?t=${token}${what && `&what=${what}`}`;
  return {to: email, subject,
    text: `Hello,\n\n${parts.map(p => p[0]).join("\n\n")}\n\nStop these emails: ${stop}`,
    html: wrap(para("Hello,") + parts.map(p => para(p[1])).join("") + para(link(stop, "Stop these emails"))),
    headers: {"List-Unsubscribe": `<${stop}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"}};
}
const plain = text => [text, esc(text)];
/* {id, name, text, lead}: the event's name links to its page. */
const line = l => [`${l.name} ${l.text}.${l.lead ? ` ${l.lead}.` : ""}\n${site()}/${l.id}`, `${link(`${site()}/${l.id}`, l.name)} ${esc(l.text)}.${l.lead ? ` ${esc(l.lead)}.` : ""}`];
export const reminderMail = (email, token, lines) => eventsMail(email, token,
  lines.length === 1 ? `${lines[0].name} ${lines[0].text}` : `${lines[0].name} ${lines[0].text}, and ${lines.length - 1} more`,
  [plain(lines.length === 1 ? "Here is news about an event you saved on Sidegate:" : "Here is news about the events you saved on Sidegate:"),
    ...lines.map(line), plain("Dates can change, so check the event's own page before you plan around one.")]);
export const listMail = (email, token, lines) => eventsMail(email, token, "Your saved events on Sidegate",
  [plain("You asked for this list. It shows where each event you saved stands today:"), ...lines.map(line), plain("We'll write again when one of them opens, gets a date or is about to close.")]);

/* Monday's email. week comes from lib/week.js, who is "second year" or nothing. */
export function weekMail(email, token, week, who) {
  const {lines, usual, more, month, story} = week, first = lines[0], n = lines.length + more;
  return eventsMail(email, token, first ? `This week: ${first.name} ${first.text}${n > 1 ? `, and ${n - 1} more` : ""}` : `What usually opens in ${month}`, [
    ...(first ? [plain(`Here is what closes or opens in the next ten days${who ? ` that ${who} students can enter` : ""}:`), ...lines.map(line)] : []),
    ...(more ? [[`And ${more} more: ${site()}/events`, `And ${link(`${site()}/events`, `${more} more`)}.`]] : []),
    ...(usual.length ? [[`These usually open in ${month}, but no date is announced yet: ${usual.map(u => u.name).join(", ")}.`, `These usually open in ${month}, but no date is announced yet: ${usual.map(u => link(`${site()}/${u.id}`, u.name)).join(", ")}.`]] : []),
    ...(story ? [[`Worth reading: ${story.name}. ${story.text}.\n${site()}/${story.id}`, `Worth reading: ${link(`${site()}/${story.id}`, story.name)}. ${esc(story.text)}.`]] : []),
    plain("Save an event on Sidegate and we'll also tell you before it closes. Dates can change, so check the event's own page first."),
  ], "weekly");
}

/* To the site's own mailbox. */
const home = () => process.env.MAIL_FROM.match(/<([^>]+)>/)?.[1] || process.env.MAIL_FROM.trim();
const note = (subject, rows, more) => ({to: home(), subject, text: rows.map(([k, v]) => `${k}: ${v}`).join("\n"), ...more});
export const tipMail = t => note(`${t.title}: ${t.name || t.event || t.words.slice(0, 60)}`.replace(/\s+/g, " "),
  [["About", t.title], ["Event", t.event], ["Name", t.name], ["Link", t.link], ["Email", t.email], ["What they wrote", `\n${t.words}`]].filter(([, v]) => String(v).trim()), t.email ? {replyTo: t.email} : {});
export const reportMail = rows => note("Sidegate this week", rows);
