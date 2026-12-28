// Working example and guided order only. Follow one observation at a time.
// Values come from the same read() as the service tests. A failed step ends
// that path. The next packet or the next check never appears as a success.
import { fmtIp, inSubnet, parseIp } from '../engine/ipv4.js';
import { lookup } from '../engine/routing.js';

const step = (label, from, to, detail, why, ok = true) => ({ label, from, to, detail, why, ok });
function path(name, ...all) {
  const stop = all.findIndex(it => !it.ok);
  return { name, steps: stop === -1 ? all : all.slice(0, stop + 1) };
}

// Later work orders include measurements, records and release decisions.
// Keep each explanation next to the calculation in its instrument. A row
// indexes the existing test, names the two sides of the comparison and
// gives the reason to check it. Optional working shows the calculation.
// A note illustrates a prerequisite without adding a new graded test.
export const note = (label, from, to, detail, why) => step(label, from, to, detail, why);
export function walk(tests, ...groups) {
  return groups.map(([name, ...rows]) => path(name, ...rows.map(row => {
    if (!Array.isArray(row)) return row;
    const [i, from, to, why, working] = row;
    const t = tests[i];
    const item = step(t.label, String(from), String(to), t.reading, why, t.ok);
    item.check = i;
    if (working != null) item.working = working;
    return item;
  })));
}

export function jackPaths(jacks, outlets, wires, lines) {
  return lines.map(([link, lan], i) => {
    const role = outlets[i], jack = jacks[i], wire = wires[i];
    const connected = !['No carrier', 'Port occupied twice'].includes(link);
    return path(role,
      step('Permanent run', role + ' desk', jack, 'Line test passed',
        'The cable in the wall ends here. A patch panel just connects conductors. It cannot forward a frame by itself.'),
      step('Patch lead', jack, wire, connected ? 'Ethernet socket connected' : link,
        wire === 'Console' ? 'The console socket gives an operator access to settings. It does not carry traffic from this desk.' :
          wire === 'Empty' ? 'The circuit ends on the panel. The desk has no path to a switch.' :
          connected ? 'A patch lead connects this jack to one data socket. Check the port state next.' :
            'Two patch leads claim the same socket. Only one can fit.', connected),
      step('Carrier', wire, role + ' desk', link,
        link === 'Disabled' ? 'A connected port that has been administratively disabled cannot establish a link.' :
          'The two interfaces established a link. The speed tells you nothing about which network the desk joined.', link === '1 Gb/s'),
      step('Service', role + ' desk', lan, role + ' traffic on ' + lan,
        lan === role ? 'The access port puts traffic into the network for this outlet. The service answers.' :
          'The link is up but this socket belongs to a different network. Compare the jack label with the switch plan.', lan === role));
  });
}

export function hostPaths(pc, bits, printer, remote, gw, print, outside, reachable) {
  const start = fmtIp(pc) + '/' + bits;
  const arp = (target, result) => step('ARP', 'Desk', fmtIp(target), result ? 'MAC address learned' : 'No usable neighbor',
    result ? 'A local address resolution request found the hardware address for the next Ethernet frame.' :
      'No suitable next hop answered on this wire. An ARP broadcast cannot look through a router.', result);
  return [
    path('Printer', step('Prefix test', start, fmtIp(printer), print ? 'Inside the connected route' : 'Sent toward default',
      print ? 'The first ' + bits + ' bits agree. The printer is on this link, so the desk can send directly.' :
        'This prefix puts the local printer outside the connected route. The request fails the direct delivery test.', print),
      arp(printer, true), step('Frame', 'Desk MAC', 'Printer MAC', 'Destination IP ' + fmtIp(printer),
        'Both addresses identify the printer. The router has no job on this path.')),
    path('Records', step('Prefix test', start, fmtIp(remote), outside ? 'Outside the connected route' : 'Treated as local',
      outside ? 'The first ' + bits + ' bits differ. The connected route cannot deliver the request, so the desk tries its default router.' :
        'The configured prefix makes the remote server look local. Watch who receives the ARP request.'),
      ...(outside ? [step('Next hop', start, fmtIp(gw), inSubnet(gw, pc, bits) ? 'Gateway on link' : 'Off link',
        'A default gateway for this desk must itself be on the connected link. Otherwise the desk has no way to send it a frame.', inSubnet(gw, pc, bits))] : []),
      arp(outside ? gw : remote, outside && reachable),
      step('Frame', 'Desk MAC', 'Router MAC', 'Destination IP ' + fmtIp(remote),
        'The Ethernet address belongs to the router. The packet inside still names the remote server.'),
      step('Forward', fmtIp(gw), fmtIp(remote), 'HTTPS 200',
        'The router builds a new frame for the next link. The server also has a working return route here.')),
  ];
}

