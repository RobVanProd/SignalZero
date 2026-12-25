// Practicals for objective 2.1: which route a packet takes, what PAT writes down, and two routers with a gap between them.
import { DISTANCE } from '../facts.js';
import { lab, reach } from '../lab.js';
import { parseIp, fmtIp, networkOf, broadcastOf, inSubnet } from '../../engine/ipv4.js';
import { svg, dev, line, text, zone } from '../figures/kit.js';

const AD = Object.fromEntries(DISTANCE.map(d => [d.src, d.ad]));
const pfx = (net, len) => `${fmtIp(net)}/${len}`;

// ---------------------------------------------------------------- route-pick
const HOW = { prefix: 'the longest prefix', ad: 'the administrative distance', metric: 'the metric', one: 'only one route matches', none: 'no route matches' };
const DROP = 'nowhere, it is dropped';
const PLACES = ['HARBOR', 'DEPOT', 'LIBRARY', 'HOSPITAL', 'MUSEUM', 'ARENA', 'MILL'];

/** The router's own reasoning, written down step by step. */
function decide(offers, to) {
  const hit = offers.filter(o => inSubnet(to, o.net, o.len));
  if (!hit.length) return { how: 'none', hit };
  if (hit.length === 1) return { how: 'one', best: hit[0], hit };
  const len = Math.max(...hit.map(o => o.len)), long = hit.filter(o => o.len === len);
  if (long.length === 1) return { how: 'prefix', best: long[0], hit, long };
  const ad = Math.min(...long.map(o => o.ad)), near = long.filter(o => o.ad === ad);
  if (near.length === 1) return { how: 'ad', best: near[0], hit, long, near };
  return { how: 'metric', best: near.reduce((a, b) => (b.metric < a.metric ? b : a)), hit, long, near };
}
/** Offers that never get into the routing table: beaten by another offer for the very same network. */
const losers = offers => offers.filter(o => offers.some(p => p !== o && p.net === o.net && p.len === o.len && (p.ad < o.ad || (p.ad === o.ad && p.metric < o.metric))));
const says = o => (o.src === 'RIP' ? `${o.metric} hop${o.metric === 1 ? '' : 's'}` : o.src === 'OSPF' ? `cost ${o.metric}` : String(o.metric));
const label = o => `${pfx(o.net, o.len)}, ${o.src}, to ${o.nh}`;
const known = o => (o.src.startsWith('static route, distance') ? `the static route was configured with ${o.ad}` : `${o.src === 'static route' ? 'the static route' : o.src} has ${o.ad}`);
const cap = t => t[0].toUpperCase() + t.slice(1);
const and = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
/** An address that looks like a device: never .0 or .255 at the end, even where a wide network would allow it. */
const host = n => (n % 256 === 0 ? n + 1 : n % 256 === 255 ? n - 1 : n);
const metricOf = (rng, src) => ({ OSPF: () => rng.pick([2, 3, 11, 20, 41, 65]), RIP: () => rng.int(1, 4), EIGRP: () => rng.pick([2816, 3072, 28160, 30720]) }[src]?.() ?? 0);

