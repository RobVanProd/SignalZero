import { parseIp as ip } from '../engine/ipv4.js';
import { VPN, branchReadings, payloadCheck } from '../engine/vpn.js';
import { commission, pendingVpn, repairProfile } from '../game/tunnels.js';
import { cli } from './faults.js';

export const VPN_TESTS = {
  name: 'Resolve clinic name', health: 'Open records', egress: 'Check public exit',
  guard: 'Check management block', branch: 'Test both sites', upload: 'Send image', cut: 'Rehearse carrier cut',
};
const route = 'ip route 10.43.10.0 255.255.255.0 172.31.42.2';
const edge = 'EDGE-RTR';
const client = (label, key) => ({ label, check: eng => eng.s.flowState.oncall?.metric?.[key] });
const service = { label: 'Branch records and file share use the managed backup', check: eng => branchReadings(eng).site };
const handoff = { label: 'The backup covers the clinic /24 in the return direction', check: eng =>
  eng.s.vpn.config.returnNet === VPN.local && eng.s.devices['BRANCH-RTR'].routes.some(r =>
    r.net === ip('10.42.10.0') && r.len === 24 && r.nh === ip(VPN.transitA) && r.ad > 110 && r.ad < 255) };
const tunnel = { label: 'Public peers reach each other and the branch VPN is up', check: eng =>
  eng.s.vpn.pulse.office && eng.s.vpn.pulse.annex && eng.linkStatus(VPN.site).up };
const publicExit = client('Public line sees the required source address', 'egress');
const health = client('Remote nurse opens the private chart', 'health');
const guard = client('Remote management stays blocked by the input filter', 'guard');

