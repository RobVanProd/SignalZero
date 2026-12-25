// Figures for objective 1.8: who decides in a network, what is packed into what, and how a change gets into a device.
import { svg, text, rect, box, line, path, circle, arrow, zone, dev, brace } from './kit.js';

/** The two jobs of every switch, what a controller takes over, and who tells the controller what is wanted. */
function planes() {
  const L = i => 10 + i * 100, R = i => 338 + i * 100, D = 70; // D: the room for the programs above the controller
  const job = (x, y, a, b, cls, w = 80) => box(x, y, w, 44, [[a, { b: true }], [b, { size: 12 }]], { cls: `${cls} k` });
  const unit = (x, y, h, name) => [rect(x, y, 92, h, 'n l'), text(x + 46, D + 222, name, { size: 12.5, cls: 'q' })];
  const by = (y, a, b) => [text(R(1) + 54, y, a, { anchor: 'start', size: 12.5, b: true }), text(R(1) + 54, y + 15, b, { anchor: 'start', size: 12.5 })];
  return svg(640, D + 232, 'On the left are three switches: each one decides for itself, which is the control plane, and forwards, which is the data plane. On the right a controller decides for all three. Programs above it tell it through the northbound interface what is wanted. Through the southbound interface it pushes rules to the switches below, and they only forward.',
    text(10, D + 20, 'Every switch decides for itself', { anchor: 'start', b: true, size: 14 }), text(338, 20, 'The controller decides for all', { anchor: 'start', b: true, size: 14 }),
    [0, 1, 2].map(i => [unit(L(i), D + 36, 170, `switch ${i + 1}`), job(L(i) + 6, D + 44, 'decides', 'control plane', 'fa'), job(L(i) + 6, D + 154, 'forwards', 'data plane', 's')]),
    box(338, 32, 292, 30, 'applications: what is wanted', { cls: 'n k' }), arrow(R(1) + 46, 62, R(1) + 46, D + 43, { cls: 'a' }), by(82, 'northbound', 'requests'),
    job(338, D + 44, 'controller: decides', 'control plane', 'fa', 292),
    [0, 1, 2].map(i => [unit(R(i), D + 146, 60, `switch ${i + 1}`), job(R(i) + 6, D + 154, 'forwards', 'data plane', 's'), arrow(R(i) + 46, D + 89, R(i) + 46, D + 145, { cls: 'a' })]), by(D + 114, 'southbound', 'rules'));
}

/** One branch, three links, one policy. */
function sdwan() {
  const way = (y, name, how, what, cls, dash) => [arrow(174, y, 466, y, { cls, dash, both: true }), text(320, y - 8, name, { b: true, size: 13 }), text(320, y + 17, what, { size: 12.5 }), text(320, y + 32, how, { size: 12, cls: 'q' })];
  return svg(640, 306, 'A branch and the headquarters each have an SD-WAN device. Three links connect them. Phone calls take the private line with a latency of 10 milliseconds, the nightly backup takes cable internet with 25, and cellular is on standby. A controller pushes the same policy to both devices.',
    box(214, 8, 212, 42, [['controller', { b: true }], ['one policy for all sites', { size: 12 }]], { cls: 'fa k' }),
    path('M214 29H136V104', 'a', true), path('M426 29H504V104', 'a', true),
    dev('building', 40, 186, 'branch'), dev('building', 600, 186, 'headquarters'), line(62, 186, 100, 186), line(540, 186, 578, 186),
    box(100, 106, 72, 178, ['SD-WAN', 'device'], { cls: 's k' }), box(468, 106, 72, 178, ['SD-WAN', 'device'], { cls: 's k' }),
    way(130, 'phone calls', 'latency 10 ms', 'private line', 'a'), way(194, 'nightly backup', 'latency 25 ms', 'cable internet', 'd'), way(258, 'standby', 'latency 45 ms', 'cellular', 'l', true));
}

