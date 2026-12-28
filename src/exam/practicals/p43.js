// Practicals for objective 4.3
import { svg, box, line, dev, text } from '../figures/kit.js';
import { lab, reach } from '../lab.js';
import { parseIp } from '../../engine/ipv4.js';

// ================================================================== acl-build
// Six networks with three requests each. In the first three the exception is a permit above a wide deny, in the others
// it is a deny above a permit. `from`, `to` and `port` hold every choice that does the same job here; the first one is
// printed. An address is [network, length], null stands for any.
const PROTO = { 'UDP 53': ['udp', 'domain'], 'TCP 22': ['tcp', '22'], 'TCP 443': ['tcp', '443'], 'TCP 631': ['tcp', '631'], 'TCP 993': ['tcp', '993'], 'TCP 8443': ['tcp', '8443'], all: ['ip'] };
const ANY = { anyone: null, anywhere: null };
const LAST = 'Every packet that is denied should be counted, wherever it is going.', DHCP = 'Each network has its own DHCP server, so DHCP does not pass through R1.';

const CASES = {
  guests: (s, h) => ({
    list: 'GUEST-IN', nets: [['Internet', 'provider', 'Gi0/0'], ['Guests', `10.${s}.30.0/24`, 'Gi0/1.30'], ['Servers', `10.${s}.10.0/24`, 'Gi0/1.10', 'DNS server'], ['Offices', `10.${s}.20.0/24`, 'Gi0/1.20']],
    who: { guests: [`10.${s}.30.0`, 24], 'DNS server': [`10.${s}.10.${h}`, 32], offices: [`10.${s}.20.0`, 24], 'our network': [`10.${s}.0.0`, 16], ...ANY },
    wish: ['Guests may send queries to our DNS server (UDP 53).', 'Apart from that, guests must not reach anything on our network, on any port.', 'The internet stays open for them.', DHCP],
    from: ['guests', 'offices', 'DNS server', 'anyone'], to: ['guests', 'DNS server', 'our network', 'anywhere'], ports: ['UDP 53', 'TCP 443', 'all'],
    lines: [
      ['permit', ['guests', 'anyone'], ['DNS server'], ['UDP 53'], 'The exception is permitted.', 'Only guests come in on this interface, so "guests" and "anyone" do the same.', 'One server, not the whole network.', 'DNS queries use UDP 53. With "all", guests could also log in to the server.'],
      ['deny', ['guests', 'anyone'], ['our network'], ['all'], 'Everything else on our network is denied.', 'It is still about the guests. "anyone" does the same here.', `10.${s}.0.0/16 covers servers and offices in one line.`, 'No port stays open, so "all".'],
      ['permit', ['guests', 'anyone'], ['anywhere'], ['all'], 'Without a permit at the end, the implicit deny would block the internet too.', 'It is still about the guests. "anyone" does the same here.', 'Our network is already denied above. What is left is the internet.', 'The internet stays open, not only for web pages.'],
    ],
    at: ['Gi0/1.30, in', 'Gi0/1.30, out', 'Gi0/1.10, in', 'Gi0/0, in'], atWhy: 'Traffic from the guests enters the router through Gi0/1.30. There, it is checked before it gets anywhere.',
    swap: ['Guests can no longer resolve names', 'Guests can reach our whole network', 'Guests lose the internet, but not the DNS server'], swapWhy: 'The DNS server is part of our network. If the deny comes first, it matches the DNS queries, and the permit below is never read.',
  }),
  admin: (s, h) => ({
    list: 'OFFICE-IN', nets: [['Internet', 'provider', 'Gi0/0'], ['Offices', `10.${s}.20.0/24`, 'Gi0/1.20', 'admin PC'], ['Switches', `10.${s}.99.0/24`, 'Gi0/1.99'], ['Servers', `10.${s}.10.0/24`, 'Gi0/1.10']],
    who: { 'admin PC': [`10.${s}.20.${h}`, 32], offices: [`10.${s}.20.0`, 24], switches: [`10.${s}.99.0`, 24], servers: [`10.${s}.10.0`, 24], ...ANY },
    wish: ['The admin PC may log in to the switches over SSH (TCP 22), nothing more.', 'No other PC in the offices may reach the switches, on any port.', 'Everything else stays open for the offices.', DHCP],
    from: ['admin PC', 'offices', 'switches', 'anyone'], to: ['admin PC', 'switches', 'servers', 'anywhere'], ports: ['TCP 22', 'TCP 443', 'all'],
    lines: [
      ['permit', ['admin PC'], ['switches', 'anywhere'], ['TCP 22'], 'The exception is permitted.', 'One PC gets the exception. "offices" would let everybody in.', 'It is about the switches. "anywhere" does the same, because the rest is open for this PC anyway.', 'SSH uses TCP 22, and nothing more was requested.'],
      ['deny', ['offices', 'anyone'], ['switches'], ['all'], 'All others are denied.', 'All PCs in the offices. "anyone" does the same here. The admin PC was already permitted above.', 'Only traffic to the switches is denied.', 'No port stays open, so "all".'],
      ['permit', ['offices', 'anyone'], ['anywhere'], ['all'], 'Without a permit at the end, the implicit deny would cut the offices off.', 'All PCs in the offices. "anyone" does the same here.', 'The switches are already denied above. The rest stays open.', 'Everything else stays open, whatever the port.'],
    ],
    at: ['Gi0/1.20, in', 'Gi0/1.20, out', 'Gi0/1.99, in', 'Gi0/1.10, in'], atWhy: 'Traffic from the offices enters the router through Gi0/1.20. There, it is checked before it gets anywhere.',
    swap: ['The admin PC can no longer log in to the switches', 'All offices can reach the switches', 'The offices lose the internet'], swapWhy: 'The admin PC is part of the office network. If the deny comes first, it matches the admin PC as well, and the permit below is never read.',
  }),
  phones: (s, h) => ({
    list: 'PHONES-IN', nets: [['Internet', 'provider', 'Gi0/0'], ['Personal phones', `10.${s}.50.0/24`, 'Gi0/1.50'], ['Servers', `10.${s}.10.0/24`, 'Gi0/1.10', 'mail server'], ['Offices', `10.${s}.20.0/24`, 'Gi0/1.20']],
    who: { phones: [`10.${s}.50.0`, 24], 'mail server': [`10.${s}.10.${h}`, 32], offices: [`10.${s}.20.0`, 24], 'our network': [`10.${s}.0.0`, 16], ...ANY },
    wish: ['The personal phones of employees may retrieve email from our mail server (TCP 993).', 'They must not reach anything else on our network, on any port.', 'The internet is open for them. They also use a DNS server there.', DHCP],
    from: ['phones', 'offices', 'mail server', 'anyone'], to: ['phones', 'mail server', 'our network', 'anywhere'], ports: ['TCP 993', 'TCP 443', 'all'],
    lines: [
      ['permit', ['phones', 'anyone'], ['mail server'], ['TCP 993'], 'The exception is permitted.', 'Only the phones come in on this interface, so "phones" and "anyone" do the same.', 'One server, not the whole network.', 'Email is retrieved over TCP 993. With "all", a phone could try every other service on the server.'],
      ['deny', ['phones', 'anyone'], ['our network'], ['all'], 'Everything else on our network is denied.', 'It is still about the phones. "anyone" does the same here.', `10.${s}.0.0/16 covers servers and offices in one line.`, 'No port stays open, so "all".'],
      ['permit', ['phones', 'anyone'], ['anywhere'], ['all'], 'Without a permit at the end, the implicit deny would block the internet too.', 'It is still about the phones. "anyone" does the same here.', 'Our network is already denied above. What is left is the internet.', 'They need more than web pages there, for example DNS.'],
    ],
    at: ['Gi0/1.50, in', 'Gi0/1.50, out', 'Gi0/1.10, in', 'Gi0/0, in'], atWhy: 'Traffic from the phones enters the router through Gi0/1.50. There, it is checked before it gets anywhere.',
    swap: ['The phones can no longer retrieve email', 'The phones can reach our whole network', 'The phones lose the internet, but not their email'], swapWhy: 'The mail server is part of our network. If the deny comes first, it matches the email traffic as well, and the permit below is never read.',
  }),
  web: (s, h) => ({
    list: 'INTERNET-IN', nets: [['Internet', 'provider', 'Gi0/0', 'attackers'], ['Offices', `10.${s}.20.0/24`, 'Gi0/1.20'], ['Screened subnet', '203.0.113.0/28', 'Gi0/2', 'web server'], ['Servers', `10.${s}.10.0/24`, 'Gi0/1.10']],
    who: { attackers: ['198.51.100.0', 24], 'web server': [`203.0.113.${2 + (h % 12)}`, 32], offices: [`10.${s}.20.0`, 24], ...ANY },
    wish: ['Everyone on the internet may open our website (TCP 443).', 'Except 198.51.100.0/24: attacks have been coming from there since yesterday.', `Nothing else may come in. ${LAST}`, 'This internet connection is only for the website. The offices use another one.'],
    from: ['attackers', 'web server', 'offices', 'anyone'], to: ['web server', 'offices', 'attackers', 'anywhere'], ports: ['TCP 443', 'TCP 22', 'all'],
    lines: [
      ['deny', ['attackers'], ['anywhere', 'web server'], ['all', 'TCP 443'], 'Here the exception is a deny.', 'Only this network is blocked.', 'They get nothing. "web server" does the same, because the last line drops the rest.', 'On every port. "TCP 443" does the same, because the last line drops the rest.'],
      ['permit', ['anyone'], ['web server'], ['TCP 443'], 'Access to the website is permitted.', 'Everyone on the internet. The attackers were already denied above.', 'One server, nothing else.', 'HTTPS uses TCP 443.'],
      ['deny', ['anyone'], ['anywhere'], ['all'], 'The implicit deny would drop the rest as well, but it does not count the packets.', 'Everyone, without exception.', 'Every packet that is denied should be counted, wherever it is going.', 'On every port.'],
    ],
    at: ['Gi0/0, in', 'Gi0/0, out', 'Gi0/2, in', 'Gi0/1.10, in'], atWhy: 'Traffic from the internet enters the router through Gi0/0. There, it is dropped before it gets inside.',
    swap: ['The attackers can reach the website again', 'Nobody can reach the website anymore', 'Everything from the internet gets in'], swapWhy: '"anyone" includes the attackers. If the permit comes first, it lets them through, and the deny below is never read.',
  }),
  desk: (s, h) => ({
    list: 'SERVERS-OUT', nets: [['Internet', 'provider', 'Gi0/0'], ['Offices', `10.${s}.20.0/24`, 'Gi0/1.20', 'front desk PC'], ['Servers', `10.${s}.10.0/24`, 'Gi0/1.10', 'app server'], ['Guests', `10.${s}.30.0/24`, 'Gi0/1.30']],
    who: { 'front desk PC': [`10.${s}.20.${h}`, 32], offices: [`10.${s}.20.0`, 24], 'app server': [`10.${s}.10.${h + 1}`, 32], ...ANY },
    wish: ['All offices may use the booking program on the app server (TCP 8443).', 'Except the PC at the front desk. Visitors can reach its keyboard.', `Nothing else gets into the server network, from any side. ${LAST}`, 'The servers never open a connection themselves.'],
    from: ['front desk PC', 'offices', 'app server', 'anyone'], to: ['front desk PC', 'offices', 'app server', 'anywhere'], ports: ['TCP 8443', 'TCP 443', 'all'],
    lines: [
      ['deny', ['front desk PC'], ['anywhere', 'app server'], ['all', 'TCP 8443'], 'Here the exception is a deny.', 'Only this PC is blocked. "offices" would block everybody.', 'It gets nothing here. "app server" does the same, because the last line drops the rest.', 'On every port. "TCP 8443" does the same, because the last line drops the rest.'],
      ['permit', ['offices'], ['app server'], ['TCP 8443'], 'Access to the booking program is permitted.', 'The offices, not the guests. The front desk was already denied above.', 'One server, nothing else.', 'The booking program listens on TCP 8443.'],
      ['deny', ['anyone'], ['anywhere'], ['all'], 'The implicit deny would drop the rest as well, but it does not count the packets.', 'Everyone, guests and internet included.', 'Every packet that is denied should be counted, wherever it is going.', 'On every port.'],
    ],
    at: ['Gi0/1.10, out', 'Gi0/1.10, in', 'Gi0/1.20, in', 'Gi0/0, in'], atWhy: 'Packets for the servers come from three sides. All of them leave the router through Gi0/1.10. On Gi0/1.20, the list would miss the guests and cut the offices off from the internet.',
    swap: ['The front desk PC can reach the booking program', 'No office can reach the booking program', 'The guests can reach the booking program'], swapWhy: 'The front desk PC is part of the office network. If the permit comes first, it lets this PC through, and the deny below is never read.',
  }),
  branch: (s, h) => ({
    list: 'BRANCH-IN', nets: [['Internet', 'provider', 'Gi0/0'], ['Branch', `10.${s + 1}.0.0/24`, 'Gi0/3', 'waiting room PC'], ['Servers', `10.${s}.10.0/24`, 'Gi0/1.10', 'print server'], ['Offices', `10.${s}.20.0/24`, 'Gi0/1.20']],
    who: { 'waiting room PC': [`10.${s + 1}.0.${h}`, 32], branch: [`10.${s + 1}.0.0`, 24], 'print server': [`10.${s}.10.${h + 2}`, 32], offices: [`10.${s}.20.0`, 24], ...ANY },
    wish: ['The branch may print on our print server (TCP 631).', 'Except the PC in its waiting room.', `Nothing else may come in from the branch. ${LAST}`, 'Behind Gi0/3 there is nothing but the branch.'],
    from: ['waiting room PC', 'branch', 'print server', 'anyone'], to: ['print server', 'offices', 'branch', 'anywhere'], ports: ['TCP 631', 'TCP 443', 'all'],
    lines: [
      ['deny', ['waiting room PC'], ['anywhere', 'print server'], ['all', 'TCP 631'], 'Here the exception is a deny.', 'Only this PC is blocked. "branch" would block everybody.', 'It gets nothing here. "print server" does the same, because the last line drops the rest.', 'On every port. "TCP 631" does the same, because the last line drops the rest.'],
      ['permit', ['branch', 'anyone'], ['print server'], ['TCP 631'], 'Printing is permitted.', 'The branch. "anyone" does the same, because nobody else comes in here.', 'One server, nothing else.', 'Printing uses TCP 631 here.'],
      ['deny', ['anyone', 'branch'], ['anywhere'], ['all'], 'The implicit deny would drop the rest as well, but it does not count the packets.', 'Everyone. "branch" does the same, because nobody else comes in here.', 'Every packet that is denied should be counted, wherever it is going.', 'On every port.'],
    ],
    at: ['Gi0/3, in', 'Gi0/3, out', 'Gi0/1.10, in', 'Gi0/0, in'], atWhy: 'Traffic from the branch enters the router through Gi0/3. There, it is checked before it gets anywhere.',
    swap: ['The PC in the waiting room can print', 'Nobody at the branch can print', 'The branch can reach the offices'], swapWhy: 'The PC in the waiting room is part of the branch. If the permit comes first, it lets this PC through, and the deny below is never read.',
  }),
};
const HOUSES = ['the tram depot', 'the city library', 'the waterworks', 'the harbor office', 'city hall', 'the school'];
const NOTHING = 'Nothing, the same three lines are still there';
const COLS = ['act', 'from', 'to', 'port'];
const caseOf = d => CASES[d.kind](d.site, d.host);

