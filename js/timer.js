// Minuteur de repos.
// Le décompte repose sur une heure de fin enregistrée (endAt) : il reste exact même si
// iOS suspend l'application (arrière-plan, écran verrouillé). Le JavaScript étant gelé
// dans ces cas, l'alerte se déclenche au retour dans l'app ; voir alertDone().

const KEY = 'muscu.timer.v1';
const FRESH_MS = 30000; // au-delà, on n'émet plus de son : l'alerte arriverait trop tard

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}

let st = read() || { status: 'idle', duration: 90, total: 90000, endAt: 0, remaining: 90000, doneAt: 0 };
const subs = new Set();
const opts = { sound: true, vibrate: true, onDone: null };
let lastSec = null;
let ctx = null;

export const canVibrate = typeof navigator.vibrate === 'function';

export function configure(o) { Object.assign(opts, o); }

// iOS n'autorise le son qu'après un geste de l'utilisateur : on « débloque » l'audio au premier toucher.
export function unlockAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) ctx = new AC();
    if (ctx.state !== 'running') ctx.resume();
    const b = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  } catch { /* audio indisponible */ }
}

export function beep() {
  if (!ctx) return;
  try {
    if (ctx.state !== 'running') ctx.resume();
    const t0 = ctx.currentTime + 0.03;
    [0, 0.26, 0.52].forEach((d, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = i === 2 ? 1318.5 : 987.8;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.45, t0 + d + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + (i === 2 ? 0.45 : 0.2));
      o.connect(g).connect(ctx.destination);
      o.start(t0 + d); o.stop(t0 + d + 0.5);
    });
  } catch { /* ignore */ }
}

function commit() {
  localStorage.setItem(KEY, JSON.stringify(st));
  lastSec = null;
  emit();
}
function emit() { subs.forEach((f) => f(st)); }

export const timer = {
  get state() { return st; },
  remaining() {
    if (st.status === 'running') return Math.max(0, st.endAt - Date.now());
    if (st.status === 'paused') return st.remaining;
    if (st.status === 'done') return 0;
    return st.duration * 1000;
  },
  progress() {
    const total = st.total || st.duration * 1000;
    return total ? this.remaining() / total : 0;
  },
  start(sec = st.duration) {
    sec = Math.max(5, Math.round(sec));
    st = { status: 'running', duration: sec, total: sec * 1000, endAt: Date.now() + sec * 1000, remaining: sec * 1000, doneAt: 0 };
    commit();
  },
  pause() {
    if (st.status !== 'running') return;
    st.remaining = Math.max(0, st.endAt - Date.now());
    st.status = 'paused';
    commit();
  },
  resume() {
    if (st.status !== 'paused') return;
    st.endAt = Date.now() + st.remaining;
    st.status = 'running';
    commit();
  },
  reset() {
    st = { status: 'idle', duration: st.duration, total: st.duration * 1000, endAt: 0, remaining: st.duration * 1000, doneAt: 0 };
    commit();
  },
  add(sec) {
    if (st.status === 'running') { st.endAt += sec * 1000; st.total += sec * 1000; }
    else if (st.status === 'paused') { st.remaining = Math.max(1000, st.remaining + sec * 1000); st.total = Math.max(st.remaining, st.total + sec * 1000); }
    else if (st.status === 'done') { this.start(sec); return; }
    else { this.setDuration(st.duration + sec); return; }
    commit();
  },
  setDuration(sec) {
    sec = Math.max(5, Math.min(3600, Math.round(sec)));
    st.duration = sec;
    if (st.status === 'idle' || st.status === 'done') {
      st.status = 'idle'; st.total = sec * 1000; st.remaining = sec * 1000;
    }
    commit();
  },
  on(fn) { subs.add(fn); return () => subs.delete(fn); },
};

function alertDone(overdue) {
  const fresh = overdue < FRESH_MS;
  if (fresh) {
    if (opts.sound) beep();
    if (opts.vibrate && canVibrate) navigator.vibrate([250, 120, 250]);
  }
  opts.onDone?.({ fresh, overdue });
}

function check() {
  if (st.status === 'running' && Date.now() >= st.endAt) {
    const overdue = Date.now() - st.endAt;
    st.status = 'done';
    st.doneAt = st.endAt;
    commit();
    alertDone(overdue);
    return;
  }
  const sec = Math.ceil(timer.remaining() / 1000);
  if (sec !== lastSec) { lastSec = sec; emit(); }
}

setInterval(check, 250);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { if (ctx && ctx.state !== 'running') ctx.resume(); check(); }
});
