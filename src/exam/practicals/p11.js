// Practicals for objective 1.1
import { LAYERS } from '../content/o11.js';

const NAMES = LAYERS.slice(1).map(([n], i) => `${i + 1} ${n}`);
const at = n => NAMES[n - 1];

// ------------------------------------------------------------------ osi-sort: a tray of findings
const PLACES = [
  { place: 'the tram depot', sw: 'DEPOT-SW1', dom: 'depot.example', desk: 'WORKSHOP', what: 'the timetable' },
  { place: 'the harbor office', sw: 'HARBOR-SW1', dom: 'harbor.example', desk: 'BERTH-PLAN', what: 'the berth plan' },
  { place: 'the city library', sw: 'LIB-SW1', dom: 'library.example', desk: 'LENDING', what: 'the catalog' },
  { place: 'the waterworks', sw: 'WATER-SW1', dom: 'water.example', desk: 'PUMP-ROOM', what: 'the pump log' },
];
const PORT = 'Port      Name               Status       Vlan       Duplex  Speed Type';
const ipconfig = (auto, ip, mask, gw) => ['Ethernet adapter Ethernet:', '', '   Connection-specific DNS Suffix  . :', auto ? `   Autoconfiguration IPv4 Address. . : ${ip}` : `   IPv4 Address. . . . . . . . . . . : ${ip}`, `   Subnet Mask . . . . . . . . . . . : ${mask}`, `   Default Gateway . . . . . . . . . :${gw ? ` ${gw}` : ''}`].join('\n');

