// Practicals for objective 1.8. Golden and running configuration are printed by the same function, so they can only differ
// where something was really changed.

const range = n => Array.from({ length: n }, (_, i) => i);
const list = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

// ------------------------------------------------------------------ the switch and its file
const SITES = [
  { at: 'the tram depot', sw: 'DEPOT-SW', rtr: 'DEPOT-RTR', other: 'YARD-SW', net: '10.20.10', vlans: [[10, 'OFFICE'], [20, 'WORKSHOP'], [40, 'CAMERAS']], ports: ['Ticket office', 'Lift control'] },
  { at: 'the library', sw: 'LIBRARY-SW', rtr: 'LIBRARY-RTR', other: 'ARCHIVE-SW', net: '10.30.10', vlans: [[10, 'STAFF'], [30, 'READERS'], [60, 'DOORS']], ports: ['Front desk', 'Return box'] },
  { at: 'the harbor', sw: 'GATE-SW', rtr: 'HARBOR-RTR', other: 'QUAY-SW', net: '10.60.10', vlans: [[10, 'OFFICE'], [25, 'SCALES'], [70, 'CAMERAS']], ports: ['Customs desk', 'Truck scale'] },
  { at: 'the waterworks', sw: 'PUMP-SW', rtr: 'WATER-RTR', other: 'TOWER-SW', net: '10.80.10', vlans: [[10, 'OFFICE'], [35, 'LAB'], [90, 'SENSORS']], ports: ['Laboratory PC', 'Level display'] },
];
const NEW = [[50, 'VOICE'], [55, 'PRINTERS'], [57, 'GUESTS']];

/** The configuration as the switch prints it. `c` holds every value that can change. */
const print = c => [
  `hostname ${c.sw}`, '!', ...c.vlans.flatMap(([n, name]) => [`vlan ${n}`, ` name ${name}`, '!']),
  'interface GigabitEthernet0/1', ` description ${c.rtr}`, ` switchport trunk allowed vlan ${c.trunk.join(',')}`, ' switchport mode trunk', '!',
  'interface GigabitEthernet0/5', ` description ${c.ports[0]}`, ` switchport access vlan ${c.v5}`, ' switchport mode access', ' spanning-tree portfast', ' spanning-tree bpduguard enable', '!',
  'interface GigabitEthernet0/6', ` description ${c.ports[1]}`, ` switchport access vlan ${c.v6}`, ' switchport mode access', ' spanning-tree portfast', ...(c.guard ? [' spanning-tree bpduguard enable'] : []), '!',
  'interface GigabitEthernet0/7', ' description free', ...(c.v7 ? [` switchport access vlan ${c.v7}`] : []), ' switchport mode access', ...(c.v7 ? [] : [' shutdown']), '!',
  `logging host ${c.log}`, '!', 'line vty 0 4', ' login local', ` transport input ${c.input}`, '!', `ntp server ${c.ntp}`, '!', 'end',
].join('\n');

/** The parts of the configuration. to: the changed value; says: the change as the log words it; now: what one sees; rival: another change of the same line. */
const PARTS = {
  vlans: { name: 'The list of VLANs', to: g => ({ vlans: [...g.vlans, g.extra].sort((a, b) => a[0] - b[0]) }), says: g => `new VLAN ${g.extra[0]} ${g.extra[1]}`, now: g => `VLAN ${g.extra[0]} ${g.extra[1]} was added`, rival: g => `new VLAN ${g.extra[0]} with the name RESERVE` },
  trunk: { name: 'Gi0/1, to the router', to: g => ({ trunk: g.v }), says: g => `Gi0/1: allow VLAN ${g.v[2]} as well`, now: g => `VLAN ${g.v[2]} is allowed on the trunk to the router`, rival: g => `Gi0/1: allow VLAN ${g.v[0]} only` },
  p5: { name: 'Gi0/5', to: g => ({ v5: g.v[1] }), says: g => `Gi0/5: from VLAN ${g.v[0]} to VLAN ${g.v[1]}`, now: g => `the port is in VLAN ${g.v[1]} instead of ${g.v[0]}`, rival: g => `Gi0/5: from VLAN ${g.v[0]} to VLAN ${g.v[2]}` },
  p6: { name: 'Gi0/6', to: () => ({ guard: false }), says: () => 'Gi0/6: BPDU guard off', now: () => 'the BPDU guard line is missing' },
  p7: { name: 'Gi0/7', to: g => ({ v7: g.v[2] }), says: g => `Gi0/7: enable in VLAN ${g.v[2]}`, now: g => `the port is enabled, in VLAN ${g.v[2]}`, rival: g => `Gi0/7: enable in VLAN ${g.v[0]}` },
  log: { name: 'The syslog server', to: g => ({ log: `${g.net}.19` }), says: g => `syslog server ${g.net}.19`, now: g => `it is ${g.net}.19 and not ${g.log}`, rival: g => `syslog server ${g.net}.29` },
  vty: { name: 'Remote login', to: () => ({ input: 'telnet ssh' }), says: () => 'remote login: allow Telnet', now: () => 'Telnet is allowed as well as SSH' },
  ntp: { name: 'The NTP server', to: g => ({ ntp: `${g.net}.12` }), says: g => `NTP server ${g.net}.12`, now: g => `it is ${g.net}.12 and not ${g.ntp}`, rival: g => `NTP server ${g.net}.15` },
};
const KEYS = Object.keys(PARTS);
const LASTING = ['vlans', 'trunk', 'p5', 'p7', 'log', 'ntp'], PASSING = ['p6', 'p7', 'vty', 'trunk'];
const SAME = 'no difference', BACK = 'restore the golden lines';