const wild = len => [24, 16, 8, 0].map(s => (((2 ** (32 - len) - 1) >>> s) & 255)).join('.');
const cisco = a => (!a ? 'any' : a[1] === 32 ? `host ${a[0]}` : `${a[0]} ${wild(a[1])}`);
/** The list the way the router would get it, as far as it is filled in. */
function written(c, answers) {
  const row = n => {
    const [act, from, to, port] = COLS.map(k => answers[`${k}-${n}`]), p = PROTO[port];
    return ` ${(n + 1) * 10} ${act || '...'} ${p ? p[0] : '...'} ${from ? cisco(c.who[from]) : '...'} ${to ? cisco(c.who[to]) : '...'}${p?.[1] ? ` eq ${p[1]}` : ''}`;
  };
  const [port, way] = (answers.at || '..., ...').split(', ');
  return [`ip access-list extended ${c.list}`, row(0), row(1), row(2), `interface ${port.replace('Gi', 'GigabitEthernet')}`, ` ip access-group ${c.list} ${way}`].join('\n');
}
/** The router in the middle, a network at each corner. */
function around(nets) {
  const X = [6, 6, 414, 414], Y = [8, 156, 8, 156];
  return svg(600, 232, `A router with four networks: ${nets.map(([n, a, i, m]) => `${n} (${a}) on ${i}${m ? ` with the ${m}` : ''}`).join(', ')}.`,
    nets.map(([, , i], k) => line(k < 2 ? 186 : 414, Y[k] + 34, k < 2 ? 284 : 316, k % 2 ? 122 : 104, 'k') + text(k < 2 ? 248 : 352, k % 2 ? 196 : 46, i, { mono: true, size: 12 })),
    dev('router', 300, 112, 'R1'), nets.map(([n, a, , m], k) => box(X[k], Y[k], 180, 68, [[n, { b: true, size: 13.5 }], [a, { mono: true, size: 12 }], ...(m ? [[m, { size: 12.5, cls: 'q' }]] : [])], { cls: 's k' })));
}

