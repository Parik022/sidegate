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

export function signInMail(email, token) {
  const url = `${site()}/api/enter?t=${token}`, host = site().replace("https://", "");
  const why = `You asked to sign in to Sidegate at ${host} as ${email}. Open this link to finish:`;
  const foot = "It works once, for the next 30 minutes. If you didn't ask for it, you can ignore this email.";
  return {to: email, subject: "Your sign-in link for Sidegate", text: `Hello,\n\n${why}\n${url}\n\n${foot}\n\nSidegate`,
    html: wrap(para("Hello,") + para(esc(why)) + para(link(url)) + para(foot) + para("Sidegate"))};
}

export function reminderMail(email, token, lines) {
  const stop = `${site()}/api/stop?t=${token}`, first = lines[0];
  const why = lines.length === 1 ? "Here is news about an event you saved on Sidegate:" : "Here is news about the events you saved on Sidegate:";
  const foot = "Dates can change, so check the event's own page before you plan around one.";
  return {to: email, subject: lines.length === 1 ? `${first.name} ${first.text}` : `${first.name} ${first.text}, and ${lines.length - 1} more`,
    text: `Hello,\n\n${why}\n\n${lines.map(l => `${l.name} ${l.text}.\n${site()}/${l.id}.html`).join("\n\n")}\n\n${foot}\n\nStop these emails: ${stop}`,
    html: wrap(para("Hello,") + para(why) + lines.map(l => para(`${link(`${site()}/${l.id}.html`, l.name)} ${esc(l.text)}.`)).join("") + para(foot) + para(link(stop, "Stop these emails"))),
    headers: {"List-Unsubscribe": `<${stop}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"}};
}