function switchState(rng) {
  const site = rng.pick(SITES), v = site.vlans.map(x => x[0]);
  const golden = { ...site, v, extra: rng.pick(NEW), trunk: v.slice(0, 2), v5: v[0], v6: v[1], v7: 0, guard: true, log: `${site.net}.9`, ntp: `${site.net}.10`, input: 'ssh' };
  // what happened to each part
  const fate = {};
  const draw = (pool, n, f) => rng.some(pool.filter(k => !fate[k]), n).forEach(k => { fate[k] = f; });
  draw(LASTING, 2, 'approved');
  draw(PASSING, 1, 'expired');
  draw(KEYS, 1, 'rejected');
  draw(['p5', 'log', 'ntp', 'vlans', 'trunk'], 1, 'elsewhere');
  if (rng.chance(0.5)) draw(KEYS, 1, 'silent');
  draw(LASTING, 1, 'planned');
  KEYS.forEach(k => { fate[k] ??= 'same'; });
  const running = Object.assign({ ...golden }, ...KEYS.filter(k => !['same', 'planned'].includes(fate[k])).map(k => PARTS[k].to(golden)));

  let no = rng.int(104, 180);
  const day = { done: rng.int(6, 11), there: rng.int(6, 12), until: rng.int(13, 16), planned: rng.int(24, 29) };
  const log = rng.shuffle(KEYS.filter(k => !['same', 'silent'].includes(fate[k]))).map(k => {
    no += rng.int(1, 4);
    const said = { approved: `approved, done Oct ${day.done + (no % 3)}`, elsewhere: `approved, done Oct ${day.there}`, expired: `approved until Oct ${day.until}, then roll back`, planned: `approved, scheduled for Oct ${day.planned}`, rejected: 'rejected' }[fate[k]];
    return { k, no, said, sw: fate[k] === 'elsewhere' ? site.other : site.sw, text: PARTS[k].says(golden) };
  });

  // open branches of three colleagues; at most one changes a line that you change as well
  const mine = KEYS.filter(k => fate[k] === 'approved'), clash = rng.chance(0.75) ? rng.pick(mine) : null;
  const apart = rng.pick(KEYS.filter(k => PARTS[k].rival && !mine.includes(k)));
  const harmless = rng.some([`VLAN ${v[0]}: new name`, 'Gi0/6: new description', 'a login banner'], clash ? 1 : 2);
  const who = rng.some(['ana', 'jon', 'mira', 'tarek', 'lena', 'sven'], 3);
  const branches = rng.shuffle([...(clash ? [{ k: clash, text: PARTS[clash].rival(golden) }] : []), { k: apart, text: PARTS[apart].rival(golden) }, ...harmless.map(text => ({ k: null, text }))])
    .map((b, i) => ({ ...b, name: `${who[i]}/change-${rng.int(2, 9)}` }));
  return { site, golden, running, fate, log, branches, clash };
}

