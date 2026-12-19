import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { COLORS, CODE_RE, LIMITS, newCode, newToken, hashToken, tokenMatches, cleanText } from './util.js';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

export function createApp({ db, now = () => Date.now(), trustProxy = false, rateLimits = {} } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ['https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
  }));
  app.use(express.json({ limit: '10kb' }));

  const limiter = (windowMs, max) => rateLimit({
    windowMs, max, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Demasiadas solicitudes. Intenta de nuevo en un momento.' },
  });
  const createLimit = limiter(60 * 60_000, rateLimits.create ?? 10);
  const messageLimit = limiter(10 * 60_000, rateLimits.message ?? 30);
  const readLimit = limiter(60_000, rateLimits.read ?? 120);

  const q = {
    capsule: db.prepare('SELECT * FROM capsules WHERE code = ?'),
    insertCapsule: db.prepare('INSERT INTO capsules (code, owner, open_at, token_hash, created_at) VALUES (?, ?, ?, ?, ?)'),
    deleteCapsule: db.prepare('DELETE FROM capsules WHERE code = ?'),
    count: db.prepare('SELECT COUNT(*) AS n FROM messages WHERE code = ?'),
    senders: db.prepare('SELECT DISTINCT name FROM messages WHERE code = ? ORDER BY id LIMIT 60'),
    colors: db.prepare('SELECT color FROM messages WHERE code = ? ORDER BY id LIMIT 42'),
    messages: db.prepare('SELECT id, name, text, question, color, created_at FROM messages WHERE code = ? ORDER BY id'),
    insertMessage: db.prepare('INSERT INTO messages (code, name, text, question, color, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
    deleteMessage: db.prepare('DELETE FROM messages WHERE id = ? AND code = ?'),
  };

  const api = express.Router();

  api.get('/health', (_req, res) => res.json({ ok: true }));

  api.post('/capsules', createLimit, (req, res) => {
    const owner = cleanText(req.body?.owner, LIMITS.owner);
    const openAt = req.body?.openAt;
    if (!owner) return res.status(400).json({ error: 'Escribe tu nombre (máximo 40 caracteres).' });
    if (!Number.isSafeInteger(openAt)) return res.status(400).json({ error: 'Fecha de apertura inválida.' });
    const t = now();
    if (openAt < t + LIMITS.minLeadMs) return res.status(400).json({ error: 'La fecha de apertura debe estar en el futuro.' });
    if (openAt > t + LIMITS.maxLeadMs) return res.status(400).json({ error: 'La fecha de apertura es demasiado lejana.' });

    const token = newToken();
    for (let i = 0; i < 8; i++) {
      const code = newCode();
      try {
        q.insertCapsule.run(code, owner, openAt, hashToken(token), t);
        return res.status(201).json({ code, ownerToken: token, openAt, owner });
      } catch (e) {
        if (!/UNIQUE|constraint/i.test(String(e.message))) throw e;
      }
    }
    res.status(503).json({ error: 'No pudimos generar un código. Intenta otra vez.' });
  });

  const loadCapsule = (req, res, next) => {
    const code = String(req.params.code || '').toUpperCase();
    if (!CODE_RE.test(code)) return res.status(400).json({ error: 'Código inválido.' });
    const cap = q.capsule.get(code);
    if (!cap) return res.status(404).json({ error: 'No encontramos esa cápsula.' });
    req.cap = cap;
    req.isOpen = now() >= cap.open_at;
    next();
  };

  // Mientras la cápsula esté sellada, el servidor NO devuelve ni el texto ni los colores de los mensajes.
  api.get('/capsules/:code', readLimit, loadCapsule, (req, res) => {
    const { cap, isOpen } = req;
    const body = {
      code: cap.code, owner: cap.owner, openAt: cap.open_at, isOpen, serverNow: now(),
      messageCount: q.count.get(cap.code).n,
      senders: q.senders.all(cap.code).map((r) => r.name),
    };
    if (isOpen) {
      body.messages = q.messages.all(cap.code).map((m) => ({ id: m.id, name: m.name, text: m.text, question: m.question, color: m.color, createdAt: m.created_at }));
    } else {
      body.colors = q.colors.all(cap.code).map((r) => r.color);
    }
    res.set('Cache-Control', 'no-store').json(body);
  });

  api.post('/capsules/:code/messages', messageLimit, loadCapsule, (req, res) => {
    const { cap, isOpen } = req;
    if (isOpen) return res.status(409).json({ error: 'Esta cápsula ya se abrió y no recibe más mensajes.' });
    const name = cleanText(req.body?.name, LIMITS.name);
    const text = cleanText(req.body?.text, LIMITS.text, { multiline: true });
    const question = req.body?.question ? cleanText(req.body.question, LIMITS.question) : '';
    const color = COLORS.includes(req.body?.color) ? req.body.color : COLORS[0];
    if (!name) return res.status(400).json({ error: 'Escribe tu nombre (máximo 40 caracteres).' });
    if (!text) return res.status(400).json({ error: 'Escribe tu mensaje (máximo 600 caracteres).' });
    if (question === null) return res.status(400).json({ error: 'Pregunta inválida.' });
    if (q.count.get(cap.code).n >= LIMITS.maxMessages) return res.status(409).json({ error: 'Esta cápsula ya está llena.' });
    q.insertMessage.run(cap.code, name, text, question, color, now());
    res.status(201).json({ ok: true, messageCount: q.count.get(cap.code).n });
  });

  const requireOwner = (req, res, next) => {
    if (!tokenMatches(req.get('x-owner-token'), req.cap.token_hash)) return res.status(403).json({ error: 'Solo la persona dueña de la cápsula puede hacer esto.' });
    next();
  };

  api.delete('/capsules/:code', loadCapsule, requireOwner, (req, res) => {
    q.deleteCapsule.run(req.cap.code);
    res.status(204).end();
  });

  // La persona dueña puede quitar un mensaje inapropiado, pero solo después de abrir la cápsula (cuando ya pudo leerlo).
  api.delete('/capsules/:code/messages/:id', loadCapsule, requireOwner, (req, res) => {
    if (!req.isOpen) return res.status(409).json({ error: 'Podrás moderar mensajes cuando se abra la cápsula.' });
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Mensaje inválido.' });
    const r = q.deleteMessage.run(id, req.cap.code);
    if (!r.changes) return res.status(404).json({ error: 'No encontramos ese mensaje.' });
    res.status(204).end();
  });

  api.use((_req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));
  app.use('/api', api);

  app.use(express.static(PUBLIC, { index: 'index.html', maxAge: '1h' }));
  const page = (_req, res) => res.sendFile(join(PUBLIC, 'index.html'));
  app.get(['/c/:code', '/demo'], page);

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'El mensaje es demasiado grande.' });
    console.error(err);
    res.status(500).json({ error: 'Algo salió mal de nuestro lado.' });
  });

  return app;
}