const aclBuild = {
  id: 'acl-build', title: 'Three lines for the router', on: ['acl', 'trust'], minutes: 10, exam: true,
  make(rng) { const kind = rng.pick(Object.keys(CASES)); return { kind, place: rng.pick(HOUSES), site: rng.int(20, 90), host: rng.int(11, 90), at: rng.shuffle([0, 1, 2, 3]), swap: rng.shuffle([0, 1, 2, 3]) }; },
  brief: d => [`R1 at ${d.place} needs an access control list (ACL) with three lines. Write it so that it meets the requirements, and decide where it is applied.`, 'The router stops at the first line that matches, so watch the order. "in" and "out" are from the router\'s point of view.'],
  shows: d => {
    const c = caseOf(d);
    return [{ title: 'The requirements', body: [{ ul: c.wish }] }, { title: `R1 and its networks`, body: [{ svg: around(c.nets) }] }, { title: 'Who is who', body: [{ table: { cols: ['Name', 'Address'], mono: [1], rows: Object.entries(c.who).filter(([, a]) => a).map(([n, a]) => [n, a[1] === 32 ? a[0] : `${a[0]}/${a[1]}`]) } }] }];
  },
  live: (d, answers) => [{ h: 'Your ACL, as the router would get it' }, { term: written(caseOf(d), answers), title: 'R1' }],
  form: d => {
    const c = caseOf(d);
    return [
      { grid: { cols: ['Line', 'Action', 'Source', 'Destination', 'Port'], rows: [0, 1, 2].map(n => [String((n + 1) * 10), { key: `act-${n}`, pick: ['permit', 'deny'] }, { key: `from-${n}`, pick: c.from }, { key: `to-${n}`, pick: c.to }, { key: `port-${n}`, pick: c.ports }]) } },
      { key: 'at', label: 'Where is it applied?', pick: d.at.map(i => c.at[i]) },
      { key: 'swap', label: 'Later, someone swaps lines 10 and 20. What changes?', pick: d.swap.map(i => [...c.swap, NOTHING][i]) },
    ];
  },
  key: d => { const c = caseOf(d); return { ...Object.fromEntries(c.lines.flatMap(([act, from, to, port], n) => [[`act-${n}`, act], [`from-${n}`, from], [`to-${n}`, to], [`port-${n}`, port]])), at: c.at[0], swap: c.swap[0] }; },
  why: d => { const c = caseOf(d); return { ...Object.fromEntries(c.lines.flatMap((l, n) => COLS.map((k, i) => [`${k}-${n}`, l[4 + i]]))), at: c.atWhy, swap: c.swapWhy }; },
};