const goldenWhy = (d, k) => {
  const f = d.fate[k], e = d.log.find(x => x.k === k), now = PARTS[k].now(d.golden), cap = now[0].toUpperCase() + now.slice(1);
  return {
    same: 'Both configurations are identical here.', planned: `Both configurations are identical here. Change ${e?.no} is approved, but nobody has made it yet.`,
    approved: `${cap}. Change ${e?.no} is approved and done, so it stays. It has to go into the golden configuration, or the next run removes it.`,
    expired: `${cap}. Change ${e?.no} allowed that only until ${/until (Oct \d+)/.exec(e?.said || '')?.[1]}, and today is Oct 20.`,
    rejected: `${cap}. Change ${e?.no} requested this and was rejected.`, elsewhere: `${cap}. Change ${e?.no} applies to ${d.site.other}, not to this switch.`,
    silent: `${cap}. Nothing in the change log explains it.`,
  }[f];
};

const configDrift = {
  id: 'config-drift', title: 'What has drifted?', on: ['drift', 'iac', 'conflict'], minutes: 12, exam: true,
  make: switchState,
  brief: d => [
    `The switches at ${d.site.at} are configured from files in a repository. Today, Oct 20, the nightly compliance check reports that **${d.site.sw}** no longer matches its file, the golden configuration.`,
    'Compare the two configurations part by part. Is there a difference? If so, use the change log to decide whether it stays or goes.',
  ],
  shows: d => [
    { title: `Golden configuration of ${d.site.sw}, from the repository`, body: [{ term: print(d.golden) }] },
    { title: `Running configuration of ${d.site.sw}, from last night`, body: [{ term: print(d.running) }] },
    { title: 'Change log', body: [{ table: { cols: ['No.', 'Switch', 'Change', 'Decision'], rows: d.log.map(e => [String(e.no), e.sw, e.text, e.said]) } }] },
    { title: 'Open branches of the golden configuration', body: [{ table: { cols: ['Branch', 'What it changes'], rows: d.branches.map(b => [b.name, b.text]) } }] },
  ],
  form: d => [
    { grid: { cols: ['Part', 'What do you do?'], rows: KEYS.map(k => [PARTS[k].name, { key: k, pick: [SAME, BACK, ...d.log.map(e => `keep it, change ${e.no}`)] }]) } },
    { key: 'lost', label: 'Suppose the golden configuration is pushed to the switch right now, unchanged. Which of the changes that should stay would be lost?', many: d.log.map(e => `change ${e.no}`) },
    { key: 'clash', label: 'You add these changes to the golden configuration in a branch of your own. Which open branch causes a merge conflict?', pick: [...d.branches.map(b => b.name), 'none of them'] },
  ],
  key: d => ({
    ...Object.fromEntries(KEYS.map(k => [k, ({ same: SAME, planned: SAME, approved: `keep it, change ${d.log.find(e => e.k === k)?.no}` })[d.fate[k]] || BACK])),
    lost: d.log.filter(e => d.fate[e.k] === 'approved').map(e => `change ${e.no}`), clash: d.clash ? d.branches.find(b => b.k === d.clash).name : 'none of them',
  }),
  why: d => ({
    ...Object.fromEntries(KEYS.map(k => [k, goldenWhy(d, k)])),
    lost: `${list(d.log.filter(e => d.fate[e.k] === 'approved').map(e => `Change ${e.no}`)).replace(/and Change/, 'and change')} are approved and on the switch, but not yet in the file. The file always wins.`,
    clash: d.clash ? `This branch changes the same line as you do, but in a different way. Somebody has to decide. The other branches change other places, and those merge without help.` : 'No branch touches a line that you change. Changes in different places merge without help.',
  }),
};

