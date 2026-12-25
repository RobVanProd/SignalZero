// Practicals for objective 3.4
import { parseIp, fmtIp, inSubnet } from '../../engine/ipv4.js';
import { resolveName } from '../../engine/services.js';
import { buildHealthy, randomParams } from '../../content/challenges.js';
import { createSession, execute } from '../../cli/index.js';
import { reach } from '../lab.js';

const ip4 = a => ({ test: s => s.replace(/\/\d+$/, '') === fmtIp(a), show: fmtIp(a) });
const hex = n => n.toString(16).padStart(2, '0');

// ---- a scope for a new network -------------------------------------------------------------------------------------
const LEASES = ['30 minutes', '4 hours', '1 day', '8 days', '60 days'];
const LIMITS = [['one hour', 'two hours'], ['6 hours', '12 hours'], ['two days', 'three days'], ['10 days', 'two weeks'], ['three months', '100 days']]; // LIMITS[i] allows LEASES[i], but not the next one
const PLACES = [
  { n: 'swimming pool', tag: 'POOL', lease: 0, say: 'Guests stay for an hour or two, and new ones come all day.', hand: 'The turnstile', keep: ['PRINTER', 'ticket printer'], others: ['CASH-1', 'DISPLAY'] },
  { n: 'ferry terminal', tag: 'FERRY', lease: 0, say: 'People wait for their boat and are gone.', hand: 'The gate', keep: ['DISPLAY', 'departure board'], others: ['CASH-1', 'PRINTER'] },
  { n: 'library', tag: 'LIB', lease: 1, say: 'Readers bring laptops and stay for a few hours.', hand: 'The self-checkout machine', keep: ['PRINTER', 'printer'], others: ['DESK-1', 'DISPLAY'] },
  { n: 'building inspection', tag: 'INSP', lease: 2, say: 'Tablets come and go, and many are away for days.', hand: 'The plotter', keep: ['SCANNER', 'plan scanner'], others: ['DESK-1', 'PRINTER'] },
  { n: 'tax office', tag: 'TAX', lease: 3, say: 'The PCs stand on the same desks for months.', hand: 'The door controller', keep: ['PRINTER', 'printer'], others: ['DESK-1', 'DESK-2'] },
  { n: 'town hall', tag: 'HALL', lease: 4, phones: true, say: 'These are desk phones. They stay where they are for years.', hand: 'The intercom at the door', keep: ['ALARM', 'phone of the alarm desk'], others: ['LOBBY', 'MAYOR'] },
  { n: 'bus depot', tag: 'DEPOT', lease: 3, phones: true, say: 'These are desk phones. Now and then one is moved or replaced.', hand: 'The loudspeaker', keep: ['CONTROL', 'phone of the control room'], others: ['GATE', 'WORKSHOP'] },
];
const LOW = { 26: [10, 12, 15, 20], 25: [10, 20, 25, 30], 24: [20, 30, 40, 50], 23: [30, 50, 60, 100] };
const MANY = { 26: [30, 35, 40, 45], 25: [60, 75, 80, 100], 24: [100, 120, 150, 200], 23: [280, 300, 350, 400] };