// id: [layer, subject (never two findings about the same), title, exhibit, reason]. Nothing is marked in the exhibits: finding
// the line that counts is half of the job.
const FINDINGS = {
  dark: [1, 'desk', 'Switch port of the desk', c => ({ term: `${c.sw}#show interfaces status\n${PORT}\nGi0/${c.port}     ${c.desk.padEnd(18)} notconnect   20           auto   auto 10/100/1000BaseTX\nGi0/9     PRINTER            connected    20         a-full a-1000 10/100/1000BaseTX`, note: 'The PC is on, and the port is not shut down. With a borrowed cable the link light comes on.' }), 'No link, and another cable brings it up: the signal does not get through the old one.'],
  crc: [1, 'desk', 'Error counters of the desk port', c => ({ term: `${c.sw}#show interfaces g0/${c.port} | include line protocol|CRC\nGigabitEthernet0/${c.port} is up, line protocol is up (connected)\n     ${c.n} input errors, ${c.n} CRC, 0 frame, 0 overrun, 0 ignored`, note: 'With a borrowed cable the counters stop rising.' }), 'The switch notices the damage by the check value of the frame, but it is the cable that causes it. With another cable it stops.'],
  fiber: [1, 'uplink', 'Fiber to the next building', c => ({ term: `                                 Optical   Optical\n           Temperature  Voltage  Tx Power  Rx Power\nPort       (Celsius)    (Volts)  (dBm)     (dBm)\n---------  -----------  -------  --------  --------\nGi0/12       31.4       3.29      -5.6     -${c.dbm}`, note: 'The transceiver needs at least −17 dBm. Frames get lost on this link all day.' }), 'Rx power is the optical power that arrives. It is too low, so bits are lost on the way.'],
  vlan: [2, 'desk', 'Switch port of the desk', c => ({ term: `${c.sw}#show interfaces status\n${PORT}\nGi0/${c.port}     ${c.desk.padEnd(18)} connected    30         a-full a-1000 10/100/1000BaseTX\nGi0/9     PRINTER            connected    20         a-full a-1000 10/100/1000BaseTX`, note: 'VLAN 20 is for the desks. VLAN 30 is for the cameras and has no access to the servers.' }), 'The signal is fine, but the port belongs to another VLAN. So the PC has the wrong neighbors on the switch.'],
  trunk: [2, 'uplink', 'Link from the switch to the router', c => ({ term: `${c.sw}#show interfaces g0/1 trunk\n\nPort        Mode         Encapsulation  Status        Native vlan\nGi0/1       on           802.1q         trunking      1\n\nPort        Vlans allowed on trunk\nGi0/1       10,30\n[...]`, note: 'The desks are in VLAN 20.' }), 'Frames of VLAN 20 are not allowed on this trunk. The link itself is up.'],
  flap: [2, 'loop', 'Log of the switch', c => ({ term: `%SW_MATM-4-MACFLAP_NOTIF: Host 0242.1a00.${c.hex} in vlan 20 is flapping\nbetween port Gi0/7 and port Gi0/9`, note: 'The line repeats every few seconds. Spanning tree is turned off on this switch, and frames get lost.' }), 'The same MAC address appears on two ports in turn, so frames are looping. Frames, MAC addresses and spanning tree are layer 2.'],
  apipa: [3, 'ip', 'Address of the PC', c => ({ term: ipconfig(true, `169.254.${c.a}.${c.b}`, '255.255.0.0', ''), title: 'ipconfig', os: 'windows', note: 'The PC gave itself this address. Here addresses are configured by hand, and nobody has done it for this PC.' }), 'The PC has no valid IP address and no gateway, because nobody has configured them. The IP settings are layer 3.'],
  gateway: [3, 'ip', 'Address of the PC', c => ({ term: ipconfig(false, `${c.net}.20.34`, '255.255.255.0', `${c.net}.2.1`), title: 'ipconfig', os: 'windows', note: `Configured by hand. The router has the address ${c.net}.20.1.` }), 'The gateway is not even in the network of the PC. An incorrect IP setting is a layer 3 fault.'],
  noroute: [3, 'route', 'The path to the servers', c => ({ term: `C:\\>tracert -d ${c.net}.50.20\n\nTracing route to ${c.net}.50.20 over a maximum of 30 hops\n\n  1    <1 ms    <1 ms    <1 ms  ${c.net}.20.1\n  2  ${c.net}.20.1  reports: Destination host unreachable.\n\nTrace complete.`, title: 'PC', os: 'windows', note: 'The first router has no route to the network of the servers.' }), 'The packet reaches the first router, which has no route onward. Routes between networks are layer 3.'],
  tnc: [4, 'port', c => `Test of ${c.what}`, c => ({ term: `WARNING: TCP connect to (${c.net}.50.20 : 443) failed\n\nComputerName           : ${c.net}.50.20\nRemoteAddress          : ${c.net}.50.20\nRemotePort             : 443\nInterfaceAlias         : Ethernet\nSourceAddress          : ${c.net}.20.34\nPingSucceeded          : True\nPingReplyDetails (RTT) : 1 ms\nTcpTestSucceeded       : False`, title: `Test-NetConnection ${c.net}.50.20 -Port 443`, os: 'windows' }), 'The server answers the ping, but no TCP connection to port 443 is established. Ports and connections are layer 4.'],
  rst: [4, 'port', c => `Capture: the PC requests ${c.what}`, c => ({ term: `IP ${c.net}.20.34.51522 > ${c.net}.50.20.443: Flags [S], [...]\nIP ${c.net}.50.20.443 > ${c.net}.20.34.51522: Flags [R.], [...]`, title: 'tcpdump', note: 'S is SYN, R is RST.' }), 'The server answers the SYN with an RST: nothing listens on this port. That is a TCP message.'],
  acl: [4, 'filter', 'Filter between desks and servers', c => ({ term: `Extended IP access list TO-SERVERS\n    10 deny tcp any host ${c.net}.50.31 eq 445 (${c.n} matches)\n    20 permit ip any any (${c.n * 7 + 38} matches)`, title: 'Router: show access-lists', note: `The shared folders are on ${c.net}.50.31. Everything else on that server works.` }), 'One port is blocked, the rest is permitted. What filters by port works at layer 4.'],
  idle: [5, 'session', 'Log of the payroll program', () => ({ term: '09:14:07  clerk4 signed in\n09:16:07  no input for 120 s, conversation ended\n09:16:31  clerk4 signed in\n09:18:31  no input for 120 s, conversation ended', note: 'No packet was lost in the meantime.' }), 'The network is stable. The conversation is ended too early, and keeping it open is the job of layer 5.'],
  resume: [5, 'copy', 'Log of the nightly backup', () => ({ term: '02:10  copy started, 52 GB\n03:41  connection lost at 31 GB\n03:42  connected again, last agreed mark: none\n03:42  copy started, 52 GB', note: 'The two programs should agree on marks, so that a copy can continue after an interruption.' }), 'Such marks are called checkpoints, and the two sides agree on them at layer 5. TCP remembers nothing after a break.'],
  turn: [5, 'dialog', 'Log of the key cabinet', () => ({ term: '10:02:11  connection open, waiting for the other side to begin\n10:02:41  nobody began, conversation ended', note: 'The control program on the other side has the same two lines in its log.' }), 'The connection is open, but the two programs have not agreed on who speaks first. Controlling the dialog is layer 5.'],
  cert: [6, 'tls', 'Browser: the staff page', () => ({ term: 'Your connection is not private\nNET::ERR_CERT_DATE_INVALID', title: 'Browser', note: 'The certificate expired on Sunday.' }), 'Certificates belong to encryption, and the OSI model counts encryption as layer 6.'],
  cipher: [6, 'tls', 'Log of the staff page', c => ({ term: `SSL_do_handshake() failed (SSL: error:0A0000C1:SSL routines::no shared cipher)\nwhile SSL handshaking, client: ${c.net}.20.34, server: 0.0.0.0:443`, title: 'nginx' }), 'The TCP connection is open, but the two sides have no encryption method (cipher) in common.'],
  charset: [6, 'form', 'Printed door sign', () => ({ term: 'Ms. J. MÃ¼ller\nMr. S. JÃ¸rgensen', title: 'Label printer', note: 'In the staff list the names are Müller and Jørgensen. No transmission errors.' }), 'The bytes are complete, but sender and printer use different character sets. The form of the data is layer 6.'],
  unpack: [6, 'form', 'File from headquarters', () => ({ term: 'Archive:  orders.zip\n   skipping: orders.csv              unsupported compression method 93', title: 'unzip', note: 'The checksum of the file is correct.' }), 'The file arrived intact. The two sides have no compression method in common, and that is layer 6.'],
  http503: [7, 'web', 'Response from the map server', () => ({ term: '$ curl -I http://maps.city.example/\nHTTP/1.1 503 Service Temporarily Unavailable\nServer: nginx/1.24.0 (Ubuntu)\n[...]' }), '"503" is written in HTTP by the web server. The response came through all the layers below.'],
  nxdomain: [7, 'name', 'Name lookup', c => ({ term: `C:\\>nslookup print.${c.dom}\nServer:  dns1.${c.dom}\nAddress:  ${c.net}.50.10\n\n*** dns1.${c.dom} can't find print.${c.dom}: Non-existent domain`, title: 'PC', os: 'windows' }), 'The DNS server was reached and responded: it does not know the name. DNS is a layer 7 protocol.'],
  oldname: [7, 'name', 'Name lookup', c => ({ term: `C:\\>nslookup print.${c.dom}\nServer:  dns1.${c.dom}\nAddress:  ${c.net}.50.10\n\nName:    print.${c.dom}\nAddress:  ${c.net}.50.19`, title: 'PC', os: 'windows', note: `The print server moved to ${c.net}.50.25 last week.` }), 'The DNS server works, but its record is outdated. DNS is a layer 7 protocol.'],
  mail: [7, 'mail', 'Returned email', c => ({ term: `550 5.1.1 <info@${c.dom}>: Recipient address rejected:\nUser unknown in local recipient table`, title: 'Mail server' }), 'The mail server was reached and rejected the address in its own language, SMTP. That is layer 7.'],
};
const layerOf = id => FINDINGS[id][0];
const titleOf = (id, d) => { const t = FINDINGS[id][2]; return typeof t === 'function' ? t(d.c) : t; };
const ABC = 'ABCDEFG';

