// Bibliothèque d'exercices de départ et modèles proposés à la première utilisation.

const E = (id, name, primary, secondary, pattern, extra = {}) => ({
  id: 'ex-' + id, name, primary, secondary, pattern,
  bodyweight: false, rest: 120, builtin: true, mode: 'reps', category: 'muscu', ...extra,
});

// Pilates : au sol, au poids du corps, repos courts.
const PIL = (id, name, primary, secondary, pattern, extra = {}) =>
  E('pil-' + id, name, primary, secondary, pattern, { bodyweight: true, rest: 30, category: 'pilates', ...extra });
const TIMED = { mode: 'time' };

export const SEED_EXERCISES = [
  E('bench', 'Développé couché', ['pecs'], ['delts', 'triceps'], 'pushH', { rest: 150 }),
  E('incline-db', 'Développé incliné haltères', ['pecs'], ['delts', 'triceps'], 'pushH'),
  E('pushup', 'Pompes', ['pecs'], ['delts', 'triceps', 'abs'], 'pushH', { bodyweight: true, rest: 90 }),
  E('cable-fly', 'Écarté à la poulie', ['pecs'], ['delts'], 'fly', { rest: 90 }),
  E('dips', 'Dips', ['pecs', 'triceps'], ['delts'], 'pushV', { bodyweight: true }),
  E('ohp', 'Développé militaire', ['delts'], ['triceps', 'traps'], 'pushV', { rest: 150 }),
  E('lateral-raise', 'Élévations latérales', ['delts'], ['traps'], 'raise', { rest: 75 }),
  E('face-pull', 'Face pull', ['delts', 'traps'], ['biceps'], 'pullH', { rest: 75 }),
  E('pullup', 'Tractions', ['lats'], ['biceps', 'forearms', 'traps'], 'pullV', { bodyweight: true, rest: 150 }),
  E('lat-pulldown', 'Tirage vertical', ['lats'], ['biceps', 'traps'], 'pullV'),
  E('barbell-row', 'Rowing barre', ['lats', 'traps'], ['biceps', 'lowerback'], 'pullH', { rest: 150 }),
  E('db-row', 'Rowing haltère', ['lats'], ['biceps', 'traps'], 'pullH'),
  E('cable-row', 'Tirage horizontal poulie', ['lats', 'traps'], ['biceps'], 'pullH'),
  E('squat', 'Squat', ['quads', 'glutes'], ['hamstrings', 'lowerback', 'abs'], 'squat', { rest: 180 }),
  E('leg-press', 'Presse à cuisses', ['quads', 'glutes'], ['hamstrings'], 'squat', { rest: 150 }),
  E('lunge', 'Fentes', ['quads', 'glutes'], ['hamstrings', 'calves'], 'lunge'),
  E('deadlift', 'Soulevé de terre', ['hamstrings', 'glutes', 'lowerback'], ['traps', 'forearms', 'quads'], 'hinge', { rest: 180 }),
  E('rdl', 'Soulevé de terre jambes tendues', ['hamstrings', 'glutes'], ['lowerback', 'forearms'], 'hinge', { rest: 150 }),
  E('hip-thrust', 'Hip thrust', ['glutes'], ['hamstrings'], 'hipExt'),
  E('leg-curl', 'Leg curl', ['hamstrings'], ['calves'], 'kneeFlex', { rest: 90 }),
  E('leg-ext', 'Leg extension', ['quads'], [], 'kneeExt', { rest: 90 }),
  E('calf-raise', 'Mollets debout', ['calves'], [], 'calf', { rest: 75 }),
  E('db-curl', 'Curl haltères', ['biceps'], ['forearms'], 'elbowFlex', { rest: 75 }),
  E('hammer-curl', 'Curl marteau', ['biceps', 'forearms'], [], 'elbowFlex', { rest: 75 }),
  E('pushdown', 'Extension triceps poulie', ['triceps'], [], 'elbowExt', { rest: 75 }),
  E('skullcrusher', 'Barre au front', ['triceps'], [], 'elbowExt', { rest: 90 }),
  E('plank', 'Gainage (planche)', ['abs'], ['obliques', 'delts'], 'core', { bodyweight: true, rest: 60, ...TIMED }),
  E('crunch', 'Crunch', ['abs'], ['obliques'], 'crunch', { bodyweight: true, rest: 60 }),
  E('hanging-leg-raise', 'Relevés de jambes suspendu', ['abs'], ['obliques', 'forearms'], 'crunch', { bodyweight: true, rest: 75 }),

  PIL('hundred', 'Le Cent (Hundred)', ['abs'], ['obliques', 'delts'], 'crunch', TIMED),
  PIL('roll-up', 'Enroulé (Roll up)', ['abs'], ['lowerback', 'hamstrings'], 'roll'),
  PIL('roll-over', 'Roll over', ['abs'], ['lowerback', 'hamstrings'], 'roll'),
  PIL('rolling-ball', 'Rouler comme une balle', ['abs'], ['lowerback'], 'roll'),
  PIL('leg-circles', 'Cercles de jambe', ['abs'], ['quads', 'glutes'], 'circle'),
  PIL('single-leg-stretch', 'Étirement d’une jambe', ['abs'], ['obliques', 'quads'], 'crunch'),
  PIL('double-leg-stretch', 'Étirement des deux jambes', ['abs'], ['obliques', 'delts'], 'crunch'),
  PIL('criss-cross', 'Criss-cross', ['obliques', 'abs'], [], 'crunch'),
  PIL('spine-stretch', 'Étirement de la colonne', ['lowerback'], ['hamstrings', 'abs'], 'roll'),
  PIL('saw', 'La scie', ['obliques'], ['lowerback', 'hamstrings'], 'roll'),
  PIL('swan', 'Le cygne', ['lowerback'], ['glutes', 'delts'], 'backExt'),
  PIL('swimming', 'Nage (Swimming)', ['lowerback', 'glutes'], ['delts', 'hamstrings'], 'backExt', TIMED),
  PIL('teaser', 'Teaser', ['abs'], ['quads', 'lowerback'], 'crunch'),
  PIL('shoulder-bridge', 'Pont d’épaules', ['glutes', 'hamstrings'], ['lowerback', 'abs'], 'hipExt'),
  PIL('side-kick', 'Battements latéraux', ['glutes'], ['obliques', 'quads'], 'circle'),
  PIL('clam', 'Coquillage (Clam)', ['glutes'], [], 'circle'),
  PIL('side-plank', 'Planche latérale', ['obliques'], ['abs', 'delts'], 'core', TIMED),
  PIL('leg-pull-front', 'Planche jambe levée', ['abs', 'glutes'], ['delts', 'hamstrings'], 'core'),
  PIL('dead-bug', 'Dead bug', ['abs'], ['obliques'], 'core'),
  PIL('bird-dog', 'Bird dog', ['lowerback', 'glutes'], ['abs', 'delts'], 'backExt'),
];

