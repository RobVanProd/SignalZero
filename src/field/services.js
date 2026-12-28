import { walk, note } from './signals.js';
import { check, number, pick, table, toggle, v6prefix, sum } from './instruments.js';
import { parseIp } from '../engine/ipv4.js';
import { fmtIp6, parseCidr6 } from '../engine/ipv6.js';

function scale(n) {
  const floor = 1 + n % 3, max = 4 + Math.floor(n / 2);
  const load = [floor, max, max, floor].map(v => v * 100 - 10);
  const lines = [100, 250, 500, 1000];
  const needed = lines.find(r => r >= load[1]);
  const budget = 2 * (floor + max);
  return {
    ticket: 'A public booking application uses a private records database. Size the public workers for the morning rush and release extra capacity afterwards. Keep patient data in the private facility over the contracted private line.',
    facts: [['Requests per minute', load.join(' → ') + ' in four equal billing periods. The schedule is known before each period.'],
      ['Worker', 'Each worker handles 100 requests/minute. Reserve at least one. Automatic scaling uses the observed demand within the configured limits.'],
      ['Records path', 'Allow 1 Mb/s per request/minute in this load test. Lease the smallest sufficient circuit.'],
      ['Cost', 'Up to ' + budget + ' worker-periods. Fixed capacity runs the configured maximum for all four periods.']],
    fields: [
      toggle('elastic', 'Scale with demand', false, true),
      number('min', 'Always-on workers', 1, 12, max, floor),
      number('max', 'Worker ceiling', 1, 12, floor, max),
      pick('line', 'Database connection', [['Internet', 'Public internet'], ...lines.map(r => [r, 'Private · ' + r + ' Mb/s'])], 'Internet', needed),
    ],
    read(c) {
      const valid = c.min <= c.max, dedicated = c.line !== 'Internet';
      const workers = load.map(q => !valid ? 0 : !c.elastic ? c.max : Math.max(c.min, Math.min(c.max, Math.ceil(q / 100))));
      const served = load.map((q,i) => Math.min(q, workers[i] * 100, dedicated ? c.line : 0));
      return {
        get follow() {
          return walk(this.tests,
            ['Requests',
              [0,load[1]+' Mb/s',dedicated?c.line+' Mb/s':'Internet','Each request per minute requires 1 Mb/s of database capacity in this replay. Pick the smallest private circuit that can sustain the peak.'],
              [1,load[0]+' / min',c.min+' workers','Round quiet demand up to whole workers at 100 requests per minute. A high minimum keeps spare workers running after the rush.'],
              [2,load[1]+' / min',c.max+' maximum','The worker ceiling and database connection both limit service. Check the minimum does not exceed the maximum.',
                workers[1]+' ready · '+served[1]+' served per minute']],
            ['Billing',
              note('Four periods','Quiet','Rush and return',workers.join(' → ')+' workers',
                'With scaling on, the worker count follows demand within both limits. With scaling off, the maximum runs for all four periods.'),
              [3,'Worker-periods',budget+' allowed','Add the four worker counts. After the rush, release spare capacity while keeping the quiet period covered.',
                workers.join(' + ')+' = '+sum(workers)]]
          );
        },
        diagram: table(['Period', 'Requests', 'Workers', 'Served'], load.map((q,i) => [i + 1,q,workers[i],served[i]])),
        tests: [
          check('Private connection', dedicated && c.line === needed, !dedicated ? 'Database refused public path' : c.line + ' Mb/s leased',
            'Keep the sensitive service on the private side. Compare the largest request period with the reserved circuit sizes.'),
          check('Off-peak reserve', c.min === floor, c.min * 100 + ' requests/minute reserved', 'Round up the low-period demand to whole workers. Reserve just enough capacity for it.'),
          check('Rush capacity', valid && max === c.max && served[1] === load[1], valid ? served[1] + ' / ' + load[1] + ' · ceiling ' + c.max : 'Floor exceeds ceiling',
            'Set the ceiling to the smallest whole number of workers serving the peak. Test the connection too.'),
          check('Scale back', valid && c.elastic && workers[3] === floor && sum(workers) <= budget,
            !valid ? 'Floor exceeds ceiling' : (c.elastic ? 'Auto' : 'Fixed') + ' · last period ' + workers[3] + ' · ' +
              sum(workers) + ' / ' + budget + ' worker-periods', 'Elasticity includes releasing resources. Compare period four with period one and add every period’s workers.'),
        ],
      };
    },
  };
}

