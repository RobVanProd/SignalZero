// Packet walks, size limits and service dependencies. Addresses and equipment
// belong to the simulation. No packet, DNS lookup or mail leaves the page.
import { walk, note } from './signals.js';
import { address, bars, check, number, pick, table, toggle } from './instruments.js';

function envelope(n) {
  const hops = 2 + n % 3;
  const site = 40 + n;
  const office = '10.' + site + '.1.', lab = '10.' + site + '.9.';
  const pc = office + '40', gateway = office + '1', app = lab + '80';
  const mac = i => '02:00:' + site + ':00:00:' + String(i).padStart(2, '0');
  const nic = mac(1), next = mac(2), source = mac(3), final = mac(4);
  const headers = { from: pc };
  return {
    ticket: 'Replay a request from the desk to a routed records server. Fill in the first frame and the IP header. The switches already know the local ports. There is no address translation.',
    facts: [['Desk', pc + '/24 · ' + nic], ['Default router', gateway + ' · ' + next],
      ['Records', app + '/24 · ' + final], ['Route', hops + ' routers and two Ethernet switches. Begin with the smallest TTL that reaches the server.']],
    fields: [
      pick('mac', 'First Ethernet destination', [nic, next, final, 'ff:ff:ff:ff:ff:ff'], final, next),
      address('ip', 'IP destination', gateway, app),
      number('ttl', 'Initial IP time to live', 1, 255, hops, hops + 1, 'hops'),
    ],
    read(c) {
      const first = c.mac === next, target = c.ip === app;
      const crossed = first && target ? Math.min(hops, c.ttl - 1) : 0;
      const reached = crossed === hops;
      const rows = Array.from({ length: hops + 1 }, (_, i) => {
        const src = i === 0 ? nic : i === hops ? source : mac(10 + i * 2);
        const dst = i === 0 ? c.mac : i === hops ? final : mac(11 + i * 2);
        return { name: i === 0 ? 'Desk' : 'Router ' + i, src, dst, ttl: c.ttl - i, present: i <= crossed };
      });
      return {
        get follow() {
          return walk(this.tests,
            ['On the wire',
              [0,nic,c.mac,'The application is on another network. The first Ethernet frame can reach only a neighbor on the desk’s own LAN.'],
              [1,pc,c.ip,'The local router receives the frame, reads the packet and forwards toward its IP destination. Address translation is off here.'],
              ...rows.filter(r=>r.present && r.ttl<c.ttl).map(r=>note(r.name,r.src,r.dst,c.ip+' · TTL '+r.ttl,
                'This router has replaced the Ethernet header and reduced TTL by one. The two IP endpoints remain the same.')),
              [2,'Last router',app,'A router discards a packet when forwarding would reduce its TTL to zero. Layer 2 switching leaves the IP TTL alone.']],
            ['Hop budget',
              note('Count routers','Desk','Records',hops+' routers · 2 switches',
                'TTL is a forwarding budget. In this exercise the route stays fixed.'),
              [3,c.ttl+' available',hops+' decrements','Leave a value of one at the server for the smallest working initial TTL. A larger value can deliver too, but exceeds this exercise’s minimum.']]
          );
        },
        diagram: { ...headers, type: 'headers', to: c.ip, rows },
        tests: [
          check('First hop', first, first ? 'Router receives frame' : c.mac === final ? 'Server MAC is on another LAN' : 'Wrong destination type',
            'The frame crosses the local wire. Use the LAN interface of the gateway to reach another subnet.'),
          check('IP endpoint', target, c.ip === gateway ? 'Packet addressed to router' : c.ip,
            'Name the final application host in the IP header. Only the Ethernet header changes at each router here.'),
          check('Records arrival', reached, reached ? 'TTL ' + (c.ttl - hops) + ' on arrival' : first && target ? 'Time exceeded at router ' + c.ttl : 'No valid path',
            'Each router decrements TTL before forwarding and drops a packet that reaches zero. A layer 2 switch does not consume a hop.'),
          check('Minimum hop limit', c.ttl === hops + 1, 'Initial value ' + c.ttl, 'Allow one count for each router and one left for final delivery. This is a trace exercise. Normal applications use larger starting values.'),
        ],
      };
    },
  };
}

