// Physical and logical paths on the clinic benches. The consoles operate
// the same forwarding tables, switch ports and ACLs as a district shift.
import { parseIp as ip } from '../engine/ipv4.js';
import { BENCH } from './bench.js';
import { TRANSIT, guestRules, guestPolicy, floorTests, roundTrip } from './network-bench.js';
import { webReady, healthUrl, serviceName } from './service-bench.js';
import { line, pc, question, ladder, fresh, saw, echo } from './lesson-prompts.js';

const { A, P } = BENCH;
const enable = dev => line(dev, 'enable', ['enable', 'Move from the > prompt to the privileged # prompt.']);
const configure = dev => line(dev, 'configure terminal', ['configure terminal', 'Make live changes from this console. Look for (config)#.']);
const end = dev => line(dev, 'end', ['end', 'Leave configuration mode. You can now run show commands.']);
const change = dev => [enable(dev), configure(dev)];
const port = (dev, name, meaning) => line(dev, 'interface ' + name, ['interface', 'Select one port to change.'], [name, meaning]);
const get = (dev, v) => line(dev, 'curl -i ' + healthUrl(v), ['curl -i', 'Request a web page and include its status and headers.'],
  ['/health', 'The clinic endpoint. A healthy response says HTTP 200 and “ready”.']);
const table = dev => line(dev, 'show ip route', ['show ip route', 'Read the active IPv4 routing table. C means connected, S means static and * marks a candidate default.']);
const brief = dev => line(dev, 'show ip interface brief', ['brief', 'One line per interface. Check both the address and the two up columns.']);
const config = dev => line(dev, 'show running-config | include ip route', ['show running-config', 'Read the configuration in use. Requires #.'],
  ['| include ip route', 'Keep the lines that mention ip route. Compare with the active table.']);
const trace = v => pc('tracert -d ' + v.SRV, ['tracert', 'Start with a hop limit of one and increase it. Each router that times out a probe can identify itself.'],
  ['-d', 'Print addresses without looking up names. An asterisk means no reply reached us in time.']);
const both = v => ['PC-A','PC-B'].map(d => echo(d, v.SRV));
const lastResort = hop => 'ip route 0.0.0.0 0.0.0.0 ' + hop;
const addDefault = line('R1', lastResort(TRANSIT.A.r2), ['ip route', 'Add a static route.'],
  ['0.0.0.0 0.0.0.0', 'Network and mask for /0. This covers every address when no longer prefix matches.'],
  [TRANSIT.A.r2, 'The next hop, R2’s address on the same cable as R1.']);
const readRoutes = (c, dev) => c.ran(dev, /^sh\w* ip ro\w*$/i);
const traceSeen = (c, ok) => saw(c, 'trace', 'PC-A', e => e.ip === ip(c.v.SRV) && e.ok === ok);
const branchReady = c => roundTrip(c) && webReady(c);
const routeVerify = 'Ping 10.20.31.25 from both PCs. On PC-A run curl -i ' + healthUrl(P) + '.';
const returnFix = 'On R2 use enable, configure terminal, ip route 10.20.30.64 255.255.255.192 172.18.7.42 and end. ';
const branchGoal = 'Restore R1’s default via R2, remove any wrong default and cover the whole desk network on R2. After the last change, ping SRV from both PCs and get HTTP 200 on PC-A at ' + healthUrl(P) + '.';

export const NETWORK_REMEDIES = {
  'next-router': {
    title: 'The next hop has to be reachable',
    body: ['On a /30 there are four addresses. The lowest names the network and the highest is its broadcast. The two in between can be assigned to the router ends.',
      'Find the local address first. On this isolated link, the other usable address is your next hop. Check whether that route made it into the active table.'],
  },
  'path-back': {
    title: 'Trace the reply separately',
    body: ['Reverse the source and destination. On each router, look up the PC address as the destination. A server can receive the request and send a reply into a dead end.',
      'A silent hop can mean many things. Compare the route tables and follow the frames of one ping before changing anything.'],
  },
  'port-role': {
    title: 'One network at the desk, several on the uplink',
    body: ['An access port classifies an untagged frame arriving from a PC. The trunk then carries that VLAN between devices, normally identified by an 802.1Q tag.',
      'Check membership, the list of allowed VLANs and whether each VLAN is active and forwarding. A working staff PC says very little about the visitor VLAN.'],
  },
  'filter-order': {
    title: 'Walk the list in packet order',
    body: ['Identify the interface and direction first. Inbound on the guest interface means traffic arriving at the router from a guest.',
      'Test the rules from top to bottom. Stop at the first match. A nonempty IOS access list has an implicit deny at the end. Check that permitted services still work.'],
  },
};