function distribution(n) {
  const origin = 'Origin', edges = ['Quay', 'West', 'South'];
  const near = n % 3, reserve = (near + 1) % 3, far = (near + 2) % 3;
  const cost = i => i === near ? 10 : i === reserve ? 20 : 60;
  const times = [15, 30, 60, 120], age = times[n % 4], budget = 120 / age;
  return {
    ticket: 'Put public timetables near the station while keeping passenger account pages private. Two caches can advertise the shared service address. The fast site may fail. Keep both round trips below 40 ms.',
    facts: [['Network map', edges.map((e,i) => e + ' · ' + cost(i) + ' ms · path cost ' + cost(i)).join(' / ')],
      ['Anycast', 'Advertise from two distinct edges. The router prefers the lowest advertised path cost. The drill withdraws that path. The origin is 95 ms away and announces the address as the last resort.'],
      ['Schedule', 'Publish one common timetable, at most ' + age + ' s stale. Each active cache sees a continuous stream for 120 s, starting empty.'],
      ['Budget', 'During a 120 s interval with no failures, allow at most ' + budget + ' origin timetable fetches from the selected cache. Never share account responses.']],
    fields: [
      pick('a', 'First announcement', edges, edges[far], edges[near]),
      pick('b', 'Second announcement', edges, edges[far], edges[reserve]),
      pick('policy', 'Cache policy', ['Bypass', 'Public timetable', 'All pages'], 'All pages', 'Public timetable'),
      pick('ttl', 'Timetable cache lifetime', times.map(t => [t,t + ' seconds']), age === 120 ? 15 : 120, age),
    ],
    read(c) {
      const order = Array.from(new Set([c.a,c.b])).sort((x,y) => cost(edges.indexOf(x)) - cost(edges.indexOf(y)));
      const ms = s => s ? cost(edges.indexOf(s)) : 95;
      const cached = c.policy !== 'Bypass', fetches = cached ? 120 / c.ttl : 120;
      const time = i => cached ? ms(order[i]) : 95;
      return {
        get follow() {
          return walk(this.tests,
            ['Delivery',
              [0,'Client',cached?order[0]:'Origin','Anycast uses the lowest advertised routing cost. The costs and times on this map happen to agree. Bypassing the caches sends reads to the origin.'],
              [1,'First edge lost',cached&&order[1]?order[1]:'Origin','Withdraw the winning route and compare the remaining response time. Two announcements from the same location leave no independent alternate.']],
            ['Cache policy',
              [2,c.policy,'Shared cache','A timetable belongs to everyone. An account response belongs to one passenger. A fast shared response can still breach the privacy requirement.'],
              [3,c.ttl+' s lifetime',age+' s maximum','Short lifetimes increase origin requests. A long lifetime keeps stale data available. Meet the age and fetch limits together.',
                cached?'120 ÷ '+c.ttl+' = '+fetches+' fetches':'One request to origin per read']]
          );
        },
        diagram: table(['State', 'Serving path', 'Round trip'], ['Steady', 'Preferred site lost'].map((s,i) =>
          [s, cached && order[i] ? order[i] : origin, time(i) + ' ms'])),
        tests: [
          check('Normal read', time(0) < 40, time(0) + ' ms', 'The lowest announced routing cost wins. An uncached timetable always comes from the origin in this drill.'),
          check('Withdrawal', time(1) < 40, time(1) + ' ms', 'Remove the winning edge. Repeating one site leaves no alternate announcement.'),
          check('Private accounts', c.policy !== 'All pages', c.policy === 'All pages' ? 'Shared response' : 'Direct to origin',
            'Only the public object should be shared. Keep account responses out of the shared cache.'),
          check('Freshness and load', cached && c.ttl <= age && fetches <= budget, fetches + ' origin reads · ' + (cached ? c.ttl : 0) + ' s max age',
            'Shorter lifetimes reduce stale time but increase fetches. Divide the interval by the lifetime, including the first cold fetch.'),
        ],
      };
    },
  };
}

