// Practicals for objective 2.2. The first one is the model for practicals with consoles.
import { lab, reach } from '../lab.js';
import { svg, dev, line, path, text, zone } from '../figures/kit.js';

const map = (d, w = 560) => svg(w, 214, `Router R1 is connected to port 1 of switch SW1 by a trunk. ${d.old} is on port ${d.oldPort}, the new PC-NEW is on port ${d.port}.`,
  zone(150, 8, 260, 198, 'your switch'), line(76, 104, 254, 104, 'k'), line(306, 96, 474, 52, 'k'), line(306, 112, 474, 160, 'k'),
  dev('router', 56, 104, 'R1'), dev('switch', 280, 104, 'SW1'), dev('pc', 498, 48, d.old), dev('pc', 498, 158, 'PC-NEW'),
  text(172, 96, 'Gi0/1', { mono: true, size: 12 }), text(172, 122, 'trunk', { size: 12, cls: 'q' }), text(372, 62, `Gi0/${d.oldPort}`, { mono: true, size: 12 }), text(372, 154, `Gi0/${d.port}`, { mono: true, size: 12 }));

// ---------------------------------------------------------------- switch-port
const HOUSES = [
  { place: 'the new wing of the hospital', sw: 'WARD-SW4', core: 'HOSP-CORE', desk: 'the ward secretary', guests: 'patients' },
  { place: 'the first floor of the library', sw: 'LIB-SW2', core: 'LIB-CORE', desk: 'the librarian', guests: 'patrons' },
  { place: 'the control room of the tram depot', sw: 'TRAM-SW3', core: 'TRAM-CORE', desk: 'the dispatcher', guests: 'visitors' },
  { place: 'the harbor office', sw: 'PORT-SW2', core: 'PORT-CORE', desk: 'the harbormaster', guests: 'ship crews' },
  { place: 'the visitor center of the waterworks', sw: 'WATER-SW5', core: 'WATER-CORE', desk: 'the front desk', guests: 'school groups' },
];
const EDGE = {
  office: ['STAFF', () => 'A PC in the back office', () => 'An employee\'s PC'], printer: ['STAFF', () => 'The office printer', () => 'The office printer'],
  public: ['GUEST', h => `A public PC for ${h.guests}`, h => `A PC for ${h.guests}`], camera: ['CAMERAS', () => 'The camera above the entrance', () => 'A camera'], recorder: ['CAMERAS', () => 'The video recorder for the cameras', () => 'The recorder'],
};
const MANY = {
  wifi: [['STAFF', 'GUEST'], h => `An access point: Wi-Fi for employees and for ${h.guests}`], handsets: [['STAFF', 'VOICE'], () => 'An access point: Wi-Fi for employees and for wireless phones'],
  host: [['STAFF', 'CAMERAS'], () => 'A server: one virtual machine for employees, one for the camera recordings'],
};
const BLAME = { native: 'the native VLAN', allowed: 'the allowed VLANs', speed: 'the speed', group: 'the channel group number' };
const BLAMES = ['the description', ...Object.values(BLAME), 'the LACP mode'];
const TAGS_NONE = 'none';
const setOf = list => [...new Set(list)].sort((a, b) => a - b).join(', ') || TAGS_NONE;

