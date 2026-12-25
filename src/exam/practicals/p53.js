// Practicals for objective 5.3: four tickets from their evidence, and one fault to find with the consoles.
import { lab, reach } from '../lab.js';
import { parseIp } from '../../engine/ipv4.js';
import { svg, dev, line, text, zone } from '../figures/kit.js';

const WIN = 'C:\\Users\\operator>', FULL = '255.255.255.0';
const TREE = 'Interface           Role Sts Cost      Prio.Nbr Type\n------------------- ---- --- --------- -------- --------------------------------';
const leaf = (port, role, sts, cost, nbr) => `${port.padEnd(20)}${role} ${sts} ${String(cost).padEnd(9)} ${`128.${nbr}`.padEnd(8)} P2p`;
const hex = (rng, n) => Array.from({ length: n }, () => rng.int(16, 254).toString(16));
const swap = n => Number(String(n).split('').reverse().join(''));

// ------------------------------------------------------------------ service-desk
const CAUSES = {
  gw: 'incorrect default gateway', mask: 'incorrect subnet mask', wrongip: 'static address from another subnet', vlan: 'incorrect VLAN assignment', dup: 'duplicate IP address', pool: 'exhausted address pool',
  defroute: 'missing default route', badroute: 'incorrect static route', acl: 'access list that blocks too much', loop: 'switching loop', root: 'root bridge in the wrong place',
};
const HOUSES = [
  { place: 'the tram depot', b: 'WORKSHOP', rooms: 'the workshop', srv: 'timetable server', far: 'the north depot' }, { place: 'the city library', b: 'READING', rooms: 'the reading rooms', srv: 'catalog server', far: 'the branch library' },
  { place: 'the waterworks', b: 'CONTROL', rooms: 'the control room', srv: 'pump server', far: 'the pumping station' }, { place: 'the museum', b: 'HALLS', rooms: 'the halls', srv: 'ticket server', far: 'the storage hall' },
  { place: 'the harbor office', b: 'QUAY', rooms: 'the quay offices', srv: 'crane server', far: 'the lighthouse station' },
];
const card = (dhcp, ip, mask, gw) => `${WIN}ipconfig /all\n\nEthernet adapter Ethernet:\n\n   DHCP Enabled. . . . . . . . . . . : ${dhcp ? 'Yes' : 'No'}\n   IPv4 Address. . . . . . . . . . . : ${ip}(Preferred)\n   Subnet Mask . . . . . . . . . . . : ${mask}\n   Default Gateway . . . . . . . . . : ${gw}`;
const portLine = (n, name, vlan) => `SW-A#show interfaces status\n\nPort      Name               Status       Vlan       Duplex  Speed Type\nGi0/${String(n).padEnd(6)}${name.padEnd(19)}connected    ${String(vlan).padEnd(11)}a-full a-1000 10/100/1000BaseTX`;
const net = (d, v) => `10.${d.s}.${v}`, SHORT = 'Shortened.';

const order = row => { const [a, b, c, e, len] = row.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)\/(\d+)/).slice(1).map(Number); return (((a * 256 + b) * 256 + c) * 256 + e) * 64 + len; };
/** How R1 prints its routes, sorted by address. fixed: its static route; dflt: is there a default route? */
const routes = (d, fixed, dflt = true) => [
  'R1#show ip route | begin Gateway', dflt ? 'Gateway of last resort is 203.0.113.1 to network 0.0.0.0' : 'Gateway of last resort is not set', '', ...(dflt ? ['S*    0.0.0.0/0 [1/0] via 203.0.113.1'] : []),
  `      10.0.0.0/8 is variably subnetted, 7 subnets, ${/\/24 /.test(fixed) ? 2 : 3} masks`,
  ...[...[d.a, d.b, d.g].flatMap(v => [`C        ${net(d, v)}.0/24 is directly connected, GigabitEthernet0/1.${v}`, `L        ${net(d, v)}.1/32 is directly connected, GigabitEthernet0/1.${v}`]), `S        ${fixed}`].sort((x, y) => order(x) - order(y)),
  '      203.0.113.0/24 is variably subnetted, 2 subnets, 2 masks', 'C        203.0.113.0/30 is directly connected, GigabitEthernet0/0', 'L        203.0.113.2/32 is directly connected, GigabitEthernet0/0',
].join('\n');

