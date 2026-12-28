// Figures for objective 2.3, wireless
import { svg, text, lines, box, line, arrow, dev, brace, rect, zone, path, circle } from './kit.js';
import { CHANNELS } from '../facts.js';

const INK = [['fd', 'd'], ['fg', 'g'], ['fa', 'a'], ['fv', 'v']];
const r1 = n => Math.round(n * 10) / 10;
/** A colored area one can see through, so that areas may lie on top of each other. */
const wash = (d, cls, o = 0.6) => `<path d="${d}" class="${cls}" fill-opacity="${o}"/>`;
const disc = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

// ------------------------------------------------------------------ the 2.4 GHz band
/** Channel n sits at 2407 + 5n MHz and is drawn 22 MHz wide. on: the channels in use, drawn strong. */
function channels24({ on = CHANNELS.g24.clear } = {}) {
  const X = mhz => 26 + ((mhz - 2400) / 74) * 588, base = 178, top = 62;
  const mid = n => X(2407 + 5 * n);
  const dome = n => { const a = X(2396 + 5 * n), b = X(2418 + 5 * n), k = (b - a) * 0.13; return `M${r1(a)} ${base}C${r1(a + k)} ${top - 6} ${r1(a + 2 * k)} ${top} ${r1((a + b) / 2)} ${top}S${r1(b - k)} ${top - 6} ${r1(b)} ${base}`; };
  const all = Array.from({ length: 11 }, (_, i) => i + 1);
  const touching = on.flatMap((a, i) => on.slice(i + 1).filter(b => Math.abs(a - b) < 5).map(b => [a, b]));
  return svg(640, 232, `The 2.4 GHz band with its eleven channels as hills side by side. In use: ${on.join(', ')}. ${touching.length ? `The hills of ${touching.map(p => p.join(' and ')).join(', and of ')} overlap.` : 'Their hills do not overlap.'} A channel is about 20 MHz wide, but the next number is only 5 MHz away.`,
    all.filter(n => !on.includes(n)).map(n => path(dome(n), 'l', true)),
    on.map((n, i) => wash(`${dome(n)}z`, INK[i % 4][0]) + path(dome(n), INK[i % 4][1])),
    line(14, base, 626, base, 'k'),
    all.map(n => (on.includes(n) ? box(mid(n) - 13, base + 7, 26, 22, String(n), { cls: `${INK[on.indexOf(n) % 4][0]} k`, b: true, size: 14 }) : text(mid(n), base + 23, n, { cls: 'q' }))),
    on.map(n => text(mid(n), 50, `channel ${n}`, { b: true, size: 13 })),
    brace(X(2396 + 5 * on[0]), X(2418 + 5 * on[0]), 26, `about 20 MHz wide`, { up: true }),
    path(`M${r1(mid(9))} ${base + 33}v5H${r1(mid(10))}v-5`, 'l'), text(mid(9.5), base + 51, '5 MHz from one number to the next', { size: 12, cls: 'q' }));
}

// ------------------------------------------------------------------ the 5 GHz band
function band5() {
  const W = 23.2, GAP = 13, x0 = 48;
  const blocks = [[...CHANNELS.g5[0].ch, ...CHANNELS.g5[1].ch], CHANNELS.g5[2].ch, CHANNELS.g5[3].ch];
  const pos = {};
  let x = x0;
  for (const b of blocks) { for (const c of b) { pos[c] = x; x += W; } x += GAP; }
  const end = x - GAP;
  const dfs = CHANNELS.g5.filter(b => b.dfs).flatMap(b => b.ch);
  const row = (n, y) => blocks.flatMap(b => Array.from({ length: Math.floor(b.length / n) }, (_, i) => { const own = b.slice(i * n, i * n + n); const hit = own.filter(c => dfs.includes(c)).length; return box(pos[own[0]], y, W * n, 26, n === 1 ? String(own[0]) : String(n * 20), { cls: `${hit ? 'fv' : 'fg'} k`, size: 12, b: n > 1 }); }));
  const label = (y, s) => text(4, y + 18, s, { anchor: 'start', size: 12, cls: 'q' });
  return svg(656, 292, 'The 5 GHz band. 25 channels of 20 MHz, numbered in steps of four, from 36 to 165. Two together make a 40 MHz channel, four make 80, eight make 160. There are 12 of 40, 6 of 80 and 2 of 160 MHz. The channels from 52 to 144 are shared with radar. 36 to 48 and 149 to 165 are not.',
    text(pos[36], 18, '5 GHz: one box is 20 MHz', { anchor: 'start', b: true, size: 14 }),
    CHANNELS.g5.map(b => text((pos[b.ch[0]] + pos[b.ch[b.ch.length - 1]] + W) / 2, 42, b.name, { size: 12, cls: 'q' })),
    row(1, 50), row(2, 90), row(4, 130), row(8, 170),
    label(50, '20 MHz'), label(90, '40'), label(130, '80'), label(170, '160'),
    brace(pos[36], pos[48] + W, 206, 'no radar here'), brace(pos[52], pos[144] + W, 206, 'DFS: listen for radar first, and leave when it appears'), brace(pos[149], end, 206, 'no radar here'),
    box(x0, 254, 18, 16, null, { cls: 'fg k' }), text(x0 + 26, 267, 'free of radar', { anchor: 'start', size: 12 }), box(x0 + 128, 254, 18, 16, null, { cls: 'fv k' }), text(x0 + 154, 267, 'needs DFS, or contains channels that do', { anchor: 'start', size: 12 }));
}

