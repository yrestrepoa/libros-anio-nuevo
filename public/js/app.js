import { D, t, hasKey, initLang, setLang, getLang, applyStatic } from './i18n.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const LANGS = ['es', 'en', 'fr', 'pt', 'it', 'de', 'other'];
const GENRES = ['fiction', 'nonfiction', 'poetry', 'kids', 'comics', 'science', 'history', 'biography', 'other'];
const PALETTE = ['#a3262a', '#1f6f54', '#c9953c', '#2f4b7c', '#7b3f61', '#d2691e', '#3d5a40', '#8b2e2e', '#4a3b6b', '#b5651d'];
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };

async function api(path, { method = 'GET', body, token } = {}) {
  let r;
  try {
    r = await fetch('/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { 'x-owner-token': token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { const e = new Error('network'); e.code = 'network'; throw e; }
  const j = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.message || 'error'); e.code = j.error; throw e; }
  return j;
}
const errMsg = (e) => (hasKey('err.' + e.code) ? t('err.' + e.code) : t('err.generic'));
const show = (el, msg) => { el.textContent = msg; el.hidden = !msg; };
const fmtDate = (ms) => new Intl.DateTimeFormat(getLang(), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(ms);
const opt = (v, label) => { const o = document.createElement('option'); o.value = v; o.textContent = label; return o; };

let state = null;          // estado de la estantería actual
let timers = [];
const clearTimers = () => { timers.forEach(clearInterval); timers = []; };

/* ---------- Estantería 3D ---------- */
function buildShelf(items, onPick) {
  const el = $('shelfEl');
  el.replaceChildren();
  const per = Math.max(4, Math.floor(((el.clientWidth || 320) - 40) / 62));
  const rows = Math.max(2, Math.ceil(items.length / per));
  let i = 0;
  for (let r = 0; r < rows; r++) {
    const row = document.createElement('div'); row.className = 'row';
    const books = document.createElement('div'); books.className = 'books';
    for (const it of items.slice(r * per, (r + 1) * per)) {
      const h = hash(it.title || String(it.id));
      const b = document.createElement('button'); b.type = 'button'; b.className = 'book' + (it.sealed ? ' sealed' : '');
      b.style.height = 120 + (h % 70) + 'px';
      b.style.width = 34 + ((h >> 3) % 22) + 'px';
      b.style.setProperty('--i', String(i++));
      if (!it.sealed) b.style.background = PALETTE[h % PALETTE.length];
      const s = document.createElement('span'); s.className = 'st' + (it.sealed ? ' q' : '');
      s.textContent = it.sealed ? '?' : it.title;
      b.append(s);
      if (it.sealed) { b.tabIndex = -1; b.setAttribute('aria-label', '?'); } else { b.setAttribute('aria-label', it.title + ' — ' + it.author); b.addEventListener('click', () => onPick(it)); }
      books.append(b);
    }
    const plank = document.createElement('div'); plank.className = 'plank';
    row.append(books, plank); el.append(row);
  }
}
let lastWidth = 0;
window.addEventListener('resize', () => { if (state && $('shelfScene').hidden === false && $('shelfEl').clientWidth !== lastWidth) renderBooks(); });
const scene = $('shelfScene');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  scene.addEventListener('pointermove', (e) => {
    const r = scene.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    $('shelfEl').style.transform = `rotateY(${(x * 8).toFixed(2)}deg) rotateX(${(-y * 4).toFixed(2)}deg)`;
  });
  scene.addEventListener('pointerleave', () => { $('shelfEl').style.transform = ''; });
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#a3262a', '#c9953c', '#f7f0e0', '#2f9e6e'];
  for (let i = 0; i < 40; i++) {
    const c = document.createElement('i'); c.className = 'confetti';
    c.style.left = Math.random() * 100 + 'vw'; c.style.background = cols[i % 4];
    c.style.animationDelay = Math.random() * 0.6 + 's'; c.style.animationDuration = 1.6 + Math.random() * 1.4 + 's';
    document.body.append(c); setTimeout(() => c.remove(), 3500);
  }
}