function floor(rng) {
  const h = rng.pick(HOUSES), n = rng.some([10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80], 5), v = { STAFF: n[0], VOICE: n[1], GUEST: n[2], CAMERAS: n[3], MGMT: n[4], PARKING: rng.pick([99, 199, 777, 999]) };
  const many = rng.pick(Object.keys(MANY)), edge = rng.pick(Object.keys(EDGE)), at = rng.some([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], 3).sort((a, b) => a - b), kinds = rng.shuffle(['phone', 'edge', 'many']);
  const used = ['STAFF', 'VOICE', 'MGMT', EDGE[edge][0], ...MANY[many][0]].map(k => v[k]), all = [v.STAFF, v.VOICE, v.GUEST, v.CAMERAS, v.MGMT];
  const inner = MANY[many][0].map(k => v[k]), up = setOf(used), right = [TAGS_NONE, setOf([v.VOICE]), setOf(inner), up];
  const wrong = [setOf([...inner, v.MGMT]), setOf([v.STAFF, v.VOICE]), setOf([...used, v.PARKING]), setOf(all), setOf([v.MGMT])].filter(x => !right.includes(x));
  const sets = [...new Set([...right, ...wrong.slice(0, 4)])].sort((a, b) => (a === TAGS_NONE ? -1 : b === TAGS_NONE ? 1 : a.split(',').length - b.split(',').length || parseInt(a, 10) - parseInt(b, 10)));
  const fault = rng.pick(Object.keys(BLAME)), lacp = rng.pick(['passive', 'active', 'on', 'passive', 'active']), group = rng.int(1, 8);
  return { h, v, many, edge, fault, lacp, group, ports: at.map((p, i) => ({ port: `Gi0/${p}`, kind: kinds[i] })), sets, up, inner, lost: rng.pick(up.split(', ')), other: rng.pick([v.STAFF, v.MGMT, 1]) };
}
const ROLE = [['STAFF', 'PCs and printers of employees'], ['VOICE', 'phones, including wireless ones'], ['GUEST', 'public PCs and the guest Wi-Fi'], ['CAMERAS', 'cameras and the systems that store their video'], ['MGMT', 'addresses of switches, access points and servers'], ['PARKING', 'no devices: native VLAN between switches']];
const rowsOf = d => [...d.ports, { port: 'Gi0/23-24', kind: 'up' }];
const onPort = (d, k) => (k === 'phone' ? `An IP phone, with the PC of ${d.h.desk} plugged into it` : k === 'edge' ? EDGE[d.edge][1](d.h) : k === 'many' ? `${MANY[d.many][1](d.h)}. Its own address is in MGMT, untagged` : `The switch ${d.h.core}: two cables, one bundle`);
const vlanName = (d, k) => `${d.v[k]} ${k}`;
const wantPort = (d, k) => (k === 'phone' ? ['access', 'STAFF', setOf([d.v.VOICE])] : k === 'edge' ? ['access', EDGE[d.edge][0], TAGS_NONE] : k === 'many' ? ['trunk', 'MGMT', setOf(d.inner)] : ['trunk', 'PARKING', d.up]);
function coreConfig(d) {
  const allowed = d.up.replace(/ /g, ''), port = (n, bad) => [`interface GigabitEthernet1/0/${n}`, ` description to ${d.h.sw}, ${n === 1 ? 'first' : 'second'} cable`, ' switchport trunk encapsulation dot1q',
    ` switchport trunk native vlan ${bad === 'native' ? d.other : d.v.PARKING}`, ` switchport trunk allowed vlan ${bad === 'allowed' ? d.up.split(', ').filter(x => x !== d.lost).join(',') : allowed}`, ' switchport mode trunk', ...(bad === 'speed' ? [' speed 100'] : []), ` channel-group ${bad === 'group' ? d.group + 1 : d.group} mode ${d.lacp}`];
  return [...port(1), '!', ...port(2, d.fault)].join('\n');
}
const MODES = { passive: ['active'], active: ['active', 'passive'], on: ['on'] };

// ---------------------------------------------------------------- stp-election
const COST = { '100 Mbps': 19, '1 Gbps': 4, '10 Gbps': 2 };
const ROLES = { root: 'root port', desg: 'designated', block: 'blocked' };
const NOWAY = 'None: it can no longer reach the root', NOBODY = 'None: the election is over';
/** Where the switches stand, which cables join them, and where the names go. */
const SHAPES = {
  triangle: { h: 366, at: { SW1: [320, 60], SW2: [130, 318], SW3: [510, 318] }, up: ['SW1'], cables: [['SW1', 'SW2'], ['SW1', 'SW3'], ['SW2', 'SW3']] },
  square: { h: 366, at: { SW1: [130, 60], SW2: [510, 60], SW3: [130, 318], SW4: [510, 318] }, up: ['SW1', 'SW2'], cables: [['SW1', 'SW2'], ['SW1', 'SW3'], ['SW2', 'SW4'], ['SW3', 'SW4']] },
  across: { h: 366, at: { SW1: [130, 60], SW2: [510, 60], SW3: [130, 318], SW4: [510, 318] }, up: ['SW1', 'SW2'], cables: [['SW1', 'SW2'], ['SW1', 'SW3'], ['SW2', 'SW4'], ['SW3', 'SW4'], ['SW1', 'SW4']] },
  twin: { h: 346, at: { SW1: [110, 84], SW2: [530, 84], SW3: [320, 298] }, up: ['SW1', 'SW2'], cables: [['SW1', 'SW2'], ['SW1', 'SW2'], ['SW1', 'SW3'], ['SW2', 'SW3']] },
};
const bridgeId = s => `${String(s.prio).padStart(5, '0')}.${s.mac}`;
const winner = list => [...list].sort((a, b) => (bridgeId(a) < bridgeId(b) ? -1 : 1))[0].name;

