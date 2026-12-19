import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { openDb, purgeExpired } from '../src/db.js';
import { nextOpening } from '../src/util.js';

let server, base, db;
let clock = Date.UTC(2026, 11, 18, 19, 0, 0); // 18 dic 2026, 19:00 UTC

before(async () => {
  db = openDb(':memory:');
  const app = createApp({ db, now: () => clock, maxBooks: 5, rateLimits: { create: 1000, book: 1000, read: 1000 } });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const call = (path, { method = 'GET', body, headers = {} } = {}) =>
  fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });

const BOOK = { name: 'Andrés', title: 'Cien años de soledad', author: 'Gabriel García Márquez', lang: 'es', genre: 'fiction', reason: 'Me recordó a ti', gift: true };
async function newShelf(when = 'newyear') {
  const r = await call('/api/shelves', { method: 'POST', body: { owner: 'Laura', when, tz: 'America/Bogota' } });
  assert.equal(r.status, 201);
  return r.json();
}
const addBook = (code, over = {}) => call(`/api/shelves/${code}/books`, { method: 'POST', body: { ...BOOK, ...over } });

test('la persona elige cuándo se abre: 24, 31 o Reyes, a las 00:00 de su zona', async () => {
  assert.equal((await newShelf('christmas')).openAt, Date.UTC(2026, 11, 25, 5));
  assert.equal((await newShelf('newyear')).openAt, Date.UTC(2027, 0, 1, 5));
  assert.equal((await newShelf('kings')).openAt, Date.UTC(2027, 0, 6, 5));
  assert.equal(nextOpening(clock, 'Asia/Tokyo', 'newyear'), Date.UTC(2026, 11, 31, 15));
  assert.equal(nextOpening(Date.UTC(2026, 11, 26, 12), 'America/Bogota', 'christmas'), Date.UTC(2027, 11, 25, 5)); // ya pasó: año siguiente
});

test('validación al crear la estantería', async () => {
  for (const body of [{ owner: '', when: 'newyear' }, { owner: 'L', when: 'hoy' }, { owner: 'L', when: 'kings', tz: 'Marte/Fobos' }, { owner: 'x'.repeat(41), when: 'kings' }]) {
    assert.equal((await call('/api/shelves', { method: 'POST', body })).status, 400, JSON.stringify(body));
  }
});

test('sellada: nadie ve los libros, ni siquiera la dueña; sí cuántos y quién los dejó', async () => {
  const s = await newShelf();
  assert.equal((await addBook(s.code, { title: 'LIBRO-SECRETO', reason: 'MOTIVO-SECRETO' })).status, 201);
  assert.equal((await addBook(s.code, { name: 'Caro', title: 'Otro-Secreto' })).status, 201);
  for (const headers of [{}, { 'x-owner-token': s.ownerToken }]) {
    const text = await (await call(`/api/shelves/${s.code}`, { headers })).text();
    assert.ok(!text.includes('LIBRO-SECRETO') && !text.includes('MOTIVO-SECRETO') && !text.includes('Otro-Secreto'));
    const j = JSON.parse(text);
    assert.equal(j.isOpen, false); assert.equal(j.count, 2); assert.deepEqual(j.contributors, ['Andrés', 'Caro']); assert.equal(j.books, undefined);
  }
  assert.equal((await (await call(`/api/shelves/${s.code}`, { headers: { 'x-owner-token': s.ownerToken } })).json()).isOwner, true);
  assert.equal((await (await call(`/api/shelves/${s.code}`)).json()).isOwner, false);
});

test('validación de libros', async () => {
  const s = await newShelf();
  const bad = [{ name: '' }, { title: ' ' }, { author: '' }, { lang: 'klingon' }, { genre: 'otro' }, { reason: 'x'.repeat(201) }, { title: 'x'.repeat(121) }];
  for (const over of bad) assert.equal((await addBook(s.code, over)).status, 400, JSON.stringify(over));
  assert.equal((await addBook(s.code, { reason: undefined, gift: undefined })).status, 201);
});

