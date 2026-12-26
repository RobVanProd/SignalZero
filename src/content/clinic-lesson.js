// The capstone uses one forwarding network from panel to application.
// No field job, course question or district incident is signed off here.
import { fmtMask, parseIp as ip } from '../engine/ipv4.js';
import { BENCH } from './bench.js';
import { PANELS, uplinkReady } from './copper-bench.js';
import { FLOORS, TRANSIT, floorTests } from './network-bench.js';
import { healthUrl, serviceName, leaseReady, webReady, published, ZONE_FILE } from './service-bench.js';
import { CLINIC_CASES, clinicDraw } from './clinic-cases.js';
import { line, pc, question, ladder, change, end, port, fresh, saw, reading } from './lesson-prompts.js';

const { A, P } = BENCH;
const renew = pc('ipconfig /renew', ['PC-A','The staff desk uses DHCP. A new request starts a new set of measurements.']);
const lookup = v => line('PC-B','nslookup -type=A ' + serviceName(v), ['PC-B','Use a direct query from the visitor network. Expect ' + v.SRV + '.']);
const get = (dev, v) => line(dev,'curl -i ' + healthUrl(v), ['-i','Read the status line as well as the body.'],
  [dev,dev === 'PC-A' ? 'Staff need HTTP 200.' : 'The visitor should resolve the name but time out connecting to port 443.']);
const status = line('SW1','show interfaces status',['TO R1','Look for 1,000 Mb/s and full duplex at the planned port.']);
const trials = v => [renew, status, get('PC-A',v), lookup(v), get('PC-B',v)];
const finalTests = v => 'After all edits, on PC-A run ipconfig /renew first. On SW1 use show interfaces status. On PC-A use curl -i ' +
  healthUrl(v) + '. On PC-B use nslookup -type=A ' + serviceName(v) + ' and curl -i ' + healthUrl(v) + '.';
const goal = 'Meet all five checks after your last change. Start with the lease. A new renewal resets the other four readings.';

// The plan is documentation. The live network is never used to fill in a
// missing next hop or tag in these rows.
export function clinicPlan(site) {
  const v = BENCH[site], p = PANELS[site], t = TRANSIT[site], f = FLOORS[site];
  return [
    ['Patch', 'SW1 ' + p.uplink + ' (' + p.switch + ', ' + p.length + ' m to panel) to R1 Gi0/0 (' + p.router + '), 1 Gb/s full duplex.'],
    ['Trunk', 'SW1 ' + p.uplink + ' carries tagged VLANs ' + f.staff + ' and ' + f.guest + '. Native 1.'],
    ['Staff', 'PC-A, Gi0/1, VLAN ' + f.staff + '. DHCP via R1 Gi0/0.' + f.staff + '. ' + v.lan.net + '/' + v.lan.len +
      ' (' + fmtMask(v.lan.len) + '), gateway ' + v['R1-lan'] + '.'],
    ['Visitors', 'PC-B, Gi0/2, VLAN ' + f.guest + '. Fixed ' + f.guestIP + '/' + f.len + ', gateway ' + f.gateway + '. ' +
      f.net + '/' + f.len + ' (' + fmtMask(f.len) + ').'],
    ['Policy', 'VISITORS inbound on R1 Gi0/0.' + f.guest + '. Allow only DNS to SRV on UDP and TCP 53.'],
    ['Transit', t.cidr + '. R1 Gi0/1 ' + t.r1 + ' to R2 Gi0/0 ' + t.r2 + '. R1 defaults to R2. Both desk networks return via R1.'],
    ['Server', 'R2 Gi0/1 ' + v['R1-far'] + '/24. SRV ' + v.SRV + ' provides DHCP, DNS and HTTPS. Raise the serial when editing a zone.'],
    ['Page', healthUrl(v)],
  ];
}

