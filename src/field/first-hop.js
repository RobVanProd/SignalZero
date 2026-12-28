import { address, check, number, path, pick, prefix, table, toggle } from './instruments.js';
import { fmtIp, fmtMask, inSubnet, networkOf, parseCidr, parseIp } from '../engine/ipv4.js';
import { jackPaths, hostPaths, leasePath, namePaths, sessionPath } from './signals.js';

const leadOptions = ['Empty', 'Switch Gi1', 'Switch Gi2', 'Switch Gi3', 'Console'];
const roles = ['Records', 'Paging', 'Visitors'];

// A passive panel has no forwarding logic. Model the endpoints and check all
// services, including the ones a plausible-looking repatch might disconnect.
function patch(n) {
  const jacks = [11, 12, 13].map(i => 'P' + (i + 3 * n));
  const outlets = roles.map((_, i) => roles[(i + n) % 3]);
  const ports = [['Records', 'Paging', 'Visitors'], ['Paging', 'Visitors', 'Records'], ['Visitors', 'Records', 'Paging'], ['Records', 'Visitors', 'Paging']][n % 4];
  const cords = outlets.map(role => leadOptions[1 + ports.indexOf(role)]);
  const fault = n % 3;
  const live = outlets.map((_, i) => i !== fault);
  const disabled = ports.indexOf(outlets[fault]);
  return {
    ticket: 'The ' + outlets[fault].toLowerCase() + ' desk moved. Restore it without interrupting the two other outlets. Only the right switch network can deliver its service.',
    facts: [
      ['Cable labels', jacks.map((j, i) => j + ' → ' + outlets[i]).join('  /  ')],
      ['Switch plan', ports.map((v, i) => 'Gi' + (i + 1) + ' → ' + v).join('  /  ')],
      ['Line test', 'All three permanent runs pass. The console socket is for management, with no Ethernet carrier.'],
    ],
    fields: [
      ...jacks.map((j, i) => pick('p' + i, j + ' patch lead', leadOptions, live[i] ? cords[i] : n % 2 ? 'Console' : 'Empty', cords[i])),
      toggle('admin', 'Gi' + (disabled + 1) + ' administrative state', false, true),
    ],
    read(c) {
      const wires = jacks.map((_, i) => c['p' + i]);
      const lines = wires.map(w => {
        const p = leadOptions.indexOf(w) - 1;
        if (!ports[p]) return ['No carrier', '—'];
        if (wires.filter(x => x === w).length > 1) return ['Port occupied twice', '—'];
        if (p === disabled && !c.admin) return ['Disabled', '—'];
        return ['1 Gb/s', ports[p]];
      });
      return {
        follow: jackPaths(jacks, outlets, wires, lines),
        diagram: table(['Jack', 'Patch', 'Link', 'Network'], lines.map(([link, lan], i) => [jacks[i], wires[i], link, lan])),
        tests: lines.map(([link, lan], i) => check(outlets[i] + ' outlet', lan === outlets[i],
          lan === outlets[i] ? 'Service reachable at 1 Gb/s' : lan === '—' ? link : 'Carrier up on ' + lan,
          link === 'Disabled' ? 'The switch port is administratively down. Allow it to negotiate with the connected device.' :
            link === 'Port occupied twice' ? 'One switch port takes one physical cord. Restore the other outlet first.' :
            'Follow the cable label through the panel. Find that service on the switch plan and enable its port.')),
      };
    },
  };
}