export const ROUTE_LESSON = {
  id: 'L04', code: 'APPRENTICESHIP · LESSON 4', service: 'routes', title: 'The road back',
  short: 'Routing', subtitle: 'Default routes, longest match and return paths', minutes: 30, prepares: ['M04','M12','M38','M40'],
  objectives: ['1.7','2.1','5.1','5.3','5.5'],
  objectiveNotes: { '1.7': 'Calculate the router pair on a /30', '2.1': 'Static, default and longest prefix match',
    '5.1': 'Compare paths and verify the application', '5.3': 'Missing and misdirected routes', '5.5': 'tracert and show ip route' },
  faults: ['bad-default','return-route','small-return','specific'],
  cases: { 'bad-default': 'R1’s configured default pointed outside the transit subnet',
    'return-route': 'R2 had no route back to the desks', 'small-return': 'R2’s return route covered only the lower half of the desk subnet',
    specific: 'a more specific route on R1 sent clinic traffic to a PC' },
  steps: [
    {
      id: 'intro', kind: 'explain', title: 'A clinic across town', fresh: fresh('A'),
      body: ['The records server moved to the branch. PC-A and PC-B still hand remote traffic to R1. That router now needs a second router, R2, to get to SRV.',
        'In this lab you’ll read both routing tables, follow one request and its reply, then repair two different ways to lose a connection. Click a command to put it in the right console. Press Enter to send it.'],
    },
    {
      id: 'cable', kind: 'task', title: 'Find the other end', support: 'guided',
      body: ['The transit link is the short network joining the routers. A /30 leaves two host bits. Four addresses fit in this block, 172.18.4.0 to .3. The first is the network and the last is broadcast.',
        'R1 uses .1. Check both ends for the expected addresses and up/up status.'],
      predict: question('Which address on this link can R1 use as a next hop?', '172.18.4.2', '172.18.4.3',
        'R2 owns .2. The .3 address broadcasts to this subnet.', 0, 'next-router'),
      goal: 'Read the interface summaries on R1 and R2. Find R1 Gi0/1 and R2 Gi0/0.',
      commands: [brief('R1'), brief('R2')],
      done: c => ['R1','R2'].every(dev => c.ran(dev, /^sh\w* ip int\w* br\w*/i)),
      learned: ['172.18.4.1 and 172.18.4.2 are neighbors. Up/up confirms the link is working at both ends. We still need a route for remote destinations.'],
    },
    {
      id: 'outbound', kind: 'task', title: 'Read a working path', support: 'guided',
      body: ['A route pairs a destination network with a way to get there. R1 has connected routes (C) for the PCs and the transit cable. Unfamiliar destinations take its gateway of last resort, the default route (S*).',
        'A Windows trace uses the IP time to live (TTL) to discover one hop at a time. A router that reduces TTL to zero discards the probe and can send back an ICMP Time Exceeded message.'],
      goal: 'Find the default on R1 and the route to 192.168.10.0/24 on R2. Trace to SRV from PC-A.',
      commands: [table('R1'), table('R2'), trace(A)],
      done: c => ['R1','R2'].every(dev => readRoutes(c, dev)) && traceSeen(c, true),
      learned: ['The trace prints 192.168.10.1, then 172.18.4.2, then SRV. R2 knows how to send traffic back to both PCs via 172.18.4.1.'],
      check: question('When SRV replies to PC-A, which destination does R2 look up?', 'The address of SRV', '192.168.10.11',
        'The destination on the return trip is the original sender, PC-A.', 1, 'path-back'),
    },
    {
      id: 'missing', kind: 'task', title: 'Find where forwarding stops', support: 'guided', fresh: fresh('A','no-default'),
      body: ['R1 just lost its default route. PC-A can still reach its own gateway. Test what happens to a packet for a network that R1 does not know.',
        'The trace reports the router that sent an error. A silent hop by itself would be weaker evidence.'],
      predict: question('Which device has the first missing route?', 'PC-A', 'R1',
        'PC-A has its local gateway. R1 has no matching destination for the server address.', 1, 'next-router'),
      goal: 'Ping the local gateway, trace toward SRV and inspect R1’s table for a gateway of last resort.',
      commands: [echo('PC-A', A['R1-lan']), trace(A), table('R1')],
      done: c => c.verified('PC-A', A['R1-lan']) && traceSeen(c, false) && readRoutes(c, 'R1'),
      learned: ['R1 is reachable. It has neither a specific route to 192.168.20.0/24 nor a default. Changing DNS would leave the numeric trace broken.'],
    },
    {
      id: 'install', kind: 'task', title: 'Give R1 a default', support: 'guided',
      body: ['Add the route on R1. The network and mask are both zero, so all destinations match. The router uses this entry only when a more specific match is unavailable.',
        'Test from both desks. Replay the last ping and watch the Ethernet addresses change at each router.'],
      goal: 'Install the default, confirm it appears as S* and get a fresh echo reply on each PC.',
      commands: [...change('R1'), addDefault, end('R1'), table('R1'), ...both(A)],
      done: c => roundTrip(c) && readRoutes(c, 'R1'),
      learned: ['R1 forwards to 172.18.4.2. The request keeps SRV’s IP as the destination while each link uses a different pair of MAC addresses.'],
    },
    {
      id: 'intent', kind: 'task', title: 'Catch a typo that IOS accepted', support: 'guided', fresh: fresh('A','bad-default'),
      body: ['This copy has an ip route line. Its next hop ends in .5. Our /30 ends at .3 and R1 has no other way to reach .5. Inspect what was configured and what actually installed.',
        'Use no followed by the wrong line to remove it. Replace it with a reachable next hop. End with a request to the real application.'],
      predict: question('Will a configured but unreachable next hop appear as the active default here?', 'No', 'Yes',
        'R1 needs a route to that next hop before it can use it for forwarding.', 0, 'next-router'),
      goal: 'Compare the route entries, replace .5 with .2 and get HTTP 200 from PC-A.',
      commands: [enable('R1'), config('R1'), table('R1'), configure('R1'),
        line('R1', 'no ' + lastResort(TRANSIT.A.wrong), ['no', 'Remove the matching configuration line.']),
        addDefault, end('R1'), table('R1'), get('PC-A', A)],
      done: c => !c.eng.s.devices.R1.routes.some(r => r.nh === ip(TRANSIT.A.wrong)) && webReady(c),
      learned: ['The line in running-config described an intention. The table showed which next hop could carry traffic. The web response verified name resolution and a working path both ways.'],
    },
    {
      id: 'back', kind: 'task', title: 'Follow a lost reply', support: 'guided', fresh: fresh('A','return-route'),
      body: ['This time R1 is fine. R2 has its two connected networks but has lost the route to the PCs. Try an echo. In Network, step past the point where SRV receives the request.',
        'A timeout tells you that PC-A received no answer. Look for a match on R2 for the reply destination, 192.168.10.11.'],
      predict: question('Can SRV receive the request even when PC-A times out?', 'No', 'Yes',
        'The request uses one set of lookups. The reply needs lookups for the address of PC-A.', 1, 'path-back'),
      goal: 'Ping SRV from PC-A and read both router tables. Check the reply in the frame viewer.',
      commands: [echo('PC-A', A.SRV), table('R1'), table('R2')],
      done: c => c.pingFailed('PC-A', A.SRV) && ['R1','R2'].every(dev => readRoutes(c, dev)),
      learned: ['SRV sent its answer to R2. R2 had no route to 192.168.10.0/24, so the packet never made it back.'],
    },
    {
      id: 'reverse', kind: 'task', title: 'Cover every desk', support: 'guided',
      body: ['R2 needs a route to the entire PC subnet via R1. A /24 matches the first 24 bits. Write that mask as 255.255.255.0. The next hop is the other end of the transit link when viewed from R2.'],
      goal: 'Add the return route on R2, then ping SRV from both desks.',
      commands: [...change('R2'), line('R2','ip route 192.168.10.0 255.255.255.0 172.18.4.1',
        ['192.168.10.0 255.255.255.0', 'Network and mask that include both desks.'], ['172.18.4.1','R1’s address on the transit link.']),
        end('R2'), table('R2'), ...both(A)],
      done: roundTrip,
      learned: ['The reply can cross R2 and R1. A single host route for PC-A would have left PC-B offline.'],
    },
    {
      id: 'longest', kind: 'task', title: 'When the default loses', support: 'guided', fresh: fresh('A','specific'),
      body: ['A more specific route shadows R1’s working default. Its /24 points to 192.168.10.12, a desktop that cannot forward the packet.',
        'The longest matching prefix wins. A /24 fixes 24 leading bits. A /0 fixes none. Remove the wrong /24 and let the existing default handle the traffic.'],
      predict: question('Which route wins for 192.168.20.10?', '192.168.20.0/24', '0.0.0.0/0',
        'Both match, but /24 describes a smaller set of destinations.', 0),
      goal: 'Inspect both entries on R1, remove the wrong /24 and verify from both PCs.',
      commands: [enable('R1'), table('R1'), config('R1'), configure('R1'),
        line('R1', 'no ip route 192.168.20.0 255.255.255.0 192.168.10.12', ['no ip route', 'Remove only the static entry that points to PC-B.']),
        end('R1'), ...both(A)],
      done: roundTrip,
      learned: ['The default survived the entire incident. Removing the specific route changed which entry won the lookup.'],
    },
    {
      id: 'half', kind: 'task', title: 'Only one desk can reach the branch', support: 'supported', diagram: 'docs', fresh: fresh('P','small-return'),
      ticket: 'Bench B. The clinic grew to 10.20.30.64/26. PC-A (.70) works, PC-B (.100) times out. SRV is 10.20.31.25.',
      body: ['A /26 covers .64 through .127. A /27 starting at .64 stops at .95. The two desks sit on opposite sides of that boundary.',
        'Transit is 172.18.7.40/30. R1 uses .42, R2 uses .41. The last octets have swapped order since Bench A.'],
      goal: branchGoal, focus: 'PC-B', struggle: 'path-back', done: branchReady,
      hints: ladder('Compare routes in both directions. Which lookup uses the desktop address?',
        'Read show ip route on R2. Does the prefix starting at 10.20.30.64 cover .100? /26 uses 255.255.255.192 and /27 uses 255.255.255.224.',
        'On R2 use enable, configure terminal, no ip route 10.20.30.64 255.255.255.224 172.18.7.42, ip route 10.20.30.64 255.255.255.192 172.18.7.42 and end. ' + routeVerify),
      learned: ['Both sides of the old /27 boundary now work. One successful ping from PC-A would have missed this outage.'],
    },
    {
      id: 'transfer', kind: 'task', title: 'The branch cuts over', support: 'independent', diagram: 'docs', fresh: fresh('P','transfer'), focus: 'PC-A',
      ticket: 'New branch, Bench B plan. Records checks failed after a router change. The PCs use 10.20.30.64/26. SRV is 10.20.31.25 on 10.20.31.0/24.',
      body: ['Transit is 172.18.7.40/30 with R1 at .42 and R2 at .41. R1 should default to R2. R2 needs a route for every desk via R1. Read both tables before you edit.'],
      goal: branchGoal, done: branchReady,
      explain: { q: 'Which destination failed a lookup or chose the wrong next hop? What evidence from the desks and routers convinced you?' },
      check: { q: 'Which fault did you find?', options: [
        { text: 'A longer prefix on R1 sent server traffic to the wrong device.', fault: 'specific' },
        { text: 'R2 knew the return path for only part of the LAN.', fault: 'small-return' },
        { text: 'R1 could not reach the next hop in its configured default.', fault: 'bad-default' },
        { text: 'R2 had no route to the desk LAN.', fault: 'return-route' },
      ] },
      reveal: {
        'bad-default': 'The next hop .45 is outside the /30. On R1 use enable, configure terminal, no ip route 0.0.0.0 0.0.0.0 172.18.7.45, ip route 0.0.0.0 0.0.0.0 172.18.7.41 and end. ' + routeVerify,
        'return-route': 'No replies can return to the desks. ' + returnFix + routeVerify,
        'small-return': 'The /27 excludes .100. Add a route for all desks. ' + returnFix + routeVerify,
        specific: 'A /24 beats the default and points to a PC. On R1 use enable, configure terminal, no ip route 10.20.31.0 255.255.255.0 10.20.30.100 and end. ' + routeVerify,
      },
    },
  ],
  summary: ['Calculate both ends of a /30. Compare a configured next hop with the installed routes.',
    'Use the longest matching prefix. Reverse the addresses and trace the reply separately.',
    'Test clients across a subnet boundary and check the actual application.'],
};

