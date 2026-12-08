// Schémas anatomiques (face / dos) et pictogrammes de mouvement, en SVG.

export const MUSCLES = {
  pecs: 'Pectoraux', delts: 'Épaules', biceps: 'Biceps', triceps: 'Triceps',
  forearms: 'Avant-bras', abs: 'Abdominaux', obliques: 'Obliques', traps: 'Trapèzes',
  lats: 'Dorsaux', lowerback: 'Lombaires', glutes: 'Fessiers', quads: 'Quadriceps',
  hamstrings: 'Ischio-jambiers', calves: 'Mollets',
};

export const GROUPS = {
  chest: { label: 'Pectoraux', muscles: ['pecs'] },
  back: { label: 'Dos', muscles: ['lats', 'traps', 'lowerback'] },
  shoulders: { label: 'Épaules', muscles: ['delts'] },
  arms: { label: 'Bras', muscles: ['biceps', 'triceps', 'forearms'] },
  legs: { label: 'Jambes', muscles: ['quads', 'hamstrings', 'glutes', 'calves'] },
  core: { label: 'Abdos', muscles: ['abs', 'obliques'] },
};

export const PATTERNS = {
  pushH: { label: 'Poussée horizontale', d: '<path d="M5 5v14"/><path d="M8.5 12H19M15.5 8.5L19 12l-3.5 3.5"/>' },
  pushV: { label: 'Poussée verticale', d: '<path d="M5 19.5h14"/><path d="M12 16.5V5M8.5 8.5L12 5l3.5 3.5"/>' },
  pullH: { label: 'Tirage horizontal', d: '<path d="M19 5v14"/><path d="M15.5 12H5M8.5 8.5L5 12l3.5 3.5"/>' },
  pullV: { label: 'Tirage vertical', d: '<path d="M5 4.5h14"/><path d="M12 7.5V19M8.5 15.5L12 19l3.5-3.5"/>' },
  squat: { label: 'Flexion des jambes', d: '<path d="M4.5 19.5h15"/><path d="M8.5 4.5v11M6 13l2.5 2.5L11 13M15.5 15.5v-11M13 7l2.5-2.5L18 7"/>' },
  hinge: { label: 'Charnière de hanche', d: '<path d="M4.5 19.5h15"/><path d="M7 6.5a9.5 9.5 0 0 0 9.5 9.5"/><path d="M13.5 16h3v-3"/>' },
  lunge: { label: 'Fente', d: '<path d="M4.5 19.5h15"/><path d="M6 15.5h11M13.5 12l3.5 3.5-3.5 3.5" transform="translate(0 -2)"/><path d="M7 6v5"/>' },
  hipExt: { label: 'Extension de hanche', d: '<path d="M4.5 19.5h15"/><path d="M6 16c2.5-5 9.5-5 12 0"/><path d="M12 11.5V4.5M9.5 7L12 4.5 14.5 7"/>' },
  kneeFlex: { label: 'Flexion du genou', d: '<path d="M6 5.5v6a7 7 0 0 0 7 7h5"/><path d="M15 15.5l3 3-3 3" transform="translate(0 -3)"/>' },
  kneeExt: { label: 'Extension du genou', d: '<path d="M6 5.5v7"/><path d="M6 12.5a7 7 0 0 0 7 6.5"/><path d="M6 12.5h12.5M15.5 9.5l3 3-3 3"/>' },
  elbowFlex: { label: 'Flexion du coude', d: '<path d="M7 19a10 10 0 0 1 10-10"/><path d="M13.5 5.5H17V9"/><path d="M5 19.5h5"/>' },
  elbowExt: { label: 'Extension du coude', d: '<path d="M7 5a10 10 0 0 0 10 10"/><path d="M13.5 18.5H17V15"/><path d="M5 4.5h5"/>' },
  raise: { label: 'Élévation latérale', d: '<path d="M12 19.5v-9"/><path d="M12 10.5L5.5 7M12 10.5L18.5 7"/><path d="M4.5 10L5.5 7l3 .5M19.5 10l-1-3-3 .5"/>' },
  fly: { label: 'Adduction des bras', d: '<path d="M4.5 7c1.5 4.5 4.5 6.5 7.5 6.5s6-2 7.5-6.5"/><path d="M8 13.5l4 0M12 13.5v6"/>' },
  calf: { label: 'Extension de cheville', d: '<path d="M4.5 19.5h15"/><path d="M12 16.5V6.5M9 9.5l3-3 3 3"/><path d="M8.5 16.5h7"/>' },
  core: { label: 'Gainage', d: '<rect x="4" y="10.5" width="16" height="4" rx="2"/><path d="M4.5 19.5h15M8 7.5h8"/>' },
  crunch: { label: 'Flexion du tronc', d: '<path d="M5 18.5h7a7 7 0 0 0 7-7V6"/><path d="M16 8.5L19 5.5l3 3" transform="translate(-1 0)"/>' },
  roll: { label: 'Enroulement vertébral', d: '<path d="M6.5 18A7 7 0 1 1 17.5 18"/><path d="M14.5 17.5l3 .7.6-3"/><path d="M4.5 20.5h15"/>' },
  circle: { label: 'Cercle de jambe', d: '<path d="M18.5 12A6.5 6.5 0 1 1 15 6.2"/><path d="M12.5 4.5l2.7 1.7-1.4 2.8"/><circle cx="12" cy="12" r="1.2" class="f"/>' },
  backExt: { label: 'Extension du dos', d: '<path d="M4.5 19.5h15"/><path d="M5 16.5h7.5c3.5 0 6-2.5 6-6.5"/><path d="M16 8.5l2.5-2.5L21 8.5"/>' },
};

