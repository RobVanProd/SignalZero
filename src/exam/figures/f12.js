// Figures for objective 1.2
import { svg, text, box, rect, line, path, circle, arrow, dev, zone } from './kit.js';

const LEFT = { anchor: 'start' };
const Q = { size: 12.5, cls: 'q' };

/** Where can two signals meet? Behind a hub everywhere, behind a switch only on one cable. */
function domains() {
  const half = (x0, title, name, own) => {
    const X = [x0 + 52, x0 + 150, x0 + 248];
    return [
      text(x0 + 4, 18, title, { ...LEFT, b: true, size: 14 }),
      own ? X.map(x => zone(x - 36, 78, 72, 122)) : zone(x0 + 4, 32, 292, 168),
      rect(x0 + 16, 44, 268, 34, `${own ? 'fg' : 'fr'} k`), text(x0 + 150, 66, name, { b: true, size: 14 }),
      X.map((x, i) => [own ? [arrow(x - 7, 148, x - 7, 80, { cls: 'd' }), arrow(x + 7, 80, x + 7, 148, { cls: 'd' })] : i === 1 ? line(x, 78, x, 150, 'k') : arrow(x, 148, x, 80, { cls: 'r' }), dev('pc', x, 172)]),
    ];
  };
  return svg(660, 226, 'Left: three PCs connected to a hub, all inside one dashed area. Two of them send at the same moment, and their signals collide in the hub. Right: three PCs connected to a switch. Each port with its cable and its PC is a dashed area of its own, and each cable carries both directions at once.',
    half(6, 'Hub: one collision domain', 'HUB', false), half(350, 'Switch: one for each port', 'SWITCH', true),
    text(156, 218, 'two send at once: the signals collide', Q), text(500, 218, 'full duplex: both directions, no collisions', Q));
}

/** The same attack, once beside the line and once in the line. */
function idsIps() {
  const half = (x0, title, inLine) => {
    const mid = x0 + 150, end = x0 + 288, y = 96;
    return [
      text(x0 + 4, 22, title, { ...LEFT, b: true, size: 14.5 }),
      dev('cloud', x0 + 30, y, 'outside'), dev('server', end, y, 'server'),
      arrow(x0 + 60, y - 9, inLine ? mid - 24 : mid - 28, y - 9, { cls: 'd' }), arrow(inLine ? mid + 24 : mid + 28, y - 9, end - 18, y - 9, { cls: 'd' }),
      arrow(x0 + 60, y + 9, inLine ? mid - 24 : mid - 28, y + 9, { cls: 'r', dash: true }), inLine ? '' : arrow(mid + 28, y + 9, end - 18, y + 9, { cls: 'r', dash: true }),
      inLine ? [rect(mid - 22, y - 26, 44, 52, 'fr k'), text(mid, y + 5, 'IPS', { b: true, size: 14 }), text(mid, y + 46, 'inspects, drops', Q)]
        : [dev('switch', mid, y), arrow(mid, y + 14, mid, y + 66, { cls: 'l', dash: true }), text(mid + 8, y + 44, 'a copy', { ...LEFT, ...Q }), rect(mid - 26, y + 68, 52, 34, 'fa k'), text(mid, y + 90, 'IDS', { b: true, size: 14 }), arrow(mid + 27, y + 85, mid + 92, y + 85, { cls: 'a' }), text(mid + 98, y + 82, 'alert', { ...LEFT, size: 12.5, b: true }), text(mid + 98, y + 98, 'to a person', { ...LEFT, ...Q })],
    ];
  };
  return svg(660, 236, 'Left: an IDS beside the line. The switch sends it a copy of the traffic. Normal traffic and the attack both reach the server, and the IDS sends an alert. Right: an inline IPS. Normal traffic passes through it, the attack ends there.',
    line(330, 10, 330, 200, 'l', true), half(6, 'IDS: beside the line', false), half(346, 'IPS: inline', true),
    line(150, 224, 186, 224, 'd'), text(192, 228, 'allowed traffic', { ...LEFT, ...Q }), line(330, 224, 366, 224, 'r', true), text(372, 228, 'attack inside allowed traffic', { ...LEFT, ...Q }));
}

