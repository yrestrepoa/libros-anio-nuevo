const $ = (id) => document.getElementById(id);
const COLORS = ['red', 'gold', 'cream', 'green', 'pink'];
const COLOR_NAMES = { red: 'rojo', gold: 'dorado', cream: 'crema', green: 'verde', pink: 'rosa' };
const QUESTIONS = [
  { day: 26, text: 'Tu mejor momento conmigo este año' },
  { day: 27, text: 'Algo que aprendiste en 2026' },
  { day: 28, text: 'Una predicción para mí en 2027' },
  { day: 29, text: 'La canción de nuestro año' },
  { day: 30, text: 'Algo que nunca te dije' },
  { day: 31, text: 'Mi deseo para ti en 2027' },
];
const STOP = new Set('para como pero este esta esto todo todos todas muchas mucho porque cuando donde sobre entre desde hasta tiene tienes tener eres siempre nunca algo años año quiero quieres hacer sido sigue sigas ahora cada otra otro aunque solo también tambien tanto estos estas contigo conmigo nuestro nuestra fueron fuiste puedes será sera mucha poco gracias'.split(' '));
const SAMPLE = [
  ['Andrés', 'Tu mejor momento conmigo este año', 'El viaje a la costa cuando se nos pinchó la llanta y terminamos bailando en la estación de servicio. Nunca me había reído tanto.', 'red'],
  ['Mamá', 'Mi deseo para ti en 2027', 'Que sigas siendo así de valiente. Estoy muy orgullosa de ti, hija.', 'cream'],
  ['Caro', 'Una predicción para mí en 2027', 'Vas a lanzar tu proyecto y te va a ir increíble. Guarda este mensaje para cuando pase.', 'pink'],
  ['Julián', 'La canción de nuestro año', 'Esa que pusimos mil veces en el carro. Ya sabes cuál.', 'green'],
  ['Sofi', 'Algo que nunca te dije', 'Cuando me cambié de trabajo, tu mensaje de ese lunes me salvó la semana. Gracias de verdad.', 'gold'],
  ['Tío Hernán', 'Mi deseo para ti en 2027', 'Salud, viajes y más asados en familia. Feliz año.', 'pink'],
].map(([name, question, text, color], id) => ({ id, name, question, text, color }));

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
};
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fmtDate = (ms, o = { day: 'numeric', month: 'long', year: 'numeric' }) => new Date(ms).toLocaleDateString('es', o);

async function api(path, { method = 'GET', body, token } = {}) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { 'x-owner-token': token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new Error('Sin conexión. Revisa tu internet e intenta otra vez.'); }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'Algo salió mal.'); e.status = res.status; throw e; }
  return data;
}

/* ---------- Dibujos ---------- */
function drawLights() {
  const svg = $('lights'), w = svg.clientWidth || 800, n = Math.max(8, Math.round(w / 48)), step = w / n;
  let path = '', bulbs = '';
  for (let i = 0; i <= n; i++) {
    const x = Math.round(i * step);
    path += i ? ` Q${Math.round(x - step / 2)} 18 ${x} 4` : `M${x} 4`;
    if (i < n) {
      const bx = Math.round(x + step / 2);
      bulbs += `<rect x="${bx - 2}" y="9" width="4" height="4" fill="#0b2a1f"/><circle class="l${i % 4} d${i % 3}" cx="${bx}" cy="17" r="5"/>`;
    }
  }
  svg.innerHTML = `<path d="${path}" fill="none" stroke="#0b2a1f" stroke-width="2"/>${bulbs}`;
}
new ResizeObserver(drawLights).observe($('lights'));

