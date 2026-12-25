// Figures for objective 2.2
import { svg, text, box, line, arrow, dev, rect, path, strip, zone } from './kit.js';

/** The same frame twice: as a PC sends it, and with the four bytes the switch adds for a trunk. */
function tag() {
  const X = 8, W = 624;
  const plain = [['to', 84], ['from', 84], ['type', 52], ['data, up to 1,500 bytes', 276], ['check', 64]];
  const tagged = [['to', 84], ['from', 84], ['tag', 64, 'fa'], ['type', 52], ['data, up to 1,500 bytes', 276], ['check', 64]];
  const tx = X + 168, tw = 64;
  return svg(640, 268, 'A frame as a PC sends it has a destination, a source, a type, data and a check sum. On a trunk the switch adds a tag of four bytes behind the source address. The tag holds a mark, a priority and the VLAN number.',
    text(X, 18, 'On the cable of a PC: no tag', { anchor: 'start', b: true, size: 13.5 }), strip(X, 26, 560, 32, plain),
    text(X, 88, 'On the trunk: four bytes more', { anchor: 'start', b: true, size: 13.5 }), strip(X, 96, W, 32, tagged),
    path(`M${tx} 128L60 178M${tx + tw} 128L580 178`, 'a', true),
    box(60, 178, 190, 34, 'mark: "a tag follows"', { cls: 'n k', size: 13 }), box(250, 178, 110, 34, 'priority', { cls: 'n k', size: 13 }), box(360, 178, 220, 34, 'VLAN number', { cls: 'fa k', b: true, size: 14 }),
    text(155, 230, '16 bits: 0x8100', { size: 12.5, cls: 'q' }), text(305, 230, '3 + 1 bits', { size: 12.5, cls: 'q' }), text(470, 230, '12 bits: 1 to 4094', { size: 12.5, cls: 'q' }),
    text(320, 258, 'The switch adds the tag on the way into the trunk and takes it off before a PC gets the frame.', { size: 12.5 }));
}

/** Three switches in a ring: what a broadcast does without spanning tree, and which port is blocked with it. */
function tree() {
  const panel = (ox, title, on) => {
    const a = [ox + 157, 92], b = [ox + 58, 216], c = [ox + 256, 216];
    return [rect(ox + 1, 1, 312, 292, 'n l'), text(ox + 14, 23, title, { anchor: 'start', b: true, size: 14.5 }),
      line(a[0] - 16, a[1] + 14, b[0] + 12, b[1] - 20, 'k'), line(a[0] + 16, a[1] + 14, c[0] - 12, c[1] - 20, 'k'), line(b[0] + 28, b[1], c[0] - 28, c[1], on ? 'l' : 'k', on),
      on ? [text(ox + 62, 164, 'root port', { size: 12.5 }), text(ox + 252, 164, 'root port', { size: 12.5 }), text(ox + 119, 208, 'designated', { size: 12.5 }), text(ox + 203, 238, 'blocked', { size: 13, b: true }), path(`M${ox + 213} 209l14 14M${ox + 227} 209l-14 14`, 'r'),
        text(ox + 157, 276, 'The third cable waits as a reserve.', { size: 12.5 })]
        : [arrow(ox + 118, 122, ox + 78, 172, { cls: 'r' }), arrow(ox + 100, 228, ox + 214, 228, { cls: 'r' }), arrow(ox + 236, 172, ox + 196, 122, { cls: 'r' }), text(ox + 157, 172, 'one broadcast', { size: 12.5 }), text(ox + 157, 188, 'never stops', { size: 12.5 }),
          text(ox + 157, 276, 'After seconds nothing else gets through.', { size: 12.5 })],
      dev('switch', ...a, on ? 'SW1, the root' : 'SW1', { up: true, cls: on ? 'on' : '' }), dev('switch', ...b, 'SW2'), dev('switch', ...c, 'SW3')];
  };
  return svg(642, 294, 'Three switches are joined in a ring. Without spanning tree a broadcast circles through all three forever. With spanning tree SW1 is the root, SW2 and SW3 reach it through their root ports, and the port of SW3 towards SW2 is blocked.',
    panel(0, 'Without spanning tree', false), panel(328, 'With spanning tree', true));
}

/** One wall socket for a phone and a PC. */
function voice() {
  const y = 116;
  return svg(648, 226, 'A PC is plugged into a desk phone, and the phone into a switch port. The phone sends its calls with tag 50. The data of the PC passes the phone without a tag. The switch puts the calls into voice VLAN 50 and the data into data VLAN 10.',
    line(76, y, 188, y, 'k'), line(240, y, 420, y, 'k'),
    box(96, y - 42, 76, 28, 'data', { cls: 'fd d', size: 13 }),
    box(246, y - 48, 54, 30, 'tag 50', { cls: 'fa a', size: 12.5, b: true }), box(300, y - 48, 108, 30, 'the call', { cls: 'n a', size: 13 }),
    box(300, y + 18, 108, 30, 'data', { cls: 'fd d', size: 13 }), text(292, y + 38, 'no tag', { size: 12.5, anchor: 'end' }),
    arrow(476, y - 12, 520, y - 46, { cls: 'a' }), arrow(476, y + 12, 520, y + 46, { cls: 'd' }),
    zone(522, 30, 122, 72, 'voice VLAN 50', 'l'), zone(522, 130, 122, 72, 'data VLAN 10', 'l'),
    text(583, 78, 'priority, own', { size: 12.5 }), text(583, 94, 'addresses', { size: 12.5 }), text(583, 178, 'like any other', { size: 12.5 }), text(583, 194, 'PC', { size: 12.5 }),
    dev('pc', 48, y, 'PC'), dev('phone', 214, y, 'phone'), dev('switch', 448, y, ['switch', 'Gi0/7']),
    text(130, 216, 'one cable to the wall is enough for both', { size: 12.5, cls: 'q' }));
}

/** Two cables, one link: which conversation takes which. */
function lanes() {
  return svg(620, 196, 'Two switches are joined by two cables that form one link. The conversation from A to B always uses the first cable, the one from C to D the second.',
    rect(196, 36, 228, 104, 's l dash'), text(310, 24, 'one link for spanning tree', { size: 13, b: true }),
    path('M166 82L190 66H430L454 82M166 96L190 110H430L454 96', 'k'),
    arrow(212, 58, 408, 58, { cls: 'a' }), text(310, 51, 'A to B, all of it', { size: 12.5 }), arrow(212, 102, 408, 102, { cls: 'd', dash: true }), text(310, 95, 'C to D, all of it', { size: 12.5 }),
    text(310, 130, '1 Gbps on each cable', { size: 12.5, cls: 'q' }),
    line(66, 60, 112, 78, 'k'), line(66, 128, 112, 98, 'k'), line(554, 60, 508, 78, 'k'), line(554, 128, 508, 98, 'k'),
    dev('switch', 138, 88, 'SW1'), dev('switch', 482, 88, 'SW2'), dev('pc', 40, 50, 'A'), dev('pc', 40, 138, 'C'), dev('server', 580, 50, 'B'), dev('server', 580, 138, 'D'));
}

export default { 'vlan-tag': tag, 'stp-tree': tree, 'voice-vlan': voice, 'lag-lanes': lanes };
