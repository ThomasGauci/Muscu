import * as S from './store.js';
import { isPersisted, requestPersistence } from './db.js';
import {
  esc, icon, fmtNum, fmtInput, parseNum, fmtVolume, fmtSet, fmtSecs, fmtDate, fmtDateLong, fmtTime, fmtMonth,
  relDay, fmtDuration, fmtClock, openSheet, actionSheet, confirmSheet, promptSheet, toast, closeAllSheets,
} from './ui.js';
import { bodySvg, patternSvg, MUSCLES, GROUPS, PATTERNS, CATEGORIES, muscleList } from './anatomy.js';
import { timer, configure as configureTimer, unlockAudio, canVibrate } from './timer.js';
import { drawChart } from './charts.js';
import { exportJSON, exportCSV, parseBackup, mergeData } from './backup.js';
import { sync } from './sync.js';
import { TEMPLATE_PACKS } from './seed.js';

const APP_VERSION = '1.2.0';
const { state } = S;
const view = document.getElementById('view');
const root = document.documentElement;

// ---------------------------------------------------------------------------
// Navigation (mémorisée pour reprendre là où on s'était arrêté)
// ---------------------------------------------------------------------------
const NAV_KEY = 'muscu.nav.v1';
const nav = {
  tab: 'session', historyId: null, editId: null, progressEx: null, metric: null,
  period: '3m', exFilter: 'all', exQuery: '', exIdx: {},
};
try { Object.assign(nav, JSON.parse(localStorage.getItem(NAV_KEY) || '{}')); } catch { /* ignore */ }
nav.exQuery = '';
const saveNav = () => localStorage.setItem(NAV_KEY, JSON.stringify(nav));

const A = {};   // actions au clic : data-a="nom"
const IN = {};  // saisies : data-in="nom"
let mounts = [];

function render() {
  mounts = [];
  let html;
  switch (nav.tab) {
    case 'exercises': html = renderExercises(); break;
    case 'progress': html = renderProgress(); break;
    case 'history': html = renderHistory(); break;
    default: nav.tab = 'session'; html = renderSessionTab();
  }
  view.innerHTML = html;
  view.dataset.tab = nav.tab;
  updateTabbar();
  mounts.forEach((f) => f());
  updateTimerUI();
}

const TABS = [
  ['session', 'Séance', 'session'],
  ['exercises', 'Exercices', 'dumbbell'],
  ['progress', 'Progression', 'chart'],
  ['history', 'Historique', 'history'],
];

function buildTabbar() {
  document.getElementById('tabbar').innerHTML = TABS.map(([k, l, ic]) => `
    <button class="tab" data-a="tab" data-tab="${k}" aria-label="${l}">
      <span class="tab-ic">${icon(ic)}${k === 'session' ? '<span class="tab-badge" id="tabBadge" hidden></span>' : ''}</span>
      <span class="tab-lab">${l}</span>
    </button>`).join('');
}

function updateTabbar() {
  document.querySelectorAll('.tab').forEach((b) => {
    const on = b.dataset.tab === nav.tab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-current', on ? 'page' : 'false');
  });
}

A.tab = (d) => {
  if (nav.tab === d.tab) {
    if (d.tab === 'history' && (nav.historyId || nav.editId)) { nav.historyId = null; nav.editId = null; saveNav(); render(); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  nav.tab = d.tab;
  saveNav();
  render();
  window.scrollTo(0, 0);
};

const settingsBtn = () => `<button class="icon-btn" data-a="settings" aria-label="Réglages et sauvegarde">${icon('sliders')}</button>`;
const pageHead = (title, eyebrow = '', right = settingsBtn()) => `
  <header class="page-head">
    <div>${eyebrow ? `<div class="eyebrow">${esc(eyebrow)}</div>` : ''}<h1>${esc(title)}</h1></div>
    <div class="head-actions">${right}</div>
  </header>`;
const miniBody = (ex) => bodySvg(ex?.primary || [], ex?.secondary || [], { labels: false, cls: 'mini' });
const exName = (id) => S.exById(id)?.name ?? 'Exercice supprimé';
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const { isTimed } = S;
// Volume (kg) ou, pour un travail uniquement en durée, temps d'effort cumulé.
const workIsTime = (st) => !st.volume && (st.secs ?? st.totalSecs) > 0;
const fmtWork = (st) => workIsTime(st) ? fmtSecs(st.secs ?? st.totalSecs) : fmtVolume(st.volume);
const workTile = (st) => statTile(workIsTime(st) ? 'Temps d’effort' : 'Volume', fmtWork(st));
// Série remplie (valeurs saisies) mais pas forcément validée.
const isFilled = (x, ex) => (isTimed(ex) ? x.secs > 0 : !!x.reps && (x.weight != null || !!ex?.bodyweight));

// ---------------------------------------------------------------------------
// Onglet Séance
// ---------------------------------------------------------------------------
function curSession() {
  if (nav.tab === 'history' && nav.editId) return S.sessionById(nav.editId);
  return S.activeSession();
}
function curIdx(s) {
  const i = nav.exIdx[s.id] ?? 0;
  return Math.min(Math.max(0, i), Math.max(0, s.exercises.length - 1));
}
function setIdx(s, i) { nav.exIdx[s.id] = i; saveNav(); }

function renderSessionTab() {
  const s = S.activeSession();
  return s ? renderWorkout(s, 'live') : renderStart();
}

function weekCount() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)).getTime();
  return S.doneSessions().filter((s) => s.startedAt >= start).length;
}

function backupReminderHTML() {
  const n = S.doneSessions().length;
  const last = state.meta.lastBackupAt;
  const days = last ? Math.floor((Date.now() - last) / 86400000) : null;
  if (n < 3 || (days !== null && days < 14)) return '';
  return `<div class="card notice warn">
    ${icon('shield')}
    <div><b>Pensez à sauvegarder</b>
      <p>Vos ${n} séances ne sont stockées que sur cet appareil. Dernière sauvegarde : ${days === null ? 'jamais' : `il y a ${days} jours`}.</p>
      <button class="btn sm" data-a="exportJSON">${icon('download')}Exporter une sauvegarde</button></div>
  </div>`;
}

