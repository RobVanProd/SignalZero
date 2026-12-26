import { walk, note } from './signals.js';
import { broadcastOf, inSubnet, overlaps, parseCidr, parseIp } from '../engine/ipv4.js';
import { lookup } from '../engine/routing.js';
import { check, number, path, pick, prefix, rate, table, toggle } from './instruments.js';

function egress(n) {
  const pool = '10.' + (40 + n) + '.', edge = pool + '0.', node = pool + '8.11';
  const nat = edge + (10 + n), az = '198.51.100.' + (12 + 4 * n);
  const other = '198.51.100.' + (13 + 4 * n), pub = '203.0.113.2';
  return {
    ticket: 'The clinic put a records worker in a virtual private cloud (VPC). Let it fetch signed updates from one approved public source address. Keep the worker private and preserve the public status page.',
    facts: [['Private subnet', node + '/24 · no public IP permitted'],
      ['Public subnet', edge + '0/24 · NAT gateway ' + nat + ' · status page has its own public address'],
      ['Provider', 'Either reserved address can bind to NAT. The update vendor accepts only ' + az + '.'],
      ['Gateway model', 'Public traffic needs an attached internet gateway (IGW) and a public mapping. Only the NAT gateway tracks and translates private connections.']],
    fields: [
      toggle('igw', 'Attach IGW to VPC', true, true),
      pick('edge', 'Public default route', ['Drop', 'IGW', 'NAT'], 'NAT', 'IGW'),
      pick('inside', 'Private default route', ['Drop', 'IGW', 'NAT'], 'IGW', 'NAT'),
      pick('external', 'NAT public address', n % 2 ? [other, az] : [az, other], other, az),
      toggle('expose', 'Assign worker a public IP', true, false),
    ],
    read(c) {
      const outside = c.igw && c.edge === 'IGW';
      const translated = outside && c.inside === 'NAT';
      const direct = c.igw && c.inside === 'IGW' && c.expose;
      const source = translated ? c.external : direct ? pub : null;
      return {
        get follow() {
          return walk(this.tests,
            ['Public page',
              note('Attachment','VPC','Internet gateway',c.igw?'Attached':'Detached',
                'The internet gateway connects this virtual network to the outside. A route must still select it.'),
              [0,'Public default',c.edge,'The public status page already has a public address. Check the subnet’s own way out. Pointing NAT back to itself cannot get it online.']],
            ['Worker',
              note('Private lookup',node,c.inside,c.inside==='NAT'?'Next hop '+nat:c.inside==='IGW'?'Direct internet route':'No route',
                'A private worker uses the translator’s inside address. The translator itself needs the public subnet’s working internet route.'),
              [1,source || 'No source','Vendor','NAT rewrites the private source. The vendor checks the resulting address against its approved list. A direct connection would present a different source.',
                'Expected '+az],
              [2,node,'Private subnet','The worker needs outbound updates only. Check for a public mapping even when the vendor accepts the translated request.']]
          );
        },
        diagram: path(['Worker', node, true], ['Private route', c.inside === 'NAT' ? nat : c.inside, c.inside === 'NAT'],
          ['Internet', source || 'No path', !!source], ['Updates', !source ? 'Timeout' : source === az ? 'HTTP 200' : 'Denied', source === az]),
        tests: [
          check('Public status page', outside, outside ? 'HTTPS 200' : c.edge === 'NAT' ? 'NAT points to itself' : 'No public return route',
            'Check the public route table and VPC attachment. The internet-facing NAT gateway also needs a route to the IGW.'),
          check('Worker egress', source === az, source ? 'Vendor sees ' + source : 'No translated connection',
            'Use NAT as the private default. The vendor sees the gateway’s public address. Bind an address on its approved list.'),
          check('Private boundary', !c.expose && !direct, c.expose ? 'Public mapping assigned' : 'No public mapping',
            'Remove the worker’s individual public IP. A NAT mapping created by an outbound request is sufficient for its reply.'),
        ],
      };
    },
  };
}

