import nodemailer from "nodemailer";

let sender;
export const mailer = () => sender ??= nodemailer.createTransport(process.env.SMTP_URL, {from: process.env.MAIL_FROM});
export const isReady = () => ["DATABASE_URL", "SMTP_URL", "MAIL_FROM", "CRON_SECRET"].every(name => process.env[name]);

/* Never taken from the request, so nobody can make us send links to another site. */
export const site = () => (process.env.SITE_URL || `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`).replace(/\/$/, "");

export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const wrap = (title, body, foot) => `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:32px 20px;background:#f8f6f4;color:#120d0b;font:16px/1.6 Arial,sans-serif">
<div style="max-width:520px;margin:0 auto;background:#fff;border-top:4px solid #ff5a1f;padding:28px"><p style="margin:0 0 20px;font-weight:bold">Sidegate</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">${title}</h1>${body}<p style="margin:28px 0 0;color:#5c524d;font-size:14px">${foot}</p></div></body></html>`;
const button = (url, text) => `<p style="margin:24px 0 0"><a href="${esc(url)}" style="display:inline-block;background:#d44206;color:#fff;padding:12px 20px;border-radius:4px;font-weight:bold;text-decoration:none">${text}</a></p>`;

export function confirmMail(email, token, names) {
  const url = `${site()}/api/confirm?t=${token}`, foot = "If you didn't ask for this, ignore it and you won't hear from us again.";
  return {to: email, subject: "Confirm your reminders",
    text: `You asked for reminders about:\n\n${names.map(n => `- ${n}`).join("\n")}\n\nConfirm here:\n${url}\n\n${foot}`,
    html: wrap("Turn on your reminders?", `<p style="margin:0">You asked for reminders about:</p><ul style="margin:8px 0 0;padding-left:20px">${names.map(n => `<li>${esc(n)}</li>`).join("")}</ul>${button(url, "Turn on reminders")}`, foot)};
}

export function reminderMail(email, token, lines) {
  const stop = `${site()}/api/stop?t=${token}`, first = lines[0];
  const foot = "Dates can change, so check the event's own page before you plan around one.";
  return {to: email, subject: lines.length === 1 ? `${first.name} ${first.text}` : `${first.name} ${first.text}, and ${lines.length - 1} more`,
    text: `${lines.map(l => `${l.name} ${l.text}.\n${site()}/${l.id}.html`).join("\n\n")}\n\n${foot}\n\nStop these emails: ${stop}`,
    html: wrap("Your saved events", lines.map(l => `<p style="margin:0 0 16px"><a href="${site()}/${l.id}.html" style="color:#c93d05;font-weight:bold">${esc(l.name)}</a> ${esc(l.text)}.</p>`).join(""), `${foot}<br><a href="${esc(stop)}" style="color:#5c524d">Stop these emails</a>`),
    headers: {"List-Unsubscribe": `<${stop}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"}};
}
