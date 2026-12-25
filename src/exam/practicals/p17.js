// Practicals for objective 1.7. In both, evidence and key are computed from the plan of one network, so they cannot
// drift apart.
import { parseIp, fmtIp, fmtMask, networkOf, broadcastOf, isHostAddress } from '../../engine/ipv4.js';

const room = len => 2 ** (32 - len) - 2;
const all = len => 2 ** (32 - len);
const num = n => n.toLocaleString('en-US');
/** The start of a private network with this prefix, far enough from the ends of its range that its neighbors are private too. */
const someBase = (rng, len) => networkOf(parseIp(`${rng.pick([`10.${rng.int(11, 240)}`, `172.${rng.int(17, 30)}`, '192.168'])}.${rng.int(8, 200)}.${rng.pick([0, 128])}`), len);

// ------------------------------------------------------------------ one block for four departments
const PLACES = [
  { who: 'The library', parts: ['Reading rooms', 'Office', 'Card readers', 'Search screens', 'Printers', 'Guest tables'] },
  { who: 'The harbor', parts: ['Crane control', 'Customs', 'Gate cameras', 'Harbor office', 'Truck scales', 'Tide sensors'] },
  { who: 'The tram depot', parts: ['Ticket machines', 'Workshop', 'Control desk', 'Track sensors', 'Staff room', 'Door readers'] },
  { who: 'The waterworks', parts: ['Pump control', 'Laboratory', 'Office', 'Level sensors', 'Cameras', 'Stores'] },
];
// how many bits each network is longer than the block; every shape fits into it
const SHAPES = [[1, 2, 3, 4], [1, 2, 4, 4], [1, 3, 3, 4], [1, 2, 3, 5], [1, 3, 4, 4], [2, 2, 2, 3], [2, 2, 3, 4], [1, 2, 4, 5], [1, 2, 3, 3]];

function requests(rng) {
  const len = rng.pick([24, 24, 24, 25, 25, 23, 22]);
  const base = someBase(rng, len);
  const shape = rng.pick(SHAPES).map(b => len + b);
  const place = rng.pick(PLACES), names = rng.some(place.parts, 4);
  // two of them look one size smaller than they are: one until the gateway is counted, one until next year is
  const [edge, grow] = rng.some(shape.map((_, i) => i).filter(i => shape[i] <= 28), 2);
  const used = new Set();
  const list = shape.map((l, i) => {
    const less = room(l + 1), most = room(l);
    for (;;) {
      const need = i === edge ? less + 1 : i === grow ? rng.int(less + 2, Math.min(most, less + 9)) : rng.int(Math.min(most, less + 3), most);
      const more = i === edge ? 0 : i === grow ? need - less + rng.int(1, 4) : rng.chance(0.4) ? rng.int(1, Math.max(1, Math.floor(need / 9))) : 0;
      if (used.has(need) || need - 1 - more < 1) continue;
      used.add(need);
      return { name: names[i], len: l, need, more, now: need - 1 - more };
    }
  }).sort((a, b) => b.need - a.need);
  let at = base;
  list.forEach((r, i) => { r.rank = i; r.net = at; r.first = at + 1; r.bc = at + all(r.len) - 1; at += all(r.len); });
  let rows = rng.shuffle(list);
  while (rows.every((r, i) => !i || rows[i - 1].need > r.need)) rows = rng.shuffle(list);
  return { who: place.who, base, len, rows, free: base + all(len) - at };
}

const NTH = ['It needs the most, so it starts where the block starts.', 'It needs the second most and starts right after the first one.', 'It is the third and starts right after the second one.', 'It needs the fewest and comes last.'];
const typed = s => { const m = /^\s*(\d+\.\d+\.\d+\.\d+)\s*\/\s*(\d{1,2})\s*$/.exec(s || ''); const ip = m && parseIp(m[1]); return m && ip !== null && Number(m[2]) >= 8 && Number(m[2]) <= 32 ? { ip, len: Number(m[2]) } : null; };