// ================================================================== guest-acl
const PLACES = [['the city library', 'library'], ['the museum', 'museum'], ['city hall', 'townhall'], ['the hospital', 'hospital'], ['the theater', 'theater']];
const EXTRA = { booking: [443, 'open the booking page', 'opens the booking page'], print: [631, 'use the print page', 'opens the print page'] };
const NEWS = '198.51.100.80', LISTNAME = 'GUEST-IN';
/** Which interface leads to which network. */
const ifs = d => ({ servers: `Gi0/${d.port[0]}`, offices: `Gi0/${d.port[1]}`, guests: `Gi0/${d.port[2]}` });
const hosts = d => ({ dns: `10.${d.site}.10.${d.dns}`, srv: `10.${d.site}.10.${d.srv}`, guest: `10.${d.site}.30.${d.pc}`, office: `10.${d.site}.20.${d.pc + 7}`, house: `10.${d.site}.0.0` });
/** The right lines: action, protocol, destination (address, wildcard mask or null for any), port. */
function right(d) {
  const h = hosts(d);
  return { names: ['permit', 'udp', [h.dns, 0], 53], ...(d.extra ? { extra: ['permit', 'tcp', [h.srv, 0], EXTRA[d.extra][0]] } : {}), shut: ['deny', 'ip', [h.house, 0xffff]], rest: ['permit', 'ip', null] };
}
const typed = ([act, proto, to, port]) => `${act} ${proto} any ${!to ? 'any' : to[1] ? `${to[0]} ${to[1] > 255 ? '0.0.255.255' : '0.0.0.255'}` : `host ${to[0]}`}${port ? ` eq ${port === 53 ? 'domain' : port}` : ''}`;
const GOOD = ['names', 'extra', 'shut', 'rest'];
const listed = (d, keys = GOOD) => { const l = right(d); return keys.filter(k => l[k]).map(k => [k, l[k]]); };
/** A line number that depends on whether the plan has the extra line. */
const at = (d, without, withIt) => (d.extra ? withIt : without);
const move = d => [`interface ${ifs(d).guests}`, `ip access-group ${LISTNAME} in`];
const edit = `ip access-list extended ${LISTNAME}`;
const FAULT = { order: 'The lines were in the wrong order', tail: 'The last permit was missing', place: 'The list was applied in the wrong place', loose: 'The list was not applied anywhere', mask: 'A wildcard mask was too narrow', proto: 'One line had the wrong protocol' };
const DARK = 'Now they report that not a single website opens, not even the news.', OPEN = 'Still, one of them just opened the page with the shift schedules.';
/**
 * How R1 is found. lines: the list, from the top; bend: a line that was typed wrongly; hits: how many packets a line has
 * caught; on: where the list is applied; works: the tasks that are true from the start; fix: what to type; seen: where the
 * console shows the fault.
 */
const FOUND = {
  none: {
    works: ['names', 'net', 'extra', 'office'], tells: p => `The guest Wi-Fi at ${p} is two days old. So far, nothing restricts the guests: one of them just opened the page with the shift schedules.`,
    fix: d => [edit, ...listed(d).map(([, l]) => typed(l)), ...move(d)],
  },
  order: {
    cause: 'order', say: DARK, on: ['guests', 'aclIn'], lines: ['shut', 'names', 'extra', 'rest'], hits: { shut: 214, rest: 95 }, works: ['net', 'closed', 'office'], fix: d => [edit, 'no 10', `${at(d, 25, 35)} ${typed(right(d).shut)}`],
    seen: () => 'The deny for our network was at the top. The DNS server is part of it, so the deny matched the DNS queries. `show access-lists` counted no match for the permit below it.',
  },
  tail: {
    cause: 'tail', say: DARK, on: ['guests', 'aclIn'], lines: ['names', 'extra', 'shut'], hits: { names: 341, extra: 12, shut: 27 }, works: ['names', 'extra', 'closed', 'office'], fix: () => [edit, 'permit ip any any'],
    seen: () => 'On GUEST-PC `nslookup` found the address of the news, but `curl` could not open the page. No line permitted the internet, so the implicit deny dropped the packets.',
  },
  wide: {
    cause: 'order', say: OPEN, on: ['guests', 'aclIn'], lines: ['rest', 'names', 'extra', 'shut'], hits: { rest: 1893 }, works: ['names', 'net', 'extra', 'office'], fix: () => [edit, 'no 10', 'permit ip any any'],
    seen: () => '`permit ip any any` was at the top. It matches every packet, so the lines below were never read. `show access-lists` counted matches for this line only.',
  },
  out: {
    cause: 'place', say: DARK, on: ['guests', 'aclOut'], lines: GOOD, hits: { shut: 412 }, works: ['closed', 'office'], fix: d => [`interface ${ifs(d).guests}`, `no ip access-group ${LISTNAME} out`, `ip access-group ${LISTNAME} in`],
    seen: d => `\`show ip interface ${ifs(d).guests}\` named ${LISTNAME} as the outgoing list. So it checked the traffic to the guests. All of that has an address on our network as its destination, and the deny dropped it.`,
  },
  office: {
    cause: 'place', say: `${OPEN} The offices cannot open it anymore.`, on: ['offices', 'aclIn'], lines: GOOD, hits: { names: 77, shut: 58, rest: 1290 }, works: ['names', 'net', 'extra'], fix: d => [`interface ${ifs(d).offices}`, `no ip access-group ${LISTNAME} in`, ...move(d)],
    seen: d => `${LISTNAME} was applied to ${ifs(d).offices}, where the offices are. They were checked, and the guests were not.`,
  },
  loose: {
    cause: 'loose', say: OPEN, lines: GOOD, hits: {}, works: ['names', 'net', 'extra', 'office'], fix: move,
    seen: d => `All lines were right, but no line had a single match. \`show ip interface ${ifs(d).guests}\` said "access list is not set" for both directions.`,
  },
  mask: {
    cause: 'mask', say: OPEN, on: ['guests', 'aclIn'], lines: GOOD, bend: { shut: l => ['deny', 'ip', [l[2][0], 255]] }, hits: { names: 341, extra: 12, rest: 2210 }, works: ['names', 'net', 'extra', 'office'], fix: d => [edit, `no ${at(d, 20, 30)}`, `${at(d, 20, 30)} ${typed(right(d).shut)}`],
    seen: d => `The deny had 0.0.0.255. That covers only 10.${d.site}.0.0 to 10.${d.site}.0.255, and there are no hosts there. Our whole network needs 0.0.255.255.`,
  },
  proto: {
    cause: 'proto', say: DARK, on: ['guests', 'aclIn'], lines: GOOD, bend: { names: l => ['permit', 'tcp', ...l.slice(2)] }, hits: { shut: 318, rest: 95 }, works: ['net', 'extra', 'closed', 'office'], fix: d => [edit, 'no 10', `10 ${typed(right(d).names)}`],
    seen: () => 'The line for DNS said "tcp". DNS queries use UDP, so they passed this line and reached the deny for our network.',
  },
  added: {
    on: ['guests', 'aclIn'], lines: ['names', 'shut', 'rest'], hits: { names: 341, shut: 58, rest: 2210 }, works: ['names', 'net', 'closed', 'office'], fix: d => [edit, `15 ${typed(right(d).extra)}`],
    tells: (p, d) => `An ACL called ${LISTNAME} keeps the guests at ${p} away from the servers, and it works. From today on, they should also be able to ${EXTRA[d.extra][1]}.`,
  },
};
const story = d => { const f = FOUND[d.kind], [p] = d.place; return f.tells ? f.tells(p, d) : `Yesterday, an ACL called ${LISTNAME} was put in place to keep the guests at ${p} away from the servers. ${f.say}`; };
const site = (names, body, ports) => ({ kind: 'web', unit: 'nginx', active: true, listen: ports.map(port => ({ proto: 'tcp', port })), sites: [{ names, cert: { names }, routes: { '/': { status: 200, body } }, default: true }] });