export function leasePath(network, relayAddress, server, gateway, first, option, relay, safe, leased, count) {
  const address = network + first;
  return [path('First cart',
    step('Discover', 'Cart', 'VLAN 20', '0.0.0.0 → 255.255.255.255',
      'Without a lease, the cart broadcasts a DHCPDISCOVER on UDP 68 to 67. The router hears it on this VLAN. The server lives on another one.'),
    step('Relay', gateway, relayAddress, relay ? 'giaddr ' + gateway : 'No Discover at ' + server,
      relay ? 'The relay forwards to the server. Its gateway address field identifies the client subnet so the server can select a pool.' :
        'The relay sends to this address. Nothing arrives at the configured DHCP server, so it cannot offer a lease.', relay),
    step('Offer', 'Server via relay', 'Cart', safe ? 'Offered ' + address + '/26' : 'Scope rejected',
      safe ? 'The offer proposes the first free address and lease settings. The cart has not accepted yet.' :
        'This server rejects overlapping, reversed or out-of-subnet ranges before making any offers.', safe),
    step('Request', 'Cart', 'VLAN 20', 'Requested ' + address,
      'The cart broadcasts its selection, including the chosen server identifier. The relay forwards the request. A later renewal normally goes straight to that server.'),
    step('ACK', 'Server via relay', 'Cart', address + '/26 · router ' + option,
      'The acknowledgment confirms the lease. Option 3 tells the cart which local router to use. The server and the router have different jobs.'),
    step('Off-site request', address, option, option === gateway ? 'Router reached' : 'Invalid local router',
      option === gateway ? 'The cart can reach the router on its own subnet. This proves only one lease.' :
        'A valid address and mask do not guarantee a working path off the floor. The cart needs the router on VLAN 20.', option === gateway),
    step('Fleet check', 'Pool', 'Carts', leased + ' of ' + count + ' carts addressed',
      leased === count ? 'The pool has room for each simultaneous lease. Both endpoints count toward capacity.' :
        'The first cart worked. Later carts run out of addresses. Compare the inclusive pool size with peak demand.', leased === count))];
}

export function namePaths(domain, live, old, primary, serial, previous, changed, reply, seconds, cached, target) {
  return [
    path('Publish',
      step('A record', domain, primary, 'Primary · serial ' + serial,
        'The primary maps one host name to this IPv4 address. Editing it does not update any of the other copies directly.'),
      step('Serial check', 'Secondary', 'Primary', previous + ' → ' + serial,
        changed ? 'The secondary sees a newer serial, so it requests the changed zone.' :
          'The secondary sees no newer version. It keeps the old address ' + old + '.', changed),
      step('DNS query', 'nslookup', 'Secondary', domain + ' → ' + reply,
        reply === live ? 'The direct query gets the new address. The application might still have a cached answer.' :
          'The zone transferred successfully but it names another host. Check the A record on the primary.', reply === live)),
    path('Open site',
      step('Local lookup', 'Browser', 'Desk cache', cached ? old + ' · ' + seconds + ' s left' : 'Empty after flush',
        cached ? 'There is a valid cached answer. Its remaining lifetime exceeds the 60 second recovery target. No DNS request goes out.' :
          'Clearing this desk’s cache requires the next lookup to ask the configured server. It has no effect on other clients.'),
      ...(cached ? [] : [step('Fresh query', 'Desk', 'Secondary', domain + ' → ' + reply,
        'The desk uses the secondary’s current answer. Clearing a local cache cannot repair an old zone on that server.')]),
      step('HTTP request', 'Browser', target, target === live ? '200 · current charts' : target === old ? '200 · retired notice' : 'Timeout',
        target === live ? 'The current application answered. Its content is the final proof.' :
          target === old ? 'The retired server still answers ping and HTTP. Only a check of the content exposes the wrong destination.' :
            'This address belongs to neither site. Compare the browser destination with both servers.', target === live)),
  ];
}