const subnetPlan = {
  id: 'subnet-plan', title: 'One block, four departments', on: ['subnet', 'vlsm', 'cidr'], minutes: 10, exam: true,
  make: requests,
  brief: d => [
    `${d.who} gets an address space of its own: one block, **${fmtIp(d.base)}/${d.len}**, for four departments.`,
    'Give each department the **smallest** subnet that accommodates its devices, the growth planned for next year, and a gateway. Begin at the start of the block with the department that needs the most addresses. Continue in order of size, and leave no gaps.',
  ],
  shows: d => ({ title: 'What the departments asked for', body: [{ table: { cols: ['Department', 'Devices today', 'More next year'], rows: d.rows.map(r => [r.name, num(r.now), r.more ? num(r.more) : 'none']), note: 'Devices only. The gateways are not included in these numbers.' } }] }),
  live: (d, answers) => ({
    fig: 'ipv4-plan', cap: 'The drawing follows what you type. It does not check it.',
    args: { base: fmtIp(d.base), len: d.len, parts: d.rows.flatMap((r, i) => { const t = typed(answers[`net-${i}`]); return t ? [{ mark: 'ABCD'[i], name: r.name, ...t }] : []; }) },
  }),
  form: d => [
    { grid: { cols: ['Department', 'Network and prefix', 'Gateway (first usable)', 'Broadcast address'], rows: d.rows.map((r, i) => [`${r.name} (${'ABCD'[i]})`, { key: `net-${i}`, hint: 'address/prefix' }, { key: `first-${i}`, hint: 'address' }, { key: `bc-${i}`, hint: 'address' }]) } },
    { key: 'free', label: 'How many addresses in the block remain after the last subnet?', type: 'number', hint: 'number' },
  ],
  key: d => ({
    ...Object.fromEntries(d.rows.flatMap((r, i) => [[`net-${i}`, [`${fmtIp(r.net)}/${r.len}`, `${fmtIp(r.net)} ${fmtMask(r.len)}`, `${fmtIp(r.net)}/${fmtMask(r.len)}`]], [`first-${i}`, fmtIp(r.first)], [`bc-${i}`, fmtIp(r.bc)]])),
    free: String(d.free),
  }),
  why: d => ({
    ...Object.fromEntries(d.rows.flatMap((r, i) => [
      [`net-${i}`, `${num(r.now)} ${r.now === 1 ? 'device' : 'devices'}${r.more ? `, ${num(r.more)} more next year` : ''} and the gateway need ${num(r.need)} addresses. ${r.len === 30 ? 'A /30 has room for exactly two.' : `/${r.len + 1} has room for ${num(room(r.len + 1))}, /${r.len} for ${num(room(r.len))}.`} ${NTH[r.rank]}`],
      [`first-${i}`, `The first address after the network address ${fmtIp(r.net)}.`],
      [`bc-${i}`, `A /${r.len} has ${num(all(r.len))} addresses. The next network would start at ${fmtIp(r.bc + 1)}, and the address before it is the broadcast address.`],
    ])),
    free: `The block has ${num(all(d.len))} addresses. The four subnets take ${[...d.rows].sort((a, b) => a.rank - b.rank).map(r => num(all(r.len))).join(' + ')} = ${num(all(d.len) - d.free)}.`,
  }),
};

// ------------------------------------------------------------------ seven devices, some of them wrong
const SITES = [
  { at: 'the laboratory of the waterworks', rtr: 'WATER-RTR', name: 'LAB', hosts: ['LAB-PC1', 'LAB-PC2', 'LAB-PC3', 'ANALYZER', 'FRIDGE-LOG', 'LABEL-PRINTER', 'SAMPLE-CAM', 'LAB-NAS'] },
  { at: 'the gate of the harbor', rtr: 'HARBOR-RTR', name: 'GATE', hosts: ['GATE-PC1', 'GATE-PC2', 'GATE-CAM', 'SCALE-PANEL', 'BARRIER', 'GATE-PRINTER', 'PLATE-READER', 'GATE-PHONE'] },
  { at: 'the front desk of the library', rtr: 'LIBRARY-RTR', name: 'DESK', hosts: ['DESK-PC1', 'DESK-PC2', 'RETURN-BOX', 'SELF-CHECK1', 'SELF-CHECK2', 'DESK-PRINTER', 'DOOR-COUNTER', 'DESK-PHONE'] },
  { at: 'the workshop of the tram depot', rtr: 'DEPOT-RTR', name: 'WORKSHOP', hosts: ['SHOP-PC1', 'SHOP-PC2', 'LIFT-PANEL', 'TOOL-CABINET', 'DIAG-LAPTOP', 'WASH-CONTROL', 'SHOP-PRINTER', 'SHOP-CAM'] },
];
const SAY = {
  ok: 'nothing, it is correct', broadcast: 'it has the broadcast address', network: 'it has the network address', twice: 'it has a duplicate address', other: 'its address is from another private network',
  public: 'its address is public', prefix: 'its prefix or mask is incorrect', gateway: 'its default gateway is incorrect',
};
const WRONG = ['gateway', 'prefix', 'twice'], MISPLACED = ['broadcast', 'network', 'other', 'public'];