function offered(rng) {
  const near = rng.some(PLACES, 4), nh = [...near, 'ISP'];
  const octets = rng.some([12, 18, 27, 33, 46, 58, 64, 71, 85, 96], 3), offers = [], pool = [];
  const add = (net, len, src, metric, hop, ad = AD[src]) => { const o = { net, len, src, metric, nh: hop, ad }; offers.push(o); return o; };

  // a wide network and a smaller one inside it, offered by a source that is trusted less
  {
    const wideLen = rng.pick([16, 17, 18]), wide = networkOf(parseIp(`10.${octets[0]}.0.0`), wideLen);
    const len = rng.pick([22, 23, 24, 25, 26]), size = 2 ** (32 - len);
    const inner = (wide + size * rng.int(4, 2 ** (len - wideLen) - 6)) >>> 0;
    const [s1, s2] = rng.pick([['static route', 'OSPF'], ['EIGRP', 'RIP'], ['static route', 'EIGRP'], ['EIGRP', 'OSPF'], ['OSPF', 'RIP']]);
    const [h1, h2, h3] = rng.some(near, 3);
    add(wide, wideLen, s1, metricOf(rng, s1), h1);
    add(inner, len, s2, metricOf(rng, s2), h2);
    pool.push({ to: (inner + rng.int(1, size - 2)) >>> 0, must: true });
    pool.push({ to: (inner + size + rng.int(1, Math.min(size - 2, 9))) >>> 0 });
    if (rng.chance(0.5)) { // and a still smaller one inside that
      const deep = Math.min(len + 2, 28);
      add(inner, deep, rng.pick(['RIP', 'internal BGP']), 0, h3);
      const o = offers.at(-1); o.metric = metricOf(rng, o.src);
      pool.push({ to: (inner + rng.int(1, 2 ** (32 - deep) - 2)) >>> 0, must: true });
      pool[0].must = false;
      pool[0].to = (inner + 2 ** (32 - deep) + rng.int(1, size - 2 ** (32 - deep) - 2)) >>> 0;
    }
  }
  // the same network from several sources
  {
    const len = rng.pick([20, 21, 22, 24]), net = networkOf(parseIp(`172.${16 + (octets[1] % 16)}.${rng.int(1, 14) * 16}.0`), len);
    const [h1, h2] = rng.some(near, 2);
    const kind = rng.pick(['static', 'floating', 'igp', 'ebgp', 'ibgp']);
    if (kind === 'static') { add(net, len, 'static route', 0, h1); add(net, len, rng.pick(['OSPF', 'EIGRP']), 2, h2); }
    if (kind === 'floating') { add(net, len, 'static route, distance 200', 0, h1, 200); add(net, len, rng.pick(['OSPF', 'EIGRP', 'RIP']), 3, h2); }
    if (kind === 'igp') { add(net, len, 'RIP', 1, h1); add(net, len, 'OSPF', 65, h2); }
    if (kind === 'ebgp') { add(net, len, 'external BGP', 0, 'ISP'); add(net, len, rng.pick(['OSPF', 'EIGRP']), 11, h2); }
    if (kind === 'ibgp') { add(net, len, 'internal BGP', 0, h1); add(net, len, 'OSPF', 41, h2); }
    const o = offers.at(-1); if (o.src !== 'OSPF' || kind === 'static' || kind === 'ebgp') o.metric = metricOf(rng, o.src);
    pool.push({ to: (net + rng.int(1, 2 ** (32 - len) - 2)) >>> 0, must: true });
    pool.push({ to: (net + 2 ** (32 - len) + rng.int(1, 200)) >>> 0 }); // one step behind it
  }
  // several paths from one source, and perhaps a smaller number from a source that counts something else
  {
    const len = rng.pick([20, 22, 23, 24]), net = networkOf(parseIp(`192.168.${rng.int(1, 14) * 16}.0`), len);
    const [h1, h2, h3] = rng.some(near, 3), src = rng.pick(['OSPF', 'OSPF', 'EIGRP', 'RIP']);
    const m = src === 'OSPF' ? rng.some([4, 12, 20, 41, 65], 2) : src === 'EIGRP' ? rng.some([2816, 3072, 28160, 30720], 2) : rng.some([2, 3, 4, 5], 2);
    add(net, len, src, m[0], h1); add(net, len, src, m[1], h2);
    if (src !== 'RIP' && rng.chance(0.6)) add(net, len, 'RIP', 1, h3);
    pool.push({ to: (net + rng.int(1, 2 ** (32 - len) - 2)) >>> 0, must: true });
  }
  const def = rng.chance(0.6);
  if (def) add(0, 0, 'static route', 0, 'ISP');
  pool.push({ to: parseIp(`${rng.pick(['203.0.113', '192.0.2'])}.${rng.int(2, 250)}`), must: true });
  const must = pool.filter(p => p.must), rest = rng.shuffle(pool.filter(p => !p.must)).slice(0, 5 - must.length);
  return { offers: offers.sort((a, b) => a.net - b.net || a.len - b.len), packets: rng.shuffle([...must, ...rest]).map(p => host(p.to)), nh: rng.shuffle(nh) };
}

