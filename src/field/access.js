// Decide who and what should cross a boundary. Positive probes measure the
// required service and negative controls check traffic that should stay out.
import { walk, note } from './signals.js';
import { fmtIp, inSubnet, parseCidr, parseIp } from '../engine/ipv4.js';
import { address, check, number, pick, prefix, table, toggle } from './instruments.js';

const includes = (range, host) => {
  const p = parseCidr(range);
  return inSubnet(parseIp(host), p.ip, p.len);
};
const exact = (range, block) => {
  const a = parseCidr(range), b = parseCidr(block);
  return a.ip === b.ip && a.len === b.len;
};

function remote(n) {
  const full = n % 2 === 1, base = '10.' + (160 + n) + '.';
  const corp = base + '8.0/23', records = base + '8.7', resolver = base + '9.53';
  const required = full ? '0.0.0.0/0' : corp;
  return {
    ticket: 'Restore remote access for a nurse. Keep internal lookups private and make the public video call leave by the route approved for this device.',
    facts: [['Device', full ? 'Shared device · full tunnel, including public video' : 'Managed device · split tunnel, only ' + corp + ' through the clinic'],
      ['Private DNS', resolver + ' resolves records.hmn.test to ' + records + '. Both are in ' + corp + '.'],
      ['Identity', 'The gateway requires individual sign-in and a second factor. The client installs one IPv4 route after authentication.'],
      ['Public call', '198.51.100.24 · local provider and clinic both have internet access']],
    fields: [
      toggle('factor', 'Require second factor', false, true),
      prefix('route', 'VPN route', base + '8.0/24', required),
      address('dns', 'Resolver for hmn.test', '192.0.2.53', resolver),
    ],
    read(c) {
      const through = ip => c.factor && includes(c.route, ip);
      const names = c.dns === resolver && through(c.dns);
      const app = names && through(records);
      const exit = through('198.51.100.24');
      const way = ip => through(ip) ? 'VPN' : 'Local';
      return {
        get follow() {
          return walk(this.tests,
            ['Private chart',
              [0,'Nurse','VPN gateway','The gateway requires another factor before installing VPN routes. A password alone cannot establish this session.'],
              note('Lookup',c.dns,way(c.dns),names?'Private answer':'Lookup failed',
                'Locate the resolver itself inside the protected prefix. A route to the application alone cannot supply its name.'),
              [1,records,way(records),'Once the name resolves the client sends a separate HTTPS request. Both destinations need a private path.']],
            ['Public video',
              note('Destination test','198.51.100.24',way('198.51.100.24'),'VPN selection '+c.route,
                'A full default selects public destinations too. A split profile keeps other traffic on the local connection.'),
              [2,'Selected prefix',full?'Office exit':'Local exit','Check the entire installed prefix against the order. One public sample can take the expected path despite an overbroad route.']]
          );
        },
        diagram: table(['Destination', 'Path', 'Result'], [[c.dns, way(c.dns), names ? records : 'No internal answer'],
          [records, way(records), app ? 'Chart loaded' : 'Unavailable by name'], ['198.51.100.24', way('198.51.100.24'), 'Call connected']]),
        tests: [
          check('User authentication', c.factor, c.factor ? 'VPN up · MFA' : 'Gateway rejected session', 'A remote device must meet the gateway’s identity policy before it receives a route.'),
          check('Private name and chart', app, !names ? 'Private lookup failed' : app ? 'HTTPS 200' : 'Application off tunnel',
            'The resolver and the server occupy different /24 halves of the same /23. Reach the private resolver through the tunnel too.'),
          check('Device routing policy', c.factor && exit === full && exact(c.route, required), !c.factor ? 'No VPN route installed' : (exit ? 'Clinic' : 'Local') + ' public exit · ' + c.route,
            full ? 'A full tunnel needs the IPv4 default route through the VPN.' : 'A split tunnel should carry only the published private block. Keep public video on the local provider.'),
        ],
      };
    },
  };
}