/* ---------- Diálogo de libro ---------- */
function openBook(b, picked = false) {
  $('dMeta').textContent = t('meta', { lang: t('lang.' + b.lang), genre: t('g.' + b.genre) });
  $('dTitle').textContent = b.title;
  $('dAuthor').textContent = b.author;
  $('dReason').textContent = b.reason ? '“' + b.reason + '”' : '';
  $('dReason').hidden = !b.reason;
  const g = $('dGift'); g.textContent = b.gift ? t('d.gift') + ' ' : ''; g.hidden = !b.gift;
  const by = document.createElement('span'); by.textContent = t('d.by', { name: b.name }); by.style.display = 'block'; by.style.color = '#6b5a4c'; by.style.fontWeight = '500';
  g.replaceChildren(...(b.gift ? [document.createTextNode(t('d.gift'))] : [])); g.hidden = false; g.append(by);
  const p = $('dPhone'); p.textContent = t('open.phone2'); p.hidden = !picked;
  const rm = $('dRemove'); rm.hidden = !state.isOwner; rm.textContent = t('d.remove');
  rm.onclick = async () => {
    try { await api(`/shelves/${state.code}/books/${b.id}`, { method: 'DELETE', token: state.token }); $('dlg').close(); state.books = state.books.filter((x) => x.id !== b.id); renderBooks(); } catch (e) { alert(errMsg(e)); }
  };
  $('dlg').showModal();
}
$('dClose').addEventListener('click', () => $('dlg').close());
$('dlg').addEventListener('click', (e) => { if (e.target === $('dlg')) $('dlg').close(); });

