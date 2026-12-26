// Each diagram is drawn from the same links that carry the tests. Site cuts
// remove nodes or circuits before reachability and capacity are calculated.
import { check, number, pick, table, toggle, sum } from './instruments.js';

function cut(name, nodes, edges, lost) {
  const links = edges.map(([a, b, up]) => [a, b, !!up, a === lost || b === lost]);
  const possible = nodes.map((_, i) => i).filter(i => i !== lost);
  const reached = new Set([possible[0]]);
  for (let i = 1; i < possible.length; i++) for (const [a, b, up, broken] of links) {
    if (!up || broken || !(reached.has(a) || reached.has(b))) continue;
    reached.add(a);
    reached.add(b);
  }
  return { name, links, lost, connected: reached.size === possible.length };
}

function mesh(n) {
  const nodes = [['Hub', 50, 49], ['Ward', 50, 14], ['Data', 18, 84], ['Branch', 82, 84]];
  const prices = [3 + n, 5 + n, 11 + n];
  const offers = [['wd', 1, 2], ['wb', 1, 3], ['db', 2, 3]].map(([id, a, b], i) => ({
    id, a, b, label: nodes[a][0] + ' to ' + nodes[b][0], cost: prices[(i + n) % 3],
  }));
  const budget = prices[0] + prices[1];
  return {
    ticket: 'Three clinics depend on one hub. Hire backup point-to-point links so every clinic can reach every other even during a full hub outage. Stay under the purchase limit.',
    facts: [['Existing star', 'Hub to each of Ward, Data and Branch. These three live lines are already paid for.'],
      ['Quotes', offers.map(o => o.label + ' ' + o.cost).join(' · ') + ' credits per month'],
      ['Limit', budget + ' credits per month for spare lines. All sites route traffic for peers and learn surviving routes automatically.']],
    fields: offers.map(o => toggle(o.id, o.label, false, o.cost < prices[2])),
    read(c) {
      const edges = [[0,1,true], [0,2,true], [0,3,true], ...offers.map(o => [o.a, o.b, c[o.id]])];
      const normal = cut('Normal', nodes, edges, -1), drill = cut('Hub outage', nodes, edges, 0);
      const cost = sum(offers.map(o => c[o.id] ? o.cost : 0));
      const count = offers.filter(o => c[o.id]).length;
      return {
        diagram: { type: 'links', nodes, views: [normal, drill] },
        tests: [
          check('Normal routing', normal.connected, count === 0 ? 'Star' : count === 3 ? 'Full mesh' : 'Partial mesh',
            'Trace one path between any two sites. The hub can relay between spokes during normal operation.'),
          check('Hub outage', drill.connected, drill.connected ? 'All clinics connected' : 'Isolated clinic',
            'Remove every line meeting the hub. A surviving path may run through another clinic. Two independent links can connect the three remaining sites.'),
          check('Spare line cost', cost <= budget, cost + ' / ' + budget + ' credits', 'Add each leased line once. Full mesh buys more paths than the required single failure needs.'),
        ],
      };
    },
  };
}

function fabric(n) {
  const nodes = [['West', 27, 19], ['East', 73, 19], ['Archive', 16, 81], ['Compute', 50, 81], ['Edge', 84, 81]];
  const fixed = [n % 2, (n >> 1) % 2, (n >> 2) % 2];
  const rates = [10, 25, 40, 100], load = [7, 13, 29, 42][n % 4];
  const north = 2 + n % 3;
  const demand = load + north;
  const minimum = rates.find(r => r >= demand);
  return {
    ticket: 'A data hall needs a second spine. Each leaf has one existing uplink and room for one more. Keep each rack connected when either spine is off. Size all uplinks for the surviving load at the lowest available rate.',
    facts: [['First links', fixed.map((s, i) => nodes[2 + i][0] + ' → ' + nodes[s][0]).join(' · ')],
      ['Traffic', 'Compute to Archive ' + load + ' Gb/s east-west. Compute to Edge ' + north + ' Gb/s north-south. Both transfers run together.'],
      ['Plant', 'No links between spines. Every rack is a leaf, including the route outside at Edge. The fabric does not use a leaf as transit.']],
    fields: [
      ...fixed.map((s, i) => pick('link' + i, nodes[i + 2][0] + ' second uplink', [[0, 'West'], [1, 'East']], s, 1 - s)),
      pick('speed', 'Rate of each uplink', rates.map(r => [r, r + ' Gb/s']), minimum === 10 ? 25 : 10, minimum),
    ],
    read(c) {
      const has = (i, s) => fixed[i] === s || c['link' + i] === s;
      const edges = fixed.flatMap((_, i) => [0, 1].map(s => [2 + i, s, has(i, s)]));
      const views = [cut('Normal', nodes, edges, -1), cut('West down', nodes, edges, 0), cut('East down', nodes, edges, 1)];
      const connected = s => fixed.every((_, i) => has(i, s));
      const summary = s => fixed.map((_, i) => has(i, s) ? '' : nodes[2 + i][0]).filter(Boolean).join(', ') || 'All leaves reachable';
      return {
        diagram: { type: 'links', nodes, views },
        tests: [
          check('West offline', connected(1), summary(1), 'With West out, follow each leaf up to East. Two cables to one spine share its failure.'),
          check('East offline', connected(0), summary(0), 'With East out, each leaf needs a direct line to West.'),
          check('Surviving Compute link', c.speed >= demand, demand + ' Gb/s required · ' + c.speed + ' available',
            'Both traffic streams leave Compute. Add them on the link left after a failure.'),
          check('Lowest suitable rate', c.speed === minimum, c.speed + ' Gb/s selected', 'Choose the first available rate that can carry the simultaneous demand on a single uplink.'),
        ],
      };
    },
  };
}