const T = (key, name, items) => ({
  key, name,
  items: items.map(([id, sets]) => ({ exerciseId: 'ex-' + id, sets })),
});

export const TEMPLATE_PACKS = {
  ppl: {
    label: 'Push · Pull · Jambes',
    desc: '3 séances : poussée, tirage, jambes',
    templates: [
      T('push', 'Push', [['bench', 4], ['incline-db', 3], ['ohp', 3], ['lateral-raise', 3], ['pushdown', 3]]),
      T('pull', 'Pull', [['pullup', 4], ['barbell-row', 3], ['lat-pulldown', 3], ['face-pull', 3], ['db-curl', 3]]),
      T('legs', 'Jambes', [['squat', 4], ['rdl', 3], ['leg-press', 3], ['leg-curl', 3], ['calf-raise', 4]]),
    ],
  },
  full: {
    label: 'Full body A / B',
    desc: '2 séances corps complet en alternance',
    templates: [
      T('fa', 'Full body A', [['squat', 3], ['bench', 3], ['barbell-row', 3], ['ohp', 3], ['plank', 3]]),
      T('fb', 'Full body B', [['deadlift', 3], ['incline-db', 3], ['lat-pulldown', 3], ['lunge', 3], ['db-curl', 3]]),
    ],
  },
  pilates: {
    label: 'Pilates au sol',
    desc: '1 séance de Pilates, gainage et mobilité',
    templates: [
      T('pil', 'Pilates', [['pil-hundred', 1], ['pil-roll-up', 2], ['pil-single-leg-stretch', 2], ['pil-double-leg-stretch', 2],
        ['pil-criss-cross', 2], ['pil-shoulder-bridge', 2], ['pil-swimming', 2], ['pil-side-plank', 2]]),
    ],
  },
};