function size(n) {
  const v6 = n % 2 === 1, outer = [1500, 1492, 1480, 1500][n % 4], tunnel = 40 + Math.floor(n / 2) * 14;
  const ip = v6 ? 40 : 20, tcp = 20, path = outer - tunnel;
  const payload = path - ip - tcp;
  return {
    ticket: 'Small messages pass through the new tunnel. Bulk uploads stall. Set the tunnel MTU and the TCP maximum segment size (MSS) to carry the largest possible payload without fragmenting.',
    facts: [['Outer path', outer + ' bytes maximum IP packet · tunnel adds ' + tunnel + ' bytes'],
      ['Inside', (v6 ? 'IPv6' : 'IPv4') + ' · ' + ip + ' bytes IP, ' + tcp + ' bytes TCP · no extensions or options'],
      ['Policy', 'No fragmentation or automatic size discovery during the replay. The sender honors the advertised MSS. Replays fill each data segment.']],
    fields: [
      number('mtu', 'Tunnel IP MTU', 1280, 1600, outer, path, 'bytes', 'Includes the inner IP and transport headers.'),
      number('mss', 'Advertised TCP MSS', 500, 1600, outer - ip - tcp, payload, 'bytes', 'Only the application data in a segment.'),
    ],
    read(c) {
      const frame = ip + tcp + c.mss, total = frame + tunnel, delivered = frame <= c.mtu && total <= outer;
      return {
        get follow() {
          return walk(this.tests,
            ['Packet size',
              [0,'Small probe',outer+' B path','A small packet can fit through a path that will discard a full upload. Both packets carry the tunnel envelope.',
                '80 + '+tunnel+' = '+(80+tunnel)+' B'],
              [1,'Tunnel MTU','Underlay','The smallest outer link sets the ceiling. Subtract the tunnel overhead once to find the maximum inner IP packet.',
                outer+' − '+tunnel+' = '+path+' B']],
            ['TCP data',
              note('Inner packet',v6?'IPv6':'IPv4','TCP data',ip+' + '+tcp+' + '+c.mss+' = '+frame+' B',
                'The IP and TCP headers travel with every segment. MSS counts only the application data carried by TCP.'),
              [2,frame+' B inner',total+' B outer','Check the inner packet against the configured MTU and the wrapped packet against the link ceiling. Both must fit.'],
              [3,c.mtu+' B MTU',c.mss+' B MSS','A conservative MSS can pass while wasting room in each packet. Use the largest payload allowed by both headers and the path.',
                path+' − '+ip+' − '+tcp+' = '+payload+' B']]
          );
        },
        diagram: bars('B', [['Small packet', 80 + tunnel, outer], ['Inside tunnel', frame, c.mtu], ['On outer link', total, outer]]),
        tests: [
          check('Small transfer', 80 <= c.mtu && 80 + tunnel <= outer, '80 bytes before tunnel', 'Compare a small control packet with a full data packet.'),
          check('IP limit', c.mtu === path, c.mtu + tunnel + ' bytes at full MTU', 'Subtract tunnel overhead from the smallest outer IP limit. Do not subtract Ethernet framing from the supplied IP MTU.'),
          check('Bulk transfer', delivered, delivered ? 'All data accepted' : frame > c.mtu ? 'Inner packet too large' : 'Dropped on outer path',
            'Add TCP and IP headers to the application data, check it against the tunnel MTU, then add the tunnel overhead.'),
          check('Payload efficiency', c.mss === payload, c.mss + ' bytes per segment', 'MSS is the maximum TCP data alone. An undersized value can pass data while wasting capacity.'),
        ],
      };
    },
  };
}

