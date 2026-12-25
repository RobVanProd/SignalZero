// Figures of 5.5: who speaks when a ping fails, the way from an address to a port, a tap in a line, the port states of Nmap.
import { svg, text, rect, line, arrow, path, dev } from './kit.js';

const t = (x, y, s, o = {}) => text(x, y, s, { size: 12.5, ...o });
/** A box with a first line in bold and more lines below. */
const note = (x, y, w, h, cls, rows) => rect(x, y, w, h, cls) + rows.map(([s, o = {}], i) => t(x + w / 2, y + 20 + i * 17, s, o)).join('');

export default {
  // Four columns: under each device stands what you read when this device is the one that speaks.
  'ping-answers': () => svg(660, 300, 'DISPATCH-01 pings 203.0.113.80. If the PC itself speaks, nobody answered its ARP question. If the gateway speaks, it has no way. If nobody speaks, the packet or its answer got lost. If the target speaks, the way works in both directions.',
    line(102, 58, 232, 58, 'k'), line(288, 58, 372, 58, 'k'), line(462, 58, 552, 58, 'k'),
    dev('pc', 76, 58, ['DISPATCH-01', '10.42.10.100']), dev('router', 260, 58, ['the gateway', '10.42.10.1']), dev('cloud', 417, 58, ['the way beyond', '']), dev('server', 580, 58, ['the target', '203.0.113.80']),
    t(8, 142, 'What you read:', { anchor: 'start', cls: 'q' }),
    note(8, 152, 148, 62, 's r', [['Reply from 10.42.10.100:', { b: true }], ['Destination host'], ['unreachable.']]),
    note(172, 152, 148, 62, 's r', [['Reply from 10.42.10.1:', { b: true }], ['Destination host'], ['unreachable.']]),
    note(336, 152, 148, 62, 's a', [['Request timed out.', { b: true }], ['Nobody has spoken.', { cls: 'q' }]]),
    note(500, 152, 152, 62, 's g', [['Reply from 203.0.113.80:', { b: true }], ['bytes=32 time=23ms'], ['TTL=61']]),
    ...[[82, ['The PC asked with ARP,', 'and nobody answered:', 'target or gateway missing']], [246, ['The gateway got it', 'and knows no way', 'to this network']], [410, ['Lost on the way,', 'blocked by a firewall,', 'or no way back']], [576, ['There and back:', 'everything up to layer 3', 'works']]]
      .flatMap(([x, rows]) => rows.map((s, i) => t(x, 238 + i * 17, s)))),

  // The path from the PC to the router, read from right to left: each device answers one step of the search.
  'find-chain': () => svg(660, 236, 'NURSE-STATION is connected to port Gi0/2 of DIST-SW-B, DIST-SW-B from its Gi0/23 to Gi0/23 of ACCESS-SW, and ACCESS-SW to EDGE-RTR. The search starts at the router, goes to ACCESS-SW and from there to DIST-SW-B.',
    line(98, 58, 214, 58, 'k'), line(266, 58, 404, 58, 'k'), line(456, 58, 576, 58, 'k'),
    dev('pc', 72, 58, 'NURSE-STATION'), t(72, 106, '10.42.10.101'), dev('switch', 240, 58, 'DIST-SW-B', { up: true }), dev('switch', 430, 58, 'ACCESS-SW', { up: true }), dev('router', 600, 58, 'EDGE-RTR', { up: true }),
    t(204, 50, 'Gi0/2', { anchor: 'end' }), t(276, 50, 'Gi0/23', { anchor: 'start' }), t(394, 50, 'Gi0/23', { anchor: 'end' }), t(466, 50, 'Gi0/1', { anchor: 'start' }),
    note(526, 100, 128, 62, 's k', [['1. show arp', { b: true }], ['10.42.10.101 has'], ['0242.1a00.1101']]),
    note(348, 100, 164, 80, 's k', [['2. show mac address-table', { b: true }], ['0242.1a00.1101: Gi0/23'], ['3. show cdp neighbors', { b: true }], ['Gi0/23: DIST-SW-B']]),
    note(158, 100, 164, 62, 's g', [['4. show mac address-table', { b: true }], ['0242.1a00.1101:'], ['Gi0/2, VLAN 10']]),
    t(72, 146, 'Here it is.', { b: true }), arrow(152, 142, 112, 142, { cls: 'g' }),
    arrow(640, 218, 20, 218, { cls: 'v', label: 'you search this way', off: 9 })),

  // A tap sits in the cable itself and copies both directions.
  'tap-line': () => svg(620, 236, 'A tap is built into the cable between a switch and a router. The traffic runs through it in both directions, and a copy of both goes to a laptop with a protocol analyzer.',
    dev('switch', 80, 62, 'switch'), dev('router', 540, 62, 'router'),
    line(106, 62, 262, 62, 'k'), line(358, 62, 522, 62, 'k'), rect(262, 40, 96, 44, 's a'), text(310, 66, 'tap', { size: 15, b: true }),
    arrow(120, 46, 250, 46, { cls: 'd' }), arrow(250, 78, 120, 78, { cls: 'd' }), arrow(370, 46, 508, 46, { cls: 'd' }), arrow(508, 78, 370, 78, { cls: 'd' }),
    arrow(296, 86, 296, 168, { cls: 'g' }), arrow(324, 86, 324, 168, { cls: 'g' }),
    dev('laptop', 310, 188, 'protocol analyzer'), t(286, 132, 'copy of one direction', { anchor: 'end' }), t(334, 132, 'copy of the other', { anchor: 'start' })),

  // One question to three ports: a yes, a no, and silence.
  'port-states': () => svg(640, 268, 'Nmap asks three ports of a server for a connection. Port 443 answers with SYN-ACK and is open. Port 80 answers with a reset and is closed. The question to port 22 is stopped by a firewall, nothing comes back, and the port counts as filtered.',
    dev('laptop', 58, 130, 'nmap'), t(58, 180, 'on your laptop'), rect(470, 18, 72, 232, 'n l', 4), t(506, 262, 'the server', { cls: 'q' }),
    ...[[52, '443', 'open', 'SYN-ACK: yes', 'g'], [134, '80', 'closed', 'RST: nobody here', 'r'], [216, '22', 'filtered', '', 'a']].flatMap(([y, port, state, answer, cls]) => [
      rect(478, y - 26, 56, 52, `s ${cls}`), text(506, y + 5, port, { size: 15, b: true }), text(590, y + 5, state, { size: 15, b: true }),
      arrow(118, y - 10, port === '22' ? 356 : 474, y - 10, { cls: 'd', label: port === '443' ? 'SYN: may I connect?' : 'SYN', off: 6 }),
      answer && arrow(474, y + 12, 118, y + 12, { cls, label: answer, off: 6 })]),
    dev('firewall', 384, 206, ''), t(240, 236, 'no answer', { b: true }), path('M118 224h238', 'l', true)),
};
