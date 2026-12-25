// Figures for objective 3.4
import { svg, text, box, rect, line, path, arrow, dev, zone, strip, sequence, circle } from './kit.js';

const num = (x, y, n) => circle(x, y, 9, 'fa a') + text(x, y + 4.4, String(n), { size: 12.5, b: true });
const say = (x, y, s, o = {}) => text(x, y, s, { size: 12.5, ...o });

/** A broadcast ends at the router; the relay carries the question on and signs it with its own address. */
function relay() {
  return svg(640, 276, 'DHCP relay. The laptop in VLAN 20 calls by broadcast. The router with the address 10.42.20.1 in that VLAN passes the request on to the DHCP server 10.42.10.10 in VLAN 10 as a normal packet. The server chooses the scope from the address 10.42.20.1 and answers to the router, which hands the answer to the laptop.',
    zone(2, 2, 230, 272, 'VLAN 20 · STAFF · 10.42.20.0/24'), zone(408, 2, 230, 272, 'VLAN 10 · CLINIC · 10.42.10.0/24'),
    dev('laptop', 54, 118, 'STAFF-LAPTOP'), dev('router', 320, 118, 'EDGE-RTR', { cls: 'on' }), dev('server', 588, 118, ['CORE-SRV', '10.42.10.10']),
    line(320, 160, 320, 186, 'l'), text(312, 178, '10.42.20.1', { size: 12, mono: true, anchor: 'end' }), text(328, 178, '10.42.10.1', { size: 12, mono: true, anchor: 'start' }),
    num(94, 80, 1), say(110, 68, 'to everyone here:', { anchor: 'start' }), say(110, 85, 'is there a DHCP server?', { anchor: 'start' }), arrow(86, 106, 296, 106, { cls: 'a' }),
    num(426, 80, 2), say(442, 68, 'to 10.42.10.10: a PC', { anchor: 'start' }), say(442, 85, 'behind 10.42.20.1 asks', { anchor: 'start', b: true }), arrow(344, 106, 566, 106, { cls: 'd' }),
    line(588, 170, 588, 206, 'v'), box(430, 206, 196, 46, ['10.42.20.1 belongs to', 'the scope of VLAN 20'], { cls: 'fv v', size: 12.5 }), num(430, 206, 3),
    arrow(566, 130, 344, 130, { cls: 'g' }), num(426, 150, 4), say(442, 154, 'offer, to 10.42.20.1', { anchor: 'start' }),
    arrow(296, 130, 86, 130, { cls: 'g' }), num(116, 150, 5), say(132, 154, 'free: 10.42.20.100', { anchor: 'start' }));
}

/** What an IPv6 address made without a server consists of. */
function slaac() {
  return svg(620, 268, 'SLAAC. The PC asks all routers whether there is a router. The router tells everyone the prefix 2001:db8:42:10::/64 and that it is the way out. The PC adds a second half of its own and has a complete address.',
    dev('pc', 56, 62, 'DISPATCH-01'), dev('router', 564, 62, 'EDGE-RTR'),
    arrow(94, 44, 534, 44, { cls: 'a' }), say(314, 36, 'router solicitation: is there a router?', { b: true }),
    arrow(534, 86, 94, 86, { cls: 'd' }), say(314, 62, 'router advertisement: this is 2001:db8:42:10::/64,', { b: true }), say(314, 78, 'and I am the way out', { b: true }),
    path('M56 108V150', 'g'), path('M50 141l6 9 6-9', 'g'),
    strip(6, 154, 608, 42, [['2001:db8:42:10', 1, 'fd'], ['8343:2941:57e8:5257', 1, 'fg']], { size: 15 }),
    say(158, 216, 'the network'), say(158, 232, 'the same for everyone, from the router', { cls: 'q' }), say(462, 216, 'the device'), say(462, 232, 'made by the PC itself', { cls: 'q' }),
    text(310, 260, 'Then it asks once whether anybody uses this address already.', { size: 12.5, cls: 'q' }));
}