const scope = {
  id: 'dhcp-scope', title: 'A DHCP scope for a new network', on: ['scope', 'excl', 'reserve', 'opts', 'lease', 'relay'], minutes: 10, exam: true,
  make(rng) {
    const p = rng.pick(PLACES), edge = rng.chance(0.6), len = rng.pick([23, 24, 24, 25, 25, 26]);
    const vlan = len === 23 ? 2 * rng.int(25, 49) : rng.int(50, 99);
    const net = parseIp(`10.${edge ? 42 : 43}.${vlan}.0`) + (len > 24 ? rng.int(0, 2 ** (len - 24) - 1) * 2 ** (32 - len) : 0), end = net + 2 ** (32 - len) - 1;
    const top = rng.chance(0.3), gw = top ? end - 1 : net + 1, lo = top ? net + 1 : net + 2, hi = top ? end - 2 : end - 1;
    const rule = rng.pick(['low', 'high', 'from']), n = rng.pick(rule === 'low' ? LOW[len] : MANY[len]);
    const first = rule === 'low' ? net + n + 1 : rule === 'high' ? hi - n + 1 : lo, last = rule === 'from' ? lo + n - 1 : hi;
    const keepLast = rng.chance(0.5), one = rng.chance(0.35), swap = rng.chance(0.5);
    const [a, b, c] = rng.some([12, 14, 40, 45, 53, 60, 67, 70], 3).sort((x, y) => x - y);
    const servers = one ? [['CORE-SRV', 10, 'DHCP and DNS']] : [['CORE-SRV', 10, swap ? 'DNS' : 'DHCP'], [swap ? 'LEASE-SRV' : 'NAME-SRV', a, swap ? 'DHCP' : 'DNS']];
    const dhcp = one ? 10 : swap ? a : 10, dns = one ? 10 : swap ? 10 : a;
    servers.push(['CLINIC-APP', 20, 'patient records'], ['PHONE-SRV', b, 'settings for IP phones'], ...(one ? [['TIME-SRV', c, 'time (NTP)']] : []));
    const base = rng.int(2, 9), names = rng.shuffle([p.keep[0], ...p.others]);
    const old = names.map((x, i) => ({ n: `${p.tag}-${x}`, mac: `02:42:1a:${hex(16 * base + i)}:${hex(rng.int(16, 250))}:${hex(rng.int(16, 250))}`, ip: `10.42.20.${100 + 7 * i + rng.int(1, 6)}` }));
    const ifs = [['EDGE-RTR', 'Gi0/0', '198.51.100.2/30'], ['EDGE-RTR', 'Gi0/1.10', '10.42.10.1/24'], ['EDGE-RTR', 'Gi0/3', '172.16.42.1/30'], ['BRANCH-RTR', 'Gi0/0', '172.16.42.2/30'], ['BRANCH-RTR', 'Gi0/2.10', '10.43.10.1/24']];
    ifs.splice(edge ? 2 : 5, 0, [edge ? 'EDGE-RTR' : 'BRANCH-RTR', `Gi0/${edge ? 1 : 2}.${vlan}`, `${fmtIp(gw)}/${len}`]);
    return { p, len, vlan, net, end, top, gw, rule, n, first, last, keepLast, keep: keepLast ? last : first, keepName: `${p.tag}-${p.keep[0]}`, hand: first + rng.int(4, last - first - 4), servers, dhcp: parseIp('10.42.10.0') + dhcp, dns: parseIp('10.42.10.0') + dns, tftp: parseIp('10.42.10.0') + b, one, old, ifs, own: edge ? 2 : 5, limit: rng.pick(LIMITS[p.lease]) };
  },
  brief: d => [`The ${d.p.phones ? `desk phones of the **${d.p.n}** get a network of their own` : `**${d.p.n}** gets a network of its own`}. The network exists, and the router has its address in it. But no device there gets an address yet.`, 'Fill in the form for the DHCP server and for the router. Everything you need stands in the request and in the three lists.'],
  shows: d => [
    { title: `Request: ${d.p.n}`, body: [{ ul: [
      `The network is \`${fmtIp(d.net)}/${d.len}\`, VLAN ${d.vlan}. The gateway has the **${d.top ? 'last' : 'first'}** usable address.`,
      d.rule === 'low' ? `The **${d.n} lowest** usable addresses stay out of the range${d.top ? '' : ', the gateway among them'}. The range takes everything above that can be lent.` : `The range has exactly **${d.n} addresses** and ${d.rule === 'high' ? 'ends as high' : 'starts as low'} as possible.`,
      `${d.p.hand} comes with the fixed address \`${fmtIp(d.hand)}\`. Nobody can change it.`,
      `The ${d.p.keep[1]}, ${d.keepName}, must always get the **${d.keepLast ? 'last' : 'first'}** address of the range.`,
      `${d.p.say} When a device has left, its address must be free again after **${d.limit}** at the latest. Within this limit take the longest lease, because every renewal is work for the server.`,
      ...(d.p.phones ? ['The phones load their settings from the server for IP phones.'] : []),
    ] }] },
    { title: 'Servers of the city, network 10.42.10.0/24', body: [{ table: { cols: ['Server', 'Address', 'Does'], rows: d.servers.map(([n, h, job]) => [n, `10.42.10.${h}`, job]) } }] },
    { title: 'Interfaces of the two routers', body: [{ table: { cols: ['Router', 'Interface', 'Address'], rows: d.ifs } }] },
    { title: 'These devices are in the old network until tonight', body: [{ table: { cols: ['Device', 'MAC address', 'Address today'], mono: [1, 2], rows: d.old.map(o => [o.n, o.mac, o.ip]) } }] },
  ],
  form: d => [
    { grid: { cols: ['', 'First address', 'Last address'], rows: [['Range', { key: 'first', type: 'text' }, { key: 'last', type: 'text' }]] } },
    { key: 'hand', label: 'Which address in the range must the server never lend?', type: 'text', hint: 'exclusion' },
    { grid: { cols: ['', 'MAC address', 'Address'], rows: [[`Reservation for ${d.keepName}`, { key: 'mac', type: 'text' }, { key: 'keep', type: 'text' }]] } },
    { grid: { cols: ['What the server tells', 'Option', 'Value'], rows: [
      ['the default gateway', { key: 'gw-no', type: 'number' }, { key: 'gw', type: 'text' }],
      ['the DNS server', { key: 'dns-no', type: 'number' }, { key: 'dns', type: 'text' }],
      ...(d.p.phones ? [['where the phones load their settings', { key: 'tftp-no', type: 'number' }, { key: 'tftp', type: 'text' }]] : []),
    ] } },
    { key: 'lease', label: 'Lease time', pick: LEASES },
    ...(d.p.phones ? [] : [{ key: 'count', label: 'To how many devices without a reservation can the server lend an address at the same time?', type: 'number' }]),
    { key: 'iface', label: 'Which interface has to pass on the requests of the new network?', pick: d.ifs.map(([r, i]) => `${r} ${i}`) },
    { key: 'helper', label: 'The line there begins with `ip helper-address`. Which address follows?', type: 'text' },
  ],
  key: d => ({
    first: ip4(d.first), last: ip4(d.last), hand: ip4(d.hand), keep: ip4(d.keep),
    mac: { test: s => s.replace(/[^0-9a-f]/g, '') === d.old.find(o => o.n === d.keepName).mac.replace(/:/g, ''), show: d.old.find(o => o.n === d.keepName).mac },
    'gw-no': '3', gw: ip4(d.gw), 'dns-no': '6', dns: ip4(d.dns),
    ...(d.p.phones ? { 'tftp-no': ['150', '66'], tftp: ip4(d.tftp) } : { count: String(d.last - d.first - 1) }),
    lease: LEASES[d.p.lease], iface: `${d.ifs[d.own][0]} ${d.ifs[d.own][1]}`, helper: ip4(d.dhcp),
  }),
  why: d => {
    const F = fmtIp(d.first), L = fmtIp(d.last), lent = d.top ? `${fmtIp(d.end)} is the broadcast address and ${fmtIp(d.gw)} the gateway. The one below is the last that can be lent.` : `${fmtIp(d.end)} is the broadcast address of the network. The one below is the last usable address.`;
    const size = d.last - d.first + 1, server = d.servers.find(s => /DHCP/.test(s[2]))[0];
    return {
      first: d.rule === 'low' ? `The ${d.n} lowest usable addresses are ${fmtIp(d.net + 1)} to ${fmtIp(d.net + d.n)}. The range starts right above.` : d.rule === 'high' ? `The range ends at ${L}. With both ends counted, ${d.n} addresses start ${d.n - 1} below that.` : d.top ? `${fmtIp(d.net)} is the network itself, so the first usable address is one above. Nobody has it yet.` : `The first usable address is ${fmtIp(d.gw)}, and it belongs to the gateway. The next one is the lowest that can be lent.`,
      last: d.rule === 'from' ? `The range starts at ${F}. With both ends counted, ${d.n} addresses end ${d.n - 1} above that.` : lent,
      hand: `${d.p.hand} keeps ${fmtIp(d.hand)} whatever the server does. If the server lends this address to somebody else, two devices have it and both are in trouble.`,
      mac: `It stands in the line of ${d.keepName}. The server recognizes a device by its MAC address, not by its name.`,
      keep: `The request says: the ${d.keepLast ? 'last' : 'first'} address of the range. The old address in the list belongs to the old network and is of no use in the new one.`,
      'gw-no': 'Option 3 carries the router, which is the default gateway.', gw: `The ${d.top ? 'last' : 'first'} usable address of the network. The interface list shows it too.`,
      'dns-no': 'Option 6 carries the DNS servers.', dns: `In the list of servers, ${d.servers.find(s => /DNS/.test(s[2]))[0]} does DNS.`,
      ...(d.p.phones ? { 'tftp-no': 'Option 150 lists addresses of servers with settings for phones. Option 66 names one server. Both are right here.', tftp: 'PHONE-SRV has the settings for IP phones.' } : { count: `From ${F} to ${L} there are ${size} addresses. The excluded one is never lent, and the reserved one waits for one device: ${size} minus 2.` }),
      lease: `If a device leaves right after a renewal, its address stays taken for one whole lease. ${LEASES[d.p.lease]} fits into ${d.limit}.${LEASES[d.p.lease + 1] ? ` ${LEASES[d.p.lease + 1]} does not.` : ''} Anything shorter only makes more renewals.`,
      iface: `The call of a new device is a broadcast. It arrives at the interface that is the gateway of this network, ${fmtIp(d.gw)}, and at no other. There it has to be passed on.`,
      helper: `The request has to go to the DHCP server, and that is ${server}.${d.one ? '' : ' The DNS server is another machine.'} The router sends it there directly, no longer as a broadcast.`,
    };
  },
};