// Only measurements the player made count. Even a successful response is
// checked against the live state. Until a test has been run the card says
// "Pending" on a healthy and a broken site alike.
export function clinicProof(c) {
  const { eng, v } = c, site = eng.s.bench, p = PANELS[site], staff = eng.s.devices['PC-A'];
  const name = serviceName(v), page = healthUrl(v);
  let tests;
  const floor = () => tests ||= floorTests(c);
  const read = (...args) => reading(c, ...args);
  return [
    read('Fresh DHCP lease','PC-A','dhcp',() => true,
      e => e.ok && e.addr === staff.lease?.addr && e.server === ip(v.SRV) && leaseReady(c),
      () => 'A new client must receive working gateway and DNS settings from SRV.'),
    read(p.uplink + ' · 1 Gb/s full','SW1','port-reading',e => e.port === p.uplink,
      e => e.speed === 1000 && e.duplex === 'full' && uplinkReady(eng),
      e => 'Verify both ends of the planned link. Last reading was ' + (e.speed ? e.speed + ' Mb/s ' + e.duplex : e.status) + '.'),
    read('Staff page · HTTP 200','PC-A','http',e => e.url === page,
      e => e.status === 200 && e.ip === ip(v.SRV) && floor().staff && webReady(c),
      e => e.stage === 'resolve' ? 'The client could not resolve this name.' : 'The expected service at ' + v.SRV + ' must answer for this name and path.'),
    read('Visitor A lookup · ' + v.SRV,'PC-B','dns',e => e.name === name && (!e.qtype || e.qtype === 'A'),
      e => e.ok && e.server === ip(v.SRV) && e.addr === ip(v.SRV) && floor().names && published(c, eng.s.needsSerial),
      () => 'Check the A answer and DNS access on both transports. A changed zone needs a higher serial.'),
    read('Visitor page · blocked at R1','PC-B','http',e => e.url === page,
      e => !e.ok && e.stage === 'connect' && e.ip === ip(v.SRV) && floor().vlan && floor().filtered,
      e => e.status === 200 ? 'A visitor opened the staff service.' : e.stage === 'resolve' ?
        'Name resolution failed before the connection could test the policy.' : 'The correct server must be filtered by the visitor policy at R1.'),
  ];
}
const accepted = c => clinicProof(c).every(row => row.state === 'pass');

