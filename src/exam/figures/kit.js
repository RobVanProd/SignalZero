// Drawing kit for the figures of the manual. Every function returns SVG markup as text: no DOM, so tests can check
// each figure, and one drawing works on paper and on glass (colours are classes, see ui/exam/exam.css).
//
// Classes for strokes: k = strong line, l = quiet line, a = attention, d = traffic, g = good, r = bad, v = pencil.
// Classes for areas:   n = plain stock, s = tinted, fa fd fg fr fv = washes of the same colours, z = dashed zone.
// Draw at 480 to 660 units wide with text of 12 or more: that is the size it is shown at.

const r1 = n => Math.round(n * 10) / 10;
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** The figure. `label` is what a screen reader says: describe what the drawing shows, not that it is a drawing. */
export const svg = (w, h, label, ...parts) => `<svg xmlns="http://www.w3.org/2000/svg" class="xf" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${parts.flat(9).filter(Boolean).join('')}</svg>`;

/** Text. o: size (13), cls, anchor (start|middle|end), b (bold), mono */
export function text(x, y, s, o = {}) {
  const cls = [o.mono ? 'm' : '', o.b ? 'b' : '', o.cls || ''].filter(Boolean).join(' ');
  return `<text x="${r1(x)}" y="${r1(y)}" font-size="${o.size || 13}" text-anchor="${o.anchor || 'middle'}"${cls ? ` class="${cls}"` : ''}>${esc(s)}</text>`;
}
/** Several centred lines around a middle point. An entry may be a string or [string, options]. */
export function lines(x, y, list, o = {}) {
  const all = [list].flat().map(e => (Array.isArray(e) ? e : [e, {}]));
  const step = (o.size || 13) * 1.25;
  const y0 = y - ((all.length - 1) * step) / 2 + (o.size || 13) * 0.35;
  return all.map(([s, p], i) => text(x, y0 + i * step, s, { ...o, ...p })).join('');
}
export const rect = (x, y, w, h, cls = 'n k', r = 0) => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}"${r ? ` rx="${r}"` : ''} class="${cls}"/>`;
/** A box with centred text. `s`: a string or a list of lines. o: cls (of the box), tcls (of the text), b, mono, size, r */
export const box = (x, y, w, h, s, o = {}) => rect(x, y, w, h, o.cls || 'n k', o.r) + (s ? lines(x + w / 2, y + h / 2, s, { ...o, cls: o.tcls }) : '');
export const line = (x1, y1, x2, y2, cls = 'k', dash = false) => `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" class="${cls}${dash ? ' dash' : ''}"/>`;
export const path = (d, cls = 'k', dash = false) => `<path d="${d}" class="${cls}${dash ? ' dash' : ''}"/>`;
export const circle = (x, y, r, cls = 'n k') => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" class="${cls}"/>`;
export const at = (x, y, ...parts) => `<g transform="translate(${r1(x)} ${r1(y)})">${parts.flat(9).join('')}</g>`;

/** A line with a head. o: cls, both, dash, label, off (distance of the label from the line, negative = other side) */
export function arrow(x1, y1, x2, y2, o = {}) {
  const cls = o.cls || 'k';
  const a = Math.atan2(y2 - y1, x2 - x1);
  const head = (x, y, t) => { const p = q => `${r1(x - 9 * Math.cos(t + q))} ${r1(y - 9 * Math.sin(t + q))}`; return `<path d="M${r1(x)} ${r1(y)}L${p(0.42)}L${p(-0.42)}z" class="h ${cls}"/>`; };
  const cut = (x, y, t) => [x - 7 * Math.cos(t), y - 7 * Math.sin(t)];
  const [ex, ey] = cut(x2, y2, a);
  const [sx, sy] = o.both ? cut(x1, y1, a + Math.PI) : [x1, y1];
  let out = line(sx, sy, ex, ey, cls, o.dash) + head(x2, y2, a) + (o.both ? head(x1, y1, a + Math.PI) : '');
  if (o.label) {
    const off = o.off ?? 7;
    const flip = Math.abs(a) > Math.PI / 2 ? -1 : 1;
    const mx = (x1 + x2) / 2 + Math.sin(a) * off * flip, my = (y1 + y2) / 2 - Math.cos(a) * off * flip;
    const steep = Math.abs(Math.sin(a)) > 0.7;
    out += text(mx, my + (off < 0 ? 9 : 0), o.label, { size: o.size || 12.5, anchor: steep ? (Math.sin(a) * off * flip > 0 ? 'start' : 'end') : 'middle', cls: o.tcls, mono: o.mono });
  }
  return out;
}