function sortMake(rng) {
  const c = { ...rng.pick(PLACES), port: rng.pick([3, 5, 6, 8]), n: rng.int(812, 9730), dbm: `${rng.int(19, 22)}.${rng.int(1, 9)}`, hex: rng.pick(['0301', '0b04', '2c01', '3f07']), a: rng.int(3, 250), b: rng.int(3, 250), net: `10.${rng.int(51, 98)}` };
  // one finding is the lowest, and it is not always on layer 1. Above it at most two for a layer, so that nothing follows from counting.
  const low = rng.pick([1, 1, 2, 2, 3]);
  const ids = rng.shuffle(Object.keys(FINDINGS));
  const chosen = [ids.find(id => layerOf(id) === low)];
  for (const id of ids) {
    if (chosen.length === ABC.length) break;
    const n = layerOf(id);
    if (n <= low || chosen.filter(k => layerOf(k) === n).length === 2 || chosen.some(k => FINDINGS[k][1] === FINDINGS[id][1])) continue;
    if (n <= 3 && chosen.filter(k => layerOf(k) <= 3).length === 3) continue; // enough for the upper layers
    chosen.push(id);
  }
  return { c, list: rng.shuffle(chosen) };
}
const letters = (d, test) => d.list.map((id, i) => [`${ABC[i]}  ${titleOf(id, d)}`, layerOf(id)]).filter(([, n]) => test(n)).map(([t]) => t);