function multicast(n) {
  const members = 3 + n, idle = 2 + n % 3;
  const group = '239.40.' + (n + 1) + '.12', other = '239.40.50.7', rate = 8 + 2 * n;
  const limit = rate * 2 + 1;
  return {
    ticket: 'Feed a live public announcement to every subscribed screen. Keep traffic off unrelated access ports and fit one shared uplink. The spare program must stay on its own group.',
    facts: [['Screens', members + ' subscribe to ' + group + ' · ' + idle + ' desks request no video'],
      ['Source', 'IPv4 · ' + rate + ' Mb/s per copy · spare program on ' + other],
      ['Access switch', 'Membership reports arrive correctly. Without IGMP snooping the switch floods multicast across the VLAN. Link limit ' + limit + ' Mb/s.']],
    fields: [
      pick('mode', 'Traffic type', ['Unicast', 'Broadcast', 'Multicast'], 'Unicast', 'Multicast'),
      address('group', 'Destination in multicast mode', other, group),
      toggle('snoop', 'IGMP snooping', false, true),
    ],
    read(c) {
      const multi = c.mode === 'Multicast', one = c.mode === 'Unicast', flood = !one && (!multi || !c.snoop);
      const load = one ? rate * members : rate;
      const intended = !multi || c.group === group;
      const watching = intended ? Math.min(members, one ? Math.floor(limit / rate) : members) : 0;
      return {
        get follow() {
          return walk(this.tests,
            ['Distribution',
              note('Source copies',c.mode,members+' screens',(one?members:1)+' × '+rate+' = '+load+' Mb/s',
                'A unicast stream is repeated for each viewer. A group stream uses one upstream copy and can branch closer to the receivers.'),
              [0,'Sender','Shared link','Compare aggregate demand on the shared part of the network with the link limit before counting successful viewers.'],
              [1,'Video feed','Subscribers','Check group membership as well as capacity. A stream sent to another group can consume bandwidth without reaching the intended audience.']],
            ['Boundaries',
              [3,c.mode,group,'Send one program to its assigned multicast address. Broadcasting reaches clients that did not join it.'],
              [2,'Switch',idle+' other desks','IGMP snooping lets a switch learn interested ports from group reports. Without it, this switch floods group traffic to unrelated access ports.',
                c.snoop?'Snooping on':'Snooping off']]
          );
        },
        diagram: table(['Counter', 'Value'], [['Source copies', one ? members : 1], ['Trunk load', load + ' Mb/s'],
          ['Screen ports receiving correct program', watching], ['Unrelated desk ports receiving traffic', flood ? idle : 0]]),
        tests: [
          check('Shared link', load <= limit, load + ' / ' + limit + ' Mb/s', 'Unicast sends a copy per viewer. A multicast group travels once over a shared link.'),
          check('All screens', watching === members, watching + ' / ' + members + ' live', 'Compare the group address with the screens’ membership reports and verify capacity.'),
          check('Unused ports', !flood, flood ? 'Unrequested copies at ' + idle + ' desks' : 'No unwanted video',
            'Broadcast goes to every port. IGMP snooping lets a switch learn which ports have subscribed to an IPv4 multicast group.'),
          check('Program separation', multi && intended, multi ? 'Group ' + c.group : c.mode, 'Use the exact assigned multicast group to keep the two programs distinct.'),
        ],
      };
    },
  };
}

function mail(n) {
  const zone = 'ward' + (n + 1) + '.example', server = 'post.' + zone, before = 'old.' + zone;
  const target = '192.0.2.' + (20 + n), retired = '192.0.2.200';
  const options = [server, before, 'www.' + zone];
  return {
    ticket: 'Move mail delivery to the replacement host. Incoming servers must find it by name. The provider checks reverse DNS before accepting outgoing mail. Staff also need the message submission service.',
    facts: [['Domain', zone + ' · new host ' + server + ' at ' + target],
      ['Old MX', before + ' at ' + retired + ' · no longer accepts mail'],
      ['Provider', 'Requires the published IP and a matching PTR. Staff submit with STARTTLS on the standard submission port. Server relay uses standard SMTP.']],
    fields: [
      pick('mx', 'Zone MX target', options, before, server, 'A mail exchange record names a host.'),
      address('a', server + ' · A', retired, target),
      pick('ptr', target + ' · PTR', options, before, server),
      number('inbound', 'Server relay TCP port', 1, 65535, 587, 25),
      number('submit', 'Staff submission TCP port', 1, 65535, 25, 587),
    ],
    read(c) {
      const ip = c.mx === before ? retired : c.mx === server ? c.a : 'No mail host';
      const valid = c.mx === server && c.a === target;
      const relay = valid && c.inbound === 25;
      const ptr = c.ptr === server && c.a === target;
      return {
        get follow() {
          return walk(this.tests,
            ['Incoming',
              note('Mail exchanger',zone,c.mx,'MX answer · '+c.mx,
                'An MX record names the host responsible for inbound mail. The sender must resolve that name before opening a connection.'),
              [0,c.mx,ip,'Compare the resolved address to the replacement host. An old service might still answer for the retired name.'],
              [1,'Peer server','TCP '+c.inbound,'Inter-server delivery uses SMTP on TCP 25 here. Staff submission is a separate service.']],
            ['Outgoing',
              [3,'Staff client','TCP '+c.submit,'Staff address the submission server directly. Check its A record and the authenticated submission listener independently of the MX.'],
              [2,target,c.ptr,'The provider asks which name belongs to the sending address. Its forward lookup of that name must lead back to the same address.',
                'Forward · '+c.a]]
          );
        },
        diagram: table(['Query', 'Answer'], [['MX ' + zone, c.mx], ['A ' + c.mx, ip], ['PTR ' + target, c.ptr]]),
        tests: [
          check('Mail routing', valid, c.mx + ' → ' + ip, 'Resolve MX to a hostname first. That name needs an address record for the replacement system.'),
          check('Inbound delivery', relay, relay ? 'SMTP accepted' : !valid ? 'Wrong destination' : 'TCP 25 refused', 'Other mail servers relay messages using SMTP on TCP 25.'),
          check('Provider reverse check', ptr, ptr ? 'Reverse and forward agree' : 'Identity mismatch', 'PTR maps the address back to a name. Look that name up again to check it returns the same address.'),
          check('Staff submission', c.submit === 587 && c.a === target, c.a !== target ? 'Retired address' : c.submit === 587 ? 'Submission ready' : 'No listener on 587',
            'Staff use the submission service on TCP 587 with STARTTLS here. It has a different role from server relay.'),
        ],
      };
    },
  };
}