function overlay(n) {
  const vlan = 31 + n, far = 61 + n, segment = 50200 + 6 * n, tenant = segment + 1;
  const size = n % 2 ? 9000 : 1500;
  return {
    ticket: 'Extend the archive segment between two server halls without joining the neighboring tenant. Map the two local VLAN numbers to one VXLAN network identifier (VNI). Carry full packets across the routed underlay.',
    facts: [['West host', 'Access VLAN ' + vlan + ' · approved VNI ' + segment + ' · inner IP MTU ' + size],
      ['East host', 'Access VLAN ' + far + ' · adjacent tenant uses VNI ' + tenant],
      ['Fabric', 'Outer IPv4, UDP, VXLAN plus inner Ethernet add 50 bytes to the inner IP packet here. No inner VLAN tag. Choose the minimum sufficient underlay IP MTU.'],
      ['Switches', 'Physical routes and tunnel endpoints are already up. Encapsulation and decapsulation use the local mappings below.']],
    fields: [
      number('west', 'West VNI', 1, 16777214, vlan, segment),
      number('east', 'East VNI', 1, 16777214, tenant, segment),
      number('vlan', 'East local VLAN', 2, 4094, vlan, far),
      number('mtu', 'Underlay IP MTU', 1280, 9400, size, size + 50, 'bytes'),
    ],
    read(c) {
      const same = c.west === c.east && c.west === segment;
      const secure = c.west !== tenant && c.east !== tenant;
      const correct = c.vlan === far && same;
      const total = size + 50;
      return {
        get follow() {
          return walk(this.tests,
            ['Overlay',
              [0,'West '+c.west,'East '+c.east,'A virtual network identifier (VNI) separates tenants across the overlay. Check both ends for the neighboring tenant’s ID.'],
              note('Encapsulation','VLAN '+vlan,'VNI '+c.west,'West maps local frames into a tunnel',
                'The local VLAN need not have the same number in both halls. The VNI carries the segment identity across the routed underlay.'),
              [1,'VNI '+c.east,'VLAN '+c.vlan,'East must recognize the same approved segment and map it to the local destination VLAN. A shared number alone cannot select the right local port.'],
              [2,'Inner packet','Underlay','Small packets can pass through an undersized path. Add this installation’s complete encapsulation overhead when checking the full packet.',
                size+' + 50 = '+total+' B'],
              [3,c.mtu+' B',total+' B required','Use the smallest sufficient underlay MTU specified by this order. The overhead belongs on the transport path.']]
          );
        },
        diagram: table(['Point', 'Identifier', 'IP packet'], [['West LAN', 'VLAN ' + vlan, size],
          ['Encapsulation', 'VNI ' + c.west, total], ['Decapsulation', 'VNI ' + c.east, c.mtu < total ? 'Too large' : total],
          ['East LAN', 'VLAN ' + c.vlan, correct && total <= c.mtu ? size : 'No full packet']]),
        tests: [
          check('Tenant boundary', secure, secure ? 'Neighbor VNI unused' : 'Conflicting mapping', 'Leave the neighboring tenant on its assigned VNI. A local VLAN number is not a global overlay identity.'),
          check('Overlay delivery', correct, !same ? 'Wrong overlay' : correct ? 'Small packet arrived' : 'Wrong access VLAN',
            'Both mappings must name the same assigned segment. The VLAN IDs at the two ends may be different.'),
          check('Full packet', correct && total <= c.mtu, total + ' B needed · ' + c.mtu + ' B available' + (correct ? '' : ' · wrong mapping'),
            'After the VNI works, add the outer headers and inner Ethernet framing to the original IP packet.'),
          check('Minimum MTU', c.mtu === total, 'Underlay limit ' + c.mtu + ' B', 'Use exactly the capacity needed for this encapsulation.'),
        ],
      };
    },
  };
}

