import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';

let server, base, clock = 1_800_000_000_000;
const OPEN = clock + 5 * 86_400_000;

before(async () => {
  const app = createApp({ db: openDb(':memory:'), now: () => clock, rateLimits: { create: 1000, message: 1000, read: 1000 } });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const call = (path, { method = 'GET', body, headers = {} } = {}) =>
  fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });

async function newCapsule(openAt = OPEN) {
  const r = await call('/api/capsules', { method: 'POST', body: { owner: 'Laura', openAt } });
  assert.equal(r.status, 201);
  return r.json();
}

test('crea una cápsula con código de 6 caracteres y token', async () => {
  const c = await newCapsule();
  assert.match(c.code, /^[A-Z2-9]{6}$/);
  assert.ok(c.ownerToken.length >= 32);
});

test('rechaza datos inválidos al crear', async () => {
  for (const body of [{ owner: '', openAt: OPEN }, { owner: 'X', openAt: 'mañana' }, { owner: 'X', openAt: clock - 1000 }, { owner: 'X', openAt: clock + 9e12 }, { owner: 'x'.repeat(41), openAt: OPEN }]) {
    const r = await call('/api/capsules', { method: 'POST', body });
    assert.equal(r.status, 400, JSON.stringify(body));
  }
});

test('sellada: no devuelve el texto de los mensajes, solo conteo y nombres', async () => {
  const c = await newCapsule();
  await call(`/api/capsules/${c.code}/messages`, { method: 'POST', body: { name: 'Andrés', text: 'SECRETO-123', color: 'gold' } });
  const r = await call(`/api/capsules/${c.code}`);
  const text = await r.text();
  const j = JSON.parse(text);
  assert.equal(j.isOpen, false);
  assert.equal(j.messageCount, 1);
  assert.deepEqual(j.senders, ['Andrés']);
  assert.equal(j.messages, undefined);
  assert.ok(!text.includes('SECRETO-123'));
});

test('al llegar la fecha devuelve los mensajes y deja de aceptar nuevos', async () => {
  const c = await newCapsule(clock + 120_000);
  await call(`/api/capsules/${c.code}/messages`, { method: 'POST', body: { name: 'Caro', text: 'Feliz año\n\n\n\nnuevo', question: 'Mi deseo para ti', color: 'verde-falso' } });
  clock += 121_000;
  const j = await (await call(`/api/capsules/${c.code}`)).json();
  assert.equal(j.isOpen, true);
  assert.equal(j.messages.length, 1);
  assert.equal(j.messages[0].text, 'Feliz año\n\nnuevo');
  assert.equal(j.messages[0].color, 'red');
  const late = await call(`/api/capsules/${c.code}/messages`, { method: 'POST', body: { name: 'Tarde', text: 'hola' } });
  assert.equal(late.status, 409);
});

test('valida mensajes y códigos', async () => {
  const c = await newCapsule();
  const bad = [{ name: '', text: 'hola' }, { name: 'A', text: '   ' }, { name: 'A', text: 'x'.repeat(601) }, { name: 'A', text: 'hola', question: 'q'.repeat(81) }];
  for (const body of bad) assert.equal((await call(`/api/capsules/${c.code}/messages`, { method: 'POST', body })).status, 400);
  assert.equal((await call('/api/capsules/abc')).status, 400);
  assert.equal((await call('/api/capsules/AAAAAA')).status, 404);
  assert.equal((await call(`/api/capsules/${c.code.toLowerCase()}`)).status, 200);
});

test('solo la persona dueña puede borrar la cápsula o moderar', async () => {
  const c = await newCapsule();
  assert.equal((await call(`/api/capsules/${c.code}`, { method: 'DELETE' })).status, 403);
  assert.equal((await call(`/api/capsules/${c.code}`, { method: 'DELETE', headers: { 'x-owner-token': 'falso' } })).status, 403);
  assert.equal((await call(`/api/capsules/${c.code}/messages/1`, { method: 'DELETE', headers: { 'x-owner-token': c.ownerToken } })).status, 409);
  assert.equal((await call(`/api/capsules/${c.code}`, { method: 'DELETE', headers: { 'x-owner-token': c.ownerToken } })).status, 204);
  assert.equal((await call(`/api/capsules/${c.code}`)).status, 404);
});

test('moderación después de abrir', async () => {
  const c = await newCapsule(clock + 120_000);
  await call(`/api/capsules/${c.code}/messages`, { method: 'POST', body: { name: 'Spam', text: 'compra ya' } });
  clock += 121_000;
  const { messages } = await (await call(`/api/capsules/${c.code}`)).json();
  const del = await call(`/api/capsules/${c.code}/messages/${messages[0].id}`, { method: 'DELETE', headers: { 'x-owner-token': c.ownerToken } });
  assert.equal(del.status, 204);
  assert.equal((await (await call(`/api/capsules/${c.code}`)).json()).messages.length, 0);
});

test('JSON roto y rutas desconocidas', async () => {
  const r = await fetch(base + '/api/capsules', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{roto' });
  assert.equal(r.status, 400);
  assert.equal((await call('/api/nada')).status, 404);
});

test('cabeceras de seguridad', async () => {
  const r = await call('/api/health');
  assert.match(r.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal(r.headers.get('x-powered-by'), null);
});