function tunnel(n) {
  const office = '10.' + (30 + n) + '.16.0/22', depot = '172.' + (16 + n) + '.12.0/24';
  const at = (network, offset) => fmtIp(parseCidr(network).ip + offset);
  const sources = [at(office, 4), at(office, 1018)], targets = [at(depot, 9), at(depot, 246)];
  const pair = at(office, 1), peer = '203.0.113.' + (7 + n);
  return {
    ticket: 'The branch tunnel reports up but the two clinics cannot exchange images. Restore the full pair of protected networks. Preserve ordinary internet translation.',
    facts: [['Head office LAN', office + ' · gateway ' + pair], ['Branch LAN', depot + ' · public gateway ' + peer],
      ['Peer profile', 'The branch protects its LAN to the entire head office LAN. Local and remote traffic selectors must mirror that plan.'],
      ['Order', 'The office gateway evaluates source NAT before the tunnel. Its internet mapping uses 198.51.100.9. The peer is already authenticated.']],
    fields: [
      prefix('local', 'Office · local selector', depot, office), prefix('remote', 'Office · remote selector', office, depot),
      pick('nat', 'Source NAT policy', ['All traffic', 'Internet only', 'None'], 'All traffic', 'Internet only'),
    ],
    read(c) {
      const match = exact(c.local, office) && exact(c.remote, depot);
      const sample = sources.map((ip, i) => {
        const after = c.nat === 'All traffic' ? '198.51.100.9' : ip;
        const chosen = includes(c.local, after) && includes(c.remote, targets[i]);
        return [after, targets[i], !chosen ? 'No match' : match ? 'Tunnel' : 'Peer rejects'];
      });
      const reply = match && sample.every(row => row[2] === 'Tunnel');
      return {
        get follow() {
          return walk(this.tests,
            ['Clinic pair',
              [0,c.local,c.remote,'The peer sees the reverse of these networks. Both pairs must match the full approved address blocks.'],
              note('Source translation',sources[0],sample[0][0],c.nat+' · '+sample[0][2],
                'This gateway translates before selecting the tunnel. A rewritten public source no longer belongs to the local private block.'),
              [1,sample[1][0],sample[1][1],'Check high and low addresses in both directions. An authenticated gateway can have no matching traffic.',
                'Second test · '+sample[1][2]]],
            ['Internet',
              note('Destination',sources[0],'Public service','NAT · '+c.nat,
                'A public request falls outside the private pair. It still needs ordinary outbound translation.'),
              [2,'Office','Internet','An exemption for the other clinic should leave the internet mapping intact. Turning off all translation breaks ordinary public access.']]
          );
        },
        diagram: table(['After NAT', 'Destination', 'Data path'], sample),
        tests: [
          check('Peer selectors', match, match ? 'Mirrored networks' : 'Profile mismatch',
            'Use the network behind this gateway as local, and the remote LAN as destination. The public address belongs to the tunnel underlay.'),
          check('Image transfer', reply, reply ? 'Requests and replies delivered' : 'Gateway up · no complete transfer',
            'Keep private source addresses on protected traffic. A translated source can fall outside the negotiated pair.'),
          check('Internet access', c.nat !== 'None', c.nat !== 'None' ? 'Public source 198.51.100.9' : 'Private source rejected',
            'Exempt only the site-to-site traffic from translation. Leave internet clients on the public mapping.'),
        ],
      };
    },
  };
}

