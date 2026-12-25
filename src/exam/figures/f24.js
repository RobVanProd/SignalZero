// Figures for objective 2.4: rooms, panels, racks, air and power.
import { svg, text, rect, line, path, circle, dev, arrow, at, box } from './kit.js';

const small = (kind, x, y, k = 0.72) => `<g transform="translate(${x} ${y}) scale(${k})">${dev(kind, 0, 0)}</g>`;
const say = (x, y, s, o = {}) => text(x, y, s, { anchor: 'start', size: 12, ...o });

// ------------------------------------------------------------------ the face of a device in a rack, w x h, from its left edge
const FACE = {
  panel: (w, h) => Array.from({ length: 12 }, (_, i) => rect(w - 176 + i * 14, h / 2 - 5, 10, 9, 's l')).join(''),
  fiber: (w, h) => Array.from({ length: 6 }, (_, i) => circle(w - 162 + i * 28 - 5, h / 2, 3.2, 's l') + circle(w - 162 + i * 28 + 5, h / 2, 3.2, 's l')).join(''),
  switch: (w, h) => Array.from({ length: 12 }, (_, i) => rect(w - 176 + i * 14, h / 2 - 7, 10, 6, 'n k') + rect(w - 176 + i * 14, h / 2 + 1, 10, 6, 'n k')).join(''),
  router: (w, h) => Array.from({ length: 4 }, (_, i) => rect(w - 60 + i * 14, h / 2 - 5, 10, 9, 'n k')).join(''),
  server: (w, h) => Array.from({ length: 8 }, (_, i) => rect(w - 176 + i * 18, 6, 14, h - 12, 'n l')).join('') + circle(w - 20, h / 2, 2.4, 'h g'),
  ups: (w, h) => rect(w - 176, h / 2 - 9, 60, 18, 'fg g') + Array.from({ length: 3 }, (_, i) => line(w - 162 + i * 16, h / 2 - 9, w - 162 + i * 16, h / 2 + 9, 'g')).join('') + circle(w - 20, h / 2, 2.4, 'h g'),
  blank: () => '',
};
const RX = 40, RW = 372;
/** The top edge, in the drawing, of a device that begins at unit u and is h units high. n: units of the rack, U: pixels per unit. */
export const unitY = (n, u, h = 1, U = 24) => 10 + (n - (u + h - 1)) * U;
export const RACK = { x: RX, w: RW, tall: 28 }; // tall: pixels per unit where pick lists sit in the rack

// ------------------------------------------------------------------ air: a rack from the side, cold aisle left, hot aisle right
/** A device from the side. dir 1: the air runs from cold to hot. ports: 'l' or 'r' marks the side with the sockets. */
const slab = (x, y, w, name, dir, ports) => rect(x, y, w, 26, 'n k') + text(x + w / 2, y + 17, name, { size: 12.5 }) + (ports ? Array.from({ length: 3 }, (_, i) => rect(ports === 'l' ? x + 2 : x + w - 7, y + 3 + i * 7.5, 5, 5, 'fa a')).join('') : '')
  + (dir > 0 ? arrow(x - 34, y + 13, x - 3, y + 13, { cls: 'd' }) + arrow(x + w + 3, y + 13, x + w + 34, y + 13, { cls: 'r' }) : dir < 0 ? arrow(x + w + 34, y + 13, x + w + 3, y + 13, { cls: 'r' }) + arrow(x - 3, y + 13, x - 34, y + 13, { cls: 'r' }) : '');