/** From a MAC address to the second half of an IPv6 address (RFC 4291, appendix A; the values were calculated by a script). */
function eui64() {
  const X = i => 150 + i * 57, H = 34, cell = (i, y, s, cls = 'n') => box(X(i), y, 57, H, s, { cls: `${cls} k`, mono: true, b: true, size: 15 });
  const row = (y, b, mark = {}) => b.map((s, i) => (s ? cell(i, y, s, mark[i]) : ''));
  const step = (y, a, b) => [text(4, y + (b ? 15 : 22), a, { anchor: 'start', b: true, size: 12.5 }), b ? text(4, y + 31, b, { anchor: 'start', b: true, size: 12.5 }) : ''];
  return svg(620, 262, 'EUI-64. The MAC address 00:00:5e:00:53:01 is cut in the middle, and ff:fe is put in between. Then the seventh bit is turned, so that the first pair 00 becomes 02. The result is the second half of the IPv6 address: 0200:5eff:fe00:5301.',
    step(8, 'The MAC address,', 'cut in the middle'), row(8, ['00', '00', '5e', '', '', '00', '53', '01']), line(X(4), 4, X(4), 46, 'a', true),
    step(66, 'ff:fe goes', 'in between'), row(66, ['00', '00', '5e', 'ff', 'fe', '00', '53', '01'], { 3: 'fa', 4: 'fa' }),
    step(124, 'The seventh bit', 'is turned'), row(124, ['02', '00', '5e', 'ff', 'fe', '00', '53', '01'], { 0: 'fg' }),
    text(X(0), 176, 'In bits: 0000 0000 becomes 0000 0010.', { anchor: 'start', size: 12.5, cls: 'q' }), text(X(0), 193, 'With a MAC address from the factory it is 2 more. After 9 come a to f: 08 becomes 0a.', { anchor: 'start', size: 12.5, cls: 'q' }),
    step(212, 'The second half', 'of the address'), box(X(0), 212, 8 * 57, 40, '0200:5eff:fe00:5301', { cls: 's k', mono: true, b: true, size: 17 }));
}

/** Which record points where: names on the left, addresses on the right. */
function records() {
  const name = (y, s, sub) => box(2, y, 214, 44, sub ? [[s, { mono: true, b: true, size: 12.5 }], [sub, { size: 12, cls: 'q' }]] : [[s, { mono: true, b: true, size: 12.5 }]], { cls: 'n k' });
  const addr = (y, s, sub) => box(440, y, 198, 44, [[s, { mono: true, b: true, size: 12.5 }], [sub, { size: 12, cls: 'q' }]], { cls: 's k' });
  const tag = (x, y, s, cls = 'fa a') => rect(x - 28, y - 11, 56, 22, cls) + text(x, y + 4.5, s, { size: 12.5, b: true });
  return svg(640, 336, 'Records of the zone harbor.example. www has an A record to 192.0.2.10 and an AAAA record to 2001:db8:1::10. shop is a CNAME for www. The domain itself has an MX record to mail.harbor.example, and mail has an A record to 192.0.2.25. A PTR record leads back from 192.0.2.25 to mail.harbor.example.',
    text(4, 14, 'Names', { anchor: 'start', b: true, size: 13.5 }), text(442, 14, 'Addresses', { anchor: 'start', b: true, size: 13.5 }),
    name(26, 'shop.harbor.example', 'only another name'), name(104, 'www.harbor.example', 'the web server'), name(196, 'harbor.example', 'where does its mail go?'), name(274, 'mail.harbor.example', 'the mail server'),
    addr(74, '192.0.2.10', 'IPv4'), addr(134, '2001:db8:1::10', 'IPv6'), addr(274, '192.0.2.25', 'IPv4'),
    arrow(60, 70, 60, 104, { cls: 'v' }), tag(112, 87, 'CNAME', 'fv v'), arrow(60, 240, 60, 274, { cls: 'v' }), tag(112, 257, 'MX', 'fv v'),
    arrow(216, 118, 440, 96, { cls: 'd' }), tag(328, 107, 'A', 'fd d'), arrow(216, 134, 440, 156, { cls: 'd' }), tag(328, 145, 'AAAA', 'fd d'),
    arrow(216, 287, 440, 287, { cls: 'd' }), tag(328, 287, 'A', 'fd d'), arrow(440, 310, 216, 310, { cls: 'g', dash: true }), tag(328, 312, 'PTR', 'fg g'),
    text(328, 210, 'CNAME and MX lead to a name.', { size: 12.5, cls: 'q' }), text(328, 227, 'A and AAAA lead to an address.', { size: 12.5, cls: 'q' }), text(328, 244, 'PTR leads back.', { size: 12.5, cls: 'q' }));
}