const causes = {
  'missing-cord': ['the patch cord was missing', ({p}) => 'Connect ' + p.switch + ' and ' + p.router + ' on the panel.'],
  serial: ['the uplink ran to a serial console', ({p}) => 'Unplug ' + p.serial + ' and connect ' + p.switch + ' to ' + p.router + '.'],
  disabled: ['the switch uplink was shut down', ({p}) => 'On SW1 use enable, configure terminal, interface ' + p.uplink + ', no shutdown and end.'],
  forced: ['R1 was fixed at 100 Mb/s full duplex', () => 'On R1 use enable, configure terminal, interface g0/0, speed auto, duplex auto and end.'],
  'return-route': ['R2 lacked a route to staff', ({v,t}) => 'On R2 use enable, configure terminal, ip route ' + v.lan.net + ' ' + fmtMask(v.lan.len) + ' ' + t.r1 + ' and end.'],
  'guest-return': ['R2 lacked a route to visitors', ({f,t}) => 'On R2 use enable, configure terminal, ip route ' + f.net + ' ' + fmtMask(f.len) + ' ' + t.r1 + ' and end.'],
  'bad-default': ['R1’s configured default next hop was unreachable', ({t}) => 'On R1 use enable, configure terminal, no ip route 0.0.0.0 0.0.0.0 ' + t.wrong + ', ip route 0.0.0.0 0.0.0.0 ' + t.r2 + ' and end.'],
  'wrong-floor': ['the visitor access port was in the staff VLAN', ({f}) => 'On SW1 use enable, configure terminal, interface g0/2, switchport access vlan ' + f.guest + ' and end.'],
  pruned: ['the trunk omitted the visitor VLAN', ({f,p}) => 'On SW1 use enable, configure terminal, interface ' + p.uplink + ', switchport trunk allowed vlan add ' + f.guest + ' and end.'],
  detached: ['the visitor filter was detached', ({f}) => 'On R1 use enable, configure terminal, interface g0/0.' + f.guest + ', ip access-group VISITORS in and end.'],
  'first-match': ['a broad permit shadowed the visitor rules', () => 'On R1 use enable, configure terminal, ip access-list extended VISITORS, no 5 and end.'],
  'no-helper': ['the DHCP relay lacked a destination', ({f,v}) => 'On R1 use enable, configure terminal, interface g0/0.' + f.staff + ', ip helper-address ' + v.SRV + ' and end.'],
  stopped: ['the DHCP service was stopped', () => 'On SRV run systemctl start isc-dhcp-server.'],
  'dns-off': ['the DNS service was stopped', () => 'On SRV run systemctl start named.'],
  'web-off': ['the web service was stopped', () => 'On SRV run systemctl start nginx.'],
  'old-zone': ['the published A record still pointed to a retired address', ({v}) => 'On SRV open nano ' + ZONE_FILE +
    '. Change the ' + v.record + ' A record to ' + v.SRV + ' and raise the serial from 47 to 48. Save and exit. Run rndc reload. On PC-A and PC-B run ipconfig /flushdns.'],
};
const describe = pair => pair.map(f => causes[f][0]).join(' and ');
const effect = {
  'missing-cord':'The desks could reach the switch but had no physical path to the router.',
  serial:'A console jack carries management keystrokes. It cannot carry the Ethernet trunk.',
  disabled:'A good cable still needs the switch port enabled to bring up the link.',
  forced:'The automatic peer could detect 100 Mb/s but had no agreement on duplex. Small requests could still pass.',
  'return-route':'Requests could cross the transit link, but R2 lacked a route back to the staff subnet.',
  'guest-return':'The visitor DNS reply needed its own way back through R2. A staff reply used a different route.',
  'bad-default':'R1 could not reach the configured next hop. A line in the configuration alone provides no working route.',
  'wrong-floor':'The access port classified the visitor’s untagged frames as staff traffic, away from the visitor gateway.',
  pruned:'The visitor port could be correct while its frames were excluded at the shared link.',
  detached:'The access list existed but did not inspect incoming visitor traffic.',
  'first-match':'The first matching line permitted everything, so the later restrictions never applied.',
  'no-helper':'R1 needed a server address to relay the staff DHCP broadcast across networks.',
  stopped:'Even a correctly relayed request needs a running DHCP server to make an offer.',
  'dns-off':'The server was not answering queries. A cached reply could hide this until the next lookup.',
  'web-off':'A name can resolve even when the server has no working HTTPS listener.',
  'old-zone':'Clearing a PC’s cache would fetch the retired address again from the server.',
};
const caseNames = Object.fromEntries(Object.entries(CLINIC_CASES).map(([id, pair]) => [id,describe(Object.values(pair))]));
const opposite = {
  'missing-cord':'disabled', disabled:'missing-cord', serial:'disabled', forced:'missing-cord',
  'return-route':'guest-return', 'guest-return':'return-route', 'bad-default':'return-route',
  detached:'first-match', 'first-match':'detached', pruned:'wrong-floor', 'wrong-floor':'pruned',
  stopped:'no-helper', 'no-helper':'stopped', 'dns-off':'old-zone', 'old-zone':'dns-off', 'web-off':'dns-off',
};
function makeTransfer(site, id) {
  const plan = { v: BENCH[site], p: PANELS[site], t: TRANSIT[site], f: FLOORS[site] };
  const pair = Object.values(CLINIC_CASES[id]);
  const options = [];
  // Four equally plausible combinations. The options remain hidden until
  // the player repairs both faults and has written a free-text explanation.
  const offset = (Object.keys(CLINIC_CASES).indexOf(id) + (site === 'C' ? 2 : 1)) % 4;
  for (let k = 0; k < 4; k++) {
    const mask = (k + offset) % 4;
    const text = describe(pair.map((f,i) => mask & (1 << i) ? opposite[f] : f));
    options.push({ text: text.charAt(0).toUpperCase() + text.slice(1) + '.', fault: !mask ? id : null, why:pair.map(f=>effect[f]).join(' ') });
  }
  return {
    id: 'transfer', kind: 'task', title: 'Sign off ' + plan.v.name, support: 'independent',
    diagram: 'docs', fresh: fresh(site,'transfer'), focus: 'PC-A',
    ticket: 'Two separate faults remain after overnight work. Staff need the clinic page. Visitors may resolve its name, but must never open it.',
    body: ['Read the planned connections. Choose the measurements that could rule out a cause before you change anything. Use the exact page in the plan from both desks.',
      'A red check describes a failed test. An old reading needs to be repeated. The case stays open until all five checks hold at once.'],
    goal, proof: clinicProof, done: accepted,
    explain: { q: 'Name both faults. For each, cite one reading that distinguished it from another likely cause. What still failed after the first repair?' },
    check: { q: 'Which pair of findings matches the evidence?', options },
    reveal: { [id]: caseNames[id] + '. ' + pair.map(f => causes[f][1](plan)).join(' ') + ' ' + finalTests(plan.v) },
  };
}

