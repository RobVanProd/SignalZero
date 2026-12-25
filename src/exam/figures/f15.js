// Figures for objective 1.5: connectors, what is inside a cable, light in a fiber, module sizes, jackets, satellites.
import { svg, text, rect, line, path, circle, at, arrow, dev } from './kit.js';

// ------------------------------------------------------------------ connectors
// Each one is drawn twice around 0, 0: from the side with the tip to the right, and from the front as the socket
// sees it. Roughly to one scale, 5 units to the millimeter. `look` is for screen readers and never says the name.
const cord = (x, r) => path(`M-92 ${-r}H${x}M-92 ${r}H${x}`, 'k');
const boot = (x0, x1, r0, r1) => { const ribs = [0.25, 0.5, 0.75].map(t => { const x = x0 + (x1 - x0) * t, r = r0 + (r1 - r0) * t; return `M${x} ${-r}V${r}`; }).join(''); return path(`M${x0} ${-r0}L${x1} ${-r1}V${r1}L${x0} ${r0}z`, 's k') + path(ribs, 'l'); };
const each = (n, gap, f) => Array.from({ length: n }, (_, i) => f((i - (n - 1) / 2) * gap, i)).join('');
const bars = (xs, r, cls = 'l') => path(xs.map(x => `M${x} ${-r}V${r}`).join(''), cls);