function renderStart() {
  const wc = weekCount();
  const last = S.doneSessions()[0];
  const today = fmtDate(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' });
  return `${pageHead('Séance', today)}
  <section class="card hero">
    <div class="hero-kicker">${icon('bolt')}${wc ? `${plural(wc, 'séance')} cette semaine` : 'Aucune séance cette semaine pour l’instant'}</div>
    <h2 class="hero-title">On s’y met&nbsp;?</h2>
    <p class="muted">Lancez une séance libre ou démarrez l’un de vos modèles.</p>
    <button class="btn primary block lg" data-a="newSession">${icon('play')}Démarrer une séance</button>
  </section>
  ${backupReminderHTML()}
  <div class="section-head"><h3>Modèles</h3><button class="link-btn" data-a="newTemplate">${icon('plus')}Nouveau</button></div>
  ${state.templates.length ? state.templates.map(tplCard).join('') : `
    <div class="card empty">
      <p>Un modèle regroupe les exercices d’une séance type (par exemple « Push »). Vous le démarrez ensuite en un geste.</p>
      <button class="btn sm" data-a="newTemplate">${icon('plus')}Créer un modèle</button>
    </div>`}
  ${last ? `<div class="section-head"><h3>Dernière séance</h3></div>${sessionCard(last, true)}` : ''}`;
}

function tplCard(t) {
  const names = t.items.map((it) => S.exById(it.exerciseId)?.name).filter(Boolean);
  const sets = t.items.filter((it) => S.exById(it.exerciseId)).reduce((a, it) => a + (it.sets || 0), 0);
  return `<article class="card tpl">
    <button class="tpl-main" data-a="startTemplate" data-id="${t.id}">
      <span class="tpl-name">${esc(t.name)}</span>
      <span class="tpl-ex">${esc(names.join(' · ') || 'Aucun exercice')}</span>
      <span class="tpl-meta">${plural(names.length, 'exercice')} · ${sets} séries</span>
    </button>
    <div class="tpl-actions">
      <button class="btn sm soft" data-a="startTemplate" data-id="${t.id}">Démarrer</button>
      <button class="icon-btn" data-a="tplMenu" data-id="${t.id}" aria-label="Options du modèle ${esc(t.name)}">${icon('more')}</button>
    </div>
  </article>`;
}

function sessionCard(s, withRepeat = false) {
  const st = S.sessionStats(s);
  const d = new Date(s.startedAt);
  return `<article class="card sess">
    <button class="sess-main" data-a="openHistory" data-id="${s.id}">
      <span class="sess-date"><b>${d.getDate()}</b><small>${esc(fmtDate(s.startedAt, { month: 'short' }))}</small></span>
      <span class="sess-info">
        <span class="sess-name">${esc(s.name)}</span>
        <span class="sess-meta">${esc(fmtDate(s.startedAt, { weekday: 'long' }))} · ${fmtDuration(st.duration)} · ${plural(st.sets, 'série')}</span>
      </span>
      <span class="sess-vol">${fmtWork(st)}</span>
      ${icon('chevR', 'dim')}
    </button>
    ${withRepeat ? `<button class="btn sm block" data-a="duplicateSession" data-id="${s.id}">${icon('copy')}Refaire cette séance</button>` : ''}
  </article>`;
}

// ----- Séance en cours / édition -----
function renderWorkout(s, mode) {
  const idx = curIdx(s);
  const en = s.exercises[idx];
  const tot = s.exercises.reduce((a, e) => a + e.sets.length, 0);
  const dn = s.exercises.reduce((a, e) => a + S.doneSets(e).length, 0);
  const pct = tot ? Math.round((dn / tot) * 100) : 0;
  const tabs = s.exercises.map((e, i) => {
    const d = S.doneSets(e).length, t = e.sets.length;
    const complete = t && d === t;
    return `<button class="wk-tab ${i === idx ? 'on' : ''} ${complete ? 'complete' : ''}" data-a="selectEx" data-i="${i}" role="tab" aria-selected="${i === idx}">
      <span class="ring" style="--p:${t ? d / t : 0}">${complete ? icon('check') : `<span>${i + 1}</span>`}</span>
      <span class="wk-tab-txt"><span class="wk-tab-name">${esc(exName(e.exerciseId))}</span><span class="wk-tab-count">${d}/${t} séries</span></span>
    </button>`;
  }).join('');

  mounts.push(() => {
    const bar = document.getElementById('wkTabs');
    const on = bar?.querySelector('.wk-tab.on');
    if (bar && on) bar.scrollLeft = on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2;
  });

  return `
  <header class="wk-head">
    <div class="wk-top">
      ${mode === 'edit' ? `<button class="icon-btn" data-a="closeEdit" aria-label="Retour">${icon('chevL')}</button>` : ''}
      <button class="wk-title" data-a="renameSession" aria-label="Renommer la séance">
        <span class="wk-name">${esc(s.name)}</span>
        <span class="wk-sub">${mode === 'live'
          ? `<span id="elapsed">${fmtClock(Date.now() - s.startedAt)}</span> · ${dn}/${tot} séries`
          : `${esc(fmtDate(s.startedAt, { weekday: 'short', day: 'numeric', month: 'short' }))} · modification`}</span>
      </button>
      ${mode === 'live' ? timerCapHTML() : ''}
      <button class="icon-btn" data-a="sessionMenu" aria-label="Options de la séance">${icon('more')}</button>
    </div>
    <div class="wk-tabs" role="tablist" id="wkTabs">${tabs}
      <button class="wk-tab add" data-a="addExercises" aria-label="Ajouter des exercices">${icon('plus')}</button>
    </div>
    <div class="wk-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
  </header>
  <section class="wk-body">
    ${en ? renderEntry(s, en, idx, mode) : `
      <div class="card empty big">
        ${icon('dumbbell', 'xl')}
        <h3>Séance vide</h3>
        <p>Ajoutez les exercices prévus. Vous pourrez les réordonner à tout moment.</p>
        <button class="btn primary" data-a="addExercises">${icon('plus')}Ajouter des exercices</button>
      </div>`}
  </section>
  <div class="wk-foot">
    ${mode === 'live'
      ? `<button class="btn finish block" data-a="finishSession">${icon('flag')}Terminer la séance</button>`
      : `<button class="btn primary block" data-a="closeEdit">${icon('check')}Terminé</button>
         <p class="hint center">Chaque modification est enregistrée automatiquement.</p>`}
  </div>`;
}

function renderEntry(s, en, idx, mode) {
  const ex = S.exById(en.exerciseId) || { name: 'Exercice supprimé', primary: [], secondary: [], pattern: '', bodyweight: false };
  const last = S.lastPerformance(en.exerciseId, s.id, mode === 'edit' ? s.startedAt : Infinity);
  const rest = ex.rest || state.settings.restDefault;
  const rows = en.sets.map((st, j) => {
    const prev = en.sets[j - 1];
    const ph = last?.sets[j] || (prev && (prev.weight != null || prev.reps != null || prev.secs != null) ? prev : null) || last?.sets.at(-1) || null;
    return setRowHTML(st, j, idx, ex, ph);
  }).join('');
  const allDone = en.sets.length > 0 && en.sets.every((x) => x.done);
  const next = s.exercises[idx + 1];

  return `
  <div class="ex-head">
    <div class="ex-title">
      <h2>${esc(ex.name)}</h2>
      <p class="ex-meta">${ex.category === 'pilates' ? 'Pilates · ' : ''}${isTimed(ex) ? 'En durée · ' : ex.bodyweight ? 'Poids du corps · ' : ''}Repos ${fmtClock(rest * 1000)}</p>
    </div>
    <button class="icon-btn" data-a="entryMenu" data-i="${idx}" aria-label="Options de l’exercice">${icon('more')}</button>
  </div>

  <div class="card ex-info">
    <div class="ex-figure">${bodySvg(ex.primary, ex.secondary)}</div>
    <div class="ex-facts">
      <div class="pattern-chip">${patternSvg(ex.pattern)}<span>${esc(PATTERNS[ex.pattern]?.label ?? 'Mouvement')}</span></div>
      <div class="fact"><span class="label">Principaux</span><span>${esc(muscleList(ex.primary) || '—')}</span></div>
      ${ex.secondary?.length ? `<div class="fact"><span class="label">Secondaires</span><span class="muted">${esc(muscleList(ex.secondary))}</span></div>` : ''}
    </div>
  </div>

  <div class="card ex-last">
    <div class="label">${icon('history')}${last ? `Dernière fois · ${esc(relDay(last.session.startedAt))}` : 'Dernière fois'}</div>
    ${last
      ? `<div class="last-sets">${last.sets.map((x) => `<span class="pill">${esc(fmtSet(x, ex))}</span>`).join('')}</div>`
      : '<p class="muted small">Première fois : aucune donnée précédente pour cet exercice.</p>'}
  </div>

  <div class="card sets">
    <div class="sets-head" aria-hidden="true">
      <span>Série</span><span>${ex.bodyweight || isTimed(ex) ? 'Lest (kg)' : 'Charge (kg)'}</span><span>${isTimed(ex) ? 'Durée (s)' : 'Rép.'}</span><span></span><span></span>
    </div>
    ${rows || '<p class="muted small center pad">Aucune série pour l’instant.</p>'}
    <button class="btn ghost block add-set" data-a="addSet" data-i="${idx}">${icon('plus')}Ajouter une série</button>
    ${last ? '<p class="hint">Les valeurs grisées reprennent votre dernière séance : validez pour les conserver.</p>' : ''}
  </div>

  <label class="card note">
    <span class="label">${icon('note')}Note</span>
    <textarea data-in="note" data-i="${idx}" rows="2" placeholder="Réglages, sensations, tempo…">${esc(en.note || '')}</textarea>
  </label>

  ${next ? `<button class="btn ${allDone ? 'primary' : ''} block next-ex" data-a="selectEx" data-i="${idx + 1}">
      <span>Suivant : ${esc(exName(next.exerciseId))}</span>${icon('chevR')}</button>` : ''}`;
}

function setRowHTML(st, j, i, ex, ph) {
  const timed = isTimed(ex);
  const phW = ph?.weight != null ? fmtInput(ph.weight) : (ex.bodyweight || timed ? '0' : 'kg');
  const phR = timed ? (ph?.secs != null ? String(ph.secs) : 's') : (ph?.reps != null ? String(ph.reps) : 'rép.');
  const lab = ex.bodyweight || timed ? 'Lest' : 'Charge';
  return `<div class="set-row ${st.done ? 'done' : ''}">
    <span class="set-num">${j + 1}</span>
    <input class="num" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="next"
      data-in="weight" data-i="${i}" data-j="${j}" value="${esc(fmtInput(st.weight))}" placeholder="${esc(phW)}"
      aria-label="${lab} de la série ${j + 1}, en kilos">
    <input class="num" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" enterkeyhint="done"
      data-in="${timed ? 'secs' : 'reps'}" data-i="${i}" data-j="${j}" value="${(timed ? st.secs : st.reps) ?? ''}" placeholder="${esc(phR)}"
      aria-label="${timed ? 'Durée en secondes' : 'Répétitions'} de la série ${j + 1}">
    <button class="check ${st.done ? 'on' : ''}" data-a="toggleSet" data-i="${i}" data-j="${j}"
      aria-pressed="${st.done}" aria-label="${st.done ? 'Annuler la validation' : 'Valider'} de la série ${j + 1}">${icon('check')}</button>
    <button class="icon-btn sm ghost" data-a="setMenu" data-i="${i}" data-j="${j}" aria-label="Options de la série ${j + 1}">${icon('more')}</button>
  </div>`;
}

A.selectEx = (d) => {
  const s = curSession();
  setIdx(s, +d.i);
  render();
  if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'smooth' });
};

IN.weight = (d, t) => {
  const s = curSession();
  const st = s?.exercises[+d.i]?.sets[+d.j];
  if (!st) return;
  st.weight = parseNum(t.value);
  S.saveSession(s);
};
IN.reps = (d, t) => {
  const s = curSession();
  const st = s?.exercises[+d.i]?.sets[+d.j];
  if (!st) return;
  const n = parseNum(t.value);
  st.reps = n == null ? null : Math.round(n);
  S.saveSession(s);
};
IN.secs = (d, t) => {
  const s = curSession();
  const st = s?.exercises[+d.i]?.sets[+d.j];
  if (!st) return;
  const n = parseNum(t.value);
  st.secs = n == null ? null : Math.round(n);
  S.saveSession(s);
};
IN.note = (d, t) => {
  const s = curSession();
  if (!s?.exercises[+d.i]) return;
  s.exercises[+d.i].note = t.value;
  S.saveSession(s);
};

A.toggleSet = (d, b) => {
  const s = curSession();
  const en = s.exercises[+d.i];
  const st = en.sets[+d.j];
  const ex = S.exById(en.exerciseId);
  if (!st.done) {
    const [wIn, rIn] = b.closest('.set-row').querySelectorAll('input');
    if (st.weight == null) st.weight = parseNum(wIn.placeholder);
    if (isTimed(ex)) {
      if (st.secs == null) st.secs = parseNum(rIn.placeholder);
      if (!st.secs) { st.secs = null; toast('Indiquez la durée en secondes'); rIn.focus(); return; }
      st.secs = Math.round(st.secs);
      st.weight ??= 0;
    } else {
      if (st.reps == null) st.reps = parseNum(rIn.placeholder);
      if (!st.reps) { st.reps = null; toast('Indiquez le nombre de répétitions'); rIn.focus(); return; }
      if (st.weight == null) {
        if (ex?.bodyweight) st.weight = 0;
        else { toast('Indiquez la charge (0 si aucune)'); wIn.focus(); return; }
      }
      st.reps = Math.round(st.reps);
    }
    st.done = true;
    st.doneAt = Date.now();
    S.saveSession(s, true);
    if (s.status === 'active' && state.settings.autoRest) {
      timer.start(ex?.rest || state.settings.restDefault);
    }
  } else {
    st.done = false;
    st.doneAt = null;
    S.saveSession(s, true);
  }
  if (document.activeElement?.matches('input,textarea')) document.activeElement.blur();
  render();
};

A.addSet = (d) => {
  const s = curSession();
  const en = s.exercises[+d.i];
  const lastSet = en.sets.at(-1);
  en.sets.push(S.newSet(lastSet?.weight ?? null, lastSet?.reps ?? null, lastSet?.secs ?? null));
  S.saveSession(s, true);
  render();
};

A.setMenu = (d) => {
  const s = curSession();
  const en = s.exercises[+d.i];
  const j = +d.j;
  actionSheet({
    title: `Série ${j + 1}`,
    items: [
      { label: 'Dupliquer la série', icon: 'copy', fn: () => {
        const src = en.sets[j];
        en.sets.splice(j + 1, 0, S.newSet(src.weight, src.reps, src.secs ?? null));
        S.saveSession(s, true); render();
      } },
      { label: 'Supprimer la série', icon: 'trash', danger: true, fn: () => {
        const [rm] = en.sets.splice(j, 1);
        S.saveSession(s, true); render();
        toast('Série supprimée', { action: { label: 'Annuler', fn: () => {
          en.sets.splice(j, 0, rm); S.saveSession(s, true); render();
        } } });
      } },
    ],
  });
};

A.entryMenu = (d) => {
  const s = curSession();
  const i = +d.i;
  const en = s.exercises[i];
  const ex = S.exById(en.exerciseId);
  actionSheet({
    title: ex?.name ?? 'Exercice',
    items: [
      ex && { label: 'Fiche et records', icon: 'info', fn: () => openExerciseDetail(ex.id) },
      { label: 'Réorganiser les exercices', icon: 'reorder', fn: () => openReorder(s) },
      { label: 'Retirer de la séance', icon: 'trash', danger: true, fn: () => {
        const [rm] = s.exercises.splice(i, 1);
        setIdx(s, Math.max(0, Math.min(i, s.exercises.length - 1)));
        S.saveSession(s, true); render();
        toast('Exercice retiré', { action: { label: 'Annuler', fn: () => {
          s.exercises.splice(i, 0, rm); setIdx(s, i); S.saveSession(s, true); render();
        } } });
      } },
    ].filter(Boolean),
  });
};

A.sessionMenu = () => {
  const s = curSession();
  const live = s.status === 'active';
  const items = [
    { label: 'Renommer', icon: 'edit', fn: () => A.renameSession() },
    { label: 'Ajouter des exercices', icon: 'plus', fn: () => A.addExercises() },
    { label: 'Réorganiser les exercices', icon: 'reorder', fn: () => openReorder(s) },
    { label: 'Enregistrer comme modèle', icon: 'copy', fn: () => saveAsTemplate(s) },
  ];
  items.push(live
    ? { label: 'Modifier l’heure de début', icon: 'calendar', fn: () => editSessionDate(s) }
    : { label: 'Modifier la date et la durée', icon: 'calendar', fn: () => editSessionDate(s) });
  items.push(live
    ? { label: 'Abandonner la séance', icon: 'trash', danger: true, fn: () => abandonSession(s) }
    : { label: 'Supprimer la séance', icon: 'trash', danger: true, fn: () => deleteSessionFlow(s.id) });
  actionSheet({ title: s.name, items });
};

