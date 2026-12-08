// Couche de stockage : IndexedDB, migrations de structure et de données.
// Toutes les écritures passent par ce module et sont journalisées dans "outbox",
// ce qui prépare une future synchronisation (voir sync.js).
import { SEED_EXERCISES } from './seed.js';

const DB_NAME = 'muscu';
const DB_VERSION = 1;            // version de la structure IndexedDB (stores, index)
export const SCHEMA_VERSION = 2; // version du format des données (exports JSON compris)

const DATA_STORES = ['exercises', 'templates', 'sessions'];
const OUTBOX_MAX = 5000;

let dbPromise = null;

// Migrations de structure : une étape par version, appliquées dans l'ordre.
function upgrade(db, oldVersion) {
  if (oldVersion < 1) {
    db.createObjectStore('exercises', { keyPath: 'id' });
    db.createObjectStore('templates', { keyPath: 'id' });
    const s = db.createObjectStore('sessions', { keyPath: 'id' });
    s.createIndex('startedAt', 'startedAt');
    db.createObjectStore('meta', { keyPath: 'key' });
    db.createObjectStore('outbox', { autoIncrement: true });
  }
  // if (oldVersion < 2) { ... prochaine évolution de structure ... }
}

// Migrations de données : MIGRATIONS[n] transforme des données version n-1 en version n.
// Elles servent au démarrage (données locales) et à l'import d'une ancienne sauvegarde.
const MIGRATIONS = {
  // v2 : exercices mesurés en durée, catégorie (musculation / Pilates), nouveaux exercices de Pilates.
  2: (data) => {
    const now = Date.now();
    for (const ex of data.exercises) {
      ex.mode ??= 'reps';
      ex.category ??= 'muscu';
      if (ex.id === 'ex-plank') {
        ex.mode = 'time';
        if (ex.name === 'Gainage (secondes)') ex.name = 'Gainage (planche)';
        ex.updatedAt = now;
      }
    }
    // Les séries de gainage stockaient les secondes dans « reps » : on les déplace.
    const timed = new Set(data.exercises.filter((e) => e.mode === 'time').map((e) => e.id));
    for (const s of data.sessions) {
      for (const e of s.exercises || []) {
        for (const st of e.sets || []) {
          st.secs ??= null;
          if (timed.has(e.exerciseId) && st.secs == null && st.reps != null) { st.secs = st.reps; st.reps = null; }
        }
      }
    }
    // Ajoute les exercices de la bibliothèque qui manquent (Pilates…), sans toucher aux existants.
    if (data.exercises.some((e) => e.builtin)) {
      const have = new Set(data.exercises.map((e) => e.id));
      for (const ex of SEED_EXERCISES) if (!have.has(ex.id)) data.exercises.push({ ...ex, createdAt: now, updatedAt: now });
    }
    return data;
  },
};

export function migrateData(data, fromVersion) {
  let v = fromVersion || 0;
  let d = {
    exercises: data.exercises || [],
    templates: data.templates || [],
    sessions: data.sessions || [],
    settings: data.settings || {},
  };
  while (v < SCHEMA_VERSION) {
    v++;
    if (MIGRATIONS[v]) d = MIGRATIONS[v](d);
  }
  return d;
}

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => upgrade(req.result, e.oldVersion);
    req.onsuccess = () => {
      const db = req.result;
      // Une autre instance (nouvelle version) demande la main : on se ferme proprement.
      db.onversionchange = () => { db.close(); location.reload(); };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

const asPromise = (req) => new Promise((res, rej) => {
  req.onsuccess = () => res(req.result);
  req.onerror = () => rej(req.error);
});

const txDone = (tx) => new Promise((res, rej) => {
  tx.oncomplete = () => res();
  tx.onerror = () => rej(tx.error);
  tx.onabort = () => rej(tx.error || new Error('Transaction annulée'));
});

export async function getAll(store) {
  const db = await openDB();
  return asPromise(db.transaction(store).objectStore(store).getAll());
}

export async function put(store, value) {
  const db = await openDB();
  const tx = db.transaction([store, 'outbox'], 'readwrite');
  tx.objectStore(store).put(value);
  tx.objectStore('outbox').add({ store, id: value.id, op: 'put', at: Date.now() });
  return txDone(tx);
}

export async function remove(store, id) {
  const db = await openDB();
  const tx = db.transaction([store, 'outbox'], 'readwrite');
  tx.objectStore(store).delete(id);
  tx.objectStore('outbox').add({ store, id, op: 'delete', at: Date.now() });
  return txDone(tx);
}

export async function getMeta(key, fallback = null) {
  const db = await openDB();
  const row = await asPromise(db.transaction('meta').objectStore('meta').get(key));
  return row ? row.value : fallback;
}

export async function setMeta(key, value) {
  const db = await openDB();
  const tx = db.transaction('meta', 'readwrite');
  tx.objectStore('meta').put({ key, value });
  return txDone(tx);
}

export async function dumpAll() {
  const [exercises, templates, sessions, settings] = await Promise.all([
    getAll('exercises'), getAll('templates'), getAll('sessions'), getMeta('settings', {}),
  ]);
  return { exercises, templates, sessions, settings };
}

// Remplace toutes les données en une seule transaction : tout ou rien.
export async function replaceAll(data) {
  const db = await openDB();
  const tx = db.transaction([...DATA_STORES, 'meta', 'outbox'], 'readwrite');
  for (const name of DATA_STORES) {
    const os = tx.objectStore(name);
    os.clear();
    for (const item of data[name] || []) os.put(item);
  }
  tx.objectStore('meta').put({ key: 'settings', value: data.settings || {} });
  tx.objectStore('outbox').add({ store: '*', id: null, op: 'replaceAll', at: Date.now() });
  return txDone(tx);
}

export async function clearEverything() {
  const db = await openDB();
  const tx = db.transaction([...DATA_STORES, 'meta', 'outbox'], 'readwrite');
  for (const name of [...DATA_STORES, 'meta', 'outbox']) tx.objectStore(name).clear();
  return txDone(tx);
}

// Applique les migrations de données en attente, après une copie de sécurité.
export async function runDataMigrations() {
  const v = await getMeta('schemaVersion', null);
  if (v === null) {
    await setMeta('schemaVersion', SCHEMA_VERSION);
    return;
  }
  if (v >= SCHEMA_VERSION) return;
  const before = await dumpAll();
  await setMeta('preMigrationBackup', { fromVersion: v, at: Date.now(), data: before });
  await replaceAll(migrateData(before, v));
  await setMeta('schemaVersion', SCHEMA_VERSION);
}

// Garde le journal de modifications à une taille raisonnable.
export async function pruneOutbox() {
  const db = await openDB();
  const tx = db.transaction('outbox', 'readwrite');
  const os = tx.objectStore('outbox');
  const count = await asPromise(os.count());
  let toDelete = count - OUTBOX_MAX;
  if (toDelete > 0) {
    os.openCursor().onsuccess = (e) => {
      const cur = e.target.result;
      if (cur && toDelete-- > 0) { cur.delete(); cur.continue(); }
    };
  }
  return txDone(tx);
}

// Demande au navigateur de ne pas effacer les données en cas de manque d'espace.
export async function requestPersistence() {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch { return null; }
}

export async function isPersisted() {
  try { return navigator.storage?.persisted ? await navigator.storage.persisted() : null; }
  catch { return null; }
}