/** Whom does the proxy speak for? */
function proxy() {
  const Y1 = 84, Y2 = 236;
  return svg(660, 300, 'Two rows. Forward proxy: PCs inside send requests to the proxy, and the proxy sends its own to the web servers on the internet. Reverse proxy: visitors on the internet send requests to the proxy, and the proxy sends its own to the web servers inside. In both rows two separate connections meet at the proxy.',
    zone(4, 30, 326, 104, 'inside'), text(4, 18, 'Forward proxy: acts for the people inside', { ...LEFT, b: true, size: 14 }),
    dev('pc', 48, Y1, 'PC'), dev('laptop', 128, Y1, 'laptop'), box(236, Y1 - 20, 76, 40, 'PROXY', { cls: 'fg k', b: true, size: 14 }), dev('cloud', 482, Y1, 'internet'), dev('server', 622, Y1, 'any website'),
    path(`M66 ${Y1 - 12}C96 ${Y1 - 44} 180 ${Y1 - 34} 228 ${Y1 - 12}`, 'd'), arrow(222, Y1 - 15, 235, Y1 - 9, { cls: 'd' }), arrow(152, Y1 + 4, 235, Y1 + 4, { cls: 'd' }), arrow(313, Y1, 454, Y1, { cls: 'd' }), arrow(510, Y1, 606, Y1, { cls: 'd' }),
    text(391, Y1 - 10, 'in its own name', Q),
    zone(330, 182, 326, 112, 'inside'), text(4, 170, 'Reverse proxy: acts for the servers', { ...LEFT, b: true, size: 14 }),
    dev('user', 48, Y2, 'any visitor'), dev('cloud', 210, Y2, 'internet'), box(362, Y2 - 20, 76, 40, 'PROXY', { cls: 'fg k', b: true, size: 14 }), dev('server', 600, Y2 - 22), dev('server', 632, Y2 + 12), text(616, Y2 + 48, 'web servers', { b: true, size: 12.5 }),
    arrow(64, Y2, 182, Y2, { cls: 'd' }), arrow(238, Y2, 361, Y2, { cls: 'd' }), arrow(439, Y2 - 6, 584, Y2 - 20, { cls: 'd' }), arrow(439, Y2 + 6, 616, Y2 + 12, { cls: 'd' }), text(516, Y2 - 26, 'in its own name', Q));
}

/** Files over the common network, blocks over a network of their own. */
function storage() {
  const Y = 74;
  return svg(660, 262, 'Left, NAS: three PCs and the NAS are connected to the same switch, and a PC requests the file plans, may.pdf. Right, SAN: two servers are connected to the normal network at the top, and through a second, dedicated switch at the bottom to the storage. A server requests block 48211.',
    line(330, 8, 330, 254, 'l', true), text(8, 20, 'NAS: files over the normal network', { ...LEFT, b: true, size: 14 }), text(346, 20, 'SAN: blocks over a dedicated network', { ...LEFT, b: true, size: 14 }),
    [50, 130, 210].map(x => [line(x, Y + 12, 150, 142, 'k'), dev(x === 130 ? 'laptop' : 'pc', x, Y)]), dev('switch', 150, 154), line(176, 154, 268, 154, 'k'), rect(250, 128, 60, 52, 'fg k'), dev('storage', 280, 154), text(280, 198, 'NAS', { b: true, size: 13 }), text(150, 186, 'normal network', Q),
    text(40, 232, 'requests', { ...LEFT, ...Q }), text(90, 232, '\\plans\\may.pdf', { ...LEFT, mono: true, size: 13 }),
    line(400, 56, 600, 56, 'k'), text(612, 60, 'LAN', { ...LEFT, ...Q }), [440, 560].map(x => [line(x, 56, x, 88, 'k'), dev('server', x, 104), line(x, 123, 500, 160, 'd')]), rect(468, 152, 64, 36, 'fd k'), dev('switch', 500, 170), line(532, 170, 584, 170, 'd'), rect(584, 144, 56, 52, 'fd k'), dev('storage', 612, 170), text(612, 214, 'disks', { b: true, size: 13 }), text(500, 206, 'dedicated switch', Q),
    text(376, 232, 'requests', { ...LEFT, ...Q }), text(426, 232, 'block 48211', { ...LEFT, mono: true, size: 13 }));
}