// ------------------------------------------------------------------ names: SSID, BSSID, ESSID on one floor
function names() {
  const ap = [[118, 1, '3c:51:0e:a1:20:40'], [320, 6, '3c:51:0e:a1:2b:80'], [522, 11, '3c:51:0e:a1:31:c0']];
  return svg(640, 330, 'One floor of the library with three access points. All three broadcast the same name, Library. Each has its own BSSID and its own channel: 1, 6 and 11. A laptop is carried from the first to the third. The name stays, the BSSID changes. All three access points are connected by cable to one switch.',
    zone(4, 30, 632, 222, null), text(16, 22, 'ESSID "Library": one name on every access point in the building', { anchor: 'start', b: true, size: 14 }),
    ap.map(([x], i) => wash(disc(x, 142, 104), INK[i][0]) + circle(x, 142, 104, INK[i][1])),
    ap.map(([x, ch, mac], i) => [dev('ap', x, 98), text(x, 134, `AP-${i + 1}, channel ${ch}`, { b: true }), text(x, 152, mac, { mono: true, size: 12 })]),
    text(118, 171, 'this is a BSSID', { size: 12, cls: 'q' }),
    dev('laptop', 60, 206), arrow(92, 208, 548, 208, { cls: 'a' }), dev('laptop', 580, 206), text(320, 201, 'same name, new BSSID', { size: 12.5 }),
    ap.map(([x]) => line(x, 252, x, 288, 'k')), line(118, 288, 522, 288, 'k'), dev('switch', 320, 288, null), text(320, 320, 'cable to the switch', { size: 12, cls: 'q' }));
}

// ------------------------------------------------------------------ four ways to join devices by radio
function types() {
  const cell = (i, name, sub, ...parts) => { const ox = (i % 2) * 326, oy = Math.floor(i / 2) * 222; return [rect(ox + 1, oy + 1, 312, 210, 'n l'), text(ox + 14, oy + 22, name, { anchor: 'start', b: true, size: 15 }), text(ox + 14, oy + 200, sub, { anchor: 'start', size: 12.5, cls: 'q' }), `<g transform="translate(${ox} ${oy})">${parts.flat(9).join('')}</g>`]; };
  const air = (a, b, c, d, cls = 'd') => line(a, b, c, d, cls, true);
  return svg(640, 434, 'Four panels. Infrastructure: three devices talk through one access point, which is connected to a cable. Ad hoc: three laptops talk to each other directly, with no access point. Mesh: only the first of three access points has a cable, the others forward traffic by radio. Point to point: two buildings are connected by two antennas with a clear line of sight.',
    cell(0, 'Infrastructure', 'everything passes through the access point', line(162, 85, 236, 85, 'k'), text(200, 79, 'cable', { size: 12, cls: 'q' }), dev('switch', 262, 85), dev('ap', 142, 76), air(124, 98, 74, 132), air(142, 98, 142, 130), air(160, 98, 210, 132), dev('laptop', 58, 150), dev('mobile', 142, 154), dev('pc', 228, 150)),
    cell(1, 'Ad hoc', 'no access point, no cable, only these three', air(140, 78, 88, 128), air(172, 78, 224, 128), air(100, 148, 212, 148), dev('laptop', 156, 64), dev('laptop', 72, 146), dev('laptop', 240, 146)),
    cell(2, 'Mesh', 'one has the cable, the others relay by radio', line(66, 92, 98, 92, 'k'), text(82, 86, 'cable', { size: 12, cls: 'q' }), dev('switch', 40, 92), dev('ap', 118, 83), dev('ap', 198, 83), dev('ap', 278, 83), air(140, 92, 176, 92, 'a'), air(220, 92, 256, 92, 'a'), air(198, 104, 198, 134), air(278, 104, 278, 134), dev('mobile', 198, 154), dev('laptop', 278, 150)),
    cell(3, 'Point to point', 'a clear line of sight between two antennas', dev('building', 48, 116), dev('building', 264, 116), path('M74 82q-10 14 0 28M238 82q10 14 0 28', 'k'), air(84, 96, 228, 96, 'a'), text(156, 86, 'up to several kilometers', { size: 12, cls: 'q' }), text(48, 154, 'depot', { size: 12.5 }), text(264, 154, 'workshop', { size: 12.5 })));
}

