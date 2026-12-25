// The record as a city: one building per objective, one window per point. A window is dark until its point has been
// asked, dim after one good day, and lit when it was right on two different days. SVG text, no DOM.
import { esc } from './figures/kit.js';

const COL = 12, FLOOR = 14, W = 7, H = 9;
const across = n => (n <= 16 ? 2 : 3);
const ROOFS = [
  w => `M4 0v-5h${w - 8}v5`, w => `M${w / 2} 0v-13M${w / 2 - 4} -8h8`, w => `M0 0L${w / 2} -9L${w} 0`,
  w => `M5 0v-7h9v7M8 -7v-4h3v4`, w => `M0 0v-4h${w}v4`, w => `M${w - 12} 0v-11M${w - 12} -11h-8M${w - 12} -7h-5`,
];
const TALL = 176; // the tallest building with its roof: 31 points
const RANK = { held: 0, fading: 1, once: 2, seen: 3, new: 4 };

/** One building, its ground line at y = 0. Windows fill from the ground up, the best-known points first. */
export function building(o, k) {
  const c = across(o.total);
  const floors = Math.ceil(o.total / c);
  const w = c * COL + 6, h = floors * FLOOR + 6;
  const pts = [...o.points].sort((a, b) => RANK[a.state] - RANK[b.state]);
  const win = pts.map((p, i) => `<rect x="${3 + (i % c) * COL + 2.5}" y="${-h + 6 + (floors - 1 - Math.floor(i / c)) * FLOOR}" width="${W}" height="${H}" class="w ${p.state}"/>`).join('');
  const full = o.n.held + o.n.fading === o.total;
  const state = `${o.id} ${o.title}: ${o.n.held} of ${o.total} held${o.n.once ? `, ${o.n.once} shown once` : ''}${o.n.fading ? `, ${o.n.fading} fading` : ''}`;
  return { w, svg: `<g class="xb${full ? ' full' : ''}" data-obj="${o.id}" tabindex="0" role="button" aria-label="${esc(state)}"><rect x="-3" y="${-h - 16}" width="${w + 6}" height="${h + 38}" class="hit"/><path d="${ROOFS[k % ROOFS.length](w)}" transform="translate(0 ${-h})" class="roof"/><rect x="0" y="${-h}" width="${w}" height="${h}" class="b"/>${win}<text x="${w / 2}" y="15">${o.id}</text></g>` };
}

/** The whole city in one line, small: for the title screen. Decoration with one sentence of its own. */
export function cityLine(standing) {
  let x = 1;
  const parts = standing.map((o, k) => {
    const c = across(o.total), floors = Math.ceil(o.total / c), w = c * 6 + 2, h = floors * 6 + 3;
    const pts = [...o.points].sort((a, b) => RANK[a.state] - RANK[b.state]);
    const lit = pts.map((p, i) => (p.state === 'new' ? '' : `<rect x="${2 + (i % c) * 6}" y="${-h + 2.4 + (floors - 1 - Math.floor(i / c)) * 6}" width="4" height="4" class="w ${p.state}"/>`)).join('');
    const g = `<g transform="translate(${x} 0)"><rect y="${-h}" width="${w}" height="${h}" class="b"/>${k % 3 === 1 ? `<path d="M${w / 2} ${-h}v-7" class="roof"/>` : ''}${lit}</g>`;
    x += w + 3;
    return g;
  });
  const held = standing.reduce((a, o) => a + o.n.held, 0), all = standing.reduce((a, o) => a + o.total, 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="xsky line" viewBox="0 -76 ${x} 78" role="img" aria-label="${held} of ${all} windows lit">${parts.join('')}<path d="M0 .75H${x}" class="g"/></svg>`;
}

/** The five blocks of the city, one drawing each, so they can stand side by side or below one another. */
export function cityBlocks(standing, domains) {
  let k = 0;
  return domains.map(d => {
    let x = 4;
    const parts = standing.filter(o => o.domain === d.id).map(o => { const b = building(o, k++); const g = `<g transform="translate(${x} 0)">${b.svg}</g>`; x += b.w + 9; return g; });
    const w = x - 5 + 4;
    return { id: d.id, title: d.title, weight: d.weight, width: w, svg: `<svg xmlns="http://www.w3.org/2000/svg" class="xsky" viewBox="0 -${TALL} ${w} ${TALL + 20}" role="group" aria-label="${esc(d.title)}">${parts.join('')}<path d="M0 .75H${w}" class="g"/></svg>` };
  });
}