const membership = line('SW1', 'show vlan brief', ['vlan brief', 'List each local VLAN and its access ports. Read the port column.']);
const trunks = line('SW1', 'show interfaces trunk', ['trunk', 'Read the native VLAN, the allowed list and which VLANs are actually forwarding.']);
const list = line('R1', 'show access-lists', ['access-lists', 'Read the numbered rules from the lowest sequence number up.']);
const binding = line('R1', 'show ip interface g0/0.20', ['g0/0.20', 'Visitor subinterface on R1. Look for “Inbound access list”.']);
const writeList = line('R1', 'ip access-list extended VISITORS', ['extended','Match addresses, protocols and ports.'], ['VISITORS','Create or reopen this named list.']);
const selectGuest = port('R1', 'g0/0.20', 'The router’s logical interface for VLAN 20.');
const attach = line('R1','ip access-group VISITORS in', ['ip access-group', 'Apply a named list to this interface.'],
  ['in', 'Check traffic entering R1 on this interface, before it is routed.']);
const ask = v => line('PC-B', 'nslookup -type=A ' + serviceName(v), ['nslookup','Ask the DNS server from the visitor desk.'],
  ['-type=A', 'Request the IPv4 address. On Bench A, expect ' + A.SRV + '.']);
const trials = v => [get('PC-A', v), ask(v), get('PC-B', v)];
const securityGoal = 'Get HTTP 200 on PC-A, look up the records name on PC-B and try the same page on PC-B. DNS must work and the guest web connection must be blocked.';
const floorVerify = 'On PC-A run curl -i ' + healthUrl(P) + '. On PC-B run nslookup -type=A ' + serviceName(P) + ' and curl -i ' + healthUrl(P) + '.';
const seenNow = (c, type, test) => saw(c, type, 'PC-B', e => e.changeSeq === c.eng.s.changeSeq && test(e));
const dnsProof = c => seenNow(c, 'dns', e => e.name === serviceName(c.v) && e.ok && e.addr === ip(c.v.SRV) && e.server === ip(c.v.SRV));
const visitorWeb = (c, allowed) => seenNow(c, 'http', e => e.url === healthUrl(c.v) && e.ip === ip(c.v.SRV) &&
  (allowed ? e.status === 200 : !e.ok && e.stage === 'connect'));