const guestAcl = {
  id: 'guest-acl', title: 'Keep the guests out', on: ['acl', 'trust'], minutes: 10, exam: true, console: ['R1', 'GUEST-PC', 'OFFICE-PC'],
  make(rng) {
    const kind = rng.pick(Object.keys(FOUND)), [dns, srv] = rng.some([5, 6, 8, 10, 12, 20, 25, 30, 40, 44, 50, 60], 2);
    return { kind, place: rng.pick(PLACES), site: rng.int(20, 90), dns, srv, pc: rng.int(20, 200), port: rng.shuffle([1, 2, 3]), extra: kind === 'added' ? rng.pick(['booking', 'print']) : rng.pick([null, 'booking', 'print']), hits: rng.int(1, 40) };
  },
  net(d) {
    const h = hosts(d), I = ifs(d), f = FOUND[d.kind], n = `10.${d.site}`, dom = `${d.place[1]}.example`, inside = (net, desc) => ({ ip: `${n}.${net}.1/24`, desc, nat: 'inside' });
    const eng = lab({
      R1: { router: { 'Gi0/0': { ip: '203.0.113.2/30', desc: 'internet', nat: 'outside' }, 'Gi0/1': null, 'Gi0/2': null, 'Gi0/3': null, [I.servers]: inside(10, 'servers'), [I.offices]: inside(20, 'offices'), [I.guests]: inside(30, 'guests') }, routes: [['0.0.0.0/0', '203.0.113.1']] },
      ISP: { router: { 'Gi0/0': '203.0.113.1/30', 'Gi0/1': '198.51.100.1/24' } }, SW1: { switch: {} },
      DNS: { pc: 'linux', ip: `${h.dns}/24`, gw: `${n}.10.1`, listen: ['tcp/22'] }, SRV: { pc: 'linux', ip: `${h.srv}/24`, gw: `${n}.10.1`, listen: ['tcp/22'] }, NEWS: { pc: 'linux', ip: `${NEWS}/24`, gw: '198.51.100.1', listen: ['tcp/993'] },
      'GUEST-PC': { pc: 'windows', ip: `${h.guest}/24`, gw: `${n}.30.1`, dns: [h.dns] }, 'OFFICE-PC': { pc: 'windows', ip: `${h.office}/24`, gw: `${n}.20.1`, dns: [h.dns] },
    }, ['R1 Gi0/0 - ISP Gi0/0', 'NEWS - ISP Gi0/1', `R1 ${I.servers} - SW1 Gi0/1`, 'DNS - SW1 Gi0/2', 'SRV - SW1 Gi0/3', `OFFICE-PC - R1 ${I.offices}`, `GUEST-PC - R1 ${I.guests}`]);
    const D = eng.s.devices, any = { any: true }, page = name => `${name}.${dom}`;
    D.SRV.services.web = site(['booking', 'print', 'staff'].map(page), `This is SRV at ${d.place[0]}.`, [443, 631, 8443]);
    D.NEWS.services.web = site(['www.news.example'], 'The news of the day.', [443]);
    D.NEWS.services['public-dns'] = { kind: 'dns', unit: 'unbound', active: true, listen: [{ proto: 'udp', port: 53 }] };
    eng.s.internet.names['www.news.example'] = NEWS;
    D.DNS.services.named = { kind: 'dns', unit: 'named', active: true, listen: [{ proto: 'udp', port: 53 }], zones: [{ zone: dom, file: `/etc/bind/db.${dom}` }], loaded: { [dom]: { records: ['booking', 'print', 'staff'].map(x => ({ name: page(x), type: 'A', ttl: 3600, addr: parseIp(h.srv) })) } }, forwarders: [parseIp(NEWS)], recursion: true };
    D.R1.acls['NAT-INSIDE'] = { kind: 'standard', entries: [{ seq: 10, action: 'permit', src: { addr: parseIp(h.house), wild: 0xffff }, log: false }] };
    D.R1.nat = [{ acl: 'NAT-INSIDE', iface: 'Gi0/0', overload: true }];
    const entry = ([key, l], i) => { const [action, proto, to, port] = f.bend?.[key]?.(l) || l; return { seq: (i + 1) * 10, action, proto, src: any, sop: null, dst: to ? { addr: parseIp(to[0]), wild: to[1] } : any, dop: port ? { op: 'eq', ports: [port] } : null, icmpType: null, log: false, ...(f.hits[key] ? { matches: f.hits[key] + d.hits } : {}) }; };
    if (f.lines) D.R1.acls[LISTNAME] = { kind: 'extended', entries: listed(d, f.lines).map(entry) };
    if (f.on) D.R1.ports[I[f.on[0]]][f.on[1]] = LISTNAME;
    eng.changed();
    return eng;
  },
  brief: d => [story(d), `Configure R1 so that it meets the plan for the guests. The offices must not be affected. The list NAT-INSIDE belongs to address translation: leave it as it is.${FOUND[d.kind].cause ? ' Look at R1 **before** you change anything, and answer the question at the end.' : ''}`],
  shows: d => {
    const h = hosts(d), I = ifs(d), dom = `${d.place[1]}.example`, n = `10.${d.site}`;
    return [
      { title: 'The plan for the guests', body: [{ ul: ['They may send queries to the DNS server (UDP 53).', ...(d.extra ? [`They may ${EXTRA[d.extra][1]} on SRV (TCP ${EXTRA[d.extra][0]}).`] : []), `Nothing else on our network (${h.house}/16) responds to them, not even to a ping.`, 'The internet is open to them, on every port.'] }] },
      { title: 'R1 and its networks', body: [{ svg: around([['Internet', 'provider', 'Gi0/0', 'www.news.example'], ['Guests', `${n}.30.0/24`, I.guests, 'GUEST-PC'], ['Servers', `${n}.10.0/24`, I.servers, 'DNS, SRV'], ['Offices', `${n}.20.0/24`, I.offices, 'OFFICE-PC']]) }, { table: { cols: ['Name', 'Address'], rows: [['DNS', h.dns], ['SRV', h.srv], ['GUEST-PC', h.guest], ['OFFICE-PC', h.office]], mono: [1] } }] },
      { title: 'Pages to try with curl', body: [{ ul: ['`https://www.news.example` on the internet', `\`https://booking.${dom}\` on SRV`, `\`http://print.${dom}:631\` on SRV`, `\`https://staff.${dom}:8443\` on SRV, the shift schedules`] }] },
    ];
  },
  tasks: d => {
    const h = hosts(d), I = ifs(d), l = right(d), works = FOUND[d.kind].works, open = d.extra ? EXTRA[d.extra][0] : 0, pc = 'GUEST-PC', keep = key => works.includes(key);
    const locked = [22, 443, 631, 8443].filter(p => p !== open);
    return [
      { key: 'names', keep: keep('names'), text: 'GUEST-PC can resolve names through the DNS server.', check: e => reach(e, pc, h.dns, 'udp', 53), why: `\`${typed(l.names)}\` has to be above the deny for our network.` },
      { key: 'net', keep: keep('net'), text: 'GUEST-PC reaches the internet, on every port.', check: e => reach(e, pc, NEWS) && [443, 993].every(p => reach(e, pc, NEWS, 'tcp', p)), why: '`permit ip any any` has to be the last line. Without it, the implicit deny drops everything that no line has permitted.' },
      ...(d.extra ? [{ key: 'extra', keep: keep('extra'), text: `GUEST-PC ${EXTRA[d.extra][2]} on SRV.`, check: e => reach(e, pc, h.srv, 'tcp', open), why: `\`${typed(l.extra)}\` has to be above the deny for our network.` }] : []),
      { key: 'closed', keep: keep('closed'), text: 'Nothing else on our network responds to GUEST-PC.', check: e => ![h.dns, h.srv, h.office].some(a => reach(e, pc, a)) && !reach(e, pc, h.dns, 'tcp', 22) && !locked.some(p => reach(e, pc, h.srv, 'tcp', p)), why: `\`${typed(l.shut)}\` blocks our network, below the permits for it. And the list works only where it is applied: \`ip access-group ${LISTNAME} in\` on ${I.guests}.` },
      { key: 'office', keep: keep('office'), text: 'OFFICE-PC reaches the servers and the internet.', check: e => [22, 443, 631, 8443].every(p => reach(e, 'OFFICE-PC', h.srv, 'tcp', p)) && reach(e, 'OFFICE-PC', h.dns, 'udp', 53) && reach(e, 'OFFICE-PC', NEWS, 'tcp', 443), why: `The list belongs on ${I.guests}, where the guests come in. On any other interface, it filters the wrong traffic.` },
    ];
  },
  form: d => (FOUND[d.kind].cause ? [{ key: 'cause', label: 'What was wrong at the start?', pick: Object.values(FAULT) }] : []),
  key: d => (FOUND[d.kind].cause ? { cause: FAULT[FOUND[d.kind].cause] } : {}),
  why: d => (FOUND[d.kind].cause ? { cause: FOUND[d.kind].seen(d) } : {}),
  solve: d => [['R1', 'enable', 'configure terminal', ...FOUND[d.kind].fix(d), 'end']],
};

