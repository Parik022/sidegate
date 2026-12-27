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

/* lines: [{id, name, text}] */
function eventsMail(email, token, subject, why, lines, foot) {
  const stop = `${site()}/api/stop?t=${token}`;
  return {to: email, subject,
    text: `Hello,\n\n${why}\n\n${lines.map(l => `${l.name} ${l.text}.\n${site()}/${l.id}.html`).join("\n\n")}\n\n${foot}\n\nStop these emails: ${stop}`,
    html: wrap(para("Hello,") + para(esc(why)) + lines.map(l => para(`${link(`${site()}/${l.id}.html`, l.name)} ${esc(l.text)}.`)).join("") + para(esc(foot)) + para(link(stop, "Stop these emails"))),
    headers: {"List-Unsubscribe": `<${stop}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"}};
}
export const reminderMail = (email, token, lines) => eventsMail(email, token,
  lines.length === 1 ? `${lines[0].name} ${lines[0].text}` : `${lines[0].name} ${lines[0].text}, and ${lines.length - 1} more`,
  lines.length === 1 ? "Here is news about an event you saved on Sidegate:" : "Here is news about the events you saved on Sidegate:",
  lines, "Dates can change, so check the event's own page before you plan around one.");
export const listMail = (email, token, lines) => eventsMail(email, token, "Your saved events on Sidegate",
  "You asked for this list. It shows where each event you saved stands today:",
  lines, "We'll write again when one of them opens, gets a date or is about to close.");