/* ---------- Render de la estantería abierta ---------- */
let filter = 'all';
function renderBooks() {
  const all = state.books;
  const list = filter === 'all' ? all : all.filter((b) => b.genre === filter);
  lastWidth = $('shelfEl').clientWidth;
  buildShelf(list, (b) => openBook(b));
  const chips = $('chips'); chips.replaceChildren();
  const present = [...new Set(all.map((b) => b.genre))];
  if (present.length > 1) for (const g of ['all', ...present]) {
    const c = document.createElement('button'); c.type = 'button'; c.className = 'chip'; c.setAttribute('aria-pressed', String(g === filter));
    c.textContent = g === 'all' ? t('open.all') : t('g.' + g);
    c.addEventListener('click', () => { filter = g; renderBooks(); });
    chips.append(c);
  }
  $('pickBtn').onclick = () => { const l = list.length ? list : all; if (l.length) openBook(l[Math.floor(Math.random() * l.length)], true); };
  $('dlBtn').onclick = () => {
    const lines = [`${t('txt.head')} — ${state.owner}`, ''];
    for (const b of all) lines.push(`• ${b.title} ${t('txt.by')} ${b.author} (${t('lang.' + b.lang)}, ${t('g.' + b.genre)}) — ${t('txt.rec')} ${b.name}${b.reason ? ': ' + b.reason : ''}`);
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'estanteria.txt'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
}

function showOpen() {
  $('gift').hidden = true;
  $('shelfHead').hidden = false; $('countdown').hidden = true;
  $('shelfEyebrow').textContent = t('ctx.eyebrow.open');
  $('shelfTitle').textContent = t('ctx.title', { owner: state.owner });
  const k = new Set(state.books.map((b) => b.name)).size;
  $('shelfLead').textContent = state.books.length ? t('ctx.open.lead', { n: state.books.length, k }) : t('ctx.open.empty');
  $('shelfScene').hidden = false; $('openTools').hidden = !state.books.length;
  $('bookForm').hidden = true; $('ownerBox').hidden = !state.isOwner;
  renderBooks();
}

/* ---------- Estado sellado ---------- */
function showSealed() {
  $('shelfHead').hidden = false; $('gift').hidden = true; $('openTools').hidden = true;
  $('shelfEyebrow').textContent = t('ctx.sealed', { date: fmtDate(state.openAt) }) + ' · ' + t('ctx.tz');
  const owner = state.isOwner;
  $('shelfTitle').textContent = owner ? t('ctx.title', { owner: state.owner }) : t('ctx.guest.h', { owner: state.owner });
  $('shelfLead').textContent = owner ? t('ctx.owner.lead') : t('ctx.guest.lead');
  $('countdown').hidden = false;
  $('shelfScene').hidden = false;
  const sealed = Array.from({ length: state.count }, (_, i) => ({ id: i, title: '', author: '', sealed: true }));
  lastWidth = $('shelfEl').clientWidth; buildShelf(sealed, () => {});
  $('shelfNote').hidden = !state.count;
  $('shelfNote').textContent = state.count ? t('ctx.who', { n: state.count, names: state.contributors.join(', ') }) : '';
  $('bookForm').hidden = owner;
  $('ownerBox').hidden = !owner;
  if (owner) {
    const url = location.origin + '/e/' + state.code;
    $('shareUrl').value = url;
    $('who').textContent = state.count ? '' : t('ctx.none');
    drawQr(url);
  } else {
    $('bookH').textContent = t('ctx.guest.h', { owner: state.owner });
    if (!$('bName').value) $('bName').value = store.get('me', '');
  }
  tickCountdown();
  timers.push(setInterval(tickCountdown, 1000));
}
function drawQr(text) {
  const box = $('qr'); box.replaceChildren();
  if (typeof qrcode !== 'function') return;
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${n} ${n}`); svg.setAttribute('shape-rendering', 'crispEdges');
  const path = document.createElementNS(NS, 'path'); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  path.setAttribute('d', d); path.setAttribute('fill', '#2a1c14'); svg.append(path); box.append(svg);
}
let polling = false;
function tickCountdown() {
  const left = state.openAt - (Date.now() + state.skew);
  if (left <= 0) {
    if (polling) return; polling = true;
    const poll = async () => {
      try { const j = await api('/shelves/' + state.code, { token: state.token }); if (j.isOpen) { clearTimers(); Object.assign(state, j, { token: state.token }); polling = false; gate(true); return; } } catch {}
      setTimeout(poll, 2000);
    };
    poll(); return;
  }
  const s = Math.floor(left / 1000);
  const parts = [[Math.floor(s / 86400), 'cd.d'], [Math.floor(s / 3600) % 24, 'cd.h'], [Math.floor(s / 60) % 60, 'cd.m'], [s % 60, 'cd.s']];
  const cd = $('countdown'); cd.replaceChildren();
  for (const [v, k] of parts) { const d = document.createElement('div'); const b = document.createElement('b'); b.textContent = String(v).padStart(2, '0'); const sp = document.createElement('span'); sp.textContent = t(k); d.append(b, sp); cd.append(d); }
}

// La dueña ve primero el regalo cerrado; luego se abre con confeti.
function gate(justOpened = false) {
  const flag = 'opened:' + state.code;
  if (state.isOwner && !store.get(flag, false)) {
    $('shelfHead').hidden = true; $('shelfScene').hidden = true; $('ownerBox').hidden = true; $('bookForm').hidden = true; $('openTools').hidden = true; $('shelfNote').hidden = true;
    $('gift').hidden = false;
    $('giftBtn').onclick = () => { $('giftBtn').classList.add('opened'); confetti(); store.set(flag, true); setTimeout(showOpen, 900); };
  } else { if (justOpened) confetti(); $('shelfNote').hidden = true; showOpen(); }
}

/* ---------- Rutas ---------- */
async function loadShelf(code) {
  $('home').hidden = true; $('shelf').hidden = false;
  const tokens = store.get('shelves', []);
  const mine = tokens.find((s) => s.code === code);
  const h = location.hash.match(/k=([a-f0-9]+)/);
  let token = mine?.token;
  if (h) { token = h[1]; history.replaceState(null, '', location.pathname); }
  try {
    const t0 = Date.now();
    const j = await api('/shelves/' + code, { token });
    state = { ...j, token: j.isOwner ? token : undefined, skew: j.serverNow - Date.now() + (Date.now() - t0) / 2 };
    if (j.isOwner && !mine) store.set('shelves', [{ code, owner: j.owner, token, openAt: j.openAt }, ...tokens]);
  } catch (e) { show($('loadErr'), errMsg(e)); return; }
  show($('loadErr'), '');
  fillSelects();
  state.isOpen ? gate() : showSealed();
}
function fillSelects() {
  for (const [id, keys, pre] of [['bLang', LANGS, 'lang.'], ['bGenre', GENRES, 'g.']]) {
    const sel = $(id), cur = sel.value; sel.replaceChildren(...keys.map((k) => opt(k, t(pre + k)))); if (cur) sel.value = cur;
  }
  if (!$('bLang').value || $('bLang').value === 'es') $('bLang').value = getLang();
}

function renderHome() {
  $('home').hidden = false; $('shelf').hidden = true;
  $('ownerName').value ||= store.get('me', '');
  const list = store.get('shelves', []);
  $('mine').hidden = !list.length;
  $('mineList').replaceChildren(...list.map((s) => { const li = document.createElement('li'); const a = document.createElement('a'); a.href = '/e/' + s.code; a.textContent = `${s.owner} · ${fmtDate(s.openAt)}`; li.append(a); return li; }));
}

$('nameForm').addEventListener('submit', (ev) => { ev.preventDefault(); $('nameForm').hidden = true; $('createForm').hidden = false; $('createForm').querySelector('input:checked')?.focus(); });
$('backBtn').addEventListener('click', () => { $('createForm').hidden = true; $('nameForm').hidden = false; $('ownerName').focus(); });
$('createForm').addEventListener('submit', async (ev) => {
  ev.preventDefault(); show($('createErr'), '');
  const owner = $('ownerName').value.trim();
  try {
    const when = new FormData($('createForm')).get('when');
    const r = await api('/shelves', { method: 'POST', body: { owner, when, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
    store.set('me', owner);
    store.set('shelves', [{ code: r.code, owner, token: r.ownerToken, openAt: r.openAt }, ...store.get('shelves', [])]);
    location.assign('/e/' + r.code);
  } catch (e) { show($('createErr'), errMsg(e)); }
});

$('bookForm').addEventListener('submit', async (ev) => {
  ev.preventDefault(); show($('bookErr'), ''); $('thanks').hidden = true;
  const name = $('bName').value.trim();
  try {
    await api(`/shelves/${state.code}/books`, { method: 'POST', body: { name, title: $('bTitle').value, author: $('bAuthor').value, lang: $('bLang').value, genre: $('bGenre').value, reason: $('bReason').value, gift: $('bGift').checked } });
    store.set('me', name);
    for (const id of ['bTitle', 'bAuthor', 'bReason']) $(id).value = ''; $('bGift').checked = false;
    $('thanks').textContent = t('thanks', { owner: state.owner }); $('thanks').hidden = false;
    const j = await api('/shelves/' + state.code); state.count = j.count; state.contributors = j.contributors;
    lastWidth = $('shelfEl').clientWidth; buildShelf(Array.from({ length: j.count }, (_, i) => ({ id: i, title: '', author: '', sealed: true })), () => {});
    $('shelfNote').hidden = false; $('shelfNote').textContent = t('ctx.who', { n: j.count, names: j.contributors.join(', ') });
  } catch (e) { show($('bookErr'), errMsg(e)); }
});

$('copyBtn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('shareUrl').value); } catch { $('shareUrl').select(); document.execCommand?.('copy'); }
  $('copyBtn').textContent = t('o.copied'); setTimeout(() => { $('copyBtn').textContent = t('o.copy'); }, 1500);
});
$('delBtn').addEventListener('click', async () => {
  if (!confirm(t('o.confirm'))) return;
  try {
    await api('/shelves/' + state.code, { method: 'DELETE', token: state.token });
    store.set('shelves', store.get('shelves', []).filter((s) => s.code !== state.code)); location.assign('/');
  } catch (e) { alert(errMsg(e)); }
});

$('langBtn').addEventListener('click', () => {
  setLang(getLang() === 'es' ? 'en' : 'es'); applyStatic(); fillSelects();
  if (!state) return renderHome();
  clearTimers(); polling = false;
  state.isOpen ? (state.isOwner && !store.get('opened:' + state.code, false) ? gate() : showOpen()) : showSealed();
});

initLang(); applyStatic();
const m = location.pathname.match(/^\/e\/([A-Za-z0-9]{6})$/);
m ? loadShelf(m[1].toUpperCase()) : renderHome();