function drawJar(svg, colors, emptyLabel) {
  const n = Math.min(colors.length, 42);
  let env = '';
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / 6), c = i % 6, x = 92 + c * 36 + (r % 2 ? 18 : 0) - (c === 5 && r % 2 ? 36 : 0), y = 388 - r * 34, rot = ((i * 37) % 22) - 11;
    const color = COLORS.includes(colors[i]) ? colors[i] : COLORS[i % 5];
    env += `<g transform="translate(${x} ${y}) rotate(${rot})" class="e-${color}"><rect class="env" x="-17" y="-12" width="34" height="24" rx="3"/><path d="M-17 -12 L0 2 L17 -12" fill="none" stroke="#123b2c" stroke-opacity=".35" stroke-width="1.5"/></g>`;
  }
  const dots = (cx, cy, fill) => Array.from({ length: 12 }, (_, k) => { const a = (k / 12) * Math.PI * 2; return `<circle cx="${(cx + Math.cos(a) * 26).toFixed(1)}" cy="${(cy + Math.sin(a) * 26).toFixed(1)}" r="3" fill="${fill}" class="d${k % 3}"/>`; }).join('');
  svg.innerHTML = `<g class="burst">${dots(58, 70, '#fffaf2')}${dots(340, 52, '#f2d27a')}${dots(320, 150, '#fffaf2')}</g>
  <rect x="150" y="70" width="100" height="34" rx="8" fill="#d7263d"/><rect x="140" y="98" width="120" height="16" rx="6" fill="#a51b2e"/>
  <path d="M200 70 C170 40 150 50 160 68 C168 80 190 74 200 70 C210 74 232 80 240 68 C250 50 230 40 200 70Z" fill="#f2d27a"/><circle cx="200" cy="70" r="7" fill="#e0b84f"/>
  <path d="M118 112 q-22 -16 -38 -4 q14 4 16 18 q10 -10 22 -14z M118 112 q-6 -26 -26 -30 q6 12 -2 24 q14 -2 28 6z" fill="#2f8a5b"/><circle cx="122" cy="110" r="5" fill="#d7263d"/><circle cx="130" cy="116" r="5" fill="#d7263d"/>
  <path d="M120 120 Q70 140 70 200 L70 400 Q70 440 110 440 L290 440 Q330 440 330 400 L330 200 Q330 140 280 120 Z" fill="rgba(255,250,242,.08)" stroke="#d6e6dc" stroke-width="4"/>${env}
  <path d="M96 170 Q92 260 98 360" stroke="#fff" stroke-opacity=".35" stroke-width="8" fill="none" stroke-linecap="round"/>
  ${n ? '' : `<text x="200" y="300" text-anchor="middle" fill="#d6e6dc" font-size="18" font-family="Montserrat,sans-serif">${emptyLabel}</text>`}`;
}

/* ---------- Enrutado ---------- */
let current = null; // { cap, demo, preview, token }
let tick = null, poll = null;

function stop() { clearInterval(tick); clearInterval(poll); tick = poll = null; current = null; }
function go(path, replace = false) { history[replace ? 'replaceState' : 'pushState'](null, '', path); route(); }

function route() {
  stop();
  if (!$('msgName').value) $('msgName').value = store.get('me', '');
  const p = location.pathname;
  const m = p.match(/^\/c\/([A-Za-z0-9]{6})\/?$/);
  if (p === '/demo') return openDemo();
  if (m) return openCapsule(m[1].toUpperCase());
  showHome();
}

function show(view) {
  $('home').hidden = view !== 'home';
  $('capsule').hidden = view !== 'capsule';
  window.scrollTo(0, 0);
}

/* ---------- Inicio ---------- */
function nextNewYear(yearsAhead = 0) {
  const now = new Date();
  return new Date(now.getFullYear() + 1 + yearsAhead, 0, 1, 0, 0, 0).getTime();
}
function showHome() {
  document.title = 'Cápsula de Año Nuevo';
  show('home');
  $('optNy').textContent = fmtDate(nextNewYear(), { day: 'numeric', month: 'short', year: 'numeric' }) + ', 00:00';
  $('optYear').textContent = fmtDate(nextNewYear(1), { day: 'numeric', month: 'short', year: 'numeric' }) + ', 00:00';
  drawJar($('heroJar'), Array.from({ length: 23 }, (_, i) => COLORS[(i * 3) % 5]), '');
  const mine = Object.entries(store.get('capsulas', {}));
  $('mineBox').hidden = !mine.length;
  $('mineList').replaceChildren(...mine.map(([code]) => { const a = el('a', 'chip', code); a.href = '/c/' + code; a.addEventListener('click', link); return a; }));
}
function link(e) { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(new URL(e.currentTarget.href).pathname); }

