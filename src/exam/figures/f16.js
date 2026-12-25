// Figures for objective 1.6: the shapes of networks.
import { svg, text, rect, line, dev, arrow, zone, at, path } from './kit.js';

const small = (kind, [x, y], k = 0.72, cls = '') => `<g transform="translate(${x} ${y}) scale(${k})">${dev(kind, 0, 0, null, { cls })}</g>`;
const ring = (n, cx, cy, rx, ry, turn = -Math.PI / 2) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos(turn + (i * 2 * Math.PI) / n), cy + ry * Math.sin(turn + (i * 2 * Math.PI) / n)]);
const wire = (a, b, cls = 'a') => line(a[0], a[1], b[0], b[1], cls);
const each = (from, to, cls) => from.flatMap(a => to.map(b => wire(a, b, cls)));
const allPairs = list => list.flatMap((a, i) => list.slice(i + 1).map(b => [a, b]));

// ------------------------------------------------------------------ eight shapes, each in a field of 200 x 134
const OUT = ring(5, 100, 68, 74, 48); // the same five places every time: only the lines differ
const row = (xs, y) => xs.map(x => [x, y]);
const SHAPES = {
  p2p: { name: 'Point to point', says: 'Two buildings, connected by a single link. There is nothing else.', draw() { const [a, b] = [[36, 66], [164, 66]]; return [wire(a, b), small('building', a, 0.9), small('building', b, 0.9)]; } },
  star: { name: 'Star', says: 'Five PCs around one switch. Each PC has its own link to the switch, and none to another PC.', draw() { const c = [100, 68]; return [OUT.map(p => wire(p, c)), OUT.map(p => small('pc', p)), small('switch', c)]; } },
  hub: { name: 'Hub and spoke', says: 'Five buildings around one building in the middle. Each has one link to the middle, and none to another.', draw() { const c = [100, 68]; return [OUT.map(p => wire(p, c)), OUT.map(p => small('building', p, 0.66)), small('building', c, 0.92)]; } },
  mesh: { name: 'Full mesh', says: 'Five buildings in a circle. Every one of them has a link to each of the other four, ten links in all.', draw() { return [allPairs(OUT).map(([a, b]) => wire(a, b)), OUT.map(p => small('building', p, 0.66))]; } },
  partial: { name: 'Partial mesh', says: 'Five buildings in a circle. The two at the bottom have links to all others. The rest are not connected to each other.', draw() { const vital = [OUT[2], OUT[3]], rest = [OUT[0], OUT[1], OUT[4]]; return [wire(...vital), each(vital, rest), rest.map(p => small('building', p, 0.66)), vital.map(p => small('building', p, 0.92))]; } },
  hybrid: {
    name: 'Hybrid', says: 'Three switches, each connected to the other two. Around every switch are two PCs, each with one link to its switch.',
    draw() { const sw = [[100, 36], [64, 86], [136, 86]], pcs = [[[48, 15], [152, 15]], [[18, 65], [30, 114]], [[182, 65], [170, 114]]]; return [allPairs(sw).map(([a, b]) => wire(a, b)), sw.map((s, i) => each([s], pcs[i], 'k')), pcs.flat().map(p => small('pc', p)), sw.map(s => small('switch', s))]; },
  },
  spine: {
    name: 'Spine and leaf', says: 'Three switches above, four switches below. Every lower switch has a link to every upper one. Switches in the same row are not connected. Below them are servers.',
    draw() { const up = row([50, 100, 150], 20), low = row([25, 75, 125, 175], 74), srv = row([25, 75, 125, 175], 118); return [each(up, low), low.map((p, i) => wire(p, srv[i], 'k')), up.map(p => small('switch', p)), low.map(p => small('switch', p)), srv.map(p => small('server', p, 0.62))]; },
  },
  tiers: {
    name: 'Three-tier model', says: 'Three rows of switches. The two at the top are connected to each other and to all four in the middle. Those are connected in pairs to four at the bottom. Below them are PCs.',
    draw() { const top = row([72, 128], 14), mid = row([26, 74, 126, 174], 52), low = row([26, 74, 126, 174], 90), pcs = row([26, 74, 126, 174], 122); return [wire(...top), each(top, mid), each(mid.slice(0, 2), low.slice(0, 2)), each(mid.slice(2), low.slice(2)), low.map((p, i) => wire(p, pcs[i], 'k')), [...top, ...mid].map(p => small('l3switch', p, 0.62)), low.map(p => small('switch', p, 0.62)), pcs.map(p => small('pc', p, 0.5))]; },
  },
  collapsed: {
    name: 'Collapsed core', says: 'Two rows of switches. The two at the top are connected to each other, and each switch below has a link to both of them. Below them are PCs.',
    draw() { const top = row([62, 138], 24), low = row([28, 100, 172], 78), pcs = row([28, 100, 172], 118); return [wire(...top), each(top, low), low.map((p, i) => wire(p, pcs[i], 'k')), top.map(p => small('l3switch', p, 0.8)), low.map(p => small('switch', p)), pcs.map(p => small('pc', p, 0.6))]; },
  },
};
export const SHAPE_NAMES = Object.fromEntries(Object.entries(SHAPES).map(([k, s]) => [k, s.name]));

