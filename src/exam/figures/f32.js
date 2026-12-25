// Figures for objective 3.2. One case runs through all of them: the link to the branch that goes down, and the night
// in which CLINIC-APP sends 36 GB to an unknown address.
import { svg, text, lines, box, rect, line, arrow, path, circle, dev, sequence } from './kit.js';

const m = (x, y, s, o = {}) => text(x, y, s, { mono: true, size: 12, ...o });
const q = (x, y, s, o = {}) => text(x, y, s, { size: 12, cls: 'q', ...o });

const pollTrap = () => sequence({
  label: 'The monitoring server polls EDGE-RTR at 02:15 for the status of interface 4 and gets the reply: up. At 02:17 the interface goes down, and the router sends a trap by itself to UDP port 162. At 02:20 the reply to the next poll, to UDP port 161, is: down.',
  w: 600, side: 96, step: 45, actors: ['monitoring server', 'EDGE-RTR'],
  msgs: [
    { from: 0, to: 1, text: 'poll: status of interface 4?', note: '02:15, to UDP 161' },
    { from: 1, to: 0, text: 'reply: up' },
    { self: true, from: 1, text: '02:17 Gi0/3 goes down' },
    { from: 1, to: 0, text: 'trap: link down, interface 4', note: '02:17, to UDP 162', cls: 'a' },
    { from: 0, to: 1, text: 'poll: status of interface 4?', note: '02:20, to UDP 161' },
    { from: 1, to: 0, text: 'reply: down' },
  ],
});

/** An OID is the address of one cell in a table. */
const mibTree = () => {
  const parts = [['.1.3.6.1', 130, 's', ['the', 'internet']], ['.2.1', 76, 's', ['what every', 'device knows']], ['.2', 56, 's', ['its', 'interfaces']], ['.2.1', 76, 's', ['the table', 'of them']], ['.8', 66, 'fa', ['column 8:', 'status']], ['.4', 66, 'fd', ['row 4:', 'Gi0/3']]];
  let x = 66;
  const cut = parts.map(([s, w, cls, note]) => { const out = [rect(x, 12, w - 6, 32, `${cls} k`), m(x + (w - 6) / 2, 33, s, { b: true, size: 14 }), lines(x + (w - 6) / 2, 68, note, { size: 12, cls: 'q' })]; x += w; return out; });
  const X = [66, 140, 316, 440], W = [68, 170, 118, 96], Y = r => 142 + r * 26;
  const head = [['row', ''], ['.2', 'ifDescr'], ['.8', 'ifOperStatus'], ['.14', 'ifInErrors']];
  const rows = [['.1', 'GigabitEthernet0/0', 'up(1)', '0'], ['.2', 'GigabitEthernet0/1', 'up(1)', '3'], ['.3', 'GigabitEthernet0/2', 'down(2)', '0'], ['.4', 'GigabitEthernet0/3', 'down(2)', '4182']];
  return svg(600, 262, 'The object identifier .1.3.6.1.2.1.2.2.1.8.4 cut into parts: the internet, what every device knows, its interfaces, the table of them, column 8 for the status, row 4 for GigabitEthernet0/3. Below it the table itself, with the cell in column 8 and row 4 marked: down(2).',
    cut,
    head.map(([n, s], i) => [m(X[i] + W[i] / 2, Y(0) - 23, n, { b: true }), s ? m(X[i] + W[i] / 2, Y(0) - 7, s, { cls: 'q' }) : '']),
    rows.map((r, k) => r.map((s, i) => [rect(X[i], Y(k), W[i], 26, i === 2 && k === 3 ? 'fa a' : i === 2 ? 'fa l' : k === 3 ? 'fd l' : 'n l'), m(X[i] + W[i] / 2, Y(k) + 17, s, { b: i === 2 && k === 3 })])));
};

/** One transfer, seen by four sources. */
const sources = () => {
  const cols = [
    ['Counter', '(SNMP)', ['Gi0/0 out:', '88 Mbps'], ['how much'], ['who it was']],
    ['Flow data', '(NetFlow, IPFIX)', ['10.42.10.20 to', '203.0.113.66', 'TCP 443, 36 GB'], ['who with whom,', 'when, how much'], ['the content']],
    ['Packet capture', '(on a mirror port)', ['every packet,', 'byte by byte'], ['what was said'], ['encrypted data;', 'fills disks fast']],
    ['Syslog', '(from the server)', ['Accepted password', 'for admin'], ['what a device', 'logged'], ['what the device', 'did not log']],
  ];
  const w = 156, x = i => 8 + i * (w + 8);
  return svg(660, 372, 'One transfer seen by four sources. CLINIC-APP sends 36 gigabytes to an unknown address. The SNMP counter shows 88 megabits per second, but not who. Flow data shows both addresses, the port and the amount, but not the content. A packet capture shows every byte, unless it is encrypted. Syslog shows what a device logged, such as a login.',
    dev('server', 70, 34, 'CLINIC-APP'), arrow(98, 34, 230, 34, { cls: 'd' }), dev('switch', 258, 34, 'ACCESS-SW'), arrow(286, 34, 394, 34, { cls: 'd' }), dev('router', 414, 34, 'EDGE-RTR'), arrow(434, 34, 552, 34, { cls: 'd', label: '01:40 to 02:35' }), dev('attacker', 590, 34, '203.0.113.66'),
    cols.map(([a, b, see, shows, hides], i) => [
      rect(x(i), 100, w, 264, 's l'), text(x(i) + w / 2, 122, a, { b: true, size: 14 }), q(x(i) + w / 2, 138, b),
      rect(x(i) + 8, 150, w - 16, 66, 'n l'), lines(x(i) + w / 2, 183, see, { size: 12, b: true }),
      text(x(i) + 10, 240, 'shows', { anchor: 'start', size: 12, cls: 'q' }), lines(x(i) + w / 2, 262, shows, { size: 12.5 }),
      line(x(i) + 10, 292, x(i) + w - 10, 292, 'l'),
      text(x(i) + 10, 312, 'does not show', { anchor: 'start', size: 12, cls: 'q' }), lines(x(i) + w / 2, 336, hides, { size: 12.5 }),
    ]));
};