// ------------------------------------------------------------------ four places on the way to IPv6
const DUAL = 'dual stack', TUNNEL = 'tunneling', NAT64 = 'NAT64 with DNS64';
const PLACES = {
  [DUAL]: [
    ['The library', 'All devices, all switches and the ISP support IPv4 and IPv6. The readers open websites of both kinds.', 'The devices and the ISP support both, and both are needed.'],
    ['The harbor office', 'One partner can be reached over IPv6 only, the legacy truck scale over IPv4 only. The PCs, the switches and the ISP support both.', 'The PCs talk to the one over IPv6 and to the other over IPv4. They support both, so nothing has to be translated.'],
    ['The ticket shop', 'Some customers use IPv4, others IPv6. The web server and its ISP support both.', 'With an address of each kind, the server can answer everybody over the protocol they use.'],
  ],
  [TUNNEL]: [
    ['The waterworks', 'Two laboratories are IPv6-only and have to reach each other. The provider between them forwards IPv4 only.', 'Both ends use IPv6. Only the network between them does not, so the IPv6 packets travel inside IPv4.'],
    ['The tram depot', 'It tests IPv6 at two stops. The legacy ring between them forwards IPv4 only and stays until next year.', 'Both stops use IPv6. Only the ring does not, so it carries the IPv6 packets encapsulated in IPv4.'],
    ['The weather station', 'The station and its server at the university are in IPv6-only networks. The provider between them forwards IPv4 only.', 'The station and the server use the same protocol. The edge routers encapsulate their packets in IPv4 to get them across.'],
  ],
  [NAT64]: [
    ['The new hospital wing', 'It is IPv6-only by design. Its PCs have to open the website of a supplier that has only an IPv4 address.', 'The PCs are IPv6-only and the website is IPv4-only. Something has to translate.'],
    ['The river sensors', 'The new sensors are IPv6-only. They report, by name, to a legacy server that is IPv4-only.', 'The two ends use different protocols. A tunnel would deliver packets that the server cannot read.'],
    ['The city phones', 'The mobile carrier assigns them only IPv6 addresses. Many websites they open are IPv4-only.', 'The phones and the websites have no protocol in common, so a translator sits between them.'],
  ],
};
const hex = n => n.toString(16);
const pad = g => g.padStart(4, '0');
const trim = g => g.replace(/^0{1,3}/, '');
/** The shortest form: no zeros in front, and the longest row of zero groups as ::. The generator never makes two rows of equal length. */
function shortest(full) {
  const g = full.split(':').map(trim);
  let best = { s: 0, n: 0 };
  for (const s of range(8)) { let n = 0; while (s + n < 8 && g[s + n] === '0') n++; if (n > best.n) best = { s, n }; }
  return best.n < 2 ? g.join(':') : `${g.slice(0, best.s).join(':')}::${g.slice(best.s + best.n).join(':')}`;
}
const some = rng => rng.pick([rng.int(1, 9), 16 * rng.int(1, 9), rng.int(0x11, 0xff), 256 * rng.int(1, 15), rng.int(0x101, 0xfff)]);

function sites(rng) {
  const kinds = rng.shuffle([DUAL, TUNNEL, NAT64, rng.pick([DUAL, TUNNEL, NAT64])]);
  const pool = Object.fromEntries(Object.entries(PLACES).map(([k, v]) => [k, rng.shuffle(v)]));
  const places = kinds.map(kind => { const [name, text, because] = pool[kind].pop(); return { kind, name, text, because }; });
  // the router: a long row of zeros. The recorder: a short form with one single zero group
  const site = some(rng);
  const router = ['2001', '0db8', pad(hex(site)), ...(rng.chance(0.5) ? [pad(hex(some(rng)))] : ['0000']), '0000', '0000', '0000', pad(hex(some(rng)))].join(':');
  const recorder = ['2001', '0db8', pad(hex(some(rng))), '0000', pad(hex(some(rng))), '0000', '0000', pad(hex(some(rng)))].join(':');
  // who is in the same /64 as the gateway?
  const b = some(rng), n = 16 * rng.int(1, 9), near = `2001:db8:${hex(b)}:${hex(n)}`;
  const inside = [`${near}::${hex(rng.int(0x20, 0x9f))}`, `${near}:0:0:0:${hex(rng.int(0xa0, 0xff))}`, `${near}:${hex(rng.int(0x1000, 0xffff))}:${hex(rng.int(0x1000, 0xffff))}:${hex(rng.int(0x1000, 0xffff))}:${hex(rng.int(0x1000, 0xffff))}`];
  const outside = [`2001:db8:${hex(b)}:${hex(n / 16)}::${hex(rng.int(0x20, 0x9f))}`, `2001:db8:${hex(b)}:${hex(n * 16)}::${hex(rng.int(0x20, 0x9f))}`, `2001:db8:${hex(b)}::${hex(n)}:${hex(rng.int(0x20, 0x9f))}`, `2001:db8:${hex(b + 1)}:${hex(n)}::${hex(rng.int(0x20, 0x9f))}`];
  const some2 = rng.int(1, 2);
  const devices = rng.shuffle([...rng.some(inside, some2 + 1).map(ip => ({ ip, in: true })), ...rng.some(outside, 4 - some2).map(ip => ({ ip, in: false }))]).map((x, i) => ({ ...x, name: ['PC-1', 'PC-2', 'PRINTER', 'CAMERA', 'PANEL'][i] }));
  // four names; one has only an IPv4 address
  const v4 = [203, 0, 113, rng.int(17, 250)], made = `64:ff9b::${hex(v4[0] * 256 + v4[1])}:${hex(v4[2] * 256 + v4[3])}`;
  const hosts = rng.some(['supplier', 'customs', 'weather', 'archive', 'tickets', 'maps'], 4).map((h, i) => ({ name: `${h}.example.net`, ip: i ? `2001:db8:${hex(rng.int(0x100, 0xfff))}:${i}::${hex(rng.int(0x10, 0x99))}` : made, made: !i }));
  return { places, router, recorder, gate: `${near}::1/64`, near, devices, hosts: rng.shuffle(hosts), v4: v4.join('.') };
}

