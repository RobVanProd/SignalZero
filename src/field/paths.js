import { broadcastOf, fmtIp, hostRange, inSubnet, overlaps, parseCidr, parseIp } from '../engine/ipv4.js';
import { fmtIp6, parseCidr6, withIid } from '../engine/ipv6.js';
import { lookup } from '../engine/routing.js';
import { consistentCarriage, egressTag, ingressVlan } from '../engine/switching.js';
import { lab, reach } from '../exam/lab.js';
import { blockPaths, trunkPaths, routerPaths, treePath, addressPath } from './signals.js';
import { address, check, number, path, pick, prefix, table, toggle, v6prefix } from './instruments.js';

function space(n) {
  const base = '10.' + (140 + n) + '.50.';
  const sizes = [45 + n, n % 2 ? 11 : 20, 5];
  const names = ['Cameras', 'Badge readers', 'Desk phones'];
  const floor = n % 2 ? 128 : 0;
  const pool = parseIp(base + floor);
  const len = sizes.map(count => 32 - Math.ceil(Math.log2(count + 2)));
  const starts = [floor, floor + 64, floor + 64 + 2 ** (32 - len[1])];
  return {
    ticket: 'Three groups share an allocation. Give each the smallest conventional subnet that will fit. Leave everything outside the allocation alone and keep the unused space for later.',
    facts: [['Site allocation', base + floor + '/25'], ...names.map((name, i) => [name, sizes[i] + ' addresses including its router'])],
    fields: names.map((name, i) => prefix('net' + i, name + ' block', base + (floor + i * 16) + '/28', base + starts[i] + '/' + len[i])),
    read(c) {
      const nets = names.map((_, i) => parseCidr(c['net' + i]));
      const ranges = nets.map(p => hostRange(p.ip, p.len));
      const inside = nets.every(p => p.len >= 25 && inSubnet(p.ip, pool, 25));
      const conflicts = nets.flatMap((p, i) => nets.slice(i + 1).flatMap((q, j) => overlaps(p.ip, p.len, q.ip, q.len) ? [names[i] + ' + ' + names[i + j + 1]] : []));
      return {
        follow: blockPaths(names, sizes, nets, ranges, len, pool),
        diagram: table(['Group', 'First host', 'Last host', 'Broadcast'], ranges.map((r, i) => [names[i], fmtIp(r.first), fmtIp(r.last), fmtIp(broadcastOf(nets[i].ip, nets[i].len))])),
        tests: [
          ...ranges.map((r, i) => check(names[i], nets[i].len === len[i], r.count + ' usable for ' + sizes[i],
            'Reserve network and broadcast addresses. Find the smallest power of two that covers ' + (sizes[i] + 2) + ' addresses.')),
          check('IP address register', inside && !conflicts.length, !inside ? 'Outside the assigned /25' : conflicts.join(', ') || 'Blocks are disjoint',
            'Place the largest block first. The next network starts after its broadcast address, on a multiple of its own size.'),
        ],
      };
    },
  };
}