/** Every kind of ticket: who writes what, what one sees, the repairs to choose from (the right one first), and how one can tell. */
const TICKETS = {
  gw: (d, rng) => {
    const ip = `${net(d, d.a)}.${rng.int(30, 90)}`, gw = rng.pick([`${net(d, d.b)}.1`, `${net(d, d.a)}.${rng.pick([10, 11, 12, 100])}`, `10.${swap(d.s)}.${d.a}.1`]);
    return {
      say: `"I can print on the office printer. But I cannot reach the ${d.h.srv} or the internet."`, body: [{ term: card(false, ip, FULL, gw), note: SHORT }],
      fix: [`Set the gateway to ${net(d, d.a)}.1`, 'Set the gateway to 203.0.113.1', 'Set the mask to 255.255.0.0', `Assign the port to VLAN ${d.b}`, 'Configure a default route on R1'],
      why: [`Address and mask are right, and the printer in the same subnet replies. The gateway is ${gw}. In the plan it is ${net(d, d.a)}.1.`, `The gateway has to be the router in the subnet of the PC. A default route on R1 would not bring back the ${d.h.srv}.`],
    };
  },
  mask: (d, rng) => {
    const ip = `${net(d, d.a)}.${rng.int(30, 90)}`, mask = rng.pick(['255.255.0.0', '255.255.0.0', '255.0.0.0']);
    return {
      say: `"The printer and the internet work. Only the ${d.h.srv} does not respond. At the next desk it does."`, body: [{ term: card(false, ip, mask, `${net(d, d.a)}.1`), note: SHORT }],
      fix: [`Set the mask to ${FULL}`, `Set the gateway to ${net(d, d.b)}.1`, `Set the mask to ${mask === '255.0.0.0' ? '255.255.0.0' : '255.0.0.0'}`, `Configure a route to ${net(d, d.b)}.0/24 on R1`, 'Permit the server in an access list'],
      why: [`The mask is ${mask}. So the PC treats ${net(d, d.b)}.10 as a neighbor, sends an ARP request for it and finds nobody. Addresses on the internet still look remote, so those packets go to the gateway.`, `All subnets in the plan are /24, which is ${FULL}. The next desk reaches the server, so R1 and its access lists are fine.`],
    };
  },
  wrongip: (d, rng) => {
    const n = rng.int(30, 90), port = rng.int(3, 20), typo = rng.chance(0.5), ip = typo ? `10.${swap(d.s)}.${d.a}.${n}` : `${net(d, d.b)}.${n}`, gw = typo ? `${net(d, d.a)}.1` : `${net(d, d.b)}.1`;
    return {
      say: typo ? '"Someone set up my PC manually yesterday. It cannot reach anything, not even the printer."' : `"I brought my PC with me from ${d.h.rooms}. Here it cannot reach anything, not even the printer."`,
      body: [{ term: card(false, ip, FULL, gw), note: SHORT }, { term: portLine(port, 'office, new PC', d.a) }],
      fix: [typo ? `Set an address from ${net(d, d.a)}.0/24` : `Set an address and gateway for VLAN ${d.a}`, ...(typo ? [`Set the gateway to 10.${swap(d.s)}.${d.a}.1`] : [`Set only the gateway to ${net(d, d.a)}.1`]), 'Set the mask to 255.255.0.0', `Assign the port to VLAN ${d.g}`, 'Shorten the lease time'],
      why: [`The address is static (DHCP: No): ${ip}. The port is in VLAN ${d.a}, as it should be, and the subnet there is ${net(d, d.a)}.0/24.`, typo ? `Two digits are transposed: 10.${swap(d.s)} instead of 10.${d.s}. The gateway is already right.` : 'Both values belong to the old room. The gateway alone does not help, because it has to be in the subnet of the PC.'],
    };
  },
  vlan: (d, rng) => {
    const port = rng.int(3, 20), ip = `${net(d, d.g)}.${rng.int(100, 149)}`;
    return {
      say: `"I moved to the desk by the window. The internet works there, but I cannot reach the ${d.h.srv}."`, body: [{ term: card(true, ip, FULL, `${net(d, d.g)}.1`), note: SHORT }, { term: portLine(port, 'office, window', d.g) }],
      fix: [`Assign the port to VLAN ${d.a}`, `Assign the port to VLAN ${d.b}`, `Type an address from VLAN ${d.a} into the PC`, `Expand the DHCP range of VLAN ${d.a}`, 'Permit this address in an access list'],
      why: [`DHCP assigned the PC ${ip}, an address for guests, because its port is in VLAN ${d.g}.`, `The offices are VLAN ${d.a}. With the port in this VLAN, the PC gets the right address by itself. A static address does not change the VLAN.`],
    };
  },
  dup: (d, rng) => {
    const own = ['02', '42', '1a', '00', ...hex(rng, 2)].join('-'), other = ['02', '42', '1a', ...hex(rng, 3)].join('-'), p = `${net(d, d.a)}.20`, at = [rng.int(10, 30), rng.int(34, 55)], two = rng.shuffle([own, other]);
    const ask = mac => `${WIN}arp -a | findstr ${p}\n  ${p.padEnd(22)}${mac}     dynamic`;
    return {
      say: '"The office printer works for a few minutes, then it is offline, then it works again."', body: [{ term: two.map(ask).join('\n\n'), note: `Typed twice, at 9:${at[0]} and at 9:${at[1]}. The label on the printer says ${own}.` }],
      fix: [`Give the device with ${other} a new IP address`, `Give the device with ${own} a new IP address`, 'Replace the cable of the printer', 'Clear the ARP table of the PC', `Move the printer to VLAN ${d.g}`],
      why: [`The same IP address, ${p}, first with one MAC address and then with another. So two devices reply for it.`, `${own} is the printer, and the plan gives it this address. The other device has to change. Look for ${other} in the MAC address table of the switch.`],
    };
  },
  pool: (d, rng) => {
    const long = rng.chance(0.5), here = long ? rng.int(9, 16) : 50;
    return {
      say: '"I am a visitor in the meeting room, and my laptop cannot get online. The others were here before me, and they are online."',
      body: [{ table: { title: `DHCP server, VLAN ${d.g}`, cols: ['What', 'Value'], rows: [['Range', `${net(d, d.g)}.100 to .149`], ['Leases in use', '50'], ['Lease time', long ? `${rng.pick([5, 7, 8, 10])} days` : '1 hour'], ['Devices seen in the last hour', String(here)], ...(long ? [] : [['Visitors expected today', String(rng.int(80, 120))]])] } }],
      fix: long ? ['Shorten the lease time', 'Restart the DHCP server', `Assign the port to VLAN ${d.a}`, 'Type an address from the range into the laptop', 'Expand the range by one address'] : ['Expand the range', 'Shorten the lease time', 'Restart the DHCP server', `Assign the port to VLAN ${d.a}`, 'Type an address from the range into the laptop'],
      why: ['The range has 50 addresses, .100 to .149, and all 50 are leased. The next device fails to obtain one.', long ? `Only ${here} devices are there. The other addresses are still leased to visitors who left days ago. With a lease of an hour or two they are free again in time.` : 'All 50 devices are really there, and the lease is already short. More visitors need more addresses, and the subnet has room above .149.'],
    };
  },
  defroute: d => ({
    say: '"Nobody in the building can get on the internet. Our own servers work."', body: [{ term: routes(d, `10.${d.t}.0.0/16 [1/0] via ${net(d, d.a)}.2`, false) }],
    fix: ['ip route 0.0.0.0 0.0.0.0 203.0.113.1', 'ip route 0.0.0.0 0.0.0.0 203.0.113.2', 'ip route 203.0.113.0 255.255.255.252 203.0.113.1', `ip route 10.${d.s}.0.0 255.255.0.0 203.0.113.1`, 'Set the gateway of all PCs to 203.0.113.1'],
    why: ['The first line says it: "Gateway of last resort is not set". R1 has no route for addresses on the internet.', 'A default route is 0.0.0.0 with the mask 0.0.0.0, and its next hop is the provider\'s router, 203.0.113.1. 203.0.113.2 is R1 itself.'],
  }),
  badroute: (d, rng) => {
    const kind = rng.pick(['hop', 'hop', 'net', 'mask']), to = `10.${d.t}.0.0/16`, via = `${net(d, d.a)}.2`, hop = rng.pick([`${net(d, d.b)}.2`, `${net(d, d.a)}.${rng.pick([12, 20, 22])}`]);
    const row = { hop: `${to} [1/0] via ${hop}`, net: `10.${swap(d.t)}.0.0/16 [1/0] via ${via}`, mask: `10.${d.t}.0.0/24 [1/0] via ${via}` }[kind];
    return {
      say: kind === 'mask' ? `"At ${d.h.far} we can reach the gate, 10.${d.t}.0.20, but not the office, 10.${d.t}.4.20. Everything else works."` : `"Nobody here can reach ${d.h.far}. The internet and our own servers work."`, body: [{ term: routes(d, row) }],
      fix: [`Correct the route: ${to} via ${via}`, `Correct the route: ${to} via 203.0.113.1`, `Correct the route: 10.${d.t}.0.0/24 via ${net(d, d.b)}.1`, `Add a default route via ${via}`, `Set the gateway of all PCs to ${via}`],
      why: [{ hop: `The route to ${to} is there, but its next hop is ${hop}. The router of ${d.h.far} is ${via}.`, net: `The route says 10.${swap(d.t)}.0.0/16. ${d.h.far[0].toUpperCase()}${d.h.far.slice(1)} has 10.${d.t}.0.0/16.`, mask: `The route covers only 10.${d.t}.0.0 to 10.${d.t}.0.255. The office, 10.${d.t}.4.20, matches only the default route.` }[kind], `The plan names both: the network ${to} and its router ${via}. Remove the incorrect route with \`no ip route\`, or it stays in the table.`],
    };
  },
  acl: (d, rng) => {
    const wiki = `${net(d, d.b)}.30`, m = () => `(${rng.int(40, 4000)} matches)`;
    return {
      say: `"From the offices we can ping the new wiki, ${wiki}, but its page (TCP 443) does not open. In ${d.h.rooms} it opens."`,
      body: [{ term: `R1#show access-lists OFFICE-IN\nExtended IP access list OFFICE-IN\n    10 permit udp any any eq bootps ${m()}\n    20 permit icmp any any ${m()}\n    30 permit tcp any host ${net(d, d.b)}.10 eq 443 ${m()}\n    40 deny ip any ${net(d, d.b)}.0 0.0.0.255 ${m()}\n    50 permit ip any any ${m()}`, note: `This inbound list checks what comes in from VLAN ${d.a}. ${net(d, d.b)}.10 is the ${d.h.srv}. The offices may open the wiki's page. Everything else in VLAN ${d.b} that is blocked for them now must remain blocked.` }],
      fix: [`35 permit tcp any host ${wiki} eq 443`, `45 permit tcp any host ${wiki} eq 443`, `35 permit icmp any host ${wiki}`, `35 permit udp any host ${wiki} eq 443`, 'no 40'],
      why: [`Line 30 permits only the ${d.h.srv}. The wiki matches line 40, which denies the rest of VLAN ${d.b}. Line 20 permits ping.`, `The new line must come before line 40, and a web page needs TCP. Without line 40 the offices would reach everything in VLAN ${d.b}.`],
    };
  },
  loop: (d, rng) => {
    const p = rng.int(5, 19), mac = `0242.1a00.${hex(rng, 2).join('')}`, m = rng.int(10, 48), s = rng.int(10, 24), flap = x => `09:${m}:${s + x}: %SW_MATM-4-MACFLAP_NOTIF: Host ${mac} in vlan ${d.a} is flapping\n between port Gi0/${p} and port Gi0/24`;
    return {
      say: '"Nobody in the building can work anymore. Even the phones are dead, and all lights on the switch flicker."', body: [{ term: `09:${m}:${s}: %LINK-3-UPDOWN: Interface GigabitEthernet0/${p}, changed state to up\n${flap(18)}\n${flap(23)}\n${flap(28)}`, note: 'Log of SW-A. Gi0/24 is the old link to SW-B.' }],
      fix: [`Unplug the cable from Gi0/${p}`, 'Restart SW-A', `Turn off the PC with ${mac}`, 'Clear the MAC address table of SW-A', `Enable PortFast on Gi0/${p}`],
      why: [`One MAC address jumps between Gi0/${p} and Gi0/24, again and again. Its frames go around in a loop.`, `It began seconds after the link on Gi0/${p} came up. Without this cable there is no loop. Then find out why spanning tree did not block it.`],
    };
  },
  root: (d, rng) => ({
    say: '"Since the new switch was installed, file transfers between the two server rooms have taken forever. Nothing is broken."',
    body: [`SW-A and SW-B are in the two server rooms and are connected at 10 Gbps, on Te0/1. SW-C is new. It has one 1 Gbps link to each of them. On SW-A it is Gi0/${d.up}.`, { term: `SW-A#show spanning-tree vlan ${d.b} | begin Interface\n${TREE}\n${leaf(`Gi0/${d.up}`, 'Root', 'FWD', 4, d.up)}\n${leaf('Te0/1', 'Altn', 'BLK', 2, 25)}` }],
    fix: rng.pick([['A', 'C'], ['B', 'C']]).map(x => `Priority 4096 for VLAN ${d.b} on SW-${x}`).concat([`Priority 61440 for VLAN ${d.b} on SW-A`, 'no shutdown on Te0/1', 'Set Te0/1 to 1 Gbps manually']),
    why: [`SW-A reaches the root bridge through Gi0/${d.up}, so SW-C is the root. The fast link on Te0/1 is only the redundant path.`, 'The lowest priority wins. The root belongs in a server room, where the fast link is. Te0/1 is not shut down. It is blocked, and it will forward again by itself.'],
  }),
};
const ONE = ['gw', 'mask', 'wrongip', 'vlan'], MORE = ['dup', 'pool', 'defroute', 'badroute', 'acl', 'loop', 'root'];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], DESKS = ['front desk', 'accounting', 'mail room', 'back office', 'reception', 'archive', 'purchasing'];
function tickets(rng) {
  const [a, b, g] = rng.some([10, 20, 30, 40, 50, 60, 70, 80], 3), pick2 = () => { for (;;) { const n = rng.int(21, 98); if (n % 10 && n % 11) return n; } };
  const d = { h: rng.pick(HOUSES), a, b, g, s: pick2(), up: rng.int(21, 23) };
  do d.t = pick2(); while ([d.s, swap(d.s)].includes(d.t) || swap(d.t) === d.s);
  const where = rng.some(DESKS, 4), days = rng.some(DAYS, 4).sort((x, y) => DAYS.indexOf(x) - DAYS.indexOf(y)), kinds = rng.shuffle([...rng.some(ONE, 2), ...rng.some(MORE, 2)]);
  d.list = kinds.map((kind, i) => { const t = TICKETS[kind](d, rng); return { kind, day: days[i], desk: kind === 'pool' ? 'meeting room' : where[i], say: t.say, body: t.body, right: t.fix[0], fixes: rng.shuffle(t.fix), why: t.why }; });
  return d;
}