// ------------------------------------------------------------------ antennas, seen from above
function antennas() {
  // each lobe is drawn from its opening angle: r = R * cos(a * 90 / half)^0.5 within +-half
  const lobe = (cx, cy, R, half, dir = 0) => { const p = []; for (let k = -20; k <= 20; k++) { const a = (k / 20) * half, r = R * Math.sqrt(Math.max(0, Math.cos((a / half) * (Math.PI / 2)))); p.push(`${r1(cx + r * Math.cos(a + dir))} ${r1(cy + r * Math.sin(a + dir))}`); } return `M${r1(cx)} ${r1(cy)}L${p.join('L')}z`; };
  const deg = Math.PI / 180;
  const cell = (i, name, ...parts) => { const ox = i * 161; return [rect(ox + 1, 1, 154, 216, 'n l'), text(ox + 78, 22, name[0], { b: true, size: 14 }), lines(ox + 78, 191, name[1], { size: 12, cls: 'q' }), `<g transform="translate(${ox} 0)">${parts.flat(9).join('')}</g>`]; };
  return svg(640, 219, 'Four antennas seen from above. Omnidirectional: a circle around the antenna. Patch: a wide lobe to one side. Yagi: a narrower and longer lobe. Parabolic, a dish: a thin beam that reaches farthest.',
    cell(0, ['Omnidirectional', ['all around: the middle', 'of a room']], wash(disc(78, 98, 52), 'fa'), circle(78, 98, 52, 'a'), circle(78, 98, 4, 's k')),
    cell(1, ['Patch', ['one side: from a wall', 'into a hall']], wash(lobe(38, 98, 84, 65 * deg), 'fa'), path(lobe(38, 98, 84, 65 * deg), 'a'), rect(32, 82, 6, 32, 's k')),
    cell(2, ['Yagi', ['a narrow lobe: along a', 'corridor or a track, or', 'to the next building']], wash(lobe(30, 98, 108, 28 * deg), 'fa'), path(lobe(30, 98, 108, 28 * deg), 'a'), line(12, 98, 32, 98, 'k'), line(14, 88, 14, 108, 'k'), line(20, 90, 20, 106, 'k'), line(26, 92, 26, 104, 'k')),
    cell(3, ['Parabolic (dish)', ['a thin beam: from', 'building to building,', 'over long distances']], wash(lobe(26, 98, 124, 9 * deg), 'fa'), path(lobe(26, 98, 124, 9 * deg), 'a'), path('M24 76q-14 22 0 44', 'k'), line(16, 98, 26, 98, 'k')));
}

// ------------------------------------------------------------------ who checks the login
function login() {
  return svg(640, 262, 'Two ways to authenticate a device. Personal: laptop and access point hold the same password and check it between themselves. Enterprise: the laptop presents the credentials of one person, the access point forwards them to a RADIUS server, and the server says yes or no.',
    text(4, 18, 'Personal: one password for everyone', { anchor: 'start', b: true, size: 14 }),
    dev('laptop', 60, 62, null), dev('ap', 292, 62, null), arrow(94, 60, 262, 60, { both: true, label: 'do we know the same password?' }), text(60, 98, 'knows the password', { size: 12, cls: 'q' }), text(292, 98, 'knows the same one', { size: 12, cls: 'q' }), text(352, 66, 'no server involved', { size: 12.5, anchor: 'start', cls: 'q' }),
    line(4, 122, 636, 122, 'l'),
    text(4, 146, 'Enterprise: everyone has a login of their own', { anchor: 'start', b: true, size: 14 }),
    dev('laptop', 60, 194, null), dev('ap', 292, 194, null), dev('server', 570, 194, null), arrow(94, 192, 262, 192, { both: true, label: '802.1X: I am j.berg' }), arrow(326, 192, 546, 192, { both: true, label: 'RADIUS: may j.berg join?' }),
    text(60, 230, 'username, password', { size: 12, cls: 'q' }), text(60, 245, 'or a certificate', { size: 12, cls: 'q' }), text(292, 230, 'opens after a yes', { size: 12, cls: 'q' }), text(570, 230, 'RADIUS server', { size: 12.5, b: true }), text(570, 245, 'says yes or no', { size: 12, cls: 'q' }));
}

export default {
  'wifi-channels': channels24,
  'wifi-band-5': band5,
  'wifi-names': names,
  'wifi-types': types,
  'wifi-antennas': antennas,
  'wifi-login': login,
};