A.renameSession = async () => {
  const s = curSession();
  const v = await promptSheet({ title: 'Renommer la séance', label: 'Nom', value: s.name });
  if (!v) return;
  s.name = v;
  S.saveSession(s, true);
  render();
};

A.addExercises = () => {
  const s = curSession();
  pickExercises({
    onDone: (ids) => {
      const start = s.exercises.length;
      ids.forEach((id) => s.exercises.push(S.newEntry(id, 3)));
      setIdx(s, start);
      S.saveSession(s, true);
      render();
    },
  });
};

function openReorder(s) {
  const current = s.exercises[curIdx(s)];
  const body = () => `
    <p class="sheet-msg">Utilisez les flèches pour changer l’ordre des exercices.</p>
    <div class="reorder">${s.exercises.map((e, i) => `
      <div class="ro-row">
        <span class="ro-num">${i + 1}</span>
        <span class="ro-name">${esc(exName(e.exerciseId))}</span>
        <button class="icon-btn sm" data-sa="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Monter">${icon('up')}</button>
        <button class="icon-btn sm" data-sa="down" data-i="${i}" ${i === s.exercises.length - 1 ? 'disabled' : ''} aria-label="Descendre">${icon('down')}</button>
      </div>`).join('')}</div>`;
  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= s.exercises.length) return;
    [s.exercises[i], s.exercises[j]] = [s.exercises[j], s.exercises[i]];
    S.saveSession(s, true);
  };
  openSheet({
    title: 'Ordre des exercices',
    body: body(),
    footer: '<button class="btn primary block" data-sa="__close">OK</button>',
    actions: {
      up: (d, b, api) => { move(+d.i, -1); api.setBody(body()); },
      down: (d, b, api) => { move(+d.i, 1); api.setBody(body()); },
    },
    onClose: () => { setIdx(s, Math.max(0, s.exercises.indexOf(current))); render(); },
  });
}

async function saveAsTemplate(s) {
  const name = await promptSheet({ title: 'Nouveau modèle', label: 'Nom du modèle', value: s.name, confirmLabel: 'Créer le modèle' });
  if (!name) return;
  await S.saveTemplate({
    id: S.uid(), name,
    items: s.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: Math.max(1, e.sets.length) })),
  });
  toast(`Modèle « ${name} » créé`);
}

async function abandonSession(s) {
  const ok = await confirmSheet({
    title: 'Abandonner la séance ?',
    message: 'La séance en cours et toutes ses séries seront supprimées.',
    confirmLabel: 'Abandonner', danger: true,
  });
  if (!ok) return;
  await S.deleteSession(s.id);
  timer.reset();
  updateWakeLock();
  render();
  toast('Séance abandonnée');
}

// ----- Créer une séance -----
const defaultName = () => `Séance du ${fmtDate(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' })}`;

async function guardActive() {
  const a = S.activeSession();
  if (!a) return true;
  const go = await confirmSheet({
    title: 'Une séance est en cours',
    message: `« ${a.name} » n’est pas terminée. Terminez-la ou abandonnez-la avant d’en démarrer une autre.`,
    confirmLabel: 'Reprendre la séance en cours', cancelLabel: 'Fermer',
  });
  if (go) { nav.tab = 'session'; nav.editId = null; saveNav(); render(); window.scrollTo(0, 0); }
  return false;
}

function createSession(name, entries = [], templateId = null) {
  const now = Date.now();
  const s = { id: S.uid(), name, status: 'active', startedAt: now, endedAt: null, templateId, exercises: entries, createdAt: now };
  S.saveSession(s, true);
  nav.tab = 'session';
  nav.exIdx[s.id] = 0;
  saveNav();
  timer.reset();
  render();
  window.scrollTo(0, 0);
  updateWakeLock();
  return s;
}

A.newSession = async () => {
  if (!(await guardActive())) return;
  const name = await promptSheet({ title: 'Nouvelle séance', label: 'Nom de la séance', value: defaultName(), confirmLabel: 'Choisir les exercices' });
  if (name === null) return;
  const s = createSession(name || defaultName());
  pickExercises({
    onDone: (ids) => {
      ids.forEach((id) => s.exercises.push(S.newEntry(id, 3)));
      S.saveSession(s, true);
      render();
    },
  });
};

A.startTemplate = async (d) => {
  const t = state.templates.find((x) => x.id === d.id);
  if (!t || !(await guardActive())) return;
  const entries = t.items.filter((it) => S.exById(it.exerciseId)).map((it) => S.newEntry(it.exerciseId, it.sets || 3));
  createSession(t.name, entries, t.id);
};

A.duplicateSession = async (d) => {
  const src = S.sessionById(d.id);
  if (!src || !(await guardActive())) return;
  const entries = src.exercises.filter((e) => S.exById(e.exerciseId)).map((e) => {
    const sets = S.doneSets(e).map((x) => S.newSet(x.weight, x.reps, x.secs ?? null));
    return { ...S.newEntry(e.exerciseId, 3), sets: sets.length ? sets : S.newEntry(e.exerciseId, 3).sets };
  });
  createSession(src.name, entries, src.templateId);
  toast('Séance dupliquée : ajustez puis validez vos séries');
};

// ----- Terminer -----
A.finishSession = () => {
  const s = S.activeSession();
  if (!s) return;
  const st = S.sessionStats(s);
  const pendingFilled = s.exercises.reduce((a, e) => {
    const ex = S.exById(e.exerciseId);
    return a + e.sets.filter((x) => !x.done && isFilled(x, ex)).length;
  }, 0);
  if (!st.sets && !pendingFilled) {
    confirmSheet({
      title: 'Aucune série validée',
      message: 'Cette séance ne contient aucune série validée. Voulez-vous l’abandonner ?',
      confirmLabel: 'Abandonner la séance', danger: true, cancelLabel: 'Continuer la séance',
    }).then(async (ok) => {
      if (!ok) return;
      await S.deleteSession(s.id); timer.reset(); updateWakeLock(); render();
    });
    return;
  }
  openSheet({
    title: 'Terminer la séance',
    body: `
      <div class="stats3">
        ${statTile('Durée', fmtDuration(st.duration))}
        ${statTile('Séries validées', st.sets)}
        ${workTile(st)}
      </div>
      ${pendingFilled ? `
        <label class="switch-row">
          <span>Valider aussi ${plural(pendingFilled, 'série')} remplie${pendingFilled > 1 ? 's' : ''} mais non cochée${pendingFilled > 1 ? 's' : ''}
            <small>Sinon elles restent dans la séance sans être comptées.</small></span>
          <input type="checkbox" class="switch" id="valFilled" checked>
        </label>` : ''}
      <p class="hint">Les séries vides sont retirées. Vous pourrez corriger la séance depuis l’historique.</p>`,
    footer: `<button class="btn primary block" data-sa="finish">${icon('check')}Terminer et enregistrer</button>
             <button class="btn ghost block" data-sa="__close">Continuer la séance</button>`,
    actions: {
      finish: (d, b, api) => { const v = api.q('#valFilled')?.checked ?? false; api.close(); completeSession(s, v); },
    },
  });
};

async function completeSession(s, validateFilled) {
  const now = Date.now();
  for (const e of s.exercises) {
    const ex = S.exById(e.exerciseId);
    for (const x of e.sets) {
      if (!x.done && validateFilled && isFilled(x, ex)) {
        x.weight ??= 0; x.done = true; x.doneAt = now;
      }
    }
    e.sets = e.sets.filter((x) => x.done || x.reps != null || x.weight != null || x.secs != null);
  }
  s.exercises = s.exercises.filter((e) => e.sets.length);
  s.status = 'done';
  s.endedAt = now;
  await S.saveSession(s, true);
  timer.reset();
  updateWakeLock();
  render();
  showSummary(s);
}

function showSummary(s) {
  const st = S.sessionStats(s);
  const prs = S.sessionRecords(s);
  const first = prs[0]?.ex.id || s.exercises[0]?.exerciseId;
  openSheet({
    title: 'Séance enregistrée',
    body: `
      <p class="sheet-msg">${esc(s.name)} · ${esc(fmtDateLong(s.startedAt))}</p>
      <div class="stats3">
        ${statTile('Durée', fmtDuration(st.duration))}
        ${statTile('Séries', st.sets)}
        ${workTile(st)}
      </div>
      ${prs.length ? `<div class="pr-list">${prs.map(prHTML).join('')}</div>` : '<p class="hint">Continuez : chaque séance enrichit vos courbes de progression.</p>'}`,
    footer: `<button class="btn primary block" data-sa="progress">${icon('chart')}Voir ma progression</button>
             <button class="btn ghost block" data-sa="detail">Voir le détail de la séance</button>`,
    actions: {
      progress: (d, b, api) => { api.close(); nav.tab = 'progress'; nav.progressEx = first; nav.metric = null; saveNav(); render(); window.scrollTo(0, 0); },
      detail: (d, b, api) => { api.close(); nav.tab = 'history'; nav.historyId = s.id; nav.editId = null; saveNav(); render(); window.scrollTo(0, 0); },
    },
  });
}

function prHTML(p) {
  const what = p.kind === 'weight' ? `${fmtNum(p.value)} kg (avant ${fmtNum(p.prev)} kg)`
    : p.kind === 'reps' ? `${p.value} répétitions (avant ${p.prev})`
    : p.kind === 'secs' ? `${fmtSecs(p.value)} tenus (avant ${fmtSecs(p.prev)})`
    : p.kind === 'totalSecs' ? `${fmtSecs(p.value)} au total (avant ${fmtSecs(p.prev)})`
    : `${fmtVolume(p.value)} de volume (avant ${fmtVolume(p.prev)})`;
  return `<div class="pr">${icon('trophy')}<div><b>${esc(p.ex.name)}</b><span>${esc(what)}</span></div></div>`;
}

const statTile = (label, value, sub = '') =>
  `<div class="stat"><span class="stat-val">${esc(String(value))}</span><span class="stat-lab">${esc(label)}</span>${sub ? `<span class="stat-sub">${esc(sub)}</span>` : ''}</div>`;

// ---------------------------------------------------------------------------
// Minuteur
// ---------------------------------------------------------------------------
let timerSheet = null;

function timerLabel() {
  const t = timer.state;
  if (t.status === 'idle') return 'Repos';
  if (t.status === 'done') return 'Terminé';
  return fmtClock(timer.remaining());
}
const timerCapHTML = () =>
  `<button class="timer-cap ${timer.state.status}" id="timerCap" data-a="openTimer" aria-label="Minuteur de repos">${icon('timer')}<span id="timerTxt">${timerLabel()}</span></button>`;

function updateTimerUI() {
  const t = timer.state;
  const cap = document.getElementById('timerCap');
  if (cap) {
    cap.className = `timer-cap ${t.status}`;
    document.getElementById('timerTxt').textContent = timerLabel();
  }
  const badge = document.getElementById('tabBadge');
  if (badge) {
    const show = (t.status === 'running' || t.status === 'paused' || t.status === 'done') && nav.tab !== 'session' && !!S.activeSession();
    badge.hidden = !show;
    badge.className = `tab-badge ${t.status}`;
    badge.textContent = t.status === 'done' ? '0:00' : fmtClock(timer.remaining());
  }
  if (timerSheet) updateTimerSheet();
}

const RING_C = 2 * Math.PI * 88;