/** One question from the PC, three from its resolver. */
function lookup() {
  const S = [['root server', 'knows who answers for .example', 60], ['server for .example', 'knows who answers for harbor.example', 168], ['server for harbor.example', 'holds the zone: authoritative', 276]];
  return svg(660, 366, 'A recursive lookup. The PC asks its DNS server once for www.harbor.example. That server asks the root server, then the server for .example, then the server for harbor.example, step by step, and gives the finished answer 192.0.2.10 to the PC.',
    zone(2, 2, 214, 362, 'recursive: once, for the result'), zone(226, 2, 432, 362, 'iterative: step by step'),
    dev('pc', 40, 196, 'PC'), dev('server', 220, 196, null, { cls: 'on' }),
    rect(174, 230, 88, 38, 'n k'), text(218, 245, 'DNS server', { size: 12.5, b: true }), text(218, 261, 'of the network', { size: 12, cls: 'q' }),
    arrow(66, 184, 200, 184, { cls: 'a' }), num(80, 164, 1), say(94, 152, 'www.harbor.', { anchor: 'start' }), say(94, 168, 'example?', { anchor: 'start' }),
    arrow(200, 206, 66, 206, { cls: 'g' }), num(80, 226, 8), say(94, 230, '192.0.2.10', { anchor: 'start', b: true }),
    S.map(([n, sub, y], i) => {
      const y0 = [182, 194, 206][i];
      return [dev('server', 470, y + 8, null, { cls: i === 2 ? 'on' : '' }), text(494, y + 4, n, { size: 12.5, b: true, anchor: 'start' }), ...wrap(sub).map((s, k) => text(494, y + 20 + k * 15, s, { size: 12, cls: 'q', anchor: 'start' })),
        arrow(242, y0 - 5, 448, y - 6, { cls: 'a' }), arrow(448, y + 18, 242, y0 + 7, { cls: i === 2 ? 'g' : 'd' }), num([300, 300, 300][i], y0 - 5 + ((y - 6 - (y0 - 5)) * 58) / 206, 2 + i * 2), num(392, y + 18 + ((y0 + 7 - (y + 18)) * 56) / 206, 3 + i * 2)];
    }), text(442, 346, '3 and 5: "ask that server next"', { size: 12.5, cls: 'q' }));
}
const wrap = s => { const w = s.split(' '); const out = ['']; for (const x of w) { if ((out[out.length - 1] + ' ' + x).trim().length > 21) out.push(''); out[out.length - 1] = (out[out.length - 1] + ' ' + x).trim(); } return out; };

/** How far a clock is from the source. */
function strata() {
  const C = [[70, 'stratum 0', 'the clock itself', 'atomic clock, GPS', 'sensor'], [238, 'stratum 1', 'has a receiver', 'time server', 'server'], [406, 'stratum 2', 'asks stratum 1', 'CORE-SRV', 'server'], [574, 'stratum 3', 'asks stratum 2', 'switches, PCs', 'switch']];
  return svg(640, 146, 'NTP strata from left to right. Stratum 0 is the clock itself, an atomic clock or the one in a GPS satellite. Stratum 1 is a time server with a receiver. Stratum 2 asks stratum 1. Stratum 3 asks stratum 2.',
    C.map(([x, s, sub, n, k], i) => [text(x, 18, s, { b: true, size: 13.5 }), dev(k, x, 58, n, { cls: i === 1 ? 'on' : '' }), text(x, 110, sub, { size: 12, cls: 'q' }), i ? arrow(C[i - 1][0] + 38, 58, x - 38, 58, { cls: i === 1 ? 'v' : 'd', dash: i === 1 }) : '']),
    text(154, 48, 'radio', { size: 12, cls: 'q' }), text(322, 48, 'NTP', { size: 12, cls: 'q' }), text(490, 48, 'NTP', { size: 12, cls: 'q' }), text(320, 138, 'Every step adds a little error. Stratum 16 means: not synchronized.', { size: 12.5, cls: 'q' }));
}

export default {
  'dhcp-dora': () => sequence({
    label: 'DHCP in four messages. NURSE-STATION calls to everyone: Discover. CORE-SRV answers: Offer. NURSE-STATION calls to everyone: Request. CORE-SRV confirms: Acknowledge.',
    actors: ['NURSE-STATION', 'CORE-SRV'], w: 600, side: 84, step: 50,
    msgs: [
      { from: 0, to: 1, text: 'Discover: is there a DHCP server?', note: 'to everyone in the network, from UDP 68 to UDP 67', cls: 'a' },
      { from: 1, to: 0, text: 'Offer: you can have 10.42.10.101', note: 'from UDP 67 to UDP 68' },
      { from: 0, to: 1, text: 'Request: I take 10.42.10.101 from CORE-SRV', note: 'to everyone, so that other servers take their offers back', cls: 'a' },
      { from: 1, to: 0, text: 'Acknowledge: it is yours for 8 hours', note: 'with mask, gateway and DNS server', cls: 'g' },
    ],
  }),
  'dhcp-relay': relay,
  'ipv6-slaac': slaac,
  'ipv6-eui64': eui64,
  'dns-records': records,
  'dns-recursive': lookup,
  'time-strata': strata,
};