function admission(n) {
  const vlan = 100 + 2 * n, repair = 300 + n, radius = '10.3.' + (10 + n) + '.9';
  const group = ['Clinical', 'Transit', 'Records'][n % 3];
  return {
    ticket: 'A shared jack must recognize managed laptops. Place unauthenticated equipment in remediation only. Keep valid staff sessions working and test an identity service outage.',
    facts: [['Access switch', '802.1X authenticator · RADIUS service ' + radius + ' · UDP 1812 for authentication'],
      ['Valid identity', group + ' staff → VLAN ' + vlan + ' · internal application'],
      ['Restricted', 'VLAN ' + repair + ' exposes only enrollment. Unknown devices and a new login during a RADIUS failure must use it.'],
      ['Test clients', 'One managed laptop with valid credentials and one unregistered device. Each probe starts a new session.']],
    fields: [
      toggle('dot1x', 'Port authentication', false, true), address('server', 'RADIUS server', '10.3.1.2', radius),
      number('udp', 'Authentication UDP port', 1, 65535, 1813, 1812),
      number('role', group + ' staff VLAN', 1, 4094, 1, vlan), number('fallback', 'Restricted VLAN', 1, 4094, vlan, repair),
    ],
    read(c) {
      const reached = c.dot1x && c.server === radius && c.udp === 1812;
      const assign = (valid, up) => !c.dot1x ? vlan : valid && up && reached ? c.role : c.fallback;
      const staff = assign(true, true), unknown = assign(false, true), outage = assign(true, false);
      const role = v => v === vlan ? 'Application' : v === repair ? 'Enrollment' : 'No service';
      return {
        get follow() {
          return walk(this.tests,
            ['Staff',
              note('802.1X','Laptop','Access switch',c.dot1x?'Identity requested':'Uncontrolled port',
                'The endpoint presents its identity to the switch. The switch acts as the authenticator and consults the server.'),
              [0,c.server,'UDP '+c.udp,'The server handles authentication on UDP 1812. The accounting port cannot authorize a session.'],
              [1,'Accepted user','VLAN '+staff,'The authorization result determines the network. A valid login on the wrong VLAN can still lose the application.']],
            ['Other arrivals',
              [2,'Unregistered','VLAN '+unknown,'An unknown device needs enrollment without access to the staff application.'],
              [3,'Server offline','VLAN '+outage,'Repeat with no answer from the identity server. Silence gives the switch no evidence of a valid identity.']]
          );
        },
        diagram: table(['New session', 'VLAN', 'Reachable'], [['Staff', staff, role(staff)], ['Unregistered', unknown, role(unknown)], ['RADIUS down', outage, role(outage)]]),
        tests: [
          check('Identity exchange', reached, !c.dot1x ? 'Open jack' : reached ? 'Access-Accept' : 'Server timeout',
            'Enable port authentication. Send the identity request to the documented server. RADIUS typically uses 1812 for authentication and 1813 for accounting.'),
          check('Staff application', reached && staff === vlan, role(staff) + (reached ? ' · authenticated' : ' · identity missing'),
            'Match the role returned for a valid user to the staff service VLAN. Check identity as well as reachability.'),
          check('Unregistered client', unknown === repair, role(unknown), 'An unknown client still needs enrollment. Place it in the restricted network.'),
          check('Identity outage', outage === repair, role(outage), 'Test a new session with the server down. Its fallback must grant only the published remediation service.'),
        ],
      };
    },
  };
}

function offers(n) {
  const ports = [1, 2, 3, 4].map(i => 'Gi0/' + (i + n * 2));
  const legit = (n + 1) % 4, rogue = (legit + (n % 2 ? 2 : 1)) % 4;
  const printer = ports.findIndex((p, i) => i !== legit && i !== rogue);
  const net = '10.' + (120 + n) + '.10.', server = net + '5', bad = net + '198';
  const allowed = server + ' · router ' + net + '1';
  const logs = ports.map((p, i) => [p, i === legit ? server : i === rogue ? bad : '—',
    i === legit ? net + '1' : i === rogue ? net + '198' : '—']);
  return {
    ticket: 'The help desk received two different default gateways. Isolate the unauthorized DHCP source, keep the uplink and printer online, and restore a correct lease to the affected desk.',
    facts: [['Approved', 'DHCP server ' + allowed + '. The same uplink also carries other services.'],
      ['Printer', 'Fixed address · ' + ports[printer] + '. The remaining client jack carries admissions.'],
      ['Incident log', 'The monitor captured both offers before containment. The desk accepted ' + bad + '. Its lease survives a port shutdown.'],
      ['Control', 'The switch accepts server replies only on the one trusted port when protection is enabled.']],
    fields: [
      pick('cut', 'Quarantine access port', ['None', ...ports], 'None', ports[rogue]),
      toggle('guard', 'DHCP snooping', false, true),
      pick('trust', 'Trusted server-facing port', ports, ports[printer], ports[legit]),
      toggle('renew', 'Release and renew affected lease', false, true),
    ],
    read(c) {
      const up = i => ports[i] !== c.cut;
      const hears = i => up(i) && (!c.guard || ports[i] === c.trust);
      const authorized = hears(legit), wrong = hears(rogue);
      const lease = !c.renew || wrong ? bad : authorized ? server : 'No offer';
      const peers = ports.every((_, i) => i === rogue || up(i));
      return {
        get follow() {
          return walk(this.tests,
            ['Offers',
              note('Two replies','Approved server','Other source',(authorized?'Approved heard':'Approved absent')+' · '+(wrong?'other heard':'other absent'),
                'Look at the recorded ingress ports. Filtering an offer can protect the client while leaving the unwanted source connected.'),
              [0,'Cable',c.cut,'Trace the unwanted reply to the physical lead. Disconnecting the authorized service would also affect other users.'],
              [1,c.trust,'Server replies','Snooping admits server messages only through the selected trusted path. Client requests need no trusted port.'],
              [2,'Affected desk',c.renew?'New request':'Old lease','Filtering changes future replies. The desk keeps its previous gateway until it gets a new lease. Releasing the old one makes it start again with a broadcast.']],
            ['Neighbors',
              note('Isolation','Selected port',c.cut,'Check the cable register','One switch supports several services. Isolating the wrong port can stop a symptom by removing a legitimate user.'),
              [3,'Other jacks','Users','Keep the printer, uplink and admissions lead in service as independent controls.']]
          );
        },
        diagram: table(['Before · port', 'Server ID', 'Router option'], logs),
        tests: [
          check('Containment', !up(rogue), up(rogue) ? 'Unapproved device connected' : 'Source isolated',
            'Compare each captured server identifier and router option with the approved lease. Isolate the port that sourced the unexpected offer.'),
          check('Trusted path', c.guard && authorized && !wrong, !c.guard ? 'Protection off' : !authorized ? 'Approved reply blocked' : 'Approved uplink only',
            'Trust the port that receives replies from the authorized server. Keep client ports untrusted.'),
          check('Affected desk', lease === server, 'Current lease · ' + lease,
            'Existing leases can outlive the source. A plain renewal goes straight to the server that gave the lease and gets no answer once that source is cut off. Release first, then renew, and confirm the assigned server and gateway.'),
          check('Other users', peers, peers ? 'Printer, uplink and admissions up' : 'Legitimate port isolated', 'Check the incident log before taking a port offline. Protect unaffected services.'),
        ],
      };
    },
  };
}