function reason(d, to) {
  const r = decide(d.offers, to);
  const range = o => `${fmtIp(networkOf(o.net, o.len))} to ${fmtIp(broadcastOf(o.net, o.len))}`;
  const close = d.offers.filter(o => o.len && !inSubnet(to, o.net, o.len) && Math.abs(to - (to > o.net ? broadcastOf(o.net, o.len) : o.net)) < 260)[0];
  const miss = close ? ` ${pfx(close.net, close.len)} covers only ${range(close)}.` : '';
  if (r.how === 'none') return [`No network in the list contains ${fmtIp(to)}, and there is no default route.${miss}`, 'Without a match there is nothing to compare. The router drops the packet and tells the sender.'];
  const names = [...new Set(r.hit.filter(o => o.len).map(o => pfx(o.net, o.len))), ...(r.hit.some(o => !o.len) ? ['the default route'] : [])];
  if (r.how === 'one') return [`Only ${names[0]} matches ${fmtIp(to)}.${miss}`, 'One match, so nothing has to be compared.'];
  if (r.how === 'prefix') return [`${cap(and(names))} match ${fmtIp(to)}. The longest prefix is /${r.best.len}.${miss}`, 'These are different networks, so their distances are not compared. The most specific one wins.'];
  if (r.how === 'ad') return [`Two sources offer ${pfx(r.best.net, r.best.len)}. ${cap(and(r.long.map(known)))}. The lower number wins.`, 'Same prefix, different sources: the distance decides. Metrics of different sources are never compared.'];
  return [`${r.best.src} offers ${pfx(r.best.net, r.best.len)} twice, with ${and(r.near.map(says))}. The lower number wins.${r.long.length > r.near.length ? ' RIP is out before that, with distance 120.' : ''}`, `The prefix is the same, and so is the source with its distance ${r.best.ad}. Only the metric is left.`];
}

// ---------------------------------------------------------------- pat-table
const SITES = [
  { place: 'library', rtr: 'LIB-RTR', net: '192.168.20.', pub: '198.51.100.18', own: '198.51.100.19', pcs: [['DESK-1', 21], ['DESK-2', 22], ['READING-ROOM', 40], ['OFFICE-PC', 51], ['SCANNER', 60]], srv: ['BOOKS-SRV', 10] },
  { place: 'tram depot', rtr: 'DEPOT-RTR', net: '10.8.4.', pub: '198.51.100.34', own: '198.51.100.35', pcs: [['WORKSHOP', 31], ['TIMETABLE', 32], ['GATE-PC', 45], ['CANTEEN', 52], ['PAYROLL', 60]], srv: ['TICKET-SRV', 10] },
  { place: 'harbor office', rtr: 'HARBOR-RTR', net: '172.20.6.', pub: '198.51.100.66', own: '198.51.100.67', pcs: [['CRANE-PC', 20], ['CUSTOMS', 24], ['PILOT-DESK', 33], ['SCALES', 41], ['CHART-ROOM', 58]], srv: ['BERTH-SRV', 10] },
];
const FAR = ['203.0.113.80:443', '192.0.2.25:443', '192.0.2.140:993', '203.0.113.120:443', '192.0.2.66:22'];
const NOBODY = 'nobody, it is dropped';
const entry = (proto, a, b, c) => `${proto} ${a.padEnd(22)}${b.padEnd(22)}${c.padEnd(22)}${c}`;