export const DISTANCE = [
  {
    title: 'THE HOUSE CALL', code: 'SPLIT TUNNEL · DNS', primer: 'F26', objectives: ['3.5','3.4','5.3','4.3'],
    brief: 'The nurse on call has a secure connection from home. The public video line works but the chart link says the clinic name does not exist.',
    task: 'Send only the records subnet through the VPN. Use the private resolver, keep the video line on the home connection and keep server management closed.',
    prompt: 'A virtual private network (VPN) gives the laptop a second adapter. Its route decides which packets enter it. Which adapter will reach the server that knows the private name?',
    problem: 'The laptop sent traffic for another floor through the tunnel and looked for a private name on a public resolver.',
    observation: 'The tunnel had an address. The home resolver answered NXDOMAIN. Changing just the server left no route for its private address.',
    why: 'A split tunnel carries selected destinations. An address for the client, a route to private services and a resolver that knows their names do different jobs. The public call keeps the home address.',
    tryIt: 'Try the clinic resolver first. A timeout means something different from a reply saying that the name is unknown.',
    adjust: 'Send 10.42.10.0/24 through the VPN and use 10.42.10.10 for private DNS.',
    goals: [client('Private name resolves to 10.42.10.20', 'name'), health, publicExit, guard],
    tests: ['name','health','egress','guard'],
    win: 'The chart opened. Video stayed on the nurse’s own connection.',
  },
  {
    title: 'THE WRONG EXIT', code: 'FULL TUNNEL · PAT', primer: 'F21', objectives: ['3.5','2.1','1.7','5.3'],
    brief: 'The same laptop is on a supervised shift. The provider accepts the clinic’s public address only. The chart still works but video is arriving from home.',
    task: 'Use a full tunnel for the shift. Get replies to the client pool through EDGE-RTR and prove the remote public source is 198.51.100.2.',
    prompt: 'A default route can send public traffic to the clinic. What must the edge do for the return traffic when the client has a private source address?',
    problem: 'The laptop kept a split route. After changing it, the edge received private traffic on a new handoff that had no inside role for address translation.',
    observation: 'The video service first saw 203.0.113.200. After the full route, there was no TCP reply. The existing NAT rule covers 10.42.0.0/16, including the client pool.',
    why: 'With a full tunnel, public destinations also use the virtual adapter. Port address translation (PAT) lets clients share the edge’s public address. The inside role identifies the interface where this private traffic arrives.',
    tryIt: 'Apply the full route, then check the exit before editing the router. Compare the source with the authorized public address.',
    adjust: 'Send 0.0.0.0/0 through the VPN. Keep the clinic DNS server.',
    inspect: 'show running-config interface g0/5',
    lines: ['interface g0/5', 'ip nat inside', 'end'],
    cliTitle: 'Give the VPN handoff its inside role',
    goals: [health, publicExit, guard],
    tests: ['health','egress','guard'],
    win: 'Video is back on the approved public address. The remote chart is still open.',
  },
  {
    title: 'ACROSS THE RIVER', code: 'SITE VPN · RETURN ROUTE', primer: 'F27', objectives: ['3.5','2.1','5.3','5.5'],
    brief: 'Both ends of the metro circuit went dark. The two clinics still have independent internet connections. The branch is waiting for its first patient list.',
    task: 'Bring up the managed site-to-site VPN and return exactly the clinic network through it. Prove the branch can get charts and dispatch can reach the file share.',
    prompt: 'An outer packet has to reach a public peer. The inner packet still has a private destination. Which addresses belong in the public peer list and which in the routing table?',
    problem: 'The peer entry pointed at the branch provider’s router. The branch return route also named the staff floor instead of the clinic.',
    observation: 'Both internet paths answered. The wrong peer kept the protected link down. The right peer brought it up without giving replies a route home.',
    why: 'Site-to-site gateways carry packets between networks. The public endpoints must be reachable independently. The private networks then need routes in both directions over the handoffs.',
    tryIt: 'Correct the peer alone. Compare the carrier lights with the route back and the application test.',
    adjust: 'Set the branch public peer to 198.51.100.10. Send 10.42.10.0/24 back through the branch handoff.',
    inspect: 'show ip route',
    goals: [tunnel, handoff, service],
    tests: ['branch','echo'],
    win: 'The branch is using the protected backup in both directions.',
  },
  {
    title: 'THE LAST EIGHTY BYTES', code: 'MTU · TCP MSS', primer: 'F42', objectives: ['1.1','2.2','5.4','5.5'],
    brief: 'The branch can sign in. Small charts arrive. A full-size image stalls on the protected backup and the clinic is holding the queue.',
    task: 'Fit TCP segments through the smaller path, retaining at least 1364 bytes of data. Measure the largest unfragmented echo payload from dispatch and show that the next byte fails.',
    prompt: 'MTU limits the whole IP packet. TCP maximum segment size (MSS) counts data alone. An ICMP echo and a TCP segment have different header sizes. What is left after the carrier envelope?',
    problem: 'The branch offered 1460 bytes of TCP data. Its inner packet was already 1500 bytes and the managed link needed 80 more bytes.',
    observation: 'Small messages fit. The largest echo with fragmentation forbidden has 1392 bytes of data. The image test adds 40 bytes of TCP and IPv4 headers instead of 28.',
    why: 'The inner MTU is 1500 − 80 = 1420. Subtract 20 for IPv4 and 8 for ICMP to size an echo. Subtract 20 for IPv4 and 20 for TCP to size data in a segment. These headers have no options in this test.',
    tryIt: 'At DISPATCH-01 try ping -f -l 1400 10.43.10.50. Compare it to a small ping. Then use the service envelope to predict the boundary.',
    adjust: 'Set branch TCP MSS to 1380 bytes. The provider’s 80-byte allowance applies only to this service.',
    inspect: 'ping -f -l 1400 10.43.10.50', desk: true,
    goals: [service, { label: 'Full-size image crosses within the payload budget', check: eng => eng.s.flowState['vpn-export']?.ok }],
    tests: ['limit','over','upload'],
    win: 'The last image is in. The whole study is ready for the radiologist.',
  },
  {
    title: 'THE RELIEF LINE', code: 'PRIMARY · STANDBY · DRILL', primer: 'F08', objectives: ['2.1','3.3','3.5','5.3','5.4'],
    brief: 'Street works restored the metro circuit. The relief supervisor wants a cut rehearsal before taking over. The new backup contract reserves 100 bytes and the on-call roster still needs a full tunnel.',
    task: 'Prefer OSPF over the live metro link. Keep the VPN in reserve. Restore the public source for the nurse and prove that both clinics and the image service survive another cut.',
    prompt: 'If the primary carries every live request, how can you find a bad backup before the next outage? Compare route preference on both routers and rehearse the cut on a copy.',
    problem: 'A static route at distance 1 displaced OSPF. The branch payload still assumed the earlier envelope, and the on-call client had switched back to home exit.',
    observation: 'A working ping did not prove which path carried it. The two route entries disagreed. After restoring OSPF, only a cut exposed the smaller limit on the new backup.',
    why: 'For the same prefix a higher administrative distance keeps a static route behind OSPF. The rehearsal removes both carrier handoffs on a copy of the district and repeats the tests. A standby has to carry the workload as well as answer ping.',
    tryIt: 'Read both route entries. Once they show OSPF, rehearse the cut before resizing the backup. Check the separate on-call exit too.',
    adjust: 'Restore 0.0.0.0/0 for the supervised laptop. Set branch TCP MSS to 1360 for the new 1400-byte inner MTU.',
    inspect: 'show ip route',
    lines: ['no ' + route, route + ' 200', 'end'],
    cliTitle: 'Float the branch route behind OSPF',
    goals: [
      { label: 'OSPF carries the clinic and file share in both directions', check: eng => branchReadings(eng).metro },
      { label: 'Branch standby route has distance above 110', check: eng => eng.s.devices[edge].routes.some(r =>
        r.net === ip('10.43.10.0') && r.len === 24 && r.nh === ip(VPN.transitB) && r.ad > 110 && r.ad < 255) },
      tunnel, handoff, publicExit,
      { label: 'Standby upload fits the new contract', check: eng => payloadCheck(eng.s.vpn).ok },
    ],
    tests: ['egress','branch','cut'],
    win: 'The relief desk has both paths, a working call and a tested fallback.',
  },
].map((item, phase) => ({ ...item, id: 'M' + (36 + phase), phase }));