// A guest timeout is ambiguous. Re-probe the live path for both DNS transports,
// staff success and a real ACL rejection. Require new evidence after edits.
const isolated = c => dnsProof(c) && visitorWeb(c, false) && webReady(c) && Object.values(floorTests(c)).every(Boolean);
const exposed = c => dnsProof(c) && visitorWeb(c, true) && webReady(c) && !floorTests(c).filtered;
const vlanRead = c => c.ran('SW1', /^sh\w* vl\w* br\w*$/i);
const trunkRead = c => c.ran('SW1', /^sh\w* int\w* tr\w*$/i);
const controlRead = c => c.ran('R1', /^sh\w* (ip )?acc/i) && c.ran('R1', /^sh\w* ip int\w* g\w*0\/0\.20$/i);

export const FLOOR_LESSON = {
  id: 'L05', code: 'APPRENTICESHIP · LESSON 5', service: 'floors', title: 'Two desks, one cable',
  short: 'VLANs', subtitle: 'Access ports, 802.1Q and guest filtering', minutes: 35, prepares: ['M05','M06','M14'],
  objectives: ['1.4','2.2','4.1','4.3','5.3','5.5'],
  objectiveNotes: { '1.4': 'DNS on UDP and TCP 53, HTTPS on TCP 443', '2.2': 'Access VLANs and allowed tags on a trunk',
    '4.1': 'Separate visitors and staff', '4.3': 'Extended access lists, order and direction',
    '5.3': 'Distinguish a VLAN outage from a blocked service', '5.5': 'Read the switch, router and client together' },
  faults: ['wrong-floor','pruned','first-match','detached'],
  cases: { 'wrong-floor': 'the visitor access port was in the staff VLAN',
    pruned: 'the trunk omitted the visitor VLAN', 'first-match': 'a broad permit matched before the intended rules',
    detached: 'the list existed but was missing from the inbound visitor interface' },
  steps: [
    {
      id: 'intro', kind: 'explain', title: 'A desk for visitors', fresh: fresh('A'),
      body: ['Admissions shares a switch with a visitor kiosk. They use one cable to R1. PC-A belongs to staff and can open the clinic page. PC-B is a visitor. It needs DNS on SRV and must be kept out of the web service on that same machine.',
        'This clinic uses static addresses. We will trace which frames can cross the cable, then decide which requests R1 should allow. Select a command and press Enter to run it.'],
    },
    {
      id: 'access', kind: 'task', title: 'Trace an untagged frame', support: 'guided',
      body: ['A virtual LAN (VLAN) is a separate broadcast domain on a switch. A desktop normally sends an ordinary Ethernet frame. The switch assigns it to the access VLAN of the port where it arrived.',
        'Follow PC-A to SW1 Gi0/1, and PC-B to Gi0/2. Compare the IP networks with the port list. A VLAN number is a label. It does not have to match any part of the IP address.'],
      predict: question('Which desk sees a visitor’s local ARP broadcast?', 'Both desks because they share SW1', 'Only the visitor side',
        'The switch keeps the broadcast inside its VLAN. Staff are in a separate broadcast domain.', 1, 'port-role'),
      goal: 'Check the addresses on both PCs and find their access ports on SW1.',
      commands: [['PC-A','staff'],['PC-B','visitor']].map(([dev, role]) => line(dev, 'ipconfig /all', ['/all','Check the address, mask and gateway at the ' + role + ' desk.'])).concat(membership),
      done: c => vlanRead(c) && ['PC-A','PC-B'].every(d => saw(c,'ipconfig', d)),
      learned: ['PC-A is on Gi0/1 in VLAN 10. PC-B is on Gi0/2 in VLAN 20. Its subnet is 192.168.30.0/24. The shared uplink is absent from the access port list.'],
    },
    {
      id: 'trunk', kind: 'task', title: 'Carry both VLANs', support: 'guided',
      body: ['A trunk can carry several VLANs over one cable. SW1 Gi0/4 adds an 802.1Q tag to identify 10 or 20 and removes it on the way back to a desk. The native VLAN here is 1. Its traffic would normally cross untagged.',
        'R1 gives each tag a logical interface, called a subinterface. Gi0/0.20 owns the gateway for visitors. Follow a DNS query in Network. Select a frame on the uplink to see the tag.'],
      goal: 'Find VLANs 10 and 20 forwarding on Gi0/4. Check R1’s visitor interface. Ask for the records address from PC-B.',
      commands: [trunks, binding, ask(A)],
      done: c => trunkRead(c) && c.ran('R1', /^sh\w* ip int\w* .*\.20$/i) && dnsProof(c),
      learned: ['SW1 carried the query on VLAN 20. R1 routed it to the server LAN in a new frame. The tag belongs on the shared link, never on this desk’s cable.'],
    },
    {
      id: 'policy', kind: 'task', title: 'Prove the boundary works', support: 'guided',
      body: ['A VLAN separates local frames. A router can still forward packets between networks. An access control list (ACL) on R1 decides which visitor packets may cross.',
        'Read the rules from top to bottom. The first match wins. The two permits cover DNS on UDP and TCP port 53. Any packet left unmatched reaches an implicit deny. Here that blocks HTTPS on TCP 443.'],
      predict: question('With VISITORS applied inbound on Gi0/0.20, which test should time out?', 'PC-B’s HTTPS request', 'PC-B’s DNS query',
        'The list permits DNS to SRV. HTTPS has no matching permit. Staff enter by a different subinterface.', 0, 'filter-order'),
      goal: securityGoal, commands: [list, binding, ...trials(A)], done: c => controlRead(c) && isolated(c),
      learned: ['The visitor resolved the right name and reached a filter at R1. Staff opened the page. That combination distinguishes filtering from an outage of the server, DNS or the entire guest network.'],
    },
    {
      id: 'move', kind: 'task', title: 'A kiosk on the wrong port', support: 'guided', fresh: fresh('A','wrong-floor'),
      body: ['The visitor cable was repatched. PC-B still has 192.168.30.12/24, but Gi0/2 now places its requests in the staff VLAN. Its own gateway cannot hear them.',
        'Look up the records address before and after moving Gi0/2. Restore the assigned port membership on SW1. The kiosk keeps its static address.'],
      goal: 'Observe the failed lookup, repair the access VLAN and get a fresh DNS reply from PC-B.',
      commands: [ask(A), membership, ...change('SW1'), port('SW1','g0/2','The cable to PC-B.'),
        line('SW1','switchport access vlan 20', ['access vlan 20','Put untagged frames arriving here in the visitor VLAN.']),
        end('SW1'), membership, ask(A)],
      done: c => dnsProof(c) && floorTests(c).vlan,
      learned: ['The visitor can reach the correct gateway again. With DHCP, a client that changed networks might still be holding a lease from the old network. Recheck its address before trusting an application test.'],
    },
    {
      id: 'allow', kind: 'task', title: 'One VLAN missing on a live trunk', support: 'guided', fresh: fresh('A','pruned'),
      body: ['SW1’s access ports are correct. Only VLAN 10 can cross Gi0/4. Compare the lines under “Vlans allowed on trunk” with “forwarding state”.',
        'With IOS syntax, add extends the list. Omitting add would replace the list and could cut off staff. Keep the staff test in your verification.'],
      predict: question('Can a trunk show “trunking” while visitors are cut off?', 'Yes', 'No',
        'The link is operating as a trunk. It can still exclude a particular VLAN.', 0, 'port-role'),
      goal: 'Add the missing VLAN without displacing 10. ' + securityGoal,
      commands: [membership, trunks, ...change('SW1'), port('SW1','g0/4','SW1’s trunk toward R1.'),
        line('SW1','switchport trunk allowed vlan add 20', ['add 20','Keep the existing list and include the visitor tag.']), end('SW1'), trunks, ...trials(A)],
      done: isolated,
      learned: ['VLANs 10 and 20 both reach R1. A visitor lookup now succeeds, the records service is still protected and staff can use it.'],
    },
    {
      id: 'open', kind: 'task', title: 'A separate VLAN can still reach records', support: 'guided', fresh: fresh('A','no-policy'),
      body: ['On this copy the switch is correct and the router is missing its filter. Test both clients. A successful visitor web request is a policy failure.'],
      goal: 'Check the inbound list, then open the page from both desks and look up its address from PC-B.',
      commands: [binding, ...trials(A)], done: exposed,
      learned: ['R1 knows how to reach SRV. Without a policy to stop it, it forwards the visitor’s request just as it forwards the staff request.'],
    },
    {
      id: 'rules', kind: 'task', title: 'Write the two exceptions', support: 'guided',
      body: ['Create an extended ACL named VISITORS on R1. Allow ordinary DNS queries over UDP and DNS over TCP, which can carry larger responses. Limit both rules to the server address. IOS calls port 53 “domain”.',
        'For this small bench all other routed services should be denied. A real guest network can have other requirements, including DHCP or internet access. Plan those before applying a list.'],
      predict: question('After creating the list, before attaching it, can the kiosk still open the page?', 'No', 'Yes',
        'Rules in a named list have no effect here until that list is used on an interface.', 1, 'filter-order'),
      goal: 'Create the list, display the two rules and test the still-unprotected page on PC-B.',
      commands: [...change('R1'), writeList,
        ...guestRules(A).map((text, i) => line('R1', text, [i ? 'permit tcp' : 'permit udp', 'Allow DNS using this transport.'],
          ['any', 'Any source arriving here.'], ['host ' + A.SRV + ' eq domain', 'Only this destination and port 53.'])),
        end('R1'), list, get('PC-B', A)],
      done: c => guestPolicy(c) && visitorWeb(c,true),
      learned: ['The rules exist. PC-B can still open the page. Apply the policy where visitors enter R1.'],
    },
    {
      id: 'apply', kind: 'task', title: 'Filter where the packet arrives', support: 'guided',
      body: ['Return to configuration mode on R1. Attach VISITORS inbound on the visitor subinterface. Staff use Gi0/0.10 and must remain unaffected.'],
      goal: securityGoal, commands: [...change('R1'), selectGuest, attach, end('R1'), binding, ...trials(A)], done: isolated,
      learned: ['The same address still answers guest DNS. HTTPS times out only from PC-B. The staff request returned HTTP 200. The network meets all three requirements.'],
      check: question('Which other failure can make a guest web test time out?', 'The visitor VLAN could be missing on the trunk', 'Only the intended filter can do that',
        'A dead path can look like a successful block. Check allowed traffic from the same client.', 0, 'port-role'),
    },
    {
      id: 'order', kind: 'task', title: 'The first match wins', support: 'guided', fresh: fresh('A','first-match'),
      body: ['A maintenance rule at sequence 5 permits all IP traffic. The DNS permits at 10 and 20 never get a chance to narrow it. Read the list before editing it.',
        'Remove the one broad rule, then check the remaining list and repeat all three tests.'],
      goal: 'Remove the broad permit on R1. ' + securityGoal,
      commands: [list, ...change('R1'), writeList, line('R1','no 5', ['no 5','Remove sequence number 5 from this list. Leave the DNS permits intact.']),
        end('R1'), list, ...trials(A)], done: isolated,
      learned: ['Rule order matters. A broad permit near the top can make every later restriction ineffective.'],
    },
    {
      id: 'patch', kind: 'task', title: 'Another site, different tags', support: 'supported', diagram: 'docs', fresh: fresh('P','pruned'),
      ticket: 'Bench B. Staff on VLAN 17 can work. The visitor on VLAN 31 lost name resolution. Gi0/1 serves PC-A, Gi0/2 serves PC-B and Gi0/4 carries both tags to R1.',
      body: ['SRV is 10.20.31.25. Check roster.bench.example from PC-B and use ' + healthUrl(P) + ' on both PCs. The visitor must retain DNS access only.'],
      goal: securityGoal, focus: 'PC-B', done: isolated, struggle: 'port-role',
      hints: ladder('An access port can be correct and still have no path to the gateway.',
        'Compare show vlan brief and show interfaces trunk on SW1. Check the allowed and forwarding lists for both 17 and 31.',
        'On SW1 use enable, configure terminal, interface g0/4, switchport trunk allowed vlan add 31 and end. ' + floorVerify),
      learned: ['Adding VLAN 31 restored the visitor path while VLAN 17 remained on the trunk.'],
    },
    {
      id: 'transfer', kind: 'task', title: 'Sign off the lobby', support: 'independent', diagram: 'docs', fresh: fresh('P','transfer'), focus: 'PC-B',
      ticket: 'Another clinic failed its visitor acceptance test. Staff on Gi0/1 use VLAN 17. Visitors on Gi0/2 use 31. SW1 Gi0/4 carries both to R1 Gi0/0. VISITORS belongs inbound on Gi0/0.31.',
      body: ['SRV at 10.20.31.25 hosts roster.bench.example. Staff need the page. Visitors should resolve the name but be filtered when they request the page.',
        'Use ' + healthUrl(P) + ' on both desks. A test that fails before the name resolves cannot prove isolation.'],
      goal: securityGoal, done: isolated,
      explain: { q: 'What failed, where did you see it, and how did you rule out a total loss of visitor connectivity?' },
      check: { q: 'Which fault matched the evidence?', options: [
        { text: 'A broad rule allowed the request before the later rules could be checked.', fault: 'first-match' },
        { text: 'The visitor VLAN was missing from the trunk.', fault: 'pruned' },
        { text: 'The guest list existed but was not applied.', fault: 'detached' },
        { text: 'SW1 put the visitor’s untagged frames in the wrong VLAN.', fault: 'wrong-floor' },
      ] },
      reveal: {
        'wrong-floor': 'Gi0/2 belongs in 31. On SW1 use enable, configure terminal, interface g0/2, switchport access vlan 31 and end. ' + floorVerify,
        pruned: 'Gi0/4 carries only 17. On SW1 use enable, configure terminal, interface g0/4, switchport trunk allowed vlan add 31 and end. ' + floorVerify,
        'first-match': 'The first rule allows all IP. On R1 use enable, configure terminal, ip access-list extended VISITORS, no 5 and end. ' + floorVerify,
        detached: 'The list needs an interface. On R1 use enable, configure terminal, interface g0/0.31, ip access-group VISITORS in and end. ' + floorVerify,
      },
    },
  ],
  summary: ['Trace an untagged desk frame through its access VLAN and follow the 802.1Q tag on the trunk.',
    'Check interface, direction and first match. Plan exceptions for required services.',
    'Test the denied request alongside a permitted request from that client and a working staff request.'],
};