function trunk(n) {
  const data = 20 + n, voice = 110 + n, native = 800 + n;
  const tags = [data, voice, native, 1], vlans = Object.fromEntries(tags.map(v => [v, 'active']));
  const fixed = { mode: 'trunk', native, allowed: [data, voice, native] };
  return {
    ticket: 'A new floor switch delivers voice but the workstation has no address. Forward both services on the riser, keep the two networks separate and match the native VLAN at the distribution switch.',
    facts: [['Data', 'Desk on Gi0/8 · untagged · VLAN ' + data], ['Phone', 'Separate jack on VLAN ' + voice], ['Far trunk', 'Allows ' + fixed.allowed.join(', ') + ' · native ' + native], ['Management', 'Untagged frames belong only to the native VLAN.']],
    fields: [
      pick('jack', 'Gi0/8 access VLAN', tags, voice, data),
      pick('native', 'Gi0/24 native VLAN', tags, 1, native),
      toggle('data', 'Allow VLAN ' + data, false, true), toggle('voice', 'Allow VLAN ' + voice, true, true),
      toggle('mgmt', 'Allow VLAN ' + native, true, true),
    ],
    read(c) {
      const sw = { vlans };
      const local = { mode: 'trunk', native: c.native, allowed: [c.data && data, c.voice && voice, c.mgmt && native].filter(Boolean) };
      const rows = [['Desk', c.jack, data], ['Phone', voice, voice], ['Management', native, native]].map(([name, v, expected]) => {
        const tag = egressTag(local, v);
        const dest = ingressVlan(sw, fixed, tag);
        const ok = v === expected && consistentCarriage(sw, local, sw, fixed, v);
        return [name, v, !local.allowed.includes(v) ? 'Pruned' : tag ?? 'Untagged', !local.allowed.includes(v) ? '—' : dest.vlan ?? 'Dropped', ok];
      });
      return {
        follow: trunkPaths(rows, data, voice, native),
        diagram: table(['Source', 'Local VLAN', 'Wire tag', 'Far VLAN'], rows.map(r => r.slice(0, 4))),
        tests: [
          ...rows.map(([name, v, tag, far, ok]) => check(name + ' round trip', ok,
            ok ? 'Delivered to VLAN ' + far : tag === 'Pruned' ? 'VLAN ' + v + ' absent from list' : 'Check VLAN assignment and tag',
            'An access port classifies the desk. The trunk must allow that VLAN and agree with the peer about tagging in both directions.')),
          check('Native VLAN consistency', c.native === native, c.native + ' and ' + native, 'Both ends must classify an untagged frame into the same VLAN. A mismatch can trigger spanning-tree protection.'),
        ],
      };
    },
  };
}

function routes(n) {
  const base = '10.' + (100 + n) + '.0.0', site = '10.' + (100 + n) + '.' + (32 + 2 * n) + '.';
  const exit = '192.0.2.' + (2 + n * 4);
  const branch = site + '0/24', other = '10.' + (100 + n) + '.200.10';
  return {
    ticket: 'Reach the branch through the backup circuit when dynamic routing fails. Keep OSPF preferred in normal service, leave the warehouse on the regional route and retain internet access.',
    facts: [['Branch', branch + ' · OSPF distance 110'], ['Regional route', base + '/16 via hub · distance 1'], ['Backup provider', 'Reachable peer ' + exit + ' serves only the branch /24'], ['Internet', 'Default route via ISP · distance 1']],
    fields: [
      prefix('match', 'Backup destination', site + '0/25', branch),
      address('next', 'Backup next hop', '192.0.2.250', exit),
      number('distance', 'Static administrative distance', 1, 254, 1, 200),
    ],
    read(c) {
      const p = parseCidr(c.match);
      const learned = { net: parseIp(site + 0), len: 24, ad: 110, via: 'OSPF' };
      const fixed = [{ net: 0, len: 0, ad: 1, via: 'ISP' }, { net: parseIp(base), len: 16, ad: 1, via: 'Hub' },
        { net: p.ip, len: p.len, ad: c.distance, via: c.next === exit ? 'Backup' : 'Dead peer' }];
      const before = [learned, ...fixed];
      const tie = p.len === learned.len && p.ip === learned.net && c.distance === learned.ad;
      const rows = [site + 5, site + 230, other, '203.0.113.9'].map(ip => [ip, ...[before, fixed].map(t => lookup(t, parseIp(ip)).via)]);
      const exact = p.len === learned.len && p.ip === learned.net;
      return {
        follow: routerPaths(rows, before, fixed, exact),
        diagram: table(['Destination', 'Normal', 'OSPF lost'], rows),
        tests: [
          check('Normal branch route', rows.slice(0, 2).every(r => r[1] === 'OSPF') && !tie, tie ? 'Distance tie on /24' : rows.slice(0, 2).map(r => r[1]).join(' / '),
            'A longer matching prefix wins even with a worse distance. For an equal prefix use a higher distance than 110 so the backup never ties or wins normally.'),
          check('Failover across the /24', rows.slice(0, 2).every(r => r[2] === 'Backup') && exact, rows.slice(0, 2).map(r => r[2]).join(' / ') + ' · ' + c.match,
            'Cover the whole branch with one route, using the provider’s actual peer address. A /25 covers only half.'),
          check('Other traffic', rows[2].slice(1).every(v => v === 'Hub') && rows[3].slice(1).every(v => v === 'ISP'), rows[2][2] + ' · ' + rows[3][2],
            'Preserve the regional and default paths. Do not send other sites to a circuit that only reaches the branch.'),
        ],
      };
    },
  };
}