test('al abrir, todos ven la estantería y se cierran las recomendaciones', async () => {
  const s = await newShelf('christmas');
  await addBook(s.code); await addBook(s.code, { name: 'Sofi', title: 'Ficciones', author: 'Borges', lang: 'es', genre: 'fiction', gift: false });
  clock = s.openAt + 1000;
  const j = await (await call(`/api/shelves/${s.code}`)).json();
  assert.equal(j.isOpen, true); assert.equal(j.books.length, 2);
  assert.deepEqual(j.books[0], { id: j.books[0].id, name: 'Andrés', title: 'Cien años de soledad', author: 'Gabriel García Márquez', lang: 'es', genre: 'fiction', reason: 'Me recordó a ti', gift: true });
  assert.equal((await addBook(s.code)).status, 409);
  clock = Date.UTC(2026, 11, 18, 19, 0, 0);
});

test('la estantería se llena hasta su límite', async () => {
  const s = await newShelf();
  for (let i = 0; i < 5; i++) assert.equal((await addBook(s.code)).status, 201);
  assert.equal((await addBook(s.code)).status, 409);
});

test('solo la dueña borra la estantería o quita libros (y esto último, después de abrir)', async () => {
  const s = await newShelf('christmas');
  await addBook(s.code);
  const own = { 'x-owner-token': s.ownerToken };
  assert.equal((await call(`/api/shelves/${s.code}`, { method: 'DELETE' })).status, 403);
  assert.equal((await call(`/api/shelves/${s.code}/books/1`, { method: 'DELETE', headers: own })).status, 409);
  clock = s.openAt + 1000;
  const { books } = await (await call(`/api/shelves/${s.code}`)).json();
  assert.equal((await call(`/api/shelves/${s.code}/books/${books[0].id}`, { method: 'DELETE' })).status, 403);
  assert.equal((await call(`/api/shelves/${s.code}/books/${books[0].id}`, { method: 'DELETE', headers: own })).status, 204);
  assert.equal((await call(`/api/shelves/${s.code}/books/${books[0].id}`, { method: 'DELETE', headers: own })).status, 404);
  assert.equal((await call(`/api/shelves/${s.code}`, { method: 'DELETE', headers: own })).status, 204);
  assert.equal((await call(`/api/shelves/${s.code}`)).status, 404);
  clock = Date.UTC(2026, 11, 18, 19, 0, 0);
});

test('códigos inválidos, JSON roto y rutas desconocidas', async () => {
  assert.equal((await call('/api/shelves/abc')).status, 400);
  assert.equal((await call('/api/shelves/AAAAAA')).status, 404);
  assert.equal((await fetch(base + '/api/shelves', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{roto' })).status, 400);
  assert.equal((await call('/api/nada')).status, 404);
});

test('se borra sola (con sus libros) después del plazo', async () => {
  const s = await newShelf(); await addBook(s.code);
  const exists = () => !!db.prepare('SELECT 1 FROM shelves WHERE code = ?').get(s.code);
  purgeExpired(db, s.openAt + 89 * 86_400_000, 90);
  assert.equal(exists(), true);
  purgeExpired(db, s.openAt + 91 * 86_400_000, 90);
  assert.equal(exists(), false);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM books WHERE shelf = ?').get(s.code).n, 0);
});

test('el HTML en un título se guarda como texto', async () => {
  const s = await newShelf('christmas');
  await addBook(s.code, { title: '<img src=x onerror=alert(1)>' });
  clock = s.openAt + 1000;
  assert.equal((await (await call(`/api/shelves/${s.code}`)).json()).books[0].title, '<img src=x onerror=alert(1)>');
  clock = Date.UTC(2026, 11, 18, 19, 0, 0);
});

test('cabeceras de seguridad', async () => {
  const r = await call('/api/health');
  assert.match(r.headers.get('content-security-policy'), /script-src 'self'/);
  assert.match(r.headers.get('content-security-policy'), /font-src 'self'/);
  assert.equal(r.headers.get('x-powered-by'), null);
});