function reservations(n) {
  const net = '172.20.' + (n + 10) + '.', ip = net + (30 + n);
  const mac = i => '02:00:00:00:0' + (n + 1) + ':0' + i;
  const kiosk = mac(1), old = mac(2), printer = mac(3);
  const carts = 5 + n, hours = 2 + n % 3, pool = hours * carts;
  return {
    ticket: 'The replacement check-in kiosk must keep the address listed in the records system. A printer already has a static address inside the dynamic pool. Keep the busy cart pool available through every shift.',
    facts: [['Kiosk', kiosk + ' → ' + ip + '/24 · retired card ' + old],
      ['Printer', printer + ' uses ' + net + '45 manually. Pool includes .30 through .49. A reservation here is removed from general allocation.'],
      ['Cart pool', pool + ' addresses in a separate range. Every hour ' + carts + ' new carts arrive and stay 50 minutes. Carts power off without releasing leases. Minimize renewals by choosing the longest safe whole-hour lease.']],
    fields: [
      pick('card', 'Reservation hardware address', [old, printer, kiosk], old, kiosk),
      address('fixed', 'Reserved kiosk address', net + '45', ip),
      number('exclude', 'Exclude last octet from kiosk pool', 30, 49, 46, 45),
      number('lease', 'Cart lease', 1, 8, 5, hours, 'hours'),
    ],
    read(c) {
      const conflict = c.fixed === net + '45' || c.exclude !== 45;
      const correct = c.card === kiosk && c.fixed === ip && c.exclude !== 30 + n;
      const load = carts * c.lease;
      return {
        get follow() {
          return walk(this.tests,
            ['Fixed addresses',
              [0,c.card,c.fixed,'A reservation binds an identity to an address. Replacing the network card changes that identity, even if the kiosk label stays the same.'],
              [1,'Exclude .'+c.exclude,net+'45','The printer sets its address locally. Exclude that address from dynamic assignment and keep the kiosk reservation separate.']],
            ['Cart pool',
              note('Lease lifetime',carts+' arrivals/h',c.lease+' h leases',carts+' × '+c.lease+' = '+load+' slots',
                'These carts shut down without releasing addresses. Count overlapping valid leases even after the users leave.'),
              [2,load+' leases',pool+' slots','A full pool leaves the next cart without a lease. Its link-local address cannot reach the routed service.'],
              [3,'Pool','Lease time','The longest sustainable lease reduces renewal traffic. Divide the available slots by the number of new clients per hour.',
                pool+' ÷ '+carts+' = '+(pool/carts)+' h']]
          );
        },
        diagram: table(['Lease audit', 'Evidence'], [['Kiosk binding', c.card + ' → ' + c.fixed],
          ['Printer ARP', conflict ? 'Conflicting allocation possible' : 'Unique · ' + printer],
          ['Cart demand', load + ' leases for ' + pool + ' slots'], ['Last cart', load > pool ? '169.254.9.7/16' : 'DHCP ACK']]),
        tests: [
          check('Kiosk binding', correct, correct ? ip + ' reserved' : 'Binding missing or unusable',
            'A reservation ties a hardware address to an IP. Update it after replacing a network card. Avoid excluding this reserved address on this server.'),
          check('Printer address', !conflict, conflict ? 'Duplicate risk' : 'Static address excluded',
            'Exclude the manually assigned address so the server cannot give it to a client. Keep other clients off the same IP.'),
          check('Cart renewals', load <= pool, load > pool ? 'Pool exhausted · link-local address' : 'All carts get a lease',
            'A 169.254.x.x address on a cart is a clue that DHCP did not finish. Count departed clients whose leases are still valid.'),
          check('Lease policy', load === pool, c.lease + ' hours · ' + load + ' / ' + pool, 'Divide available slots by the number of new carts each hour. Slots expire just before the next batch here.'),
        ],
      };
    },
  };
}