function nat64(n) {
  const site = 50 + n, prefix = '2001:db8:' + site + ':64::/96', old = '2001:db8:ff:64::/96';
  const legacy = '192.0.2.' + (50 + n), native = '2001:db8:' + site + ':1::20';
  const base = parseCidr6(prefix).addr.slice(0,24);
  return {
    ticket: 'An IPv6-only floor must access an older IPv4-only booking host and a native IPv6 records service by name. The edge translator has a reserved /96. Keep native traffic on its existing route.',
    facts: [['Records', 'Native AAAA ' + native + ' · no translation required'],
      ['Bookings', 'Only an A record · ' + legacy + ' · an IPv4 path to the host exists from the translator'],
      ['Translation', 'NAT64 prefix ' + prefix + ' · the last 32 bits contain the IPv4 destination. The resolver must synthesize only when AAAA is missing.']],
    fields: [
      pick('policy', 'DNS64 policy', ['Disabled', 'Missing AAAA only', 'Suppress native AAAA'], 'Disabled', 'Missing AAAA only'),
      v6prefix('synth', 'Resolver synthesis prefix', old, prefix),
      v6prefix('route', 'Route to NAT64', old, prefix),
    ],
    read(c) {
      const dns = parseCidr6(c.synth), rt = parseCidr6(c.route);
      const ip = dns.len === 96 && c.policy !== 'Disabled' ? dns.addr.slice(0,24) + parseIp(legacy).toString(16).padStart(8,'0') : null;
      const routes = rt.len === 96 && rt.addr.slice(0,24) === base;
      const valid = ip && ip.startsWith(base), direct = c.policy !== 'Suppress native AAAA';
      const text = ip ? fmtIp6(ip) : 'No synthetic address';
      return {
        get follow() {
          return walk(this.tests,
            ['IPv4 booking',
              note('Legacy answer','A record',legacy,'IPv4 bytes · '+legacy.split('.').map(x=>Number(x).toString(16).padStart(2,'0')).join(' '),
                'There is no native AAAA answer for this host. DNS64 can place the four IPv4 octets into the final 32 bits of a synthetic IPv6 address.'),
              [0,c.synth,'DNS64','Use the translator’s /96 prefix. The supplied prefix leaves exactly 32 bits for the older destination.'],
              [1,'IPv6 router','NAT64','Resolving a name does not create a route. The matching synthetic prefix must reach the translator.'],
              [2,text,legacy,'The translator extracts the IPv4 destination and handles the return mapping. Verify the booking application.']],
            ['IPv6 records',
              note('Native answer','AAAA',native,c.policy,'This server already has an IPv6 address. Replacing or dropping that record breaks a separate path.'),
              [3,'Client','Records','Use native IPv6 for the records service. DNS64 should synthesize an answer only where a native one is missing.']]
          );
        },
        diagram: table(['Step', 'Bookings', 'Records'], [['DNS result', text, direct ? native : 'Suppressed'],
          ['Gateway', valid && routes ? 'NAT64' : 'Unreachable', direct ? 'Native IPv6' : 'Unreachable'],
          ['Final IP', valid && routes ? legacy : '—', direct ? native : '—']]),
        tests: [
          check('Synthetic address', valid, text, 'The A record supplies the last 32 bits. Put the site’s assigned /96 before them to build the IPv6 answer.'),
          check('Translator route', routes, c.route, 'Send the specific translation prefix to the edge. A DNS answer by itself does not build a route.'),
          check('Booking lookup and fetch', valid && routes, valid && routes ? 'IPv6 → IPv4 · HTTP 200' : 'No usable translation',
            'The resolver and the translator must agree on the prefix. Verify both the returned address and the destination reached.'),
          check('Native records', direct, direct ? 'Direct IPv6 · HTTP 200' : 'No AAAA answer', 'Keep the real IPv6 answer. Synthesis is needed only for a name with no usable AAAA record here.'),
        ],
      };
    },
  };
}