/** A frame travels inside a packet from one data center to the other. */
function vxlan() {
  const Y = 206;
  return svg(640, 308, 'Two servers in the network 10.50.1.0/24 are in two data centers with routers between them. The endpoint in data center 1, called VTEP, packs the frame of the first server into a UDP packet to port 4789 with the VNI 5001. The routers see only the outer addresses. The endpoint in data center 2 unpacks the frame. The tunnel between the endpoints is the overlay, the network of the routers below it the underlay.',
    zone(10, 10, 196, 132, 'data center 1'), zone(434, 10, 196, 132, 'data center 2'),
    dev('server', 62, 78, ['server A', '10.50.1.20'], { size: 12 }), dev('server', 578, 78, ['server B', '10.50.1.21'], { size: 12 }),
    dev('switch', 156, 78, 'VTEP 1'), dev('switch', 484, 78, 'VTEP 2'), dev('router', 270, 78, 'router'), dev('router', 370, 78, 'router'),
    line(80, 78, 134, 78), line(506, 78, 560, 78), line(178, 78, 250, 78), line(290, 78, 350, 78), line(390, 78, 462, 78),
    arrow(178, 40, 462, 40, { cls: 'a' }), text(320, 30, 'overlay: the tunnel', { size: 12.5, b: true }), text(320, 132, 'underlay: the routers', { size: 12.5, b: true }),
    box(10, Y, 176, 46, [['outer addresses', { b: true }], ['VTEP 1 to VTEP 2', { size: 12 }]], { cls: 'fd k' }), box(186, Y, 92, 46, [['UDP', { b: true }], ['port 4789', { size: 12 }]], { cls: 'fd k' }), box(278, Y, 92, 46, [['VNI 5001', { b: true }], ['24 bits', { size: 12 }]], { cls: 'fd k' }),
    box(370, Y, 260, 46, [['the whole frame', { b: true }], ['server A to server B, with all its data', { size: 12 }]], { cls: 'fa k' }),
    text(10, Y - 12, 'What crosses the routers', { anchor: 'start', b: true, size: 14 }),
    brace(12, 368, Y + 54, 'added by VTEP 1, about 50 bytes', { cls: 'd' }), brace(372, 628, Y + 54, 'comes out at VTEP 2 unchanged', { cls: 'a' }));
}

/** SASE and what of it is SSE. */
function sase() {
  const part = (x, y, a, b) => box(x, y, 178, 52, [[a, { b: true }], [b, { size: 12 }]], { cls: 'n k' });
  return svg(640, 224, 'SASE is the large frame. It holds SD-WAN, which manages the links between the sites, and SSE, the security half. SSE has four parts: the secure web gateway filters web pages, the CASB monitors cloud applications, the firewall runs as a service, and ZTNA opens single applications.',
    rect(6, 6, 628, 212, 'n k'), text(20, 28, 'SASE: one service from the cloud', { anchor: 'start', b: true, size: 15 }),
    box(20, 44, 192, 160, [['SD-WAN', { b: true, size: 15 }], 'the links', 'between the sites'], { cls: 'fd k' }),
    rect(226, 44, 394, 160, 'fa k'), text(240, 66, 'SSE: the security half', { anchor: 'start', b: true, size: 14 }),
    part(240, 78, 'secure web gateway', 'filters web pages'), part(428, 78, 'CASB', 'monitors cloud apps'), part(240, 140, 'firewall as a service', 'no appliance on-site'), part(428, 140, 'ZTNA', 'opens single apps'));
}