function translations(rng) {
  const s = rng.pick(SITES), kind = rng.pick(['pat', 'own', 'door']);
  const pcs = rng.shuffle(s.pcs).map(([name, h]) => ({ name, ip: s.net + h })), srv = { name: s.srv[0], ip: s.net + s.srv[1] };
  const T = rng.int(49200, 60900), U = T + rng.int(3, 900), far = rng.shuffle(FAR);
  const used = new Map(); // outside port on the shared address -> device
  const table = [];
  const put = (host, port, to) => {
    if (host === srv && kind === 'own') { const e = { host, in: port, addr: s.own, out: port, to }; table.push(e); return e; }
    let out = port, why = 'free';
    if (used.has(port)) { why = used.get(port).name; for (out = 1024; used.has(out); out++); }
    used.set(out, host);
    const e = { host, in: port, addr: s.pub, out, to, why }; table.push(e); return e;
  };
  // what the router remembers already, then four new connections
  const twist = rng.pick(['one', 'two', 'none']);
  if (twist !== 'none') put(pcs[0], T, far[0]);
  if (twist === 'two') put(pcs[1], T, far[1]);
  if (twist === 'none') put(pcs[0], U + 40, far[0]);
  const old = [...table];
  const plan = twist === 'none' ? [[pcs[1], T], [pcs[2], T], [pcs[3], U], [pcs[4], T]] : [[pcs[2], T], [pcs[3], U], [pcs[4], T], [pcs[1], U]];
  if (kind === 'own') plan[rng.int(1, 3)] = [srv, T];
  const fresh = rng.shuffle(plan).map(([h, p]) => put(h, p, rng.pick(far)));
  // four packets from outside: one that belongs to a changed port, one to the port everybody wanted, a special one, one more
  const moved = fresh.filter(e => e.out !== e.in), first = table.find(e => e.addr === s.pub && e.out === T);
  const strange = `192.0.2.${rng.int(150, 250)}:${rng.int(40000, 60000)}`;
  const special = kind === 'pat' ? { from: strange, to: `${s.pub}:${rng.pick([22, 443, 3389])}`, who: NOBODY } : { from: strange, to: `${kind === 'own' ? s.own : s.pub}:443`, who: srv.name, open: true };
  const answers = [rng.pick(moved), first]; answers.push(rng.pick(table.filter(e => !answers.includes(e))));
  const inbound = [special, ...answers.map(e => ({ from: e.to, to: `${e.addr}:${e.out}`, who: e.host.name, e }))];
  return { s, kind, pcs, srv, old, fresh, arrivals: rng.shuffle(inbound) };
}

// ---------------------------------------------------------------- two-routers
const PAIRS = [
  ['main library', 'branch library', 'catalog server'], ['tram depot', 'workshop', 'timetable server'], ['harbor office', 'lighthouse station', 'weather server'],
  ['waterworks', 'pumping station', 'control server'], ['museum', 'storage hall', 'archive server'], ['city hall', 'registry office', 'records server'],
];
const CAUSE = {
  none: 'Only R1: it has no route to the second site', both: 'R1 and R2: a route is missing on each of them', hop: 'R1: the route to the second site has an incorrect next hop', net: 'R1: the route to the second site has an incorrect network or mask',
  old: 'R1: an old, more specific route wins over the correct one', def: 'Only R2: it has no default route', bad: 'R2: the default route has a next hop that R2 cannot reach',
};
const M24 = '255.255.255.0', M25 = '255.255.255.128', ZERO = '0.0.0.0 0.0.0.0';