$('createForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const owner = $('ownerName').value.trim(), status = $('createStatus');
  status.className = 'status';
  if (!owner) { status.textContent = 'Escribe tu nombre para crear la cápsula.'; status.classList.add('err'); $('ownerName').focus(); return; }
  const when = document.querySelector('input[name=when]:checked').value;
  $('createBtn').disabled = true; status.textContent = 'Creando…';
  try {
    const c = await api('/capsules', { method: 'POST', body: { owner, openAt: nextNewYear(when === 'year' ? 1 : 0) } });
    store.set('capsulas', { ...store.get('capsulas', {}), [c.code]: c.ownerToken });
    store.set('me', owner);
    $('ownerName').value = ''; status.textContent = '';
    go('/c/' + c.code);
  } catch (err) { status.textContent = err.message; status.classList.add('err'); }
  $('createBtn').disabled = false;
});
$('codeForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = $('codeIn').value.trim().toUpperCase(), s = $('codeStatus');
  if (!/^[A-Z2-9]{6}$/.test(code)) { s.textContent = 'El código tiene 6 letras y números.'; s.className = 'status err'; return; }
  s.textContent = ''; go('/c/' + code);
});
$('demoBtn').addEventListener('click', () => go('/demo'));
$('backLink').addEventListener('click', link);

/* ---------- Cápsula ---------- */
function setState(title, text) {
  const box = $('capState');
  box.replaceChildren(el('h2', null, title), el('p', 'lead', text));
  box.hidden = false; $('sealed').hidden = true; $('opened').hidden = true;
}

async function openCapsule(code) {
  show('capsule');
  $('capCode').textContent = 'Código ' + code;
  $('demoNote').hidden = true;
  setState('Abriendo cápsula…', 'Un momento.');
  try {
    const cap = await api('/capsules/' + code);
    current = { cap, demo: false, preview: false, token: store.get('capsulas', {})[code] || null, skew: cap.serverNow - Date.now() };
    render();
    poll = setInterval(refresh, 15000);
  } catch (err) {
    if (err.status === 404) setState('No encontramos esa cápsula', 'Revisa el código o crea una nueva.');
    else setState('No pudimos abrir la cápsula', err.message);
  }
}
async function refresh() {
  if (!current || current.demo || current.cap.isOpen) return;
  try {
    const cap = await api('/capsules/' + current.cap.code);
    current.cap = cap; current.skew = cap.serverNow - Date.now();
    render();
  } catch { /* se reintenta en el siguiente ciclo */ }
}
function openDemo() {
  show('capsule');
  $('capCode').textContent = '';
  const cap = { code: 'DEMO', owner: 'Laura', openAt: nextNewYear(), isOpen: false, messageCount: SAMPLE.length, senders: SAMPLE.map((m) => m.name), colors: SAMPLE.map((m) => m.color) };
  current = { cap, demo: true, preview: false, token: null, skew: 0, local: [...SAMPLE] };
  render();
}

const isOpen = () => current.preview || current.cap.isOpen;
function render() {
  if (!current) return;
  $('capState').hidden = true;
  const { cap } = current;
  document.title = `Cápsula de ${cap.owner}`;
  $('demoNote').hidden = !current.demo;
  if (isOpen()) return renderOpened();
  $('sealed').hidden = false; $('opened').hidden = true;
  $('capTitle').textContent = `La cápsula de ${cap.owner}`;
  const n = cap.messageCount;
  $('capSub').textContent = `Se abre el ${fmtDate(cap.openAt)} a medianoche. Lleva ${n} ${n === 1 ? 'mensaje sellado' : 'mensajes sellados'}.`;
  drawJar($('capJar'), cap.colors || [], 'Todavía vacía');
  $('senders').replaceChildren(...(cap.senders.length ? cap.senders.map((s) => el('span', null, s)) : [el('span', 'small', 'Sé la primera persona en escribir.')]));
  const owner = !!current.token;
  $('sharePanel').hidden = !(owner || current.demo);
  $('shareUrl').value = current.demo ? location.origin + '/demo' : `${location.origin}/c/${cap.code}`;
  startTick();
}

