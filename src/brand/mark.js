// The mark and the skyline strip, as pure functions that return SVG markup. Used by the interface, the favicon, the
// in-world signs and the printed assets, so there is one drawing of each. No DOM and no three.js here.
//
// The mark is the zero in SIGNAL//ZERO, and "//" is how a drafter shows a line that has been interrupted. Open: the
// ring is cut and the two strokes stand in the gap. Closed: the strokes have come together and the ring is whole.
import { INKS } from './inks.js';
import { DISTRICT_IDS, DISTRICTS } from './halden.js';

const r2 = n => Math.round(n * 100) / 100;

/**
 * Geometry on a 64 x 64 grid. `closed` runs from 0 (open) to 1 (closed). `heavy` is the 16-32 px cut: thicker strokes.
 * Returns { ring: {x,y,w,h,r,stroke}, gap, strokes: [a, b], joined } with polygons as [x, y] lists.
 */
export function markGeometry({ closed = 0, heavy = false } = {}) {
  const ring = heavy ? { x: 8, y: 4, w: 48, h: 56, r: 22, stroke: 9.5 } : { x: 15, y: 6, w: 34, h: 52, r: 17, stroke: 7 };
  const lean = heavy ? 0.46 : 0.52; // dx per dy: the slope of the slash
  const thick = heavy ? 7 : 4.6; // horizontal width of one stroke
  const apart = (heavy ? 5.6 : 5) * (1 - closed) + 0.01; // clear space between the strokes
  const over = 5 * (1 - closed) - 2 * closed; // how far a stroke runs past the ring
  const y0 = 0 + (6 - over);
  const y1 = 64 - (6 - over);
  const mid = 32;
  const band = (x, w, a, b) => [[x + (mid - a) * lean, a], [x + w + (mid - a) * lean, a], [x + w + (mid - b) * lean, b], [x + (mid - b) * lean, b]].map(p => p.map(r2));
  const left = mid - thick - apart / 2;
  const right = mid + apart / 2;
  const clear = heavy ? 3.6 : 4;
  return {
    ring,
    gap: band(left - clear * (1 - closed), 2 * thick + apart + 2 * clear * (1 - closed), -4, 68),
    strokes: [band(left, thick, y0, y1), band(right, thick, y0, y1)],
    joined: band(left, 2 * thick, y0, y1),
  };
}

const poly = pts => pts.map(p => p.join(',')).join(' ');
let uid = 0;

/** The mark as an SVG string. `tile` draws it on an ink tile (favicon, app icon). */
export function markSvg({ size = 64, closed = 0, heavy = size <= 32, ring = INKS.paper, stroke = INKS.sodium, tile = null, title = 'SIGNAL//ZERO', cls = '' } = {}) {
  const g = markGeometry({ closed, heavy });
  const id = `m${(uid = (uid + 1) % 1e6)}`;
  const cut = closed < 1 ? `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64"><rect width="64" height="64" fill="#fff"/><polygon points="${poly(g.gap)}" fill="#000"/></mask>` : '';
  const R = g.ring;
  const body = `${cut}<rect x="${R.x + R.stroke / 2}" y="${R.y + R.stroke / 2}" width="${R.w - R.stroke}" height="${R.h - R.stroke}" rx="${R.r - R.stroke / 2}" fill="none" stroke="${ring}" stroke-width="${R.stroke}"${cut ? ` mask="url(#${id})"` : ''}/>`
    + (closed < 1 ? g.strokes.map(p => `<polygon points="${poly(p)}" fill="${stroke}"/>`).join('') : `<polygon points="${poly(g.joined)}" fill="${stroke}"/>`);
  const inner = tile ? `<rect width="64" height="64" rx="9" fill="${tile}"/>${body}` : body;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}"${cls ? ` class="${cls}"` : ''} role="img" aria-label="${title}">${inner}</svg>`;
}

/** Favicon: the heavy cut on an ink tile, as a data URI. */
export function faviconHref() {
  return `data:image/svg+xml,${encodeURIComponent(markSvg({ size: 32, heavy: true, tile: INKS.ink }))}`;
}