// ---- the records of a small company --------------------------------------------------------------------------------
const FIRMS = [
  { dom: 'oakbakery.example', n: 'A bakery', app: ['order', 'order page'] }, { dom: 'riverboats.example', n: 'A boat rental', app: ['book', 'booking page'] }, { dom: 'saltcinema.example', n: 'A cinema', app: ['seats', 'page for reservations'] },
  { dom: 'northvets.example', n: 'An animal clinic', app: ['visit', 'page for appointments'] }, { dom: 'hillhotel.example', n: 'A hotel', app: ['rooms', 'booking page'] }, { dom: 'quietbikes.example', n: 'A bicycle shop', app: ['repair', 'repair page'] },
];
const TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'PTR'];
const WRONG = {
  target: 'The value names the wrong machine or page',
  name: 'The value is an address where a name must stand',
  dot: 'The dot at the end of a full name is missing',
  kind: 'This name must not have a record of this type',
  number: 'The number is wrong',
};
const SEEN = {
  web: 'The website does not open, or a wrong page opens',
  shop: 'The shop does not open, or a wrong page opens',
  in: 'Mail to the company does not arrive',
  out: 'Other mail servers refuse the mail of the company or call it spam',
  second: 'Mail to the company goes to the second mail server first',
  six: 'Only visitors with IPv6 have trouble with the website',
  load: 'The DNS server does not accept the zone file',
};
/** What can be wrong in today's zone. has: the extra record it needs; not: an extra record that would soften it. */
const SLIPS = [
  { k: 'web-old', w: 'target', s: 'web', at: 'www A', put: d => d.gone, why: d => `${d.gone} is no machine of the company anymore. The web server has ${d.web}.` },
  { k: 'mail-web', w: 'target', s: 'in', not: 'mx2', at: 'mail A', put: d => d.web, why: d => `${d.web} is the web server, and it takes no mail. The mail server has ${d.mail}.` },
  { k: 'mx-www', w: 'target', s: 'in', not: 'mx2', at: '@ MX', put: () => '10 www', why: () => 'www is the web server, and it takes no mail. The mail server is called mail.' },
  { k: 'mx-old', w: 'target', s: 'in', not: 'mx2', at: '@ MX', put: () => '10 mx.oldmail.example.', why: () => 'mx.oldmail.example is a server of somebody else. Mail for the company has to go to its own mail server.' },
  { k: 'apex', w: 'kind', s: 'load', at: '@ A', type: 'CNAME', put: () => 'www', why: () => 'A CNAME must be the only record of its name. The domain itself has NS and MX records, so it cannot be a CNAME. It needs an A record.' },
  { k: 'shop-dot', w: 'dot', s: 'shop', has: 'cname', at: 'shop CNAME', put: d => d.shop, why: d => `Without the dot the zone is added, and shop leads to ${d.shop}.${d.dom}. Nobody has that name.` },
  { k: 'shop-ip', w: 'name', s: 'shop', has: 'cname', at: 'shop CNAME', put: d => d.shopIp, why: d => `A CNAME leads to a name, never to an address. Even if the address is right today, it must say ${d.shop} with a dot at the end.` },
  { k: 'shop-www', w: 'target', s: 'shop', has: 'cname', at: 'shop CNAME', put: () => 'www', why: d => `shop leads to the own web server. The shop is a page of another company, ${d.shop}.` },
  { k: 'spf-old', w: 'target', s: 'out', has: 'txt', at: '@ TXT', put: d => `"v=spf1 ip4:${d.gone} -all"`, why: d => `The text allows ${d.gone} to send mail and nobody else. The mail server has ${d.mail}, so its mail looks forged.` },
  { k: 'six-old', w: 'target', s: 'six', has: 'aaaa', at: 'www AAAA', put: d => d.gone6, why: d => `The web server has ${d.web6}. Whoever comes over IPv4 uses the A record and notices nothing.` },
  { k: 'second-first', w: 'number', s: 'second', has: 'mx2', at: '@ MX 2', put: d => `${d.low} mail2`, why: d => `The lowest number is tried first. With ${d.low} the second mail server comes before the first one, which has 10.` },
];