function balance(n) {
  const listener = 8000 + 10 * n, ready = ['/ready', '/live', '/health'][n % 3];
  const peak = 180 + 35 * n, unit = 100, each = Math.ceil(peak / unit);
  return {
    ticket: 'The public appointment service must survive either availability zone going offline at peak demand. Send traffic only to ready workers and reserve the fewest instances needed.',
    facts: [['Front door', 'TLS terminates at the load balancer on port 443. Workers speak HTTP on TCP ' + listener + '.'],
      ['Probe', ready + ' returns 200 when ready. Other paths return 404. Each worker handles ' + unit + ' requests/s.'],
      ['Demand', peak + ' requests/s · independent zones A and B · no time to launch replacements'],
      ['Balancer', 'A healthy pool shares requests evenly. An empty pool sends 503. Each zone has its own power.']],
    fields: [
      number('port', 'Backend TCP port', 1, 65535, 443, listener),
      pick('probe', 'HTTP health path', ['/', '/ready', '/live', '/health'], '/', ready),
      number('a', 'Instances in A', 0, 10, each, each), number('b', 'Instances in B', 0, 10, 0, each),
    ],
    read(c) {
      const ok = c.port === listener && c.probe === ready;
      const health = c.port !== listener ? 'Connection refused' : ok ? 'HTTP 200' : 'HTTP 404';
      const a = ok ? c.a * unit : 0, b = ok ? c.b * unit : 0;
      const scenarios = [['Normal', a + b], ['Zone A offline', b], ['Zone B offline', a]];
      return {
        get follow() {
          return walk(this.tests,
            ['Listener',
              note('Probe','Balancer',c.port+' '+c.probe,health,
                'The check must reach the correct port and application path. A refused connection and an HTTP error describe different failures.'),
              [0,'Ready workers','Pool','Only machines that pass the readiness check can take bookings. An empty pool cannot serve a request.',
                'Normal capacity '+(a+b)+' requests/s']],
            ...[[1,'Zone B',c.b,b],[2,'Zone A',c.a,a]].map(([i,name,count,cap])=>['Lose '+(i===1?'A':'B'),
              note('Survivors',name,'Ready capacity',count+' reserved · '+cap+' requests/s ready',
                'Remove every worker in the failed zone. Compare only the surviving ready pool with peak demand.'),
              [i,name,peak+' requests/s','Healthy capacity in the failed zone contributes nothing during this outage. Both single-zone drills must succeed.'],
              [3,'A + B','Cost limit','Reserve enough whole workers for either survivor to serve the peak on its own. Check the combined bill after rounding up.',
                peak+' ÷ '+unit+' per worker in one zone']])
          );
        },
        diagram: table(['Drill', 'Ready capacity', 'Rejected/s'], scenarios.map(([k, cap]) => [k, cap + ' req/s', Math.max(0, peak - cap)])),
        tests: [
          check('Health probe', ok && a + b > 0, a + b === 0 && ok ? 'Empty pool' : health,
            'The front-end TLS listener and backend HTTP service use different ports. Check both the worker port and readiness path.'),
          ...scenarios.slice(1).map(([name, cap]) => check(name, cap >= peak, Math.min(cap, peak) + ' / ' + peak + ' served',
            'Divide peak requests by the capacity per worker and round up. The surviving zone must carry all traffic by itself.')),
          check('Reservation cost', c.a + c.b <= 2 * each, c.a + c.b + ' instances', 'Reserve the smallest whole number of workers that can handle the peak in each independent zone.'),
        ],
      };
    },
  };
}