function timerSheetBody() {
  const st = state.settings;
  return `
    <div class="ts-dial">
      <svg viewBox="0 0 200 200" class="ts-ring" aria-hidden="true">
        <circle cx="100" cy="100" r="88" class="ts-track"/>
        <circle cx="100" cy="100" r="88" class="ts-prog" id="tsRing" stroke-dasharray="${RING_C.toFixed(1)}" stroke-dashoffset="0"/>
      </svg>
      <div class="ts-center">
        <span class="ts-clock" id="tsClock" role="timer" aria-live="off"></span>
        <span class="ts-status" id="tsStatus"></span>
      </div>
    </div>
    <div class="ts-controls">
      <button class="btn round" data-sa="reset" aria-label="Réinitialiser">${icon('reset')}</button>
      <button class="btn primary round big" data-sa="main" id="tsMain" aria-label="Démarrer"></button>
      <button class="btn round txt" data-sa="add30" aria-label="Ajouter 30 secondes">+30 s</button>
    </div>
    <div class="field"><span>Démarrer avec</span>
      <div class="chips wrap">${[60, 90, 120, 180].map((sec) => `<button class="chip" data-sa="preset" data-sec="${sec}">${fmtClock(sec * 1000)}</button>`).join('')}</div>
    </div>
    <div class="field"><span>Durée personnalisée</span>
      <div class="stepper">
        <button class="icon-btn" data-sa="dur" data-delta="-15" aria-label="Moins 15 secondes">−</button>
        <span id="tsDur"></span>
        <button class="icon-btn" data-sa="dur" data-delta="15" aria-label="Plus 15 secondes">+</button>
      </div>
    </div>
    <label class="switch-row"><span>Démarrage automatique<small>Lance le repos dès qu’une série est validée.</small></span>
      <input type="checkbox" class="switch" data-setting="autoRest" ${st.autoRest ? 'checked' : ''}></label>
    <div class="notice subtle">${icon('info')}<p>Sur iPhone, une web app est mise en pause en arrière-plan ou écran verrouillé : l’alerte ne peut pas sonner à ce moment-là. Le décompte reste exact et l’alerte se déclenche dès votre retour.${'wakeLock' in navigator ? ' L’option « Garder l’écran allumé » des réglages évite ce cas.' : ''}</p></div>`;
}

function updateTimerSheet() {
  const api = timerSheet;
  const t = timer.state;
  const clock = api.q('#tsClock');
  if (!clock) return;
  clock.textContent = fmtClock(timer.remaining());
  api.q('#tsStatus').textContent = { idle: 'Prêt', running: 'En cours', paused: 'En pause', done: 'Repos terminé' }[t.status];
  api.q('#tsRing').setAttribute('stroke-dashoffset', (RING_C * (1 - timer.progress())).toFixed(1));
  const main = api.q('#tsMain');
  const [ic, lab] = t.status === 'running' ? ['pause', 'Pause'] : t.status === 'paused' ? ['play', 'Reprendre'] : ['play', 'Démarrer'];
  if (main.dataset.state !== t.status) { main.innerHTML = icon(ic); main.dataset.state = t.status; main.setAttribute('aria-label', lab); }
  api.q('#tsDur').textContent = fmtClock(t.duration * 1000);
  api.el.querySelector('.ts-dial').classList.toggle('done', t.status === 'done');
}

A.openTimer = () => {
  timerSheet = openSheet({
    title: 'Minuteur de repos',
    cls: 'timer-sheet',
    body: timerSheetBody(),
    actions: {
      main: () => {
        const t = timer.state;
        if (t.status === 'running') timer.pause();
        else if (t.status === 'paused') timer.resume();
        else timer.start(t.duration);
      },
      reset: () => timer.reset(),
      add30: () => timer.add(30),
      preset: (d) => timer.start(+d.sec),
      dur: (d) => {
        const t = timer.state;
        if (t.status === 'running' || t.status === 'paused') timer.add(+d.delta);
        else timer.setDuration(t.duration + +d.delta);
      },
    },
    onMount: (api) => {
      api.qa('[data-setting]').forEach((inp) => inp.addEventListener('change', () => applySetting(inp)));
      timerSheet = api;
      updateTimerSheet();
    },
    onClose: () => { timerSheet = null; },
  });
};

timer.on(updateTimerUI);