// ------------------------------------------------------------------ frame-by-hop: what stands on the frame here?
const SITES = [
  { left: ['BRANCH-PC', 'pc'], right: ['RECORDS', 'server'], a: 'BRANCH-R1', b: 'MAIN-R1' },
  { left: ['TICKETS', 'pc'], right: ['PLAN-SRV', 'server'], a: 'DEPOT-R1', b: 'CITY-R1' },
  { left: ['CRANE-PC', 'laptop'], right: ['BERTHS', 'server'], a: 'QUAY-R1', b: 'HARBOR-R1' },
];
const POINTS = ['1', '2', '3', '4']; // before and after the left switch, between the routers, on the right
/** The addresses at a point: worked out hop by hop, as the devices do it. */
export function onTheWire(d, point) {
  const { pc, a1, a2, b1, b2, srv } = d.nic;
  const leg = point === '3' ? 1 : point === '4' ? 2 : 0;
  const macs = [[pc.mac, a1.mac], [a2.mac, b1.mac], [b2.mac, srv.mac]][leg];
  const inside = { from: pc.ip, to: srv.ip }, outside = { from: a2.ip, to: srv.ip };
  const ip = d.nat && leg > 0 ? outside : inside;
  if (d.reply) return { macFrom: macs[1], macTo: macs[0], ipFrom: ip.to, ipTo: ip.from, ttl: d.ttl - (2 - leg) };
  return { macFrom: macs[0], macTo: macs[1], ipFrom: ip.from, ipTo: ip.to, ttl: d.ttl - leg };
}
const ROWS = [['Source MAC address', 'macFrom'], ['Destination MAC address', 'macTo'], ['Source IP address', 'ipFrom'], ['Destination IP address', 'ipTo']];

function hopMake(rng) {
  const s = rng.pick(SITES);
  const nat = rng.chance(0.4);
  const macs = new Set();
  while (macs.size < 7) macs.add(`${rng.int(16, 239).toString(16)}:${rng.int(16, 239).toString(16)}`);
  const [m1, m2, m3, m4, m5, m6, m7] = [...macs];
  const net = rng.int(51, 98), left = nat ? `192.168.${rng.int(1, 60)}` : `10.${net}.${rng.int(1, 9)}`, mid = nat ? '203.0.113' : `172.16.${rng.int(1, 60)}`, right = nat ? '198.51.100' : `10.${net}.${rng.int(40, 90)}`;
  const nic = {
    pc: { mac: m1, ip: `${left}.${rng.int(20, 99)}` }, a1: { mac: m2, ip: `${left}.1` }, a2: { mac: m3, ip: `${mid}.2` },
    b1: { mac: m4, ip: `${mid}.1` }, b2: { mac: m5, ip: `${right}.1` }, srv: { mac: m6, ip: `${right}.${rng.int(20, 99)}` },
  };
  const reply = rng.chance(0.45);
  const pair = rng.pick([['1', '3'], ['2', '3'], ['1', '4'], ['2', '4'], ['3', '4']]);
  return { s, nat, reply, nic, swMac: m7, ttl: reply ? 64 : rng.pick([64, 128]), pair };
}