function bundle(n) {
  const count = n % 3 + 2, jumbo = n % 2 === 0, vlan = 210 + n;
  const mtu = jumbo ? 9000 : 1500, demand = (count - 1) * 8;
  const peer = n % 3 === 1 ? 'Active' : 'Passive';
  return {
    ticket: 'Combine equal 10 Gb/s links into a redundant trunk for storage replication. After losing one cable, every independent flow must keep moving. Hire only the required number of members.',
    facts: [['Peer', 'LACP ' + peer + ' · storage VLAN ' + vlan + ' tagged · IP MTU ' + mtu + ' bytes'],
      ['Copy set', (count - 1) + ' separate 8 Gb/s flows. The switch spreads these evenly. One flow always uses one member.'],
      ['Policy', 'One member will be removed. All remaining members must bundle. Match the agreed IP MTU exactly.']],
    fields: [
      pick('protocol', 'Local aggregation mode', ['Static', 'Active', 'Passive'], 'Static', 'Active'),
      number('vlan', 'Tagged storage VLAN', 2, 4094, 110, vlan),
      pick('mtu', 'IP MTU on all members', [1500, 9000, 9216], jumbo ? 1500 : 9000, mtu),
      number('count', 'Physical members', 1, 6, 1, count),
    ],
    read(c) {
      const exchange = c.protocol !== 'Static' && (peer === 'Active' || c.protocol === 'Active');
      const trunk = exchange && c.vlan === vlan, frames = trunk && c.mtu >= mtu;
      const survivors = exchange ? c.count - 1 : 0;
      const delivered = frames ? Math.min((count - 1), survivors) * 8 : 0;
      return {
        diagram: table(['Member', 'Bundle', 'After cut'], Array.from({ length: c.count }, (_, i) =>
          ['10G ' + (i + 1), exchange ? 'Collecting' : 'Suspended', !i ? 'Removed' : !exchange ? 'Suspended' : !frames ? 'No copy' : i < count ? '8 Gb/s' : 'Spare'])),
        tests: [
          check('LACP exchange', exchange, exchange ? c.count + ' bundled' : 'Members suspended',
            'The peer expects LACP. At least one end must initiate with active mode. Passive listens. Static sends no LACP.'),
          check('Storage trunk', trunk, trunk ? 'Tagged frames arrive' : !exchange ? 'No bundle' : 'VLAN absent',
            'Membership in the aggregate does not automatically permit a VLAN. Match the tag at both ends.'),
          check('Jumbo policy', c.mtu === mtu, c.mtu < mtu ? 'Oversize drops' : c.mtu + ' B IP MTU',
            'Every link on the path must accommodate the agreed packet. Check the exact IP MTU, excluding Ethernet headers.'),
          check('One link lost', delivered === demand, delivered + ' / ' + demand + ' Gb/s',
            'An 8 Gb/s copy fits a 10 Gb/s member. Two such copies cannot share one member here. Include a spare for the cable cut.'),
          check('Member cost', c.count === count, c.count + ' links hired', 'Use the smallest bundle that works after one member is removed.'),
        ],
      };
    },
  };
}