function gateway(n) {
  const len = [26, 27, 25, 28][n % 4];
  const block = 2 ** (32 - len), net = parseIp('10.' + (60 + n) + '.8.0') + (n % 2 ? 256 - block : 0);
  const pc = net + 4, printer = net + block - 3, router = net + (n % 2 ? block - 2 : 1);
  const remote = net + (n % 2 ? -3 : block + 3);
  const bad = fmtIp(net + 2);
  return {
    ticket: 'A desk image came from another floor. Make local printing and off-subnet chart retrieval work with the assigned network. This desk uses only a connected route and a default route.',
    facts: [['Your desk', fmtIp(pc) + ' on ' + fmtIp(net) + '/' + len], ['Printer', fmtIp(printer) + ' on this Ethernet segment'],
      ['Router LAN port', fmtIp(router) + ' · proxy ARP off, so it answers only for its own address'], ['Records server', fmtIp(remote) + ' beyond the router']],
    fields: [
      number('bits', 'Prefix length', 16, 30, n % 2 ? 29 : 24, len, 'bits'),
      address('gateway', 'Default gateway', bad, fmtIp(router)),
    ],
    read(c) {
      const gw = parseIp(c.gateway), local = ip => inSubnet(ip, pc, c.bits);
      const nh = ip => local(ip) ? ip : gw;
      const print = local(printer), outside = !local(remote);
      const reachable = local(gw) && gw === router;
      const server = outside && reachable;
      return {
        follow: hostPaths(pc, c.bits, printer, remote, gw, print, outside, reachable),
        diagram: table(['Destination', 'Route', 'ARP target'], [printer, remote].map(ip => [fmtIp(ip), local(ip) ? 'On link' : 'Default', local(nh(ip)) ? fmtIp(nh(ip)) : 'No local next hop'])),
        tests: [
          check('Connected route', c.bits === len, fmtIp(networkOf(pc, c.bits)) + '/' + c.bits + ' · ' + fmtMask(c.bits), 'Match the prefix assigned to this Ethernet segment. More prefix bits make a smaller local network.'),
          check('Print locally', print, print ? 'Direct frame to printer' : 'Sent toward the gateway', 'The printer should be inside the connected route. A prefix that is too long can put it outside.'),
          check('Router responds to ARP', reachable, !local(gw) ? 'Gateway off link' : reachable ? 'Router MAC learned' : 'No router at ' + c.gateway, 'Use the address of the router interface on the desk network. A server address cannot forward this traffic.'),
          check('Fetch chart', server, server ? 'HTTPS 200 via ' + c.gateway : !outside ? 'ARP for distant server times out' : 'No working next hop', 'The desk must ARP for its gateway when the destination is remote. A prefix that is too short makes the server appear local.'),
        ],
      };
    },
  };
}

function leases(n) {
  const network = '10.' + (30 + n) + '.20.', server = '10.' + (30 + n) + '.10.10', gateway = network + (1 + n);
  const fixed = 10 + n * 2, count = 17 + n * 3, stop = 62;
  return {
    ticket: 'Staff carts on a new VLAN cannot complete their morning check-in. Get every cart a lease, protect the fixed equipment and give the carts a way off the floor.',
    facts: [['VLAN 20', network + '0/26 · gateway ' + gateway], ['Reserved', '.1 through .' + fixed + ' are static. .63 is broadcast.'], ['Carts', count + ' active at the same time'], ['DHCP server', server + ' on VLAN 10']],
    fields: [
      address('relay', 'VLAN 20 relay destination', '10.' + (30 + n) + '.10.99', server),
      number('first', 'Pool start', 1, 254, 5, fixed + 1, 'last octet'),
      number('last', 'Pool end', 1, 254, 24, fixed + count, 'last octet'),
      address('option', 'Option 3 · router', network + '254', gateway),
    ],
    read(c) {
      const relay = c.relay === server;
      const safe = c.first > fixed && c.last <= stop && c.first <= c.last;
      const capacity = Math.max(0, c.last - c.first + 1);
      // The lab server refuses an unsafe scope so a test never grants a duplicate lease.
      const leased = safe && relay ? Math.min(capacity, count) : 0;
      const use = leased > 0 && c.option === gateway;
      return {
        follow: leasePath(network, c.relay, server, gateway, c.first, c.option, relay, safe, leased, count),
        diagram: path(['Discover', 'Broadcast', true], ['Offer', leased ? network + c.first : 'None', !!leased], ['Request', leased ? 'Selected' : 'Waiting', !!leased], ['ACK', leased ? leased + ' leases' : 'Waiting', !!leased]),
        tests: [
          check('Relay log', relay, relay ? 'Discover via ' + gateway : 'No Discover at server', 'A local broadcast stops at a router. Forward it to the server on the other subnet.'),
          check('Scope validation', safe, safe ? capacity + ' usable leases' : 'Pool rejected', 'Choose an inclusive interval above the last static address and below the broadcast address.'),
          check('All carts renew', leased === count, leased + '/' + count + ' leases', 'The number of addresses is end minus start plus one. Both endpoints count.'),
          check('Reach the records subnet', use, use ? 'Forwarded via ' + c.option : leased ? 'Router ' + c.option + ' unreachable' : 'No usable lease', 'The relay destination is the server. Option 3 goes to the client and must name its local router.'),
        ],
      };
    },
  };
}