/** Spanning tree: the root, how far each switch is from it, the ways of each switch in order, and the role of each cable end. */
function spanning(switches, cables) {
  const ids = Object.fromEntries(switches.map(s => [s.name, bridgeId(s)])), root = winner(switches), far = Object.fromEntries(switches.map(s => [s.name, s.name === root ? 0 : Infinity]));
  switches.forEach(() => cables.forEach(c => { far[c.a] = Math.min(far[c.a], far[c.b] + c.cost); far[c.b] = Math.min(far[c.b], far[c.a] + c.cost); }));
  const better = (x, y) => x.cost - y.cost || (ids[x.via] < ids[y.via] ? -1 : ids[x.via] > ids[y.via] ? 1 : x.port - y.port);
  const ways = Object.fromEntries(switches.map(s => [s.name, cables.filter(c => c.a === s.name || c.b === s.name).map(c => { const via = c.a === s.name ? c.b : c.a; return { cable: c.i, via, port: c.port, cost: far[via] + c.cost }; }).sort(better)]));
  const roles = {};
  for (const c of cables) {
    const near = far[c.a] !== far[c.b] ? (far[c.a] < far[c.b] ? c.a : c.b) : ids[c.a] < ids[c.b] ? c.a : c.b;
    for (const me of [c.a, c.b]) roles[`${c.i}${me}`] = me === near ? 'desg' : me !== root && ways[me][0].cable === c.i ? 'root' : 'block';
  }
  return { root, far, ways, roles, ids };
}
const hexes = (rng, n) => Array.from({ length: n }, () => '0123456789abcdef'[rng.int(0, 15)]).join('');
function election(rng) {
  const shape = rng.pick(Object.keys(SHAPES)), S = SHAPES[shape], names = Object.keys(S.at), kind = rng.pick(['mac', 'one', 'two', 'decoy']);
  const macs = names.map(() => `${rng.pick(['001b', '002a', '3c5a', '50f7', '68ef', '88f0', 'a03d', 'c4b2'])}.${hexes(rng, 4)}.${hexes(rng, 4)}`), low = rng.pick([4096, 8192, 24576]);
  const order = rng.shuffle(names), prio = Object.fromEntries(names.map(n => [n, 32768]));
  if (kind !== 'mac') prio[order[0]] = low;
  if (kind === 'two') prio[order[1]] = low;
  if (kind === 'decoy') { prio[order[1]] = low + 4096; prio[order[2]] = 61440; }
  const switches = names.map((name, i) => ({ name, prio: prio[name], mac: macs[i] }));
  if (kind === 'decoy') { const l = [...switches].sort((a, b) => (a.mac < b.mac ? -1 : 1))[0], o = switches.find(s => s.name === order[2]); [l.mac, o.mac] = [o.mac, l.mac]; } // the lowest address belongs to the highest priority number
  const speeds = S.cables.map(() => rng.pick(['1 Gbps', '1 Gbps', '1 Gbps', '100 Mbps', '100 Mbps', '10 Gbps'])); if (shape === 'twin' && rng.chance(0.6)) speeds[1] = speeds[0];
  const cables = S.cables.map(([a, b], i) => ({ i, a, b, speed: speeds[i], cost: COST[speeds[i]], port: shape === 'twin' ? [1, 2, 3, 3][i] : i + 1 }));
  const t = spanning(switches, cables), others = names.filter(n => n !== t.root), what = rng.pick(['cut', 'fail', 'want']), x = rng.pick(others), P = switches.find(s => s.name === t.root).prio;
  const steps = [P - 4096, P, P + 4096, P - 8192, P + 8192, P + 12288, P + 16384].filter(p => p >= 0 && p <= 61440).slice(0, 4).sort((a, b) => a - b);
  return { shape, switches, cables, what, x, steps };
}
const cut = d => spanning(d.switches, d.cables.filter(c => c.i !== spanning(d.switches, d.cables).ways[d.x][0].cable));
const ends = d => d.cables.flatMap(c => [[c, c.a, c.b], [c, c.b, c.a]]);
const twinned = (d, c) => d.shape === 'twin' && c.i < 2, portNo = (d, c) => (twinned(d, c) ? `, Gi0/${c.port}` : '');
/** Center of the choice at the end of cable c that is plugged into `me`. */
function lay(d, c, me) {
  const { at } = SHAPES[d.shape], [x1, y1] = at[me], [x2, y2] = at[me === c.a ? c.b : c.a], dx = x2 - x1, dy = y2 - y1;
  if (twinned(d, c)) return [x1 + Math.sign(dx) * 94, y1 + (c.i ? 29 : -29)];
  if (!dy || (d.shape === 'twin' && me === 'SW3')) return [x1 + Math.sign(dx) * 90, y1];
  if (!dx || d.shape === 'twin') return [x1, y1 + Math.sign(dy) * (d.shape === 'twin' ? 74 : 58)];
  const go = (d.shape === 'across' ? 150 : dy > 0 ? 102 : 88) / Math.hypot(dx, dy);
  return [x1 + dx * go, y1 + dy * go];
}
function wires(d) {
  const { at } = SHAPES[d.shape];
  return d.cables.flatMap(c => {
    const [x1, y1] = at[c.a], [x2, y2] = at[c.b], mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1;
    if (twinned(d, c)) { const y = y1 + (c.i ? 29 : -29), e = c.i ? 7 : -7; return [path(`M${x1 + 26} ${y1 + e} L${x1 + 40} ${y} H${x2 - 40} L${x2 - 26} ${y2 + e}`, 'k'), text(mx, y - 6, `Gi0/${c.port}, ${c.speed}`, { size: 12 })]; }
    if (!dy) return [line(x1 + 26, y1, x2 - 26, y2, 'k'), text(mx, y1 - 7, c.speed)];
    if (d.shape === 'twin') return [path(`M${x1} ${y1 + 13} V${y2 - 12} Q${x1} ${y2} ${x1 + Math.sign(dx) * 12} ${y2} H${x2 - Math.sign(dx) * 26}`, 'k'), text(x1 + Math.sign(dx) * 10, my + 24, c.speed, { anchor: dx > 0 ? 'start' : 'end' })];
    if (!dx) return [line(x1, y1 + 13, x2, y2 - 13, 'k'), text(x1 + 10, my + 4, c.speed, { anchor: 'start' })];
    const k = Math.min(26 / Math.abs(dx), 14 / Math.abs(dy)), side = d.shape === 'across' || dx > 0 ? 1 : -1;
    return [line(x1 + dx * k, y1 + dy * k, x2 - dx * k, y2 - dy * k, 'k'), text(mx + side * 16, my - (d.shape === 'across' ? 8 : 4), c.speed, { anchor: side > 0 ? 'start' : 'end' })];
  });
}
const treeMap = d => { const S = SHAPES[d.shape]; return svg(640, S.h, `${d.switches.length} switches. ${d.cables.map(c => `${c.a} and ${c.b} are connected at ${c.speed}${portNo(d, c)}`).join('. ')}.`, ...wires(d), ...d.switches.map(s => dev('switch', ...S.at[s.name], s.name, { up: S.up.includes(s.name) }))); };
const kbit = n => (n === Infinity ? 'no path' : `cost ${n}`);
function endWhy(d, t, c, me, other) {
  const role = t.roles[`${c.i}${me}`];
  if (me === t.root) return `${me} is the root bridge. All its ports are designated.`;
  const [best, second] = t.ways[me];
  if (role === 'root') return `The best path from ${me} to the root: ${kbit(best.cost)}. ${!second ? '' : second.cost > best.cost ? `Every other path costs at least ${second.cost}.` : second.via === best.via ? `Both links cost the same and lead to ${best.via}, so its lower port number decides.` : `The path through ${second.via} costs the same, but ${best.via} has the lower bridge ID.`}`.trim();
  const mine = t.far[me], theirs = t.far[other];
  if (role === 'desg') return mine < theirs ? `On this link ${me} is closer to the root: cost ${mine} against ${theirs}.` : `Both ends of this link are equally far from the root (cost ${mine}). ${me} has the lower bridge ID.`;
  return `This is not the best path from ${me} to the root, and on this link ${other} is ${mine > theirs ? `closer to the root: cost ${theirs} against ${mine}` : `equally far (cost ${mine}), with the lower bridge ID`}. So the port is blocked.`;
}