function storage(n) {
  const fc = n % 2 === 1, fileVlan = 312 + n, isolated = 602 + n;
  const target = fc ? 'Fibre Channel' : 'iSCSI', frame = fc ? 'FC switch' : 'Ethernet switch';
  return {
    ticket: 'Restore the shared files and a separate database volume. The files use a network share. The database host needs raw block storage over two independent paths with no access from desktop computers.',
    facts: [['File server', 'Windows file share on user VLAN ' + fileVlan + ' · use the standard service port'],
      ['Storage array', target + ' targets on fabrics A and B · ' + frame + ' per fabric'],
      ['Isolation', fc ? 'Use the private storage zone ' + isolated + ' on both FC switches.' : 'Use storage VLAN ' + isolated + ' on both private Ethernet switches. Each has a separate subnet.'],
      ['Host', 'Two matching adapters and multipath software are installed. Both storage networks are separate from the file service.']],
    fields: [
      number('port', 'File share TCP port', 1, 65535, 443, 445),
      pick('driver', 'Block storage transport', ['SMB', 'iSCSI', 'Fibre Channel'], 'SMB', target),
      number('zone', fc ? 'FC zone ID' : 'Storage VLAN', 2, 4094, fileVlan, isolated),
      pick('second', 'Second array path', ['Fabric A', 'Fabric B', 'User network'], 'Fabric A', 'Fabric B'),
    ],
    read(c) {
      const media = c.driver === target, allowed = c.zone === isolated;
      const work = media && allowed;
      const spare = work && c.second === 'Fabric B';
      return {
        diagram: table(['Client', 'Access', 'Test'], [['Desk', 'Files · TCP ' + c.port, c.port === 445 ? 'Share open' : 'No share'],
          ['Database', 'Blocks · ' + c.driver, work ? 'Volume mounted' : 'No volume'],
          ['A offline', c.second, spare ? 'Volume mounted' : 'No volume']]),
        tests: [
          check('File access', c.port === 445, c.port === 445 ? 'SMB ready' : 'File session refused', 'Windows file sharing here uses SMB over TCP 445. The NAS presents files and folders.'),
          check('Block transport', media, c.driver + ' on ' + frame, 'Match the host adapter to the array. iSCSI uses TCP/IP over Ethernet here. Fibre Channel uses its own fabric.'),
          check('Storage isolation', allowed && c.second !== 'User network', 'Group ' + c.zone + ' · ' + c.second,
            'Honor the private group assignment. Stay off the user network even when choosing a fallback path.'),
          check('Fabric A failure', spare, !work ? 'No initial volume' : spare ? 'I/O continues over B' : 'Both paths unavailable',
            'Two cables ending in the same fabric share a failure. The host needs the same volume reachable through the other fabric.'),
        ],
      };
    },
  };
}

function riser(n) {
  const parallel = n % 2 === 0, speed = parallel ? '40G' : '10G', floors = 4 + n;
  const port = 12 + n, distance = parallel ? 48 + 4 * n : 520 + n * 200;
  const shelf = parallel ? 'QSFP+' : 'SFP+', cable = parallel ? 'OM3' : 'OS2', optic = parallel ? '40GBASE-SR4' : '10GBASE-LR';
  const optics = [
    ['10GBASE-SR', 'SFP+', 'OM3', 300, 'LC duplex'],
    ['10GBASE-LR', 'SFP+', 'OS2', 10000, 'LC duplex'],
    ['40GBASE-SR4', 'QSFP+', 'OM3', 100, 'MPO-12'],
    ['40GBASE-LR4', 'QSFP+', 'OS2', 10000, 'LC duplex'],
  ];
  const end = parallel ? 'MPO-12' : 'LC duplex';
  return {
    ticket: 'Extend the main distribution frame (MDF) to floor ' + floors + ' in the annex. Match the existing campus fiber and installed far-end optic. Use a direct patch at the fiber distribution panel. There are no adapters.',
    facts: [['Main rack', speed + ' Ethernet · ' + shelf + ' cage · ' + distance + ' m ' + cable + ' plant'],
      ['Remote closet', 'IDF ' + floors + ' · ' + optic + ' · panel position ' + port + ' is traced to this closet'],
      ['SR optics', '10G SR uses SFP+, OM3 to 300 m, duplex LC. 40G SR4 uses QSFP+, OM3 to 100 m, MPO-12.'],
      ['LR optics', '10G LR uses SFP+, 40G LR4 uses QSFP+. Both use OS2 to 10 km and duplex LC. The panel matches the remote connector.']],
    fields: [
      pick('optic', 'Ethernet transceiver', optics.map(o => o[0]), parallel ? '40GBASE-LR4' : '10GBASE-SR', optic),
      pick('lead', 'Panel patch lead', ['SC duplex', 'LC duplex', 'MPO-12'], 'SC duplex', end),
      number('port', 'Panel position', 1, 24, 3, port),
    ],
    read(c) {
      const [,slot,fiber,max,plug] = optics.find(o => o[0] === c.optic);
      const matches = c.optic === optic, seated = c.lead === plug && c.lead === end;
      return {
        diagram: table(['Point', 'Selected', 'Installed'], [['MDF cage', slot, shelf], ['Plant', fiber, cable],
          ['Reach', max + ' m', distance + ' m'], ['Panel', c.lead, end], ['Far end', c.optic, optic]]),
        tests: [
          check('Host interface', slot === shelf, slot + ' → ' + shelf, 'Compare the form factor and speed with the line card before comparing wavelengths.'),
          check('Optical path', matches && fiber === cable && max >= distance, !matches ? 'Far optic differs' : distance + ' m within reach',
            'Both ends need a compatible optical standard and fiber, even if a different optic claims longer reach.'),
          check('Patch interface', seated, plug + ' → ' + c.lead + ' → ' + end,
            'Match the connector at both ends. This parallel SR4 deployment uses an MPO trunk. Duplex LC carries the LR wavelengths here.'),
          check('Correct floor', c.port === port, 'Panel ' + c.port + (c.port === port ? ' · IDF ' + floors : ' · other circuit'),
            'Read the trace label. A matching physical connector can still land in the wrong closet.'),
        ],
      };
    },
  };
}

