// Figures for objective 3.1. The first three draw the same small part of the clinic, once per layer; the wiring, the
// trunks and the blocked riser are those of the game.
import { svg, text, lines, box, rect, line, arrow, path, circle, dev, zone } from './kit.js';

const m = (x, y, s, o = {}) => text(x, y, s, { mono: true, size: 12, ...o });
const q = (x, y, s, o = {}) => text(x, y, s, { size: 12, cls: 'q', ...o });

// where everything is on the diagrams for layer 1 and layer 2, so that you can compare them
const P = { rtr: [48, 100], sw: [262, 100], swb: [566, 100], core: [112, 252], pc: [262, 252], nurse: [510, 252], lap: [608, 252] };
const W = 660;
const above = ([x, y], s) => q(x, y - 41, s);
const people = () => [dev('server', ...P.core, 'CORE-SRV'), dev('pc', ...P.pc, 'DISPATCH-01'), dev('pc', ...P.nurse, 'NURSE-STATION', { size: 12 }), dev('laptop', ...P.lap, 'STAFF-LAPTOP', { size: 12 })];

const layer1 = () => svg(W, 312, 'Layer 1 diagram: which port is connected to which by which cable, and in which room. EDGE-RTR Gi0/1 is connected through patch panel PP-C1 to ACCESS-SW Gi0/1. Two risers of 47 meters connect ACCESS-SW and DIST-SW-B on ports Gi0/23 and Gi0/24. Computers are connected to numbered ports, with the length of each cable.',
  path('M4 4H350V210H190V306H4Z', 'z'), text(13, 21, 'Network room', { anchor: 'start', size: 12, b: true, cls: 'q' }), zone(202, 218, 148, 88), zone(452, 4, 204, 302, 'Ward B'),
  line(66, 100, 112, 100), line(174, 100, 236, 100), line(288, 94, 540, 94), line(288, 106, 540, 106),
  line(252, 113, 118, 232), line(262, 113, 262, 234), line(558, 113, 516, 234), line(572, 113, 604, 236),
  dev('router', ...P.rtr, 'EDGE-RTR', { up: true }), above(P.rtr, 'rack A'), box(112, 87, 62, 26, 'PP-C1', { cls: 's k', size: 12, mono: true }), q(143, 79, 'Cat 6, 2 m'), q(143, 130, 'P01 to P04'),
  dev('switch', ...P.sw, 'ACCESS-SW', { up: true }), above(P.sw, 'rack B'), dev('switch', ...P.swb, 'DIST-SW-B', { up: true }), above(P.swb, 'wall rack'),
  m(89, 92, 'Gi0/1'), m(206, 92, 'Gi0/1'), m(316, 87, 'Gi0/23'), m(316, 122, 'Gi0/24'), m(512, 87, 'Gi0/23'), m(512, 122, 'Gi0/24'),
  text(402, 87, 'riser A', { size: 12 }), text(402, 121, 'riser B', { size: 12 }), q(402, 138, 'Cat 6, 47 m each'), people(), q(P.core[0], 302, 'rack D'), q(P.pc[0], 302, 'dispatch desk'),
  m(192, 158, 'Gi0/3', { anchor: 'end' }), q(172, 175, '3 m', { anchor: 'end' }), m(269, 172, 'Gi0/2', { anchor: 'start' }), q(269, 189, '18 m', { anchor: 'start' }),
  m(530, 172, 'Gi0/2', { anchor: 'end' }), q(524, 189, '22 m', { anchor: 'end' }), m(597, 172, 'Gi0/3', { anchor: 'start' }), q(602, 189, '15 m', { anchor: 'start' }));

const tag = (x, y, n) => box(x - 31, y - 10, 62, 20, `VLAN ${n}`, { cls: n === 10 ? 'fd d' : 'fg g', size: 12, b: true });
const layer2 = () => svg(W, 312, 'Layer 2 diagram of the same network: ACCESS-SW is the root bridge. Trunks carry VLAN 10 and 20 to the router and over both risers. Riser B is blocked by spanning tree at port Gi0/24 of DIST-SW-B. CORE-SRV, DISPATCH-01 and NURSE-STATION are in VLAN 10, STAFF-LAPTOP is in VLAN 20.',
  line(66, 100, 236, 100, 'k'), line(288, 94, 540, 94, 'k'), line(288, 106, 540, 106, 'l', true),
  line(252, 113, 118, 232, 'd'), line(262, 113, 262, 234, 'd'), line(558, 113, 516, 234, 'd'), line(572, 113, 604, 236, 'g'),
  dev('router', ...P.rtr, 'EDGE-RTR', { up: true }), dev('switch', ...P.sw, 'ACCESS-SW', { up: true }), above(P.sw, 'root bridge'), dev('switch', ...P.swb, 'DIST-SW-B', { up: true }),
  text(151, 92, 'trunk: VLAN 10, 20', { size: 12 }), text(404, 86, 'riser A, trunk: VLAN 10, 20', { size: 12 }), path('M519 100l12 12M531 100l-12 12', 'r'), text(404, 124, 'riser B, blocked at Gi0/24', { size: 12 }),
  people(), tag(185, 172, 10), tag(262, 172, 10), tag(532, 178, 10), tag(604, 178, 20));

