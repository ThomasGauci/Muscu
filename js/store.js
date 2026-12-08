// État de l'application en mémoire + écritures persistées immédiatement dans IndexedDB.
import * as db from './db.js';
import { SEED_EXERCISES, TEMPLATE_PACKS } from './seed.js';

export const DEFAULT_SETTINGS = {
  restDefault: 90,
  autoRest: true,
  sound: true,
  vibrate: true,
  keepAwake: true,
};

export const state = {
  exercises: [],
  templates: [],
  sessions: [],
  settings: { ...DEFAULT_SETTINGS },
  meta: { onboarded: false, lastBackupAt: null },
};

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export async function load() {
  await db.openDB();
  await db.runDataMigrations();
  if (!(await db.getMeta('seeded', false))) {
    const now = Date.now();
    for (const ex of SEED_EXERCISES) await db.put('exercises', { ...ex, createdAt: now, updatedAt: now });
    await db.setMeta('seeded', true);
  }
  const [exercises, templates, sessions, settings, onboarded, lastBackupAt] = await Promise.all([
    db.getAll('exercises'), db.getAll('templates'), db.getAll('sessions'),
    db.getMeta('settings', {}), db.getMeta('onboarded', false), db.getMeta('lastBackupAt', null),
  ]);
  state.exercises = exercises;
  state.templates = templates.sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt));
  state.sessions = sessions;
  state.settings = { ...DEFAULT_SETTINGS, ...settings };
  state.meta = { onboarded, lastBackupAt };
  db.pruneOutbox().catch(() => {});
}

const upsert = (list, item) => {
  const i = list.findIndex((x) => x.id === item.id);
  if (i >= 0) list[i] = item; else list.push(item);
};

export async function setMeta(key, value) {
  state.meta[key] = value;
  await db.setMeta(key, value);
}

export async function saveSettings(patch) {
  Object.assign(state.settings, patch);
  await db.setMeta('settings', { ...state.settings });
}

// ---------- Exercices ----------
export const exById = (id) => state.exercises.find((e) => e.id === id);

export async function saveExercise(ex) {
  const now = Date.now();
  ex.createdAt ??= now;
  ex.updatedAt = now;
  upsert(state.exercises, ex);
  await db.put('exercises', ex);
  return ex;
}

export function exerciseUsage(id) {
  return state.sessions.filter((s) => s.exercises.some((e) => e.exerciseId === id)).length;
}

export async function deleteExercise(id) {
  state.exercises = state.exercises.filter((e) => e.id !== id);
  await db.remove('exercises', id);
}

// ---------- Modèles ----------
export async function saveTemplate(t) {
  const now = Date.now();
  t.createdAt ??= now;
  t.order ??= now;
  t.updatedAt = now;
  upsert(state.templates, t);
  await db.put('templates', t);
  return t;
}

export async function deleteTemplate(id) {
  state.templates = state.templates.filter((t) => t.id !== id);
  await db.remove('templates', id);
}

export async function installTemplatePack(key) {
  const pack = TEMPLATE_PACKS[key];
  if (!pack) return;
  let order = Date.now();
  for (const t of pack.templates) {
    await saveTemplate({
      id: uid(), name: t.name, order: order++,
      items: t.items.filter((it) => exById(it.exerciseId)).map((it) => ({ ...it })),
    });
  }
}

// ---------- Séances ----------
const pending = new Map();

// Les saisies (charges, répétitions, notes) sont regroupées sur 250 ms ;
// les actions structurantes sont écrites immédiatement.
export function saveSession(s, immediate = false) {
  s.updatedAt = Date.now();
  upsert(state.sessions, s);
  clearTimeout(pending.get(s.id));
  if (immediate) {
    pending.delete(s.id);
    return db.put('sessions', s);
  }
  pending.set(s.id, setTimeout(() => {
    pending.delete(s.id);
    db.put('sessions', s).catch(console.error);
  }, 250));
  return Promise.resolve();
}

export function flushPending() {
  for (const [id, t] of pending) {
    clearTimeout(t);
    const s = state.sessions.find((x) => x.id === id);
    if (s) db.put('sessions', s).catch(console.error);
  }
  pending.clear();
}

export async function deleteSession(id) {
  clearTimeout(pending.get(id));
  pending.delete(id);
  state.sessions = state.sessions.filter((s) => s.id !== id);
  await db.remove('sessions', id);
}

export const activeSession = () => state.sessions.find((s) => s.status === 'active') || null;
export const sessionById = (id) => state.sessions.find((s) => s.id === id) || null;

export const doneSessions = () =>
  state.sessions.filter((s) => s.status === 'done').sort((a, b) => b.startedAt - a.startedAt);

export const newSet = (weight = null, reps = null, secs = null) => ({ id: uid(), weight, reps, secs, done: false, doneAt: null });

// Exercice mesuré en durée (secondes) plutôt qu'en répétitions.
export const isTimed = (ex) => ex?.mode === 'time';

export const newEntry = (exerciseId, nSets = 3) => ({
  uid: uid(), exerciseId, note: '',
  sets: Array.from({ length: Math.max(1, nSets) }, () => newSet()),
});

// ---------- Statistiques ----------
export const doneSets = (entry) => entry.sets.filter((s) => s.done);

export function setStats(sets) {
  let maxWeight = 0, totalReps = 0, volume = 0, e1rm = 0, maxReps = 0, maxSecs = 0, totalSecs = 0;
  for (const s of sets) {
    const w = s.weight || 0, r = s.reps || 0, sec = s.secs || 0;
    if (w > maxWeight) maxWeight = w;
    if (r > maxReps) maxReps = r;
    if (sec > maxSecs) maxSecs = sec;
    totalSecs += sec;
    totalReps += r;
    volume += w * r;
    if (w > 0 && r > 0) e1rm = Math.max(e1rm, w * (1 + r / 30));
  }
  return { maxWeight, totalReps, volume, e1rm, maxReps, maxSecs, totalSecs, count: sets.length };
}