export function sessionPath(app, vip, port, allowed, listening, tls, span, scoped) {
  return [path('Secure visit',
    step('DNS', 'Browser', 'Resolver', app + ' → ' + vip,
      'The name resolves. ICMP echo also works here. Neither result says the service accepts a connection.'),
    step('TCP SYN', 'Client', 'Firewall', (allowed ? 'Allow' : 'Drop') + ' TCP to ' + vip + ':' + port,
      allowed ? 'The rule allows the packet through. This alone does not tell us whether anything is listening.' :
        'The rule does not match the address, transport and port of this request. A silent drop makes the client wait.', allowed),
    step('TCP reply', vip + ':' + port, 'Client', listening ? 'SYN-ACK → ACK' : 'RST · refused',
      listening ? 'The listener replies. The client acknowledges and a TCP connection exists.' :
        'The host actively refuses this connection because no service is listening on the requested port.', listening),
    step('TLS identity', 'Server', 'Browser', tls ? 'Name matches ' + app : 'Wrong certificate name',
      tls ? 'The certificate covers the name the visitor typed. Other trust checks are supplied in this lab.' :
        'The browser stops before sending an HTTP request. The service has to present a certificate for the requested name.', tls),
    step('HTTPS', 'Browser', '/admit', 'HTTP 200',
      'The application responded. Check the address scope separately. A working visit can coexist with a rule that is too broad.')),
    path('Address scope',
      step('Destination match', 'Firewall rule', vip, span,
        scoped ? 'The destination matches exactly the approved address. No other host is included in this rule.' :
          'Only the advertised host is approved. Count every address that matches the prefix, even if no device currently uses it. A /32 leaves no variable bits.', scoped))];
}

export function blockPaths(names, sizes, nets, ranges, len, pool) {
  return nets.map((p, i) => {
    const need = sizes[i] + 2, size = 2 ** (32 - p.len);
    const inside = p.len >= 25 && inSubnet(p.ip, pool, 25);
    const other = nets.findIndex((q, j) => i !== j && inSubnet(p.ip, q.ip, Math.min(q.len, p.len)));
    return path(names[i],
      step('Reserve', sizes[i] + ' hosts', need + ' addresses', sizes[i] + ' + 2 = ' + need,
        'In these conventional LANs the first address names the network and the last broadcasts to everyone. Only the addresses between them go to hosts.'),
      step('Size', '/' + p.len, 32 - p.len + ' host bits', '2^' + (32 - p.len) + ' = ' + size + ' addresses',
        p.len === len[i] ? 'The whole group fits. Splitting the block once more would leave too few host addresses.' :
          size < need ? 'This block is too small. One fewer prefix bit doubles the block size.' :
            'The group fits, but you could use a smaller aligned block. Adding one prefix bit halves its size.', p.len === len[i]),
      step('Placement', fmtIp(pool) + '/25', fmtIp(p.ip) + '/' + p.len, fmtIp(ranges[i].first) + ' – ' + fmtIp(ranges[i].last),
        inside ? 'Every usable host falls within the allocated /25. Check the register for another claim on these addresses.' :
          'The size is right, but this block sits outside the site allocation.', inside),
      step('Conflict test', names[i], 'IP register', other < 0 ? 'Disjoint' : 'Overlap with ' + names[other],
        other < 0 ? 'No other group here claims an address in this block.' :
          'Even a correctly sized subnet can overlap another entry. Place it on an unused boundary.', other < 0));
  });
}