// ---------------------------------------------------------------- uplink
const SITES = [['tram depot', 'workshop', 'office'], ['library', 'reading room', 'archive'], ['hospital', 'laboratory', 'pharmacy'], ['harbor office', 'radio room', 'customs'], ['waterworks', 'control room', 'billing'], ['museum', 'ticket desk', 'restoration']];
const WRONG = { list: 'A VLAN is missing from the list of allowed VLANs', native: 'The native VLAN is not the planned one', off: 'The port is shut down', mode: 'The port is an access port, not a trunk', db: 'A VLAN is missing from the VLAN database', speed: 'The manually set speeds do not match' };
/** Faults: what kind it is, which VLANs still work ('x', 'y'), what is wrong on the switch that has it, and the repair. */
const TRUNKS = {
  list: { cause: 'list', works: ['x'], port: d => ({ trunk: [d.x] }), fix: d => ['interface Gi0/24', `switchport trunk allowed vlan add ${d.y}`] },
  replaced: { cause: 'list', works: ['y'], port: d => ({ trunk: [d.y] }), fix: d => ['interface Gi0/24', `switchport trunk allowed vlan add ${d.x}`] },
  native: { cause: 'native', works: ['x'], port: d => ({ native: d.y }), fix: d => ['interface Gi0/24', `switchport trunk native vlan ${d.nat}`] },
  off: { cause: 'off', works: [], port: () => ({ down: true }), fix: () => ['interface Gi0/24', 'no shutdown'] },
  mode: { cause: 'mode', works: [], port: () => ({}), fix: () => ['interface Gi0/24', 'switchport mode trunk'] },
  db: { cause: 'db', works: ['x'], port: () => ({}), fix: d => [`vlan ${d.y}`, `name ${d.ny}`] },
  speed: { cause: 'speed', works: [], port: () => ({ speed: 100 }), fix: () => ['interface Gi0/24', 'speed auto'] },
};
const upMap = d => svg(640, 238, `Router R1 is connected to switch SW1 on the ground floor. A trunk on port 24 leads up to switch SW2, where PC-A and PC-B are. PC-C is on SW1.`,
  zone(104, 8, 190, 222, 'ground floor'), zone(338, 8, 298, 222, 'upper floor'), line(74, 92, 172, 92, 'k'), line(224, 92, 400, 92, 'k'), line(452, 84, 566, 58, 'k'), line(452, 102, 566, 164, 'k'), line(198, 128, 198, 162, 'k'),
  dev('router', 48, 92, 'R1'), dev('switch', 198, 92, 'SW1'), dev('switch', 426, 92, 'SW2'), dev('pc', 592, 54, 'PC-A'), dev('pc', 592, 168, 'PC-B'), dev('pc', 198, 182, 'PC-C'),
  text(138, 84, 'Gi0/1', { mono: true, size: 12 }), text(254, 84, 'Gi0/24', { mono: true, size: 12 }), text(374, 84, 'Gi0/24', { mono: true, size: 12 }), text(316, 110, 'trunk', { size: 12, cls: 'q' }), text(506, 56, `Gi0/${d.pa}`, { mono: true, size: 12 }), text(494, 158, `Gi0/${d.pb}`, { mono: true, size: 12 }), text(208, 150, `Gi0/${d.pc}`, { mono: true, size: 12, anchor: 'start' }));
