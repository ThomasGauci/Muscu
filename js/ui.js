// Composants d'interface : icônes, formatage, feuilles (bottom sheets), toasts.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const P = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  more: '<circle cx="5.5" cy="12" r="1.4" class="f"/><circle cx="12" cy="12" r="1.4" class="f"/><circle cx="18.5" cy="12" r="1.4" class="f"/>',
  chevR: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
  chevL: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  chevD: '<path d="M6 9.5l6 6 6-6"/>',
  up: '<path d="M6.5 14.5L12 9l5.5 5.5"/>',
  down: '<path d="M6.5 9.5L12 15l5.5-5.5"/>',
  session: '<circle cx="12" cy="12" r="8.5"/><path d="M10.2 8.8v6.4l5-3.2z" class="f"/>',
  play: '<path d="M8 5.8v12.4L18 12z" class="f"/>',
  dumbbell: '<path d="M3.5 10v4M6.5 7.5v9M17.5 7.5v9M20.5 10v4M6.5 12h11"/>',
  chart: '<path d="M4 19.5h16"/><path d="M5 15l4.5-5 4 3.5L20 6.5"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4.8v4h4"/><path d="M12 8v4.3l3 1.9"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.6 1.6M9.5 2.8h5"/>',
  pause: '<path d="M9 6.5v11M15 6.5v11"/>',
  reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.8v4h4"/>',
  trash: '<path d="M4.5 7h15M10 11v6M14 11v6M6.5 7l1 12.5h9l1-12.5M9.5 7V4.5h5V7"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  edit: '<path d="M4.5 19.5l1-4L15 6l3 3-9.5 9.5z"/><path d="M13 8l3 3"/>',
  sliders: '<path d="M4 7h9M18 7h2M4 17h3M12 17h8"/><circle cx="15.5" cy="7" r="2.3"/><circle cx="9.5" cy="17" r="2.3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
  upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>',
  reorder: '<path d="M8 4.5v15M4.5 8L8 4.5 11.5 8M16 19.5v-15M12.5 16l3.5 3.5 3.5-3.5"/>',
  note: '<path d="M5 4.5h14v10.5l-4.5 4.5H5z"/><path d="M14.5 19.5V15H19"/>',
  trophy: '<path d="M8 4.5h8v5a4 4 0 0 1-8 0z"/><path d="M8 6.5H5a3 3 0 0 0 3 3M16 6.5h3a3 3 0 0 1-3 3M12 13.5V17M8.5 19.5h7"/>',
  cloudOff: '<path d="M7.5 18.5h9.5a4 4 0 0 0 .6-8A6 6 0 0 0 6.4 9.6 4.5 4.5 0 0 0 7.5 18.5z"/><path d="M4 4l16 16"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.7v.1"/>',
  shield: '<path d="M12 3.5l7 3v5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9v-5z"/><path d="M9 12l2 2 4-4"/>',
  warn: '<path d="M12 4.5l8.5 15h-17z"/><path d="M12 10.5v4M12 17.2v.1"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  share: '<path d="M12 14.5V4M8 7.5l4-4 4 4"/><path d="M7.5 11H6v8.5h12V11h-1.5"/>',
  flag: '<path d="M6 20.5V4.5M6 5h11l-2 4 2 4H6"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  bolt: '<path d="M13 3.5L6 13.5h5.5L10.5 20.5 18 10h-5.5z"/>',
};