/** For each kind of fault: routes of R1 and R2 at the start, what is wrong, and the commands that repair it. */
const FAULTS = {
  noroute: d => ({ r1: [], r2: ['def'], cause: 'none', fix: { R1: [`ip route ${d.b}.0 ${M24} ${d.r2}`] } }),
  newsite: d => ({ r1: [], r2: [], cause: 'both', fix: { R1: [`ip route ${d.b}.0 ${M24} ${d.r2}`], R2: [`ip route ${ZERO} ${d.r1}`] } }),
  wrongway: d => ({ wrong: true, r1: [[`${d.b}.0/24`, d.r3]], r2: ['def'], cause: 'hop', fix: { R1: [`no ip route ${d.b}.0 ${M24} ${d.r3}`, `ip route ${d.b}.0 ${M24} ${d.r2}`] } }),
  wrongnet: d => ({ wrong: true, r1: [[`${d.typo}.0/24`, d.r2]], r2: ['def'], cause: 'net', fix: { R1: [`no ip route ${d.typo}.0 ${M24} ${d.r2}`, `ip route ${d.b}.0 ${M24} ${d.r2}`] } }),
  halfmask: d => ({ r1: [[`${d.b}.0/25`, d.r2]], r2: ['def'], cause: 'net', fix: { R1: [`no ip route ${d.b}.0 ${M25} ${d.r2}`, `ip route ${d.b}.0 ${M24} ${d.r2}`] } }),
  leftover: d => ({ wrong: true, r1: [[`${d.b}.0/24`, d.r2], [`${d.b}.128/25`, d.r3]], r2: ['def'], cause: 'old', fix: { R1: [`no ip route ${d.b}.128 ${M25} ${d.r3}`] } }),
  nodefault: d => ({ r1: [[`${d.b}.0/24`, d.r2]], r2: [], cause: 'def', fix: { R2: [`ip route ${ZERO} ${d.r1}`] } }),
  onlyA: d => ({ r1: [[`${d.b}.0/24`, d.r2]], r2: [[`${d.a}.0/24`, d.r1]], cause: 'def', works: true, fix: { R2: [`ip route ${ZERO} ${d.r1}`] } }),
  baddefault: d => ({ wrong: true, r1: [[`${d.b}.0/24`, d.r2]], r2: [['0.0.0.0/0', d.far]], cause: 'bad', fix: { R2: [`no ip route ${ZERO} ${d.far}`, `ip route ${ZERO} ${d.r1}`] } }),
};
const SEEN = {
  none: () => 'On R1, `show ip route` has no entry for the second site. So R1 forwards packets for it along the default route to R3, and R3 sends them back. R2 is fine.', both: () => 'R1 has no route to the second site, and R2 has no routes except to its own networks. A route is needed for each direction.',
  hop: d => `On R1, the route to ${d.b}.0 points to ${d.r3}. That is R3, not R2.`, net: d => `On R1, the route covers ${d.kind === 'halfmask' ? `only ${d.b}.0 to ${d.b}.127, and PC-B has ${d.b}.${d.pcb}` : `${d.typo}.0/24. The second site is ${d.b}.0/24`}.`,
  old: d => `R1 has the correct route to ${d.b}.0/24, and one to ${d.b}.128/25 that points to R3. PC-B is in the upper half, so the longer prefix wins.`, def: () => 'On R2, `show ip route` says "Gateway of last resort is not set". R2 drops every packet to a network that is not in its table.',
  bad: d => `\`show running-config\` on R2 has a default route to ${d.far}, but \`show ip route\` does not. ${d.far} is in none of its networks.`,
};
const drawing = d => svg(640, 250, `PC-A and router R1 are in the ${d.names[0]}, router R2 and PC-B in the ${d.names[1]}. A link connects R1 and R2. R1 is also connected to R3, and the ${d.names[2]} is behind R3.`,
  zone(4, 6, 262, 112, d.names[0]), zone(374, 6, 262, 112, d.names[1]), zone(60, 146, 430, 98, 'data center'),
  line(82, 62, 194, 62, 'k'), line(246, 62, 394, 62, 'k'), line(446, 62, 558, 62, 'k'), line(220, 116, 220, 164, 'k'), line(246, 182, 384, 182, 'k'),
  dev('pc', 56, 62, ['PC-A', `${d.a}.${d.pca}`]), dev('router', 220, 62, 'R1'), dev('router', 420, 62, 'R2'), dev('pc', 584, 62, ['PC-B', `${d.b}.${d.pcb}`]), dev('router', 220, 182, 'R3'), dev('server', 410, 182, ['server', d.srv]),
  text(320, 54, `${d.link}.0/30`, { mono: true, size: 12 }), text(258, 80, '.1', { mono: true, size: 12 }), text(384, 80, '.2', { mono: true, size: 12 }), text(208, 136, '.5', { mono: true, size: 12, anchor: 'end' }), text(208, 160, '.6', { mono: true, size: 12, anchor: 'end' }), text(232, 136, `${d.link}.4/30`, { mono: true, size: 12, anchor: 'start' }));