export const PLUGS = {
  sc: { name: 'SC', kind: 'fiber', hint: 'square; push in, pull out', look: 'a square plastic connector for one fiber, with ridges to grip and a thick white pin in the middle of the front',
    side: () => cord(-62, 5) + boot(-62, -30, 7, 12) + rect(-30, -20, 60, 40, 'n k', 3) + bars([-20, -13, -6, 1], 13, 'k') + rect(-2, -24, 16, 4, 's k') + rect(30, -15, 34, 30) + rect(40, -6, 24, 12, 's k') + line(40, 0, 64, 0, 'a'),
    face: () => rect(-24, -20, 48, 40, 'n k', 3) + rect(-7, -25, 14, 5, 's k') + rect(-17, -14, 34, 28, 's k') + circle(0, 0, 7) + circle(0, 0, 1.8, 'h a') },
  lc: { name: 'LC', kind: 'fiber', hint: 'small; clicks in; here two as a pair', look: 'two small square connectors held side by side, each with a thin white pin in front and a springy latch on top',
    side: () => cord(-58, 4) + boot(-58, -30, 5, 9) + path('M32 -9L-3 -28H-20L-15 -22H-7L16 -9z', 'n k') + rect(-30, -12, 52, 24, 'n k', 2) + rect(22, -10, 24, 20) + rect(34, -3.5, 18, 7, 's k') + line(34, 0, 52, 0, 'a'),
    face: () => rect(-38, -7, 76, 16, 's k', 3) + [-17, 17].map(x => rect(x - 12, -12, 24, 24) + rect(x - 5, -20, 10, 8) + circle(x, 0, 3.8, 's k') + circle(x, 0, 1.6, 'h a')).join('') },
  st: { name: 'ST', kind: 'fiber', hint: 'round; push and twist; long white tip', look: 'a round metal connector for one fiber: a collar with a slanted slot that locks by turning, and a long white pin that sticks out',
    side: () => cord(-66, 5) + boot(-66, -36, 7, 11) + rect(-36, -13, 14, 26, 's k') + rect(-22, -25, 54, 50, 's k', 3) + path('M-17 -17H8M-17 -8.5H8M-17 0H8M-17 8.5H8M-17 17H8', 'l') + path('M32 -13H22L14 6a4 4 0 0 0 8 2L27 -5H32', 'n k') + path('M32 -6.5H62q5 0 5 6.5t-5 6.5H32z', 'n k') + line(36, 0, 67, 0, 'a'),
    face: () => circle(0, 0, 26, 's k') + circle(0, 0, 18) + rect(-31, -4, 7, 8) + rect(24, -4, 7, 8) + rect(-3, -18, 6, 6, 's k') + circle(0, 0, 7, 's k') + circle(0, 0, 1.8, 'h a') },
  mpo: { name: 'MPO', kind: 'fiber', view: 'from above', hint: 'flat; twelve fibers in one row', look: 'a flat wide connector with one row of twelve fiber ends between two guide pins',
    side: () => cord(-66, 7) + boot(-66, -36, 9, 15) + rect(-36, -31, 66, 62, 'n k', 4) + bars([-26, -19, -12, -5], 22, 'k') + rect(30, -28, 24, 56) + rect(46, -24, 16, 48, 's k') + each(12, 3.3, y => line(48, y, 62, y, 'h a')) + path(each(12, 3.3, y => `M48 ${y}H62`), 'a') + path('M62 -21.5H73M62 21.5H73', 'k'),
    face: () => rect(-39, -18, 78, 36, 'n k', 4) + rect(-8, -23, 16, 5, 's k') + rect(-33, -10, 66, 20, 's k') + each(12, 4, x => circle(x, 0, 1.4, 'h a')) + circle(-28, 0, 3.2) + circle(28, 0, 3.2) },
  rj45: { name: 'RJ45', kind: 'pairs', view: 'from above', hint: 'eight contacts, four pairs', look: 'a clear plastic plug seen from above: eight thin wires run to eight metal contacts at the front, and a latch sits below',
    side: () => cord(-34, 14) + rect(-34, -30, 98, 60, 'n k', 3) + rect(-24, -20, 10, 40, 's l') + path(each(8, 5.8, y => `M-14 ${y}H40`), 'l') + each(8, 5.8, y => rect(40, y - 1.9, 19, 3.8, 'h a')),
    face: () => rect(-30, -20, 60, 34, 'n k', 2) + each(8, 5.8, x => rect(x - 1.7, -19, 3.4, 11, 'h a')) + path('M-10 14L-7 23H7L10 14', 'n k') },
  rj11: { name: 'RJ11', kind: 'pairs', view: 'from above', hint: 'narrower; two or four contacts', look: 'a clear plastic plug seen from above, narrower, with a flat cord: only four wires run to four metal contacts at the front, and a latch sits below',
    side: () => cord(-34, 9) + rect(-34, -23, 82, 46, 'n k', 3) + rect(-24, -14, 10, 28, 's l') + path(each(4, 5.8, y => `M-14 ${y}H26`), 'l') + each(4, 5.8, y => rect(26, y - 1.9, 17, 3.8, 'h a')),
    face: () => rect(-23, -17, 46, 29, 'n k', 2) + each(6, 5.8, (x, i) => (i > 0 && i < 5 ? rect(x - 1.7, -16, 3.4, 10, 'h a') : rect(x - 1.7, -16, 3.4, 10, 'l'))) + path('M-9 12L-6 21H6L9 12', 'n k') },
  f: { name: 'F-type', kind: 'coax', hint: 'screwed on; the bare wire is the pin', look: 'a metal connector on a thick round cable: a six-sided nut to screw on, and the bare copper wire of the cable sticking out in the middle',
    side: () => cord(-46, 17) + rect(-46, -19, 40, 38, 's k', 2) + bars([-38, -34, -14], 19, 'l') + rect(-6, -14, 10, 28, 's k') + rect(4, -27, 34, 54, 'n k', 3) + path('M4 -10H38M4 10H38', 'k') + rect(38, -2.6, 26, 5.2, 'h a'),
    face: () => path('M30 0L15 26H-15L-30 0L-15 -26H15z', 'n k') + circle(0, 0, 20, 'l') + circle(0, 0, 17, 's k') + circle(0, 0, 11, 'n l') + circle(0, 0, 3, 'h a') },
  bnc: { name: 'BNC', kind: 'coax', hint: 'a quarter turn locks it', look: 'a round metal connector on a coaxial cable: a wide turning collar with a curved slot that ends in a round hole, and a short pin deep inside',
    side: () => cord(-50, 14) + rect(-50, -15, 38, 30, 's k') + path('M-46 -15V15M-41 -15V15M-36 -15V15M-31 -15V15M-26 -15V15M-21 -15V15M-16 -15V15', 'l') + rect(-12, -19, 14, 38) + rect(2, -34, 56, 68, 's k', 5) + path('M7 -26H24M7 -19H24M7 -12H24M7 -5H24M7 2H24M7 9H24M7 16H24M7 23H24', 'l') + path('M58 -20H48C40 -20 42 -2 34 4a6.5 6.5 0 1 0 8 9C50 6 49 -11 53 -11H58', 'n k'),
    face: () => circle(0, 0, 34, 's k') + circle(0, 0, 25) + rect(-5, -32, 10, 9, 'n k') + rect(-5, 23, 10, 9, 'n k') + circle(0, 0, 15, 's k') + circle(0, 0, 9, 'n k') + circle(0, 0, 2.8, 'h a') },
};
const KIND = { fiber: 'optical fiber', pairs: 'twisted pairs', coax: 'coaxial cable' };
const scaled = (x, y, k, ...parts) => `<g transform="translate(${x} ${y}) scale(${k})">${parts.join('')}</g>`;

