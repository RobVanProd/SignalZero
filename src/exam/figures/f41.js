// Figures for objective 4.1
import { svg, text, line, arrow, dev, sequence, strip, rect, zone } from './kit.js';

/** A certificate as a small document: whose name it carries and who signed it. */
const cert = (x, y, w, name, by, cls = 'n k') => [
  rect(x, y, w, 74, cls), rect(x, y, w, 21, 's k'), text(x + w / 2, y + 15, 'certificate', { size: 12, cls: 'q' }),
  text(x + w / 2, y + 42, name, { b: true, size: 13 }), text(x + w / 2, y + 62, by, { size: 12, cls: 'q' }),
];

const chain = () => svg(640, 300, 'Three certificates in a row. The root CA signed the certificate of an intermediate CA, and that one signed the certificate of clinic.ops.example. The computer has the root CA on its list, so it believes all three. Below, a switch shows a certificate it signed itself, and nobody on the list has signed it.',
  cert(4, 8, 168, 'Root CA', 'signed by itself'), arrow(174, 45, 234, 45, { cls: 'g', label: 'signs' }),
  cert(236, 8, 168, 'Intermediate CA', 'signed by the root CA'), arrow(406, 45, 466, 45, { cls: 'g', label: 'signs' }),
  cert(468, 8, 168, 'clinic.ops.example', 'signed by the intermediate', 'fg k'),
  dev('pc', 88, 150, 'your computer'), arrow(88, 128, 88, 86, { cls: 'g' }), text(100, 112, 'on the list since the computer was set up', { anchor: 'start', size: 12.5 }),
  line(4, 202, 636, 202, 'l', true),
  cert(468, 216, 168, 'switch-7', 'signed by itself', 'fr k'), dev('switch', 420, 248, null), dev('pc', 88, 240, 'your computer'), arrow(118, 246, 386, 246, { cls: 'r', dash: true, label: 'encrypted, but who is it?' }), text(252, 270, 'nobody on the list has signed for it', { size: 12.5, cls: 'q' }));

/** What a listener on the cable can read, for the two kinds of login servers. */
const aaa = () => svg(640, 392, 'Two rows. RADIUS: a laptop asks an access point for entry, and the access point asks the RADIUS server over UDP 1812 and 1813. In the question only the password is hidden, the user name is readable, and one answer brings both the yes and the rights. TACACS+: an administrator works on a switch, and the switch asks the TACACS+ server over TCP 49, once for the login and again for each command. Everything after the header is encrypted.',
  zone(2, 4, 636, 186, 'RADIUS: people get onto the network'),
  dev('laptop', 52, 82, 'Dana'), arrow(84, 82, 136, 82, { cls: 'd' }), dev('ap', 168, 82, 'access point'), arrow(202, 60, 548, 60, { cls: 'd', both: true, label: 'UDP 1812 and 1813' }), dev('server', 584, 82, 'RADIUS server'),
  text(292, 96, 'question', { anchor: 'end', size: 12.5 }), strip(300, 76, 224, 32, [['header', 1, 'n'], ['user: dana', 1.35, 'n'], ['password', 1.25, 'fv']], { size: 12 }),
  text(292, 136, 'answer', { anchor: 'end', size: 12.5 }), strip(300, 116, 224, 32, [['header', 1, 'n'], ['yes, and VLAN 20', 2.6, 'n']], { size: 12 }), text(412, 172, 'only the password is hidden', { size: 12.5, b: true }),
  zone(2, 202, 636, 186, 'TACACS+: administrators work on the devices'),
  dev('user', 52, 280, 'administrator'), arrow(76, 280, 134, 280, { cls: 'd' }), dev('switch', 168, 280, 'switch'), arrow(202, 258, 548, 258, { cls: 'd', both: true, label: 'TCP 49' }), dev('server', 584, 280, 'TACACS+ server'),
  text(292, 294, 'login', { anchor: 'end', size: 12.5 }), strip(300, 274, 224, 32, [['header', 1, 'n'], ['encrypted', 2.6, 'fv']], { size: 12 }),
  text(292, 334, 'each command', { anchor: 'end', size: 12.5 }), strip(300, 314, 224, 32, [['header', 1, 'n'], ['encrypted', 2.6, 'fv']], { size: 12 }), text(412, 370, 'everything after the header is hidden', { size: 12.5, b: true }));

/** Who may talk to whom: four kinds of devices on the left, what they may reach on the right. */
function segments() {
  const rows = [
    ['mobile', 'Guests', 'unknown people', 'cloud', 'internet', 'and nothing inside'],
    ['laptop', 'Own devices (BYOD)', 'known people', 'server', 'mail, calendar', 'after a check of the device'],
    ['camera', 'Things (IoT)', 'few updates, weak passwords', 'storage', 'their recorder', 'and nothing else'],
    ['sensor', 'Plant (OT)', 'must never stop', 'pc', 'control room', 'never the internet'],
  ];
  const H = 82;
  return svg(640, rows.length * H + 34, 'Four networks on the left, each with one permitted path through a firewall. Guests reach only the internet. Employees\' own devices reach mail and calendar. Cameras reach their recorder. The plant reaches its control room. Everything else is blocked at the firewall.',
    rect(300, 6, 40, rows.length * H - 2, 'fr k'), text(320, rows.length * H + 24, 'firewall: what is not drawn is blocked', { size: 12.5, b: true }),
    rows.map(([a, name, what, b, to, note], i) => {
      const y = i * H + 42;
      return [i ? line(4, y - 40, 292, y - 40, 'l', true) + line(348, y - 40, 636, y - 40, 'l', true) : '', dev(a, 34, y, null), text(68, y - 3, name, { anchor: 'start', b: true, size: 13.5 }), text(68, y + 14, what, { anchor: 'start', size: 12, cls: 'q' }),
        arrow(256, y, 398, y, { cls: 'g' }), dev(b, 434, y, null), text(476, y - 3, to, { anchor: 'start', b: true, size: 13.5 }), text(476, y + 14, note, { anchor: 'start', size: 12, cls: 'q' })];
    }));
}

export default {
  'cert-chain': chain,
  'saml-login': () => sequence({
    label: 'A login with SAML. The browser opens the shift planner of another company. The planner sends it to the login page of the clinic. There the person types password and code. The login page gives the browser a signed statement, the browser hands it to the planner, and the planner lets the person in.',
    actors: ['shift planner', 'browser', 'clinic\'s login page'], w: 620, side: 74, step: 48,
    msgs: [
      { from: 1, to: 0, text: 'open the shift plan', note: 'not logged in yet' }, { from: 0, to: 1, text: 'log in first', note: 'at your own clinic' },
      { from: 1, to: 2, text: 'password and code', note: 'typed only here', cls: 'v' }, { from: 2, to: 1, text: 'signed: this is Dana', note: 'the assertion', cls: 'g' },
      { from: 1, to: 0, text: 'signed: this is Dana', note: 'the signature is genuine', cls: 'g' },
    ],
  }),
  'radius-tacacs': aaa,
  'network-segments': segments,
};