function peering(n) {
  const a = '10.' + (80 + n) + '.0.0/20', b = '10.' + (80 + n) + '.64.0/20';
  const shared = '10.' + (80 + n) + '.32.0/20';
  const cut = mask => parseCidr(mask).ip;
  const networks = [a, b, shared].map(cut);
  const choices = ['Internet', 'Shared', 'Direct'];
  return {
    ticket: 'Two tenants already exchange data with the shared services VPC. Connect the archive and the ward directly with one least-scope route at each end. Keep unrelated destinations on their existing paths.',
    facts: [['Ward', a + ' · ward → shared already works'], ['Archive', b + ' · archive → shared already works'],
      ['Shared', shared + ' · peering does not forward transit traffic'],
      ['Policy', 'Direct peering requires acceptance. Existing local and shared routes remain. Security policies already allow both tenant blocks.']],
    fields: [
      toggle('link', 'Accept ward and archive peering', false, true),
      prefix('forward', 'Ward route destination', shared, b), pick('fwd', 'Ward next hop', choices, 'Shared', 'Direct'),
      prefix('back', 'Archive route destination', shared, a), pick('rev', 'Archive next hop', choices, 'Shared', 'Direct'),
    ],
    read(c) {
      const trace = (dst, rule, choice, first) => {
        const p = parseCidr(rule);
        const table = [{ net: 0, len: 0, ad: 10, via: 'Internet' }, { net: networks[2], len: 20, ad: 1, via: 'Shared' },
          { net: networks[1 - dst], len: 20, ad: 0, via: 'Local' },
          { net: p.ip, len: p.len, ad: 5, via: choice }];
        const next = ip => lookup(table, ip).via;
        const samples = [networks[dst] + 5, broadcastOf(networks[dst], 20) - 2].map(next);
        const full = p.len === 20 && p.ip === networks[dst] && samples.every(v => v === 'Direct');
        const extra = p.len < 20 || overlaps(p.ip, p.len, networks[2], 20) || next(networks[2] + 8) !== 'Shared';
        return { full, extra, row: [first, ...samples, next(networks[2] + 8)] };
      };
      const ward = trace(1, c.forward, c.fwd, 'Ward'), arc = trace(0, c.back, c.rev, 'Archive');
      return {
        get follow() {
          return walk(this.tests,
            ['Peer link',
              [0,'Ward','Archive','The existing links to Shared do not provide transit between the two tenants. A direct peering connection must also be active.'],
              [1,c.forward,c.fwd,'Check a low and a high address. A narrower route can direct one request correctly while sending the other one to the default.',
                'Low / high · '+ward.row.slice(1,3).join(' / ')],
              [2,c.back,c.rev,'Reverse the lookup at the archive. Its route must cover the whole ward range over the same direct link.',
                'Low / high · '+arc.row.slice(1,3).join(' / ')]],
            ['Boundaries',
              note('Shared service','Ward','Archive',ward.row[3]+' · '+arc.row[3],
                'A sample tests a particular address. Compare the full route prefixes too, because a broader route could capture additional tenants.'),
              [3,c.forward,c.back,'Keep the two destinations to their assigned /20 networks. Existing shared traffic must keep using Shared.']]
          );
        },
        diagram: table(['From', 'Peer low', 'Peer high', 'Shared'], [ward.row, arc.row]),
        tests: [
          check('Peer state', c.link, c.link ? 'Direct · active' : 'Direct · pending', 'Two working connections to Shared cannot carry transit traffic. Accept a direct connection between the tenants.'),
          check('Ward to archive', c.link && ward.full, ward.full ? c.link ? 'Direct' : 'Route inactive' : 'Peer /20 incomplete',
            'On the ward side, match the entire remote archive block. Select its direct peer. Shared is not a transit router.'),
          check('Reply path', c.link && arc.full, arc.full ? c.link ? 'Direct' : 'Route inactive' : 'Return /20 incomplete',
            'Install a return route to the ward block in the archive route table. A successful request alone proves only half a transaction.'),
          check('Route scope', !ward.extra && !arc.extra, ward.extra || arc.extra ? 'Shared or wider space included' : 'Shared routes intact',
            'Use the exact remote /20. A summary can absorb unrelated tenant space or conflict with the shared route.'),
        ],
      };
    },
  };
}

