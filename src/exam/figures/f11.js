// Figures for objective 1.1
import { svg, text, box, rect, line, path, circle, arrow, dev } from './kit.js';

const LEFT = { anchor: 'start' };

/** One row per layer: what it puts around the thing it was given. The request never moves, so growth is visible. */
function envelopes() {
  const H = 38, X = { eth: 172, ip: 268, tcp: 364, data: 460, end: 556 }, Y = [38, 98, 158, 218];
  const rows = [
    ['7 to 5', 'Data', ['data']], ['4  Transport', 'Segment', ['tcp', 'data']], ['3  Network', 'Packet', ['ip', 'tcp', 'data']], ['2  Data link', 'Frame', ['eth', 'ip', 'tcp', 'data', 'end']],
  ];
  const cell = {
    data: (y, fresh) => box(X.data, y, 96, H, ['the request', '(encrypted)'], { cls: `fg ${fresh ? 'k' : 'l'}`, size: 12.5 }),
    tcp: (y, fresh) => box(X.tcp, y, 96, H, ['TCP header', 'ports'], { cls: `fv ${fresh ? 'k' : 'l'}`, size: 12.5 }),
    ip: (y, fresh) => box(X.ip, y, 96, H, ['IP header', 'IP addresses'], { cls: `fd ${fresh ? 'k' : 'l'}`, size: 12.5 }),
    eth: (y, fresh) => box(X.eth, y, 96, H, ['Ethernet header', 'MAC addresses'], { cls: `fa ${fresh ? 'k' : 'l'}`, size: 12.5 }),
    end: (y, fresh) => box(X.end, y, 78, H, ['check', 'value'], { cls: `fa ${fresh ? 'k' : 'l'}`, size: 12.5 }),
  };
  const added = [['data'], ['tcp'], ['ip'], ['eth', 'end']];
  // the signal: a line that jumps between two levels, one step per bit
  const bits = '10110010011101001011001110001101011001010010110100110';
  const step = 462 / bits.length;
  const wave = [...bits].reduce((d, b, i) => `${d}${i ? 'V' : `M172 `}${b === '1' ? 280 : 302}H${Math.round((172 + (i + 1) * step) * 10) / 10}`, '');
  return svg(640, 340, 'Five rows. Data: only the request. Segment: a TCP header with the ports in front of it. Packet: an IP header with the IP addresses in front of that. Frame: an Ethernet header with the MAC addresses in front and a check value at the end. Bits: the frame as an electrical signal.',
    text(6, 20, 'The sender works downward ↓ and adds.', { ...LEFT, size: 12.5, cls: 'q' }), text(634, 332, 'The receiver works upward ↑ and removes.', { anchor: 'end', size: 12.5, cls: 'q' }),
    rows.map(([layer, unit, parts], i) => [
      text(6, Y[i] + 16, unit, { ...LEFT, b: true, size: 15 }), text(6, Y[i] + 33, `layer${i ? '' : 's'} ${layer}`, { ...LEFT, size: 12, cls: 'q' }),
      parts.map(p => cell[p](Y[i], added[i].includes(p))),
    ]),
    text(6, 294, 'Bits', { ...LEFT, b: true, size: 15 }), text(6, 311, 'layer 1  Physical', { ...LEFT, size: 12, cls: 'q' }), `<path d="${wave}" class="a"/>`);
}

const STOPS = [
  { kind: 'pc', x: 46, name: 'BRANCH-PC', ip: '10.43.10.50' }, { kind: 'router', x: 235, name: 'BRANCH-RTR' }, { kind: 'router', x: 425, name: 'EDGE-RTR' }, { kind: 'server', x: 614, name: 'CLINIC-APP', ip: '10.42.10.20' },
];
const HOPS = [['3f:01', '3d:03'], ['3d:01', '01:05'], ['01:02', '0b:01']]; // the last four digits of each port's MAC address, as in the game

const WHERE = ['in the branch', 'private line', 'in the clinic'];

/** The same packet in three different frames. */
function hops() {
  const W = 178;
  return svg(660, 318, 'BRANCH-PC sends to CLINIC-APP through two routers. On each of the three links the frame has different MAC addresses. The packet inside keeps its IP addresses, 10.43.10.50 to 10.42.10.20; only its TTL goes from 128 to 127 to 126.',
    HOPS.map(([a, b], i) => {
      const x1 = STOPS[i].x + (i ? 20 : 24), x2 = STOPS[i + 1].x - (i === 2 ? 17 : 20), mid = (STOPS[i].x + STOPS[i + 1].x) / 2, x = mid - W / 2;
      return [arrow(x1, 44, x2, 44, { cls: 'd' }), text(x1 + 2, 34, a, { ...LEFT, mono: true, size: 12.5 }), text(x2 - 2, 34, b, { anchor: 'end', mono: true, size: 12.5 }), line(mid, 44, mid, 104, 'l', true),
        rect(x, 104, W, 186, 'fa k'), text(x + 10, 123, `Frame ${i + 1}`, { ...LEFT, b: true, size: 13.5 }), text(x + W - 12, 123, WHERE[i], { anchor: 'end', size: 12, cls: 'q' }),
        text(x + 10, 143, 'Source MAC', { ...LEFT, size: 12.5 }), text(x + W - 12, 143, `…${a}`, { anchor: 'end', mono: true, b: true, size: 13 }), text(x + 10, 161, 'Dest. MAC', { ...LEFT, size: 12.5 }), text(x + W - 12, 161, `…${b}`, { anchor: 'end', mono: true, b: true, size: 13 }),
        rect(x + 8, 174, W - 16, 106, 'fd k'), text(x + 17, 193, 'Packet', { ...LEFT, b: true, size: 13.5 }),
        text(x + 17, 214, 'Source IP', { ...LEFT, size: 12.5 }), text(x + W - 14, 214, STOPS[0].ip, { anchor: 'end', mono: true, size: 12.5 }), text(x + 17, 233, 'Dest. IP', { ...LEFT, size: 12.5 }), text(x + W - 14, 233, STOPS[3].ip, { anchor: 'end', mono: true, size: 12.5 }),
        text(x + 17, 266, 'TTL', { ...LEFT, size: 12.5 }), text(x + W - 14, 266, String(128 - i), { anchor: 'end', mono: true, size: 12.5 })];
    }),
    STOPS.map(s => dev(s.kind, s.x, 44, s.name)),
    text(330, 311, 'New after every router: the MAC addresses. The same from end to end: the IP addresses.', { size: 12.5, cls: 'q' }));
}

