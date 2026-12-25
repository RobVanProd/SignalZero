// Figures for objective 4.2
import { svg, text, box, line, arrow, path, dev, strip, zone } from './kit.js';

/** The same network twice: what the PC believes, and where its packets therefore go. */
function poisoning() {
  const panel = (oy, bad) => [
    zone(2, oy + 2, 636, 204, bad ? 'After the forged ARP replies' : 'Before'),
    dev('pc', 74, oy + 62, 'DISPATCH-01'), dev('router', 566, oy + 62, ['EDGE-RTR', '10.42.10.1', 'MAC ...01-02']), dev(bad ? 'attacker' : 'pc', 330, oy + 128, ['unknown PC', '10.42.10.66', 'MAC ...66-01']),
    box(12, oy + 122, 178, 66, [['its ARP table', { cls: 'q', size: 12 }], '10.42.10.1 is at', [bad ? '...66-01' : '...01-02', { mono: true, b: true }]], { cls: bad ? 'fr r' : 'n k', size: 12.5 }),
    bad ? [arrow(102, oy + 62, 302, oy + 116, { cls: 'r' }), text(214, oy + 74, 'to 10.42.10.1', { anchor: 'start', size: 12.5 }), arrow(358, oy + 116, 540, oy + 66, { cls: 'r', dash: true }), text(444, oy + 74, 'read, then forwarded', { anchor: 'end', size: 12.5 })] : arrow(102, oy + 56, 540, oy + 56, { cls: 'g', label: 'packets for the internet' }),
  ];
  return svg(640, 424, 'Two pictures of the same network. Before: the ARP table of DISPATCH-01 says that 10.42.10.1 has the MAC address of the router, and packets go straight to the router. After the forged ARP replies, the table has the MAC address of an unknown PC, so all packets go to that PC first, which reads them and forwards them.',
    panel(0, false), panel(216, true));
}

/** One frame at three points of its path. */
function doubleTag() {
  const y = 56;
  return svg(640, 262, 'A frame with two VLAN tags at three points. From the attacker to the first switch it carries the tags VLAN 1 and VLAN 20. The first switch removes the tag VLAN 1, because that is the native VLAN of the trunk. On the trunk only the tag VLAN 20 is left, and the second switch forwards the frame into VLAN 20, to a server that the attacker should not reach.',
    line(66, y, 216, y, 'k'), line(268, y, 412, y, 'k'), line(464, y, 580, y, 'k'),
    dev('attacker', 42, y, ['attacker', 'VLAN 1']), dev('switch', 242, y, 'switch 1'), dev('switch', 438, y, 'switch 2'), dev('server', 600, y, ['server', 'VLAN 20']),
    text(340, y - 12, 'trunk, native VLAN 1', { size: 12.5 }),
    strip(66, 122, 150, 34, [['VLAN 1', 1.1, 'fr'], ['VLAN 20', 1.2, 'fa'], ['data', 0.9, 'n']], { size: 12.5 }), strip(290, 122, 100, 34, [['VLAN 20', 1.2, 'fa'], ['data', 0.9, 'n']], { size: 12.5 }), strip(500, 122, 46, 34, [['data', 1, 'n']], { size: 12.5 }),
    path('M242 100V176', 'l', true), path('M438 100V176', 'l', true),
    text(242, 194, 'removes the outer tag,', { size: 12.5 }), text(242, 210, 'as always for its native VLAN', { size: 12.5 }),
    text(438, 194, 'finds another tag and', { size: 12.5 }), text(438, 210, 'forwards into VLAN 20', { size: 12.5 }),
    text(320, 248, 'A reply from the server never finds its way back: it stays in VLAN 20.', { size: 12.5, cls: 'q' }));
}

/** Two unauthorized access points: one is a door into the building, the other a trap in front of it. */
function rogueTwin() {
  return svg(640, 272, 'Two pictures. Left, a rogue access point: it is plugged into the switch inside the building, and a stranger outside gains access to the network through it. Right, an evil twin: an access point outside uses the SSID of the staff Wi-Fi, and a laptop inside the building connects to it, so its traffic goes through the attacker.',
    text(8, 18, 'Rogue access point', { anchor: 'start', b: true, size: 14.5 }), text(332, 18, 'Evil twin', { anchor: 'start', b: true, size: 14.5 }),
    zone(4, 30, 206, 178, 'your building'), dev('switch', 52, 92, 'switch'), line(78, 92, 146, 92, 'k'), text(112, 84, 'cable', { size: 12, cls: 'q' }), dev('ap', 168, 92, 'private AP'), dev('server', 52, 164, 'servers'), line(52, 132, 52, 144, 'l', true),
    dev('mobile', 270, 92, 'stranger'), arrow(254, 88, 192, 88, { cls: 'r', dash: true }),
    text(156, 232, 'a door into your network', { size: 13 }), text(156, 250, 'that nobody guards', { size: 13 }),
    line(320, 8, 320, 262, 'l', true),
    zone(328, 30, 178, 178, 'your building'), dev('ap', 380, 92, ['your AP', '"STAFF"']), dev('laptop', 452, 158, 'employee'),
    dev('ap', 580, 92, ['their AP', '"STAFF"']), dev('attacker', 580, 184, 'attacker'), arrow(476, 148, 556, 104, { cls: 'r', dash: true }), line(420, 122, 436, 142, 'l', true),
    text(482, 232, 'a copy of your SSID,', { size: 13 }), text(482, 250, 'and your users walk into it', { size: 13 }));
}

export default { 'arp-poisoning': poisoning, 'double-tagging': doubleTag, 'rogue-and-twin': rogueTwin };
