// Figures for objective 1.3
import { svg, text, box, rect, line, path, circle, arrow, dev, zone } from './kit.js';

const LEFT = { anchor: 'start' };
const Q = { size: 12.5, cls: 'q' };

/** Who looks after what: the line between you and the provider climbs from model to model. */
function models() {
  const ROWS = ['Data, users, access', 'Application', 'Database, language', 'Operating system', 'Hypervisor', 'Servers, disks, cables', 'Building, power'];
  const COLS = [['On-premises', 0, 7], ['IaaS', 1, 4], ['PaaS', 2, 2], ['SaaS', 3, 1]]; // the first n rows are yours
  const X = 168, W = 112, GAP = 12, Y = 50, H = 30;
  return svg(664, 292, 'Seven rows of work for four models. On-premises: all seven are yours. IaaS: data, application, database and operating system are yours, the rest is the provider\'s. PaaS: data and application are yours. SaaS: only data, users and access are yours.',
    ROWS.map((r, i) => text(X - 14, Y + i * H + 20, r, { anchor: 'end', size: 13 })),
    COLS.map(([name, c, mine]) => {
      const x = X + c * (W + GAP);
      return [text(x + W / 2, 32, name, { b: true, size: 15 }), ROWS.map((_, i) => { const own = i < mine; return [rect(x, Y + i * H, W, H, own ? 'fa k' : 'fd l'), text(x + W / 2, Y + i * H + 20, own ? 'you' : 'provider', { size: 12.5, b: own, cls: own ? '' : 'q' })]; }),
        mine < 7 ? line(x - 5, Y + mine * H, x + W + 5, Y + mine * H, 'a') : ''];
    }),
    text(X, 284, 'Your data and who may use it stay your job in every model.', { ...LEFT, ...Q }));
}

/** Two gateways, two directions. */
function gateways() {
  const srv = (x, y, a, b) => [dev('server', x, y), text(x + 24, y - 3, a, { ...LEFT, b: true, size: 13 }), text(x + 24, y + 14, b, { ...LEFT, mono: true, size: 12 })];
  return svg(660, 330, 'A virtual private cloud with three subnets. The web subnet is connected through the internet gateway, and both sides can initiate a connection. The app subnet goes out through the NAT gateway, only from inside to outside. The database subnet has no route to the internet.',
    dev('cloud', 40, 146, 'internet'), zone(116, 8, 540, 314, 'VPC  10.60.0.0/16'),
    rect(150, 70, 112, 52, 'fg k'), text(206, 92, 'Internet', { b: true, size: 13.5 }), text(206, 109, 'gateway', { b: true, size: 13.5 }), rect(150, 172, 112, 52, 'fa k'), text(206, 194, 'NAT', { b: true, size: 13.5 }), text(206, 211, 'gateway', { b: true, size: 13.5 }),
    [[40, 'fg', 'WEB', '10.60.1.0/24', 'has a public address'], [140, 'fa', 'APP', '10.60.2.0/24', 'only private addresses'], [240, 'n', 'DB', '10.60.3.0/24', 'no route to the internet']].map(([y, c, n, net, t]) => [rect(420, y, 220, 72, `${c} k`), srv(448, y + 28, n, net), text(432, y + 63, t, { ...LEFT, ...Q })]),
    arrow(74, 134, 149, 98, { cls: 'd', both: true }), arrow(263, 90, 419, 76, { cls: 'd', both: true }), text(340, 66, 'from both sides', { size: 12.5, b: true }),
    arrow(419, 184, 263, 198, { cls: 'd' }), arrow(149, 197, 75, 160, { cls: 'd' }), text(340, 174, 'only from inside', { size: 12.5, b: true }), text(340, 214, 'replies come back', Q),
    line(330, 276, 419, 276, 'l', true), path('M322 268l16 16M338 268l-16 16', 'r'), text(300, 280, 'nothing', { anchor: 'end', size: 12.5, b: true }));
}

/** The group follows chosen machines, the list belongs to the subnet. */
function guards() {
  const sub = (x, name, inside) => [rect(x, 62, 196, 150, 'n k'), text(x + 12, 82, name, { ...LEFT, b: true, size: 13 }), inside];
  const vm = (x, y, g, label) => [g ? rect(x - 24, y - 26, 48, 66, 'fg g', 6) : '', dev('server', x, y, label)];
  return svg(660, 262, 'On the left, two subnets with two machines each. The security group is drawn as a frame around three chosen machines in both subnets. On the right, one subnet with three machines. The security list is drawn as a gate at its edge, in front of everything inside.',
    text(8, 24, 'Security group: around chosen machines', { ...LEFT, b: true, size: 14 }), text(342, 24, 'Security list: at the edge of the subnet', { ...LEFT, b: true, size: 14 }),
    line(330, 8, 330, 252, 'l', true),
    rect(8, 50, 146, 160, 'n k'), rect(166, 50, 146, 160, 'n k'), text(18, 70, 'subnet A', { ...LEFT, size: 12.5, b: true }), text(176, 70, 'subnet B', { ...LEFT, size: 12.5, b: true }),
    vm(48, 116, true, 'app-1'), vm(114, 116, false, 'mail'), vm(206, 116, true, 'app-2'), vm(272, 116, true, 'app-3'), text(160, 234, 'app-1, app-2, app-3 have the same rules', Q),
    rect(400, 50, 246, 160, 'fg k'), text(412, 70, 'subnet A', { ...LEFT, size: 12.5, b: true }), vm(462, 120, false, 'app-1'), vm(528, 120, false, 'mail'), vm(594, 120, false, 'new'),
    rect(388, 92, 24, 58, 'fr r'), arrow(344, 121, 387, 121, { cls: 'd' }), text(520, 192, 'all machines, even new ones', { size: 12.5 }), text(496, 234, 'one gate for everything behind it', Q));
}