const v6Sites = {
  id: 'v6-sites', title: 'Four sites on the way to IPv6', on: ['v6', 'dual', 'tunnel', 'nat64'], minutes: 10, exam: true,
  make: sites,
  brief: () => [
    'The city is migrating to IPv6, and each site has its own problem. For each of the four, choose the method that solves it. No site gets new devices or a new provider.',
    'Then answer the questions about the address list. In these networks every prefix is /64.',
  ],
  shows: d => [
    { title: 'The four sites', body: [{ table: { cols: ['Site', 'What is known'], rows: d.places.map(p => [p.name, p.text]) } }] },
    { title: 'From the address list', body: [{ table: { cols: ['Device', 'Address'], mono: [1], rows: [['ROUTER', d.router], ['RECORDER', shortest(d.recorder)], ['GATEWAY', d.gate], ...d.devices.map(x => [x.name, x.ip])] } }] },
    { title: 'What the DNS server replies in an IPv6-only network', body: [{ term: d.hosts.map(h => `$ dig AAAA ${h.name} +short\n${h.ip}`).join('\n') }] },
  ],
  form: d => [
    { grid: { cols: ['Site', 'Method'], rows: d.places.map((p, i) => [p.name, { key: `way-${i}`, pick: [DUAL, TUNNEL, NAT64] }]) } },
    { key: 'both', label: 'Where does every device still need an IPv4 address of its own?', many: d.places.map(p => p.name) },
    { key: 'short', label: 'The address of ROUTER in its shortest form', hint: 'address', wide: true },
    { key: 'full', label: 'The address of RECORDER with all 32 digits', hint: 'eight groups of four', wide: true },
    { key: 'near', label: 'Which devices are on the same network as GATEWAY?', many: d.devices.map(x => x.name) },
    { key: 'made', label: 'One of the four names has only an IPv4 address, and DNS64 made an IPv6 address for it. Which name?', pick: d.hosts.map(h => h.name) },
  ],
  key: d => ({
    ...Object.fromEntries(d.places.map((p, i) => [`way-${i}`, p.kind])), both: d.places.filter(p => p.kind === DUAL).map(p => p.name),
    short: shortest(d.router), full: [d.recorder, d.recorder.replace(/:/g, '')], near: d.devices.filter(x => x.in).map(x => x.name), made: d.hosts.find(h => h.made).name,
  }),
  why: d => ({
    ...Object.fromEntries(d.places.map((p, i) => [`way-${i}`, p.because])),
    both: 'Dual stack means both addresses on every device. It is the simplest method, but it saves no IPv4 addresses. At the other sites the devices get by with IPv6 alone.',
    short: `Without the leading zeros it is ${d.router.split(':').map(trim).join(':')}. The row of zero groups becomes ::.`,
    full: `${shortest(d.recorder)} shows ${shortest(d.recorder).split(':').filter(Boolean).length} groups. Eight are needed, so :: stands for ${8 - shortest(d.recorder).split(':').filter(Boolean).length}. Then every group is filled up to four digits with leading zeros.`,
    near: `With /64 the first four groups have to be the same: ${d.near}. A group is compared as a whole, so ${d.near.split(':')[3]} is neither ${hex(parseInt(d.near.split(':')[3], 16) / 16)} nor ${hex(parseInt(d.near.split(':')[3], 16) * 16)}. What comes after the fourth group is the interface ID of the device.`,
    made: `Its address begins with 64:ff9b::, the prefix for IPv4 addresses behind a translator. The last two groups are ${d.v4} in hexadecimal.`,
  }),
};

export default [configDrift, v6Sites];