function lists(n) {
  const client = '10.' + (22 + n) + '.5.', port = [443, 8443, 9443][n % 3];
  const low = 49000 + n * 1000, high = low + 799;
  const range = client + '0/24';
  return {
    ticket: 'An internal web portal times out after the firewall migration. Restore all allowed client connections and no others. The subnet list and the instance group both default to deny.',
    facts: [['Clients', range + ' only · TCP source ports ' + low + '–' + high],
      ['Portal', 'HTTPS on TCP ' + port + '. The subnet list already allows inbound TCP ' + port + ' from any source.'],
      ['Instance group', 'Stateful. Permitted sessions automatically admit replies. Limit new sessions to the client network and service port.'],
      ['Subnet list', 'Stateless. Outbound rule already scoped to the client subnet. Permit only the reply destination port range.']],
    fields: [
      prefix('source', 'Group · source network', '0.0.0.0/0', range),
      number('port', 'Group · destination TCP', 1, 65535, 80, port),
      number('low', 'List · outbound first port', 1, 65535, port, low),
      number('high', 'List · outbound last port', 1, 65535, port, high),
    ],
    read(c) {
      const p = parseCidr(c.source), from = ip => inSubnet(parseIp(ip), p.ip, p.len);
      const probe = (ip, src) => {
        const group = from(ip) && c.port === port;
        const list = group && src >= c.low && src <= c.high && ip.startsWith(client);
        return [ip + ' / ' + src, group ? 'Allowed' : 'Denied', !group ? '—' : list ? 'Reply' : 'Dropped'];
      };
      const rows = [probe(client + '1', low), probe(client + '254', high), probe('10.200.1.6', low)];
      const svc = rows.slice(0, 2).every(row => row[1] === 'Allowed');
      const replies = rows.slice(0, 2).every(row => row[2] === 'Reply');
      return {
        get follow() {
          return walk(this.tests,
            ['Session',
              note('Open','Client :'+low,'Server :'+port,rows[0][1]+' by the instance group',
                'The client chooses a temporary source port and sends to the server listener. The stateful group matches source network and destination port.'),
              [0,c.source,'TCP '+c.port,'Check both client addresses. The first SYN starts a session only when the service and client are both in scope.'],
              [1,'Server :'+port,'Client :'+low,'Source and destination reverse on a reply. The instance remembers the connection. The independent subnet list checks the return ports again.',
                'Return destinations '+c.low+'–'+c.high]],
            ['Scope',
              note('Control','10.200.1.6','Portal',rows[2][1]+' by the instance group',
                'A permitted client tests reachability. A client outside the authorized range tests an important boundary.'),
              [2,c.source,c.low+'–'+c.high,'A few successful tests cannot prove least privilege. Compare both ends of the allowed interval, the complete source prefix and the service port.']]
          );
        },
        diagram: table(['Client / source TCP', 'Stateful in', 'Stateless out'], rows),
        tests: [
          check('New connections', svc, svc ? 'Both SYNs delivered' : 'SYN blocked',
            'A new session arrives with the server port as its destination. Allow the full authorized client network at that port.'),
          check('Return traffic', replies, !svc ? 'No complete request set' : replies ? 'Both replies delivered' : 'SYN-ACK dropped',
            'The reply destination is the client’s temporary source port. Include the entire published range in the outbound list.'),
          check('Least privilege', p.ip === parseIp(client + '0') && p.len === 24 && c.low === low && c.high === high && c.port === port,
            rows[2][1] === 'Allowed' ? 'Unauthorized source admitted' : c.low > c.high ? 'Reversed interval' :
              'Group ' + c.source + ' TCP ' + c.port + ' · list ' + c.low + '–' + c.high,
            'A broad group can admit unauthorized SYNs even if replies fail. Keep both rules within the published contract.'),
        ],
      };
    },
  };
}

