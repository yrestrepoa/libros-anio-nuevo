import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

export const LANGS = ['es', 'en', 'fr', 'pt', 'it', 'de', 'other'];
export const GENRES = ['fiction', 'nonfiction', 'poetry', 'kids', 'comics', 'science', 'history', 'biography', 'other'];
// Cuándo se abre: [mes, día] a las 00:00 en la zona horaria de quien crea la estantería.
export const WHENS = { christmas: [12, 25], newyear: [1, 1], kings: [1, 6] };
export const CODE_RE = /^[A-Z2-9]{6}$/;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const LIMITS = { name: 40, title: 120, author: 80, reason: 200, maxBooks: 80 };

export const newCode = () => Array.from(randomBytes(6), (b) => ALPHABET[b % ALPHABET.length]).join('');
export const newToken = () => randomBytes(24).toString('hex');
export const hashToken = (t) => createHash('sha256').update(String(t)).digest('hex');
export function tokenMatches(token, hash) {
  if (typeof token !== 'string' || !token) return false;
  const a = Buffer.from(hashToken(token), 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

// Obligatorio: null si queda vacío o se pasa del largo.
export function cleanText(v, max, { multiline = false } = {}) {
  if (typeof v !== 'string') return null;
  let s = v.normalize('NFC').replace(multiline ? /[^\P{C}\n]/gu : /\p{C}/gu, '').trim();
  if (multiline) s = s.replace(/\n{3,}/g, '\n\n');
  if (!s || [...s].length > max) return null;
  return s;
}
// Opcional: '' si no viene, null si viene pero es inválido.
export function optText(v, max, opts) {
  if (v == null || (typeof v === 'string' && !v.trim())) return '';
  return cleanText(v, max, opts);
}

/* ---- Fechas de apertura según la zona horaria ---- */
export function isValidTz(tz) {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}
function partsIn(tz, ms) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  return Object.fromEntries(f.formatToParts(ms).filter((p) => p.type !== 'literal').map((p) => [p.type, Number(p.value)]));
}
const offsetAt = (tz, ms) => {
  const p = partsIn(tz, ms);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
};
function localMidnight(tz, y, m, d) {
  const wall = Date.UTC(y, m - 1, d);
  let t = wall - offsetAt(tz, wall);
  t = wall - offsetAt(tz, t);
  return t;
}
// Próxima vez que sean las 00:00 de ese día en esa zona (si ya pasó, la del año siguiente).
export function nextOpening(nowMs, tz, when) {
  const [m, d] = WHENS[when];
  const y = partsIn(tz, nowMs).year;
  let t = localMidnight(tz, y, m, d);
  if (t <= nowMs + 60_000) t = localMidnight(tz, y + 1, m, d);
  return t;
}