function devices(rng) {
  const len = rng.pick([26, 26, 27, 27, 25, 28, 23, 22]);
  const base = networkOf(someBase(rng, len) + rng.int(0, 7) * all(len), len), bc = broadcastOf(base, len);
  const gwLast = rng.chance(0.25), gw = gwLast ? bc - 1 : base + 1;
  const site = rng.pick(SITES), vlan = rng.int(11, 90);
  const faults = [...rng.some(WRONG, rng.pick([1, 2, 2])), ...rng.some(MISPLACED, 2)];
  const kinds = faults.flatMap(f => (f === 'twice' ? ['twice', 'twice'] : [f]));
  while (kinds.length < 7) kinds.push('ok');

  const used = new Set([gw]);
  const take = ip => { used.add(ip); return ip; };
  const low = Array.from({ length: rng.int(1, 3) }, (_, i) => base + (gwLast ? 1 : 2) + i); // the lowest addresses are partly taken
  const any = () => { for (;;) { const ip = base + rng.int(6, all(len) - 4); if (!used.has(ip)) return ip; } };
  const odd = [...(gwLast ? [] : [bc - 1]), ...(len < 24 ? [base + 255, base + 256] : [])]; // right, but they look wrong
  const normal = () => take(low.length ? low.shift() : odd.length && rng.chance(0.4) ? odd.splice(rng.int(0, odd.length - 1), 1)[0] : any());

  let twin = null;
  const list = kinds.map(kind => {
    const h = { kind, ip: null, len, gw };
    if (kind === 'broadcast') h.ip = bc;
    else if (kind === 'network') h.ip = base;
    else if (kind === 'public') h.ip = parseIp(`${rng.pick(['203.0.113', '198.51.100'])}.${rng.int(3, 120)}`);
    else if (kind === 'other') h.ip = base + rng.pick([-1, 1, 2]) * all(len) + rng.int(3, all(len) - 4);
    else if (kind === 'twice') h.ip = twin = twin ?? take(any());
    else h.ip = normal();
    if (kind === 'public') while (!isHostAddress(h.ip, len)) h.ip++;
    if (kind === 'gateway') {
      const side = rng.pick([-1, 1]) * all(len);
      h.gw = rng.pick([gw + side, gw + side, gw + (gwLast ? -1 : 1) * rng.int(1, 3)]);
      if (h.gw === h.ip) h.gw = gw + side;
    }
    // a prefix that is too long can hide the router; then this device would show the same symptom as the one with the wrong gateway
    if (kind === 'prefix') h.len = rng.pick([len - 1, len + 1, len + 2, len > 24 ? 24 : 25].filter(l => l !== len && l <= 30 && isHostAddress(h.ip, l) && (!faults.includes('gateway') || networkOf(h.ip, l) === networkOf(gw, l))));
    return h;
  });
  const names = rng.some(site.hosts, 7);
  rng.shuffle(list).forEach((h, i) => { h.name = names[i]; h.asMask = rng.chance(0.5); });
  const rows = names.map(nm => list.find(h => h.name === nm));
  let free = base + 1;
  while (used.has(free)) free++;
  // one more question, about what a fault does: the first of these that is among the faults
  const about = ['gateway', 'prefix', 'twice'].find(f => faults.includes(f));
  return { len, base, bc, gw, vlan, site, rows, free, about };
}

const span = d => `${fmtIp(d.base)} to ${fmtIp(d.bc)}`;
/** With the wrong prefix one end of the network can still be right. The question is about the other one. */
const ends = (d, h) => broadcastOf(h.ip, h.len) !== d.bc;
const ABOUT = {
  gateway: { ask: d => ({ label: 'One device can communicate with all the correctly configured ones, but with nothing outside this network. Which one?', pick: d.rows.map(h => h.name) }), key: h => h.name,
    why: h => `${h.name}. Its address and its prefix are correct, so it reaches its neighbors directly. It sends everything else to ${fmtIp(h.gw)}, and there is no router at that address.` },
  prefix: { ask: (d, h) => ({ label: `The device with the incorrect prefix calculates the wrong network. At which address does the network ${ends(d, h) ? 'end' : 'start'}, from its point of view?`, hint: 'address' }), key: (h, d) => fmtIp((ends(d, h) ? broadcastOf : networkOf)(h.ip, h.len)),
    why: (h, d) => `With /${h.len}, ${h.name} believes that its network goes from ${fmtIp(networkOf(h.ip, h.len))} to ${fmtIp(broadcastOf(h.ip, h.len))}. ${h.len < d.len ? 'So it treats devices on a neighboring network as its own neighbors.' : 'So it treats some of its real neighbors as if they were on another network.'}` },
  twice: { ask: () => ({ label: 'Two devices have intermittent connectivity: when one of them works, the other one does not. Which address do they both have?', hint: 'address' }), key: h => fmtIp(h.ip), why: (h, d) => WHY.twice(h, d) },
};
const WHY = {
  ok: (h, d) => `${fmtIp(h.ip)} is between ${fmtIp(d.base + 1)} and ${fmtIp(d.bc - 1)}, no other device has it, and the prefix and gateway match the router.${h.ip === d.bc - 1 ? ' It is the last usable address, right before the broadcast address.' : d.len < 24 && [0, 255].includes(h.ip & 255) ? ` A ${h.ip & 255} at the end means nothing here: the address is in the middle of the network.` : ''}`,
  broadcast: (h, d) => `The network goes from ${span(d)}. Its last address reaches every host in it and cannot be assigned to a device.`,
  network: (h, d) => `The network goes from ${span(d)}. Its first address names the network and cannot be assigned to a device.`,
  twice: (h, d) => `${d.rows.filter(x => x.kind === 'twice').map(x => x.name).join(' and ')} both have ${fmtIp(h.ip)}. Replies reach one of them now and the other one a moment later.`,
  other: (h, d) => `${fmtIp(h.ip)} is a private address, but this network goes from ${span(d)}. The device cannot even reach the router.`,
  public: (h, d) => `${fmtIp(h.ip)} is not in 10.x, 172.16 to 172.31 or 192.168.x. It does not belong in this network, ${fmtIp(d.base)}/${d.len}.`,
  prefix: (h, d) => `It has /${h.len}${h.asMask ? ` (${fmtMask(h.len)})` : ''}, but the router has ${fmtMask(d.len)}, which is /${d.len}. Every device on a network must have the same prefix.`,
  gateway: (h, d) => `It sends all packets for other networks to ${fmtIp(h.gw)}. The router has ${fmtIp(d.gw)}.`,
};