/** The desired state, the program, the devices, and a change that nobody wrote down. */
function drift() {
  return svg(640, 252, 'The repository holds the desired state in files. A program reads it and compares it with three switches. Two of them match. On switch 2 somebody enabled a port by hand at 2 in the morning. The program reports this drift, or restores the desired state.',
    box(10, 74, 150, 76, [['repository', { b: true }], 'the desired state', ['in files', { size: 12.5 }]], { cls: 'fa k' }),
    box(236, 74, 130, 76, [['program', { b: true }], 'compares', ['every night', { size: 12.5 }]], { cls: 's k' }),
    arrow(161, 112, 234, 112, { cls: 'a', label: 'reads', size: 12.5 }),
    [30, 112, 194].map((y, i) => [dev('switch', 498, y, `switch ${i + 1}`, { cls: i === 1 ? 'off' : 'on' }), arrow(367, 98 + i * 14, 474, y, { cls: i === 1 ? 'r' : 'g', both: true })]),
    text(530, 35, 'matches the file', { anchor: 'start', size: 12.5 }), text(530, 199, 'matches the file', { anchor: 'start', size: 12.5 }), text(530, 108, 'port enabled', { anchor: 'start', size: 12.5, b: true }), text(530, 124, 'by hand, 2 am', { anchor: 'start', size: 12.5, b: true }),
    path('M301 151V210', 'k', true), box(196, 210, 210, 34, 'drift: report it or undo it', { cls: 'fr k', size: 12.5 }));
}

/** A change grows in a branch and joins the main version after a review. */
function branch() {
  const M = 138, B = 62, v = (x, y, s, cls = 'n') => circle(x, y, 15, `${cls} k`) + text(x, y + 5, s, { b: true, size: 13 });
  return svg(640, 214, 'The main branch has the versions 1, 2 and 3. At version 2 another branch begins. Two changes are made and tested there. After someone else has reviewed it, it is merged and becomes version 3. The program that configures the devices uses only the main branch.',
    line(60, M, 580, M), path(`M210 ${M}L262 ${B}H400L452 ${M}`, 'a'),
    v(110, M, '1'), v(200, M, '2'), v(462, M, '3', 'fa'), v(290, B, 'a', 'fa'), v(376, B, 'b', 'fa'),
    text(332, 28, 'branch: try it and test it', { b: true, size: 13.5 }), text(444, 84, 'merge, after a review', { anchor: 'start', size: 12.5 }), text(444, 100, 'by someone else', { anchor: 'start', size: 12.5 }),
    text(14, M + 5, 'main', { anchor: 'start', b: true, size: 13.5 }), text(632, M + 5, 'time', { anchor: 'end', size: 12.5, cls: 'q' }),
    arrow(110, M + 16, 110, 182, { cls: 'd' }), arrow(200, M + 16, 200, 182, { cls: 'd' }), arrow(462, M + 16, 462, 182, { cls: 'd' }),
    box(60, 183, 520, 27, 'the program configures devices from the main branch only', { cls: 's k', size: 12.5 }));
}

/** An IPv6 address in three steps. Built from the address itself. */
function short({ groups = ['2001', '0db8', '0042', '0010', '0000', '0000', '0000', '0053'] } = {}) {
  const X = 116, w = 64.5, trim = g => g.replace(/^0{1,3}/, '');
  let best = { s: 0, n: 0 };
  for (let i = 0; i < 8; i++) { let n = 0; while (i + n < 8 && trim(groups[i + n]) === '0') n++; if (n > best.n) best = { s: i, n }; }
  const zero = i => i >= best.s && i < best.s + best.n;
  const row = (y, f, hit) => groups.map((g, i) => box(X + i * w, y, w, 32, f(g, i), { mono: true, size: 14, cls: `${hit(i, g) ? 'fa' : 'n'} k` }));
  const head = groups.slice(0, best.s).map(trim).join(':'), tail = groups.slice(best.s + best.n).map(trim).join(':');
  const cell = i => box(X + i * w, 122, w, 32, trim(groups[i]), { mono: true, size: 14 });
  return svg(640, 206, `${groups.join(':')} is shortened in two steps. Without the leading zeros in each group it is ${groups.map(trim).join(':')}. The row of ${best.n} groups with only zeros becomes a double colon: ${head}::${tail}.`,
    text(6, 28, 'all 32 digits', { anchor: 'start', size: 13 }), row(8, g => g, (i, g) => g[0] === '0' && g !== '0000'),
    text(6, 77, 'no leading', { anchor: 'start', size: 13 }), text(6, 93, 'zeros', { anchor: 'start', size: 13 }), row(64, trim, zero),
    text(6, 143, ':: for the row', { anchor: 'start', size: 13 }), groups.map((_, i) => (zero(i) ? '' : cell(i))), box(X + best.s * w, 122, best.n * w, 32, '::', { mono: true, b: true, size: 16, cls: 'fa k' }),
    text(X + 4 * w, 190, `${head}::${tail}`, { mono: true, b: true, size: 17 }), line(X, 164, X + 8 * w, 164, 'l', true));
}