function startTick() {
  clearInterval(tick);
  const draw = () => {
    const ms = current.cap.openAt - (Date.now() + current.skew);
    if (ms <= 0 && !current.demo && !current.preview) { clearInterval(tick); return refresh(); }
    const s = Math.max(0, Math.floor(ms / 1000)), v = [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60];
    $('count').replaceChildren(...['días', 'horas', 'min', 'seg'].map((l, i) => { const d = el('div'); d.append(el('b', null, String(v[i]).padStart(2, '0')), el('span', null, l)); return d; }));
  };
  draw(); tick = setInterval(draw, 1000);
}

function topWord(msgs) {
  const c = new Map();
  for (const m of msgs) for (const w of m.text.toLowerCase().match(/\p{L}{4,}/gu) || []) if (!STOP.has(w)) c.set(w, (c.get(w) || 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
}
function renderOpened() {
  clearInterval(tick);
  $('sealed').hidden = true; $('opened').hidden = false;
  const { cap } = current;
  const msgs = current.preview || current.demo ? (current.local || SAMPLE) : cap.messages;
  const note = $('openNote');
  note.hidden = !(current.preview || current.demo);
  note.replaceChildren();
  if (current.preview) {
    note.append('Vista previa con mensajes de ejemplo. ');
    const b = el('button', 'ghost', 'Volver'); b.type = 'button';
    b.addEventListener('click', () => { current.preview = false; render(); });
    note.append(b);
  } else if (current.demo) note.textContent = 'Ejemplo con mensajes inventados.';

  const names = new Set(msgs.map((m) => m.name));
  const left = el('div'), stats = el('div', 'stats');
  left.append(el('p', 'small', `La cápsula de ${cap.owner}`), el('h2', 'display', 'Tu 2026 según tus amigos'), el('div', 'big', String(msgs.length)), el('p', null, `${msgs.length === 1 ? 'mensaje' : 'mensajes'} de ${names.size} ${names.size === 1 ? 'persona' : 'personas'}`));
  for (const [label, value] of [['La palabra de tu año', topWord(msgs)], ['Primera persona en escribirte', msgs[0]?.name || '—'], ['Se abrió', fmtDate(cap.openAt, { day: 'numeric', month: 'short', year: 'numeric' })]]) {
    const d = el('div'); d.append(el('span', 'small', label), el('b', null, value)); stats.append(d);
  }
  $('wrapped').replaceChildren(left, stats);

  const canMod = !!current.token && !current.preview && !current.demo;
  $('msgs').replaceChildren(...(msgs.length ? msgs.map((m, i) => {
    const a = el('article', 'msg c-' + (COLORS.includes(m.color) ? m.color : COLORS[i % 5]));
    a.style.animationDelay = Math.min(i, 20) * 0.12 + 's';
    if (m.question) a.append(el('div', 'qq', m.question));
    a.append(el('q', null, m.text), el('div', 'from', '— ' + m.name));
    if (canMod) {
      const rm = el('button', 'rm', 'Quitar'); rm.type = 'button'; rm.setAttribute('aria-label', 'Quitar mensaje de ' + m.name);
      rm.addEventListener('click', () => removeMessage(m.id));
      a.append(rm);
    }
    return a;
  }) : [el('p', 'lead', 'Nadie dejó mensajes esta vez.')]));
  $('ownerRow').hidden = !canMod;
}

async function removeMessage(id) {
  if (!confirm('¿Quitar este mensaje para siempre?')) return;
  try { await api(`/capsules/${current.cap.code}/messages/${id}`, { method: 'DELETE', token: current.token }); current.cap.messages = current.cap.messages.filter((m) => m.id !== id); renderOpened(); }
  catch (err) { alert(err.message); }
}
$('deleteBtn').addEventListener('click', async () => {
  if (!confirm('¿Eliminar esta cápsula y todos sus mensajes? No se puede deshacer.')) return;
  const code = current.cap.code;
  try {
    await api('/capsules/' + code, { method: 'DELETE', token: current.token });
    const all = store.get('capsulas', {}); delete all[code]; store.set('capsulas', all);
    go('/');
  } catch (err) { alert(err.message); }
});
$('previewBtn').addEventListener('click', () => { current.preview = true; current.local = SAMPLE; render(); window.scrollTo(0, 0); });

/* ---------- Formulario de mensaje ---------- */
let pickQ = null, pickC = COLORS[0];
function buildForm() {
  const now = new Date(), today = now.getMonth() === 11 ? QUESTIONS.find((q) => q.day === now.getDate()) : null;
  pickQ = today ? today.text : null;
  $('qday').textContent = today ? 'Pregunta del día: ' + today.text : 'Elige una pregunta o escribe libremente';
  $('chips').replaceChildren(...QUESTIONS.map((q) => { const b = el('button', 'chip', q.text); b.type = 'button'; b.dataset.q = q.text; b.setAttribute('aria-pressed', q.text === pickQ); return b; }));
  $('colors').replaceChildren(...COLORS.map((c) => { const b = el('button', 'sw c-' + c); b.type = 'button'; b.dataset.c = c; b.setAttribute('aria-label', 'Sobre ' + COLOR_NAMES[c]); b.setAttribute('aria-pressed', c === pickC); return b; }));
  $('msgName').value = store.get('me', '');
}
$('chips').addEventListener('click', (e) => {
  const b = e.target.closest('.chip'); if (!b) return;
  pickQ = b.getAttribute('aria-pressed') === 'true' ? null : b.dataset.q;
  document.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', x.dataset.q === pickQ));
});
$('colors').addEventListener('click', (e) => {
  const b = e.target.closest('.sw'); if (!b) return;
  pickC = b.dataset.c;
  document.querySelectorAll('.sw').forEach((x) => x.setAttribute('aria-pressed', x.dataset.c === pickC));
});
$('msgText').addEventListener('input', () => { $('charCount').textContent = `${[...$('msgText').value].length}/600`; });

$('msgForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('msgName').value.trim(), text = $('msgText').value.trim(), s = $('sentMsg');
  s.className = 'status';
  if (!name || !text) { s.textContent = 'Escribe tu nombre y tu mensaje.'; s.classList.add('err'); return; }
  store.set('me', name);
  $('sendBtn').disabled = true;
  try {
    if (current.demo) {
      current.local.push({ id: Date.now(), name, text, question: pickQ || '', color: pickC });
      current.cap.messageCount++; current.cap.senders = [...new Set([...current.cap.senders, name])]; current.cap.colors.push(pickC);
    } else {
      const r = await api(`/capsules/${current.cap.code}/messages`, { method: 'POST', body: { name, text, question: pickQ || '', color: pickC } });
      current.cap.messageCount = r.messageCount;
      current.cap.senders = [...new Set([...current.cap.senders, name])]; current.cap.colors = [...(current.cap.colors || []), pickC];
    }
    $('msgText').value = ''; $('charCount').textContent = '0/600';
    s.textContent = 'Listo, tu mensaje quedó sellado hasta la medianoche.'; s.classList.add('ok');
    render();
  } catch (err) {
    s.textContent = err.message; s.classList.add('err');
    if (err.status === 409) refresh();
  }
  $('sendBtn').disabled = false;
});

$('shareBtn').addEventListener('click', async () => {
  const url = $('shareUrl').value, c = $('copied');
  const text = `Estoy armando mi cápsula del tiempo de 2026. Déjame un mensaje sellado: lo leeré cuando empiece el año.`;
  try {
    if (navigator.share) await navigator.share({ title: 'Mi cápsula de Año Nuevo', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); c.textContent = 'Enlace copiado'; }
  } catch (err) { if (err.name !== 'AbortError') { $('shareUrl').select(); c.textContent = 'Copia el enlace con Ctrl+C'; } }
});

buildForm();
addEventListener('popstate', route);
route();