/** Is this static route a sensible one? Not if it leads nowhere or the wrong way, or if a wider one next to it does the same. */
const sound = (d, dev, r, all) => {
  const nh = fmtIp(r.nh), inB = inSubnet(r.net, parseIp(`${d.b}.0`), 24) && r.len >= 24;
  if (dev === 'R2') return nh === d.r1;
  if (inB) return nh === d.r2 && !all.some(o => o !== r && o.len && o.len < r.len && inSubnet(r.net, o.net, o.len));
  return nh === d.r3 && (r.len === 0 || inSubnet(parseIp(d.srv), r.net, r.len));
};

export default [
  {
    id: 'route-pick', title: 'Five packets, one router', on: ['prefix', 'ad', 'metric'], minutes: 8, exam: true,
    make: offered,
    brief: () => ['The router of Halden\'s waterworks learns about other networks from several sources. The list shows **everything it is offered**, before it has chosen anything.', 'Say where each packet goes, and which comparison makes the final decision. Then name the offers that never get into the routing table. The administrative distances are not in the list, because you should know them. Where someone configured a different one, it says so.'],
    shows: d => ({ title: 'What the router is offered', body: [{ table: { cols: ['Network', 'Learned from', 'Metric', 'Next hop'], rows: d.offers.map(o => [pfx(o.net, o.len), o.src, says(o), o.nh]), mono: [0] } }] }),
    form: d => [
      { grid: { cols: ['Packet to', 'Goes to', 'Decided by'], rows: d.packets.map((p, i) => [fmtIp(p), { key: `to-${i}`, label: `Packet to ${fmtIp(p)} goes to`, pick: [...d.nh, DROP] }, { key: `how-${i}`, label: `Packet to ${fmtIp(p)} is decided by`, pick: Object.values(HOW) }]) } },
      { key: 'out', label: 'Which offers do not get into the routing table?', many: d.offers.map(label) },
    ],
    key: d => ({ ...Object.fromEntries(d.packets.flatMap((p, i) => { const r = decide(d.offers, p); return [[`to-${i}`, r.best?.nh || DROP], [`how-${i}`, HOW[r.how]]]; })), out: losers(d.offers).map(label) }),
    why: d => ({ ...Object.fromEntries(d.packets.flatMap((p, i) => { const [a, b] = reason(d, p); return [[`to-${i}`, a], [`how-${i}`, b]]; })), out: 'Only offers for the very same network compete for a place in the table: first by distance, then by metric. A wide and a narrow network are two different entries, so both get in.' }),
  },

  {
    id: 'pat-table', title: 'Who gets the reply?', on: ['nat', 'pat'], minutes: 9, exam: true,
    make: translations,
    brief: d => [`The ${d.s.place} has one router, ${d.s.rtr}, and many devices with private addresses. Its public address is **${d.s.pub}**${d.kind === 'own' ? `. A second one, ${d.s.own}, belongs to ${d.srv.name} alone` : ''}.`, 'Fill in what the router records for the four new connections, in this order. It keeps the source port if that port is free on the shared address. If not, it takes the lowest free one from 1024 up. Then say who receives the four packets from outside.'],
    shows: d => [
      { title: `${d.s.rtr}, a moment earlier`, body: [{ term: `${d.s.rtr}#show ip nat translations\nPro Inside global         Inside local          Outside local         Outside global\n${[...(d.kind === 'own' ? [entry('---', d.s.own, d.srv.ip, '---')] : d.kind === 'door' ? [entry('tcp', `${d.s.pub}:443`, `${d.srv.ip}:443`, '---')] : []), ...d.old.map(e => entry('tcp', `${e.addr}:${e.out}`, `${e.host.ip}:${e.in}`, e.to))].join('\n')}`, note: d.kind === 'own' ? 'The entry with three dashes is static NAT: a fixed pair of addresses, for all ports.' : d.kind === 'door' ? 'The first entry is a port forwarding rule. Someone configured it, and it is always there.' : 'All entries were created when a device inside started a connection.' }] },
      { title: 'The devices', body: [{ table: { cols: ['Name', 'Inside address'], rows: [...d.pcs, d.srv].map(p => [p.name, p.ip]), mono: [1] } }] },
    ],
    form: d => [
      'Four new connections leave the building, one after the other.',
      ...(d.kind === 'own' ? [] : [{ key: 'addr', label: 'Which source address do all four have outside?', pick: [d.fresh[0].host.ip, d.s.pub, d.fresh[0].to.split(':')[0]] }]),
      { grid: { cols: ['From inside', 'To', ...(d.kind === 'own' ? ['Source address outside'] : []), 'Source port outside'], rows: d.fresh.map((e, i) => [`${e.host.name}, port ${e.in}`, e.to, ...(d.kind === 'own' ? [{ key: `addr-${i}`, label: `Source address of ${e.host.name} outside`, pick: [d.s.pub, d.s.own, e.host.ip] }] : []), { key: `port-${i}`, label: `Source port of ${e.host.name} outside`, type: 'number', hint: 'port' }]) } },
      'A little later, these packets arrive from the internet.',
      { grid: { cols: ['From', 'To', 'Who receives it'], rows: d.arrivals.map((p, i) => [p.from, p.to, { key: `who-${i}`, label: `Who receives the packet to ${p.to}`, pick: [...d.pcs.map(x => x.name), d.srv.name, NOBODY] }]) } },
    ],
    key: d => ({ ...(d.kind === 'own' ? Object.fromEntries(d.fresh.map((e, i) => [`addr-${i}`, e.addr])) : { addr: d.s.pub }), ...Object.fromEntries(d.fresh.map((e, i) => [`port-${i}`, String(e.out)])), ...Object.fromEntries(d.arrivals.map((p, i) => [`who-${i}`, p.who])) }),
    why: d => ({
      addr: `The router replaces each private address with its own public address, ${d.s.pub}. The port is all that tells the four apart.`,
      ...Object.fromEntries(d.fresh.flatMap((e, i) => [
        [`addr-${i}`, e.addr === d.s.own ? `${e.host.name} has a public address of its own, ${d.s.own}. Static NAT works in both directions.` : `Every device without a public address of its own leaves with ${d.s.pub}. A private address would get no reply.`],
        [`port-${i}`, e.addr === d.s.own ? 'No other device uses this address, so the port is free and stays as it is.' : e.why === 'free' ? `${e.in} is still free on ${d.s.pub}, so it stays.` : `${e.why} already uses ${e.in}. The lowest free port from 1024 up is ${e.out}.`],
      ])),
      ...Object.fromEntries(d.arrivals.map((p, i) => [`who-${i}`, p.who === NOBODY ? 'No entry has this port. No device inside requested the packet, so the router does not know where to forward it.' : p.open ? `${d.kind === 'own' ? 'The static NAT entry' : 'The port forwarding rule'} leads to ${d.srv.name}, even if nobody inside has sent anything first.` : `The entry with ${p.to} outside has ${p.e.host.ip}:${p.e.in} inside. That is ${p.who}.`])),
    }),
  },

  {
    id: 'two-routers', title: 'The second site is cut off', on: ['static', 'prefix'], minutes: 10, exam: true, console: ['R1', 'R2', 'PC-A', 'PC-B'],
    make(rng) {
      const [a, b] = rng.some([12, 14, 21, 25, 32, 36, 48, 53], 2), third = rng.pick([20, 30, 40, 50]), n = rng.int(17, 30);
      return { kind: rng.pick(Object.keys(FAULTS)), names: rng.pick(PAIRS), a: `10.${a}.10`, b: `10.${b}.${third}`, typo: `10.${b}.${third / 10}`, pca: rng.int(20, 90), pcb: rng.int(140, 220), link: `172.${n}.9`, r1: `172.${n}.9.1`, r2: `172.${n}.9.2`, r3: `172.${n}.9.6`, far: `172.${n}.9.${rng.pick([9, 10, 11, 17])}`, srv: `10.${rng.int(60, 90)}.5.10` };
    },
    net: d => {
      const f = FAULTS[d.kind](d), real = (list, hop) => list.map(r => (r === 'def' ? ['0.0.0.0/0', hop] : r));
      return lab({
        R1: { router: { 'Gi0/0': { ip: `${d.a}.1/24`, desc: d.names[0] }, 'Gi0/1': { ip: `${d.r1}/30`, desc: 'to R2' }, 'Gi0/2': { ip: `${d.link}.5/30`, desc: 'to R3, data center' } }, routes: [['0.0.0.0/0', d.r3], ...f.r1] },
        R2: { router: { 'Gi0/0': { ip: `${d.b}.1/24`, desc: d.names[1] }, 'Gi0/1': { ip: `${d.r2}/30`, desc: 'to R1' } }, routes: real(f.r2, d.r1) },
        R3: { router: { 'Gi0/0': `${d.srv.replace(/\d+$/, '1')}/24`, 'Gi0/2': `${d.r3}/30` }, routes: [[`${d.a}.0/24`, `${d.link}.5`], [`${d.b}.0/24`, `${d.link}.5`]] },
        'PC-A': { pc: 'windows', ip: `${d.a}.${d.pca}/24`, gw: `${d.a}.1` }, 'PC-B': { pc: 'windows', ip: `${d.b}.${d.pcb}/24`, gw: `${d.b}.1` },
        SRV: { pc: 'linux', ip: `${d.srv}/24`, gw: d.srv.replace(/\d+$/, '1'), listen: ['tcp/443'] },
      }, ['PC-A - R1 Gi0/0', 'PC-B - R2 Gi0/0', 'R1 Gi0/1 - R2 Gi0/1', 'R1 Gi0/2 - R3 Gi0/2', 'SRV - R3 Gi0/0']);
    },
    brief: d => [`${d.kind === 'newsite' ? `The ${d.names[1]} got its link to the ${d.names[0]} yesterday.` : `A link connects the ${d.names[0]} and the ${d.names[1]}.`} The ${d.names[2]} is in the data center behind R3. ${d.kind === 'onlyA' ? 'PC-A and PC-B can reach each other, and PC-A can reach the server. PC-B is unable to reach the server.' : 'PC-A can reach the server, but not PC-B. PC-B can reach neither PC-A nor the server.'}`, 'Find the cause and fix it. R3 belongs to the data center and is configured correctly. The addresses of all interfaces and PCs are correct, too. Look at the routes on R1 and R2 **before** you change anything, and answer the question at the end.'],
    shows: d => ({ svg: drawing(d), cap: 'Consoles for R1, R2 and both PCs are below.' }),
    form: () => [{ key: 'cause', label: 'What was wrong at the start?', pick: Object.values(CAUSE) }],
    key: d => ({ cause: CAUSE[FAULTS[d.kind](d).cause] }),
    why: d => ({ cause: SEEN[FAULTS[d.kind](d).cause](d) }),
    tasks: d => {
      const f = FAULTS[d.kind](d), how = Object.entries(f.fix).map(([r, l]) => `On ${r}: ${l.map(c => `\`${c}\``).join(', then ')}.`).join(' '), clean = !f.wrong;
      return [
        { key: 'ab', keep: !!f.works, text: 'PC-A and PC-B reach each other.', check: e => reach(e, 'PC-A', `${d.b}.${d.pcb}`) && reach(e, 'PC-B', `${d.a}.${d.pca}`), why: f.works ? 'This worked before, because R2 has a route to the first site. It must still work.' : how },
        { key: 'bs', text: 'PC-B reaches the server.', check: e => reach(e, 'PC-B', d.srv), why: `R2 needs a route to the server, and R1 needs a route back to PC-B. ${how}` },
        { key: 'as', keep: true, text: 'PC-A still reaches the server.', check: e => reach(e, 'PC-A', d.srv), why: `R1 needs its default route to ${d.r3} for that.` },
        { key: 'clean', keep: clean, text: 'No static route on R1 or R2 is incorrect or left over.', check: e => ['R1', 'R2'].every(r => e.s.devices[r].routes.every((x, i, all) => sound(d, r, x, all))), why: `A second route does not replace the first one. An incorrect or useless one stays until you remove it with \`no ip route\`. ${how}` },
      ];
    },
    solve: d => Object.entries(FAULTS[d.kind](d).fix).map(([r, l]) => [r, 'enable', 'configure terminal', ...l, 'end']),
  },
];