const layer3 = () => svg(W, 322, 'Layer 3 diagram of the same network: EDGE-RTR connects three networks. 198.51.100.0/30 leads to the provider, 10.42.10.0/24 contains CORE-SRV, DISPATCH-01 and NURSE-STATION, 10.42.20.0/24 contains STAFF-LAPTOP. No switch is drawn, because these switches do not route.',
  line(72, 164, 222, 164), line(252, 153, 300, 118), line(252, 175, 300, 212),
  ...[362, 474, 592].map(x => line(x, 74, x, 104, 'd')), line(474, 226, 474, 250, 'g'),
  dev('cloud', 44, 164, 'provider'), dev('router', 240, 164, 'EDGE-RTR'),
  m(90, 157, '.1'), m(206, 157, '.2'), m(146, 183, '198.51.100.0/30'),
  m(266, 132, '.1'), m(284, 184, '.1', { anchor: 'start' }),
  rect(300, 104, 356, 26, 'fd d'), m(310, 121, '10.42.10.0/24', { anchor: 'start', b: true, size: 13 }), text(646, 121, 'VLAN 10, CLINIC', { anchor: 'end', size: 12.5 }),
  rect(300, 200, 356, 26, 'fg g'), m(310, 217, '10.42.20.0/24', { anchor: 'start', b: true, size: 13 }), text(646, 217, 'VLAN 20, STAFF', { anchor: 'end', size: 12.5 }),
  dev('server', 362, 52, 'CORE-SRV', { up: true }), dev('pc', 474, 54, 'DISPATCH-01', { up: true }), dev('pc', 592, 54, 'NURSE-STATION', { up: true }), dev('laptop', 474, 266, 'STAFF-LAPTOP'),
  m(368, 95, '.10', { anchor: 'start' }), m(480, 95, '.100', { anchor: 'start' }), m(598, 95, '.101', { anchor: 'start' }), m(480, 246, '.100', { anchor: 'start' }));

/** Rack D from the front: [lowest unit, height, name, what for]. */
const RACK = [[32, 1, 'CORE-SRV', 'DHCP, DNS'], [28, 1, 'CLINIC-APP', 'patient records'], [25, 1, 'CLINIC-OLD', 'to be removed'], [19, 2, 'CCTV-NVR', 'video recorder']];
function rack() {
  const top = 34, low = 17, u = 17, y = n => 34 + (top - n) * u;
  const own = n => RACK.find(([at, h]) => n >= at && n < at + h);
  const rows = [];
  for (let n = top; n >= low; n--) {
    const d = own(n);
    rows.push(m(138, y(n) + 13, String(n), { anchor: 'end', cls: 'q' }), m(454, y(n) + 13, String(n), { anchor: 'start', cls: 'q' }));
    if (!d) rows.push(rect(150, y(n), 292, u, 'l'));
  }
  return svg(560, 34 + 18 * u + 34, 'Rack D from the front, units 17 to 34. Unit 32 CORE-SRV, unit 28 CLINIC-APP, unit 25 CLINIC-OLD marked to be removed, units 19 and 20 CCTV-NVR. All other units are empty.',
    text(296, 18, 'Rack D, front', { b: true, size: 14 }), q(138, 18, 'unit', { anchor: 'end' }), rect(144, 28, 304, 18 * u + 12, 'k'), rows,
    RACK.map(([at, h, name, does]) => [rect(150, y(at + h - 1), 292, u * h, name === 'CLINIC-OLD' ? 'fr k' : 's k'), m(160, y(at + h - 1) + u * h / 2 + 5, name, { anchor: 'start', b: true, size: 13 }), text(434, y(at + h - 1) + u * h / 2 + 4, does, { anchor: 'end', size: 12 })]),
    q(296, 34 + 18 * u + 26, 'units 1 to 16 and 35 to 42 are reserved and not shown'));
}

