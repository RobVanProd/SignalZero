// Figures for objective 4.3
import { svg, text, box, rect, line, arrow, path, dev, zone } from './kit.js';

/** Three zones and one firewall. Every arrow runs through it, one of them ends there. */
function screened() {
  const cross = (x, y) => path(`M${x - 7} ${y - 7}l14 14M${x + 7} ${y - 7}l-14 14`, 'r');
  return svg(640, 330, 'A firewall stands between the internet, a screened subnet and the internal network. From the internet, connections to the web server and the mail gateway in the screened subnet are let through. Everything else from the internet ends at the firewall. From the screened subnet only the web server reaches one port of the database inside. The PCs inside may open connections to the internet.',
    zone(306, 6, 330, 140, 'screened subnet (formerly DMZ)'), zone(306, 184, 330, 140, 'internal network: trusted'), rect(176, 6, 76, 318, 's k'),
    text(214, 26, 'firewall', { b: true, size: 13.5 }),
    dev('cloud', 62, 164, ['internet', 'untrusted']),
    dev('server', 400, 74, 'web server'), dev('server', 554, 74, 'mail gateway'), dev('server', 400, 250, 'database'), dev('pc', 554, 250, 'PCs'),
    path('M70 142V62H176', 'g'), line(176, 62, 252, 62, 'g', true), arrow(252, 62, 372, 62, { cls: 'g' }), text(124, 54, 'TCP 443, TCP 25', { size: 12.5 }),
    line(96, 172, 166, 172, 'r'), cross(176, 172), text(132, 163, 'all else', { size: 12.5 }),
    path('M372 92H214V246', 'd'), arrow(214, 246, 372, 246, { cls: 'd' }), text(471, 169, 'only the web server, only to the database port', { size: 12.5 }),
    path('M554 292V308H252', 'k'), line(252, 308, 176, 308, 'k', true), path('M176 308H14V166', 'k'), arrow(14, 166, 38, 166, { cls: 'k' }), text(100, 300, 'opened from inside', { size: 12.5 }));
}

/** The three roles of 802.1X and what they say to each other. */
function dot1x() {
  const X = [84, 320, 556], y = k => 96 + k * 44;
  const msg = (k, a, b, words, cls = 'd') => arrow(X[a] + (b > a ? 4 : -4), y(k), X[b] + (b > a ? -4 : 4), y(k), { cls, label: words, off: 7, size: 13 });
  const note = (k, words, cls) => box(X[1] - 84, y(k) - 22, 168, 28, words, { cls, size: 12.5 });
  return svg(640, 348, '802.1X in six steps. The port of the switch is closed. The laptop, called supplicant, tells the switch, called authenticator, who it is. The switch passes the login to the RADIUS server, called authentication server. The server says yes and names VLAN 20. The switch opens the port in VLAN 20 and tells the laptop.',
    X.map(x => line(x, 52, x, 344, 'l', true)),
    [['laptop', 'supplicant'], ['switch', 'authenticator'], ['RADIUS server', 'authentication server']].map(([a, b], i) => box(X[i] - 78, 6, 156, 46, [[a, { b: true, size: 14 }], [b, { size: 12.5 }]], { cls: 's k' })),
    text(202, 72, 'EAP over the cable (EAPoL)', { size: 12, cls: 'q' }), text(438, 72, 'the same, inside RADIUS', { size: 12, cls: 'q' }),
    note(0.35, 'port closed, only logins pass', 'fr r'), msg(1.2, 1, 0, 'Who are you?'), msg(2.1, 0, 1, 'name and certificate'), msg(2.75, 1, 2, 'name and certificate'), msg(3.6, 2, 1, 'yes, VLAN 20', 'g'), msg(4.35, 1, 0, 'you are in', 'g'), note(5.25, 'port open in VLAN 20', 'fg g'));
}

/** A packet falls through the list GUEST-IN until one line fits. */
function firstMatch() {
  const rows = [['10', 'permit', 'anyone, UDP 67 (DHCP)'], ['20', 'permit', 'guests, UDP 53 to CORE-SRV'], ['30', 'deny', 'guests to 10.42.0.0/16'], ['40', 'permit', 'anyone to everywhere'], ['', 'deny', 'everything else (nobody wrote this line)']];
  const y = i => 56 + i * 40, mid = i => y(i) + 16, hit = 2;
  return svg(640, 256, 'A packet from GUEST-KIOSK to CLINIC-APP, TCP 443, meets the list. Line 10 is about DHCP and line 20 about DNS, so neither fits. Line 30 fits and says deny, so the packet is dropped. Line 40, which would have let it through, is never read. After the last line stands an unwritten deny for everything else.',
    box(8, 6, 268, 30, 'GUEST-KIOSK to CLINIC-APP, TCP 443', { cls: 'fd d', size: 13, b: true }),
    rows.map(([n, act, what], i) => { const read = i <= hit, tcls = read ? '' : 'q', cls = read ? 'n k' : 'n l'; return box(60, y(i), 44, 32, n, { cls: read ? 's k' : 'n l', mono: true, tcls }) + box(104, y(i), 66, 32, act, { cls: i === hit ? 'fr r' : cls, b: read, tcls }) + box(170, y(i), 290, 32, what, { cls, size: 12.5, tcls }); }),
    [0, 1, 2].map(i => arrow(34, i ? mid(i - 1) : 36, 34, mid(i), { cls: 'd' }) + line(34, mid(i), 60, mid(i), 'd', i !== hit)),
    rows.map((r, i) => (i === hit ? arrow(462, mid(i), 500, mid(i), { cls: 'r' }) + text(508, mid(i) + 4, 'fits: dropped', { anchor: 'start', size: 13, b: true }) : text(474, mid(i) + 4, i < hit ? 'does not fit, go on' : 'never read', { anchor: 'start', size: 13, cls: i < hit ? '' : 'q' }))));
}

export default { 'screened-subnet': screened, 'dot1x-roles': dot1x, 'acl-first-match': firstMatch };