const zone = {
  id: 'dns-zone', title: 'The records of a small company', on: ['a', 'aaaa', 'cname', 'mx', 'txt', 'ns', 'ptr', 'fwd', 'rev'], minutes: 10, exam: true,
  make(rng) {
    const f = rng.pick(FIRMS), net = rng.pick(['192.0.2', '198.51.100', '203.0.113']), six = `2001:db8:${rng.int(16, 255).toString(16)}::`;
    const [web, mail, ns, app, mail2, gone] = rng.some([5, 10, 18, 25, 31, 44, 53, 66, 70, 80, 90, 112, 120, 133, 150, 175, 188, 201, 220], 6).map(h => `${net}.${h}`);
    const extra = rng.some(['cname', 'txt', 'aaaa', 'mx2'], 2);
    const fits = SLIPS.filter(x => (!x.has || extra.includes(x.has)) && !extra.includes(x.not));
    const kind = rng.pick(['target', 'target', 'target', ...new Set(fits.map(x => x.w))]), slip = rng.pick(fits.filter(x => x.w === kind)); // every kind of slip comes up, not only wrong targets
    return { ...f, net, web, mail, ns, second: mail2, gone, app: f.app, appIp: app, web6: six + rng.pick(['80', '10', 'a', '1:5']), gone6: `${six}${rng.pick(['7', 'c', '2:9'])}`, shop: `${f.dom.split('.')[0]}.${rng.pick(['shoprow', 'webstalls', 'kioskhouse'])}.example`, shopIp: `${rng.pick(['192.0.2', '198.51.100', '203.0.113'].filter(x => x !== net))}.${rng.int(11, 240)}`, ns2: `ns${rng.int(3, 9)}.${rng.pick(['cablehill', 'northwire', 'baynet'])}.example`, extra, slip: slip.k, low: rng.pick([1, 5]), serial: 2026101500 + rng.int(1, 9), needs: rng.shuffle(['app', 'ns', 'ptr', ...['cname', 'txt', 'aaaa', 'mx2'].filter(x => !extra.includes(x))]) };
  },
  brief: d => [`${d.n} in Halden moves its domain **${d.dom}** to a new DNS server. The zone file of today is there, but it is not complete, and one line in it is wrong.`, 'Write the five records that are missing, each value letter for letter as it has to stand in the file. Then find the wrong line.'],
  shows: d => [
    { title: 'Machines of the company', body: [{ table: { cols: ['Name', 'Machine', 'Address'], rows: [['`www`', 'web server', d.web], ['`www`', 'web server, IPv6', d.web6], ['`mail`', 'mail server', d.mail], ['`mail2`', 'second mail server', d.second], ['`ns1`', 'DNS server', d.ns], ['no name yet', d.app[1], d.appIp]] } }] },
    { title: 'What the zone of today should do', body: [{ ul: [
      `\`www\` and the domain itself lead to the web server${d.extra.includes('aaaa') ? ', and `www` does so over IPv6 too' : ''}.`,
      d.extra.includes('mx2') ? 'Mail for the domain goes to the mail server. Only if that one does not answer, it goes to the second mail server.' : 'Mail for the domain goes to the mail server.',
      ...(d.extra.includes('cname') ? [`\`shop\` leads to \`${d.shop}\`. Another company runs that page, today at ${d.shopIp}.`] : []),
      ...(d.extra.includes('txt') ? ['Only the mail server may send mail for the domain.'] : []),
    ] }] },
    { title: 'What is still missing', body: [{ ul: d.needs.map(k => `**${NEED[k].n(d)}**: ${NEED[k].say(d)}`) }] },
    { title: 'The zone file of today', body: [{ term: [`$ORIGIN ${d.dom}.`, '$TTL 3600', `@      IN SOA    ns1 admin ( ${d.serial} 3600 900 604800 300 )`, ...linesOf(d).map(r => `${r.name.padEnd(7)}IN ${r.type.padEnd(7)}${r.value}`)].join('\n'), title: `ns1, /etc/bind/db.${d.dom.split('.')[0]}` }] },
  ],
  form: d => [
    { grid: { cols: ['Missing', 'Type', 'Value'], rows: d.needs.map(k => [NEED[k].n(d), { key: `${k}-type`, pick: TYPES }, { key: k, type: 'text', wide: true }]) } },
    { key: 'rev', label: `The company gets a reverse zone for all addresses that begin with ${d.net}. What is the name of this zone?`, type: 'text' },
    { key: 'line', label: 'Which line of the zone file is wrong?', pick: linesOf(d).map(r => `${r.name} ${r.type} ${r.value}`) },
    { key: 'slip', label: 'What is wrong with it?', pick: Object.values(WRONG) },
    { key: 'seen', label: 'What do people notice?', pick: Object.values(SEEN) },
  ],
  key: d => {
    const s = SLIPS.find(x => x.k === d.slip), bad = linesOf(d).find(r => r.bad);
    return { ...Object.fromEntries(d.needs.flatMap(k => [[`${k}-type`, NEED[k].type], [k, NEED[k].key(d)]])), rev: `${d.net.split('.').reverse().join('.')}.in-addr.arpa`, line: `${bad.name} ${bad.type} ${bad.value}`, slip: WRONG[s.w], seen: SEEN[s.s] };
  },
  why: d => {
    const s = SLIPS.find(x => x.k === d.slip), bad = linesOf(d).find(r => r.bad);
    return {
      ...Object.fromEntries(d.needs.flatMap(k => [[`${k}-type`, NEED[k].kind], [k, NEED[k].why(d)]])),
      rev: 'The three numbers of the network backwards, then in-addr.arpa. Names get more exact to the left, addresses to the right.',
      line: `It should be \`${bad.right}\`. Compare every line with the machines and with what the zone should do.`, slip: s.why(d),
      seen: { web: 'The name www is what people type for the website. Everything else still works.', shop: 'Only the name shop is touched. The other names still work.', in: 'Other mail servers read the MX record and then the address of that name. If one of the two is wrong, they knock at the wrong door.', out: 'Whoever receives mail from the company reads this text and compares the sender. Mail to the company does not need it.', second: 'The mail arrives, but at the wrong machine first. Lowest number first.', six: 'The AAAA record is for IPv6 only. Visitors with IPv4 use the A record.', load: 'BIND reports "CNAME and other data" and does not load the file. A server that already runs goes on with its old copy.' }[s.s],
    };
  },
};

