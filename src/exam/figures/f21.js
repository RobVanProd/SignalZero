// Figures for objective 2.1
import { svg, text, box, line, arrow, dev, rect, path } from './kit.js';

/** Four routes match one destination; each of the three questions removes one of them. */
function ladder() {
  const X = [176, 294, 412, 530], W = 108;
  const routes = [['static', '10.43.0.0/16'], ['RIP', '10.43.10.0/24'], ['OSPF', '10.43.10.0/24'], ['OSPF', '10.43.10.0/24']];
  const steps = [
    ['1. Longest prefix', 'the most exact one', ['/16', '/24', '/24', '/24'], 'out: less exact'],
    ['2. Lowest distance', 'the most trusted source', ['', '120', '110', '110'], 'out: trusted less'],
    ['3. Lowest metric', 'the best path', ['', '', 'cost 20', 'cost 2'], 'out: worse path'],
  ];
  const top = i => 94 + i * 80;
  return svg(642, 388, 'Four routes match the packet for 10.43.10.50. The longest prefix removes the static route for 10.43.0.0/16. The lowest administrative distance removes RIP with 120. The lowest metric removes the OSPF path with cost 20. The OSPF path with cost 2 is used.',
    text(4, 30, 'A packet for', { anchor: 'start', size: 13 }), text(4, 48, '10.43.10.50', { anchor: 'start', size: 13.5, mono: true, b: true }),
    routes.map(([src, net], i) => box(X[i], 10, W, 46, [[src, { b: true }], [net, { mono: true, size: 12 }]], { cls: 's k' })),
    steps.map(([name, sub, vals, out], k) => {
      const y = top(k);
      return [box(4, y, 154, 46, [[name, { b: true }], [sub, { size: 12, cls: 'q' }]], { cls: 'n k' }),
        vals.map((v, i) => {
          if (!v) return '';
          const lost = i === k;
          return [arrow(X[i] + W / 2, y - (k ? 34 : 38), X[i] + W / 2, y - 1, { cls: 'k' }), rect(X[i], y, W, 46, lost ? 'n l dash' : 'fa a'), text(X[i] + W / 2, y + (lost ? 19 : 28), v, { b: !lost, size: 14, cls: lost ? 'q' : '' }), lost ? text(X[i] + W / 2, y + 36, out, { size: 12, cls: 'q' }) : ''];
        })];
    }),
    arrow(X[3] + W / 2, top(2) + 46, X[3] + W / 2, top(2) + 79, { cls: 'k' }), box(X[2] - 40, top(2) + 80, W * 2 + 50, 40, 'The packet takes this route', { cls: 'fg g', b: true }));
}

/** Two PCs with the same source port behind one public address. The translation table stands inside the router. */
function pat() {
  const cell = (x, y, t, hot) => box(x, y, 156, 34, t, { mono: true, size: 12.5, cls: `${hot ? 'fa' : 'n'} k`, b: hot });
  return svg(660, 236, 'Two PCs send from the same port 50112 to one web server. The router replaces both addresses with its public address 198.51.100.2. It keeps port 50112 for the first PC and gives the second one port 1024. The answer to port 1024 goes back to the second PC.',
    rect(164, 6, 332, 222, 's k'), text(330, 27, 'EDGE-RTR writes down', { b: true, size: 14 }), text(252, 50, 'inside', { size: 12.5, cls: 'q' }), text(408, 50, 'outside', { size: 12.5, cls: 'q' }),
    cell(174, 60, '10.42.10.100:50112'), cell(330, 60, '198.51.100.2:50112'), text(408, 111, 'the port is free, keep it', { size: 12.5 }),
    cell(174, 144, '10.42.10.101:50112'), cell(330, 144, '198.51.100.2:1024', true), text(408, 197, '50112 is taken, use', { size: 12.5 }), text(408, 213, 'another one', { size: 12.5 }),
    arrow(76, 77, 172, 77, { cls: 'd' }), arrow(488, 77, 582, 104, { cls: 'd' }),
    arrow(76, 153, 172, 153, { cls: 'd' }), arrow(488, 153, 582, 122, { cls: 'd' }),
    arrow(582, 138, 490, 169, { cls: 'a', dash: true }), arrow(172, 169, 78, 169, { cls: 'a', dash: true }), text(552, 188, 'answer to :1024', { size: 12.5 }),
    dev('pc', 48, 72, 'DISPATCH-01'), dev('pc', 48, 160, 'NURSE-STATION'), dev('server', 604, 110, ['web server', '203.0.113.80'], { up: true }));
}

/** The same two routers before and after one of them fails. */
function fhrp() {
  const panel = (ox, title, dead) => {
    const r1 = ox + 78, r2 = ox + 234, act = dead ? r2 : r1;
    return [rect(ox + 1, 1, 310, 342, 'n l'), text(ox + 14, 22, title, { anchor: 'start', b: true, size: 15 }),
      text(act, 50, 'internet', { size: 12.5, cls: 'q' }), arrow(act, 78, act, 56, { cls: 'd' }),
      dead ? text(ox + 156, 94, 'silence', { size: 12.5, cls: 'q' }) : [line(r1 + 26, 100, r2 - 26, 100, 'l', true), text(ox + 156, 94, 'hellos', { size: 12.5, cls: 'q' })],
      dev('router', r1, 100, [dead ? 'R1' : 'R1, active', '10.20.0.2'], { cls: dead ? 'off' : 'on' }), dev('router', r2, 100, [dead ? 'R2, active' : 'R2, standby', '10.20.0.3'], { cls: dead ? 'on' : '' }),
      dead ? [path(`M${r1 - 16} 84l32 32M${r1 + 16} 84l-32 32`, 'r'), text(r1, 74, 'down', { size: 12.5, b: true })] : '',
      box(act - 62, 164, 124, 44, [['10.20.0.1', { mono: true, b: true }], ['virtual IP', { size: 12 }]], { cls: 'fa a' }),
      arrow(ox + 156, 258, act + (dead ? -14 : 14), 210, { cls: 'd' }), dev('pc', ox + 156, 278, ['PC', 'gateway 10.20.0.1'])];
  };
  return svg(638, 344, 'Two routers share the virtual IP address 10.20.0.1. Normally R1 answers for it. When R1 fails and its hello messages stop, R2 takes the address over. The PC keeps the same gateway in both pictures.',
    panel(0, 'Normal', false), panel(326, 'R1 has failed', true));
}

export default { 'route-ladder': ladder, 'pat-ports': pat, 'fhrp-vip': fhrp };