// ------------------------------------------------------------------ rounds
const SITES = [['The branch office of the tram company', 'OFFICE', 'DEPOT', 'in the depot', 'timetable'], ['The laboratory of the hospital', 'OFFICE', 'LAB', 'in the lab', 'results'], ['The harbor office', 'OFFICE', 'CRANES', 'at the cranes', 'berth plan'], ['The visitor center of the waterworks', 'OFFICE', 'TOURS', 'at the tour desk', 'tour plan'], ['The restoration workshop of the museum', 'OFFICE', 'STUDIO', 'in the studio', 'catalog']];
const WRONG = {
  port: 'a switch port in the wrong VLAN', trunk: 'a trunk that does not allow a VLAN', gone: 'a VLAN that does not exist on a switch', tag: 'an incorrect VLAN ID on R1', addr: 'an incorrect IP address on R1', def: 'a missing default route', list: 'an access list that blocks too much', gate: 'an incorrect default gateway', mask: 'an incorrect subnet mask', twice: 'a duplicate IP address',
};
const PORTAL = '10.0.5.80', LIST = d => `${d.nb}-IN`;
const at = d => ({ srv: `10.${d.s}.${d.a}.10`, pca: `10.${d.s}.${d.a}.${d.ha}`, pcb: `10.${d.s}.${d.b}.${d.hb}`, ga: `10.${d.s}.${d.a}.1`, gb: `10.${d.s}.${d.b}.1`, out: `172.16.${d.s}.1`, own: `172.16.${d.s}.2` });
/** The lines of the access list: [number, action, protocol, target ('srv' or a last number, 'net', 'any'), port]. */
const GOOD = [[10, 'permit', 'icmp', 'srv'], [20, 'permit', 'tcp', 'srv', 80], [30, 'deny', 'ip', 'net'], [40, 'permit', 'ip', 'any']];
const aclLine = (d, [, act, proto, to, port]) => `${act} ${proto} 10.${d.s}.${d.b}.0 0.0.0.255 ${to === 'any' ? 'any' : to === 'net' ? `10.${d.s}.${d.a}.0 0.0.0.255` : `host 10.${d.s}.${d.a}.${to === 'srv' ? 10 : to}`}${port ? ` eq ${port === 80 ? 'www' : port}` : ''}`;
const subif = (d, v) => `interface Gi0/1.${v}`;
/** The faults. cause, dev: the answers; ok: which tasks are met from the start (a: PC-A, i: PC-B outside, p: PC-B and the page); fix: device and commands; seen: where the console shows it. */
const FAULTS = {
  portB: d => ({ cause: 'port', dev: 'SW2', ok: 'a', fix: ['SW2', `interface Gi0/${d.pb}`, `switchport access vlan ${d.b}`], seen: `\`show vlan brief\` on SW2 lists Gi0/${d.pb} under VLAN ${d.a}. PC-B has an address from VLAN ${d.b}.` }),
  portA: d => ({ cause: 'port', dev: 'SW1', ok: 'ip', fix: ['SW1', `interface Gi0/${d.pa}`, `switchport access vlan ${d.a}`], seen: `\`show vlan brief\` on SW1 lists Gi0/${d.pa} under VLAN ${d.b}. PC-A has an address from VLAN ${d.a}.` }),
  trunk1: d => ({ cause: 'trunk', dev: 'SW1', ok: 'a', fix: ['SW1', `interface ${d.end}`, `switchport trunk allowed vlan add ${d.b}`], seen: `\`show interfaces trunk\` on SW1 allows only VLAN ${d.a} on ${d.end}. The frames of VLAN ${d.b} stop there.` }),
  trunk2: d => ({ cause: 'trunk', dev: 'SW2', ok: 'a', fix: ['SW2', 'interface Gi0/12', `switchport trunk allowed vlan add ${d.b}`], seen: `\`show interfaces trunk\` on SW2 allows only VLAN ${d.a} on Gi0/12. The frames of PC-B do not leave the switch.` }),
  gone1: d => ({ cause: 'gone', dev: 'SW1', ok: 'a', fix: ['SW1', `vlan ${d.b}`, `name ${d.nb}`], seen: `\`show vlan brief\` on SW1 has no VLAN ${d.b}. The trunks allow it, but a switch forwards only VLANs that exist on it.` }),
  gone2: d => ({ cause: 'gone', dev: 'SW2', ok: 'a', fix: ['SW2', `vlan ${d.b}`, `name ${d.nb}`], seen: `\`show vlan brief\` on SW2 has no VLAN ${d.b}. The port of PC-B belongs to it, so it forwards nothing.` }),
  tag: d => ({ cause: 'tag', dev: 'R1', ok: 'a', fix: ['R1', subif(d, d.b), `encapsulation dot1Q ${d.b}`, `ip address ${at(d).gb} ${FULL}`], seen: `In \`show running-config\`, Gi0/1.${d.b} has \`encapsulation dot1Q ${d.odd}\`. The name of a subinterface does not matter. This VLAN ID does.` }),
  addr: d => ({ cause: 'addr', dev: 'R1', ok: 'a', fix: ['R1', subif(d, d.b), `ip address ${at(d).gb} ${FULL}`], seen: `\`show ip interface brief\` gives Gi0/1.${d.b} the address 10.${d.s}.${d.odd}.1. The gateway of PC-B is ${at(d).gb}.` }),
  def: d => ({ cause: 'def', dev: 'R1', ok: 'p', fix: ['R1', `ip route 0.0.0.0 0.0.0.0 ${at(d).out}`], seen: '`show ip route` on R1 says "Gateway of last resort is not set". No route matches 10.0.5.80.' }),
  gate: d => ({ cause: 'gate', dev: 'SRV', ok: 'ai', fix: ['SRV', `ip route replace default via ${at(d).ga}`], shell: true, seen: `\`ip route\` on SRV sends everything for other subnets to 10.${d.s}.${d.a}.${d.bad}. PC-A is a neighbor and needs no gateway. The replies to PC-B are lost.`, more: ' To keep it after a restart, change the file in `/etc/netplan` as well.' }),
  order: d => ({ cause: 'list', dev: 'R1', ok: 'ai', lines: [[10, 'deny', 'ip', 'net'], [20, 'permit', 'icmp', 'srv'], [30, 'permit', 'tcp', 'srv', 80], [40, 'permit', 'ip', 'any']], fix: ['R1', `ip access-list extended ${LIST(d)}`, 'no 10', `35 ${aclLine(d, GOOD[2])}`], seen: `In \`show access-lists\` the deny for VLAN ${d.a} is at the top and matches everything for SRV. The two permits below it are never reached.` }),
  port: d => ({ cause: 'list', dev: 'R1', ok: 'ai', lines: GOOD.map(l => (l[0] === 20 ? [20, 'permit', 'tcp', 'srv', 443] : l)), fix: ['R1', `ip access-list extended ${LIST(d)}`, 'no 20', `20 ${aclLine(d, GOOD[1])}`], seen: 'In `show access-lists`, line 20 permits port 443 to SRV. The page is on port 80, which the list calls "www". So line 30 denies it. Line 10 permits a ping.' }),
  host: d => ({ cause: 'list', dev: 'R1', ok: 'ai', lines: GOOD.map(l => (l[0] === 20 ? [20, 'permit', 'tcp', 110, 80] : l)), fix: ['R1', `ip access-list extended ${LIST(d)}`, 'no 20', `20 ${aclLine(d, GOOD[1])}`], seen: `In \`show access-lists\`, line 20 permits the page of 10.${d.s}.${d.a}.110. SRV has .10. So line 30 denies it. Line 10 permits a ping.` }),
  miss: d => ({ cause: 'list', dev: 'R1', ok: 'ai', lines: GOOD.filter(l => l[0] !== 20), fix: ['R1', `ip access-list extended ${LIST(d)}`, `20 ${aclLine(d, GOOD[1])}`], seen: 'In `show access-lists`, only ping to SRV is permitted. The page needs a line of its own, before the deny.' }),
};
const DEAL = ['portB', 'portA', 'trunk1', 'trunk1', 'trunk2', 'gone1', 'gone2', 'tag', 'addr', 'def', 'def', 'gate', 'gate', 'order', 'port', 'host', 'miss'];
const COMPLAINT = { // by what works from the start
  a: d => `"${d.room[0].toUpperCase()}${d.room.slice(1)} nothing works on PC-B: no ${d.page}, no internet. In the office everything is fine."`, ip: d => `"In the office nothing works on PC-A: no ${d.page}, no internet. ${d.room[0].toUpperCase()}${d.room.slice(1)} everything is fine."`,
  p: d => `"Nobody can get on the internet, neither on PC-A nor on PC-B. The page with the ${d.page} on our own server opens."`, ai: d => `"PC-B cannot open the page with the ${d.page} on SRV. PC-A can. The internet works on both."`,
};
const plan = d => svg(640, 280, 'R1 leads to the main building and, over a trunk, to switch SW1. PC-A and the server SRV are connected to SW1. A second trunk leads from SW1 to SW2, where PC-B is connected.',
  zone(136, 6, 500, 268, 'this building'), line(78, 78, 178, 78, 'k'), line(230, 78, 342, 78, 'k'), line(394, 78, 514, 78, 'k'), line(358, 96, 300, 194, 'k'), line(378, 96, 436, 194, 'k'), line(540, 96, 540, 194, 'k'),
  dev('cloud', 52, 78, ['main building']), dev('router', 204, 78, 'R1'), dev('switch', 368, 78, 'SW1', { up: true }), dev('switch', 540, 78, 'SW2', { up: true }), dev('pc', 292, 212, ['PC-A', `VLAN ${d.a}`]), dev('server', 444, 212, ['SRV', `VLAN ${d.a}`]), dev('pc', 540, 212, ['PC-B', `VLAN ${d.b}`]),
  ...[[172, 70, 'Gi0/0', 'end'], [236, 70, 'Gi0/1', 'start'], [336, 70, 'Gi0/1', 'end'], [400, 70, 'Gi0/12', 'start'], [508, 70, 'Gi0/12', 'end'], [316, 148, `Gi0/${d.pa}`, 'end'], [420, 148, `Gi0/${d.ps}`, 'start'], [550, 148, `Gi0/${d.pb}`, 'start']].map(([x, y, s, anchor]) => text(x, y, s, { size: 12.5, anchor })),
  text(286, 97, 'trunk', { size: 12.5, cls: 'q' }), text(454, 97, 'trunk', { size: 12.5, cls: 'q' }));