// ------------------------------------------------------------------ skyline strip
// One glyph per district on a 40 x 40 cell, ground at y = 40. Same silhouettes as the landmarks outside the window.
// b = building polygons/rects, w = windows (lit when the district is), s = the lit accent (sign, cross, clock, lamp).
const rect = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;
const GLYPHS = {
  data: { b: rect(2, 24, 22, 16) + rect(20, 29, 18, 11) + rect(5, 20, 4, 4) + rect(12, 20, 4, 4) + rect(30, 12, 1.6, 17), w: rect(5, 28, 16, 2) + rect(5, 32, 16, 2) + rect(5, 36, 16, 2) + rect(26, 33, 9, 2), s: rect(28.6, 9, 4.4, 4) },
  clinic: { b: rect(13, 9, 15, 31) + rect(5, 31, 31, 9), w: rect(16, 13, 3, 3) + rect(22, 13, 3, 3) + rect(16, 19, 3, 3) + rect(22, 19, 3, 3) + rect(16, 25, 3, 3) + rect(22, 25, 3, 3) + rect(8, 34, 3, 3) + rect(30, 34, 3, 3), s: 'M19 0h3v3h3v3h-3v3h-3v-3h-3v-3h3z' },
  ward: { b: rect(2, 18, 24, 22) + rect(22, 26, 16, 14), w: rect(5, 22, 3, 3) + rect(11, 22, 3, 3) + rect(17, 22, 3, 3) + rect(5, 28, 3, 3) + rect(11, 28, 3, 3) + rect(17, 28, 3, 3) + rect(5, 34, 3, 3) + rect(11, 34, 3, 3) + rect(28, 30, 3, 3) + rect(33, 30, 3, 3), s: 'M8 9h3v2.5h4V9h3v8h-3v-3h-4v3H8z' },
  public: { b: 'M2 40V32a14 12 0 0 1 28 0v8z' + rect(29, 8, 8, 32) + 'M28 8l5-6 5 6z', w: 'M6 40v-7a10 8.5 0 0 1 20 0v7h-3v-7a7 5.6 0 0 0 -14 0v7z', s: 'M33 11a3 3 0 1 1 0 6a3 3 0 1 1 0 -6z' },
  security: { b: rect(16, 14, 8, 26) + 'M9 6h22l-3 9H12z', w: rect(18.5, 20, 3, 3) + rect(18.5, 26, 3, 3) + rect(18.5, 32, 3, 3), s: 'M11.5 8h17l-1.2 3.6H12.7z' },
  voice: { b: 'M18.8 2h2.4l6.8 38h-3l-1.6-9h-6.8l-1.6 9h-3zM20 10l-1.6 9h3.2zM18 22l-1 6h6l-1-6z', w: rect(13, 18, 14, 1.6), s: 'M12 3a9 9 0 0 0 0 9l1.8-1.2a7 7 0 0 1 0-6.6zM28 3a9 9 0 0 1 0 9l-1.8-1.2a7 7 0 0 0 0-6.6z' },
  branch: { b: 'M0 40c6-7 13-9 20-9s14 2 20 9z' + rect(12, 21, 16, 12), w: rect(14.5, 25, 3, 3) + rect(22.5, 25, 3, 3), s: 'M19 12.5h2v2h2v2h-2v2h-2v-2h-2v-2h2z' },
};

/** One district glyph. Classes b/w/s let CSS colour it by state; `data-state` carries the state. */
export function districtGlyph(id, state = 'unknown', size = 28) {
  const g = GLYPHS[id];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 42 42" width="${size}" height="${size}" class="dg" data-district="${id}" data-state="${state}" aria-hidden="true"><path class="b" d="${g.b}"/><path class="w" d="${g.w}"/><path class="s" d="${g.s}"/></svg>`;
}
export const glyphPaths = id => GLYPHS[id];

/** The whole city as one strip: seven glyphs on a common ground line. The label says it in words. */
export function skylineSvg(states = {}, { cls = 'skyline' } = {}) {
  const lit = DISTRICT_IDS.filter(k => states[k] === 'ok').length;
  const names = DISTRICT_IDS.map(k => `${DISTRICTS[k].label} ${states[k] === 'unknown' || !states[k] ? 'not monitored' : states[k]}`).join(', ');
  const parts = DISTRICT_IDS.map((k, i) => { const g = GLYPHS[k]; return `<g class="dg" data-district="${k}" data-state="${states[k] || 'unknown'}" transform="translate(${i * 44} 0)"><path class="b" d="${g.b}"/><path class="w" d="${g.w}"/><path class="s" d="${g.s}"/></g>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${7 * 44} 46" class="${cls}" role="img" aria-label="City skyline, ${lit} of 7 districts lit: ${names}">${parts}<path class="g" d="M-2 41.5h${7 * 44}"/></svg>`;
}