// ------------------------------------------------------------------ the wide area network of the practical, three ways
/** Lines of each shape between n sites. Sites 0 and 1 are the two that can be hubs. */
export const WAN = {
  star: n => Array.from({ length: n - 1 }, (_, i) => [0, i + 1]),
  twin: n => [[0, 1], ...Array.from({ length: n - 2 }, (_, i) => i + 2).flatMap(b => [[0, b], [1, b]])],
  mesh: n => allPairs(Array.from({ length: n }, (_, i) => i)),
};
const node = ([x, y], s, hub) => rect(x - 15, y - 11, 30, 22, hub ? 'fa a' : 'n k', 3) + text(x, y + 4.5, s, { size: 12, b: hub });

export default {
  // Six panels: the same five places every time, only the lines differ.
  'topo-overview': () => {
    const W = 208, H = 182, note = { p2p: 'one link, two ends', star: 'one link each, to the middle', hub: 'the same between sites', mesh: 'a link for every pair', partial: 'extra links for the vital ones', hybrid: 'here: three stars and a small mesh' };
    return svg(640, 2 * H + 10, 'Six topologies side by side. Point to point: two buildings and one link. Star: five PCs, each with one link to a switch. Hub and spoke: five buildings, each with one link to the middle one. Full mesh: a link between every two of five buildings. Partial mesh: two of them have links to all, the others only to these two. Hybrid: three switches connected in a triangle, each with its own PCs.',
      ['p2p', 'star', 'hub', 'mesh', 'partial', 'hybrid'].map((k, i) => at((i % 3) * 216, Math.floor(i / 3) * (H + 8),
        rect(0.5, 0.5, W - 1, H - 1, 'n l'), text(10, 19, SHAPES[k].name, { anchor: 'start', b: true, size: 13.5 }), at(4, 28, SHAPES[k].draw()), text(10, H - 8, note[k], { anchor: 'start', size: 12, cls: 'q' }))));
  },

  // One shape without its name, for questions.
  topology: ({ kind = 'star' }) => svg(460, 268, SHAPES[kind].says, `<g transform="translate(40 4) scale(1.9)">${SHAPES[kind].draw().flat(9).join('')}</g>`),

  // Three tiers against the collapsed core, with what each tier does.
  'tiers-collapsed': () => {
    const top = row([245, 315], 58), mid = row([160, 225, 335, 400], 152), low = row([160, 225, 335, 400], 246);
    const top2 = row([505, 601], 105), low2 = row([480, 553, 626], 246);
    const tier = (y, name, note) => rect(124, y, 312, 82, 's') + text(0, y + 26, name, { anchor: 'start', b: true, size: 13.5 }) + note.map((n, i) => text(0, y + 43 + i * 15, n, { anchor: 'start', size: 12, cls: 'q' })).join('');
    return svg(660, 318, 'Left, three tiers: two core switches, below them two distribution switches for each of two buildings, below those the access switches. Every switch below the core has two uplinks. Right, a collapsed core: two switches do the work of core and distribution, and three access switches are connected to both.',
      text(124, 13, 'Three-tier model', { anchor: 'start', b: true, size: 14 }), text(448, 13, 'Collapsed core', { anchor: 'start', b: true, size: 14 }),
      tier(22, 'Core', ['connects buildings,', 'fast, nothing else']), tier(110, 'Distribution', ['routes between', 'VLANs, applies rules']), tier(198, 'Access', ['devices plug in here']),
      rect(448, 22, 212, 170, 's'), rect(448, 198, 212, 82, 's'), text(456, 41, 'core and distribution', { anchor: 'start', size: 12.5, b: true }), text(456, 57, 'in one pair of switches', { anchor: 'start', size: 12, cls: 'q' }),
      wire(...top), each(top, mid), each(mid.slice(0, 2), low.slice(0, 2)), each(mid.slice(2), low.slice(2)), wire(...top2), each(top2, low2),
      [...top, ...mid, ...top2].map(p => small('l3switch', p, 0.86)), [...low, ...low2].map(p => small('switch', p, 0.86)),
      text(192, 299, 'building 1', { size: 12.5 }), text(367, 299, 'building 2', { size: 12.5 }), text(553, 299, 'one building', { size: 12.5 }));
  },

  // Every leaf to every spine. from/to/via: the way of one packet, drawn strong.
  'spine-leaf': ({ spines = 3, leaves = 5, from = 1, to = 4, via = 2 } = {}) => {
    const X = (n, i) => 110 + ((i + 0.5) * 520) / n;
    const up = Array.from({ length: spines }, (_, i) => [X(spines, i), 40]), low = Array.from({ length: leaves }, (_, i) => [X(leaves, i), 158]), srv = low.map(([x]) => [x, 236]);
    const [a, b, s] = [from - 1, to - 1, via - 1];
    const way = [[srv[a], low[a]], [low[a], up[s]], [up[s], low[b]], [low[b], srv[b]]];
    return svg(640, 274, `${spines} spine switches above, ${leaves} leaf switches below, and a server under each leaf. Every leaf has a link to every spine, ${spines * leaves} links. Spines are not connected to spines, leaves not to leaves. A packet from rack ${from} to rack ${to} passes leaf ${from}, spine ${via} and leaf ${to}.`,
      each(up, low, 'l'), low.map((p, i) => wire(p, srv[i], 'l')), way.map(([p, q]) => `<g stroke-width="3">${wire(p, q, 'a')}</g>`),
      up.map((p, i) => dev('l3switch', ...p, `spine ${i + 1}`, { up: true })), low.map(p => dev('switch', ...p)), srv.map(p => small('server', p, 0.86)),
      low.map(([x, y], i) => text(x + 6, y + 30, `leaf ${i + 1}`, { size: 12.5, b: true, anchor: 'start' })), srv.map(([x], i) => text(x, 268, `rack ${i + 1}`, { size: 12, cls: 'q' })),
      text(0, 45, 'Spine', { anchor: 'start', b: true, size: 14 }), text(0, 163, 'Leaf', { anchor: 'start', b: true, size: 14 }), text(0, 241, 'Servers', { anchor: 'start', b: true, size: 14 }));
  },

  // Up and down through the edge, sideways between the servers.
  'traffic-flows': () => {
    const srv = [[245, 'web'], [345, 'login'], [445, 'database'], [545, 'backup']], y = 218;
    return svg(640, 296, 'A data center drawn like a map. Visitors and the internet are above it. Traffic between them and the web server runs up and down through the firewall: north-south. Traffic between web, login, database and backup servers runs sideways and never passes the firewall: east-west.',
      zone(180, 96, 450, 192, 'data center'),
      dev('user', 300, 32, null), text(322, 37, 'visitors', { anchor: 'start', size: 12.5, b: true }), dev('cloud', 445, 32, null), text(486, 37, 'internet', { anchor: 'start', size: 12.5, b: true }),
      line(320, 58, 420, 58, 'l'), arrow(395, 58, 395, 84, { cls: 'd', both: true }), dev('firewall', 395, 104, null), text(424, 109, 'firewall', { anchor: 'start', size: 12.5, b: true }),
      path('M395 123V156H245', 'd'), arrow(245, 156, 245, y - 22, { cls: 'd' }),
      text(300, 147, 'north-south', { size: 13, b: true }),
      srv.map(([x, n]) => dev('server', x, y, n)),
      [[263, 327], [363, 427], [463, 527]].map(([a, b]) => arrow(a, y, b, y, { cls: 'a', both: true })), text(395, y - 34, 'east-west', { size: 13, b: true }), line(263, y - 26, 527, y - 26, 'a', true),
      // the compass
      at(84, 190, arrow(0, 42, 0, -42, { cls: 'd', both: true }), arrow(-42, 0, 42, 0, { cls: 'a', both: true }), text(0, -50, 'north', { size: 12.5 }), text(0, 60, 'south', { size: 12.5 }), text(-46, -8, 'west', { size: 12.5 }), text(46, -8, 'east', { size: 12.5 })));
  },

  // The same sites joined in three ways. Names: five to eight short ones; the first two can be hubs.
  'wan-shapes': ({ names = ['HQ', 'DC', '1', '2', '3', '4'] }) => {
    const n = names.length, c = [104, 98], m = n - 2;
    const spots = {
      star: [c, ...ring(n - 1, ...c, 80, 58, -Math.PI / 2 + 0.3)],
      twin: [[60, 52], [148, 52], ...Array.from({ length: m }, (_, i) => [104 + (i - (m - 1) / 2) * Math.min(48, 168 / (m - 1)), 146])],
      mesh: ring(n, ...c, 82, 58),
    };
    return svg(640, 188, `The same ${n} sites connected in three ways. A: every site has one link to ${names[0]}. B: ${names[0]} and ${names[1]} are connected, and every other site has a link to both. C: every site has a link to every other site.`,
      [['star', 'A: hub and spoke'], ['twin', 'B: partial mesh'], ['mesh', 'C: full mesh']].map(([k, title], i) => at(i * 216, 0, rect(0.5, 0.5, 207, 184, 'n l'), text(10, 19, title, { anchor: 'start', b: true, size: 13.5 }),
        WAN[k](n).map(([a, b]) => wire(spots[k][a], spots[k][b])), spots[k].map((p, j) => node(p, names[j], k !== 'mesh' && (j === 0 || (k === 'twin' && j === 1)))))));
  },
};
