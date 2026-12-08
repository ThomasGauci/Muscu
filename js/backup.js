// Sauvegarde : export / import JSON complet et export CSV des performances.
import { SCHEMA_VERSION, migrateData } from './db.js';
import { state, exById, doneSessions, setMeta } from './store.js';

const APP_ID = 'muscu-pwa';
const stamp = () => new Date().toISOString().slice(0, 10);
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Sur iPhone, la feuille de partage permet « Enregistrer dans Fichiers » : plus fiable
// qu'un téléchargement dans une app installée sur l'écran d'accueil.
async function shareOrDownload(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (isIOS() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    } catch (e) {
      if (e.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}

export async function exportJSON() {
  const payload = {
    app: APP_ID,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      exercises: state.exercises,
      templates: state.templates,
      sessions: state.sessions,
      settings: state.settings,
    },
  };
  const blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
  const res = await shareOrDownload(blob, `muscu-sauvegarde-${stamp()}.json`);
  if (res !== 'cancelled') await setMeta('lastBackupAt', Date.now());
  return res;
}

export function parseBackup(text) {
  let o;
  try { o = JSON.parse(text); } catch { throw new Error('Fichier illisible : ce n’est pas un fichier JSON valide.'); }
  if (!o || o.app !== APP_ID || typeof o.data !== 'object') {
    throw new Error('Ce fichier n’est pas une sauvegarde de cette application.');
  }
  const v = Number(o.schemaVersion) || 0;
  if (v > SCHEMA_VERSION) {
    throw new Error('Cette sauvegarde vient d’une version plus récente de l’app. Mettez l’app à jour puis réessayez.');
  }
  const damaged = () => new Error('Sauvegarde incomplète ou endommagée : aucune donnée n’a été modifiée.');
  const okList = (l, keys) => Array.isArray(l) && l.every((x) => x && typeof x === 'object' && keys.every((k) => k in x));
  const raw = o.data;
  if (!okList(raw.exercises, ['id', 'name']) || !okList(raw.templates, ['id', 'name'])
      || !okList(raw.sessions, ['id', 'startedAt', 'exercises'])
      || !raw.sessions.every((s) => Array.isArray(s.exercises) && s.exercises.every((e) => e && Array.isArray(e.sets)))) {
    throw damaged();
  }
  let d;
  try { d = migrateData(raw, v); } catch { throw damaged(); }
  return {
    data: d,
    exportedAt: o.exportedAt,
    counts: { exercises: d.exercises.length, templates: d.templates.length, sessions: d.sessions.filter((s) => s.status === 'done').length },
  };
}

// Fusion : on garde la version la plus récente de chaque élément (updatedAt).
export function mergeData(incoming) {
  const merge = (cur, inc) => {
    const map = new Map(cur.map((x) => [x.id, x]));
    for (const x of inc) {
      const c = map.get(x.id);
      if (!c || (x.updatedAt || 0) > (c.updatedAt || 0)) map.set(x.id, x);
    }
    return [...map.values()];
  };
  let sessions = merge(state.sessions, incoming.sessions);
  // Une seule séance en cours au maximum : on garde la plus récente.
  const active = sessions.filter((s) => s.status === 'active').sort((a, b) => b.startedAt - a.startedAt);
  if (active.length > 1) {
    const keep = active[0].id;
    sessions = sessions.filter((s) => s.status !== 'active' || s.id === keep);
  }
  return {
    exercises: merge(state.exercises, incoming.exercises),
    templates: merge(state.templates, incoming.templates),
    sessions,
    settings: { ...state.settings },
  };
}

export async function exportCSV() {
  const rows = [['date', 'heure', 'seance', 'exercice', 'serie', 'charge_kg', 'repetitions', 'duree_s', 'poids_du_corps', 'volume_kg', 'note']];
  const q = (v) => {
    const s = String(v ?? '');
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const num = (n) => (n == null ? '' : String(n).replace('.', ','));
  for (const s of doneSessions().slice().reverse()) {
    const d = new Date(s.startedAt);
    const date = d.toLocaleDateString('fr-CA');
    const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    for (const e of s.exercises) {
      const ex = exById(e.exerciseId);
      let n = 0;
      for (const st of e.sets) {
        if (!st.done) continue;
        n++;
        rows.push([date, time, s.name, ex?.name ?? 'Exercice supprimé', n, num(st.weight), st.reps ?? '', st.secs ?? '',
          ex?.bodyweight ? 'oui' : 'non', num((st.weight || 0) * (st.reps || 0)), n === 1 ? e.note : '']);
      }
    }
  }
  const csv = '﻿' + rows.map((r) => r.map(q).join(';')).join('\r\n');
  return shareOrDownload(new Blob([csv], { type: 'text/csv' }), `muscu-performances-${stamp()}.csv`);
}