const NAMES = ['Physical', 'Data link', 'Network', 'Transport', 'Session', 'Presentation', 'Application'];
/** How far up each device has to read. */
function stacks() {
  const H = 26, FLOOR = 226, W = 118;
  const y = layer => FLOOR - layer * H;
  // down beside one stack, along the cable, up beside the next
  const way = (x1, y1, x2, y2) => path(`M${x1} ${y1}V${FLOOR + 9}H${x2}`, 'd') + arrow(x2, FLOOR + 9, x2, y2, { cls: 'd' });
  const stack = (x, top, cls, w = W) => NAMES.slice(0, top).map((n, i) => box(x, y(i + 1), w, H, `${i + 1}  ${n}`, { cls: `${i === top - 1 ? cls : 'n'} k`, size: 12.5 }));
  return svg(650, 292, 'Four stacks of layers side by side. The PC and the server have all seven. The switch reads up to layer 2, the router up to layer 3. The message goes down in the PC, up and down again in the switch and in the router, and up in the server.',
    stack(8, 7, 'fg'), stack(178, 2, 'fa'), stack(354, 3, 'fd'), stack(524, 7, 'fg'),
    way(136, y(7) + 8, 166, y(2) + 10), way(308, y(2) + 10, 342, y(3) + 10), way(484, y(3) + 10, 512, y(7) + 8),
    text(67, 26, 'PC', { b: true, size: 14 }), text(583, 26, 'Server', { b: true, size: 14 }), text(237, y(2) - 10, 'Switch', { b: true, size: 14 }), text(413, y(3) - 10, 'Router', { b: true, size: 14 }),
    text(237, 256, 'reads the MAC address,', { size: 12.5, cls: 'q' }), text(237, 272, 'forwards the frame', { size: 12.5, cls: 'q' }), text(413, 256, 'reads the IP address,', { size: 12.5, cls: 'q' }), text(413, 272, 'builds a new frame', { size: 12.5, cls: 'q' }));
}

const SAMPLE = { left: ['PC', 'pc'], right: ['SERVER', 'server'], a: 'R1', b: 'R2', sw: '9a:77', nic: { pc: { ip: '10.60.1.20', mac: '1f:20' }, a1: { ip: '10.60.1.1', mac: '3c:01' }, a2: { ip: '172.16.9.2', mac: '3c:02' }, b1: { ip: '172.16.9.1', mac: '5e:01' }, b2: { ip: '10.60.80.1', mac: '5e:02' }, srv: { ip: '10.60.80.15', mac: 'c0:15' } } };
/** Two networks and the line between them, with the addresses of every port and four places to record. For a practical. */
function wire(args) {
  const { left, right, a, b, nic, sw, nat, reply } = { ...SAMPLE, ...args };
  const Y = 128, X = { pc: 46, sw: 130, a: 240, b: 470, srv: 634 };
  const card = (x, y, n) => [rect(x, y, 108, 42, 'n l'), text(x + 54, y + 17, n.ip, { mono: true, size: 12 }), text(x + 54, y + 34, `MAC …${n.mac}`, { mono: true, size: 12 })];
  const point = (x, n) => [circle(x, Y, 10.5, 'fr k'), text(x, Y + 4.5, n, { b: true, size: 13 })];
  return svg(684, 240, `${left[0]} is connected through a switch to the router ${a}, a line leads from there to the router ${b}, and behind it is ${right[0]}. Every interface has its IP address and MAC address written next to it. Point 1 is between ${left[0]} and the switch, point 2 between the switch and ${a}, point 3 between the routers, point 4 between ${b} and ${right[0]}.`,
    line(X.pc + 24, Y, X.srv - 17, Y, 'k'), line(220, Y, 214, 188, 'l'), line(260, Y, 266, 188, 'l'), line(450, Y, 444, 188, 'l'), line(490, Y, 496, 188, 'l'),
    card(2, 48, nic.pc), card(574, 48, nic.srv), card(122, 188, nic.a1), card(238, 188, nic.a2), card(364, 188, nic.b1), card(480, 188, nic.b2),
    dev(left[1], X.pc, Y, left[0]), dev('switch', X.sw, Y, 'Switch'), text(X.sw, Y + 50, `MAC …${sw}`, { mono: true, size: 12 }), dev('router', X.a, Y, a, { up: true }), dev('router', X.b, Y, b, { up: true }), dev(right[1], X.srv, Y, right[0]),
    nat ? text(X.a, Y - 46, 'translates addresses', { size: 12, cls: 'q' }) : '',
    point(88, '1'), point(181, '2'), point(355, '3'), point(562, '4'),
    reply ? arrow(480, 40, 230, 40, { cls: 'd' }) : arrow(230, 40, 480, 40, { cls: 'd' }), text(355, 30, reply ? 'the reply' : 'the request', { size: 12.5 }));
}

export default { 'osi-envelopes': envelopes, 'osi-hops': hops, 'osi-stacks': stacks, 'osi-wire': wire };