/** Three ways to live with two protocols that are not compatible. */
function ways() {
  const tag = (x, y, s, cls) => box(x, y, 52, 24, s, { cls: `${cls} k`, size: 12.5, b: true });
  const head = (y, a, b) => [text(10, y, a, { anchor: 'start', b: true, size: 14 }), text(630, y, b, { anchor: 'end', size: 12.5, cls: 'q' })];
  return svg(640, 400, 'Dual stack: a PC has both IPv4 and IPv6 and reaches each server over the protocol of that server. Tunnel: two IPv6 sites are connected across an IPv4-only provider, and the IPv6 packet travels inside an IPv4 packet. NAT64: an IPv6-only phone reaches an IPv4-only server through a translator. DNS64 gives the phone an address that leads to it.',
    head(20, 'Dual stack', 'all devices support both'),
    dev('pc', 70, 72, 'PC'), tag(100, 44, 'IPv4', 'fd'), tag(100, 72, 'IPv6', 'fa'), arrow(153, 56, 530, 56, { cls: 'd' }), arrow(153, 84, 530, 84, { cls: 'a' }), tag(532, 44, 'IPv4', 'fd'), tag(532, 72, 'IPv6', 'fa'), dev('server', 606, 72, 'servers'),
    line(10, 124, 630, 124, 'l', true), head(146, 'Tunnel', 'both ends speak IPv6, the middle does not'),
    dev('building', 34, 198, 'site 1'), tag(58, 186, 'IPv6', 'fa'), dev('router', 142, 198, 'packs'), zone(176, 164, 288, 76, 'provider, IPv4-only'), rect(226, 188, 188, 34, 'fd k'), text(262, 210, 'IPv4', { b: true, size: 12.5 }), tag(300, 193, 'IPv6', 'fa'), text(383, 210, 'inside', { size: 12.5 }),
    arrow(162, 205, 224, 205, { cls: 'd' }), arrow(415, 205, 478, 205, { cls: 'd' }), dev('router', 500, 198, 'unpacks'), tag(530, 186, 'IPv6', 'fa'), dev('building', 606, 198, 'site 2'), line(110, 198, 122, 198), line(520, 198, 530, 198),
    line(10, 262, 630, 262, 'l', true), head(284, 'NAT64 with DNS64', 'the two ends use different protocols'),
    dev('mobile', 40, 344, 'phone'), tag(64, 332, 'IPv6', 'fa'), arrow(117, 344, 238, 344, { cls: 'a' }), box(240, 322, 160, 44, [['NAT64', { b: true }], ['translates', { size: 12 }]], { cls: 'fv k' }), arrow(401, 344, 530, 344, { cls: 'd' }), tag(532, 332, 'IPv4', 'fd'), dev('server', 606, 344, 'server'), text(320, 388, 'DNS64 gives the phone an address that leads here', { size: 12.5, cls: 'q' }));
}

export default { 'sdn-planes': planes, 'sdwan-paths': sdwan, 'vxlan-packet': vxlan, 'sase-parts': sase, 'iac-drift': drift, 'git-branch': branch, 'ipv6-short': short, 'ipv6-ways': ways };