function management(n) {
  const jump = '192.0.2.' + (20 + n), serial = 3 + n, alternate = n % 2 ? 'LTE' : 'Fiber';
  const roles = ['Network operators', 'All staff', 'Read-only audit'];
  return {
    ticket: 'A routing change can cut the operations team off. Build an independent, restricted management path that can reach the edge console during a production outage.',
    facts: [['Jump host', jump + ' · SSH · network operators with MFA. Audit users have read-only reports and no console rights.'],
      ['Console server', 'Edge router on serial line ' + serial + '. Other lines belong to different equipment.'],
      ['Physical survey', alternate + ' has a separate path and backup power. ' +
        (n % 2 ? 'The fiber shares the production duct.' : 'The LTE mast gets its own line through the production duct.')],
      ['Drill', 'Disconnect production and its duct. Require the same restricted access before and during the cut.']],
    fields: [
      pick('path', 'Management circuit', ['Production', 'Fiber', 'LTE'], 'Production', alternate),
      address('jump', 'Allowed jump source', '192.0.2.99', jump),
      pick('role', 'Console role', roles, 'All staff', roles[0]),
      number('line', 'Serial line', 1, 24, 1, serial),
    ],
    read(c) {
      const source = c.jump === jump, edge = c.line === serial;
      const session = source && c.role !== roles[2];
      const cut = c.path === alternate;
      const out = (ok, elevated) => !ok ? 'No path' : !source || !elevated && c.role === roles[0] || c.role === roles[2] ? 'Denied' : edge ? 'Edge console' : 'Wrong console';
      return {
        get follow() {
          return walk(this.tests,
            ['Console',
              note('Entry point',c.jump,c.line,'Terminal server line',
                'The jump host controls where a management session starts. The terminal server line decides which physical console it reaches.'),
              [0,'Operator','Edge console','A session can connect to the terminal server without reaching the intended router. Check the device at the far end.'],
              [1,c.role,'Authorization','An operator needs control, while an ordinary staff member must be refused. Prove both outcomes.']],
            ['Failure drill',
              note('Dependency','Production outage',c.path,cut?'Independent route':'Shares the outage',
                'Trace power and transport to the console. A second logical path through the failed device can disappear at the same time.'),
              [2,'Jump host','Edge console','Repeat the authorized session with production offline. Only a usable independent path counts as recovery access.']]
          );
        },
        diagram: table(['SSH session', 'Normal', 'Duct cut'], [['Operator', out(true, true), out(cut, true)], ['General staff', out(true, false), out(cut, false)]]),
        tests: [
          check('Authorized session', session && edge, out(true, true), 'Allow the designated jump host and map the terminal server line to the router’s console port.'),
          check('Role restriction', c.role === roles[0] && source,
            !source ? 'Jump source denied before role check' : c.role === roles[2] ? 'Operator and general staff both denied' : 'General staff · ' + out(true, false),
            'Grant console access to the operator role. Blocking all staff would also stop the repair.'),
          check('Production cut', cut && session && edge, out(cut, true), 'Use the independently powered path that avoids the production duct. A separate IP network over the same cable fails the cut drill.'),
        ],
      };
    },
  };
}