/** One connector, large. `named: true` writes the name to it; without it the drawing can be a question. */
function connector({ kind = 'lc', named = false } = {}) {
  const p = PLUGS[kind];
  return svg(480, 176, `One connector from the side and from the front: ${p.look}.${named ? ` It is ${p.name}.` : ''}`,
    scaled(168, 78, 1.5, p.side()), scaled(382, 78, 1.5, p.face()),
    text(168, 166, `${named ? `${p.name}, ` : ''}${p.view || 'from the side'}`, { cls: 'q' }), text(382, 166, 'from the front', { cls: 'q' }));
}

const ORDER = ['sc', 'rj45', 'lc', 'rj11', 'st', 'f', 'mpo', 'bnc'];
function overview() {
  return svg(640, 588, `Eight connectors, each from the side and from the front. For optical fiber: ${['sc', 'lc', 'st', 'mpo'].map(k => `${PLUGS[k].name}, ${PLUGS[k].look}`).join('; ')}. For copper: ${['rj45', 'rj11', 'f', 'bnc'].map(k => `${PLUGS[k].name}, ${PLUGS[k].look}`).join('; ')}.`,
    ORDER.map((k, i) => {
      const x = (i % 2) * 324, y = Math.floor(i / 2) * 148, p = PLUGS[k];
      return [rect(x + 1, y + 1, 314, 140, 'n l'), text(x + 12, y + 21, p.name, { anchor: 'start', b: true, size: 15 }), text(x + 304, y + 21, KIND[p.kind], { anchor: 'end', size: 12, cls: 'q' }),
        at(x + 106, y + 70, p.side()), at(x + 252, y + 70, p.face()), text(x + 12, y + 131, p.hint, { anchor: 'start', size: 12.5 })];
    }));
}

/** Parts on a tray, lettered, without names: for the practical. kinds: up to six of the keys above. */
export const TRAY = { cell: { w: 316, h: 158 }, at: i => ({ x: (i % 2) * 324, y: Math.floor(i / 2) * 166 }) };
function tray({ kinds = ['st', 'rj11', 'bnc', 'lc', 'f', 'mpo'] } = {}) {
  const rows = Math.ceil(kinds.length / 2);
  return svg(640, rows * 166 - 6, `A tray with ${kinds.length} lettered parts, each from the side and from the front. ${kinds.map((k, i) => `${'ABCDEFGH'[i]}: ${PLUGS[k].look}`).join('. ')}.`,
    kinds.map((k, i) => {
      const { x, y } = TRAY.at(i), p = PLUGS[k];
      return [rect(x + 1, y + 1, 314, 156, 'n l'), text(x + 14, y + 24, 'ABCDEFGH'[i], { anchor: 'start', b: true, size: 17 }), at(x + 116, y + 62, p.side()), at(x + 258, y + 62, p.face())];
    }));
}