/** A dashed area with its name in the top left corner. */
export const zone = (x, y, w, h, label, cls = '') => rect(x, y, w, h, `z ${cls}`) + (label ? text(x + 9, y + 17, label, { anchor: 'start', size: 12, b: true, cls: 'q' }) : '');

// ------------------------------------------------------------------ devices: 52 x 36, centred on x, y, name below
const DEV = {
  router: () => circle(0, 0, 18) + path('M-11 0h22M7-4l4 4-4 4M-7-4l-4 4 4 4M0-11v22M-4-7l4-4 4 4M-4 7l4 4 4-4'),
  switch: () => rect(-26, -13, 52, 26) + path('M-17-4h15M-6-8l4 4-4 4M17 5H2M6 1L2 5l4 4M2-4h15M13-8l4 4-4 4M-2 5h-15M-13 1l-4 4 4 4'),
  l3switch: () => rect(-26, -15, 52, 30) + circle(0, 0, 11) + path('M-7 0H7M4-3l3 3-3 3M-4-3l-3 3 3 3M0-7V7M-20-9v18M20-9v18'),
  hub: () => rect(-26, -13, 52, 26) + path('M-16 0h32M12-4l4 4-4 4M-12-4l-4 4 4 4'),
  firewall: () => rect(-20, -18, 40, 36, 'fr k') + path('M-20-6h40M-20 6h40M-7-18v12M7-18v12M-13-6v12M0-6v12M13-6v12M-7 6v12M7 6v12'),
  server: () => rect(-14, -19, 28, 38) + path('M-14-7h28M-14 6h28') + circle(8, -13, 1.6, 'a') + circle(8, 0, 1.6, 'a') + circle(8, 12, 1.6, 'a'),
  pc: () => rect(-19, -17, 38, 25) + path('M-6 8l-2 9h16l-2-9M-12 17h24'),
  laptop: () => rect(-16, -14, 32, 20) + path('M-23 13h46l-6-7h-34z', 'n k'),
  phone: () => rect(-13, -17, 26, 34) + rect(-8, -12, 16, 9, 's k') + path('M-7 3h2M-1 3h2M5 3h2M-7 9h2M-1 9h2M5 9h2'),
  mobile: () => rect(-9, -17, 18, 34, 'n k', 3) + path('M-3 12h6'),
  ap: () => rect(-20, 4, 40, 11) + path('M-6 0a8 8 0 0 1 12 0M-12-6a16 16 0 0 1 24 0M-18-12a24 24 0 0 1 36 0') + circle(0, 9, 1.8, 'a'),
  cloud: () => path('M-26 14a12 12 0 0 1 1-23 17 17 0 0 1 31-6 13 13 0 0 1 20 11 9 9 0 0 1-3 18z', 'n k'),
  storage: () => path('M-16-12v24c0 8 32 8 32 0v-24', 'n k') + '<ellipse cx="0" cy="-12" rx="16" ry="6" class="n k"/>' + path('M-16 0c0 8 32 8 32 0'),
  camera: () => path('M-18-8h26v16h-26z', 'n k') + path('M8-3l10-6v18l-10-6', 'n k') + circle(-5, 0, 5),
  user: () => circle(0, -9, 7) + path('M-13 17c0-20 26-20 26 0z', 'n k'),
  attacker: () => circle(0, -9, 7, 'fr r') + path('M-13 17c0-20 26-20 26 0z', 'fr r'),
  building: () => rect(-18, -20, 36, 40) + path('M-11-13h5M-3-13h5M6-13h5M-11-5h5M-3-5h5M6-5h5M-11 3h5M-3 3h5M6 3h5M-4 20v-9h8v9'),
  sensor: () => rect(-13, -13, 26, 26, 'n k', 3) + path('M-7 5l4-9 4 6 3-5 3 4'),
  lock: () => rect(-12, -3, 24, 19) + path('M-7-3v-6a7 7 0 0 1 14 0v6') + circle(0, 6, 2.4, 'a'),
};
export const DEVICES = Object.keys(DEV);