// ---------------------------------------------------------------------------
// Choix et gestion des exercices
// ---------------------------------------------------------------------------
const exSub = (ex) => [muscleList(ex.primary), ex.category === 'pilates' ? 'Pilates' : '', isTimed(ex) ? 'En durée' : ex.bodyweight ? 'Poids du corps' : '']
  .filter(Boolean).join(' · ');
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function filterExercises(q, g) {
  const nq = norm(q.trim());
  const muscles = GROUPS[g]?.muscles;
  return state.exercises
    .filter((e) => !e.archived)
    .filter((e) => (g === 'pilates' ? e.category === 'pilates' : true))
    .filter((e) => !nq || norm(e.name).includes(nq))
    .filter((e) => !muscles || e.primary?.some((m) => muscles.includes(m)))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

const groupChips = (active, attr) =>
  `<button class="chip ${active === 'all' ? 'on' : ''}" ${attr}="all">Tous</button>` +
  `<button class="chip ${active === 'pilates' ? 'on' : ''}" ${attr}="pilates">Pilates</button>` +
  Object.entries(GROUPS).map(([k, g]) => `<button class="chip ${active === k ? 'on' : ''}" ${attr}="${k}">${g.label}</button>`).join('');

function pickExercises({ title = 'Ajouter des exercices', onDone }) {
  const selected = [];
  let q = '', g = 'all';
  const listHTML = () => {
    const items = filterExercises(q, g);
    const rows = items.map((ex) => {
      const k = selected.indexOf(ex.id);
      return `<button class="pick-row ${k >= 0 ? 'on' : ''}" data-sa="toggle" data-id="${ex.id}" aria-pressed="${k >= 0}">
        ${miniBody(ex)}
        <span class="pick-txt"><span class="pick-name">${esc(ex.name)}</span><span class="pick-sub">${esc(exSub(ex))}</span></span>
        <span class="pick-check">${k >= 0 ? k + 1 : ''}</span>
      </button>`;
    }).join('');
    const create = `<button class="pick-row create" data-sa="create">${icon('plus')}<span class="pick-txt"><span class="pick-name">${q.trim() ? `Créer « ${esc(q.trim())} »` : 'Créer un exercice'}</span></span></button>`;
    return (rows || '<p class="muted small center pad">Aucun exercice trouvé.</p>') + create;
  };
  const footer = () => `<button class="btn primary block" data-sa="done" ${selected.length ? '' : 'disabled'}>
      ${selected.length ? `Ajouter ${plural(selected.length, 'exercice')}` : 'Sélectionnez des exercices'}</button>`;
  const refresh = (api) => { api.q('#pickList').innerHTML = listHTML(); api.setFooter(footer()); };

  openSheet({
    title,
    cls: 'tall',
    body: `
      <div class="search">${icon('search')}<input class="input" type="search" id="pickQ" placeholder="Rechercher" autocomplete="off"></div>
      <div class="chips scroll" id="pickG">${groupChips('all', 'data-sa="grp" data-g')}</div>
      <div class="pick-list" id="pickList">${listHTML()}</div>`,
    footer: footer(),
    actions: {
      toggle: (d, b, api) => {
        const k = selected.indexOf(d.id);
        if (k >= 0) selected.splice(k, 1); else selected.push(d.id);
        refresh(api);
      },
      grp: (d, b, api) => {
        g = d.g;
        api.qa('#pickG .chip').forEach((c) => c.classList.toggle('on', c.dataset.g === g));
        refresh(api);
      },
      create: (d, b, api) => {
        openExerciseEditor(null, (ex) => { selected.push(ex.id); q = ''; api.q('#pickQ').value = ''; refresh(api); }, q.trim());
      },
      done: (d, b, api) => { const ids = [...selected]; api.close(); onDone(ids); },
    },
    onMount: (api) => {
      api.q('#pickQ').addEventListener('input', (e) => { q = e.target.value; api.q('#pickList').innerHTML = listHTML(); });
    },
  });
}

function openExerciseEditor(ex, onSaved, prefillName = '') {
  const isNew = !ex;
  const draft = ex ? structuredClone(ex) : {
    id: S.uid(), name: prefillName, primary: [], secondary: [], pattern: 'pushH', bodyweight: false, rest: null, mode: 'reps', category: 'muscu',
  };
  draft.mode ??= 'reps';
  draft.category ??= 'muscu';
  const modeLocked = !isNew && S.exerciseUsage(draft.id) > 0;
  const chip = (attr, k, label, on) => `<button class="chip ${on ? 'on' : ''}" data-sa="${attr}" data-k="${k}">${label}</button>`;
  const restChoices = [[0, 'Par défaut'], [60, '1:00'], [90, '1:30'], [120, '2:00'], [150, '2:30'], [180, '3:00'], [240, '4:00']];
  openSheet({
    title: isNew ? 'Nouvel exercice' : 'Modifier l’exercice',
    cls: 'tall',
    body: `
      <label class="field"><span>Nom</span>
        <input class="input" id="exName" value="${esc(draft.name)}" maxlength="60" placeholder="Ex. Développé couché" autocomplete="off"></label>
      <div class="ed-preview" id="exPreview">${bodySvg(draft.primary, draft.secondary)}</div>
      <div class="field"><span>Muscles principaux</span>
        <div class="chips wrap">${Object.entries(MUSCLES).map(([k, l]) => chip('pri', k, l, draft.primary.includes(k))).join('')}</div></div>
      <div class="field"><span>Muscles secondaires</span>
        <div class="chips wrap">${Object.entries(MUSCLES).map(([k, l]) => chip('sec', k, l, draft.secondary.includes(k))).join('')}</div></div>
      <div class="field"><span>Type de mouvement</span>
        <div class="chips wrap">${Object.entries(PATTERNS).map(([k, p]) => `<button class="chip icon-chip ${draft.pattern === k ? 'on' : ''}" data-sa="pat" data-k="${k}">${patternSvg(k)}${p.label}</button>`).join('')}</div></div>
      <div class="field"><span>Mesure des séries</span>
        <div class="seg">${[['reps', 'Répétitions'], ['time', 'Durée (secondes)']].map(([k, l]) => `<button class="${draft.mode === k ? 'on' : ''}" data-sa="mode" data-k="${k}" ${modeLocked ? 'disabled' : ''}>${l}</button>`).join('')}</div>
        <small class="hint">${modeLocked ? 'Cet exercice figure déjà dans des séances : sa mesure ne peut plus changer.' : 'En durée : chaque série se note en secondes (gainage, Pilates, isométrie…).'}</small></div>
      <div class="field"><span>Catégorie</span>
        <div class="chips wrap">${Object.entries(CATEGORIES).map(([k, l]) => chip('cat', k, l, draft.category === k)).join('')}</div></div>
      <label class="switch-row"><span>Exercice au poids du corps<small>La charge saisie devient un lest facultatif.</small></span>
        <input type="checkbox" class="switch" id="exBw" ${draft.bodyweight ? 'checked' : ''}></label>
      <div class="field"><span>Repos après chaque série</span>
        <div class="chips wrap">${restChoices.map(([v, l]) => chip('rest', v, v ? l : `${l} (${fmtClock(state.settings.restDefault * 1000)})`, (draft.rest || 0) === v)).join('')}</div></div>`,
    footer: `<button class="btn primary block" data-sa="save">${isNew ? 'Créer l’exercice' : 'Enregistrer'}</button>`,
    actions: {
      pri: (d, b, api) => toggleMuscle(api, 'primary', 'secondary', d.k),
      sec: (d, b, api) => toggleMuscle(api, 'secondary', 'primary', d.k),
      mode: (d, b, api) => { if (modeLocked) return; draft.mode = d.k; api.qa('[data-sa="mode"]').forEach((c) => c.classList.toggle('on', c.dataset.k === d.k)); },
      cat: (d, b, api) => { draft.category = d.k; api.qa('[data-sa="cat"]').forEach((c) => c.classList.toggle('on', c.dataset.k === d.k)); },
      pat: (d, b, api) => { draft.pattern = d.k; api.qa('[data-sa="pat"]').forEach((c) => c.classList.toggle('on', c.dataset.k === d.k)); },
      rest: (d, b, api) => { draft.rest = +d.k || null; api.qa('[data-sa="rest"]').forEach((c) => c.classList.toggle('on', +c.dataset.k === (draft.rest || 0))); },
      save: async (d, b, api) => {
        draft.name = api.q('#exName').value.trim();
        draft.bodyweight = api.q('#exBw').checked;
        if (!draft.name) { toast('Donnez un nom à l’exercice'); api.q('#exName').focus(); return; }
        if (!draft.primary.length) { toast('Choisissez au moins un muscle principal'); return; }
        if (state.exercises.some((e) => e.id !== draft.id && !e.archived && norm(e.name) === norm(draft.name))) {
          toast('Un exercice porte déjà ce nom'); return;
        }
        await S.saveExercise(draft);
        api.close();
        onSaved?.(draft);
        render();
        toast(isNew ? 'Exercice créé' : 'Exercice mis à jour');
      },
    },
    onMount: (api) => { if (isNew && !prefillName) setTimeout(() => api.q('#exName').focus(), 80); },
  });

  function toggleMuscle(api, list, other, k) {
    const i = draft[list].indexOf(k);
    if (i >= 0) draft[list].splice(i, 1); else draft[list].push(k);
    draft[other] = draft[other].filter((m) => m !== k);
    api.qa('[data-sa="pri"]').forEach((c) => c.classList.toggle('on', draft.primary.includes(c.dataset.k)));
    api.qa('[data-sa="sec"]').forEach((c) => c.classList.toggle('on', draft.secondary.includes(c.dataset.k)));
    api.q('#exPreview').innerHTML = bodySvg(draft.primary, draft.secondary);
  }
}

function openExerciseDetail(id) {
  const ex = S.exById(id);
  if (!ex) return;
  const rec = S.records(id);
  const last = S.lastPerformance(id);
  openSheet({
    title: ex.name,
    cls: 'tall',
    body: `
      <div class="card ex-info flat">
        <div class="ex-figure">${bodySvg(ex.primary, ex.secondary)}</div>
        <div class="ex-facts">
          <div class="pattern-chip">${patternSvg(ex.pattern)}<span>${esc(PATTERNS[ex.pattern]?.label ?? '')}</span></div>
          <div class="fact"><span class="label">Principaux</span><span>${esc(muscleList(ex.primary))}</span></div>
          ${ex.secondary?.length ? `<div class="fact"><span class="label">Secondaires</span><span class="muted">${esc(muscleList(ex.secondary))}</span></div>` : ''}
          <div class="fact"><span class="label">Mesure</span><span>${isTimed(ex) ? 'Durée (secondes)' : 'Répétitions'}${ex.bodyweight ? ' · Poids du corps' : ''}${ex.category === 'pilates' ? ' · Pilates' : ''}</span></div>
          <div class="fact"><span class="label">Repos</span><span>${fmtClock((ex.rest || state.settings.restDefault) * 1000)}</span></div>
        </div>
      </div>
      ${rec.sessions ? `<h3 class="sub">Records personnels</h3>${recordsHTML(ex, rec)}` : '<p class="hint">Aucune séance enregistrée avec cet exercice pour le moment.</p>'}
      ${last ? `<h3 class="sub">Dernière fois · ${esc(relDay(last.session.startedAt))}</h3>
        <div class="last-sets">${last.sets.map((x) => `<span class="pill">${esc(fmtSet(x, ex))}</span>`).join('')}</div>` : ''}`,
    footer: `
      ${rec.sessions ? `<button class="btn primary block" data-sa="progress">${icon('chart')}Voir la progression</button>` : ''}
      <div class="row2">
        <button class="btn block" data-sa="edit">${icon('edit')}Modifier</button>
        <button class="btn block danger" data-sa="del">${icon('trash')}Supprimer</button>
      </div>`,
    actions: {
      progress: (d, b, api) => { closeAllSheets(); nav.tab = 'progress'; nav.progressEx = id; nav.metric = null; saveNav(); render(); window.scrollTo(0, 0); },
      edit: (d, b, api) => { api.close(); openExerciseEditor(ex); },
      del: async (d, b, api) => {
        const used = S.exerciseUsage(id);
        if (used) {
          const ok = await confirmSheet({
            title: 'Masquer cet exercice ?',
            message: `Il apparaît dans ${plural(used, 'séance')}. Il sera retiré des listes, mais votre historique et vos courbes sont conservés.`,
            confirmLabel: 'Masquer l’exercice', danger: true,
          });
          if (!ok) return;
          ex.archived = true;
          await S.saveExercise(ex);
        } else {
          const ok = await confirmSheet({ title: 'Supprimer cet exercice ?', message: 'Cette action est définitive.', confirmLabel: 'Supprimer', danger: true });
          if (!ok) return;
          await S.deleteExercise(id);
        }
        api.close();
        render();
        toast('Exercice supprimé');
      },
    },
  });
}

function recordsHTML(ex, rec) {
  const tiles = [];
  if (isTimed(ex)) {
    if (rec.longest) tiles.push(statTile('Durée max', fmtSecs(rec.longest.secs), `${rec.longest.weight ? `avec ${fmtNum(rec.longest.weight)} kg · ` : ''}${fmtDate(rec.longest.date)}`));
    if (rec.totalSecs) tiles.push(statTile('Meilleur total', fmtSecs(rec.totalSecs.value), `en une séance · ${fmtDate(rec.totalSecs.date)}`));
    tiles.push(statTile('Séances', rec.sessions, 'avec cet exercice'));
    return `<div class="rec-grid">${tiles.join('')}</div>`;
  }
  if (!ex.bodyweight || rec.heaviest?.weight) {
    tiles.push(statTile('Charge max', `${fmtNum(rec.heaviest.weight)} kg`, `× ${rec.heaviest.reps} · ${fmtDate(rec.heaviest.date)}`));
  }
  if (rec.e1rm) tiles.push(statTile('1RM estimé', `${fmtNum(Math.round(rec.e1rm.value * 10) / 10)} kg`, `d’après ${fmtNum(rec.e1rm.weight)} × ${rec.e1rm.reps}`));
  if (rec.maxReps) tiles.push(statTile('Max de répétitions', rec.maxReps.reps, rec.maxReps.weight ? `à ${fmtNum(rec.maxReps.weight)} kg` : 'en une série'));
  if (rec.volume?.value) tiles.push(statTile('Meilleur volume', fmtVolume(rec.volume.value), fmtDate(rec.volume.date)));
  return `<div class="rec-grid">${tiles.join('')}</div>`;
}

// ---------------------------------------------------------------------------
// Modèles
// ---------------------------------------------------------------------------
A.newTemplate = () => openTemplateEditor(null);

A.tplMenu = (d) => {
  const t = state.templates.find((x) => x.id === d.id);
  if (!t) return;
  actionSheet({
    title: t.name,
    items: [
      { label: 'Démarrer', icon: 'play', fn: () => A.startTemplate({ id: t.id }) },
      { label: 'Modifier', icon: 'edit', fn: () => openTemplateEditor(t) },
      { label: 'Dupliquer', icon: 'copy', fn: async () => {
        await S.saveTemplate({ ...structuredClone(t), id: S.uid(), name: `${t.name} (copie)`, createdAt: undefined, order: undefined });
        render(); toast('Modèle dupliqué');
      } },
      { label: 'Supprimer', icon: 'trash', danger: true, fn: async () => {
        const ok = await confirmSheet({ title: 'Supprimer ce modèle ?', message: `« ${t.name} » sera supprimé. Vos séances passées ne sont pas touchées.`, confirmLabel: 'Supprimer', danger: true });
        if (!ok) return;
        await S.deleteTemplate(t.id); render(); toast('Modèle supprimé');
      } },
    ],
  });
};

function openTemplateEditor(t) {
  const isNew = !t;
  const draft = t ? structuredClone(t) : { id: S.uid(), name: '', items: [] };
  draft.items = draft.items.filter((it) => S.exById(it.exerciseId));
  const itemsHTML = () => draft.items.length ? draft.items.map((it, i) => `
    <div class="tpl-row">
      <div class="tpl-row-main">
        <span class="ro-num">${i + 1}</span>
        <span class="ro-name">${esc(exName(it.exerciseId))}</span>
        <button class="icon-btn sm ghost" data-sa="rm" data-i="${i}" aria-label="Retirer">${icon('x')}</button>
      </div>
      <div class="tpl-row-ctl">
        <div class="stepper sm">
          <button class="icon-btn sm" data-sa="sets" data-i="${i}" data-d="-1" aria-label="Moins de séries">−</button>
          <span>${plural(it.sets, 'série')}</span>
          <button class="icon-btn sm" data-sa="sets" data-i="${i}" data-d="1" aria-label="Plus de séries">+</button>
        </div>
        <button class="icon-btn sm" data-sa="mv" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Monter">${icon('up')}</button>
        <button class="icon-btn sm" data-sa="mv" data-i="${i}" data-d="1" ${i === draft.items.length - 1 ? 'disabled' : ''} aria-label="Descendre">${icon('down')}</button>
      </div>
    </div>`).join('') : '<p class="muted small center pad">Aucun exercice pour l’instant.</p>';
  const refresh = (api) => { api.q('#tplItems').innerHTML = itemsHTML(); };

  openSheet({
    title: isNew ? 'Nouveau modèle' : 'Modifier le modèle',
    cls: 'tall',
    body: `
      <label class="field"><span>Nom du modèle</span>
        <input class="input" id="tplName" value="${esc(draft.name)}" maxlength="60" placeholder="Ex. Push, Haut du corps…" autocomplete="off"></label>
      <div class="field"><span>Exercices</span><div id="tplItems">${itemsHTML()}</div></div>
      <button class="btn block" data-sa="add">${icon('plus')}Ajouter des exercices</button>`,
    footer: `<button class="btn primary block" data-sa="save">${isNew ? 'Créer le modèle' : 'Enregistrer'}</button>`,
    actions: {
      add: (d, b, api) => pickExercises({ onDone: (ids) => { ids.forEach((id) => draft.items.push({ exerciseId: id, sets: 3 })); refresh(api); } }),
      rm: (d, b, api) => { draft.items.splice(+d.i, 1); refresh(api); },
      sets: (d, b, api) => { const it = draft.items[+d.i]; it.sets = Math.max(1, Math.min(12, it.sets + +d.d)); refresh(api); },
      mv: (d, b, api) => {
        const i = +d.i, j = i + +d.d;
        if (j < 0 || j >= draft.items.length) return;
        [draft.items[i], draft.items[j]] = [draft.items[j], draft.items[i]];
        refresh(api);
      },
      save: async (d, b, api) => {
        draft.name = api.q('#tplName').value.trim();
        if (!draft.name) { toast('Donnez un nom au modèle'); api.q('#tplName').focus(); return; }
        if (!draft.items.length) { toast('Ajoutez au moins un exercice'); return; }
        await S.saveTemplate(draft);
        api.close(); render();
        toast(isNew ? 'Modèle créé' : 'Modèle enregistré');
      },
    },
    onMount: (api) => { if (isNew) setTimeout(() => api.q('#tplName').focus(), 80); },
  });
}

// ---------------------------------------------------------------------------
// Onglet Exercices
// ---------------------------------------------------------------------------
function lastDoneMap() {
  const m = new Map();
  for (const s of S.doneSessions()) for (const e of s.exercises) if (!m.has(e.exerciseId) && S.doneSets(e).length) m.set(e.exerciseId, s.startedAt);
  return m;
}

function exListHTML() {
  const items = filterExercises(nav.exQuery, nav.exFilter);
  if (!items.length) {
    const q = nav.exQuery.trim();
    return `<div class="empty"><p>${q ? `Aucun exercice ne correspond à « ${esc(q)} ».` : 'Aucun exercice dans ce groupe.'}</p>
      <button class="btn sm" data-a="newExercise" data-name="${esc(q)}">${icon('plus')}${q ? `Créer « ${esc(q)} »` : 'Créer un exercice'}</button></div>`;
  }
  const last = lastDoneMap();
  return items.map((ex) => `
    <button class="ex-row" data-a="exDetail" data-id="${ex.id}">
      ${miniBody(ex)}
      <span class="ex-row-txt">
        <span class="ex-row-name">${esc(ex.name)}</span>
        <span class="ex-row-sub">${esc(exSub(ex))}</span>
      </span>
      <span class="ex-row-last">${last.has(ex.id) ? esc(relDay(last.get(ex.id))) : ''}</span>
      ${icon('chevR', 'dim')}
    </button>`).join('');
}

function renderExercises() {
  const n = state.exercises.filter((e) => !e.archived).length;
  return `${pageHead('Exercices', plural(n, 'exercice'), `<button class="icon-btn" data-a="newExercise" aria-label="Nouvel exercice">${icon('plus')}</button>${settingsBtn()}`)}
    <div class="search">${icon('search')}<input class="input" type="search" data-in="exQuery" placeholder="Rechercher un exercice" value="${esc(nav.exQuery)}" autocomplete="off"></div>
    <div class="chips scroll">${groupChips(nav.exFilter, 'data-a="exFilter" data-g')}</div>
    <div class="card flush list" id="exList">${exListHTML()}</div>`;
}

IN.exQuery = (d, t) => { nav.exQuery = t.value; document.getElementById('exList').innerHTML = exListHTML(); };
A.exFilter = (d) => { nav.exFilter = d.g; saveNav(); render(); };
A.newExercise = (d) => openExerciseEditor(null, null, d.name || '');
A.exDetail = (d) => openExerciseDetail(d.id);

// ---------------------------------------------------------------------------
// Onglet Progression
// ---------------------------------------------------------------------------
const PERIODS = [['1m', '1 mois', 31], ['3m', '3 mois', 92], ['6m', '6 mois', 183], ['1y', '1 an', 366], ['all', 'Tout', Infinity]];
const METRICS = [['weight', 'Charge max'], ['reps', 'Répétitions'], ['volume', 'Volume']];
const METRICS_TIME = [['secs', 'Durée max'], ['totalSecs', 'Durée totale']];

function periodStart(p) {
  const days = PERIODS.find((x) => x[0] === p)?.[2] ?? 92;
  return days === Infinity ? 0 : Date.now() - days * 86400000;
}

function renderProgress() {
  const withHist = S.exercisesWithHistory().sort((a, b) => b.at - a.at);
  if (!withHist.length) {
    return `${pageHead('Progression')}
    <div class="card empty big">${icon('chart', 'xl')}
      <h3>Pas encore de données</h3>
      <p>Terminez une première séance : vos courbes de charge, de répétitions et de volume apparaîtront ici.</p>
      <button class="btn primary" data-a="tab" data-tab="session">Aller à la séance</button>
    </div>`;
  }
  let exId = nav.progressEx;
  if (!withHist.some((x) => x.ex.id === exId)) exId = withHist[0].ex.id;
  const ex = S.exById(exId);
  const timed = isTimed(ex);
  const metrics = timed ? METRICS_TIME : METRICS;
  const metric = metrics.some((m) => m[0] === nav.metric) ? nav.metric : (timed ? 'secs' : ex.bodyweight ? 'reps' : 'weight');
  const from = periodStart(nav.period);
  const hist = S.exerciseHistory(exId);
  const inPeriod = hist.filter((h) => h.date >= from);
  const val = (h) => ({ weight: h.maxWeight, reps: h.totalReps, volume: h.volume, secs: h.maxSecs, totalSecs: h.totalSecs }[metric]);
  const pts = inPeriod.map((h) => ({ x: h.date, y: val(h), h }));
  const rec = S.records(exId);

  const d30 = Date.now() - 30 * 86400000;
  const recent = S.doneSessions().filter((s) => s.startedAt >= d30).map(S.sessionStats);
  const sum = recent.reduce((a, s) => ({ n: a.n + 1, sets: a.sets + s.sets, volume: a.volume + s.volume, secs: a.secs + (s.secs || 0) }), { n: 0, sets: 0, volume: 0, secs: 0 });

  const unit = metric === 'reps' ? 'rép.' : 'kg';
  const fmtVal = (v) => (timed ? fmtSecs(v) : metric === 'volume' ? fmtVolume(v) : `${fmtNum(v)} ${unit}`);
  const trend = pts.length > 1 ? pts.at(-1).y - pts[0].y : 0;

  mounts.push(() => {
    const tip = document.getElementById('chartTip');
    drawChart(document.getElementById('chart'), pts, {
      fmtY: (n) => (timed ? fmtSecs(n) : metric === 'volume' && n >= 1000 ? `${fmtNum(Math.round(n / 100) / 10)} t` : fmtNum(n)),
      fmtX: (t) => fmtDate(t),
      onSelect: (i) => {
        const p = pts[i];
        tip.innerHTML = `
          <div class="tip-top"><span class="tip-val">${esc(fmtVal(p.y))}</span><span class="tip-date">${esc(fmtDate(p.x, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }))}</span></div>
          <div class="last-sets">${p.h.sets.map((x) => `<span class="pill">${esc(fmtSet(x, ex))}</span>`).join('')}</div>`;
      },
    });
  });

  return `${pageHead('Progression', '30 derniers jours')}
  <div class="stats3">
    ${statTile('Séances', sum.n)}
    ${statTile('Séries', sum.sets)}
    ${workTile(sum)}
  </div>
  <button class="card ex-pick" data-a="pickProgressEx">
    ${miniBody(ex)}
    <span class="ex-pick-txt"><span class="label">Exercice</span><span class="ex-pick-name">${esc(ex.name)}</span></span>
    ${icon('chevD')}
  </button>
  <div class="seg" role="tablist" aria-label="Indicateur">
    ${metrics.map(([k, l]) => `<button class="${metric === k ? 'on' : ''}" data-a="metric" data-m="${k}" role="tab" aria-selected="${metric === k}">${l}</button>`).join('')}
  </div>
  <section class="card chart-card">
    <div class="chart-meta">
      <span class="label">${esc(metrics.find((m) => m[0] === metric)[1])}${metric === 'volume' ? ' (charge × rép.)' : metric === 'secs' ? ' d’une série' : ' par séance'}</span>
      ${pts.length > 1 ? `<span class="trend ${trend > 0 ? 'up' : trend < 0 ? 'down' : ''}" title="Évolution sur la période">${trend > 0 ? '+' : trend < 0 ? '−' : ''}${esc(timed ? fmtSecs(Math.abs(trend)) : metric === 'volume' ? fmtVolume(Math.abs(trend)) : `${fmtNum(Math.abs(trend))} ${unit}`)}</span>` : ''}
    </div>
    <div class="chart-tip" id="chartTip" aria-live="polite"></div>
    <div class="chart-box" id="chart"></div>
    <div class="chips period">${PERIODS.map(([k, l]) => `<button class="chip ${nav.period === k ? 'on' : ''}" data-a="period" data-p="${k}">${l}</button>`).join('')}</div>
  </section>
  <div class="section-head"><h3>Records personnels</h3></div>
  ${recordsHTML(ex, rec)}
  <div class="section-head"><h3>Séances</h3><span class="muted small">${plural(inPeriod.length, 'séance')}</span></div>
  <div class="card flush list">
    ${inPeriod.slice().reverse().map((h) => `
      <button class="hist-row" data-a="openHistory" data-id="${h.sessionId}">
        <span class="hist-date">${esc(fmtDate(h.date, { day: 'numeric', month: 'short' }))}</span>
        <span class="last-sets">${h.sets.map((x) => `<span class="pill">${esc(fmtSet(x, ex))}</span>`).join('')}</span>
        ${icon('chevR', 'dim')}
      </button>`).join('') || '<p class="muted small center pad">Aucune séance sur cette période.</p>'}
  </div>`;
}

A.metric = (d) => { nav.metric = d.m; saveNav(); render(); };
A.period = (d) => { nav.period = d.p; saveNav(); render(); };
A.pickProgressEx = () => {
  const list = S.exercisesWithHistory().sort((a, b) => a.ex.name.localeCompare(b.ex.name, 'fr'));
  openSheet({
    title: 'Choisir un exercice',
    cls: 'tall',
    body: `<div class="pick-list">${list.map(({ ex, at }) => `
      <button class="pick-row" data-sa="pick" data-id="${ex.id}">
        ${miniBody(ex)}
        <span class="pick-txt"><span class="pick-name">${esc(ex.name)}</span><span class="pick-sub">Dernière fois : ${esc(relDay(at))}</span></span>
      </button>`).join('')}</div>`,
    actions: {
      pick: (d, b, api) => { api.close(); nav.progressEx = d.id; nav.metric = null; saveNav(); render(); },
    },
  });
};

// ---------------------------------------------------------------------------
// Onglet Historique
// ---------------------------------------------------------------------------
function renderHistory() {
  if (nav.editId) {
    const s = S.sessionById(nav.editId);
    if (s) return renderWorkout(s, 'edit');
    nav.editId = null;
  }
  if (nav.historyId) {
    const s = S.sessionById(nav.historyId);
    if (s && s.status === 'done') return renderHistoryDetail(s);
    nav.historyId = null;
  }
  const list = S.doneSessions();
  if (!list.length) {
    return `${pageHead('Historique')}
    <div class="card empty big">${icon('history', 'xl')}
      <h3>Aucune séance terminée</h3>
      <p>Vos séances apparaîtront ici dès que vous les aurez terminées. Vous pourrez les consulter, les corriger ou les refaire.</p>
      <button class="btn primary" data-a="tab" data-tab="session">Démarrer une séance</button>
    </div>`;
  }
  const groups = [];
  for (const s of list) {
    const key = fmtMonth(s.startedAt);
    if (groups.at(-1)?.key !== key) groups.push({ key, items: [] });
    groups.at(-1).items.push(s);
  }
  return `${pageHead('Historique', plural(list.length, 'séance'))}
    ${groups.map((g) => `<div class="section-head"><h3 class="cap">${esc(g.key)}</h3><span class="muted small">${plural(g.items.length, 'séance')}</span></div>
      ${g.items.map((s) => sessionCard(s)).join('')}`).join('')}`;
}

function renderHistoryDetail(s) {
  const st = S.sessionStats(s);
  const prs = S.sessionRecords(s);
  return `
  <header class="sub-head">
    <button class="icon-btn" data-a="closeHistory" aria-label="Retour à l’historique">${icon('chevL')}</button>
    <span class="sub-title">Historique</span>
    <button class="icon-btn" data-a="histMenu" data-id="${s.id}" aria-label="Options">${icon('more')}</button>
  </header>
  <div class="detail-head">
    <button class="date-edit" data-a="editDate" data-id="${s.id}" aria-label="Modifier la date et la durée">
      ${icon('calendar')}<span>${esc(fmtDateLong(s.startedAt))} · ${esc(fmtTime(s.startedAt))}</span>${icon('edit')}</button>
    <h1>${esc(s.name)}</h1>
  </div>
  <div class="stats3">
    <button class="stat stat-btn" data-a="editDate" data-id="${s.id}" aria-label="Modifier la durée : ${esc(fmtDuration(st.duration))}">
      <span class="stat-val">${esc(fmtDuration(st.duration))}</span><span class="stat-lab">Durée ${icon('edit')}</span></button>
    ${statTile('Séries', st.sets)}
    ${workTile(st)}
  </div>
  ${prs.length ? `<div class="pr-list">${prs.map(prHTML).join('')}</div>` : ''}
  ${s.exercises.map((e) => {
    const ex = S.exById(e.exerciseId);
    const done = S.doneSets(e);
    return `<section class="card hx">
      <div class="hx-head">${miniBody(ex)}<div><h3>${esc(ex?.name ?? 'Exercice supprimé')}</h3>
        <p class="muted small">${plural(done.length, 'série')} · ${fmtWork(S.setStats(done))}</p></div></div>
      <div class="hx-sets">${e.sets.map((x, j) => `
        <div class="hx-set ${x.done ? '' : 'undone'}"><span class="set-num">${j + 1}</span><span>${esc(fmtSet(x, ex))}</span>${x.done ? '' : '<small>non validée</small>'}</div>`).join('')}</div>
      ${e.note ? `<p class="hx-note">${icon('note')}<span>${esc(e.note)}</span></p>` : ''}
    </section>`;
  }).join('')}
  <div class="detail-actions">
    <button class="btn block" data-a="editSession" data-id="${s.id}">${icon('edit')}Modifier</button>
    <button class="btn block" data-a="duplicateSession" data-id="${s.id}">${icon('copy')}Dupliquer</button>
    <button class="btn block danger" data-a="deleteSession" data-id="${s.id}">${icon('trash')}Supprimer</button>
  </div>`;
}

A.openHistory = (d) => { nav.tab = 'history'; nav.historyId = d.id; nav.editId = null; saveNav(); render(); window.scrollTo(0, 0); };
A.closeHistory = () => { nav.historyId = null; saveNav(); render(); };
A.editSession = (d) => { nav.editId = d.id; saveNav(); render(); window.scrollTo(0, 0); };
A.closeEdit = () => { nav.editId = null; saveNav(); render(); window.scrollTo(0, 0); };
A.deleteSession = (d) => deleteSessionFlow(d.id);
A.editDate = (d) => editSessionDate(S.sessionById(d.id));
A.histMenu = (d) => {
  const s = S.sessionById(d.id);
  actionSheet({
    title: s.name,
    items: [
      { label: 'Modifier les séries', icon: 'edit', fn: () => A.editSession(d) },
      { label: 'Modifier la date et la durée', icon: 'calendar', fn: () => editSessionDate(s) },
      { label: 'Renommer', icon: 'edit', fn: async () => {
        const v = await promptSheet({ title: 'Renommer la séance', label: 'Nom', value: s.name });
        if (v) { s.name = v; S.saveSession(s, true); render(); }
      } },
      { label: 'Enregistrer comme modèle', icon: 'copy', fn: () => saveAsTemplate(s) },
      { label: 'Dupliquer en nouvelle séance', icon: 'copy', fn: () => A.duplicateSession(d) },
      { label: 'Supprimer la séance', icon: 'trash', danger: true, fn: () => deleteSessionFlow(s.id) },
    ],
  });
};

async function deleteSessionFlow(id) {
  const s = S.sessionById(id);
  const ok = await confirmSheet({
    title: 'Supprimer la séance ?',
    message: `« ${s.name} » du ${fmtDate(s.startedAt, { day: 'numeric', month: 'long' })} sera définitivement supprimée, ainsi que ses séries.`,
    confirmLabel: 'Supprimer définitivement', danger: true,
  });
  if (!ok) return;
  await S.deleteSession(id);
  nav.historyId = null; nav.editId = null; saveNav();
  render();
  toast('Séance supprimée');
}

const pad2 = (n) => String(n).padStart(2, '0');
const toDateInput = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const toTimeInput = (ts) => { const d = new Date(ts); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };

// Modifier la date, l'heure de début et la durée d'une séance terminée
// (pour une séance en cours : uniquement l'heure de début, le chrono continue).
function editSessionDate(s) {
  const live = s.status === 'active';
  const mins = Math.max(0, Math.round(((s.endedAt || Date.now()) - s.startedAt) / 60000));
  const read = (api) => {
    const [y, mo, da] = (api.q('#sdDate').value || '').split('-').map(Number);
    const [h, mi] = (api.q('#sdTime').value || '').split(':').map(Number);
    const start = new Date(y, mo - 1, da, h, mi).getTime();
    const dur = live ? null : (parseNum(api.q('#sdH').value) ?? 0) * 60 + (parseNum(api.q('#sdM').value) ?? 0);
    return { start, dur };
  };
  const endLine = (api) => {
    const out = api.q('#sdEnd'); if (!out) return;
    const { start, dur } = read(api);
    out.textContent = Number.isFinite(start) && Number.isFinite(dur) && dur > 0
      ? `Fin : ${fmtDate(start + dur * 60000, { weekday: 'short', day: 'numeric', month: 'short' })} à ${fmtTime(start + dur * 60000)}`
      : '';
  };
  openSheet({
    title: live ? 'Heure de début' : 'Date et durée',
    cls: 'compact',
    body: `
      <div class="row2">
        <label class="field"><span>Date</span><input class="input" type="date" id="sdDate" value="${toDateInput(s.startedAt)}" max="${toDateInput(Date.now())}"></label>
        <label class="field"><span>Début</span><input class="input" type="time" id="sdTime" value="${toTimeInput(s.startedAt)}"></label>
      </div>
      ${live ? '<p class="hint">Le chrono de la séance repart de cette heure.</p>' : `
      <div class="field"><span>Durée</span>
        <div class="row2 dur-row">
          <label class="unit-input"><input class="input" type="text" inputmode="numeric" id="sdH" value="${Math.floor(mins / 60)}" aria-label="Heures"><span>h</span></label>
          <label class="unit-input"><input class="input" type="text" inputmode="numeric" id="sdM" value="${mins % 60}" aria-label="Minutes"><span>min</span></label>
        </div>
        <small class="hint" id="sdEnd"></small>
      </div>`}`,
    footer: '<button class="btn primary block" data-sa="save">Enregistrer</button>',
    onMount: (api) => {
      endLine(api);
      api.el.addEventListener('input', () => endLine(api));
    },
    actions: {
      save: (d, b, api) => {
        const { start, dur } = read(api);
        if (!Number.isFinite(start)) { toast('Date ou heure invalide'); return; }
        if (start > Date.now() + 60000) { toast('La séance ne peut pas commencer dans le futur'); return; }
        if (!live && (!Number.isFinite(dur) || dur <= 0 || dur > 24 * 60)) { toast('Durée invalide (entre 1 min et 24 h)'); return; }
        s.startedAt = start;
        if (!live) s.endedAt = start + Math.round(dur) * 60000;
        S.saveSession(s, true);
        api.close(); render(); toast(live ? 'Heure de début modifiée' : 'Date et durée mises à jour');
      },
    },
  });
}

// ---------------------------------------------------------------------------
// Réglages, sauvegarde
// ---------------------------------------------------------------------------
function applySetting(inp) {
  S.saveSettings({ [inp.dataset.setting]: inp.checked });
  configureTimer({ sound: state.settings.sound, vibrate: state.settings.vibrate });
  updateWakeLock();
}

const switchRow = (key, label, sub = '', disabled = false) => `
  <label class="switch-row ${disabled ? 'disabled' : ''}"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span>
    <input type="checkbox" class="switch" data-setting="${key}" ${state.settings[key] && !disabled ? 'checked' : ''} ${disabled ? 'disabled' : ''}></label>`;

A.settings = async () => {
  const persisted = await isPersisted();
  const st = state.settings;
  const last = state.meta.lastBackupAt;
  const nDone = S.doneSessions().length;
  const body = () => `
    <section class="set-sec"><h3>Minuteur de repos</h3>
      <div class="field"><span>Durée par défaut</span>
        <div class="chips wrap">${[60, 90, 120, 150, 180].map((sec) => `<button class="chip ${st.restDefault === sec ? 'on' : ''}" data-sa="restDef" data-sec="${sec}">${fmtClock(sec * 1000)}</button>`).join('')}
          <button class="chip ${[60, 90, 120, 150, 180].includes(st.restDefault) ? '' : 'on'}" data-sa="restCustom">${[60, 90, 120, 150, 180].includes(st.restDefault) ? 'Autre…' : fmtClock(st.restDefault * 1000)}</button></div>
        <small class="hint">Utilisée pour les exercices sans durée propre.</small></div>
      ${switchRow('autoRest', 'Démarrage automatique', 'Après la validation d’une série')}
      ${switchRow('sound', 'Alerte sonore', 'Inaudible si l’iPhone est en mode silencieux')}
      ${switchRow('vibrate', 'Vibration', canVibrate ? '' : 'Non prise en charge par ce navigateur (c’est le cas de Safari sur iPhone)', !canVibrate)}
      ${switchRow('keepAwake', 'Garder l’écran allumé pendant la séance', 'wakeLock' in navigator ? 'Le minuteur peut ainsi sonner à l’heure' : 'Non pris en charge par ce navigateur', !('wakeLock' in navigator))}
    </section>

    <section class="set-sec"><h3>Sauvegarde</h3>
      <div class="notice warn">${icon('shield')}<div><b>Données stockées uniquement sur cet appareil</b>
        <p>Elles peuvent être perdues si vous supprimez l’app de l’écran d’accueil, effacez les données de Safari ou changez de téléphone. Exportez régulièrement une sauvegarde vers Fichiers ou iCloud Drive.</p></div></div>
      <p class="small muted">Dernière sauvegarde : <b>${last ? `${esc(relDay(last))} à ${esc(fmtTime(last))}` : 'jamais'}</b><br>
        Protection contre l’effacement automatique : <b>${persisted === true ? 'accordée' : persisted === false ? 'non accordée par le navigateur' : 'inconnue'}</b></p>
      <div class="btn-col">
        <button class="btn primary block" data-sa="export">${icon('download')}Exporter une sauvegarde (JSON)</button>
        <button class="btn block" data-sa="import">${icon('upload')}Restaurer une sauvegarde</button>
        <button class="btn block" data-sa="csv">${icon('share')}Exporter les performances (CSV)</button>
      </div>
    </section>

    <section class="set-sec"><h3>Synchronisation cloud</h3>
      <div class="notice subtle">${icon('cloudOff')}<div><b>${esc(sync.statusLabel)}</b>
        <p>Aucune synchronisation n’est active : vos données ne quittent jamais cet appareil.</p></div></div>
    </section>

    <section class="set-sec"><h3>Bon à savoir sur iPhone</h3>
      <ul class="tips">
        <li>Ouvrez toujours l’app depuis son icône : les données de Safari et celles de l’app installée sont séparées.</li>
        <li>En arrière-plan ou écran verrouillé, iOS met l’app en pause : le minuteur reste exact mais ne peut sonner qu’à votre retour.</li>
        <li>Le son suit le bouton silencieux de l’iPhone. Safari ne permet pas la vibration.</li>
      </ul>
    </section>

    <section class="set-sec"><h3>Données</h3>
      <p class="small muted">${plural(nDone, 'séance')} · ${plural(state.exercises.filter((e) => !e.archived).length, 'exercice')} · ${plural(state.templates.length, 'modèle')}</p>
      <button class="btn danger block" data-sa="erase">${icon('trash')}Effacer toutes les données</button>
    </section>
    <div class="about-brand"><img src="icons/logo.svg" alt="" width="40" height="40"><p class="small muted">Muscu · version ${APP_VERSION}</p></div>`;

  openSheet({
    title: 'Réglages',
    cls: 'tall',
    body: body(),
    actions: {
      restDef: (d, b, api) => { S.saveSettings({ restDefault: +d.sec }); timer.setDuration(+d.sec); api.setBody(body()); bindSwitches(api); },
      restCustom: async (d, b, api) => {
        const v = await promptSheet({ title: 'Durée de repos', label: 'Durée en secondes', value: String(st.restDefault), inputmode: 'numeric' });
        const n = parseNum(v);
        if (n && n >= 5 && n <= 3600) { S.saveSettings({ restDefault: Math.round(n) }); timer.setDuration(Math.round(n)); api.setBody(body()); bindSwitches(api); }
        else if (v !== null) toast('Durée invalide (entre 5 et 3600 s)');
      },
      export: async () => { await A.exportJSON(); },
      import: () => importFlow(),
      csv: async () => {
        if (!nDone) { toast('Aucune performance à exporter'); return; }
        try { await exportCSV(); } catch (e) { toast('Export impossible : ' + e.message); }
      },
      erase: () => eraseFlow(),
    },
    onMount: bindSwitches,
  });
  function bindSwitches(api) { api.qa('[data-setting]').forEach((inp) => inp.addEventListener('change', () => applySetting(inp))); }
};

A.exportJSON = async () => {
  try {
    const r = await exportJSON();
    if (r !== 'cancelled') { toast('Sauvegarde exportée'); if (nav.tab === 'session' && !S.activeSession()) render(); }
  } catch (e) { toast('Export impossible : ' + e.message); }
};

function importFlow() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.style.display = 'none';
  document.body.append(input);
  input.addEventListener('change', async () => {
    const f = input.files?.[0];
    input.remove();
    if (!f) return;
    let parsed;
    try { parsed = parseBackup(await f.text()); } catch (e) { toast(e.message, { timeout: 6000 }); return; }
    const c = parsed.counts;
    const when = parsed.exportedAt ? fmtDate(Date.parse(parsed.exportedAt), { day: 'numeric', month: 'long', year: 'numeric' }) : 'date inconnue';
    actionSheet({
      title: 'Restaurer cette sauvegarde ?',
      message: `Sauvegarde du ${when} : ${plural(c.sessions, 'séance')}, ${plural(c.exercises, 'exercice')}, ${plural(c.templates, 'modèle')}.`,
      items: [
        { label: 'Fusionner avec mes données', icon: 'copy', fn: async () => {
          await S.replaceAllData(mergeData(parsed.data));
          afterImport('Sauvegarde fusionnée');
        } },
        { label: 'Remplacer toutes mes données', icon: 'warn', danger: true, fn: async () => {
          const ok = await confirmSheet({
            title: 'Remplacer toutes les données ?',
            message: 'Vos données actuelles seront remplacées par la sauvegarde. Exportez-les d’abord si vous voulez les garder.',
            confirmLabel: 'Remplacer', danger: true,
          });
          if (!ok) return;
          await S.replaceAllData(parsed.data);
          afterImport('Sauvegarde restaurée');
        } },
      ],
    });
  });
  input.click();
}