export const PACKETS = [
  {
    id: 'F41', title: 'A new frame at every hop', district: 'branch', tool: 'Packet walk', practical: 'frame-by-hop',
    on: ['1.1.l2', '1.1.l3', '1.1.encap', '1.2.router', '1.2.switch', '1.2.ttl', '3.1.layers', '5.5.trace'],
    lesson: 'An Ethernet frame carries an IP packet across one local network. At a router the incoming frame ends. The router lowers the IP time to live (TTL) and encloses the packet in a new frame for the next link.',
    experiment: 'Keep the router as the next hop but use its IP for the final destination. Then restore the server address, lower TTL and follow each frame.',
    takeaway: 'Follow the destination IP end to end. Follow the MAC addresses one link at a time. A trace reports routers because they consume TTL.',
    make: envelope,
  },
  {
    id: 'F42', title: 'Small messages get through', district: 'data', tool: 'Tunnel size test', practical: 'slow-line',
    on: ['1.1.encap', '1.4.tcp', '2.2.mtu', '5.2.drop', '5.4.thru'],
    lesson: 'The maximum transmission unit (MTU) limits the IP packet on a link. A tunnel adds another wrapper. A TCP segment must leave room for its own headers inside the remaining space.',
    experiment: 'Set the advertised data size to the full tunnel MTU. Compare a small message with the largest upload. Subtract both headers and repeat.',
    takeaway: 'Size failures can hide behind a successful small ping. Account for each header exactly once and test a full-size packet.',
    make: size,
  },
  {
    id: 'F43', title: 'One feed for the concourse', district: 'public', tool: 'Group delivery monitor', practical: 'place-devices',
    on: ['1.4.unicast', '1.4.multicast', '1.4.broadcast', '1.7.d', '5.4.thru'],
    lesson: 'Unicast sends to one recipient. Broadcast sends to the whole local network. IPv4 multicast sends to a subscribed group. IGMP reports let the access switch learn which ports want it.',
    experiment: 'Switch to individual copies. Now broadcast the same program. Compare shared link load and the number of unrelated desks receiving video.',
    takeaway: 'Count copies on each link. Check delivery at a subscriber and absence at a port that never asked for the feed.',
    make: multicast,
  },
  {
    id: 'F44', title: 'The overnight mail run', district: 'clinic', tool: 'Mail delivery trace', practical: 'dns-zone',
    on: ['1.4.smtp', '1.4.smtps', '3.4.mx', '3.4.a', '3.4.ptr', '3.4.fwd', '3.4.rev'],
    lesson: 'A sending mail server looks up the recipient domain’s MX record, resolves its host and opens a delivery connection. A reverse lookup starts from an address and looks for the name in a PTR record.',
    experiment: 'Leave the MX correct and change the PTR. Compare a message arriving from another server with an outgoing message subject to reverse checks.',
    takeaway: 'Test incoming delivery, outgoing policy and staff submission independently. They use different records or listeners.',
    make: mail,
  },
  {
    id: 'F45', title: 'Whose address is this?', district: 'ward', tool: 'Lease audit', practical: 'dhcp-scope',
    on: ['1.7.apipa', '3.4.reserve', '3.4.lease', '3.4.excl', '5.3.dupip', '5.3.wrongip', '5.3.pool'],
    lesson: 'A reservation gives one client a predictable address. An exclusion keeps a manual address out of the dynamic pool. A lease remains allocated until release or expiry, even if its client has already left.',
    experiment: 'Change the reserved device to the retired card. Then restore the binding and double the cart lease. Inspect the last arriving cart.',
    takeaway: 'A bad binding, a duplicate address and an exhausted pool can affect similar devices. Compare the allocation table with the identity of the actual clients.',
    make: reservations,
  },
];