// ------------------------------------------------------------------ what is inside
/** Four cables cut through: the difference between coax and twinax is one circle. */
function inside() {
  const wire = (x, y, r, core) => circle(x, y, r, 'n k') + circle(x, y, core, 'h a');
  const cells = [
    ['Twisted pair', ['four pairs, eight wires', 'each pair is twisted'], () => circle(0, 0, 52) + [[-19, -19, 0.8], [19, -19, -0.6], [-19, 19, -0.9], [19, 19, 0.5]].map(([x, y, a]) => circle(x, y, 18, 'l dash') + wire(x - 8.5 * Math.cos(a), y - 8.5 * Math.sin(a), 8, 3) + wire(x + 8.5 * Math.cos(a), y + 8.5 * Math.sin(a), 8, 3)).join('')],
    ['Coax', ['one wire', 'inside one shield'], () => circle(0, 0, 52) + circle(0, 0, 42, 's d') + circle(0, 0, 37, 'n l') + circle(0, 0, 8, 'h a')],
    ['Twinax', ['two wires', 'inside one shield'], () => rect(-56, -34, 112, 68, 'n k', 34) + rect(-48, -26, 96, 52, 's d', 26) + wire(-21, 0, 20, 6) + wire(21, 0, 20, 6)],
    ['Fiber', ['one thread of glass', 'no metal, only light'], () => circle(0, 0, 52) + circle(0, 0, 40, 'l dash') + circle(0, 0, 25, 's k') + circle(0, 0, 13, 'n k') + circle(0, 0, 3.4, 'h a')],
  ];
  return svg(640, 226, 'Four cables cut through. Twisted pair: eight wires in four twisted pairs. Coax: one wire in the middle, and one shield around it. Twinax: two wires side by side inside one shield. Fiber: a thread of glass with a thin core.',
    cells.map(([name, note, draw], i) => [text(80 + i * 160, 18, name, { b: true, size: 14.5 }), at(80 + i * 160, 86, draw()), note.map((t, k) => text(80 + i * 160, 164 + k * 16, t, { size: 12.5 }))]),
    line(150, 212, 176, 212, 'd'), text(184, 216, 'shield', { anchor: 'start', size: 12.5, cls: 'q' }), circle(300, 212, 5, 'h a'), text(312, 216, 'copper, or the core that carries the light', { anchor: 'start', size: 12.5, cls: 'q' }));
}

/** Why one fiber reaches 300 m and the other 10 km: a pulse goes in and comes out. */
function modes() {
  const x0 = 150, x1 = 480;
  const row = (y, coreR, head, sub, rays, out, after) => {
    const mid = y + 68;
    return [text(8, y + 14, head, { anchor: 'start', b: true, size: 14.5 }), text(632, y + 14, sub, { anchor: 'end', size: 12.5, cls: 'q' }),
      circle(44, mid, 38, 's k'), circle(44, mid, 38 * coreR, 'fa a'),
      rect(x0, mid - 38, x1 - x0, 76, 's k'), rect(x0, mid - 38 * coreR, x1 - x0, 76 * coreR, 'n l'), rays(mid, 38 * coreR),
      path(`M98 ${mid + 22}h12c4 0 5 -44 9 -44s5 44 9 44h12`, 'a'), out(mid), text(565, mid + 44, after, { size: 12.5 })];
  };
  const zig = (mid, r, n, cls, dash) => { const d = (x1 - x0) / n; let p = `M${x0} ${mid}`; for (let i = 0; i < n; i++) p += `L${x0 + d * (i + 0.5)} ${mid + (i % 2 ? r : -r)}`; return path(`${p}L${x1} ${mid}`, cls, dash); };
  return svg(640, 268, 'Two fibers, each cut through and from the side. Multimode: a wide core, light takes several paths of different length, and a sharp pulse comes out wide and flat. Single-mode: a very thin core, one path, and the pulse comes out as sharp as it went in.',
    row(0, 0.4, 'Multimode', 'core 50 µm of 125 µm: many paths', (m, r) => zig(m, r - 1, 9, 'd', true) + zig(m, r - 1, 4, 'd') + line(x0, m, x1, m, 'a'), m => path(`M494 ${m + 22}h10c16 0 28 -22 60 -22s46 22 62 22h8`, 'a'), 'smeared'),
    row(134, 0.075, 'Single-mode', 'core about 9 µm of 125 µm: one path', m => line(x0, m, x1, m, 'a'), m => path(`M530 ${m + 22}h22c4 0 5 -42 9 -42s5 42 9 42h30`, 'a'), 'still sharp'));
}

