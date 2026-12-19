import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { LANGS, GENRES, WHENS, CODE_RE, LIMITS, newCode, newToken, hashToken, tokenMatches, cleanText, optText, isValidTz, nextOpening } from './util.js';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
// Los errores llevan un código estable; el frontend los traduce a cada idioma.
const fail = (res, status, error, message) => res.status(status).json({ error, message });

export function createApp({ db, now = () => Date.now(), trustProxy = false, rateLimits = {}, maxBooks = LIMITS.maxBooks } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"], styleSrc: ["'self'"], fontSrc: ["'self'"], imgSrc: ["'self'", 'data:'],
        scriptSrc: ["'self'"], connectSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'none'"],
      },
    },
  }));
  app.use(express.json({ limit: '10kb' }));

  const limiter = (windowMs, max) => rateLimit({
    windowMs, max, standardHeaders: true, legacyHeaders: false,
    message: { error: 'rate_limited', message: 'Too many requests. Try again in a moment.' },
  });
  const createLimit = limiter(60 * 60_000, rateLimits.create ?? 20);
  const bookLimit = limiter(10 * 60_000, rateLimits.book ?? 30);
  const readLimit = limiter(60_000, rateLimits.read ?? 120);

  const q = {
    shelf: db.prepare('SELECT * FROM shelves WHERE code = ?'),
    insertShelf: db.prepare('INSERT INTO shelves (code, owner, open_at, token_hash, created_at) VALUES (?, ?, ?, ?, ?)'),
    removeShelf: db.prepare('DELETE FROM shelves WHERE code = ?'),
    count: db.prepare('SELECT COUNT(*) AS n FROM books WHERE shelf = ?'),
    contributors: db.prepare('SELECT DISTINCT name FROM books WHERE shelf = ? ORDER BY id LIMIT 60'),
    books: db.prepare('SELECT id, name, title, author, lang, genre, reason, gift FROM books WHERE shelf = ? ORDER BY id'),
    insertBook: db.prepare('INSERT INTO books (shelf, name, title, author, lang, genre, reason, gift, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    removeBook: db.prepare('DELETE FROM books WHERE id = ? AND shelf = ?'),
  };

  const api = express.Router();
  api.get('/health', (_req, res) => res.json({ ok: true }));

  // Quien crea la estantería decide cuándo se abre: 24 (00:00 del 25), 31 (00:00 del 1 ene) o Reyes (00:00 del 6 ene).
  api.post('/shelves', createLimit, (req, res) => {
    const owner = cleanText(req.body?.owner, LIMITS.name);
    if (!owner) return fail(res, 400, 'owner_required', 'Your name is required (max 40 characters).');
    if (!(req.body?.when in WHENS)) return fail(res, 400, 'when_invalid', 'Choose when it opens.');
    const tz = req.body?.tz ?? 'UTC';
    if (!isValidTz(tz)) return fail(res, 400, 'tz_invalid', 'Invalid time zone.');
    const t = now();
    const openAt = nextOpening(t, tz, req.body.when);
    const token = newToken();
    for (let i = 0; i < 8; i++) {
      const code = newCode();
      try {
        q.insertShelf.run(code, owner, openAt, hashToken(token), t);
        return res.status(201).json({ code, ownerToken: token, openAt });
      } catch (e) {
        if (!/UNIQUE|constraint/i.test(String(e.message))) throw e;
      }
    }
    fail(res, 503, 'code_unavailable', 'Could not generate a code. Try again.');
  });

  const load = (req, res, next) => {
    const code = String(req.params.code || '').toUpperCase();
    if (!CODE_RE.test(code)) return fail(res, 400, 'bad_code', 'Invalid code.');
    const row = q.shelf.get(code);
    if (!row) return fail(res, 404, 'not_found', 'Shelf not found.');
    req.row = row;
    req.isOpen = now() >= row.open_at;
    req.isOwner = tokenMatches(req.get('x-owner-token'), row.token_hash);
    next();
  };

  // Sellada: nadie (ni la dueña) ve qué libros hay. Solo cuántos y quién los dejó. Al abrir, todos ven la estantería.
  api.get('/shelves/:code', readLimit, load, (req, res) => {
    const { row, isOpen, isOwner } = req;
    const body = {
      code: row.code, owner: row.owner, openAt: row.open_at, isOpen, serverNow: now(), isOwner,
      count: q.count.get(row.code).n,
      contributors: q.contributors.all(row.code).map((r) => r.name),
    };
    if (isOpen) body.books = q.books.all(row.code).map((b) => ({ ...b, gift: !!b.gift }));
    res.set('Cache-Control', 'no-store').json(body);
  });

  api.post('/shelves/:code/books', bookLimit, load, (req, res) => {
    if (req.isOpen) return fail(res, 409, 'shelf_open', 'This shelf is already open.');
    const b = req.body ?? {};
    const name = cleanText(b.name, LIMITS.name);
    const title = cleanText(b.title, LIMITS.title);
    const author = cleanText(b.author, LIMITS.author);
    const reason = optText(b.reason, LIMITS.reason, { multiline: true });
    if (!name) return fail(res, 400, 'name_required', 'Your name is required.');
    if (!title) return fail(res, 400, 'title_required', 'The book title is required.');
    if (!author) return fail(res, 400, 'author_required', 'The author is required.');
    if (!LANGS.includes(b.lang)) return fail(res, 400, 'lang_invalid', 'Choose the language.');
    if (!GENRES.includes(b.genre)) return fail(res, 400, 'genre_invalid', 'Choose the type of book.');
    if (reason === null) return fail(res, 400, 'reason_invalid', 'Reason is too long (max 200 characters).');
    if (q.count.get(req.row.code).n >= maxBooks) return fail(res, 409, 'shelf_full', 'This shelf is full.');
    q.insertBook.run(req.row.code, name, title, author, b.lang, b.genre, reason, b.gift === true ? 1 : 0, now());
    res.status(201).json({ ok: true, count: q.count.get(req.row.code).n });
  });

  const requireOwner = (req, res, next) => {
    if (!req.isOwner) return fail(res, 403, 'forbidden', 'Only the shelf owner can do this.');
    next();
  };
  api.delete('/shelves/:code', load, requireOwner, (req, res) => { q.removeShelf.run(req.row.code); res.status(204).end(); });

  // Moderación: solo después de abrir (cuando la dueña ya pudo ver los libros).
  api.delete('/shelves/:code/books/:id', load, requireOwner, (req, res) => {
    if (!req.isOpen) return fail(res, 409, 'moderate_early', 'You can remove books once the shelf opens.');
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return fail(res, 400, 'bad_book', 'Invalid book.');
    if (!q.removeBook.run(id, req.row.code).changes) return fail(res, 404, 'book_not_found', 'Book not found.');
    res.status(204).end();
  });

  api.use((_req, res) => fail(res, 404, 'not_found', 'Route not found.'));
  app.use('/api', api);

  app.use(express.static(PUBLIC, {
    index: 'index.html', maxAge: '1h',
    setHeaders: (res, path) => { if (path.endsWith('.woff2')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); },
  }));
  app.get('/e/:code', (_req, res) => res.sendFile(join(PUBLIC, 'index.html')));
  app.use((_req, res) => res.status(404).type('text').send('Not found'));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return fail(res, 400, 'bad_json', 'Invalid JSON.');
    if (err.type === 'entity.too.large') return fail(res, 413, 'too_large', 'Request too large.');
    console.error(err);
    fail(res, 500, 'server_error', 'Something went wrong on our side.');
  });
  return app;
}