/** The utilization of a link over one day, against what is usual for the hour. */
const USUAL = [[2, 9], [2, 9], [2, 8], [2, 8], [3, 9], [4, 11], [8, 20], [20, 38], [36, 56], [42, 62], [45, 66], [48, 70], [50, 74], [46, 70], [44, 66], [42, 64], [36, 58], [26, 44], [18, 32], [12, 24], [9, 19], [6, 14], [4, 11], [3, 10], [2, 9]];
const REAL = [[0, 6], [0.7, 5], [1.4, 6], [1.66, 44], [2.1, 45], [2.55, 44], [2.75, 6], [4, 5], [5, 7], [6, 12], [7, 28], [8, 45], [9, 54], [10, 55], [11, 60], [12, 66], [13, 60], [14, 53], [15, 55], [16, 48], [17, 36], [18, 26], [19, 17], [20, 13], [21, 11], [22, 7], [23, 6], [24, 5]];
const baseline = () => {
  const X = h => 52 + h * 22.4, Y = p => 246 - p * 2.1;
  const pts = a => a.map(([h, p]) => `${Math.round(X(h) * 10) / 10} ${Math.round(Y(p) * 10) / 10}`);
  const band = `M${pts(USUAL.map(([, hi], h) => [h, hi])).join('L')}L${pts(USUAL.map(([lo], h) => [h, lo]).reverse()).join('L')}z`;
  return svg(620, 292, 'Utilization of the internet link over 24 hours, in percent. The usual range is below 10 percent at night and between 40 and 75 percent during the day. On this day the utilization jumps to 44 percent between 01:40 and 02:35. That is far above the usual range for the hour, and still far below the fixed threshold at 80 percent.',
    text(8, 14, 'Utilization of the internet link, in percent', { anchor: 'start', b: true, size: 13 }),
    line(X(0), Y(0), X(24), Y(0), 'l'), [20, 40, 60, 80, 100].map(p => line(X(0) - 4, Y(p), X(0), Y(p), 'l')), line(X(0), Y(0), X(0), Y(100), 'l'), [0, 20, 40, 60, 80, 100].map(p => q(X(0) - 9, Y(p) + 4, String(p), { anchor: 'end' })),
    [0, 4, 8, 12, 16, 20, 24].map(h => q(X(h), 264, `${String(h).padStart(2, '0')}:00`)),
    path(band, 'fg'), line(X(0), Y(80), X(24), Y(80), 'k', true), path(`M${pts(REAL).join('L')}`, 'd'), circle(X(2.1), Y(45), 4, 'n d'),
    text(X(24), Y(80) - 7, 'threshold at 80%', { anchor: 'end', size: 12.5 }),
    text(X(3), Y(45), '01:40 to 02:35', { anchor: 'start', b: true, size: 12.5 }), text(X(3), Y(45) + 16, '44%', { anchor: 'start', b: true, size: 12.5 }),
    text(X(15.2), Y(12), 'shaded: usual for this hour', { size: 12.5 }), text(X(15.2), Y(5), 'line: this day', { size: 12.5 }));
};

/** A mirror session copies what passes one port to the port of the analyzer. */
const mirror = () => svg(600, 262, 'CLINIC-APP on port Gi0/4 and DISPATCH-01 on port Gi0/2 communicate through ACCESS-SW. A mirror session sends a copy of everything on Gi0/4 to port Gi0/12, where a laptop with a protocol analyzer listens.',
  dev('server', 70, 74, 'CLINIC-APP', { up: true }), box(210, 44, 180, 60, 'ACCESS-SW', { b: true, size: 14, cls: 's k' }), dev('pc', 530, 74, 'DISPATCH-01', { up: true }),
  arrow(100, 74, 208, 74, { cls: 'd', both: true }), arrow(392, 74, 502, 74, { cls: 'd', both: true }), m(154, 66, 'Gi0/4'), m(447, 66, 'Gi0/2'), q(154, 94, 'source'),
  arrow(300, 106, 300, 194, { cls: 'a', dash: true }), m(312, 126, 'Gi0/12', { anchor: 'start' }), q(312, 143, 'destination', { anchor: 'start' }), text(290, 158, 'a copy of everything on Gi0/4', { anchor: 'end', size: 12.5 }),
  dev('laptop', 300, 214, 'analyzer'),
  q(598, 214, 'Without the session it gets', { anchor: 'end' }), q(598, 230, 'little more than broadcasts.', { anchor: 'end' }));

export default { 'snmp-poll-trap': pollTrap, 'mib-tree': mibTree, 'monitor-sources': sources, 'baseline-band': baseline, 'mirror-port': mirror };