// ================================================================== harden-switch
const HOMES = [
  { place: 'the tram depot', sw: 'DEPOT-SW2', pcs: ['ROSTER-PC', 'WORKSHOP-PC', 'WASH-HALL-PC'], things: ['LABEL-PRINTER', 'TIME-CLOCK', 'WHEEL-SENSOR'], cam: 'YARD-CAM' },
  { place: 'the city library', sw: 'LIB-SW3', pcs: ['LOAN-PC', 'RETURNS-PC', 'ARCHIVE-PC'], things: ['BOOK-SORTER', 'RECEIPT-PRINTER', 'DOOR-COUNTER'], cam: 'FOYER-CAM' },
  { place: 'the waterworks', sw: 'WATER-SW4', pcs: ['BILLING-PC', 'LAB-PC', 'PLANNING-PC'], things: ['PUMP-DISPLAY', 'LEVEL-SENSOR', 'LAB-PRINTER'], cam: 'GATE-CAM' },
  { place: 'the museum', sw: 'MUSEUM-SW2', pcs: ['TICKET-PC', 'SHOP-PC', 'ARCHIVE-PC'], things: ['TICKET-PRINTER', 'CLIMATE-SENSOR', 'AUDIO-GUIDE-BOX'], cam: 'HALL-CAM' },
  { place: 'the city pool', sw: 'POOL-SW1', pcs: ['CASHIER-PC', 'COACH-PC', 'OFFICE-PC'], things: ['TURNSTILE', 'RECEIPT-PRINTER', 'WATER-SENSOR'], cam: 'ENTRANCE-CAM' },
];
const FIX = { ok: 'nothing', login: '802.1X is missing', none: 'port security is missing', max: 'the port security maximum', mode: 'the port security violation mode', vlan: 'the VLAN' };
const WHOSE = { swap: 'The camera installed there now', stranger: 'A device that does not belong there', loop: 'The switch itself' };
const BACK = { stranger: 'Type shutdown, then no shutdown', swap: 'Delete the stored address, then shutdown and no shutdown', wait: 'Nothing, the port comes back by itself', pull: 'Unplug the camera and plug it in again' };
/** Lines of the configuration that violate the policy, by what they are about; the first of a pair is the line as it should be. */
const LINES = {
  user: [null, 'username admin privilege 15 password 0 admin', 'The username "admin" with the password "admin" is the factory default.'],
  web: ['no ip http server', 'ip http server', '`ip http server` turns the web interface on, and nothing about it is encrypted.'],
  tls: ['no ip http secure-server', 'ip http secure-server', '`ip http secure-server` is encrypted, but it is still an unnecessary service.'],
  snmp: ['snmp-server group OPS v3 priv', 'snmp-server community public RO', 'A community string belongs to version 2, and "public" is the default.'],
  word: ['snmp-server group OPS v3 priv', 'snmp-server community Kx7wTr9 RO', 'A community string means version 2, however good the word is. It is sent in cleartext.'],
  vty: ['transport input ssh', 'transport input telnet ssh', '`transport input telnet ssh` allows Telnet as well as SSH.'],
};
const QUERY = {
  need: ['A second switch gets the same configuration. What does it need, besides the lines on its ports, so that PCs can log in?', 'The address of the RADIUS server and a shared key', ['The passwords of all users', 'The MAC addresses of all PCs', 'A certificate for each of its ports'], 'The switch checks nothing itself. It forwards the login, so it has to know the server, and the shared key proves to the server that the switch is authorized.'],
  role: ['A PC logs in with 802.1X. Which role does the switch have?', 'Authenticator: it forwards the login and opens the port', ['Authentication server: it checks the password', 'Supplicant: it logs in for the PC', 'None: the login goes past it, straight to the server'], 'The PC is the supplicant, and the RADIUS server checks the login. The switch is between them and opens the port, or does not.'],
  guest: ['A visitor unplugs the network cable from a PC that uses 802.1X and plugs it into a laptop. What does the port let through?', 'Only the login, until it succeeds', ['Everything, because the port has already authenticated', 'Nothing, the port is disabled at once', 'Everything except traffic to the servers'], 'The login belongs to the device, not to the port. When the link goes down, the old login is gone, and the laptop has to start over.'],
};
const mac = rng => `${rng.pick(['0242', '3c5a', '50f7', '8c0f', 'a03d', 'c4b2'])}.${hex4(rng)}.${hex4(rng)}`;
const hex4 = rng => Array.from({ length: 4 }, () => '0123456789abcdef'[rng.int(0, 15)]).join('');