const oddHost = {
  id: 'odd-host', title: 'Which of them does not belong?', on: ['subnet', 'pubpriv', 'rfc1918', 'cidr'], minutes: 8, exam: true,
  make: devices,
  brief: d => [
    `Seven devices at ${d.site.at} were configured by hand, and some of them are causing problems. The router ${d.site.rtr} is configured correctly. It is the only router there, and the list shows every device on this network.`,
    'Determine which network the router is in. Then check each device: is it configured correctly, and if not, what is wrong? No device has more than one mistake.',
  ],
  shows: d => [
    { title: `${d.site.rtr}, the interface on this network`, body: [{ term: `interface GigabitEthernet0/1.${d.vlan}\n description ${d.site.name}\n encapsulation dot1Q ${d.vlan}\n ip address ${fmtIp(d.gw)} ${fmtMask(d.len)}` }] },
    { title: 'Device settings, collected this morning', body: [{ table: { cols: ['Device', 'Address', 'Prefix or mask', 'Gateway'], mono: [1, 2, 3], rows: d.rows.map(h => [h.name, fmtIp(h.ip), h.asMask ? fmtMask(h.len) : `/${h.len}`, fmtIp(h.gw)]) } }] },
  ],
  form: d => [
    { key: 'net', label: 'Network address of this network', hint: 'address' },
    { key: 'bc', label: 'Its broadcast address', hint: 'address' },
    { grid: { cols: ['Device', 'What is wrong with it?'], rows: d.rows.map((h, i) => [h.name, { key: `h-${i}`, pick: Object.values(SAY) }]) } },
    { key: 'free', label: 'A device needs a new address. What is the lowest usable host address in this network that is still free?', hint: 'address' },
    { key: 'about', ...ABOUT[d.about].ask(d, d.rows.find(h => h.kind === d.about)) },
  ],
  key: d => ({
    net: fmtIp(d.base), bc: fmtIp(d.bc), free: fmtIp(d.free), ...Object.fromEntries(d.rows.map((h, i) => [`h-${i}`, SAY[h.kind]])),
    about: ABOUT[d.about].key(d.rows.find(h => h.kind === d.about), d),
  }),
  why: d => ({
    net: `The mask ${fmtMask(d.len)} is /${d.len}: a block of ${num(all(d.len))} addresses. ${fmtIp(d.gw)} is in the one that starts here.`,
    bc: `The last of the ${num(all(d.len))} addresses. The next network starts at ${fmtIp(d.bc + 1)}.`,
    ...Object.fromEntries(d.rows.map((h, i) => [`h-${i}`, WHY[h.kind](h, d)])),
    free: `Usable addresses start at ${fmtIp(d.base + 1)}. ${d.free === d.base + 1 ? 'No device has the first one: this router is at the other end.' : `${d.free === d.base + 2 ? 'This one is taken' : `All of them up to ${fmtIp(d.free - 1)} are taken`}${d.gw < d.free ? `, ${d.free === d.base + 2 ? '' : 'the first one '}by the router` : ''}.`}`,
    about: ABOUT[d.about].why(d.rows.find(h => h.kind === d.about), d),
  }),
};

export default [subnetPlan, oddHost];