/** One floor of the library with two access points and the signal measured on it. */
const heatmap = () => {
  const x = 8, y = 26, w = 544, h = 268;
  const ap = [[150, 124], [330, 196]];
  const ring = (r, cls) => ap.map(([ax, ay]) => circle(ax, ay, r, cls));
  return svg(560, 356, 'Heat map of a library floor. Around the two access points the signal is minus 55 dBm or better, farther out minus 67 or better. The archive in the upper right corner, behind a thick wall, gets only minus 78 dBm. The room marked Children, below it, gets minus 72 dBm.',
    text(x, 16, 'Library, first floor. Survey of the 5 GHz band', { anchor: 'start', b: true, size: 13.5 }),
    '<clipPath id="hm31"><rect x="8" y="26" width="544" height="268"/></clipPath>', rect(x, y, w, h, 'fr l'),
    '<g clip-path="url(#hm31)">', ring(150, 'fa l'), ring(76, 'fg l'), '</g>', rect(452, y, 100, 124, 'fr'),
    rect(x, y, w, h, 'k'), line(452, y, 452, 150, 'k'), line(449, y, 449, 150, 'k'), line(452, 150, 516, 150, 'k'), line(230, y, 230, 96, 'k'), line(230, 226, 230, y + h, 'k'),
    ap.map(([ax, ay], i) => dev('ap', ax, ay, `AP ${i + 1}`)),
    text(20, 284, 'Reading room', { anchor: 'start', b: true, size: 12.5 }), text(244, 288, 'Desk and catalog', { anchor: 'start', b: true, size: 12.5 }), text(503, 46, 'Archive', { b: true, size: 12.5 }), text(540, 284, 'Children', { anchor: 'end', b: true, size: 12.5 }),
    m(150, 186, '\u221248'), m(330, 258, '\u221250'), m(262, 126, '\u221258'), m(74, 236, '\u221266'), m(400, 92, '\u221265'), m(503, 96, '\u221278', { b: true }), m(508, 226, '\u221272'),
    [['fg', '\u221255 dBm or better'], ['fa', '\u221267 or better: good for calls'], ['fr', 'weaker than \u221267']].map(([c, s], i) => [rect(8 + [0, 160, 374][i], 310, 18, 14, `${c} k`), text(32 + [0, 160, 374][i], 321, s, { anchor: 'start', size: 12.5 })]),
    q(8, 346, 'Each number was measured at that spot, in dBm. Closer to zero is stronger.', { anchor: 'start' }));
};

/** How long a model is sold, how long it is patched, and how long our contract runs. */
const lifecycle = () => {
  const X = yr => 128 + (yr - 2020) * 42;
  const bar = (y, a, b, name, s, cls) => [text(118, y + 15, name, { anchor: 'end', size: 12.5, b: true }), rect(X(a), y, X(b) - X(a), 22, `${cls} k`), text(X(a) + 9, y + 15, s, { anchor: 'start', size: 12 })];
  return svg(620, 184, 'Three bars on a time line from 2020 to 2031. The model is sold until the middle of 2025: end of life. The vendor releases patches until the middle of 2030: end of support. Our support contract runs until the end of 2027. Today is late in 2026, between the first two dates.',
    bar(34, 2020, 2025.5, 'on sale', 'the vendor sells it', 'fd'), bar(66, 2020, 2030.5, 'patches', 'the vendor fixes vulnerabilities', 'fg'), bar(98, 2021.5, 2028, 'our contract', 'broken units are replaced', 's'),
    line(X(2020), 134, X(2031), 134, 'l'), [2020, 2022, 2024, 2026, 2028, 2030].map(yr => [line(X(yr), 130, X(yr), 138, 'k'), q(X(yr), 153, String(yr))]),
    line(X(2026.8), 24, X(2026.8), 134, 'a'), text(X(2026.8), 17, 'today', { size: 12.5, b: true }),
    text(X(2025.5) + 7, 49, 'EOL', { anchor: 'start', b: true, size: 13 }), text(X(2030.5) + 7, 81, 'EOS', { anchor: 'start', b: true, size: 13 }),
    q(128, 177, 'After EOL, new features soon stop. After EOS, patches stop too.', { anchor: 'start' }));
};

/** Where the three configurations live and what goes from one to the other. */
const copies = () => svg(640, 236, 'Three configurations. The golden configuration is used to build new devices and is compared with the production configuration, which runs on the device. The production configuration is backed up every night, and a backup is loaded after a failure.',
  box(8, 78, 150, 74, [['Golden', { b: true }], ['how every switch', { size: 12, cls: 'q' }], ['here should look', { size: 12, cls: 'q' }]], { cls: 'fa k', size: 14 }),
  box(245, 78, 150, 74, [['Production', { b: true }], ['what this switch', { size: 12, cls: 'q' }], ['does right now', { size: 12, cls: 'q' }]], { cls: 'fg k', size: 14 }),
  box(482, 78, 150, 74, [['Backup', { b: true }], ['what this switch did', { size: 12, cls: 'q' }], ['on Tuesday, 02:00', { size: 12, cls: 'q' }]], { cls: 'fd k', size: 14 }),
  arrow(160, 98, 243, 98, { cls: 'k' }), lines(201, 60, ['builds a', 'new switch'], { size: 12 }),
  arrow(160, 132, 243, 132, { cls: 'v', both: true, dash: true }), lines(201, 174, ['compare: has', 'it drifted?'], { size: 12 }),
  arrow(397, 98, 480, 98, { cls: 'k' }), lines(438, 60, ['backup', 'every night'], { size: 12 }),
  arrow(480, 132, 397, 132, { cls: 'a' }), lines(438, 174, ['load after', 'a failure'], { size: 12 }),
  q(83, 22, 'one per kind of device'), q(320, 22, 'on the device itself'), q(557, 22, 'on another machine'),
  ...[83, 320, 557].map(x => line(x, 30, x, 74, 'l', true)),
  q(320, 224, 'If the device burns, only the two outer ones are left.'));

export default {
  'diagram-layer1': layer1, 'diagram-layer2': layer2, 'diagram-layer3': layer3,
  'rack-diagram': rack, 'survey-heatmap': heatmap, 'lifecycle-dates': lifecycle, 'config-copies': copies,
};