/** A full line: who waits? */
function qos() {
  const V = 'fa', W = 'fd', B = 'n';
  const pk = (x, y, c, s) => box(x, y, 30, 24, s, { cls: `${c} k`, size: 12, b: c === V });
  const mix = [[B, 'B'], [W, 'W'], [B, 'B'], [V, '46'], [B, 'B'], [W, 'W'], [V, '46']];
  return svg(660, 214, 'Packets of three kinds arrive mixed: voice with the mark 46, web and backup. They are sorted into three queues. On the narrow link, both voice packets go first, then web, then backup.',
    text(4, 18, '1  Marked near the source', { ...LEFT, b: true, size: 13.5 }), text(296, 18, '2  Sorted into queues', { ...LEFT, b: true, size: 13.5 }), text(484, 18, '3  Sent in this order', { ...LEFT, b: true, size: 13.5 }),
    mix.map(([c, s], i) => pk(4 + i * 33, 92, c, s)), arrow(238, 104, 286, 104, { cls: 'd' }),
    [['voice', V, '46', 2, 40], ['web', W, 'W', 2, 92], ['backup', B, 'B', 3, 144]].map(([name, c, s, n, y]) => [rect(292, y - 6, 146, 36, 'l'), text(300, y + 11, name, { ...LEFT, size: 12.5 }), Array.from({ length: n }, (_, i) => pk(436 - (i + 1) * 31, y, c, s))]),
    line(438, 52, 476, 98, 'd'), line(438, 104, 476, 104, 'd'), line(438, 156, 476, 110, 'd'), arrow(474, 104, 490, 104, { cls: 'd' }),
    [[B, 'B'], [W, 'W'], [W, 'W'], [V, '46'], [V, '46']].map(([c, s], i) => pk(492 + i * 33, 92, c, s)), text(574, 138, 'narrow link', Q), text(656, 84, 'first', { anchor: 'end', ...Q }),
    text(4, 204, '46 is the mark for voice. Nothing gets faster, but the calls no longer wait.', { ...LEFT, ...Q }));
}

/** Two guests, the virtual switch between them, and the one real card that leads out. */
function hostNet() {
  const guest = (x, name, job) => [box(x, 36, 128, 52, [[name, { b: true }], [job, { size: 12, cls: 'q' }]], { cls: 'n k', size: 13.5 }), box(x + 38, 88, 52, 22, 'vNIC', { cls: 'fd k', size: 12 })];
  return svg(660, 246, 'A server, the host. On it two guests, a web server and a database, each with a virtual network card. Both cards are connected to a virtual switch, which is part of the hypervisor. A line shows that traffic from one guest to the other goes through the virtual switch and stays inside the host. A second line leads from the virtual switch to the physical network card of the host and from there to a physical switch outside.',
    zone(6, 6, 440, 234, 'physical host'), guest(40, 'guest 1', 'web server'), guest(212, 'guest 2', 'database'),
    rect(24, 138, 336, 88, 's l'), text(34, 218, 'hypervisor', { ...LEFT, size: 12.5, cls: 'q' }), rect(52, 150, 280, 48, 'fg k'), text(192, 190, 'virtual switch', { b: true, size: 13.5 }),
    path('M104 118V166H276V122', 'd'), arrow(276, 130, 276, 111, { cls: 'd' }), arrow(104, 130, 104, 111, { cls: 'd' }),
    line(332, 174, 376, 174, 'k'), box(376, 152, 60, 44, ['physical', 'NIC'], { cls: 'fa k', size: 12, b: true }), line(436, 174, 528, 174, 'k'), dev('switch', 554, 174, 'physical switch'),
    line(572, 161, 616, 110, 'k'), dev('pc', 624, 94), text(500, 40, 'outside', { ...LEFT, b: true, size: 12.5, cls: 'q' }));
}