// Two real switches, link failure and timed forwarding from the same engine as the NOC.
function spanning(n) {
  const vlan = 10 + n, core = n % 2 ? 'East' : 'West', leaf = core === 'East' ? 'West' : 'East';
  const options = Array.from({ length: 10 }, (_, i) => 4096 * (i + 1));
  const base = options[n + 1], floor = options[n];
  return {
    ticket: 'A maintenance cut will take the active riser down. Keep the nominated distribution switch as root, put one spare into discarding, and restore service within three seconds of a cut.',
    facts: [['Wiring', 'East Gi0/1 and Gi0/2 → West Gi0/1 and Gi0/2 · full duplex'], ['VLAN ' + vlan, core + ' must be root. The opposite bridge stays at base priority ' + base + '. Values below ' + floor + ' are reserved for the backbone. Win without a MAC tie.'], ['Failure drill', 'After convergence the test cuts the active cable. Both host ports already have PortFast.']],
    fields: [
      pick('priority', core + ' base priority', options, 40960, floor),
      pick('east', 'East spanning tree', ['Off', 'PVST+', 'Rapid PVST+'], 'Off', 'Rapid PVST+'),
      pick('west', 'West spanning tree', ['Off', 'PVST+', 'Rapid PVST+'], 'PVST+', 'Rapid PVST+'),
    ],
    read(c) {
      const bridge = name => ({ priority: { [vlan]: name === core ? c.priority : base }, vlans: { [vlan]: 'RISER' },
        switch: { 'Gi0/1': { trunk: [vlan] }, 'Gi0/2': { trunk: [vlan] }, 'Gi0/3': { access: vlan, portfast: true } } });
      const e = lab({ East: bridge('East'), West: bridge('West'), A: { ip: '192.0.2.1/24' }, B: { ip: '192.0.2.2/24' } },
        ['East Gi0/1 - West Gi0/1', 'East Gi0/2 - West Gi0/2', 'A - East Gi0/3', 'B - West Gi0/3']);
      for (const name of ['East', 'West']) {
        const stp = e.s.devices[name].stp;
        stp.mode = c[name.toLowerCase()] === 'Rapid PVST+' ? 'rapid-pvst' : 'pvst';
        if (c[name.toLowerCase()] === 'Off') stp.disabled = [[vlan, vlan]];
      }
      e.converge();
      const role = (name, i) => e.s.stpState[name]?.[vlan]?.['Gi0/' + i]?.role || 'off';
      const rows = [1, 2].map(i => ['Gi0/' + i, role('East', i), role('West', i)]);
      const tree = !e.storms().size && rows.some(row => row.includes('alternate')) && reach(e, 'A', '192.0.2.2');
      const root = ['East', 'West'].find(name => [1, 2].every(i => role(name, i) === 'designated'));
      const elected = root === core && c.priority < base && c.priority >= floor;
      let delay = 0;
      if (tree) {
        e.s.links[role(leaf, 1) === 'alternate' || role(core, 1) === 'alternate' ? 'c2' : 'c1'].cut = true;
        e.mutated('Riser test', 'incident');
        while (!reach(e, 'A', '192.0.2.2') && delay <= 30) { e.advance(1); delay++; }
      }
      return {
        follow: treePath(core, root, rows, tree, delay, c.priority, floor, base, elected),
        diagram: table(['Riser', 'East port', 'West port'], rows),
        tests: [
          check('Root election', elected, (root || 'No stable root') + (c.priority === base ? ' · tie by MAC' : c.priority < floor ? ' · reserved priority' : ''), 'The lowest bridge ID wins. Use a lower base priority on ' + core + ' within the site range so hardware replacement cannot flip a tie.'),
          check('Steady path', tree, tree ? 'One spare discards' : 'Loop or no protected path', 'Run spanning tree on both switches. The alternate port discards data to break the loop.'),
          check('Cut active riser', tree && delay <= 3, tree ? delay + ' s until the next reply' : 'Drill halted', 'Classic spanning tree can spend about 30 seconds in listening and learning. Both ends here support rapid convergence.'),
        ],
      };
    },
  };
}

