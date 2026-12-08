import sanitizeHtml from 'sanitize-html';
import { decode } from 'he';
import crypto from 'crypto';

const decodeHtml = (s) => decode(String(s || ''));
export const cleanHtml = (html) =>
  sanitizeHtml(decodeHtml(html), {
    allowedTags: ['p', 'br', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'h1', 'h2', 'h3', 'h4', 'a'],
    allowedAttributes: { a: ['href'] },
    allowedSchemes: ['http', 'https'],
  });
export const toText = (html) =>
  decode(
    sanitizeHtml(decodeHtml(html).replace(/<\/(p|li|div|h[1-6]|ul|ol)>|<br\s*\/?>/gi, ' '), { allowedTags: [], allowedAttributes: {} })
  ).replace(/\s+/g, ' ').trim();

export const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const str = (v) => (typeof v === 'string' ? v : '');   // blocks ?q[$ne]=x operator injection
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function errorStatus(error) {
  const direct = Number(error?.status || error?.response?.status);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const match = String(error?.message || '').match(/"code"\s*:\s*(\d{3})/);
  return match ? Number(match[1]) : undefined;
}

export function safeUrl(u) {
  try { const x = new URL(u); return ['http:', 'https:'].includes(x.protocol) ? x.toString() : null; } catch { return null; }
}

export async function withRetry(fn, { tries = 3, base = 500 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); } catch (e) {
      last = e;
      if (e.providerSafe) throw e;
      const s = errorStatus(e);
      if (s && s < 500 && s !== 429) throw e;     // don't retry permanent 4xx
      await sleep(base * 2 ** i);
    }
  }
  throw last;
}

export function parseExperience(text = '') {
  const m = text.match(/(\d{1,2})\s*(?:\+|(?:-|–|to)\s*(\d{1,2}))?\s*\+?\s*years?(?:\s+of)?\s+(?:[\w-]+\s+){0,3}experience/i);
  if (!m) return {};
  return { minimum: Number(m[1]), maximum: m[2] ? Number(m[2]) : undefined };
}

export function detectWorkplace(location = '', text = '') {
  if (/remote/i.test(location)) return 'remote';
  if (/hybrid/i.test(location) || /hybrid/i.test(text.slice(0, 400))) return 'hybrid';
  return 'unknown';
}