/** Demand over a day, and what stands ready for it. */
function elastic() {
  const X0 = 44, X1 = 640, BASE = 196, h = n => BASE - n * 15.5;
  const load = [1.2, 1.1, 1, 1.2, 1.6, 2.6, 4.2, 6, 8.2, 8.8, 8, 6.4, 5.6, 5, 4, 3, 2, 1.4], n = load.length, sx = i => X0 + (i * (X1 - X0)) / (n - 1);
  const curve = load.map((v, i) => `${i ? 'L' : 'M'}${Math.round(sx(i))} ${Math.round(h(v) * 10) / 10}`).join('');
  const steps = load.map((v, i) => Math.ceil(Math.max(v, load[Math.min(n - 1, i + 1)], load[Math.max(0, i - 1)]) + 0.2));
  const stair = steps.reduce((d, v, i) => `${d}${i ? `V${h(v)}` : `M${X0} ${h(v)}`}H${Math.round(Math.min(X1, sx(i + 0.5)))}`, '');
  return svg(660, 236, 'The load of a ticket shop over one day: low at night, a peak at noon. Without elasticity ten servers run all day. With elasticity the number of servers follows the load in steps, up in the morning and down in the evening.',
    line(X0, BASE, X1, BASE, 'k'), line(X0, 24, X0, BASE, 'k'), text(6, 16, 'servers', { ...LEFT, ...Q }), text(36, h(10) + 4, '10', { anchor: 'end', size: 12.5 }), text(36, h(2) + 4, '2', { anchor: 'end', size: 12.5 }),
    line(X0, h(10), X1, h(10), 'r', true), path(stair, 'g'), path(curve, 'd'),
    text(60, h(10) - 8, 'fixed: ten servers day and night', { ...LEFT, size: 12.5, b: true }), text(457, h(7.9), 'elastic: as many as needed', { ...LEFT, size: 12.5, b: true }), text(356, h(6.2), 'load', { size: 12.5, b: true }),
    [['midnight', 0, 'start'], ['noon', 8.6, 'middle'], ['evening', 14.5, 'middle']].map(([t, i, anchor]) => text(sx(i), BASE + 20, t, { anchor, ...Q })), text(X1, BASE + 36, 'Unused servers are released and cost nothing.', { anchor: 'end', ...Q }));
}

// ------------------------------------------------------------------ the practical "cloud-vpc": what the chosen routes do
/** o: { net: '10.60', office: '172.20.0.0/16', web|app|db: { inet: target, office: target } } targets: igw nat vpn line none (or empty) */
export const TARGET = { igw: 'Internet gateway', nat: 'NAT gateway', vpn: 'VPN gateway', line: 'Private line', none: 'No route' };
function vpc(o) {
  const { net = '10.60', office = '172.20.0.0/16', web = { inet: 'igw' }, app = { inet: 'nat', office: 'vpn' }, db = { inet: 'none' } } = o;
  const GY = { igw: 62, nat: 146, vpn: 246, line: 330 }, SUB = [['WEB', 1, web, 66], ['APP', 2, app, 186], ['DB', 3, db, 306]];
  const seen = new Set();
  const way = (s, y, dest, i, k) => {
    const t = s[dest]; if (!t || t === 'none') return '';
    const x1 = 458, y1 = y + (dest === 'inet' ? -14 : 16), y2 = GY[t] + (i - 1) * 9 + (dest === 'inet' ? -2 : 3);
    seen.add(t);
    return arrow(x1, y1, 291, y2, { cls: dest === 'inet' ? 'd' : 'v', dash: dest === 'office' });
  };
  const ways = SUB.map(([, , s, y], i) => [way(s, y, 'inet', i), way(s, y, 'office', i)]);
  const gate = k => [rect(168, GY[k] - 19, 122, 38, seen.has(k) ? 'fg k' : 'n l'), text(229, GY[k] + 4.5, TARGET[k], { b: true, size: 13 })];
  return svg(664, 384, 'The network in the cloud. On the left the internet and headquarters. At the edge of the virtual private cloud four ways out: internet gateway, NAT gateway, VPN gateway and private line. On the right the subnets WEB, APP and DB. Arrows show where each subnet sends its packets with the routes chosen so far.',
    zone(140, 6, 520, 372, `VPC  ${net}.0.0/16`), dev('cloud', 56, 92, 'Internet'), dev('building', 56, 284, 'Headquarters'), text(56, 334, office, { mono: true, size: 12 }),
    line(86, 86, 168, GY.igw, 'k'), line(86, 99, 168, GY.nat, 'k'), line(76, 278, 168, GY.vpn, 'k', true), line(76, 292, 168, GY.line, 'k'),
    ways, Object.keys(GY).map(gate),
    SUB.map(([n, i, , y]) => [rect(460, y - 34, 188, 68, 'n k'), dev('server', 488, y), text(516, y - 4, n, { ...LEFT, b: true, size: 14 }), text(516, y + 14, `${net}.${i}.0/24`, { ...LEFT, mono: true, size: 12 })]),
    line(160, 366, 196, 366, 'd'), text(202, 370, 'to the internet', { ...LEFT, size: 12, cls: 'q' }), line(330, 366, 366, 366, 'v', true), text(372, 370, 'to headquarters', { ...LEFT, size: 12, cls: 'q' }));
}

export default { 'cloud-models': models, 'cloud-gateways': gateways, 'cloud-guards': guards, 'cloud-elastic': elastic, 'cloud-routes': vpc };