export const CLINIC_LESSON = {
  id: 'L07', code: 'APPRENTICESHIP · LESSON 7', service: 'clinic', title: 'Opening rounds',
  short: 'Capstone', subtitle: 'One clinic, two faults, five acceptance tests', minutes: 35,
  prepares: ['M20','M30'], objectives: ['2.1','2.2','3.4','4.3','5.1','5.2','5.3','5.5'],
  objectiveNotes: { '2.1': 'Transit and return routes', '2.2': 'Access and trunk operation', '3.4': 'Relay, lease and DNS publication',
    '4.3': 'Visitor restrictions', '5.1': 'Isolate two failures and retest', '5.2': 'Cable and negotiation',
    '5.3': 'Compare faults across a shared path', '5.5': 'Switch and client readings' },
  faults: Object.keys(CLINIC_CASES), cases: caseNames, draw: clinicDraw, makeTransfer, plan: clinicPlan,
  steps: [
    {
      id: 'intro', kind: 'explain', title: 'Before the first appointment', fresh: fresh('A'),
      body: ['One cable carries separate staff and visitor VLANs to R1. A second router, R2, connects the building to a server that issues staff leases, resolves names and hosts the records page.',
        'PC-A needs all three services. PC-B uses a fixed address and needs DNS only. On a working network their web results should differ. Test a working clinic, repair copies with support, then take a two-fault call on your own.',
        'This combines Lessons 1–6. If a tool is unfamiliar, open its practice lesson from the training route.'],
    },
    {
      id: 'baseline', kind: 'task', title: 'Collect five good readings', support: 'guided', fresh: fresh('A'),
      body: ['Read the site plan. A new request on PC-A starts at SW1, crosses the tagged uplink to the relay and reaches SRV through R2. Even the lease depends on the return route.',
        'Get the lease first, then read the uplink and check services. On PC-B a name lookup should succeed. The following connection should fail at R1.'],
      predict: question('Which result belongs in a healthy clinic?', 'Both desks can load the page', 'Only the staff desk loads the page',
        'Both desks need name resolution. Only staff need HTTPS to the records server.', 1, 'filter-order'),
      goal, proof: clinicProof, commands: trials(A), done: accepted,
      learned: ['All five tests describe one network at one point in time. The guest timeout supports isolation because the visitor lookup succeeded and staff could open the same page.'],
    },
    {
      id: 'compare', kind: 'task', title: 'Read the failures separately', support: 'guided', fresh: fresh('A','handoff'),
      ticket: 'A second clinic has the same plan. Neither desk can open the page. A visitor also reports a failed lookup.',
      body: ['Start with an address, the uplink rate and a staff request. Then query DNS from the visitor desk. The request from staff can reach a service that refuses the connection. The visitor cannot even get the address.'],
      goal: 'Obtain a staff lease, check the uplink, try the staff page and ask for the name from PC-B.',
      commands: trials(A).slice(0,4),
      done: c => {
        const results = clinicProof(c);
        return results.slice(0,2).every(r => r.state === 'pass') && results.slice(2,4).every(r => r.state === 'fail');
      },
      learned: ['The staff client resolved the name. Its connection was refused. Visitors could not resolve the name. These readings point to failures at different stages.'],
    },
    {
      id: 'first', kind: 'task', title: 'Fix one thing and test the other', support: 'guided',
      body: ['On SRV, check the web process. Start it and test from the desk. Repeat the visitor lookup without changing any switch ports.'],
      predict: question('Will starting the web server fix the visitor lookup?', 'No', 'Yes',
        'A DNS request uses port 53. Starting the listener on 443 leaves the visitor’s path to port 53 unchanged.', 0, 'web-layer'),
      goal: 'Restore HTTPS for staff and confirm that PC-B’s direct DNS query still fails.',
      commands: [
        line('SRV','systemctl status nginx',['status nginx','Read the web service state on SRV.']),
        line('SRV','systemctl start nginx',['start nginx','Start the web listener using its saved configuration.']),
        get('PC-A',A), lookup(A)],
      done: c => webReady(c) && saw(c,'dns','PC-B',e => !e.ok && e.name === serviceName(A) && e.changeSeq === c.eng.s.changeSeq),
      learned: ['The clinic can serve staff again. We have evidence of a second fault. Signing off now would leave visitors without the service they are meant to have.'],
    },
    {
      id: 'second', kind: 'task', title: 'Restore the missing tag', support: 'guided',
      body: ['The trunk to R1 carries staff VLAN 10 but omits visitor VLAN 20. Add 20 to the current list, then run the entire acceptance procedure again.'],
      goal, proof: clinicProof, commands: [
        line('SW1','show interfaces trunk',['allowed','Identify which tags are missing from the allowed list.']),
        ...change('SW1'), port('SW1','g0/4','The uplink in this plan.'),
        line('SW1','switchport trunk allowed vlan add 20',['add 20','Allow the visitor VLAN alongside staff.']),
        end('SW1'), ...trials(A)], done: accepted,
      learned: ['The visitors can use DNS again. They still cannot open records. Retesting all five items also confirmed that the switch edit preserved staff access.'],
    },
    {
      id: 'wiring', kind: 'task', title: 'A silent link hides an exposure', support: 'supported', diagram: 'docs',
      fresh: fresh('P','strip'), focus: 'SW1', proof: clinicProof,
      ticket: 'Bench B. Staff cannot get leases. Visitors cannot resolve the name. The rack was moved and an access list was edited.',
      body: ['Use this site’s plan. After the first repair, test a permitted request and a prohibited one.'], goal,
      hints: ladder('First look for a shared dependency. Once traffic flows again, check whether it is allowed to go too far.',
        'On SW1 check the uplink and its cable. On R1 compare show access-lists with show ip interface g0/0.31.',
        'Join P11 and P13. On R1 use enable, configure terminal, interface g0/0.31, ip access-group VISITORS in and end. ' + finalTests(P)),
      done: accepted, learned: ['An unplugged cable hid a missing policy binding. Verifying only the restored staff service could have left records open.'],
    },
    {
      id: 'cutover', kind: 'task', title: 'The server comes back in stages', support: 'supported', diagram: 'docs',
      fresh: fresh('P','cutover'), focus: 'R1', proof: clinicProof,
      ticket: 'Another site uses the Bench B plan. A router change and a server restart happened in the same maintenance window.',
      body: ['Compare the configured and installed routes. When visitors can resolve the name, recheck the staff desk.'], goal,
      hints: ladder('The path to SRV and the process listening on SRV can fail independently.',
        'Read show ip route on R1, then enable and show running-config | include ip route. On SRV check systemctl status isc-dhcp-server.',
        'On R1 use enable, configure terminal, no ip route 0.0.0.0 0.0.0.0 172.18.7.45, ip route 0.0.0.0 0.0.0.0 172.18.7.41 and end. On SRV use systemctl start isc-dhcp-server. ' + finalTests(P)),
      done: accepted, learned: ['Routing restored the path for the visitor’s DNS test. The separate service failure still kept new staff clients from acquiring an address.'],
    },
    makeTransfer('C','A1'),
  ],
  summary: ['Use the plan to separate shared paths from services used by just one desk.',
    'Find the second fault after the first repair. Retest required and prohibited traffic.',
    'Explain both failures with observations from the affected site.'],
};
