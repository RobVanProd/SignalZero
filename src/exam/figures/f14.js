// Figures for objective 1.4
import { svg, text, box, line, arrow, dev, sequence, strip, brace, rect, zone } from './kit.js';

const Y = [58, 126, 194];
/** Four small networks that show who hears a message. */
function traffic() {
  const cells = [
    ['Unicast', 'one to one', [1], []], ['Broadcast', 'one to everyone on the network', [0, 1, 2], []],
    ['Multicast', 'one to everyone who joined the group', [0, 2], [0, 2]], ['Anycast', 'one to the nearest of several', [0], []],
  ];
  return svg(640, 500, 'Four panels. Unicast: one sender, one of three hosts receives. Broadcast: all three receive. Multicast: the two hosts that joined the group receive. Anycast: three servers share one address and only the nearest answers.',
    cells.map(([name, sub, hit, joined], i) => {
      const ox = (i % 2) * 326, oy = Math.floor(i / 2) * 252;
      const any = i === 3;
      return [rect(ox + 1, oy + 1, 312, 240, 'n l'), text(ox + 14, oy + 22, name, { anchor: 'start', b: true, size: 15 }), text(ox + 14, oy + 230, sub, { anchor: 'start', size: 13, cls: 'q' }),
        dev(any ? 'user' : 'pc', ox + 50, oy + 122, any ? 'you' : 'sender'),
        Y.map((y, k) => [
          hit.includes(k) ? arrow(ox + 78, oy + 122 + (k - 1) * 9, ox + 212, oy + y, { cls: 'a' }) : line(ox + 78, oy + 122 + (k - 1) * 9, ox + 206, oy + y, 'l', true),
          dev(any ? 'server' : 'pc', ox + 240, oy + y, null, { cls: hit.includes(k) ? 'on' : '' }),
          any ? text(ox + 264, oy + y + 4, ['8 ms', '31 ms', '90 ms'][k], { anchor: 'start', size: 12, mono: true }) : joined.includes(k) ? text(ox + 266, oy + y + 4, 'joined', { anchor: 'start', size: 12, cls: 'q' }) : '',
        ])];
    }));
}

export default {
  'tcp-handshake': () => sequence({
    label: 'TCP opens a connection with a three-way handshake: the client sends SYN, the server responds with SYN-ACK, the client sends ACK. Then the data flows.',
    actors: ['DISPATCH-01 :51044', 'CLINIC-APP :443'], w: 560, side: 90,
    msgs: [{ from: 0, to: 1, text: 'SYN', note: 'can we talk? my numbers start here' }, { from: 1, to: 0, text: 'SYN, ACK', note: 'yes. mine start here' }, { from: 0, to: 1, text: 'ACK', note: 'agreed' }, { from: 0, to: 1, text: 'data, acknowledged', cls: 'g' }],
  }),
  'traffic-types': traffic,
  'ipsec-modes': () => svg(620, 250, 'IPsec in transport mode protects only the payload and keeps the original IP header. In tunnel mode the whole original packet is protected and a new IP header is put in front.',
    text(6, 20, 'Transport mode: host to host', { anchor: 'start', b: true, size: 14 }),
    strip(6, 34, 420, 40, [['IP header', 2, 's'], ['ESP', 1, 'fv'], ['TCP and data', 3.4, 'fg']]), brace(6 + 420 * 3 / 6.4, 426, 80, 'encrypted'),
    text(6, 142, 'Tunnel mode: gateway to gateway', { anchor: 'start', b: true, size: 14 }),
    strip(6, 156, 608, 40, [['new IP header', 2.2, 'fa'], ['ESP', 1, 'fv'], ['IP header', 2, 's'], ['TCP and data', 3.4, 'fg']]), brace(6 + 608 * 3.2 / 8.6, 614, 202, 'encrypted: even who talks to whom')),
};