function lifecycle(n) {
  const types = ['unsupported', 'update', 'retired', 'current'];
  const names = ['Lobby', 'Imaging', 'Admissions', 'Annex'];
  const choices = [['keep', 'Keep in service'], ['upgrade', 'Apply approved firmware'], ['replace', 'Install replacement'], ['retire', 'Sanitize and retire']];
  const cost = { keep: 0, upgrade: 2, replace: 9, retire: 1 };
  const catalog = {
    unsupported: ['Live · support ended', 'No update', 'replace'],
    update: ['Live · supported', 'Below baseline', 'upgrade'],
    retired: ['Disconnected · returned', 'Config retained', 'retire'],
    current: ['Live · end of sale', 'Supported and current', 'keep'],
  };
  const items = names.map((name,i) => {
    const key = types[(i * (n >= 4 ? 3 : 1) + n) % 4];
    return { id: 'a' + i, name, key, record: catalog[key] };
  });
  return {
    ticket: 'Close the equipment audit. Keep all live locations on supported firmware. Release the returned unit and sanitize it. Selling a model has ended at one site but the support contract still runs.',
    facts: [...items.map(t => [t.name, t.record[0] + ' · ' + t.record[1]]),
      ['Window', '12 credits. Keeping costs 0, patching 2, replacement 9 and sanitizing a return 1. A replacement includes sanitizing the old unit. Install only at a live site.']],
    fields: items.map(t => pick(t.id, t.name + ' switch', choices, 'keep', t.record[2])),
    read(c) {
      const results = items.map(t => {
        const action = c[t.id];
        const returned = t.key === 'retired';
        const online = !returned && action !== 'retire';
        const ok = returned ? action === 'retire' : online && (action === 'replace' || t.key === 'current' || t.key === 'update' && action === 'upgrade');
        return { ...t, action, ok, online,
          outcome: returned ? ok ? 'Sanitized' : 'Asset still assigned' : !online ? 'Offline' : ok ? 'Supported · current' : t.key === 'unsupported' ? 'No vendor support' : 'Old firmware' };
      });
      const bill = sum(results.map(t => cost[t.action]));
      const active = results.filter(t => t.online);
      const returned = results.find(t => t.key === 'retired');
      return {
        get follow() {
          return walk(this.tests,
            ['Live equipment',
              ...results.filter(t=>t.key!=='retired').map(t=>note('Support review',t.name,t.action,t.outcome,
                t.record[0]+' · '+t.record[1]+'. Compare the operation with the vendor’s support status.')),
              [0,'Live sites','Online','Removing an unsupported unit can hide the warning while taking a site offline. Keep all live locations operating.'],
              [1,'Live sites','Baseline','An update can bring supported hardware current. Once support has ended a new firmware selection alone cannot restore coverage.']],
            ['Return',
              [2,returned.name,returned.action,'Close the assignment and sanitize stored configuration before returning equipment. The returned unit serves no live site.'],
              [3,'Work order','12 credits','Total the selected actions. Preserve supported, current equipment so the budget can cover the unit that needs replacement.',
                results.map(t=>cost[t.action]).join(' + ')+' = '+bill]]
          );
        },
        diagram: table(['Site', 'Action', 'Post-change audit'], results.map(t => [t.name, choices.find(o => o[0] === t.action)[1], t.outcome])),
        tests: [
          check('Service continuity', active.length === 3, active.length + ' / 3 locations online', 'Retirement removes equipment from service. A live switch needs a working replacement.'),
          check('Supported baseline', active.length === 3 && active.every(t => t.ok), active.filter(t => t.ok).length + ' / 3 current',
            'A sold-out model can still have support. Apply approved patches where available. Replace an active unit that can no longer receive fixes.'),
          check('Asset return', returned.ok, returned.outcome, 'Remove the old configuration and release the returned asset from inventory.'),
          check('Change cost', bill <= 12, bill + ' / 12 credits', 'Reserve the replacement for the site that has lost support. Preserve current, supported equipment.'),
        ],
      };
    },
  };
}

