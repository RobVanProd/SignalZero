// Practicals for objective 2.2. The first one is the model for practicals with consoles.
import { lab, reach } from '../lab.js';
import { svg, dev, line, text, zone } from '../figures/kit.js';

const map = (d, w = 560) => svg(w, 214, `Router R1 is connected to port 1 of switch SW1 by a trunk. ${d.old} is on port ${d.oldPort}, the new PC-NEW is on port ${d.port}.`,
  zone(150, 8, 260, 198, 'your switch'), line(76, 104, 254, 104, 'k'), line(306, 96, 474, 52, 'k'), line(306, 112, 474, 160, 'k'),
  dev('router', 56, 104, 'R1'), dev('switch', 280, 104, 'SW1'), dev('pc', 498, 48, d.old), dev('pc', 498, 158, 'PC-NEW'),
  text(172, 96, 'Gi0/1', { mono: true, size: 12 }), text(172, 122, 'trunk', { size: 12, cls: 'q' }), text(372, 62, `Gi0/${d.oldPort}`, { mono: true, size: 12 }), text(372, 154, `Gi0/${d.port}`, { mono: true, size: 12 }));

export default [
  {
    id: 'new-desk', title: 'A network for the new office', on: ['db', 'dot1q'], minutes: 8, exam: true, console: ['SW1', 'PC-NEW'],
    make(rng) {
      const [a, b] = rng.some([12, 20, 25, 30, 40, 55, 60, 75], 2);
      const [oldPort, port] = rng.some([3, 4, 5, 6, 7, 8, 9, 10], 2);
      return { old: 'PC-OLD', oldVlan: a, vlan: b, name: rng.pick(['BILLING', 'LAB', 'PHARMACY', 'RECORDS']), oldPort, port, net: rng.int(20, 200) };
    },
    net: d => lab({
      R1: { router: { 'Gi0/1': { desc: 'to SW1' }, [`Gi0/1.${d.oldVlan}`]: { vlan: d.oldVlan, ip: `10.${d.net}.${d.oldVlan}.1/24` }, [`Gi0/1.${d.vlan}`]: { vlan: d.vlan, ip: `10.${d.net}.${d.vlan}.1/24` } } },
      SW1: { switch: { 'Gi0/1': { trunk: [d.oldVlan], desc: 'R1' }, [`Gi0/${d.oldPort}`]: { access: d.oldVlan, desc: 'PC-OLD', portfast: true } }, vlans: { [d.oldVlan]: 'OFFICE' } },
      'PC-OLD': { pc: 'windows', ip: `10.${d.net}.${d.oldVlan}.20/24`, gw: `10.${d.net}.${d.oldVlan}.1` },
      'PC-NEW': { pc: 'windows', ip: `10.${d.net}.${d.vlan}.20/24`, gw: `10.${d.net}.${d.vlan}.1` },
    }, ['R1 Gi0/1 - SW1 Gi0/1', `PC-OLD - SW1 Gi0/${d.oldPort}`, `PC-NEW - SW1 Gi0/${d.port}`]),
    brief: d => [`A new office moves in and gets a network of its own: VLAN **${d.vlan}**, named **${d.name}**. The router is ready. The switch SW1 knows nothing about it yet.`, `PC-NEW is plugged into port Gi0/${d.port} and already has its address, 10.${d.net}.${d.vlan}.20. The office next door, on VLAN ${d.oldVlan}, must not notice your work.`],
    shows: d => ({ svg: map(d), cap: 'Consoles for SW1 and PC-NEW are below.' }),
    tasks: d => [
      { key: 'vlan', text: `VLAN ${d.vlan} exists on SW1 and is called ${d.name}.`, check: e => e.s.devices.SW1.vlans[d.vlan] === d.name, why: `In configuration mode: \`vlan ${d.vlan}\`, then \`name ${d.name}\`.` },
      { key: 'access', text: `Port Gi0/${d.port} belongs to VLAN ${d.vlan}.`, check: e => { const p = e.s.devices.SW1.ports[`Gi0/${d.port}`]; return p.mode === 'access' && p.accessVlan === d.vlan; }, why: `On the interface: \`switchport mode access\` and \`switchport access vlan ${d.vlan}\`.` },
      { key: 'ping', text: `PC-NEW reaches its gateway, 10.${d.net}.${d.vlan}.1.`, check: e => reach(e, 'PC-NEW', `10.${d.net}.${d.vlan}.1`), why: `The trunk to R1 carried only VLAN ${d.oldVlan}. \`switchport trunk allowed vlan add ${d.vlan}\` on Gi0/1 lets the new one through.` },
      { key: 'old', keep: true, text: 'PC-OLD still reaches its gateway.', check: e => reach(e, 'PC-OLD', `10.${d.net}.${d.oldVlan}.1`), why: 'Without the word `add`, `switchport trunk allowed vlan` replaces the whole list and cuts everyone else off.' },
    ],
    solve: d => [['SW1', 'enable', 'configure terminal', `vlan ${d.vlan}`, `name ${d.name}`, 'exit', `interface Gi0/${d.port}`, 'switchport mode access', `switchport access vlan ${d.vlan}`, 'interface Gi0/1', `switchport trunk allowed vlan add ${d.vlan}`, 'end']],
  },
];