function afterImport(msg) {
  closeAllSheets();
  nav.historyId = null; nav.editId = null; saveNav();
  configureTimer({ sound: state.settings.sound, vibrate: state.settings.vibrate });
  render();
  toast(msg);
}

async function eraseFlow() {
  const ok = await confirmSheet({
    title: 'Effacer toutes les données ?',
    message: 'Séances, exercices, modèles et réglages seront supprimés de cet appareil. Exportez une sauvegarde avant si besoin.',
    confirmLabel: 'Continuer', danger: true,
  });
  if (!ok) return;
  const ok2 = await confirmSheet({
    title: 'Dernière confirmation',
    message: 'Cette action est irréversible.',
    confirmLabel: 'Tout effacer', danger: true,
  });
  if (!ok2) return;
  await S.eraseAll();
  Object.keys(localStorage).filter((k) => k.startsWith('muscu.')).forEach((k) => localStorage.removeItem(k));
  location.reload();
}

// ---------------------------------------------------------------------------
// Première utilisation
// ---------------------------------------------------------------------------
const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

function showOnboarding() {
  const el = document.createElement('div');
  el.className = 'onboard';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  let step = 0;
  let pack = 'ppl';
  const dots = () => `<div class="ob-dots">${[0, 1, 2].map((i) => `<span class="${i === step ? 'on' : ''}"></span>`).join('')}</div>`;
  const steps = [
    () => `
      <img class="ob-brand" src="icons/logo.svg" alt="Logo Muscu" width="84" height="84">
      <h1>Votre carnet de musculation</h1>
      <p class="muted">Notez vos séries, gérez vos temps de repos et suivez votre progression. Tout fonctionne hors connexion.</p>
      <ul class="ob-feats">
        <li>${icon('session')}<span><b>Séances guidées</b>Charges, répétitions et dernière performance sous les yeux.</span></li>
        <li>${icon('timer')}<span><b>Minuteur de repos</b>Démarre seul après chaque série validée.</span></li>
        <li>${icon('chart')}<span><b>Progression</b>Courbes de charge, de répétitions et de volume, records.</span></li>
        <li>${icon('shield')}<span><b>Vos données restent ici</b>Sur votre téléphone, avec export de sauvegarde.</span></li>
      </ul>
      <button class="btn primary block lg" data-ob="next">Commencer</button>`,
    () => isStandalone() ? `
      <div class="ob-logo ok">${icon('check')}</div>
      <h1>Application installée</h1>
      <p class="muted">Vous utilisez l’app depuis l’écran d’accueil : elle fonctionne hors connexion et vos données sont conservées sur cet appareil.</p>
      <div class="notice subtle">${icon('info')}<p>Pensez à exporter une sauvegarde de temps en temps depuis les réglages.</p></div>
      <button class="btn primary block lg" data-ob="next">Continuer</button>` : `
      <div class="ob-logo">${icon('phone')}</div>
      <h1>Installez l’app sur l’iPhone</h1>
      <ol class="ob-steps">
        <li><span class="ob-n">1</span><span>Dans Safari, touchez <b>Partager</b> ${icon('share', 'inline')}</span></li>
        <li><span class="ob-n">2</span><span>Choisissez <b>Sur l’écran d’accueil</b></span></li>
        <li><span class="ob-n">3</span><span>Ouvrez ensuite l’app <b>depuis son icône</b></span></li>
      </ol>
      <div class="notice warn">${icon('warn')}<p>Les données de Safari et celles de l’app installée sont séparées : après l’installation, utilisez toujours l’icône.</p></div>
      <button class="btn primary block lg" data-ob="next">J’ai compris</button>`,
    () => `
      <div class="ob-logo">${icon('copy')}</div>
      <h1>Des modèles pour démarrer&nbsp;?</h1>
      <p class="muted">Vous pourrez les modifier, en créer d’autres ou les supprimer.</p>
      <div class="ob-packs">
        ${Object.entries(TEMPLATE_PACKS).map(([k, p]) => `
          <button class="ob-pack ${pack === k ? 'on' : ''}" data-ob="pack" data-k="${k}"><b>${esc(p.label)}</b><span>${esc(p.desc)}</span></button>`).join('')}
        <button class="ob-pack ${pack === 'none' ? 'on' : ''}" data-ob="pack" data-k="none"><b>Aucun modèle</b><span>Je crée mes séances moi-même</span></button>
      </div>
      <button class="btn primary block lg" data-ob="finish">C’est parti</button>`,
  ];
  const paint = () => { el.innerHTML = `<div class="ob-card">${dots()}${steps[step]()}</div>`; };
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ob]');
    if (!b) return;
    const k = b.dataset.ob;
    if (k === 'next') { step++; paint(); }
    else if (k === 'pack') { pack = b.dataset.k; paint(); }
    else if (k === 'finish') {
      b.disabled = true;
      if (pack !== 'none') await S.installTemplatePack(pack);
      await S.setMeta('onboarded', true);
      requestPersistence();
      el.classList.add('out');
      setTimeout(() => el.remove(), 300);
      render();
    }
  });
  paint();
  document.body.append(el);
}

