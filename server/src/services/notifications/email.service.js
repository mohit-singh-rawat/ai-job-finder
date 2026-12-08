import nodemailer from 'nodemailer';
import { encode } from 'he';
import { env } from '../../config/env.js';

let transport;
const get = () => {
  if (!env.SMTP_HOST) return null;
  transport ||= nodemailer.createTransport({
    host: env.SMTP_HOST, port: Number(env.SMTP_PORT) || 587, secure: Number(env.SMTP_PORT) === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  return transport;
};

export async function sendEmail({ to, subject, html }) {
  const t = get();
  if (!t) { console.log(`[email not configured] to=${to} subject=${subject}`); return false; }
  await t.sendMail({ from: env.EMAIL_FROM || env.SMTP_USER, to, subject, html });
  return true;
}

export function dailyEmailHtml(rows) {
  const items = rows.map(({ job, m }) =>
    `<li><b>${m.matchScore}%</b> — <a href="${env.CLIENT_URL}/jobs/${job._id}">${encode(job.title)}</a> at ${encode(job.company?.name || '')}</li>`).join('');
  return `<h3>Your daily job matches</h3><ul>${items}</ul>`;
}