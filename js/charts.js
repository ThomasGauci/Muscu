// Graphique en courbe, SVG, avec sélection d'un point au toucher (glisser pour parcourir).
import { esc } from './ui.js';

function niceTicks(min, max, count = 4) {
  if (min === max) { const pad = Math.abs(min) * 0.1 || 1; min -= pad; max += pad; }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(6));
  return { lo, hi, ticks };
}

/**
 * @param {HTMLElement} el
 * @param {{x:number,y:number}[]} pts  triés par x croissant
 * @param {{fmtY:(n)=>string, fmtX:(t)=>string, onSelect:(i)=>void, selected?:number}} o
 */
export function drawChart(el, pts, o) {
  if (!pts.length) {
    el.innerHTML = '<div class="chart-empty">Aucune donnée sur cette période</div>';
    return;
  }
  const W = Math.max(260, Math.round(el.clientWidth || 320));
  const H = 210, L = 46, R = 16, T = 14, B = 28;
  const ys = pts.map((p) => p.y);
  let ymin = Math.min(...ys); const ymax = Math.max(...ys);
  ymin = Math.max(0, ymin - (ymax - ymin) * 0.25);
  const { lo, hi, ticks } = niceTicks(ymin, ymax);
  const xs = pts.map((p) => p.x);
  const xmin = Math.min(...xs), xmax = Math.max(...xs);
  const X = (x) => (xmax === xmin ? L + (W - L - R) / 2 : L + ((x - xmin) / (xmax - xmin)) * (W - L - R));
  const Y = (y) => T + (1 - (y - lo) / (hi - lo || 1)) * (H - T - B);
  const P = pts.map((p) => [X(p.x), Y(p.y)]);
  const line = P.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  const area = P.length > 1 ? `${line}L${P.at(-1)[0].toFixed(1)} ${H - B}L${P[0][0].toFixed(1)} ${H - B}Z` : '';
  const grid = ticks.map((t) => `
    <line x1="${L}" x2="${W - R}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" class="c-grid"/>
    <text x="${L - 8}" y="${(Y(t) + 4).toFixed(1)}" class="c-lab" text-anchor="end">${esc(o.fmtY(t))}</text>`).join('');
  const xIdx = P.length === 1 ? [0] : [0, P.length - 1];
  const xl = xIdx.map((i) => `<text x="${P[i][0].toFixed(1)}" y="${H - 8}" class="c-lab"
      text-anchor="${P.length === 1 ? 'middle' : i === 0 ? 'start' : 'end'}">${esc(o.fmtX(pts[i].x))}</text>`).join('');
  const dots = P.map((p, i) => `<circle class="c-dot" data-i="${i}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.6"/>`).join('');

  el.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Courbe de progression">
    <defs><linearGradient id="cgrad" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" style="stop-color:var(--accent);stop-opacity:.26"/>
      <stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/></linearGradient></defs>
    ${grid}
    ${area ? `<path d="${area}" fill="url(#cgrad)"/>` : ''}
    ${P.length > 1 ? `<path d="${line}" class="c-line"/>` : ''}
    <line class="c-cursor" x1="0" x2="0" y1="${T}" y2="${H - B}"/>
    ${dots}
    <circle class="c-sel" r="7" cx="-20" cy="-20"/>
    ${xl}
  </svg>`;

  const svg = el.querySelector('svg');
  const cursor = svg.querySelector('.c-cursor');
  const sel = svg.querySelector('.c-sel');
  const select = (i) => {
    const [x, y] = P[i];
    cursor.setAttribute('x1', x); cursor.setAttribute('x2', x);
    sel.setAttribute('cx', x); sel.setAttribute('cy', y);
    svg.querySelectorAll('.c-dot.on').forEach((d) => d.classList.remove('on'));
    svg.querySelector(`.c-dot[data-i="${i}"]`)?.classList.add('on');
    o.onSelect?.(i);
  };
  const nearest = (clientX) => {
    const r = svg.getBoundingClientRect();
    const x = ((clientX - r.left) / r.width) * W;
    let best = 0, bd = Infinity;
    P.forEach((p, i) => { const d = Math.abs(p[0] - x); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  let dragging = false;
  svg.addEventListener('pointerdown', (e) => { dragging = true; select(nearest(e.clientX)); });
  svg.addEventListener('pointermove', (e) => { if (dragging || e.pointerType === 'mouse') select(nearest(e.clientX)); });
  const stop = () => { dragging = false; };
  svg.addEventListener('pointerup', stop);
  svg.addEventListener('pointercancel', stop);
  svg.addEventListener('pointerleave', stop);
  select(o.selected ?? P.length - 1);
}