// ------------------------------------------------------------------ the company network of the practical "place-devices"
/** Where the places are, in drawing units. The practical puts its lists there. */
export const SPOT = { p1: [160, 58], p2: [336, 58], p3: [596, 58], web: [250, 168], core: [454, 168], nas: [118, 312], san: [118, 400], radio: [342, 312], staff: [570, 312] };
export const SPOT_W = 150;
/** o: { web: 'lb'|'rp'|null, core: true|null, store: 'nas'|'san'|null, radio: 'ap'|'wlc'|null, staff: true|null, no: { place: number } } */
function company(o) {
  const { web = 'lb', core = true, store = 'nas', radio = 'ap', staff = true, no = { p1: 1, p2: 2, p3: 3, web: 4, core: 5, nas: 6, radio: 7, staff: 8 } } = o;
  const place = id => { const [x, y] = SPOT[id]; return [rect(x - 77, y - 19, 154, 38, 'n k'), circle(x - 77, y - 21, 10, 'fa k'), text(x - 77, y - 16.5, String(no[id]), { b: true, size: 13 })]; };
  const BUS = 244, two = web === 'lb';
  return svg(680, 452, 'The network of the company. From the internet a link leads through place 1 and place 2 to the switch in the middle. Place 3 is beside this link and only gets a copy of the traffic. From the switch, links lead to the web servers, to the storage, to the rooms with Wi-Fi and to the staff PCs. The numbered places are to be filled.',
    // outside, the two places in the line, the one beside it
    line(66, 58, 454, 58, 'k'), line(454, 58, 454, 168, 'k'), arrow(454, 58, 518, 58, { cls: 'l', dash: true }), text(464, 48, 'only a', { ...LEFT, ...Q }), text(464, 78, 'copy', { ...LEFT, ...Q }),
    dev('cloud', 40, 58, 'Internet'),
    // web servers to the left of the middle
    line(454, 168, 250, 168, 'k'), web ? [two ? [line(173, 168, 64, 146, 'k'), line(173, 168, 64, 192, 'k'), dev('server', 50, 146), dev('server', 50, 192), text(50, 228, 'WEB-1, WEB-2', { b: true, size: 12.5 })] : [line(173, 168, 64, 168, 'k'), dev('server', 50, 168, 'WEB-1')]] : [line(250, 168, 64, 168, 'k'), dev('server', 50, 168, 'WEB-1')],
    line(454, 168, 454, BUS, 'k'), line(48, BUS, 640, BUS, 'k'),
    core ? '' : [dev('switch', 454, 168), text(488, 172, 'switch', { ...LEFT, b: true, size: 12.5 })],
    // storage
    store === 'nas' ? line(118, BUS, 118, 312, 'k') : '',
    store === 'san' ? [line(66, BUS, 66, 292, 'k'), line(170, BUS, 170, 292, 'k'), dev('server', 66, 310), dev('server', 170, 310), text(118, 314, 'DB-1, DB-2', { b: true, size: 12.5 }), line(66, 330, 104, 384, 'd'), line(170, 330, 132, 384, 'd'), text(118, 440, 'dedicated links', Q)] : '',
    // radio
    radio ? line(342, BUS, 342, 312, 'k') : '',
    radio === 'ap' ? [path('M326 344a22 22 0 0 0 32 0M318 354a34 34 0 0 0 48 0', 'l'), dev('laptop', 306, 398), dev('mobile', 378, 396), text(342, 440, 'meeting room', { b: true, size: 12.5 })] : '',
    radio === 'wlc' ? [[290, 342, 394].map(x => [line(342, 332, x, 384, 'l', true), dev('ap', x, 392)]), text(342, 440, '40 access points', { b: true, size: 12.5 })] : '',
    // staff
    line(570, BUS, 570, staff ? 312 : 370, 'k'), [508, 570, 632].map(x => [line(570, staff ? 332 : 362, x, 380, 'k'), dev('pc', x, 396)]), text(570, 440, 'staff PCs', { b: true, size: 12.5 }),
    ['p1', 'p2', 'p3', web ? 'web' : '', core ? 'core' : '', store || '', radio ? 'radio' : '', staff ? 'staff' : ''].filter(Boolean).map(place));
}

export default { 'appliance-domains': domains, 'appliance-host': hostNet, 'appliance-ids-ips': idsIps, 'appliance-proxy': proxy, 'appliance-storage': storage, 'appliance-qos': qos, 'appliance-place': company };