export const DESIGN = [
  {
    id: 'F46', title: 'When the hub goes dark', district: 'branch', tool: 'Metro circuit plan', practical: 'topology-sites',
    on: ['1.6.star', '1.6.mesh', '1.6.p2p', '3.1.physlog', '3.3.valid'],
    lesson: 'A star joins every spoke through a hub. In a full mesh every site has a direct path to every other. A partial mesh adds selected links. Remove the hub to see which alternate paths really exist.',
    experiment: 'Start with the star alone. Select Hub outage. Restore one link between clinics and trace who can still reach whom. Add the second link.',
    takeaway: 'A redundant design is only meaningful against a specified failure. Draw the surviving paths before spending money on every possible link.',
    make: mesh,
  },
  {
    id: 'F47', title: 'Two spines above the hall', district: 'data', tool: 'Fabric planner', practical: 'topology-sites',
    on: ['1.6.spine', '1.6.flows', '3.1.physlog', '3.2.traffic', '5.4.thru'],
    lesson: 'In a leaf-spine fabric, racks attach to leaves and each leaf reaches every spine. East-west traffic stays inside the hall. North-south traffic crosses its boundary. Both can compete for the same physical uplink.',
    experiment: 'Give Compute two links to one spine. Take each spine offline separately. Then restore diversity and compare the smallest rate with the combined demand.',
    takeaway: 'Buy independent paths before adding bandwidth. Size each remaining link for the worst simultaneous mix of internal and external traffic.',
    make: fabric,
  },
  {
    id: 'F48', title: 'One link on the drawing', district: 'data', tool: 'Link aggregation drill', practical: 'uplink',
    on: ['2.2.lag', '2.2.jumbo', '2.2.mtu', '2.2.dot1q', '5.2.susp', '5.2.giant', '5.4.thru'],
    lesson: 'A link aggregation group presents several physical cables as one logical link. LACP negotiates membership. Traffic is usually distributed by flow, so a single stream cannot assume it gets the sum of every cable.',
    experiment: 'Set this switch to passive while its peer waits. Then form the bundle and try the cut with just one member. Compare the data path with the bundle state.',
    takeaway: 'Check member state, VLAN permissions, frame size and capacity after losing one member. A working aggregate alone cannot prove the storage job will finish.',
    make: bundle,
  },
  {
    id: 'F49', title: 'Files and volumes', district: 'clinic', tool: 'Storage path test', practical: 'place-devices',
    on: ['1.2.nas', '1.2.san', '1.4.smb', '1.5.xproto', '1.6.p2p', '3.3.valid'],
    lesson: 'Network-attached storage presents files over a network service. A storage area network presents blocks to a host that manages its own file system. The host can reach the same volume over two separate fabrics.',
    experiment: 'Point both paths through fabric A. Compare a normal database mount with the result of losing A. Change the file service port separately.',
    takeaway: 'A working file share proves little about block storage. Match the host transport and test each independent path under load.',
    make: storage,
  },
  {
    id: 'F50', title: 'The annex riser', district: 'ward', tool: 'Fiber distribution panel', practical: 'link-parts',
    on: ['1.5.fiber', '1.5.speed', '1.5.xproto', '1.5.sfp', '1.5.qsfp', '1.5.sc', '1.5.lc', '1.5.mpo', '2.4.idf', '2.4.mdf', '2.4.fdp', '3.1.cablemap', '5.2.xmis'],
    lesson: 'The main frame connects the building’s intermediate frames. A distribution panel is a passive join. Match speed, module shape, optical standard, fiber, connector and destination independently.',
    experiment: 'Select a long-reach module for the short multimode run. Then restore both endpoints and try a different patch panel position.',
    takeaway: 'A transceiver can fit the slot and fail to carry light on this fiber. Trace the circuit and compare both endpoint specifications.',
    make: riser,
  },
];