export function trunkPaths(rows, data, voice, native) {
  return rows.map(([name, vlan, tag, far, ok], i) => {
    const expected = [data, voice, native][i];
    return path(name,
      step('Classify', name, 'Floor switch', 'Local VLAN ' + vlan,
        i === 0 ? 'The desk sends an ordinary untagged frame. The access port assigns its VLAN inside the switch.' :
          'The switch already knows which VLAN this traffic belongs to. A tag may be needed as it leaves the switch.'),
      step('Allowed list', 'Floor switch', 'Gi0/24', tag === 'Pruned' ? 'VLAN ' + vlan + ' omitted' : 'VLAN ' + vlan + ' allowed',
        tag === 'Pruned' ? 'A trunk only carries the VLANs on its allowed list. Nothing goes up the riser.' :
          'The frame can use the trunk. Its VLAN determines whether the switch inserts an 802.1Q tag.', tag !== 'Pruned'),
      step('On the wire', 'Gi0/24', 'Far switch', tag === 'Untagged' ? tag : 'VLAN tag ' + tag,
        tag === 'Untagged' ? 'The sender omits the tag on its native VLAN. The far switch assigns untagged traffic to its own native VLAN.' :
          'This tag carries the VLAN number over the shared cable. The peer checks its own allowed list.'),
      step('Far end', 'Far switch', 'VLAN ' + expected, 'Classified as ' + far,
        ok ? 'The service lands on the intended network. The return trunk agrees on how this VLAN travels.' :
          vlan !== expected ? 'The frame started in the wrong broadcast domain. The trunk can carry a perfectly valid tag for the wrong network.' :
            'Check the native VLANs in both directions. A frame sent untagged can be classified differently at the far end.', ok));
  });
}

export function routerPaths(rows, before, fixed, exact) {
  // Follow a low and high address in the same /24. The other two rows
  // remain in the table so a misrouted warehouse is visible as collateral.
  return rows.slice(0, 2).flatMap(([destination], i) => [before, fixed].map((routes, cut) => {
    const target = parseIp(destination);
    const match = routes.filter(r => inSubnet(target, r.net, r.len));
    const chosen = lookup(routes, target);
    const equal = match.filter(r => r.len === chosen.len);
    const tie = equal.filter(r => r.ad === chosen.ad).length > 1;
    const goal = cut ? 'Backup' : 'OSPF';
    const right = chosen.via === goal;
    return path((i ? 'High' : 'Low') + (cut ? ' · cut' : ' · normal'),
      step('Matching routes', destination, 'Router', match.map(r => r.via + ' /' + r.len).join(' · '),
        'Look for entries that contain this IP. ' + (cut ? 'The OSPF route has been withdrawn.' : 'The router still has the OSPF route.')),
      step('Longest prefix', 'Router', fmtIp(chosen.net) + '/' + chosen.len, 'Most specific /' + chosen.len,
        'Keep the longest match. An attractive distance on a broader route cannot make it more specific.'),
      step('Distance', 'Same prefix', tie ? 'Tie' : chosen.via, equal.map(r => r.via + ' ' + r.ad).join(' · '),
        tie ? 'Both sources have the same distance. This order needs a clear preference for the learned route.' :
          equal.length > 1 ? 'Among sources for this prefix the lower administrative distance wins. The other route is on standby.' :
            'Only one source offers this prefix. It does not compete on distance with shorter prefixes.', !tie),
      step('Forward', 'Router', chosen.via, destination + ' via ' + chosen.via,
        chosen.via === 'Dead peer' ? 'The static route points at an address with no responding provider peer.' :
          right ? 'This is the intended circuit in this state. Test the other end of the /24 as well.' :
            'The order needs the ' + goal + ' path in this state. Check the selected prefix and its distance.', right),
      ...(cut ? [step('Provider scope', 'Branch /24', 'Backup', fmtIp(chosen.net) + '/' + chosen.len,
        exact ? 'The route covers the whole branch and only the branch. Check both ends of the range under normal service too.' :
          'This address reaches the backup. The provider serves exactly one /24. A shorter prefix also claims other networks, while a longer one leaves part of the branch out.', exact)] : []));
  }));
}