function dual(n) {
  const net = '2001:db8:' + (80 + n) + ':10::/64';
  const provider = parseCidr6(net);
  const managed = n % 2 === 1;
  return {
    ticket: 'Equip the new records terminal for IPv6 without losing its IPv4 path. The terminal learns its default router only from router advertisements (RA). Match the site’s addressing service.',
    facts: [['Routed prefix', net], ['Service contract', managed ? 'Stateful DHCPv6 assigns the only global address. The client waits for the RA managed flag.' : 'No DHCPv6 server. Configure the address automatically with SLAAC.'], ['Router', 'fe80::1 · router lifetime 1,800 s · IPv4 remains active']],
    fields: [
      toggle('ra', 'Send router advertisements', false, true),
      v6prefix('subnet', 'On-link prefix in RA', '2001:db8:1:1::/64', net),
      toggle('auto', 'A flag · autonomous prefix', managed, !managed),
      toggle('managed', 'M flag · managed addresses', !managed, managed),
      toggle('nd', 'Allow ICMPv6 neighbor discovery', false, true),
    ],
    read(c) {
      const p = parseCidr6(c.subnet);
      const ra = c.ra && c.nd;
      const slaac = ra && c.auto && p.len === 64;
      const dhcp = ra && c.managed && managed;
      const addr = slaac ? fmtIp6(withIid(p.addr, '0000000000000042')) : dhcp ? fmtIp6(withIid(provider.addr, '0000000000000020')) : 'Link-local only';
      const correct = p.addr === provider.addr && p.len === provider.len;
      // An address from DHCPv6 does not depend on the on-link prefix. One built by SLAAC does.
      const served = slaac ? correct : dhcp;
      const policy = managed ? dhcp && !c.auto : slaac && !c.managed;
      return {
        follow: addressPath(c, ra, addr, dhcp, slaac, correct, served, managed, policy),
        diagram: path(['ICMPv6', ra ? 'RA received' : 'No RA', ra], ['Address', slaac && dhcp ? 'SLAAC + DHCPv6' : slaac ? 'SLAAC' : dhcp ? 'DHCPv6' : 'fe80::', slaac || dhcp], ['Default', ra ? 'fe80::1' : 'None', ra]),
        tests: [
          check('Router discovery', ra, ra ? 'Default via fe80::1' : 'No default router', 'Allow ICMPv6 and send RAs. Even a stateful DHCPv6 client here relies on the RA for its router.'),
          check('On-link network', ra && correct, ra ? c.subnet : 'No prefix received', 'Advertise the routed site /64. Automatic Ethernet address formation here needs 64 interface bits.'),
          check('Address policy', policy, addr + (dhcp && slaac ? ' + DHCPv6' : '') +
            (ra ? ' · A=' + Number(c.auto) + ' M=' + Number(c.managed) : ''), 'The A flag allows address formation from this prefix. M points clients at managed addressing. Follow the local provisioning policy.'),
          check('Retrieve records over IPv6', served, served ? 'AAAA → HTTPS 200' : 'No working IPv6 path', 'A link-local address alone cannot reach an off-link service. Check where the global address came from and whether a default router is known.'),
        ],
      };
    },
  };
}

