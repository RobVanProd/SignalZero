// Figures for objective 3.5
import { svg, text, lines, rect, line, arrow, zone, dev, path, circle } from './kit.js';

const cross = (x, y, s = 7) => path(`M${x - s} ${y - s}L${x + s} ${y + s}M${x + s} ${y - s}L${x - s} ${y + s}`, 'r');
const small = (x, y, s, o = {}) => text(x, y, s, { size: 12, ...o });

/** One half of the picture: laptop, website, and the company behind its gateway. full: also the web takes the tunnel */
function half(y, full) {
  const m = y + 124;
  return [
    text(6, y + 16, full ? 'Full tunnel: everything goes to the company first' : 'Split tunnel: only packets for the company', { anchor: 'start', b: true, size: 14 }),
    zone(408, y + 74, 224, 104), small(622, y + 91, 'company', { b: true, cls: 'q', anchor: 'end' }),
    rect(88, m - (full ? 24 : 13), 316, full ? 48 : 26, 'fd d', 12),
    dev('laptop', 50, m, 'laptop'), dev('cloud', 250, y + 50, 'website'), dev('firewall', 446, m, 'gateway'), dev('server', 588, m, 'records'),
    arrow(96, full ? m - 9 : m, 396, full ? m - 9 : m, { cls: 'd' }), arrow(470, m, 568, m, { cls: 'd' }),
    ...(full
      ? [arrow(96, m + 11, 396, m + 11, { cls: 'a', dash: true }), path(`M446 ${m - 24}V${y + 46}H290`, 'a', true), arrow(292, y + 46, 282, y + 46, { cls: 'a' }),
        small(518, y + 40, 'the company sees', { cls: 'q' }), small(518, y + 55, 'and filters the web too', { cls: 'q' })]
      : [arrow(66, m - 24, 216, y + 56, { cls: 'a', dash: true }), lines(92, y + 54, ['the web:', 'direct path'], { size: 12, cls: 'q' }), small(290, y + 50, 'the company sees none of this', { cls: 'q', anchor: 'start' })]),
    small(246, m + (full ? 40 : 30), 'encrypted tunnel', { cls: 'q' }),
  ];
}

/** The three paths a packet of a laptop at home can take. The practical and its questions call them A, B and C. */
function paths({ lap = '192.168.1.23', vpn = '10.42.200.7', home = '198.51.100.61', gw = '203.0.113.9', net = '10.42.0.0/16' } = {}) {
  const mono = (x, y, s) => text(x, y, s, { size: 12.5, mono: true });
  const tag = (x, y, s, cls) => [circle(x, y, 10, `n ${cls}`), text(x, y + 4.5, s, { size: 13, b: true })];
  return svg(640, 246, `A map with three paths. The laptop has the address ${lap} at home and ${vpn} in the VPN. The home router has ${home} on the outside, the city's gateway ${gw}. Behind the gateway is the network ${net} with the servers. Path A goes through the tunnel and ends at one of the city's servers. Path B goes through the tunnel to the gateway and from there out to the internet. Path C stays outside the tunnel and goes through the home router directly to the internet.`,
    zone(394, 98, 240, 142), small(624, 116, 'city', { b: true, cls: 'q', anchor: 'end' }),
    rect(90, 135, 336, 36, 'fd d', 12), small(326, 188, 'encrypted tunnel', { cls: 'q' }),
    arrow(96, 145, 420, 145, { cls: 'd' }), arrow(96, 161, 420, 161, { cls: 'a', dash: true }),
    arrow(478, 153, 560, 153, { cls: 'd' }), path('M452 129V40H372', 'a', true), arrow(374, 40, 362, 40, { cls: 'a' }), path('M54 134V114H178V136', 'v', true), path('M194 136V40H262', 'v', true), arrow(260, 40, 270, 40, { cls: 'v' }),
    dev('cloud', 316, 40, 'internet'), dev('laptop', 54, 153, 'laptop'), rect(166, 134, 40, 38, 'n', 19), dev('router', 186, 153, 'home router'), dev('firewall', 452, 153, 'gateway'), dev('server', 580, 153, 'servers'),
    mono(56, 203, lap), small(56, 219, 'in the VPN:', { cls: 'q' }), mono(56, 234, vpn), mono(186, 203, home), mono(452, 203, gw), mono(580, 203, net),
    tag(519, 153, 'A', 'd'), tag(452, 72, 'B', 'a'), tag(194, 72, 'C', 'v'));
}

export default {
  'vpn-paths': paths,

  'vpn-split': () => svg(640, 392, 'Two pictures of a laptop with a VPN. With a split tunnel only packets for the company go through the encrypted tunnel, and the web is reached directly. With a full tunnel all packets go through the tunnel to the company\'s gateway, and packets for the web go out to the internet from there.',
    half(0, false), line(6, 196, 634, 196, 'l'), half(204, true)),

  'mgmt-jump': () => svg(620, 226, 'An administrator logs in to a jump host with a second factor. From the jump host they reach the router, the switch and the server on the management network. Another PC that tries to reach the devices directly is blocked.',
    zone(372, 8, 240, 210, 'management network'),
    dev('pc', 54, 66, 'administrator'), dev('pc', 54, 164, 'any other PC'), dev('server', 236, 66, 'jump host'),
    dev('router', 536, 52, 'router'), dev('switch', 536, 118, 'switch'), dev('server', 536, 180, 'server'),
    arrow(82, 66, 212, 66, { cls: 'd', label: 'login, recorded' }), arrow(258, 60, 510, 50, { cls: 'd' }), arrow(258, 66, 504, 114, { cls: 'd' }), arrow(258, 74, 514, 174, { cls: 'd' }),
    line(82, 164, 366, 164, 'r', true), cross(372, 164), small(222, 184, 'the devices accept only the jump host', { cls: 'q' })),

  'mgmt-oob': () => svg(640, 292, 'Two paths to the devices of a branch. In-band management uses the users\' internet line, and this line is down. Out-of-band management goes over a mobile network to a console server, which is connected to the router and the switch with console cables, and still works.',
    zone(384, 8, 248, 276, 'branch'),
    dev('pc', 54, 146, 'you'), dev('cloud', 232, 66, 'internet'), dev('cloud', 232, 218, 'mobile network'),
    dev('router', 444, 66, 'BRANCH-RTR'), dev('switch', 572, 66, 'BRANCH-SW'), dev('server', 508, 206, 'console server'),
    line(76, 130, 206, 74, 'd'), line(262, 66, 424, 66, 'd'), cross(330, 66, 9), line(464, 66, 544, 66, 'k'),
    line(76, 158, 206, 212, 'v', true), line(262, 216, 492, 210, 'v', true), line(500, 186, 450, 104, 'v', true), line(516, 186, 566, 104, 'v', true),
    small(206, 24, 'in-band: the users\' line', { b: true }), small(330, 94, 'line down', { cls: 'q' }),
    small(206, 280, 'out-of-band: a separate path', { b: true }), small(508, 254, 'with its own modem', { cls: 'q' }), small(572, 150, 'console', { cls: 'q' }), small(572, 165, 'cables', { cls: 'q' })),
};