const page = body => ({ kind: 'web', unit: 'nginx', active: true, listen: [{ proto: 'tcp', port: 80 }], sites: [{ names: ['srv'], routes: { '/': { status: 200, body } }, default: true }] });

export default [
  {
    id: 'service-desk', title: 'A week at the help desk', on: ['gw', 'mask', 'wrongip', 'vlan', 'dupip', 'pool', 'defroute', 'table', 'acl', 'loop', 'root'], minutes: 11, exam: true,
    make: tickets,
    brief: d => [`Four tickets from ${d.h.place}, from four days. Each of them has one cause. A technician has already taken a look and added the evidence.`, `Compare it with the plan. For each ticket, choose the cause and the fix that solves it for good. All four users work in the offices, VLAN ${d.a}, unless the ticket says otherwise.`],
    shows: d => [
      { title: 'The plan', body: [{ table: { cols: ['VLAN', 'Network', 'Gateway (R1)'], rows: [[d.a, 'OFFICE'], [d.b, d.h.b], [d.g, 'GUEST']].sort((x, y) => x[0] - y[0]).map(([v, n]) => [`${v} ${n}`, `${net(d, v)}.0/24`, `${net(d, v)}.1`]), mono: [1, 2] } },
        { ul: ['DHCP assigns .100 to .149 in each of these networks.', `Static addresses: office printer ${net(d, d.a)}.20, ${d.h.srv} ${net(d, d.b)}.10.`, 'R1 is 203.0.113.2 on the link to the provider. The provider\'s router is 203.0.113.1.', `${d.h.far[0].toUpperCase()}${d.h.far.slice(1)} has the network 10.${d.t}.0.0/16. Its router is ${net(d, d.a)}.2.`] }] },
      ...d.list.map((t, i) => ({ title: `Ticket ${i + 1}: ${t.day}, ${t.desk}`, body: [t.say, ...t.body] })),
    ],
    form: d => d.list.flatMap((t, i) => [{ key: `cause${i + 1}`, label: `Ticket ${i + 1}, ${t.desk}: the cause`, pick: Object.values(CAUSES) }, { key: `fix${i + 1}`, label: `Ticket ${i + 1}, ${t.desk}: the fix`, pick: t.fixes }]),
    key: d => Object.fromEntries(d.list.flatMap((t, i) => [[`cause${i + 1}`, CAUSES[t.kind]], [`fix${i + 1}`, t.right]])),
    why: d => Object.fromEntries(d.list.flatMap((t, i) => [[`cause${i + 1}`, t.why[0]], [`fix${i + 1}`, t.why[1]]])),
  },

  {
    id: 'rounds', title: 'One complaint, a whole building to search', on: ['vlan', 'table', 'defroute', 'acl', 'gw'], minutes: 12, exam: true, console: ['R1', 'SW1', 'SW2', 'SRV', 'PC-A', 'PC-B'],
    make(rng) {
      const [a, b, odd] = rng.some([10, 20, 30, 40, 50, 60, 70, 80], 3), [pa, ps] = rng.some([2, 3, 4, 5, 6, 7, 8, 9], 2), [house, na, nb, room, what] = rng.pick(SITES);
      return { kind: rng.pick(DEAL), s: rng.int(20, 220), a, b, odd, pa, ps, pb: rng.int(2, 9), ha: rng.int(21, 90), hb: rng.int(21, 90), bad: rng.pick([11, 100, 254]), end: rng.pick(['Gi0/1', 'Gi0/12']), house, na, nb, room, page: what };
    },
    net: d => {
      const f = FAULTS[d.kind](d), k = d.kind, A = at(d), both = [d.a, d.b], vl = { [d.a]: d.na, [d.b]: d.nb }, less = { [d.a]: d.na }, tr = (bad, desc) => ({ trunk: bad ? [d.a] : both, desc });
      const e = lab({
        R1: { router: { 'Gi0/0': { ip: `${A.own}/30`, desc: 'main building' }, 'Gi0/1': { desc: 'to SW1' }, [`Gi0/1.${d.a}`]: { vlan: d.a, ip: `${A.ga}/24` }, [`Gi0/1.${d.b}`]: { vlan: k === 'tag' ? d.odd : d.b, ip: k === 'addr' ? `10.${d.s}.${d.odd}.1/24` : `${A.gb}/24`, aclIn: LIST(d) } }, routes: k === 'def' ? [] : [['0.0.0.0/0', A.out]] },
        MAIN: { router: { 'Gi0/0': `${A.out}/30`, 'Gi0/1': '10.0.5.1/24' }, routes: [[`10.${d.s}.0.0/16`, A.own]] },
        SW1: { switch: { 'Gi0/1': tr(k === 'trunk1' && d.end === 'Gi0/1', 'to R1'), 'Gi0/12': tr(k === 'trunk1' && d.end === 'Gi0/12', 'to SW2'), [`Gi0/${d.pa}`]: { access: k === 'portA' ? d.b : d.a, desc: 'PC-A', portfast: true }, [`Gi0/${d.ps}`]: { access: d.a, desc: 'SRV', portfast: true } }, vlans: k === 'gone1' ? less : vl },
        SW2: { switch: { 'Gi0/12': tr(k === 'trunk2', 'to SW1'), [`Gi0/${d.pb}`]: { access: k === 'portB' ? d.a : d.b, desc: 'PC-B', portfast: true } }, vlans: k === 'gone2' ? less : vl },
        'PC-A': { pc: 'windows', ip: `${A.pca}/24`, gw: A.ga }, 'PC-B': { pc: 'windows', ip: `${A.pcb}/24`, gw: A.gb },
        SRV: { pc: 'linux', ip: `${A.srv}/24`, gw: k === 'gate' ? `10.${d.s}.${d.a}.${d.bad}` : A.ga, listen: ['tcp/22'] }, PORTAL: { pc: 'linux', ip: `${PORTAL}/24`, gw: '10.0.5.1', listen: ['tcp/22'] },
      }, ['R1 Gi0/0 - MAIN Gi0/0', 'PORTAL - MAIN Gi0/1', 'R1 Gi0/1 - SW1 Gi0/1', 'SW1 Gi0/12 - SW2 Gi0/12', `PC-A - SW1 Gi0/${d.pa}`, `SRV - SW1 Gi0/${d.ps}`, `PC-B - SW2 Gi0/${d.pb}`]);
      const D = e.s.devices, house = n => ({ addr: parseIp(`10.${d.s}.${n}.0`), wild: 255 }), to = t => (t === 'any' ? { any: true } : t === 'net' ? house(d.a) : { addr: parseIp(`10.${d.s}.${d.a}.${t === 'srv' ? 10 : t}`), wild: 0 });
      D.SRV.services.web = page(`The ${d.page}.`);
      D.PORTAL.services.web = page('The main building\'s portal.');
      D.R1.acls[LIST(d)] = { kind: 'extended', entries: (f.lines || GOOD).map(([seq, action, proto, t, port]) => ({ seq, action, proto, src: house(d.b), sop: null, dst: to(t), dop: port ? { op: 'eq', ports: [port] } : null, icmpType: null, log: false })) };
      e.changed();
      return e;
    },
    brief: d => [`${d.house} has one router and two switches. Someone calls: ${COMPLAINT[FAULTS[d.kind](d).ok](d)}`, 'The drawing and the table show how everything is meant to be. **One thing in the network is different.** Find it, fix it, and answer the two questions at the end. Cables, PC-A and PC-B are as planned.'],
    shows: d => {
      const A = at(d);
      return [{ svg: plan(d), cap: 'Consoles for all devices in this building are below. You have no access to the main building.' }, { title: 'The plan', body: [{ table: { cols: ['Device', 'VLAN', 'Address', 'Gateway'], rows: [['PC-A', `${d.a} ${d.na}`, `${A.pca}/24`, A.ga], ['SRV', `${d.a} ${d.na}`, `${A.srv}/24`, A.ga], ['PC-B', `${d.b} ${d.nb}`, `${A.pcb}/24`, A.gb]], mono: [2, 3] } },
        { ul: ['The gateways are on R1, on the subinterfaces of Gi0/1. Both VLANs exist on both switches, and both trunks carry them.', `Traffic for anything outside this building, including the internet, goes to the main building, ${A.out}. For testing there is PORTAL, ${PORTAL}.`, `The access list ${LIST(d)} on R1 has a purpose: hosts in VLAN ${d.b} may only ping SRV and open its web page, \`http://${A.srv}\`, TCP port 80. Nothing else in VLAN ${d.a} can be reached from there. Everything outside this building is permitted.`] }] }];
    },
    form: () => [{ key: 'cause', label: 'What was wrong at the start?', pick: Object.values(WRONG) }, { key: 'dev', label: 'On which device?', pick: ['R1', 'SW1', 'SW2', 'SRV', 'PC-A', 'PC-B'] }],
    key: d => { const f = FAULTS[d.kind](d); return { cause: WRONG[f.cause], dev: f.dev }; },
    why: d => { const f = FAULTS[d.kind](d); return { cause: f.seen, dev: `The fix was on ${f.dev}: ${f.fix.slice(1).map(c => `\`${c}\``).join(', then ')}.${f.more || ''}` }; },
    tasks: d => {
      const f = FAULTS[d.kind](d), A = at(d), how = `On ${f.dev}: ${f.fix.slice(1).map(c => `\`${c}\``).join(', then ')}.`, was = x => f.ok.includes(x), stay = 'This worked from the start. If it no longer does, your change has gone too far.';
      return [
        { key: 'a', keep: was('a'), text: 'PC-A opens the page on SRV and reaches PORTAL.', check: e => reach(e, 'PC-A', A.srv, 'tcp', 80) && reach(e, 'PC-A', PORTAL), why: was('a') ? stay : how },
        { key: 'i', keep: was('i'), text: 'PC-B reaches PORTAL.', check: e => reach(e, 'PC-B', PORTAL), why: was('i') ? stay : how },
        { key: 'p', keep: was('p'), text: 'PC-B opens the page on SRV (TCP 80).', check: e => reach(e, 'PC-B', A.srv, 'tcp', 80), why: was('p') ? stay : how },
        { key: 'shut', keep: true, text: `From PC-B, nothing else in VLAN ${d.a} can be reached.`, check: e => !reach(e, 'PC-B', A.pca) && !reach(e, 'PC-B', A.srv, 'tcp', 22), why: `The access list ${LIST(d)} is there for that. A \`permit ip any any\` at the top would permit everything.` },
      ];
    },
    solve: d => { const { fix, shell } = FAULTS[d.kind](d), [who, ...cmds] = fix; return [shell ? [who, ...cmds] : [who, 'enable', 'configure terminal', ...cmds, 'end']]; },
  },
];