// Catégories d'exercices (filtre en plus des groupes musculaires).
export const CATEGORIES = { muscu: 'Musculation', pilates: 'Pilates' };

// Formes : [muscle, type, ...géométrie] ; type c = cercle, e = ellipse, r = rectangle arrondi, p = tracé.
const FRONT = [
  ['', 'c', 50, 16, 8.5], ['', 'r', 46, 23.5, 8, 7, 2],
  ['delts', 'e', 31, 39.5, 7, 6], ['delts', 'e', 69, 39.5, 7, 6],
  ['pecs', 'e', 42, 46, 8.5, 6.5], ['pecs', 'e', 58, 46, 8.5, 6.5],
  ['biceps', 'e', 25.5, 56.5, 4.6, 9.5], ['biceps', 'e', 74.5, 56.5, 4.6, 9.5],
  ['forearms', 'e', 22, 78.5, 4, 11], ['forearms', 'e', 78, 78.5, 4, 11],
  ['', 'c', 20.5, 94, 3.3], ['', 'c', 79.5, 94, 3.3],
  ['abs', 'r', 44, 54, 12, 25, 4],
  ['obliques', 'e', 38.5, 66, 3.6, 10], ['obliques', 'e', 61.5, 66, 3.6, 10],
  ['', 'r', 38, 80, 24, 10, 5],
  ['quads', 'e', 43, 107.5, 7, 18], ['quads', 'e', 57, 107.5, 7, 18],
  ['', 'c', 43, 128, 3.4], ['', 'c', 57, 128, 3.4],
  ['calves', 'e', 42.5, 145.5, 4.4, 13], ['calves', 'e', 57.5, 145.5, 4.4, 13],
  ['', 'e', 42, 162.5, 4.6, 2.4], ['', 'e', 58, 162.5, 4.6, 2.4],
];

const BACK = [
  ['', 'c', 50, 16, 8.5], ['', 'r', 46, 23.5, 8, 7, 2],
  ['lats', 'e', 40.5, 59, 7.2, 12.5], ['lats', 'e', 59.5, 59, 7.2, 12.5],
  ['traps', 'p', 'M50 27 L36.5 37.5 L50 53 L63.5 37.5 Z'],
  ['delts', 'e', 31, 39.5, 7, 6], ['delts', 'e', 69, 39.5, 7, 6],
  ['triceps', 'e', 25.5, 56.5, 4.6, 9.5], ['triceps', 'e', 74.5, 56.5, 4.6, 9.5],
  ['forearms', 'e', 22, 78.5, 4, 11], ['forearms', 'e', 78, 78.5, 4, 11],
  ['', 'c', 20.5, 94, 3.3], ['', 'c', 79.5, 94, 3.3],
  ['lowerback', 'r', 44, 69, 12, 12, 4],
  ['glutes', 'e', 43.2, 88, 7.8, 8], ['glutes', 'e', 56.8, 88, 7.8, 8],
  ['hamstrings', 'e', 43, 112, 6.6, 15.5], ['hamstrings', 'e', 57, 112, 6.6, 15.5],
  ['', 'c', 43, 129.5, 3.2], ['', 'c', 57, 129.5, 3.2],
  ['calves', 'e', 42.5, 145, 5, 12.5], ['calves', 'e', 57.5, 145, 5, 12.5],
  ['', 'e', 42, 162.5, 4.6, 2.4], ['', 'e', 58, 162.5, 4.6, 2.4],
];

function shape([m, t, ...g], primary, secondary, dx) {
  const cls = !m ? 'bm-base' : primary.includes(m) ? 'bm-pri' : secondary.includes(m) ? 'bm-sec' : 'bm-off';
  if (t === 'c') return `<circle class="${cls}" cx="${g[0] + dx}" cy="${g[1]}" r="${g[2]}"/>`;
  if (t === 'e') return `<ellipse class="${cls}" cx="${g[0] + dx}" cy="${g[1]}" rx="${g[2]}" ry="${g[3]}"/>`;
  if (t === 'r') return `<rect class="${cls}" x="${g[0] + dx}" y="${g[1]}" width="${g[2]}" height="${g[3]}" rx="${g[4]}"/>`;
  return `<path class="${cls}" d="${g[0]}" transform="translate(${dx} 0)"/>`;
}

export function bodySvg(primary = [], secondary = [], { labels = true, cls = '' } = {}) {
  const front = FRONT.map((s) => shape(s, primary, secondary, 0)).join('');
  const back = BACK.map((s) => shape(s, primary, secondary, 100)).join('');
  const txt = labels
    ? '<text x="50" y="178" class="bm-lab">Face</text><text x="150" y="178" class="bm-lab">Dos</text>'
    : '';
  return `<svg class="bodymap ${cls}" viewBox="8 2 184 ${labels ? 180 : 166}" role="img" aria-label="Muscles sollicités">${front}${back}${txt}</svg>`;
}

export function patternSvg(pattern) {
  const p = PATTERNS[pattern];
  return `<svg class="ic pattern-ic" viewBox="0 0 24 24" aria-hidden="true">${p ? p.d : ''}</svg>`;
}

export const muscleList = (ids = []) => ids.map((m) => MUSCLES[m]).filter(Boolean).join(', ');

export function groupOf(ex) {
  for (const [k, g] of Object.entries(GROUPS)) if (g.muscles.includes(ex.primary?.[0])) return k;
  return 'core';
}