function inspection(rng) {
  const home = rng.pick(HOMES), pcs = rng.shuffle(home.pcs), things = rng.some(home.things, 2), [pc, thing, park] = [rng.pick([10, 20, 30]), rng.pick([40, 50, 60]), rng.pick([99, 666, 999])], ports = rng.shuffle([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const good = rng.int(0, 3), vlanAt = rng.int(0, 3), ill = [...rng.shuffle(['login', 'login']), ...rng.some(['none', 'max', 'mode'], 2)], pair = [pcs[0], pcs[1], ...things];
  const inUse = pair.map((name, i) => ({ name, port: ports[i], pc: i < 2, bad: i === good ? 'ok' : i === vlanAt ? 'vlan' : ill[i], mac: mac(rng) })).map(p => ({ ...p, vlan: p.bad === 'vlan' ? rng.pick([1, p.pc ? thing : pc]) : p.pc ? pc : thing })).sort((a, b) => a.port - b.port);
  const free = rng.int(2, 4), idle = ports.slice(6).map((port, i) => ({ port, state: i < free ? 'notconnect' : 'disabled', vlan: i < free && i ? 1 : park })), twist = rng.pick(['stranger', 'swap']), old = mac(rng), other = mac(rng);
  return { home, pc, thing, park, inUse, idle, away: { name: pcs[2], port: ports[4], vlan: pc }, cam: { port: ports[5], stored: old, sender: other, label: twist === 'swap' ? other : old }, twist, most: rng.int(4, 9), soft: rng.pick(['restrict', 'protect']), sins: rng.some([rng.pick(['web', 'tls']), rng.pick(['snmp', 'word']), 'user', 'vty'], rng.int(2, 3)), query: rng.pick(Object.keys(QUERY)), site: rng.int(20, 90), time: `${rng.int(8, 16)}:${rng.int(10, 59)}:${rng.int(10, 59)}` };
}
const gi = n => `Gi0/${n}`;
const statusRow = (port, name, state, vlan, on) => `${gi(port).padEnd(10)}${name.padEnd(19)}${state.padEnd(13)}${String(vlan).padEnd(11)}${on ? 'a-full a-1000 ' : '  auto   auto '}10/100/1000BaseTX`;
function status(d) {
  const rows = [[1, `to ${d.home.place.split(' ').pop().toUpperCase()}-CORE`, 'connected', 'trunk', true], ...d.inUse.map(p => [p.port, p.name, 'connected', p.vlan, true]), ...d.idle.map(p => [p.port, '', p.state, p.vlan, false]), [d.away.port, d.away.name, 'notconnect', d.away.vlan, false], [d.cam.port, d.home.cam, 'err-disabled', d.thing, false]];
  return `${d.home.sw}#show interfaces status\nPort      Name               Status       Vlan       Duplex  Speed Type\n${rows.sort((a, b) => a[0] - b[0]).map(r => statusRow(...r)).join('\n')}`;
}
const portConfig = (d, p) => [`interface GigabitEthernet0/${p.port}`, ` description ${p.name}`, ...(p.vlan === 1 ? [] : [` switchport access vlan ${p.vlan}`]), ' switchport mode access',
  ...(p.pc ? (p.bad === 'login' ? [] : [' authentication port-control auto', ' dot1x pae authenticator'])
    : p.bad === 'none' ? [] : [...(p.bad === 'max' ? [` switchport port-security maximum ${d.most}`] : []), ' switchport port-security', ...(p.bad === 'mode' ? [` switchport port-security violation ${d.soft}`] : []), ' switchport port-security mac-address sticky', ` switchport port-security mac-address sticky ${p.mac}`]), ' spanning-tree portfast'].join('\n');
/** The lines of the search in the configuration: [as printed, what it is about]. */
function searched(d) {
  const is = k => d.sins.includes(k), or = (...k) => { const bad = k.find(is); return bad ? LINES[bad][1] : LINES[k[0]][0]; };
  return ['username nadia.k privilege 15 secret 9 $9$nhEmQVcz...', ...(is('user') ? [LINES.user[1]] : []), 'ip ssh version 2', or('web'), or('tls'), `logging host 10.${d.site}.10.9`, or('snmp', 'word'), or('vty')];
}

const hardenSwitch = {
  id: 'harden-switch', title: 'Inspect a new switch', on: ['unused', 'defaults', 'portsec', 'dot1x'], minutes: 10, exam: true,
  make: inspection,
  brief: d => [`"${d.home.sw} at ${d.home.place} is ready," says the contractor. Compare it with the security policy before you sign off, and note what still has to change.`, 'No port in use has more than one fault. 802.1X is enabled where a port has the line "authentication port-control auto". Settings that the switch does not show have their defaults: for port security, that is a maximum of 1 and the violation mode shutdown.'],
  shows: d => [
    { title: 'The security policy', body: [{ ul: [`A port without a name has no device. It is shut down and in VLAN ${d.park}.`, `PCs are in VLAN ${d.pc} and authenticate with 802.1X. They need no port security.`, `Printers, cameras and other devices that do not support 802.1X are in VLAN ${d.thing}. They have port security instead: one address, and an unauthorized device turns the port off.`, 'Administrators connect over SSH and nothing else. The web interface is disabled.', 'SNMP only in version 3. No default credentials.'] }] },
    { title: 'All ports', body: [{ term: status(d), title: d.home.sw }] },
    { title: 'Four ports in the configuration', body: [{ term: `${d.home.sw}#show running-config\n...\n${d.inUse.map(p => portConfig(d, p)).join('\n!\n')}`, title: d.home.sw }] },
    { title: 'Accounts and services in the configuration', body: [{ term: `${d.home.sw}#show running-config | include username|http|ssh|logging|snmp\n${searched(d).map(l => (l.startsWith('transport') ? ` ${l}` : l)).join('\n')}`, title: d.home.sw, note: 'The secret of nadia.k is shortened here.' }] },
    { title: `${gi(d.cam.port)}, the port of ${d.home.cam}`, body: [{ table: { cols: ['Time', 'Log message'], rows: [[d.time, `%PM-4-ERR_DISABLE: psecure-violation error detected on ${gi(d.cam.port)}, putting ${gi(d.cam.port)} in err-disable state`], [d.time, `%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ${d.cam.sender} on port GigabitEthernet0/${d.cam.port}.`]] } }, { table: { cols: ['Where', 'MAC address'], rows: [['Stored for the port (sticky)', d.cam.stored], ['On the camera\'s label', d.cam.label]], mono: [1] } }] },
  ],
  form: d => [
    { key: 'idle', label: 'Which ports still have to be shut down?', many: [...d.idle, d.away, d.cam].map(p => p.port).sort((a, b) => a - b).map(gi) },
    { grid: { cols: ['Port', 'What has to change'], rows: d.inUse.map(p => [`${gi(p.port)}, ${p.name}`, { key: `port-${p.port}`, label: `${gi(p.port)}, ${p.name}`, pick: Object.values(FIX) }]) } },
    { key: 'lines', label: 'Which of these lines violate the policy?', many: searched(d) },
    { key: 'whose', label: `Whose MAC address caused the violation on ${gi(d.cam.port)}?`, pick: Object.values(WHOSE) },
    { key: 'back', label: 'What is needed to bring this camera back online? Choose no more than necessary.', pick: Object.values(BACK) },
    { key: 'dot1x', label: QUERY[d.query][0], pick: d.query === 'need' ? [QUERY.need[2][0], QUERY.need[1], ...QUERY.need[2].slice(1)] : [...QUERY[d.query][2].slice(0, 2), QUERY[d.query][1], QUERY[d.query][2][2]] },
  ],
  key: d => ({
    idle: d.idle.filter(p => p.state === 'notconnect').map(p => p.port).sort((a, b) => a - b).map(gi), ...Object.fromEntries(d.inUse.map(p => [`port-${p.port}`, FIX[p.bad]])),
    lines: searched(d).filter(l => d.sins.some(k => LINES[k][1] === l)), whose: WHOSE[d.twist], back: BACK[d.twist], dot1x: QUERY[d.query][1],
  }),
  why: d => {
    const because = p => ({
      ok: p.pc ? 'The right VLAN and 802.1X. PCs need no port security here.' : 'The right VLAN and port security. No other values are shown, so the defaults apply: one address, and a violation turns the port off.',
      login: '`authentication port-control auto` is missing. The port lets in anyone who plugs in.', none: 'There is no line about port security, so the port accepts any device, and any number of them.', max: `It accepts ${d.most} addresses. The policy says one.`,
      mode: d.soft === 'restrict' ? '`restrict` drops the unauthorized frames and counts them, but the port stays on. The policy wants it off.' : '`protect` drops the unauthorized frames without an alert, and the port stays on. The policy wants it off.',
      vlan: p.vlan === 1 ? `Without a line about the VLAN, the port is in VLAN 1, as the table of all ports shows. It belongs in VLAN ${p.pc ? d.pc : d.thing}.` : `It is in VLAN ${p.vlan}, with the ${p.pc ? 'printers and cameras' : 'PCs'}. It belongs in VLAN ${p.pc ? d.pc : d.thing}.`,
    })[p.bad];
    return {
      idle: `"notconnect" only means that there is no link. The port is on, whatever its VLAN. ${d.away.name} has a name: the PC is turned off, but the port is in use. "disabled" is already shut down, and "err-disabled" belongs to the camera.`,
      ...Object.fromEntries(d.inUse.map(p => [`port-${p.port}`, because(p)])), lines: d.sins.map(k => LINES[k][2]).join(' '),
      whose: d.twist === 'swap' ? 'The address in the log is the one on the label. The camera is new, and the switch still has the old address stored.' : 'The address in the log is neither the stored one nor the one on the label. Something else was plugged in here.',
      back: d.twist === 'swap' ? 'Port security puts the port into the err-disabled state, and there it stays. The stored address belongs to the old camera. As long as it is there, the new one turns the port off again.' : 'Port security puts the port into the err-disabled state, and there it stays until someone turns it off and on. The stored address is the right one, so it can stay.',
      dot1x: QUERY[d.query][3],
    };
  },
};

export default [aclBuild, guestAcl, hardenSwitch];