export const SERVICES = [
  {
    id: 'F51', title: 'The morning rush', district: 'public', tool: 'Hybrid cloud capacity', practical: 'cloud-vpc',
    on: ['1.3.hybrid', '1.3.public', '1.3.private', '1.3.scale', '1.3.elastic', '1.3.direct', '4.1.local', '5.4.bottle'],
    lesson: 'Scalability allows a service to handle more work. Elasticity adds and releases capacity with demand. In a hybrid deployment the public tier can grow while data stays in a private facility. Size the path between them too.',
    experiment: 'Keep the same ceiling but disable automatic scaling. Compare service during the surge with the cost after the rush. Then try the smallest private circuit.',
    takeaway: 'A fast front end still waits for a slow database path. Size the complete service, measure the peak and check that resources are released later.',
    make: scale,
  },
  {
    id: 'F52', title: 'The departure board', district: 'public', tool: 'Edge cache and anycast', practical: 'place-devices',
    on: ['1.2.cdn', '1.2.proxy', '1.2.ttl', '1.4.anycast', '3.3.aa', '5.4.lat'],
    lesson: 'A content delivery network puts copies near users. Anycast lets several locations advertise the same service address. Routing selects a path by its policy and metrics. Only common content should enter the shared cache.',
    experiment: 'Repeat the preferred edge in both slots. Check normal service, then withdraw that edge. Increase the cache lifetime and compare origin load with stale time.',
    takeaway: 'Measure the alternate route, freshness and data boundaries as well as normal latency. Lowest path cost need not mean closest on a map.',
    make: distribution,
  },
  {
    id: 'F53', title: 'The archive between halls', district: 'data', tool: 'VXLAN mapping', practical: 'uplink',
    on: ['1.1.encap', '1.8.vxlan', '1.8.dci', '1.3.tenant', '2.2.mtu', '2.2.jumbo', '5.3.vlan'],
    lesson: 'VXLAN wraps an Ethernet frame in a UDP packet that routers can carry. The virtual network identifier names the segment between tunnel endpoints. Each end maps it to a local VLAN, whose number can differ.',
    experiment: 'Put the same VLAN number at both edges. Then restore the local mapping and lower the outer MTU. Compare small and full-size packets.',
    takeaway: 'Read the mapping at each edge. The overlay selects the virtual segment. The physical underlay must carry the larger packet.',
    make: overlay,
  },
  {
    id: 'F54', title: 'A name from the old network', district: 'branch', tool: 'DNS64 and NAT64', practical: 'v6-sites',
    on: ['1.8.nat64', '1.8.v6', '3.4.aaaa', '3.4.a', '3.4.recur', '2.1.prefix'],
    lesson: 'An IPv6-only desk cannot use an IPv4 address directly. DNS64 can synthesize an IPv6 answer from an A record. A route sends that address to NAT64, which translates the traffic to IPv4. Real IPv6 records keep their own path.',
    experiment: 'Change only the route to the translator. Look at the answer the client receives. Restore the route and suppress the native record instead.',
    takeaway: 'Check the synthesized destination, the matching route and a native IPv6 name. A plausible answer cannot prove there is a translator on its path.',
    make: nat64,
  },
  {
    id: 'F55', title: 'Last day of support', district: 'ward', tool: 'Lifecycle register', practical: 'asset-audit',
    on: ['3.1.hw', '3.1.sw', '3.1.eol', '3.1.eos', '3.1.fw', '3.1.warranty', '3.1.decom', '3.1.patch', '5.1.doc'],
    lesson: 'A vendor may stop selling a device long before support ends. Inventory must record which hardware is in use, which software runs on it and when fixes stop. A returned unit can still contain private configuration.',
    experiment: 'Replace an older device that still receives support. Compare the effect on compliance with the effect on the budget. Put the returned unit back on the books.',
    takeaway: 'Use support dates and actual software state to prioritize changes. Verify service, update the inventory and account for retired equipment.',
    make: lifecycle,
  },
];