export const TUNNEL_COMMANDS = {
  echo: 'ping 10.43.10.50', limit: 'ping -f -l 1392 10.43.10.50', over: 'ping -f -l 1393 10.43.10.50',
};

export function tunnelProof(key) {
  const command = TUNNEL_COMMANDS[key];
  if (!command) return { label: 'Tunnels · ' + VPN_TESTS[key], match: e => e.type === 'vpn-test' && e.test === key && e.ok };
  const size = key === 'over' ? 1393 : 1392;
  const description = key === 'echo' ? command : key === 'over' ? 'DF echo one byte above the limit' : 'Largest unfragmented DF echo';
  return { label: 'DISPATCH-01 · ' + description, match: e =>
    e.type === 'ping' && e.host === 'DISPATCH-01' && e.ip === ip(VPN.phone) &&
    (key === 'echo' ? e.ok : e.df === true && e.size === size && e.limit === 1420 && (key === 'over' ? e.tooBig : e.ok)) };
}

export function distanceMission(vpn) {
  const { id, title, code, brief, task, goals, lines, problem, observation, why, adjust, tryIt, tests } = vpn;
  const fix = adjust + (lines ? ' At EDGE-RTR use enable · configure terminal · ' + lines.join(' · ') + '.' : '');
  return {
    id, title, code, brief, vpn, act: 6, station: 'map', radioStart: brief, radioWin: vpn.win,
    task: task + ' Open M → Tunnels or use the service wall.',
    objectives: [...vpn.objectives, '5.1'],
    setup: eng => commission(eng, vpn.phase),
    goals,
    constraints: [
      { label: 'Keep existing district services up', check: eng => eng.s.vpn.baseline.every(k => eng.s.flowState[k]?.ok) },
      { label: 'Leave no unapplied tunnel edits', check: eng => !pendingVpn(eng.s.vpn) },
    ],
    evidence: tests.map(tunnelProof),
    hints: [vpn.prompt, tryIt, fix + ' Repeat the listed checks after your last change.'],
    debrief: { failure: problem, evidence: observation, fix, why, real: vpn.phase === 3 ?
      ['ping -f -l 1392 10.43.10.50', 'ping -f -l 1393 10.43.10.50'] :
      ['ipconfig /all', 'route print', 'show ip route', 'show ip nat translations'], pitfalls: [tryIt] },
    reference(eng) {
      repairProfile(eng);
      if (lines) cli(eng)(edge, 'enable', 'configure terminal', ...lines);
      eng.advance(3);
    },
  };
}