export const PATHS = [
  {
    id: 'F06', title: 'Split the floor', district: 'security', tool: 'Address register', practical: 'subnet-plan',
    on: ['1.7.vlsm', '1.7.subnet', '1.7.cidr', '3.1.ipam'],
    lesson: 'Each /24 contains two /25s, four /26s and eight /27s. The number after the slash fixes the network bits. A /26 has 64 addresses, with 62 usable after reserving the first and last.',
    experiment: 'Give the second group a larger block. Watch both the usable count and the overlap check. Restore the plan and try another valid layout.',
    takeaway: 'VLSM assigns different block sizes to different needs. Work largest first and use aligned network boundaries, then verify overlap separately.',
    make: space,
  },
  {
    id: 'F07', title: 'What crosses the riser', district: 'voice', tool: '802.1Q analyzer', practical: 'switch-port',
    on: ['2.2.db', '2.2.native', '2.2.dot1q', '5.3.vlan', '5.5.shvlan'],
    lesson: 'An access port puts incoming traffic into one VLAN. A trunk carries several VLANs by tagging their frames. By default the native VLAN crosses untagged. This instrument compares the intended tag at both ends before loop protection intervenes.',
    experiment: 'Remove just the data VLAN from the allowed list. Restore it and move it to the native setting. Compare a missing frame with a frame that arrives untagged.',
    takeaway: 'Check access membership, allowed lists and native settings separately. A working telephone only proves its own path.',
    make: trunk,
  },
  {
    id: 'F08', title: 'Float the backup', district: 'branch', tool: 'Route lookup', practical: 'route-pick',
    on: ['2.1.ad', '2.1.prefix', '2.1.static', '2.1.ospf', '5.3.table'],
    lesson: 'A router forwards using the most specific matching prefix. For the same prefix a lower administrative distance wins between sources. A floating static route uses a higher distance so it waits behind a learned route.',
    experiment: 'Change /24 to /25 while keeping the distance high. Compare hosts near opposite ends of the branch block.',
    takeaway: 'Increasing a distance cannot hide a more specific route. Test with the learned route present and again after withdrawal.',
    make: routes,
  },
  {
    id: 'F09', title: 'Cut one riser', district: 'ward', tool: 'Spanning-tree drill', practical: 'stp-election',
    on: ['2.2.stp', '5.3.loop', '5.3.root', '5.3.roles', '5.3.states', '1.6.p2p'],
    lesson: 'Switches flood broadcasts. Redundant links need a loop-free forwarding tree. A low bridge priority elects a root. The other switch picks a root port toward it and keeps an alternate blocked until needed.',
    experiment: 'Set both ends to PVST+. The steady path can still pass. Compare recovery time when the active cable is cut.',
    takeaway: 'An intact network hides convergence time. Measure service during a failure before deciding whether the design meets the recovery target.',
    make: spanning,
  },
  {
    id: 'F10', title: 'Two ways to get an address', district: 'data', tool: 'IPv6 host trace', practical: 'v6-sites',
    on: ['1.8.v6', '1.8.dual', '3.4.slaac', '5.3.defroute'],
    lesson: 'IPv6 hosts hear router advertisements through ICMPv6. A prefix marked autonomous lets a host form an address with SLAAC. A managed flag points it to DHCPv6. An address and a default router are separate things.',
    experiment: 'Block neighbor discovery. Compare what disappears with the result of clearing just the autonomous flag. The lab starts with an empty host cache on each run.',
    takeaway: 'Verify the global address, advertised prefix and default route in the family the service uses. IPv4 success cannot prove an IPv6 route.',
    make: dual,
  },
];