export const icon = (name, cls = '') =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ''}</svg>`;

// ---------- Formatage ----------
const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const nf1 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

export const fmtNum = (n) => (n == null || n === '' ? '' : nf.format(n));
export const fmtInput = (n) => (n == null ? '' : String(n).replace('.', ','));

export function parseNum(v) {
  const s = String(v ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

export function fmtVolume(kg) {
  if (kg >= 10000) return nf1.format(kg / 1000) + ' t';
  return nf.format(Math.round(kg)) + ' kg';
}

// Durée d'une série : « 45 s », « 1:30 », « 2 min ».
export function fmtSecs(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60), r = s % 60;
  return r ? `${m}:${String(r).padStart(2, '0')}` : `${m} min`;
}

// Texte d'une série selon l'exercice (`ex` : l'exercice, peut être absent).
export function fmtSet(s, ex) {
  if (ex?.mode === 'time') {
    return fmtSecs(s.secs) + (s.weight ? ` · +${fmtNum(s.weight)} kg` : '');
  }
  const r = s.reps ?? 0;
  if (ex?.bodyweight) return (s.weight ? `+${fmtNum(s.weight)} kg × ` : '') + `${r}` + (s.weight ? '' : ' rép.');
  return `${fmtNum(s.weight ?? 0)} kg × ${r}`;
}

const dtf = (o) => new Intl.DateTimeFormat('fr-FR', o);
export const fmtDate = (ts, o = { day: 'numeric', month: 'short' }) => dtf(o).format(new Date(ts));
export const fmtDateLong = (ts) => dtf({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(ts));
export const fmtTime = (ts) => dtf({ hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
export const fmtMonth = (ts) => dtf({ month: 'long', year: 'numeric' }).format(new Date(ts));

export function relDay(ts) {
  const d = new Date(ts); d.setHours(0, 0, 0, 0);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.round((t - d) / 86400000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return 'Hier';
  if (diff < 7) return `Il y a ${diff} jours`;
  return fmtDate(ts, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function fmtDuration(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

export function fmtClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

// ---------- Feuilles ----------
const stack = [];
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function openSheet({ title = '', body = '', footer = '', actions = {}, onMount, onClose, cls = '' }) {
  const host = document.getElementById('sheets');
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap ' + cls;
  wrap.innerHTML = `
    <div class="sheet-backdrop" data-sa="__close"></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="grabber" aria-hidden="true"></div>
      ${title ? `<div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-sa="__close" aria-label="Fermer">${icon('x')}</button></div>` : ''}
      <div class="sheet-body">${body}</div>
      <div class="sheet-foot" ${footer ? '' : 'hidden'}>${footer}</div>
    </div>`;
  host.append(wrap);
  document.documentElement.classList.add('sheet-open');

  let closed = false;
  const api = {
    el: wrap,
    q: (s) => wrap.querySelector(s),
    qa: (s) => [...wrap.querySelectorAll(s)],
    setBody(html) { wrap.querySelector('.sheet-body').innerHTML = html; },
    setFooter(html) { const f = wrap.querySelector('.sheet-foot'); f.innerHTML = html; f.hidden = !html; },
    close,
  };
  function close() {
    if (closed) return;
    closed = true;
    wrap.classList.remove('open');
    const i = stack.indexOf(api);
    if (i >= 0) stack.splice(i, 1);
    if (!stack.length) document.documentElement.classList.remove('sheet-open');
    setTimeout(() => wrap.remove(), reducedMotion() ? 0 : 320);
    onClose?.();
  }
  wrap.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sa]');
    if (!b || !wrap.contains(b)) return;
    const k = b.dataset.sa;
    if (k === '__close') { close(); return; }
    actions[k]?.(b.dataset, b, api, e);
  });
  stack.push(api);
  onMount?.(api);
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('open')));
  return api;
}

export const topSheet = () => stack[stack.length - 1];
export const closeAllSheets = () => [...stack].reverse().forEach((s) => s.close());

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close();
});

export function actionSheet({ title, message = '', items }) {
  return openSheet({
    title,
    cls: 'compact',
    body: `${message ? `<p class="sheet-msg">${esc(message)}</p>` : ''}
      <div class="action-list">${items.map((it, i) => `
        <button class="action-item ${it.danger ? 'danger' : ''}" data-sa="pick" data-i="${i}">
          ${it.icon ? icon(it.icon) : ''}<span>${esc(it.label)}</span>
        </button>`).join('')}</div>`,
    actions: { pick: (d, b, api) => { api.close(); items[+d.i].fn(); } },
  });
}

export function confirmSheet({ title, message, confirmLabel = 'Confirmer', danger = false, cancelLabel = 'Annuler' }) {
  return new Promise((resolve) => {
    let answered = false;
    openSheet({
      title,
      cls: 'compact',
      body: `<p class="sheet-msg">${esc(message)}</p>`,
      footer: `<button class="btn ${danger ? 'danger-fill' : 'primary'} block" data-sa="yes">${esc(confirmLabel)}</button>
               <button class="btn ghost block" data-sa="no">${esc(cancelLabel)}</button>`,
      actions: {
        yes: (d, b, api) => { answered = true; api.close(); resolve(true); },
        no: (d, b, api) => { answered = true; api.close(); resolve(false); },
      },
      onClose: () => { if (!answered) resolve(false); },
    });
  });
}

export function promptSheet({ title, label = '', value = '', placeholder = '', confirmLabel = 'Enregistrer', type = 'text', inputmode = '' }) {
  return new Promise((resolve) => {
    let done = false;
    openSheet({
      title,
      cls: 'compact',
      body: `<label class="field"><span>${esc(label)}</span>
        <input class="input" type="${type}" ${inputmode ? `inputmode="${inputmode}"` : ''} value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="80"></label>`,
      footer: `<button class="btn primary block" data-sa="ok">${esc(confirmLabel)}</button>`,
      actions: {
        ok: (d, b, api) => { done = true; const v = api.q('input').value.trim(); api.close(); resolve(v); },
      },
      onMount: (api) => {
        const inp = api.q('input');
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); api.q('[data-sa="ok"]').click(); } });
        setTimeout(() => { inp.focus(); inp.select(); }, 60);
      },
      onClose: () => { if (!done) resolve(null); },
    });
  });
}

// ---------- Toasts ----------
export function toast(message, { action, timeout = 3200, tone = '' } = {}) {
  const host = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + tone;
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(message)}</span>${action ? `<button class="toast-btn">${esc(action.label)}</button>` : ''}`;
  host.append(el);
  requestAnimationFrame(() => el.classList.add('show'));
  const hide = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); };
  if (action) el.querySelector('.toast-btn').onclick = () => { hide(); action.fn(); };
  setTimeout(hide, action ? Math.max(timeout, 5000) : timeout);
}