function wan(n) {
  const providers = ['Fiber', 'Cable', 'Cellular'];
  const profiles = [
    { delay: 16, jitter: 3, loss: 0.2, cap: 35 + 5 * n },
    { delay: 65 + n, jitter: 14, loss: 0.4, cap: 100 + n * 10 },
    { delay: 32, jitter: 26 + n, loss: 1.8, cap: 160 + n * 8 },
  ];
  // Performance belongs to a particular measured circuit, never to the label.
  const order = [[0, 1, 2], [1, 2, 0], [2, 0, 1], [1, 0, 2], [0, 2, 1], [2, 1, 0], [0, 1, 2], [2, 0, 1]][n];
  const links = order.map(i => profiles[i]);
  const name = index => providers[order.indexOf(index)];
  const sync = 120 + n * 10, phone = 8 + 2 * n;
  return {
    ticket: 'Route live dispatch calls and bulk replication over three WAN links. Pass the normal voice target and the degraded target after its primary circuit fails. Keep replication at full speed throughout.',
    facts: [['Voice', rate(phone) + ' · one way ≤40 ms normally or ≤80 ms on backup · jitter ≤20 ms · loss ≤1% in both cases'],
      ['Replication', rate(sync) + ' · throughput only, already allows for retransmissions'],
      ['Controller', 'Applies per-application path policy. The failed-link drill removes the primary voice circuit. Other measurements are unchanged.']],
    fields: [
      pick('primary', 'Voice primary', providers, name(2), name(0)),
      pick('spare', 'Voice failover', providers, name(2), name(1)),
      pick('data', 'Replication', providers, name(0), name(2)),
    ],
    read(c) {
      const test = failed => {
        const v = failed ? c.spare : c.primary;
        const status = key => failed && key === c.primary ? null : links[providers.indexOf(key)];
        const a = status(v), b = status(c.data);
        const room = a && a.cap >= phone + (v === c.data ? sync : 0);
        const ok = room && a.delay <= (failed ? 80 : 40) && a.jitter <= 20 && a.loss <= 1;
        const speed = Math.min(sync, b ? b.cap - (v === c.data ? phone : 0) : 0);
        return [check(failed ? 'Calls after cut' : 'Normal calls', ok, !a ? 'Circuit down' : !room ? 'Over capacity' :
          v + ' · ' + a.delay + ' ms · jitter ' + a.jitter + ' ms · ' + a.loss + '% loss',
          'Check delay, variation in delay (jitter) and loss together. The failover link must be independent of the failed primary.'),
        check(failed ? 'Copy after cut' : 'Normal copy', speed >= sync, rate(speed), 'Reserve enough capacity for the copy even during the cut. The fastest circuit may be a poor choice for calls.')];
      };
      return {
        get follow() {
          return walk(this.tests,
            ...[false,true].map(failed=>{
              const voice=failed?c.spare:c.primary;
              const circuit=links[providers.indexOf(voice)];
              return [failed?'Primary cut':'Normal',
                note('Path selection','Voice',voice,failed&&voice===c.primary?'Unavailable':rate(circuit.cap)+' capacity',
                  failed?'Remove the failed link from both applications. The spare must carry the call even if replication shares it.':'A policy can send interactive voice and bulk replication along different paths. Check contention if they share a circuit.'),
                [failed?2:0,voice,'Call target','Check capacity, delay, jitter and loss. Voice can fail on a fast circuit if samples arrive too late or too unevenly.',
                  'Delay ≤'+(failed?80:40)+' ms · jitter ≤20 ms · loss ≤1%'],
                [failed?3:1,c.data,rate(sync)+' copy','Reserve the voice load on a shared circuit before calculating how much capacity remains for the file. A failed primary cannot carry the copy either.']];
            })
          );
        },
        diagram: table(['Circuit', 'Delay', 'Jitter', 'Loss', 'Capacity'], links.map((l, i) =>
          [providers[i], l.delay + ' ms', l.jitter + ' ms', l.loss + '%', rate(l.cap)])),
        tests: [...test(false), ...test(true)],
      };
    },
  };
}

