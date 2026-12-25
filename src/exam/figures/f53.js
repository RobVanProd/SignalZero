// Figures for objective 5.3
import { svg, text, line, arrow, dev, rect, path, circle, sequence } from './kit.js';

const yes = (x, y) => path(`M${x - 6} ${y}l4 5 8-10`, 'g'), no = (x, y) => path(`M${x - 5} ${y - 5}l10 10M${x + 5} ${y - 5}l-10 10`, 'r');

/** One PC with three masks. The bar is what the PC takes for its own network, the marks say what it reaches. */
function maskView() {
  const X = [168, 258, 348, 438, 530, 620];
  const who = [['router', 'gateway', '10.42.10.1'], ['server', 'server', '10.42.10.10'], ['pc', 'this PC', '10.42.10.100'], ['pc', 'neighbor', '10.42.10.101'], ['laptop', 'other network', '10.42.20.100'], ['cloud', 'internet', '203.0.113.80']];
  const rows = [
    ['right', '255.255.255.0', 0, 3, ['+directly', '+directly', '', '+directly', '+by gateway', '+by gateway']],
    ['too wide', '255.255.0.0', 0, 4, ['+directly', '+directly', '', '+directly', '-no answer', '+by gateway']],
    ['too narrow', '255.255.255.224', 2, 3, ['-outside', '-no way', '', '+directly', '-no way', '-no way']],
  ];
  return svg(668, 300, 'What a PC with the address 10.42.10.100 reaches with three masks. With 255.255.255.0 it reaches its own network directly and all others by the gateway. With 255.255.0.0 it looks for 10.42.20.100 in its own network and gets no answer. With 255.255.255.224 even the gateway is outside its network, and only the neighbor 10.42.10.101 can be reached.',
    who.map(([kind, name, ip], i) => [dev(kind, X[i], 24, name), text(X[i], 73, ip, { size: 12.5, cls: 'q' })]),
    rows.map(([word, mask, a, b, cells], r) => {
      const y = 112 + r * 66;
      return [text(4, y - 3, word, { anchor: 'start', b: true, size: 13.5 }), text(4, y + 15, mask, { anchor: 'start', mono: true, size: 12 }),
        rect(X[a] - 43, y - 22, X[b] - X[a] + 86, 46, 's k', 4),
        cells.map((c, i) => (c ? [(c[0] === '+' ? yes : no)(X[i], y - 7), text(X[i], y + 15, c.slice(1), { size: 12.5 })] : circle(X[i], y, 5, 'fa a')))];
    }));
}

/** The same three switches with the root bridge in the middle of the network and in the archive. */
function rootPlace() {
  const panel = (ox, title, good) => {
    const a = [ox + 62, 88], b = [ox + 256, 88], c = [ox + 159, 196];
    return [rect(ox + 1, 1, 316, 258, 'n l'), text(ox + 14, 23, title, { anchor: 'start', b: true, size: 14 }),
      line(a[0] + 26, 88, b[0] - 26, 88, good ? 'k' : 'l', !good), line(a[0] + 12, 103, c[0] - 22, 181, 'k'), line(b[0] - 12, 103, c[0] + 22, 181, good ? 'l' : 'k', good),
      good ? no(ox + 191, 173) : no(ox + 218, 88), text(...(good ? [ox + 206, 178] : [ox + 204, 78]), 'blocked', { size: 12.5, b: true, anchor: good ? 'start' : 'middle' }),
      text(ox + 159, 108, '10 Gbps', { size: 12.5 }), text(ox + 84, 156, '1 Gbps', { size: 12.5 }), text(ox + 234, 156, '1 Gbps', { size: 12.5 }),
      good ? arrow(ox + 96, 78, ox + 222, 78, { cls: 'd', both: true }) : [arrow(ox + 88, 108, ox + 138, 172, { cls: 'd', both: true }), arrow(ox + 180, 172, ox + 230, 108, { cls: 'd', both: true })],
      dev('switch', ...a, good ? 'CORE-1, root' : 'CORE-1', { up: true, cls: good ? 'on' : '' }), dev('switch', ...b, 'CORE-2', { up: true }), dev('switch', ...c, good ? 'ARCHIVE' : 'ARCHIVE, root', { cls: good ? '' : 'on' }),
      text(ox + 159, 249, good ? 'Traffic takes the fast cable.' : 'All traffic takes the way through the archive.', { size: 12.5, cls: 'q' })];
  };
  return svg(648, 262, 'Three switches in a ring: CORE-1 and CORE-2 are joined with 10 Gbps, and both with ARCHIVE at 1 Gbps. If CORE-1 is the root bridge, the cable from ARCHIVE to CORE-2 is blocked and the fast cable carries the traffic. If ARCHIVE is the root bridge, the fast cable is blocked and all traffic goes through ARCHIVE.',
    panel(0, 'The root in the right place', true), panel(330, 'The root in the wrong place', false));
}

/** Two devices with one address answer the same question. */
const arpTwice = () => sequence({
  label: 'DISPATCH-01 asks everyone who has the address 10.42.10.30. The video recorder answers with its MAC address. A new printer with the same address answers, too. DISPATCH-01 can keep only one of the two answers, and all its packets then go to that device.',
  actors: ['CCTV-NVR', 'DISPATCH-01', 'new printer'], w: 620, side: 80, step: 47,
  msgs: [
    { from: 1, to: '*', text: 'Who has 10.42.10.30?', note: 'asked by ARP, to everyone' },
    { from: 0, to: 1, text: 'I have it', note: 'MAC …00:0d:01', cls: 'g' },
    { from: 2, to: 1, text: 'I have it', note: 'MAC …5c:77:2c', cls: 'r' },
    { from: 1, self: true, text: 'keeps one of the two' },
  ],
});

export default { 'mask-view': maskView, 'root-place': rootPlace, 'arp-twice': arpTwice };