/** dev('router', x, y, 'EDGE-RTR'): the name may be a list of lines; o.up puts it above the symbol */
export function dev(kind, x, y, name, o = {}) {
  const f = DEV[kind];
  if (!f) throw new Error(`no such device symbol: ${kind}`);
  const ls = name ? [name].flat() : [];
  const size = o.size || 12.5;
  const y0 = o.up ? -25 - (ls.length - 1) * size * 1.2 : 33;
  return at(x, y, `<g class="dv ${o.cls || ''}">${f()}</g>`, ls.map((s, i) => text(0, y0 + i * size * 1.2, s, { size, b: i === 0, mono: i > 0 })));
}

// ------------------------------------------------------------------ the recurring kinds of diagram
/**
 * Who says what to whom, top to bottom. actors: names; msgs: { from, to, text, note, cls, dash, self }.
 * `to: '*'` draws the message to every other actor (a broadcast).
 */
export function sequence({ label, actors, msgs, w = 600, side = 74, step = 46 }) {
  const n = actors.length;
  const x = i => side + (i * (w - 2 * side)) / Math.max(1, n - 1);
  const top = 44;
  const h = top + msgs.length * step + 16;
  const out = actors.map((a, i) => box(x(i) - 66, 6, 132, 28, a, { b: true, cls: 's k' }) + line(x(i), 34, x(i), h - 6, 'l', true));
  msgs.forEach((m, k) => {
    const y = top + (k + 0.72) * step;
    const cls = m.cls || 'd';
    if (m.self) { out.push(rect(x(m.from) - 78, y - 24, 156, 28, 'fv v') + lines(x(m.from), y - 10, m.text, { size: 12.5 })); return; }
    const tos = m.to === '*' ? actors.map((_, i) => i).filter(i => i !== m.from) : [m.to];
    const far = tos.reduce((a, b) => (Math.abs(b - m.from) > Math.abs(a - m.from) ? b : a));
    out.push(...tos.map(t => arrow(x(m.from), y, x(t), y, { cls, dash: m.dash })));
    const mid = (x(m.from) + x(far)) / 2;
    out.push(text(mid, y - 7, m.text, { size: 13, b: true }));
    if (m.note) out.push(text(mid, y + 15, m.note, { size: 12, cls: 'q' }));
  });
  return svg(w, h, label, out);
}

/** A frame or packet cut into fields. parts: [name, width share, class, note below] */
export function strip(x, y, w, h, parts, o = {}) {
  const sum = parts.reduce((a, p) => a + p[1], 0);
  let at0 = x;
  return parts.map(([name, share, cls, note]) => {
    const pw = (w * share) / sum;
    const out = box(at0, y, pw, h, name, { cls: `${cls || 'n'} k`, size: o.size || 13, b: o.b }) + (note ? lines(at0 + pw / 2, y + h + 13, note, { size: 12, cls: 'q' }) : '');
    at0 += pw;
    return out;
  }).join('');
}

/** A bracket under (or over, with up) a stretch, with a word to it. */
export const brace = (x1, x2, y, label, o = {}) => { const s = o.up ? -1 : 1; return path(`M${x1} ${y}v${6 * s}H${x2}v${-6 * s}M${(x1 + x2) / 2} ${y + 6 * s}v${5 * s}`, o.cls || 'l') + (label ? text((x1 + x2) / 2, y + (o.up ? -15 : 25), label, { size: o.size || 12.5, cls: o.tcls }) : ''); };
