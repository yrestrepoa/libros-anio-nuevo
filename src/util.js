import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

export const COLORS = ['red', 'gold', 'cream', 'green', 'pink'];
export const CODE_RE = /^[A-Z2-9]{6}$/;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const DAY = 86_400_000;

export const LIMITS = { owner: 40, name: 40, text: 600, question: 80, maxMessages: 300, minLeadMs: 60_000, maxLeadMs: 800 * DAY };

export function newCode() {
  const bytes = randomBytes(6);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}
export const newToken = () => randomBytes(24).toString('hex');
export const hashToken = (t) => createHash('sha256').update(String(t)).digest('hex');
export function tokenMatches(token, hash) {
  if (typeof token !== 'string' || !token) return false;
  const a = Buffer.from(hashToken(token), 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

// Quita caracteres de control y espacios sobrantes; devuelve null si queda vacío o se pasa del largo.
export function cleanText(v, max, { multiline = false } = {}) {
  if (typeof v !== 'string') return null;
  let s = v.normalize('NFC').replace(multiline ? /[^\P{C}\n]/gu : /\p{C}/gu, '').trim();
  if (multiline) s = s.replace(/\n{3,}/g, '\n\n');
  if (!s || [...s].length > max) return null;
  return s;
}