export function treePath(core, root, rows, tree, delay, priority, floor, base, elected) {
  const primary = rows.find(r => r.includes('root'))?.[0], spare = rows.find(r => r.includes('alternate'))?.[0];
  return [path('Riser cut',
    step('Root election', 'East + West', root || 'No stable root', 'Design target · ' + core,
      root ? 'The lowest bridge ID wins. The root normally has designated ports facing the other switch.' :
        'The switches cannot establish the expected tree. Check spanning tree on both ends.', !!root),
    step('Forwarding', primary || 'No root port', spare || 'No alternate', tree ? 'One active path' : 'No protected path',
      tree ? 'The root port leads toward the root. The alternate stays out of the data path to prevent a loop.' :
        'Two parallel Ethernet paths need loop prevention. The cut drill stops until there is a safe spare.', tree),
    step('Cut', 'Active ' + primary, 'Spare ' + spare, 'Active path lost',
      'A simulated cable cut removes the root port. The switches need to bring the spare into forwarding.'),
    step('Retest', 'East host', 'West host', delay + ' s to next reply',
      delay <= 3 ? 'The alternate took over within the three second limit. The root priority is a separate requirement.' :
        'The spare recovered too slowly. Classic spanning tree can spend two forward delays in transition.', delay <= 3)),
    path('Priority plan',
      step('Base priority', core, root || 'No stable root', priority + ' vs ' + base + ' · minimum ' + floor,
        !root ? 'No stable election. Check the spanning tree mode on both switches.' :
          priority < floor ? 'A low number can win the election and still use a priority reserved for the backbone.' :
          priority === base ? 'The base priorities match. The lower MAC address breaks the tie. Replacing a switch could change the winner.' :
          elected ? 'The nominated bridge wins on priority alone, within the site’s permitted range.' :
            'The other bridge wins. Give the nominated switch a lower base priority than its peer, at or above the minimum.', elected))];
}

export function addressPath(c, ra, addr, dhcp, slaac, correct, served, managed, policy) {
  return [path('Terminal',
    step('Discovery', 'fe80::1', 'Terminal', ra ? 'ICMPv6 · Router Advertisement' : 'No advertisement received',
      !c.nd ? 'Neighbor Discovery uses ICMPv6. The terminal cannot hear these advertisements with that traffic blocked.' :
        !c.ra ? 'The router is not advertising. The terminal has no way to learn its default router in this lab.' :
          'The router advertises its link-local address as a default router by using a nonzero router lifetime.', ra),
    step('Address choice', 'RA flags', 'Terminal', 'A=' + Number(c.auto) + ' · M=' + Number(c.managed),
      'A permits autonomous address formation from this prefix. M points to managed addresses. These can coexist, so check the site policy separately.'),
    step('Global address', dhcp && slaac ? 'Both' : dhcp ? 'DHCPv6' : 'SLAAC', 'Terminal', addr,
      dhcp || slaac ? 'A global address alone cannot deliver traffic to another link. The terminal also needs a router.' :
        'No address source succeeded. Check the advertised /64 for SLAAC or whether the site supplies a managed address.', dhcp || slaac),
    step('Remote service', 'Terminal', 'Records', served ? 'AAAA → HTTPS 200' : 'Site prefix mismatch',
      served ? 'The site routes this address, and the host can send the packet to its default router.' :
        'The terminal built an address from a prefix that the site does not route. Replies to that address go elsewhere.', served),
    step('Address policy', 'Site order', managed ? 'DHCPv6 only' : 'SLAAC only', 'A=' + Number(c.auto) + ' · M=' + Number(c.managed),
      policy ? 'The flags match the one address source the site requested.' :
        managed ? 'Both services can assign an address here. The tracking policy requires the managed address alone. Clear the autonomous flag.' :
          'SLAAC works, but clients are also directed to a managed service this site does not supply. Clear the managed flag.', policy),
    step('On-link prefix', 'fe80::1', 'Terminal', c.subnet,
      correct ? 'The terminal treats addresses in this prefix as local and sends everything else to its default router.' :
        'The DHCPv6 address and the default router still carry the request. This prefix is wrong all the same. The terminal looks for its addresses on the local link.', correct))];
}