/** The records of today's zone, with the slip in it. */
function linesOf(d) {
  const has = k => d.extra.includes(k);
  const rows = [
    ['@', 'NS', 'ns1'], ['@', 'MX', '10 mail'], ...(has('mx2') ? [['@', 'MX', '20 mail2', '@ MX 2']] : []), ...(has('txt') ? [['@', 'TXT', `"v=spf1 ip4:${d.mail} -all"`]] : []),
    ['@', 'A', d.web], ['ns1', 'A', d.ns], ['mail', 'A', d.mail], ['mail2', 'A', d.second], ['www', 'A', d.web], ...(has('aaaa') ? [['www', 'AAAA', d.web6]] : []), ...(has('cname') ? [['shop', 'CNAME', `${d.shop}.`]] : []),
  ].map(([name, type, value, at]) => ({ name, type, value, at: at || `${name} ${type}` }));
  const s = SLIPS.find(x => x.k === d.slip), row = rows.find(r => r.at === s.at);
  Object.assign(row, { bad: true, right: `${row.name} IN ${row.type} ${row.value}`, type: s.type || row.type, value: s.put(d) });
  return rows;
}

/** A full name in a zone file: the dot at its end is part of the answer. */
const full = name => ({ test: (s, all, typed) => typed.toLowerCase() === `${name}.`, show: `${name}.` });
const DOT = 'In a zone file a dot ends a full name. Without it the server puts the name of the zone behind it.';
const NEED = {
  app: { type: 'A', n: d => d.app[1][0].toUpperCase() + d.app[1].slice(1), say: d => `gets the name \`${d.app[0]}.${d.dom}\` and runs on its own server.`, key: d => d.appIp, kind: 'From a name to an IPv4 address: that is an A record.', why: d => `The server for the ${d.app[1]} has this address.` },
  aaaa: { type: 'AAAA', n: () => 'Website with IPv6', say: () => 'visitors who come over IPv6 have to reach `www` too.', key: d => d.web6, kind: 'From a name to an IPv6 address: that is an AAAA record.', why: () => 'The IPv6 address of the web server, from the list of machines.' },
  cname: { type: 'CNAME', n: () => 'Shop', say: d => `another company runs it as \`${d.shop}\` and changes its addresses without a word. \`shop.${d.dom}\` must lead there.`, key: d => full(d.shop), kind: 'From a name to another name: that is a CNAME. If their address changes, you have nothing to do.', why: () => `A CNAME leads to the name of the other company, never to an address. ${DOT}` },
  mx2: { type: 'MX', n: () => 'Second mail server', say: () => 'mail for the domain goes there if the mail server does not answer. Write the number and the name.', key: d => ({ test: (s, all, typed) => { const m = /^(\d+)\s+(\S+)$/.exec(typed.toLowerCase()); return !!m && Number(m[1]) > 10 && Number(m[1]) < 65536 && [`mail2.${d.dom}.`, 'mail2'].includes(m[2]); }, show: '20 mail2' }), kind: 'Where the mail of a domain goes stands in MX records.', why: () => 'The first mail server has the number 10, and the lowest number is tried first. So the second one needs any higher number. Its name is mail2, short and without a dot, or in full with one.' },
  txt: { type: 'TXT', n: () => 'Who may send mail', say: () => 'others want to check that only the mail server sends mail for the domain. The text begins with `v=spf1 ip4:`. Write only the address that follows.', key: d => ({ test: s => s.replace(/^"?(v=spf1 )?(ip4:)?|( ?-all)?"?$/g, '') === d.mail, show: d.mail }), kind: 'A text that other programs read: that is a TXT record. This one is an SPF entry.', why: () => 'The address of the mail server. It is the only one that may send.' },
  ns: { type: 'NS', n: () => 'Second DNS server', say: d => `\`${d.ns2}\`, a server of the provider, will answer for the domain too.`, key: d => full(d.ns2), kind: 'Which DNS servers answer for a zone stands in its NS records.', why: () => `An NS record leads to the name of the DNS server. ${DOT}` },
  ptr: { type: 'PTR', n: () => 'The way back', say: d => `other mail servers ask which name belongs to ${d.mail}.`, key: d => full(`mail.${d.dom}`), kind: 'From an address to a name: that is a PTR record. It stands in the reverse zone.', why: d => `${d.mail} is the mail server. In the reverse zone its name stands in full, with a dot at the end.` },
};