// ---------------------------------------------------------------------------
// Écran allumé pendant la séance (Wake Lock)
// ---------------------------------------------------------------------------
let wakeLock = null;
async function updateWakeLock() {
  const want = state.settings.keepAwake && !!S.activeSession() && document.visibilityState === 'visible';
  try {
    if (want && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!want && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch { wakeLock = null; }
}

// ---------------------------------------------------------------------------
// Événements globaux
// ---------------------------------------------------------------------------
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (!b || b.closest('.sheet-wrap') || b.disabled) return;
  const f = A[b.dataset.a];
  if (f) f({ ...b.dataset }, b, e);
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset?.in && !t.closest('.sheet-wrap')) IN[t.dataset.in]?.(t.dataset, t, e);
});

// Champs de saisie : tout sélectionner au focus, « Entrée » passe au champ suivant.
document.addEventListener('focusin', (e) => {
  const t = e.target;
  if (t.matches?.('input.num')) setTimeout(() => { try { t.select(); } catch { /* ignore */ } }, 0);
  if (t.matches?.('input:not([type=checkbox]), textarea') && matchMedia('(pointer: coarse)').matches) root.classList.add('kb');
});
document.addEventListener('focusout', () => {
  setTimeout(() => { if (!document.activeElement?.matches?.('input:not([type=checkbox]), textarea')) root.classList.remove('kb'); }, 50);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.matches?.('input.num')) return;
  e.preventDefault();
  const all = [...document.querySelectorAll('#view input.num')];
  const next = all[all.indexOf(e.target) + 1];
  if (next) next.focus(); else e.target.blur();
});