export default {
  // MDF at the bottom, one IDF per floor above it, fiber in the shaft, copper to the desks.
  closets: () => {
    const y = [14, 94, 174, 254], X0 = 150, R = X0 + 88; // R: the shaft, with the switches in it
    return svg(640, 336, 'Cross section of a building. In the basement the provider\'s line comes in and ends in the MDF with the core switch. On each of the three floors above is an IDF with an access switch. Fiber runs up the riser from the MDF to every IDF. On the floors, copper cables of up to 100 meters run from the IDF to PCs, phones and access points.',
      rect(X0, 6, 484, 324, 's k'),
      y.map((v, i) => rect(X0 + 8, v, 468, 72, 'n l') + rect(X0 + 8, v, 112, 72, i === 3 ? 'fa k' : 'fd k') + say(X0 + 16, v + 18, i === 3 ? 'MDF' : 'IDF', { b: true, size: 13.5 }) + (i === 3 ? say(X0 + 128, v + 18, 'basement', { cls: 'q' }) : say(X0 + 16, v + 34, `floor ${3 - i}`, { cls: 'q' }))),
      [0, 1, 2].map(i => line(R + (i - 1) * 13, y[i] + 44, R + (i - 1) * 13, y[3] + 46, 'a')), // one fiber for each IDF; they pass behind the lower switches
      [0, 1, 2].map(i => small('switch', R, y[i] + 44, 0.86)), small('l3switch', R, y[3] + 46, 0.86), dev('server', X0 + 230, y[3] + 36, null), say(X0 + 252, y[3] + 40, 'servers', { size: 12.5 }),
      [0, 1, 2].map(i => [0, 1, 2].map(j => line(R + 23, y[i] + 38 + j * 5, X0 + 220 + j * 105, y[i] + 38 + j * 5, 'd')).join('') + ['pc', 'phone', 'ap'].map((k, j) => small(k, X0 + 230 + j * 105, y[i] + (k === 'ap' ? 38 : 42), 0.8)).join('') + say(X0 + 128, y[i] + 18, i ? 'copper' : 'copper, at most 100 m to each device', { cls: 'q' })),
      dev('cloud', 52, 296, null), say(4, 262, 'provider\'s line', { size: 12.5, b: true }), line(78, 300, R - 23, 300, 'k'),
      say(4, 94, 'fiber in the riser', { size: 12.5, b: true }), say(4, 110, 'from the MDF', { cls: 'q' }), say(4, 125, 'to every IDF', { cls: 'q' }), line(108, 90, R - 16, 90, 'l', true));
  },

  // What is between a PC and its switch. The cable in the wall never moves.
  'panel-path': () => {
    const y = 74, y2 = 192;
    const panel = (x, v, name, dots) => rect(x, v - 34, 30, 68, 's k') + dots.map((d, i) => (name === 'fiber' ? circle(x + 23, v - 20 + i * 20, 3.4, 'n k') : rect(x + 19, v - 24 + i * 20, 8, 9, 'n k'))).join('');
    return svg(640, 252, 'Two paths into a wiring closet. Top: a PC is connected by a cord to the wall jack, a fixed copper cable runs from there to the back of the patch panel, and a short patch cord runs from its front to the switch. Bottom: a fixed fiber cable from the MDF ends at the fiber distribution panel, and a fiber cord runs from there to the transceiver in the switch.',
      dev('pc', 28, y, null), line(47, y, 112, y, 'a'), rect(112, y - 13, 20, 26, 'n k'), rect(118, y - 5, 8, 9, 's k'), `<g stroke-width="3">${line(132, y, 400, y, 'k')}</g>`, panel(400, y, 'copper', [0, 1, 2]), path(`M430 ${y}c22 0 20 26 42 26s20-26 42-26`, 'a'), dev('switch', 540, y, null),
      text(80, y - 12, 'cord', { size: 12.5 }), text(122, y + 32, 'wall jack', { size: 12.5 }), text(266, y - 12, 'cable in the wall, never moved', { size: 12.5 }), text(415, y - 44, 'patch panel', { size: 12.5, b: true }), text(480, y - 10, 'patch cord', { size: 12.5 }), text(540, y + 32, 'switch', { size: 12.5 }),
      line(0, 126, 640, 126, 'l', true),
      dev('l3switch', 28, y2, null), `<g stroke-width="3">${line(54, y2, 400, y2, 'd')}</g>`, panel(400, y2, 'fiber', [0, 1, 2]), path(`M430 ${y2}c22 0 20 26 42 26s20-26 42-26`, 'd'), dev('switch', 540, y2, null),
      text(28, y2 + 34, 'MDF', { size: 12.5, b: true }), text(230, y2 - 12, 'fiber cable in the riser', { size: 12.5 }), text(415, y2 - 44, 'fiber distribution panel', { size: 12.5, b: true }), text(480, y2 - 10, 'fiber cord', { size: 12.5 }), text(540, y2 + 32, 'SFP slot', { size: 12.5 }));
  },

  /**
   * A rack from the front. units: its height. items: { u: lowest unit, h, name, note, face, cls } where cls colors the
   * box (default plain) and face draws what one sees; notes: { u, s } are remarks beside a unit. U: pixels per unit.
   */
  'rack-elevation': ({ units = 12, items = [], notes = [], U = 24 }) => {
    const H = units * U + 20, wide = notes.length ? 640 : 480;
    return svg(wide, H + 4, `A rack of ${units} units seen from the front, counted from the bottom. ${[...items].sort((a, b) => b.u - a.u).map(i => `Unit ${i.h > 1 ? `${i.u} to ${i.u + i.h - 1}` : i.u}: ${i.name}.`).join(' ')}`,
      rect(RX - 12, 4, RW + 24, H - 8, 's k'), rect(RX, 10, RW, units * U, 'n l'),
      Array.from({ length: units }, (_, i) => text(RX - 18, unitY(units, i + 1, 1, U) + U / 2 + 4.5, String(i + 1), { anchor: 'end', size: 12, cls: 'q' })),
      items.map(i => at(RX, unitY(units, i.u, i.h, U), rect(0, 0, RW, i.h * U, i.cls || 'n k'), i.face ? FACE[i.face](RW, i.h * U) : '', say(10, (i.h * U) / 2 + 4.5, i.name, { size: 12.5, b: true }))),
      notes.map(n => say(RX + RW + 18, unitY(units, n.u, 1, U) + U / 2 + 4.5, n.s, { cls: 'q' })));
  },

  // Two rows from the side: fronts to the cold aisle, backs to the hot one.
  aisles: () => {
    const row = (x, front) => rect(x, 60, 84, 150, 's k') + [72, 116, 160].map(v => rect(x + 6, v, 72, 34, 'n k') + text(x + 42, v + 21, v === 116 ? 'switch' : 'server', { size: 12.5 }) + (front === 'r' ? arrow(x + 122, v + 17, x + 88, v + 17, { cls: 'd' }) + arrow(x - 4, v + 17, x - 38, v + 17, { cls: 'r' }) : arrow(x - 38, v + 17, x - 4, v + 17, { cls: 'd' }) + arrow(x + 88, v + 17, x + 122, v + 17, { cls: 'r' }))).join('')
      + text(front === 'r' ? x + 62 : x + 22, 52, 'front', { size: 12.5 }) + text(front === 'r' ? x + 20 : x + 62, 52, 'back', { size: 12.5 });
    return svg(640, 246, 'Two rows of racks seen from the side. Their fronts face each other across the cold aisle in the middle, where cold air comes in. Their backs face the hot aisles on the left and right, from where the hot air goes back to the air conditioning.',
      rect(248, 60, 144, 150, 'fd'), rect(60, 60, 104, 150, 'fr'), rect(476, 60, 104, 150, 'fr'),
      row(164, 'r'), row(392, 'l'), line(20, 210, 620, 210, 'k'),
      text(320, 229, 'cold aisle', { b: true, size: 13.5 }), text(112, 229, 'hot aisle', { b: true, size: 13.5 }), text(528, 229, 'hot aisle', { b: true, size: 13.5 }),
      arrow(320, 6, 320, 56, { cls: 'd' }), text(334, 20, 'cold air in', { size: 12.5, anchor: 'start' }), arrow(112, 56, 112, 8, { cls: 'r' }), text(124, 20, 'hot air out', { size: 12.5, anchor: 'start' }), arrow(528, 56, 528, 8, { cls: 'r' }), text(516, 20, 'hot air out', { size: 12.5, anchor: 'end' }));
  },

  // The same switch mounted three ways. The air must always run from cold to hot.
  'port-side': () => {
    const P = [['Ports in the hot aisle', 'port-side exhaust', 1, 'r', 'g'], ['Ports in the cold aisle', 'port-side intake', 1, 'l', 'g'], ['Ports in the hot aisle', 'port-side intake: wrong', -1, 'r', 'r']];
    return svg(640, 214, 'Three racks from the side, cold aisle on the left, hot aisle on the right. First: the switch has its ports on the hot side and air leaves there, port-side exhaust. Second: its ports are on the cold side and air enters there, port-side intake. Third, wrong: its ports are on the hot side and air enters there, so it draws in hot air.',
      P.map(([how, name, dir, ports, ok], i) => at(i * 216, 0, rect(0.5, 0.5, 207, 200, 'n l'), rect(1, 40, 58, 118, 'fd'), rect(149, 40, 58, 118, 'fr'), rect(59, 40, 90, 118, 's k'),
        text(104, 20, how, { size: 12.5 }), say(6, 54, 'cold', { cls: 'q' }), text(202, 54, 'hot', { anchor: 'end', size: 12, cls: 'q' }), slab(64, 60, 80, 'server', 1), slab(64, 92, 80, 'switch', dir, ports), slab(64, 124, 80, 'server', 1),
        text(104, 181, name, { size: 13, b: true }), rect(20, 188, 168, 4, `h ${ok}`))));
  },

  /**
   * One rack from the side, for a diagnosis. fault: 'switch' (one device blows the wrong way), 'gap' (an open unit lets
   * warm air back), 'row' (the next row blows into the cold aisle). ports: 'l' or 'r', the side of the switch with the
   * sockets: l is the cold aisle, r the hot one.
   */
  'airflow-side': ({ fault = 'gap', temp = 34, ports = 'r' }) => {
    const x = 330, w = 104, wrong = fault === 'switch', next = fault === 'row';
    const told = { switch: 'In the servers the air runs from the cold aisle to the hot aisle, in the switch it runs from hot to cold.', gap: 'In all devices the air runs from cold to hot. One unit between them is empty and open, and air moves through it from the hot aisle back to the cold aisle.', row: 'In all devices the air runs from cold to hot. The next row across the cold aisle has its back to it and blows hot air into it.' }[fault];
    const slots = [['switch', wrong ? -1 : 1, ports], fault === 'gap' ? null : ['server', 1], ['server', 1], ['server', 1]];
    return svg(600, 240, `A rack seen from the side, cold aisle on the left, hot aisle on the right. At the top is a switch with its ports on the side of the ${ports === 'r' ? 'hot' : 'cold'} aisle, below it servers. ${told} The air in the cold aisle is at ${temp} degrees Celsius.`,
      rect(150, 34, 180, 164, 'fd'), rect(434, 34, 120, 164, 'fr'), rect(x, 34, w, 164, 's k'), rect(46, 34, 104, 164, 's k'), line(20, 198, 580, 198, 'k'),
      text(240, 218, 'cold aisle', { b: true, size: 13 }), text(494, 218, 'hot aisle', { b: true, size: 13 }), text(98, 218, 'next row', { size: 12.5 }), text(382, 218, 'this rack', { size: 12.5 }),
      slots.map((v, i) => { const y = 44 + i * 37; return v ? slab(x + 6, y, w - 12, ...v) : rect(x + 6, y, w - 12, 26, 'n l dash') + text(x + w / 2, y + 12, 'open', { size: 12, cls: 'q' }) + path(`M${x + w + 34} ${y - 4}c-12 23 -22 23 -34 23`, 'r') + arrow(x + w, y + 19, x - 34, y + 19, { cls: 'r' }); }),
      [44, 81, 118, 155].map(y => rect(52, y, 92, 26, 'n k') + text(98, y + 17, 'server', { size: 12.5 }) + (next ? arrow(147, y + 13, 180, y + 13, { cls: 'r' }) : arrow(180, y + 13, 147, y + 13, { cls: 'd' }))),
      arrow(240, 4, 240, 32, { cls: 'd' }), say(252, 18, 'cold air in'), box(203, 94, 74, 26, `${temp} °C`, { cls: 'n k', b: true, size: 13 }));
  },

  // Two feeds, each with its own breaker, UPS and PDU, and devices that hang on both.
  'power-path': () => {
    const feed = (y, n, cls) => box(96, y, 100, 44, ['breaker ' + n, ['20 A, 120 V', { cls: 'q', size: 12 }]], { size: 12.5, b: true }) + arrow(196, y + 22, 236, y + 22, { cls }) + rect(238, y, 92, 44, 'fg k') + text(284, y + 19, 'UPS ' + n, { size: 12.5, b: true }) + text(284, y + 35, 'battery', { size: 12, cls: 'q' }) + arrow(330, y + 22, 370, y + 22, { cls }) + rect(372, y + 6, 104, 32, 's k') + text(388, y + 26, 'PDU ' + n, { size: 12.5, b: true, anchor: 'start' }) + [0, 1].map(i => rect(444 + i * 14, y + 16, 9, 11, 'n k')).join('');
    return svg(640, 206, 'Power comes from the building and splits into two feeds, A and B. Each has its own breaker, its own UPS with a battery and its own PDU. Every server has two redundant power supplies, one on PDU A and one on PDU B.',
      dev('building', 28, 103, null), text(28, 140, 'power', { size: 12.5 }), path('M46 96H70V42H96', 'a'), path('M46 110H70V164H96', 'd'), feed(20, 'A', 'a'), feed(142, 'B', 'd'),
      [560, 612].map(x => rect(x - 18, 66, 36, 74, 'n k') + text(x, 107, 'server', { size: 11.5 })),
      path('M476 42H560V66', 'a'), path('M560 42H612V66', 'a'), path('M476 164H560V140', 'd'), path('M560 164H612V140', 'd'));
  },
};