export function sessionStats(s) {
  let sets = 0, volume = 0, exercises = 0, reps = 0, secs = 0;
  for (const e of s.exercises) {
    const d = doneSets(e);
    if (d.length) exercises++;
    sets += d.length;
    const st = setStats(d);
    volume += st.volume;
    reps += st.totalReps;
    secs += st.totalSecs || 0;
  }
  const duration = (s.endedAt || Date.now()) - s.startedAt;
  return { sets, volume, exercises, reps, secs, duration };
}

// Dernière séance terminée contenant cet exercice (avant `before`, hors séance exclue).
export function lastPerformance(exerciseId, excludeId = null, before = Infinity) {
  for (const s of doneSessions()) {
    if (s.id === excludeId || s.startedAt >= before) continue;
    const sets = s.exercises.filter((e) => e.exerciseId === exerciseId).flatMap(doneSets);
    if (sets.length) return { session: s, sets };
  }
  return null;
}

// Historique chronologique d'un exercice : une ligne par séance terminée.
export function exerciseHistory(exerciseId) {
  return doneSessions().slice().reverse().map((s) => {
    const sets = s.exercises.filter((e) => e.exerciseId === exerciseId).flatMap(doneSets);
    if (!sets.length) return null;
    const notes = s.exercises.filter((e) => e.exerciseId === exerciseId && e.note).map((e) => e.note);
    return { sessionId: s.id, date: s.startedAt, sets, notes, ...setStats(sets) };
  }).filter(Boolean);
}

export function exercisesWithHistory() {
  const last = new Map();
  for (const s of doneSessions()) {
    for (const e of s.exercises) {
      if (!last.has(e.exerciseId) && doneSets(e).length) last.set(e.exerciseId, s.startedAt);
    }
  }
  return [...last.entries()].map(([id, at]) => ({ ex: exById(id), at })).filter((x) => x.ex);
}

export function records(exerciseId, before = Infinity) {
  const hist = exerciseHistory(exerciseId).filter((h) => h.date < before);
  const r = { heaviest: null, e1rm: null, maxReps: null, volume: null, longest: null, totalSecs: null, sessions: hist.length };
  for (const h of hist) {
    if (h.totalSecs && (!r.totalSecs || h.totalSecs > r.totalSecs.value)) r.totalSecs = { value: h.totalSecs, date: h.date, sessionId: h.sessionId };
    for (const s of h.sets) {
      if (s.secs && (!r.longest || s.secs > r.longest.secs)) r.longest = { secs: s.secs, weight: s.weight || 0, date: h.date, sessionId: h.sessionId };
      const w = s.weight || 0, reps = s.reps || 0;
      if (!r.heaviest || w > r.heaviest.weight || (w === r.heaviest.weight && reps > r.heaviest.reps)) {
        r.heaviest = { weight: w, reps, date: h.date, sessionId: h.sessionId };
      }
      if (!r.maxReps || reps > r.maxReps.reps || (reps === r.maxReps.reps && w > r.maxReps.weight)) {
        r.maxReps = { weight: w, reps, date: h.date, sessionId: h.sessionId };
      }
      if (w > 0 && reps > 0) {
        const v = w * (1 + reps / 30);
        if (!r.e1rm || v > r.e1rm.value) r.e1rm = { value: v, weight: w, reps, date: h.date, sessionId: h.sessionId };
      }
    }
    if (!r.volume || h.volume > r.volume.value) r.volume = { value: h.volume, date: h.date, sessionId: h.sessionId };
  }
  return r;
}

// Records battus par une séance, comparés à l'historique qui la précède.
export function sessionRecords(s) {
  const out = [];
  for (const e of s.exercises) {
    const sets = doneSets(e);
    if (!sets.length) continue;
    const prev = records(e.exerciseId, s.startedAt);
    if (!prev.sessions) continue;
    const st = setStats(sets);
    const ex = exById(e.exerciseId);
    if (!ex) continue;
    if (isTimed(ex)) {
      if (prev.longest && st.maxSecs > prev.longest.secs) out.push({ ex, kind: 'secs', value: st.maxSecs, prev: prev.longest.secs });
      else if (prev.totalSecs && st.totalSecs > prev.totalSecs.value) out.push({ ex, kind: 'totalSecs', value: st.totalSecs, prev: prev.totalSecs.value });
      continue;
    }
    if (!ex.bodyweight && prev.heaviest && st.maxWeight > prev.heaviest.weight) {
      out.push({ ex, kind: 'weight', value: st.maxWeight, prev: prev.heaviest.weight });
    } else if (prev.maxReps && st.maxReps > prev.maxReps.reps && (ex.bodyweight || st.maxWeight >= prev.maxReps.weight)) {
      out.push({ ex, kind: 'reps', value: st.maxReps, prev: prev.maxReps.reps });
    } else if (prev.volume && st.volume > prev.volume.value && st.volume > 0) {
      out.push({ ex, kind: 'volume', value: st.volume, prev: prev.volume.value });
    }
  }
  return out;
}

// ---------- Remplacement global (import) ----------
export async function replaceAllData(data) {
  await db.replaceAll(data);
  state.exercises = data.exercises;
  state.templates = data.templates.sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt));
  state.sessions = data.sessions;
  state.settings = { ...DEFAULT_SETTINGS, ...data.settings };
}

export async function eraseAll() {
  await db.clearEverything();
}