function names(n) {
  const domain = ['beds', 'lab', 'dispatch', 'board'][n % 4] + '.ops.example';
  const subnet = '10.50.' + (n + 10) + '.', retired = subnet + 19, live = subnet + (24 + 3 * n);
  const oldSerial = 2026120100 + n * 100, seconds = 110 + n * 25;
  return {
    ticket: 'The application moved, but some staff still see the retired site. Publish the new IPv4 address to a secondary DNS server and get the desk reading the new site within 60 seconds.',
    facts: [['Name', domain], ['Old and new', retired + ' → ' + live + ' · both answer ping'], ['Secondary', 'Pulls a new zone only when its serial increases from ' + oldSerial], ['Resolver', 'Existing desk cache has ' + seconds + ' s left. This lab permits a local cache flush.']],
    fields: [
      address('a', 'Primary A record', retired, live),
      number('serial', 'Primary SOA serial', 1, 2147483647, oldSerial, oldSerial + 1),
      pick('flush', 'Client action after transfer', ['Keep cached answer', 'Flush the desk cache'], 'Keep cached answer', 'Flush the desk cache'),
    ],
    read(c) {
      // Rehearse from the same snapshot on each deploy. The secondary is the desk resolver.
      const changed = c.serial > oldSerial, reply = changed ? c.a : retired;
      const cached = c.flush === 'Keep cached answer', target = cached ? retired : reply;
      return {
        follow: namePaths(domain, live, retired, c.a, c.serial, oldSerial, changed, reply, seconds, cached, target),
        diagram: table(['Lookup', 'Address', 'Source'], [['Zone file', c.a, 'Primary'], ['nslookup', reply, 'Secondary'], ['Browser', target, cached ? 'Cache' : 'Fresh query']]),
        tests: [
          check('Zone transfer', changed, changed ? 'Serial ' + c.serial + ' loaded' : 'Still serving ' + oldSerial, 'Secondaries compare the SOA serial before requesting newer zone data. Increment the published value.'),
          check('Direct DNS query', reply === live, domain + ' → ' + reply, 'An A record maps a name to an IPv4 address. Use the live server address on the primary.'),
          check('Desk opens current site', target === live, target === live ? 'HTTP 200 · current charts' : target === retired ? 'HTTP 200 · retired notice' : 'Connection timed out', 'A correct DNS query can coexist with a stale browser path. The old time to live exceeds the recovery window. Invalidate this desk’s cache after publishing.'),
        ],
      };
    },
  };
}

function layers(n) {
  const port = [8443, 9443, 443, 7443][n % 4], app = 'gate' + (n + 1) + '.ops.example';
  const vip = '10.61.' + (n + 5) + '.10', subnet = '10.61.' + (n + 5) + '.0/24';
  return {
    ticket: 'The gateway host answers ping. Admissions still needs a secure path to its new URL. Run the request through the firewall, transport listener and TLS service. Leave the management address private.',
    facts: [['Published URL', 'https://' + app + ':' + port + '/admit'], ['Name service', app + ' → ' + vip], ['Policy', 'Only this service address and TCP port may be exposed. No HTTP/3 on this client.'], ['Also on subnet', 'Private admin UI on ' + subnet.replace('0/24', '9') + ' at the same port']],
    fields: [
      prefix('dst', 'Firewall destination', subnet, vip + '/32', 'A /32 selects one IPv4 address.'),
      pick('protocol', 'Allowed transport', ['TCP', 'UDP'], 'UDP', 'TCP'),
      number('permit', 'Permitted destination port', 1, 65535, 80, port),
      number('listener', 'TLS listener port', 1, 65535, 8080, port),
      pick('cert', 'Certificate name', [app, 'internal.ops.example', 'old.ops.example'], 'old.ops.example', app),
    ],
    read(c) {
      const rule = parseCidr(c.dst);
      const allowed = c.protocol === 'TCP' && c.permit === port && inSubnet(parseIp(vip), rule.ip, rule.len);
      const handshake = allowed && c.listener === port, tls = handshake && c.cert === app;
      const scoped = rule.len === 32 && rule.ip === parseIp(vip);
      const span = c.dst + ' matches ' + (rule.len === 32 ? '1 address' : (2 ** (32 - rule.len)) + ' addresses');
      return {
        follow: sessionPath(app, vip, port, allowed, handshake, tls, span, scoped),
        diagram: path(['L3', 'Echo reply', true], ['L4', !allowed ? 'Timeout' : handshake ? 'SYN-ACK' : 'Reset', handshake], ['TLS', !handshake ? 'Waiting' : tls ? 'Valid' : 'Wrong name', tls], ['L7', tls ? 'HTTP 200' : 'No request', tls]),
        tests: [
          check('Firewall log', allowed, (allowed ? 'ALLOW ' : 'DROP ') + 'TCP → ' + vip + ':' + port, 'A successful ICMP echo proves an IP path. The URL uses a separate TCP destination port.'),
          check('Private addresses stay private', scoped, span, 'Match only the advertised host with a /32. A subnet rule could expose the other application.'),
          check('TCP handshake', handshake, !allowed ? 'No response' : handshake ? 'Connection established' : 'Host sent RST', 'An allowed SYN still needs a listener on that port. A reset can be evidence of a closed port.'),
          check('HTTPS request', tls, !handshake ? 'Never reached TLS' : tls ? 'HTTP 200 · admission accepted' : 'Certificate name mismatch', 'After TCP connects, the client validates a certificate for the requested hostname. Check the certificate selection before blaming the application.'),
        ],
      };
    },
  };
}