export default [
  {
    id: 'osi-sort', title: 'Sort the findings in a trouble ticket', on: ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7'], minutes: 7, exam: true,
    make: sortMake,
    brief: d => [`A new desk in ${d.c.place}, and nothing works as it should. The technician worked around each fault temporarily to find the next one, and documented everything in no particular order. Nothing has been repaired yet.`,
      'For every finding, choose the OSI layer where the fault is. Then plan the repair from the bottom up.'],
    shows: d => d.list.map((id, i) => ({ title: `${ABC[i]}  ${titleOf(id, d)}`, body: [FINDINGS[id][3](d.c)] })),
    form: d => [
      { grid: { cols: ['Finding', 'Layer'], rows: d.list.map((id, i) => [`${ABC[i]}  ${titleOf(id, d)}`, { key: ABC[i], pick: NAMES }]) } },
      { key: 'first', label: 'You repair from the bottom up. Which finding comes first?', pick: letters(d, () => true) },
      { key: 'ping', label: 'Later the PC pings the IP addresses of all servers for an hour, and every reply arrives. Which findings may still be unresolved?', many: letters(d, () => true) },
    ],
    key: d => ({ ...Object.fromEntries(d.list.map((id, i) => [ABC[i], at(layerOf(id))])), first: letters(d, n => n === Math.min(...d.list.map(layerOf)))[0], ping: letters(d, n => n >= 4) }),
    why: d => {
      const low = Math.min(...d.list.map(layerOf));
      return { ...Object.fromEntries(d.list.map((id, i) => [ABC[i], FINDINGS[id][4]])),
        first: `It is the only finding at layer ${low}, and no other is lower. Everything above depends on it.`,
        ping: 'A ping needs cables, frames and routes. An hour without a lost reply rules out layers 1 to 3. A ping uses no port, no sign-in, no encryption and no name, so layers 4 to 7 are still possible.' };
    },
  },
  {
    id: 'frame-by-hop', title: 'What is in the frame here?', on: ['encap', 'l2', 'l3'], minutes: 7, exam: true,
    make: hopMake,
    brief: d => [`${d.s.left[0]} has requested a page from ${d.s.right[0]}. ${d.reply ? `Now the **reply** from ${d.s.right[0]} travels back.` : `This is the **request**, on its way to ${d.s.right[0]}.`} The numbers 1 to 4 are places where you could capture the traffic.`,
      `Fill in what is in the frame at points ${d.pair[0]} and ${d.pair[1]}. The sender starts with a TTL of ${d.ttl}. ${d.nat ? `${d.s.a} **translates addresses** (NAT): it replaces the source address of every packet that leaves the left network with the address of its own outside interface.` : 'No device on the path translates addresses.'}`],
    shows: d => ({ title: 'The path between the two', body: [{ fig: 'osi-wire', args: { left: d.s.left, right: d.s.right, a: d.s.a, b: d.s.b, nic: d.nic, sw: d.swMac, nat: d.nat, reply: d.reply }, cap: 'Only the last four digits of each MAC address are shown.' }] }),
    form: d => {
      const all = Object.values(d.nic), macs = [...all.map(n => n.mac), d.swMac].sort(), ips = all.map(n => n.ip).sort();
      return [{ grid: { cols: ['In the frame', `At point ${d.pair[0]}`, `At point ${d.pair[1]}`], rows: [...ROWS.map(([label, f]) => [label, ...d.pair.map(p => ({ key: `${f}${p}`, pick: f.startsWith('mac') ? macs : ips }))]), ['TTL', ...d.pair.map(p => ({ key: `ttl${p}`, type: 'number', hint: 'number' }))]] } }];
    },
    key: d => Object.fromEntries(d.pair.flatMap(p => { const w = onTheWire(d, p); return [...ROWS.map(([, f]) => [`${f}${p}`, w[f]]), [`ttl${p}`, String(w.ttl)]]; })),
    why: d => {
      const from = d.reply ? d.s.right[0] : d.s.left[0], to = d.reply ? d.s.left[0] : d.s.right[0];
      const ends = { 1: [d.s.left[0], d.s.a], 2: [d.s.left[0], d.s.a], 3: [d.s.a, d.s.b], 4: [d.s.b, d.s.right[0]] };
      const passed = p => { const leg = p === '3' ? 1 : p === '4' ? 2 : 0; return d.reply ? 2 - leg : leg; };
      return Object.fromEntries(d.pair.flatMap(p => {
        const [x, y] = d.reply ? [...ends[p]].reverse() : ends[p], n = passed(p), hidden = d.nat && p > '2';
        return [
          [`macFrom${p}`, `On this link ${x} is the sender. ${n ? 'It is a router, so it has made a new frame with the MAC address of its own interface.' : 'A switch on the way does not put its own address in.'}`],
          [`macTo${p}`, `On this link ${y} receives the frame. ${y === to ? 'It is the destination itself.' : 'It is the next router, not the final destination.'}`],
          [`ipFrom${p}`, d.reply ? `The reply comes from ${from}, and no router changes that.` : hidden ? `${d.s.a} has translated: on the outside, the source is the address of its own outside interface.` : `The packet was created by ${from}. ${n ? 'Routers keep the IP addresses.' : 'Nothing has changed it yet.'}`],
          [`ipTo${p}`, d.reply && d.nat ? (hidden ? `On the outside, only the outside address of ${d.s.a} is known, so the reply goes there first.` : `${d.s.a} has translated back: on the inside, the packet carries the address of ${to} again.`) : `The packet is for ${to}, on every link.`],
          [`ttl${p}`, n ? `${n === 1 ? 'One router has' : 'Two routers have'} forwarded it, and each takes off 1. Switches do not count.` : 'No router has forwarded it yet. Switches do not count.'],
        ];
      }));
    },
  },
];