/** One lane against four. */
function lanes() {
  const lane = (y, n, head, holes, w, list) => [rect(1, y, 638, 118, 'n l'), text(14, y + 22, head, { anchor: 'start', b: true, size: 14.5 }),
    rect(30, y + 36, w, 62, 's k', 3), holes(30 + w / 2, y + 66), rect(30 + w / 2 - 22, y + 98, 44, 7, 'n k', 2),
    Array.from({ length: n }, (_, i) => arrow(188, y + 68 + (i - (n - 1) / 2) * 16, 306, y + 68 + (i - (n - 1) / 2) * 16, { cls: 'd', both: true })),
    list.map(([a, b], i) => text(340, y + 34 + i * 23 + (3 - list.length) * 12, a, { anchor: 'start', b: true, size: 14 }) + text(412, y + 34 + i * 23 + (3 - list.length) * 12, b, { anchor: 'start', size: 13.5 }))];
  return svg(640, 250, 'Two kinds of modules from the front. SFP: narrow, two round openings for a pair of LC connectors, one lane. SFP carries 1 gigabit per second, SFP+ 10, SFP28 25. QSFP: wider, often one flat opening for an MPO connector, four lanes. QSFP+ carries 4 times 10, QSFP28 4 times 25.',
    lane(1, 1, 'SFP: one lane', (x, y) => [-19, 19].map(d => rect(x + d - 14, y - 16, 28, 30) + circle(x + d, y, 5, 'fa k')).join(''), 96, [['SFP', '1 Gbps'], ['SFP+', '10 Gbps'], ['SFP28', '25 Gbps (the name says 28, count 25)']]),
    lane(130, 4, 'QSFP: four lanes (quad)', (x, y) => rect(x - 42, y - 13, 84, 24) + each(12, 5, d => circle(x + d, y - 1, 1.6, 'h a')), 128, [['QSFP+', '4 x 10 = 40 Gbps'], ['QSFP28', '4 x 25 = 100 Gbps']]));
}

/** Two floors of one building: where the air goes decides about the jacket. */
function jackets() {
  const air = (x, y) => arrow(x, y, x + 58, y, { cls: 'g' });
  const say = (x, y, t, b = true) => text(x, y, t, { anchor: 'start', size: 12.5, b, cls: b ? '' : 'q' });
  return svg(640, 330, 'A building cut open. On the upper floor the return air flows through the open space above the drop ceiling: the cable there must be plenum-rated, CMP. On the lower floor the air stays in a metal duct, so the space above that ceiling is not a plenum. A shaft joins the floors: riser cable, CMR. In the room along the wall: ordinary cable, CM.',
    rect(1, 1, 638, 328, 's k'), rect(9, 9, 482, 150), rect(9, 169, 482, 152), rect(507, 9, 124, 312),
    // upper floor
    path('M24 32H480', 'a'), say(24, 26, 'plenum cable, CMP'), say(24, 54, 'open return air', false), air(150, 50), air(250, 50), air(350, 50), line(9, 64, 491, 64, 'k', true), say(24, 82, 'drop ceiling', false),
    dev('pc', 428, 126), path('M250 148H404', 'a'), text(242, 152, 'along the wall: ordinary cable, CM', { anchor: 'end', size: 12.5, b: true }),
    // lower floor
    path('M24 192H480', 'a'), say(24, 186, 'not a plenum: CM or CMR will do'), rect(24, 201, 440, 24, 'n k'), say(34, 217, 'air in a metal duct', false), air(170, 213), air(270, 213), air(370, 213), line(9, 234, 491, 234, 'k', true), dev('pc', 428, 288),
    // the shaft
    path('M544 20V310M480 32H544M480 192H544', 'a'), say(554, 106, 'riser cable,'), say(554, 122, 'CMR'), say(554, 146, 'in the shaft', false), say(554, 162, 'between', false), say(554, 178, 'floors', false));
}