export const ACCESS = [
  {
    id: 'F26', title: 'House call', district: 'clinic', tool: 'Remote access client', practical: 'remote-access',
    on: ['3.5.c2s', '3.5.split', '1.2.vpn', '4.1.mfa', '4.1.transit', '5.3.table'],
    lesson: 'A client VPN gives one device a protected path to a private network. A full tunnel also carries ordinary internet traffic. A split tunnel selects specific destinations. The internal DNS resolver must be reachable over the right path.',
    experiment: 'Change the VPN route to 10.160.8.0/24. The application address still matches. Check the route to the resolver and try the name.',
    takeaway: 'Test the application by name, the private lookup path and the public exit. A VPN status light alone tells you none of those results.',
    make: remote,
  },
  {
    id: 'F27', title: 'Gateway to gateway', district: 'branch', tool: 'Site-to-site VPN', practical: 'remote-access',
    on: ['3.5.s2s', '1.3.vpn', '1.2.vpn', '2.1.nat', '4.1.transit'],
    lesson: 'A site-to-site VPN carries traffic between networks. Its selectors describe the private source and destination blocks. Each gateway’s local block is the other gateway’s remote block. Packet processing order can change what the selectors see.',
    experiment: 'Translate every source before the VPN. Compare the addresses leaving NAT with the local selector. Then disable translation completely and check public traffic.',
    takeaway: 'Verify a protected data transfer in both directions and an unrelated internet request. A control connection can be up while data takes the wrong path.',
    make: tunnel,
  },
  {
    id: 'F28', title: 'A jack for a stranger', district: 'security', tool: '802.1X policy', practical: 'access-design',
    on: ['4.1.radius', '4.1.rbac', '4.1.byod', '4.3.dot1x', '1.8.authz', '1.8.least'],
    lesson: 'In 802.1X a client proves its identity through a switch called the authenticator. The switch asks a RADIUS server for a decision and assigns access. The fallback policy decides what a new device gets if identity cannot be established.',
    experiment: 'Set the RADIUS port to the accounting port, 1813. Compare the managed and unregistered clients. Then disable authentication and look for unsafe success.',
    takeaway: 'Include a trusted client, an unregistered client and an unreachable identity service in every access test. Reaching the app on an open jack is a policy failure.',
    make: admission,
  },
  {
    id: 'F29', title: 'Two offers, one desk', district: 'security', tool: 'DHCP incident log', practical: 'evidence-desk',
    on: ['4.2.rdhcp', '4.3.trust', '3.2.pcap', '5.5.analyzer', '5.3.gw', '5.1.gather', '5.1.verify'],
    lesson: 'More than one server can answer a DHCP broadcast. Compare the replies with the approved inventory before isolating a device. DHCP snooping lets the switch limit which ports can supply server replies.',
    experiment: 'Leave containment in place and turn off the release and renewal. The switch now protects future exchanges. Check which lease the existing desk still uses.',
    takeaway: 'Contain the unauthorized device, protect future exchanges and repair client state already affected. Check that neighboring services survived.',
    make: offers,
  },
  {
    id: 'F30', title: 'A way back in', district: 'data', tool: 'Console access drill', practical: 'access-design',
    on: ['3.5.oob', '3.5.jump', '3.5.console', '3.5.ssh', '4.1.rbac', '4.1.least', '4.3.acl', '3.3.valid'],
    lesson: 'Out-of-band management uses a path independent of the network being repaired. A jump host limits the entry point. A console server can reach a device through its serial console even when production IP routing fails.',
    experiment: 'Select the production circuit. Compare both operator sessions. Then restore the independent path and grant all staff access. Which test catches the exposure?',
    takeaway: 'Prove emergency access by taking away the production path. Verify the destination device and ensure unauthorized users still have no console rights.',
    make: management,
  },
];