document.addEventListener('pointerdown', unlockAudio, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') S.flushPending();
  updateWakeLock();
});
window.addEventListener('pagehide', S.flushPending);

let resizeT;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => { if (nav.tab === 'progress' && !root.classList.contains('kb')) render(); }, 200);
});

setInterval(() => {
  const el = document.getElementById('elapsed');
  const s = S.activeSession();
  if (el && s) el.textContent = fmtClock(Date.now() - s.startedAt);
}, 1000);

function registerSW() {
  const secure = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!('serviceWorker' in navigator) || !secure) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Service worker :', e));
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    toast('Nouvelle version installée', { action: { label: 'Recharger', fn: () => { S.flushPending(); location.reload(); } } });
  });
}

// ---------------------------------------------------------------------------
// Démarrage
// ---------------------------------------------------------------------------
async function boot() {
  buildTabbar();
  try {
    await S.load();
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card empty big">${icon('warn', 'xl')}
      <h3>Stockage indisponible</h3>
      <p>L’app n’a pas pu ouvrir sa base de données locale. La navigation privée peut en être la cause. Ouvrez l’app normalement puis réessayez.</p>
      <button class="btn primary" onclick="location.reload()">Réessayer</button></div>`;
    return;
  }
  configureTimer({
    sound: state.settings.sound,
    vibrate: state.settings.vibrate,
    onDone: ({ fresh, overdue }) => {
      updateTimerUI();
      toast(fresh ? 'Repos terminé : série suivante !' : `Repos terminé il y a ${fmtClock(overdue)}`, { tone: 'accent' });
      if (fresh) { root.classList.add('flash'); setTimeout(() => root.classList.remove('flash'), 1200); }
    },
  });
  if (timer.state.status === 'idle') timer.setDuration(state.settings.restDefault);
  if (S.activeSession()) { nav.tab = 'session'; nav.editId = null; }
  render();
  if (!state.meta.onboarded) showOnboarding();
  else requestPersistence();
  updateWakeLock();
  registerSW();
}

boot();