/** The way to a satellite and back, twice. Not to scale, and the label says so. */
function satellite() {
  const sat = (x, y) => rect(x - 9, y - 8, 18, 16, 'n k') + rect(x - 36, y - 6, 24, 12, 'fd d') + rect(x + 12, y - 6, 24, 12, 'fd d');
  const side = (ox, y, height, name, list) => [text(ox + 8, 20, name, { anchor: 'start', b: true, size: 14.5 }), sat(ox + 110, y),
    arrow(ox + 44, 222, ox + 98, y + 14, { cls: 'a', both: true }), arrow(ox + 122, y + 14, ox + 176, 222, { cls: 'a', both: true }), text(ox + 200, y + 5, height, { anchor: 'start', size: 13, b: true }),
    dev('building', ox + 34, 246, 'site'), dev('server', ox + 186, 246, 'ground station'), list.map((t, i) => text(ox + 200, y + 24 + i * 16, t, { anchor: 'start', size: 12.5, cls: 'q' }))];
  return svg(640, 290, 'Two satellites, not to scale. A geostationary one, 35,786 kilometers up: a request and its reply cross that distance four times, which takes about 480 milliseconds before anything else is added. One in low orbit, about 550 kilometers up: the same four trips take about 7 milliseconds.',
    line(1, 266, 639, 266, 'l'), line(330, 8, 330, 262, 'l', true),
    side(0, 52, '35,786 km', 'Geostationary (GEO)', ['4 trips: 480 ms', 'in practice 600 ms', 'or more']), side(340, 150, '550 km', 'Low orbit (LEO)', ['4 trips: 7 ms', 'in practice', '30 to 60 ms']));
}

// ------------------------------------------------------------------ the survey for the practical "link-parts"
/** links: [{ a: { dev, name, port }, b: { … }, len, speed, where, zone }] */
function survey({ links = [
  { a: { dev: 'switch', name: 'Closet, floor 2', port: 'RJ45, PoE' }, b: { dev: 'ap', name: 'Access point', port: 'RJ45, PoE' }, len: '78 m', speed: '10 Gbps', where: 'through the return air space above the ceiling', zone: true },
  { a: { dev: 'switch', name: 'Main building', port: 'SFP+ slot' }, b: { dev: 'switch', name: 'Laboratory', port: 'SFP+ slot' }, len: '2.4 km', speed: '10 Gbps', where: 'in a duct under the street' },
] } = {}) {
  const H = 104;
  return svg(640, links.length * H, `A list of ${links.length} links. ${links.map((l, i) => `Link ${i + 1}: ${l.a.name} (${l.a.port}) to ${l.b.name} (${l.b.port}), ${l.len}, ${l.speed}, ${l.where}`).join('. ')}.`,
    links.map((l, i) => {
      const y = i * H;
      return [i ? line(1, y, 639, y, 'l') : '', text(6, y + 24, String(i + 1), { anchor: 'start', b: true, size: 18 }),
        l.zone ? rect(146, y + 14, 348, 64, 'z fr') : '', line(110, y + 40, 530, y + 40, 'a'),
        dev(l.a.dev, 78, y + 38, [l.a.name, l.a.port], { size: 12 }), dev(l.b.dev, 562, y + 38, [l.b.name, l.b.port], { size: 12 }),
        text(320, y + 31, `${l.len}, ${l.speed}`, { b: true, size: 14 }), text(320, y + 62, l.where, { size: 13 })];
    }));
}

export default {
  connector,
  'connector-overview': overview,
  'connector-tray': tray,
  'cable-inside': inside,
  'fiber-modes': modes,
  'module-lanes': lanes,
  'jacket-zones': jackets,
  'satellite-delay': satellite,
  'link-survey': survey,
};