// ---- a client without an address, or with the wrong answer ----------------------------------------------------------
const CAUSE = {
  relay: 'The router does not pass on the requests of this network',
  aim: 'The router passes the requests on to a machine that is not the DHCP server',
  dhcp: 'The DHCP server does not run',
  dns: 'The DNS server does not run',
  zone: 'The DNS server still answers with an old copy of its zone',
  cache: 'The PC remembers an old answer',
};
const REACH = { one: 'Only this PC', net: 'Every device of this network that needs a new address', all: 'Every device in all networks that needs a new address', ask: 'Everybody who asks this DNS server' };
const OF = { relay: 'net', aim: 'net', dhcp: 'all', dns: 'ask', zone: 'ask', cache: 'one' };
const NAME = 'clinic.ops.example';
const addr = (d, role, host) => `10.${d.par.site}.${d.par.octets[role]}.${host}`;
const helpers = eng => Object.values(eng.s.devices['EDGE-RTR'].subifs);
const type = (eng, dev, ...cmds) => { const s = createSession(eng, dev); for (const c of cmds) execute(eng, s, c); };

const client = {
  id: 'lease-or-name', title: 'No address, or the wrong one', on: ['relay', 'scope', 'a', 'recur', 'auth'], minutes: 10, exam: true, console: ['STAFF-LAPTOP', 'NURSE-STATION', 'EDGE-RTR', 'CORE-SRV'],
  make(rng) {
    const cause = rng.pick(Object.keys(CAUSE)), par = randomParams(rng.next);
    return { cause, par, who: ['relay', 'aim'].includes(cause) ? 'STAFF-LAPTOP' : rng.pick(['STAFF-LAPTOP', 'NURSE-STATION']), aim: rng.pick([20, 30]) };
  },
  net(d) {
    const eng = buildHealthy(d.par), D = eng.s.devices, srv = D['CORE-SRV'], dhcp = parseIp(addr(d, 'clinic', 10)), old = parseIp(addr(d, 'clinic', 99));
    const staff = helpers(eng).find(x => x.description === 'STAFF');
    if (d.cause === 'relay') staff.helpers = [];
    if (d.cause === 'aim') staff.helpers = [dhcp - 10 + d.aim];
    if (d.cause === 'dhcp') type(eng, 'CORE-SRV', 'systemctl stop isc-dhcp-server');
    if (d.cause === 'dns') type(eng, 'CORE-SRV', 'systemctl stop named');
    if (d.cause === 'zone') { // the file on disk is right, the copy in memory is older
      const z = srv.services.named.loaded['ops.example'];
      z.records.find(r => r.name === NAME).addr = old;
      z.records.find(r => r.type === 'SOA').serial = z.serial -= 1;
      z.source = 'the file as it was before';
    }
    for (const h of ['STAFF-LAPTOP', 'NURSE-STATION']) D[h].dnsCache = {};
    if (['relay', 'aim', 'dhcp'].includes(d.cause)) { D[d.who].lease = null; type(eng, d.who, 'ipconfig /renew'); }
    if (d.cause === 'zone') resolveName(eng, D[d.who], NAME, { useCache: true });
    if (d.cause === 'cache') D[d.who].dnsCache[NAME] = { addr: old, expires: eng.s.t + 80000, ttl: 86400 };
    return eng;
  },
  brief: d => [`The person at **${d.who}** calls: "${['relay', 'aim', 'dhcp'].includes(d.cause) ? 'My PC was off for two weeks, and now nothing works anymore.' : 'The page with the patient records does not open anymore.'}"`, 'Find the cause and repair it. The PC may need a command of its own afterwards, before it notices.'],
  shows: d => [{ title: 'Network plan', body: [{ table: { cols: ['Network', 'Addresses', 'Gateway: EDGE-RTR', 'PC with a console'], rows: [['Clinic', `${addr(d, 'clinic', 0)}/24`, addr(d, 'clinic', 1), 'NURSE-STATION'], ['Staff', `${addr(d, 'staff', 0)}/24`, addr(d, 'staff', 1), 'STAFF-LAPTOP']] } }, { ul: [`CORE-SRV, \`${addr(d, 'clinic', 10)}\`, is the DHCP server of all networks (service \`isc-dhcp-server\`) and the DNS server (service \`named\`).`, `The patient records run on \`${addr(d, 'clinic', 20)}\`. Their name is \`${NAME}\`.`] }] }],
  tasks: d => {
    const role = d.who === 'STAFF-LAPTOP' ? 'staff' : 'clinic', noLease = ['relay', 'aim', 'dhcp'].includes(d.cause), app = parseIp(addr(d, 'clinic', 20));
    return [
      { key: 'lease', keep: !noLease, text: `${d.who} has an address in ${addr(d, role, 0)}/24.`, check: e => { const l = e.s.devices[d.who].lease; return !!l && inSubnet(l.addr, parseIp(addr(d, role, 0)), 24); }, why: noLease ? `First repair the cause, then \`ipconfig /renew\` on ${d.who}. An address that begins with 169.254 means that no DHCP server answered.` : 'The address was fine from the start. The trouble was in the name.' },
      { key: 'name', text: `On ${d.who} the name ${NAME} leads to ${addr(d, 'clinic', 20)}.`, check: e => { const r = resolveName(e, e.s.devices[d.who], NAME, { useCache: true, record: false }); return r.ok && r.addrs.every(a => a === app); }, why: { zone: 'In the file the record is right, but the server had not read it again. `rndc reload` loads it, and `ipconfig /flushdns` makes the PC ask again.', cache: '`nslookup` asks the server and gets the right address. `ping` uses the memory of the PC and gets the old one. `ipconfig /flushdns` empties that memory.', dns: '`systemctl start named` on CORE-SRV starts the DNS server.' }[d.cause] || 'With the address the PC also learns its DNS server.' },
      { key: 'open', text: `${d.who} reaches the patient records by name.`, check: e => { const r = resolveName(e, e.s.devices[d.who], NAME, { useCache: true, record: false }); return r.ok && r.addr === app && reach(e, d.who, app, 'tcp', 443); }, why: 'This is what the caller needs. Always end with the test from the desk of the person who called.' },
      { key: 'rest', keep: true, text: 'The router still passes on the requests of the other networks.', check: e => helpers(e).filter(x => ['GUEST', 'CAMERAS'].includes(x.description)).every(x => x.helpers.includes(parseIp(addr(d, 'clinic', 10)))), why: 'Every network has its own line on the router. Touch only the one that is wrong.' },
    ];
  },
  form: () => [
    { key: 'cause', label: 'What was the cause?', pick: Object.values(CAUSE) },
    { key: 'reach', label: 'Who else had the same trouble, or would have had it soon?', pick: Object.values(REACH) },
  ],
  key: d => ({ cause: CAUSE[d.cause], reach: REACH[OF[d.cause]] }),
  why: d => ({
    cause: {
      relay: 'On EDGE-RTR the interface of the staff network has no `ip helper-address`. NURSE-STATION sits in the network of the server and needs no relay, so it still gets an address.',
      aim: `On EDGE-RTR the interface of the staff network has \`ip helper-address ${addr(d, 'clinic', d.aim)}\`. That machine is no DHCP server, so nobody answers.`,
      dhcp: '`systemctl status isc-dhcp-server` on CORE-SRV says inactive. PCs that still have an address go on until their lease ends.',
      dns: '`nslookup` gets no answer, but `ping` with the address works. `systemctl status named` says inactive.',
      zone: `The file has ${addr(d, 'clinic', 20)}, but the server answers ${addr(d, 'clinic', 99)}. Somebody has changed the file and forgotten \`rndc reload\`.`,
      cache: `The DNS server answers ${addr(d, 'clinic', 20)}, and yet the PC goes to ${addr(d, 'clinic', 99)}. \`ipconfig /displaydns\` shows the old entry.`,
    }[d.cause],
    reach: { relay: 'The line belongs to the staff network. A device that has an address renews it directly at the server and notices nothing. One without an address has to call, and the call ends at the router.', aim: 'The line belongs to the staff network. A device that has an address renews it directly at the server and notices nothing. One without an address has to call, and the call goes to the wrong machine.', dhcp: 'All networks use this one server. It strikes first where a device has no address yet.', dns: 'Nobody gets an answer from it anymore.', zone: 'The wrong answer comes from the server, so everybody gets it.', cache: 'The memory belongs to this one PC. Others who ask now get the right address.' }[d.cause],
  }),
  solve: d => {
    const vlan = d.par.vlans.staff, dhcp = addr(d, 'clinic', 10), fix = ['EDGE-RTR', 'enable', 'configure terminal', `interface Gi0/1.${vlan}`];
    return {
      relay: [[...fix, `ip helper-address ${dhcp}`, 'end'], [d.who, 'ipconfig /renew']],
      aim: [[...fix, `no ip helper-address ${addr(d, 'clinic', d.aim)}`, `ip helper-address ${dhcp}`, 'end'], [d.who, 'ipconfig /renew']],
      dhcp: [['CORE-SRV', 'systemctl start isc-dhcp-server'], [d.who, 'ipconfig /renew']],
      dns: [['CORE-SRV', 'systemctl start named']],
      zone: [['CORE-SRV', 'rndc reload'], [d.who, 'ipconfig /flushdns']],
      cache: [[d.who, 'ipconfig /flushdns']],
    }[d.cause];
  },
};

export default [scope, zone, client];