export const CLOUD = [
  {
    id: 'F21', title: 'One way out', district: 'data', tool: 'VPC route tables', practical: 'cloud-vpc',
    on: ['1.3.vpc', '1.3.igw', '1.3.natgw', '1.7.pubpriv', '2.1.nat', '2.1.pat', '5.3.defroute'],
    lesson: 'A virtual network can have separate route tables for its public and private subnets. An internet gateway connects the public edge. A NAT gateway maps private connections to a public address and keeps the return state for each conversation.',
    experiment: 'Send the private default directly to the internet gateway. Assign a public address to the worker, then check which source the vendor sees.',
    takeaway: 'Verify each hop and the source seen at the destination. An outbound translation can provide internet access while the instance remains private.',
    make: egress,
  },
  {
    id: 'F22', title: 'Half the city goes dark', district: 'public', tool: 'Load balancer drill', practical: 'cloud-vpc',
    on: ['1.2.lb', '1.3.scale', '3.3.aa', '3.3.valid', '5.4.bottle', '3.2.avail'],
    lesson: 'A load balancer probes backends before sending them requests. Spreading live workers across independent zones is active-active service. Horizontal scaling adds workers. During an outage the survivors must carry the entire peak.',
    experiment: 'Remove one worker from zone B. Compare normal operation with a zone A outage. Then point the probe at a missing page.',
    takeaway: 'Probe a meaningful readiness endpoint. Test the service with each failure domain removed, even if the combined pool looks healthy.',
    make: balance,
  },
  {
    id: 'F23', title: 'The missing peer', district: 'branch', tool: 'VPC peering', practical: 'cloud-vpc',
    on: ['1.3.vpc', '1.3.tenant', '2.1.static', '2.1.prefix', '5.3.table', '5.5.shroute'],
    lesson: 'A peer connects two virtual networks. These peering links are non-transitive. If two tenants each reach a shared service, neither gains a route through that service to the other tenant. Request and reply each need a matching path.',
    experiment: 'Leave the direct link up. Redirect only the archive route to Shared. Then try a /21 and compare the low and high peer addresses.',
    takeaway: 'Check both route tables, the peer state and the full address range. A working connection to a common third network cannot establish a transit path.',
    make: peering,
  },
  {
    id: 'F24', title: 'Where the reply lands', district: 'clinic', tool: 'Cloud policy trace', practical: 'firewall-request',
    on: ['1.3.nsg', '1.3.nsl', '1.2.firewall', '1.4.tcp', '4.1.least', '4.3.acl', '5.3.acl'],
    lesson: 'A stateful security group remembers a permitted session. This subnet list is stateless and evaluates each packet independently. When the server replies, the source and destination addresses and transport ports trade places.',
    experiment: 'Set both outbound port limits to the HTTPS server port. Follow the connection request (SYN) and reply (SYN-ACK) separately.',
    takeaway: 'A permitted inbound connection may still stall at a stateless boundary. Check both ends of the client port range and one unauthorized source.',
    make: lists,
  },
  {
    id: 'F25', title: 'Voices over three lines', district: 'voice', tool: 'SD-WAN paths', practical: 'slow-line',
    on: ['1.8.sdn', '1.8.transport', '1.8.app', '1.8.policy', '3.1.sla', '5.4.lat', '5.4.loss', '5.4.jitter', '5.4.thru'],
    lesson: 'A software-defined WAN can select a path for each application. Delay measures travel time. Jitter measures how much that delay varies. Interactive calls suffer even when a link moves large files quickly.',
    experiment: 'Put calls on the highest-capacity link. Compare loss and jitter. Then use the same circuit for primary and backup and read the cut drill.',
    takeaway: 'Write application requirements before ranking circuits. A failover policy must work with a circuit actually missing and other traffic still running.',
    make: wan,
  },
];