export const FIRST_HOP = [
  {
    id: 'F01', title: 'Follow the cord', district: 'clinic', tool: 'Patch panel', practical: 'cable-bench',
    on: ['1.1.l1', '1.1.l2', '2.4.patch', '3.1.cablemap', '5.2.admin', '5.5.tester'],
    lesson: 'The wall cable ends at a numbered jack. A short patch lead joins it to a switch port. The port needs a signal at both ends, permission to run and the right local network. A link light proves only the physical part.',
    experiment: 'Move one lead to Console. Compare the link light with the result of swapping two Ethernet leads.',
    takeaway: 'Trace the labels from the user to the switch. A disabled port needs an administrative change. A live port on the wrong network needs a different connection.',
    make: patch,
  },
  {
    id: 'F02', title: 'One hop away', district: 'ward', tool: 'IPv4 adapter', practical: 'odd-host',
    on: ['1.1.l2', '1.1.l3', '1.7.cidr', '5.3.gw', '5.3.mask', '5.5.arp'],
    lesson: 'A prefix sets the boundary of a local network. A desk asks for a local device’s Ethernet address with ARP. To reach a distant IP address it asks for its gateway’s Ethernet address instead. The final IP destination stays the same.',
    experiment: 'Shorten the prefix to /24. Look at the ARP target for the distant server. Then lengthen it to /29 and try the printer.',
    takeaway: 'If a host wrongly treats a distant address as local, even a perfect default gateway will sit idle. A router with proxy ARP on can answer in its place and hide the mistake.',
    make: gateway,
  },
  {
    id: 'F03', title: 'A lease for every cart', district: 'ward', tool: 'DHCP console', practical: 'dhcp-scope',
    on: ['1.4.dhcp', '1.4.broadcast', '3.4.scope', '3.4.opts', '3.4.relay', '3.4.excl', '5.3.pool'],
    lesson: 'A client broadcasts Discover. A server offers an address, the client requests it and the server acknowledges the lease. A relay carries that exchange across a router. The lease also tells the client how to leave its subnet.',
    experiment: 'Keep the pool intact but point the relay at the wrong address. Then restore it and change only option 3. Which failure still leaves a valid lease?',
    takeaway: 'No offers, too few offers and valid leases with the wrong gateway produce three different outages. Count leases and check their content.',
    make: leases,
  },
  {
    id: 'F04', title: 'A name in two places', district: 'data', tool: 'DNS publication', practical: 'dns-zone',
    on: ['1.4.dns', '3.4.a', '3.4.prim', '3.4.auth', '5.5.nslookup'],
    lesson: 'DNS translates a name into a destination address. A secondary copies a published zone from the primary. A client can reuse an earlier reply until its time to live expires. Rehearse each rollout from the same pre-move snapshot.',
    experiment: 'Keep the old cached answer and compare the direct lookup with the browser. Both web servers can return HTTP 200.',
    takeaway: 'Test the published answer, the client’s chosen address and the application content separately. A low TTL set after a move cannot shorten an existing cached answer.',
    make: names,
  },
  {
    id: 'F05', title: 'Past the ping', district: 'clinic', tool: 'Request trace', practical: 'osi-sort',
    on: ['1.1.l3', '1.1.l4', '1.1.l7', '1.4.tcp', '1.4.https', '4.1.pki', '4.3.acl', '5.1.divide'],
    lesson: 'The client resolves a name, sends IP packets and opens a TCP connection to a numbered port. TLS checks identity before HTTP requests patient data. Read the trace from left to right to find the first failed stage.',
    experiment: 'Change just the certificate name. Then restore it and change the listener port. Compare a failed TLS check with a TCP reset.',
    takeaway: 'Each success narrows the search. A reachable machine can lack a listener, and a working listener can present a certificate for another name.',
    make: layers,
  },
];