const lostBelow = d => d.kind === 'db' && d.sw === 'SW1'; // then VLAN y is missing on the ground floor, too
const planned = (d, p) => p.mode === 'trunk' && p.adminUp && p.native === d.nat && Array.isArray(p.allowed) && [d.x, d.y].every(v => p.allowed.includes(v)) && p.allowed.every(v => [d.x, d.y, d.nat].includes(v));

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
    brief: d => [`A new office is moving in and gets a separate network: VLAN **${d.vlan}**, named **${d.name}**. The router is ready. The switch SW1 knows nothing about it yet.`, `PC-NEW is plugged into port Gi0/${d.port} and already has its address, 10.${d.net}.${d.vlan}.20. The office next door, on VLAN ${d.oldVlan}, must not notice your work.`],
    shows: d => ({ svg: map(d), cap: 'Consoles for SW1 and PC-NEW are below.' }),
    tasks: d => [
      { key: 'vlan', text: `VLAN ${d.vlan} exists on SW1 and is called ${d.name}.`, check: e => e.s.devices.SW1.vlans[d.vlan] === d.name, why: `In configuration mode: \`vlan ${d.vlan}\`, then \`name ${d.name}\`. The name is case-sensitive.` },
      { key: 'access', text: `Port Gi0/${d.port} belongs to VLAN ${d.vlan}.`, check: e => { const p = e.s.devices.SW1.ports[`Gi0/${d.port}`]; return p.mode === 'access' && p.accessVlan === d.vlan; }, why: `On the interface: \`switchport mode access\` and \`switchport access vlan ${d.vlan}\`.` },
      { key: 'ping', text: `PC-NEW reaches its gateway, 10.${d.net}.${d.vlan}.1.`, check: e => reach(e, 'PC-NEW', `10.${d.net}.${d.vlan}.1`), why: `The trunk to R1 carried only VLAN ${d.oldVlan}. \`switchport trunk allowed vlan add ${d.vlan}\` on Gi0/1 lets the new one through.` },
      { key: 'old', keep: true, text: 'PC-OLD still reaches its gateway.', check: e => reach(e, 'PC-OLD', `10.${d.net}.${d.oldVlan}.1`), why: 'Without the word `add`, `switchport trunk allowed vlan` replaces the whole list and cuts everyone else off.' },
    ],
    solve: d => [['SW1', 'enable', 'configure terminal', `vlan ${d.vlan}`, `name ${d.name}`, 'exit', `interface Gi0/${d.port}`, 'switchport mode access', `switchport access vlan ${d.vlan}`, 'interface Gi0/1', `switchport trunk allowed vlan add ${d.vlan}`, 'end']],
  },

  {
    id: 'switch-port', title: 'Set up a switch from the port list', on: ['db', 'dot1q', 'native', 'voice', 'lag', 'speed'], minutes: 10, exam: true,
    make: floor,
    brief: d => [`${d.h.sw} is the switch for ${d.h.place}. Set up its ports from the VLAN list, the port list and the configuration of ${d.h.core}, the switch at the other end of the two uplinks.`, 'Some ports carry one VLAN, some carry several. "Untagged" means the access VLAN of an access port and the native VLAN of a trunk. "Tagged" means the voice VLAN of an access port and the other VLANs of a trunk. Allow only what is needed.'],
    shows: d => [
      { title: 'VLANs', body: [{ table: { cols: ['VLAN', 'Name', 'For'], rows: ROLE.map(([k, what]) => [d.v[k], k, what]).sort((a, b) => a[0] - b[0]), mono: [0] } }] },
      { title: `Port list for ${d.h.sw}`, body: [{ table: { cols: ['Port', 'What is plugged in'], rows: rowsOf(d).map(r => [r.port, onPort(d, r.kind)]), mono: [0] } }] },
      { title: `${d.h.core}, the other end of the bundle`, body: [{ term: coreConfig(d), title: `${d.h.core}#show running-config` }] },
    ],
    form: d => [
      { grid: { cols: ['Port', 'Mode', 'Untagged', 'Tagged'], rows: rowsOf(d).map(r => [r.port, { key: `mode-${r.kind}`, label: `${r.port}: mode`, pick: ['access', 'trunk'] }, { key: `plain-${r.kind}`, label: `${r.port}: untagged VLAN`, pick: ROLE.map(([k]) => k).sort((a, b) => d.v[a] - d.v[b]).map(k => vlanName(d, k)) }, { key: `tags-${r.kind}`, label: `${r.port}: tagged VLANs`, pick: d.sets }]) } },
      { key: 'lacp', label: `Which of these modes on your two uplink ports bring up the bundle with ${d.h.core}?`, many: ['active', 'passive', 'on'] },
      { key: 'blame', label: `Your two ports are now correct, but only the first cable joins the bundle. Which setting on Gi1/0/2 of ${d.h.core} is to blame?`, pick: BLAMES },
    ],
    key: d => ({ ...Object.fromEntries(rowsOf(d).flatMap(({ kind }) => { const [mode, plain, tags] = wantPort(d, kind); return [[`mode-${kind}`, mode], [`plain-${kind}`, vlanName(d, plain)], [`tags-${kind}`, tags]]; })), lacp: MODES[d.lacp], blame: BLAME[d.fault] }),
    why: d => ({
      'mode-phone': 'An access port with a voice VLAN is made for this. A trunk would offer more VLANs to anyone who plugs something in.', 'plain-phone': 'The PC behind the phone sends untagged frames, and it belongs to an employee.', 'tags-phone': `Only the phone tags its frames, with the voice VLAN ${d.v.VOICE}.`,
      'mode-edge': 'One end device in one VLAN: an access port.', 'plain-edge': `${EDGE[d.edge][2](d.h)} belongs in ${EDGE[d.edge][0]}.`, 'tags-edge': 'This device knows nothing about VLANs. It would not understand a tag.',
      'mode-many': 'Traffic of several VLANs shares this cable, so it needs tags: a trunk.', 'plain-many': 'Its own address is in MGMT, untagged. So MGMT must be the native VLAN of this port.', 'tags-many': `It serves ${MANY[d.many][0].join(' and ')}, and these two need tags to stay apart. MGMT is the native VLAN here and has none.`,
      'mode-up': 'Several VLANs go to the next switch: a trunk.', 'plain-up': `The first port of ${d.h.core} has native VLAN ${d.v.PARKING}. Both ends must match.`, 'tags-up': `The list on ${d.h.core} is ${d.up}. That is exactly what the devices on this floor need. VLAN ${d.v.PARKING} is left out on purpose, because nobody uses it.`,
      lacp: { passive: `${d.h.core} is passive: it responds, but it never starts. So your end has to be active. "On" does not use LACP at all.`, active: `${d.h.core} is active and starts the negotiation. Your end may be active too, or only respond. "On" does not use LACP at all.`, on: '"On" forms a bundle without LACP. This end neither starts nor responds, so the other end must be "on" as well.' }[d.lacp],
      blame: { native: `The first port has native VLAN ${d.v.PARKING}, and the second one has ${d.other}. All ports of a bundle need the same VLAN settings.`, allowed: `VLAN ${d.lost} is missing from the list of the second port. All ports of a bundle need the same VLAN settings.`, speed: 'The second port is hard-coded to 100 Mbps, and the first one negotiates its speed. All ports of a bundle need the same speed.', group: `The first port is in group ${d.group}, and the second one is in group ${d.group + 1}. Ports with different numbers belong to different bundles.` }[d.fault],
    }),
  },

  {
    id: 'stp-election', title: 'Which port is blocked?', on: ['stp', 'speed'], minutes: 9, exam: true,
    make: election,
    brief: d => [`${d.switches.length === 3 ? 'Three' : 'Four'} switches are connected so that the network survives if any one link fails. That creates loops, and spanning tree has to remove them. Name the root bridge, then the role of the port at both ends of every link.`, 'These switches use the classic path costs: 19 for 100 Mbps, 4 for 1 Gbps, 2 for 10 Gbps. If two paths cost the same, the neighbor with the lower bridge ID wins. If both lead to the same neighbor, its lower port number wins. If both ends of a link are equally far from the root, the one with the lower bridge ID is designated.'],
    shows: d => ({ title: 'The switches', body: [{ table: { cols: ['Switch', 'Priority', 'MAC address'], rows: d.switches.map(s => [s.name, s.prio, s.mac]), mono: [1, 2] } }] }),
    form: d => {
      const t = spanning(d.switches, d.cables), first = t.ways[d.x][0], c = d.cables.find(k => k.i === first.cable), names = d.switches.map(s => s.name);
      return [
        { key: 'root', label: 'Which switch becomes the root bridge?', pick: names },
        { svg: treeMap(d), spots: ends(d).map(([k, me, other]) => { const [x, y] = lay(d, k, me); return { key: `${k.i}${me}`, label: `${me}, port to ${other}${portNo(d, k)}`, x, y, w: 112, pick: Object.values(ROLES) }; }) },
        d.what === 'cut' ? { key: 'then', label: `The link ${twinned(d, c) ? `at Gi0/${c.port} ` : ''}between ${c.a} and ${c.b} fails. Which neighbor does ${d.x} then use to reach the root?`, pick: [...names.filter(n => n !== d.x), NOWAY] }
          : d.what === 'fail' ? { key: 'then', label: 'All links work, but the root bridge fails. Which switch becomes the new root?', pick: [...names.filter(n => n !== t.root), NOBODY] }
            : { key: 'then', label: `${d.x} should become the root bridge. With which of these priorities does it win?`, many: d.steps.map(String) },
      ];
    },
    key: d => {
      const t = spanning(d.switches, d.cables), wins = p => winner(d.switches.map(s => (s.name === d.x ? { ...s, prio: p } : s))) === d.x;
      return { root: t.root, ...Object.fromEntries(Object.entries(t.roles).map(([k, r]) => [k, ROLES[r]])), then: d.what === 'cut' ? cut(d).ways[d.x][0]?.via || NOWAY : d.what === 'fail' ? winner(d.switches.filter(s => s.name !== t.root)) : d.steps.filter(wins).map(String) };
    },
    why: d => {
      const t = spanning(d.switches, d.cables), by = n => d.switches.find(s => s.name === n), R = by(t.root), same = d.switches.filter(s => s.prio === R.prio).length > 1, X = by(d.x);
      const next = by(winner(d.switches.filter(s => s.name !== t.root))), after = cut(d).ways[d.x][0];
      return {
        root: same ? `Several switches share the lowest priority, ${R.prio}. Among them the lowest MAC address decides: ${R.mac}.` : `${R.prio} is the lowest priority. The MAC addresses are not even compared.`,
        ...Object.fromEntries(ends(d).map(([c, me, other]) => [`${c.i}${me}`, endWhy(d, t, c, me, other)])),
        then: d.what === 'cut' ? (after ? `Without this link the best path from ${d.x} goes through ${after.via} and costs ${after.cost}. A port that was blocked or designated until now becomes the root port.` : 'This was its only path.') : d.what === 'fail' ? `The election starts again among the others. ${next.name} has the lowest bridge ID that is left: priority ${next.prio}, then the MAC address.`
          : `The root has priority ${R.prio}. Every lower number wins. With ${R.prio} itself the MAC addresses decide, and ${d.x} has the ${X.mac < R.mac ? 'lower one, so it wins as well' : 'higher one, so it loses'}.`,
      };
    },
  },

  {
    id: 'uplink', title: 'One trunk, one fault', on: ['dot1q', 'native', 'db', 'speed'], minutes: 9, exam: true, console: ['SW1', 'SW2', 'PC-A', 'PC-B'],
    make(rng) {
      const [x, y] = rng.some([10, 20, 30, 40, 50, 60, 70, 80], 2), [pa, pb] = rng.some([2, 3, 4, 5, 6, 7, 8, 9], 2), [house, nx, ny] = rng.pick(SITES);
      return { kind: rng.pick(Object.keys(TRUNKS)), sw: rng.pick(['SW1', 'SW2']), house, x, y, nx: nx.toUpperCase().replace(/ /g, '-'), ny: ny.toUpperCase().replace(/ /g, '-'), rooms: [nx, ny], nat: rng.pick([99, 199, 999]), pa, pb, pc: rng.int(3, 9), net: rng.int(20, 220) };
    },
    net: d => {
      const f = TRUNKS[d.kind], good = { trunk: [d.x, d.y], native: d.nat }, vlans = { [d.x]: d.nx, [d.y]: d.ny, [d.nat]: 'PARKING' }, short = { [d.x]: d.nx, [d.nat]: 'PARKING' };
      const side = s => ({ ...good, desc: s === 'SW1' ? 'up to SW2' : 'down to SW1', ...(s === d.sw ? f.port(d) : d.kind === 'speed' ? { speed: 1000 } : {}) }), base = s => (d.kind === 'db' && s === d.sw ? short : vlans);
      const e = lab({
        SW1: { switch: { 'Gi0/1': { ...good, desc: 'to R1' }, [`Gi0/${d.pc}`]: { access: d.y, desc: 'PC-C', portfast: true }, 'Gi0/24': side('SW1') }, vlans: base('SW1'), ports: 24 },
        SW2: { switch: { [`Gi0/${d.pa}`]: { access: d.x, desc: 'PC-A', portfast: true }, [`Gi0/${d.pb}`]: { access: d.y, desc: 'PC-B', portfast: true }, 'Gi0/24': side('SW2') }, vlans: base('SW2'), ports: 24 },
        R1: { router: { 'Gi0/1': { desc: 'to SW1' }, [`Gi0/1.${d.x}`]: { vlan: d.x, ip: `10.${d.net}.${d.x}.1/24` }, [`Gi0/1.${d.y}`]: { vlan: d.y, ip: `10.${d.net}.${d.y}.1/24` } } },
        'PC-A': { pc: 'windows', ip: `10.${d.net}.${d.x}.20/24`, gw: `10.${d.net}.${d.x}.1` }, 'PC-B': { pc: 'windows', ip: `10.${d.net}.${d.y}.20/24`, gw: `10.${d.net}.${d.y}.1` }, 'PC-C': { pc: 'windows', ip: `10.${d.net}.${d.y}.30/24`, gw: `10.${d.net}.${d.y}.1` },
      }, ['R1 Gi0/1 - SW1 Gi0/1', 'SW1 Gi0/24 - SW2 Gi0/24', `PC-A - SW2 Gi0/${d.pa}`, `PC-B - SW2 Gi0/${d.pb}`, `PC-C - SW1 Gi0/${d.pc}`]);
      if (d.kind === 'mode') { Object.assign(e.s.devices[d.sw].ports['Gi0/24'], { mode: 'access', accessVlan: d.x, encap: 'dot1q' }); e.converge(); }
      return e;
    },
    brief: d => {
      const w = TRUNKS[d.kind].works, saw = !w.length ? 'Neither PC on the upper floor can reach its gateway.' : w[0] === 'x' ? 'PC-A on the upper floor works. PC-B cannot reach its gateway.' : 'PC-B on the upper floor works. PC-A cannot reach its gateway.';
      return [`In the ${d.house}, one cable connects the switches on two floors. ${saw} ${lostBelow(d) ? 'PC-C on the ground floor cannot reach its gateway either.' : 'PC-C on the ground floor has no trouble.'}`, `**The plan:** Gi0/24 is a trunk at both ends. It carries VLAN ${d.x} (${d.nx}) and VLAN ${d.y} (${d.ny}), its native VLAN is ${d.nat}, and its speed is negotiated. The cable, the router and all other ports are fine. There is one fault. Find it, repair it, and say what it was.`];
    },
    shows: d => [{ svg: upMap(d), cap: 'Consoles for both switches and for PC-A and PC-B are below.' }, { table: { cols: ['PC', 'VLAN', 'Address', 'Gateway'], rows: [['PC-A', d.x, `10.${d.net}.${d.x}.20`, `10.${d.net}.${d.x}.1`], ['PC-B', d.y, `10.${d.net}.${d.y}.20`, `10.${d.net}.${d.y}.1`], ['PC-C', d.y, `10.${d.net}.${d.y}.30`, `10.${d.net}.${d.y}.1`]], mono: [1, 2, 3] } }],
    form: () => [{ key: 'cause', label: 'What was wrong at the start?', pick: Object.values(WRONG) }, { key: 'where', label: 'Where?', pick: ['on SW1', 'on SW2', 'on both'] }],
    key: d => ({ cause: WRONG[TRUNKS[d.kind].cause], where: d.kind === 'speed' ? 'on both' : `on ${d.sw}` }),
    why: d => {
      const gone = d.kind === 'replaced' ? d.x : d.y, two = d.sw === 'SW1' ? 'SW2' : 'SW1';
      return {
        cause: {
          list: `\`show interfaces trunk\` on ${d.sw} does not list VLAN ${gone} under "Vlans allowed on trunk".`, native: `\`show interfaces trunk\` shows native VLAN ${d.y} on ${d.sw} and ${d.nat} on ${two}. ${d.sw} sends frames of VLAN ${d.y} untagged, and ${two} puts them into VLAN ${d.nat}. The log reports NATIVE_VLAN_MISMATCH.`, off: `\`show interfaces status\` on ${d.sw} lists Gi0/24 as "disabled". Someone typed \`shutdown\`.`,
          mode: `On ${d.sw}, \`show interfaces trunk\` does not list Gi0/24, although the port is connected. \`show interfaces status\` shows it in VLAN ${d.x}.`, db: `On ${d.sw}, \`show vlan brief\` has no VLAN ${d.y}. The trunk allows it, but the switch does not know it.`, speed: '`show interfaces status` lists Gi0/24 as "notconnect" on both ends, with speed 100 on one and 1000 on the other.',
        }[TRUNKS[d.kind].cause],
        where: d.kind === 'speed' ? 'The plan calls for a negotiated speed. Both ends are hard-coded.' : `The same command on ${two} shows what the plan asks for.`,
      };
    },
    tasks: d => {
      const f = TRUNKS[d.kind], how = `${d.kind === 'speed' ? 'On both switches' : `On ${d.sw}`}: ${f.fix(d).map(c => `\`${c}\``).join(', then ')}.`, was = v => f.works.includes(v);
      return [
        { key: 'a', keep: was('x'), text: 'PC-A reaches its gateway.', check: e => reach(e, 'PC-A', `10.${d.net}.${d.x}.1`), why: was('x') ? 'PC-A worked before. Without the word `add`, a new list of allowed VLANs replaces the old one.' : how },
        { key: 'b', keep: was('y'), text: 'PC-B reaches its gateway.', check: e => reach(e, 'PC-B', `10.${d.net}.${d.y}.1`), why: was('y') ? 'PC-B worked before. Without the word `add`, a new list of allowed VLANs replaces the old one.' : how },
        { key: 'plan', keep: d.kind === 'db', text: 'Gi0/24 is configured as planned at both ends.', check: e => ['SW1', 'SW2'].every(s => planned(d, e.s.devices[s].ports['Gi0/24'])) && e.s.devices.SW1.ports['Gi0/24'].speed === e.s.devices.SW2.ports['Gi0/24'].speed, why: `Trunk, VLANs ${d.x} and ${d.y} allowed, native VLAN ${d.nat}, the same speed setting at both ends. ${how}` },
        { key: 'c', keep: !lostBelow(d), text: lostBelow(d) ? 'PC-C reaches its gateway.' : 'PC-C still reaches its gateway.', check: e => reach(e, 'PC-C', `10.${d.net}.${d.y}.1`), why: lostBelow(d) ? `PC-C is in VLAN ${d.y} as well, and SW1 did not know this VLAN. ${how}` : 'PC-C needs only SW1 and the trunk to R1. Neither had a fault.' },
      ];
    },
    solve: d => (d.kind === 'speed' ? ['SW1', 'SW2'] : [d.sw]).map(s => [s, 'enable', 'configure terminal', ...TRUNKS[d.kind].fix(d), 'end']),
  },
];
