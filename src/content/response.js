// Mutual Aid. A second control surface at the service wall depends on a
// real district path. A proof from either side alone leaves the order open.
import { parseIp } from '../engine/ipv4.js';
import { cli, FAULTS } from './faults.js';
import { fieldMission } from '../field/index.js';
import { commissionSite, connectSite, disconnectSite } from '../field/remote.js';
import { display } from '../field/instruments.js';

const edge = 'EDGE-RTR', dist = 'DIST-SW-B', sw = 'ACCESS-SW', nurse = 'NURSE-STATION';
const kiosk = 'GUEST-KIOSK', staff = 'STAFF-LAPTOP', desk = 'DISPATCH-01', core = 'CORE-SRV';
const portal = 'https://portal.example.net/', records = 'https://clinic.ops.example/health';
const web = (dev, url, family = '') => ({
  dev, line: 'curl ' + family + url,
  match: e => e.type === 'http' && e.host === dev && !e.insecure && (!family || e.family === 6) && e.status === 200 &&
    (e.url === url || (url === portal && e.url === portal.slice(0,-1))),
});
const backup = web(core, 'https://backup6.example.net/health', '-6 ');
const branch = { dev: desk, line: 'ping 10.43.10.50', match: e => e.type === 'ping' && e.host === desk && e.ok && e.ip === parseIp('10.43.10.50') };
const cameras = { dev: 'CCTV', action: 'Open the CCTV wall in Sector B. Confirm all 50 feeds.', match: e => e.type === 'view' && e.what === 'cctv' && e.live === 50 };
const phone = { dev: 'VOIP-PHONE', action: 'Place a test call from the Sector B phone. Aim for MOS 4.0 or higher.', match: e => e.type === 'voip-test' && e.mos >= 4 };
const ios = (eng, dev, ...lines) => cli(eng)(dev, 'enable', 'configure terminal', ...lines, 'end');
const fault = id => FAULTS.find(f => f.id === id);

export const RESPONSES = [
  {
    id: 'M21', title: 'TICKETS AT THE GATE', code: 'WIRELESS · GUEST DNS', field: 'F16', n: 7, via: 'guest',
    label: 'Central · ticket hall Wi-Fi', objectives: ['1.1', '2.3', '4.3', '5.4', '5.5'],
    brief: 'Central is testing the ticket gates. Scanners stall in the lobby and on the platform. Even the wired side of the guest gateway cannot get the portal name through the new gate filter.',
    prompt: 'A radio can have clear air and still be unable to look up a name. Which failure would also affect a client with a strong signal?',
    issue: 'The gate policy drops DNS before the private-address deny. The station radios also share spectrum.',
    inject(eng) {
      ios(eng, edge, 'ip access-list extended GATE-21', '10 permit udp any any eq bootps',
        '30 deny ip 10.42.30.0 0.0.0.255 10.42.0.0 0.0.255.255', '40 permit ip any any', 'exit',
        'interface g0/1.30', 'ip access-group GATE-21 in');
      eng.s.devices[kiosk].dnsCache = {};
    },
    probes: [[kiosk, 'nslookup portal.example.net', 'Test the portal name', 'The kiosk uses 10.42.10.10 for DNS. The guest filter must let the query reach that one internal service.'],
      [edge, 'show access-lists', 'Check policy order', 'GATE-21 denies the site at 30. The DNS exception belongs earlier, with a specific destination and port.']],
    fixes: [[edge, 'ip access-list extended GATE-21 · 20 permit udp 10.42.30.0 0.0.0.255 host 10.42.10.10 eq domain · end', 'Permit just the resolver']],
    check: 'Guest portal works with records still blocked', tests: [web(kiosk, portal)],
    why: 'Separate physical layer (L1) interference from an application layer (L7) lookup. The radio needs clear spectrum. DNS also needs a narrow exception before the filter denies access to the clinic.',
    win: 'The gates are taking fares. Both platforms are clear.',
  },
  {
    id: 'M22', title: 'BORROWED DESK', code: 'VLAN · ACCESS CONTROL', field: 'F28', n: 4, via: 'nurse',
    label: 'Watch · managed staff logins', objectives: ['2.2', '4.1', '4.3', '5.3'],
    brief: 'A nurse moved back after the remodel. Her desk picked up a guest address. The Watch also needs a shared jack checked with a staff laptop, an unknown device and no identity server.',
    prompt: 'A DHCP lease describes the network that answered. How would a valid lease on the wrong VLAN differ from a failed sign-in?',
    issue: 'The ward access port belongs to the guest network and the access policy at the satellite desk fails its identity tests.',
    fault: 'wrong-access-vlan',
    probes: [[nurse, 'ipconfig /all', 'Read the borrowed lease', '10.42.30.x is the guest range. This jack belongs on the clinic network.'],
      [dist, 'show vlan brief', 'Trace the nurse jack', 'Gi0/2 terminates the nurse desk. Assigning the right VLAN changes the broadcast domain.']],
    fixes: [[dist, 'interface g0/2 · switchport access vlan 10 · end', 'Restore the ward port'],
      [nurse, 'ipconfig /release · ipconfig /renew', 'Replace the guest lease']],
    check: 'Ward B retrieves records from the clinic network', tests: [web(nurse, records)],
    why: 'Moving a port does not automatically discard a remembered lease. Assign the proper network and ask for a new lease. Check the identity policy independently with authorized and unknown clients.',
    win: 'The desk has its charts. Enrollment stays separate.',
  },
  {
    id: 'M23', title: 'BLACK FRAMES', code: 'CAMERAS · POWER', field: 'F14', n: 6, via: 'cams',
    label: 'Central · powered sensor bank', objectives: ['1.2', '2.2', '2.4', '5.2'],
    brief: 'Fifty feeds went black together when the recorder rack was rewired. At Central the new sensor bank also loses power at startup. The two sets of cameras use different supplies.',
    prompt: 'The fifty cameras all have leases. Which single connection could stop all fifty streams? Which power limits control startup at Central?',
    issue: 'The recorder is isolated in the wrong VLAN. The separate station switch cannot power all assigned loads.',
    inject: eng => ios(eng, sw, 'interface g0/7', 'switchport access vlan 20'),
    probes: [[core, 'dhcp-lease-list', 'Check the camera leases', 'A whole fleet can get addresses and still fail to deliver video. Check the recorder’s connection next.'],
      [sw, 'show interfaces g0/7 switchport', 'Inspect the recorder port', 'CCTV-NVR is a clinic server at 10.42.10.30. Its access VLAN must match that segment.']],
    fixes: [[sw, 'interface g0/7 · switchport access vlan 10 · end', 'Reconnect the recorder']],
    check: 'All 50 original feeds reach CCTV-NVR', tests: [cameras],
    why: 'The recorder is a shared dependency. Its access port can fail the entire fleet even though all cameras have power and addresses. At Central the shared dependency is the switch power supply.',
    win: 'The wall is live again. The new sensors survived a cold start.',
  },
  {
    id: 'M24', title: 'PLEASE REPEAT', code: 'VOICE · QUEUES', field: 'F33', n: 5, via: 'voice',
    label: 'Dispatch · voice under load', objectives: ['1.2', '2.2', '3.2', '5.2', '5.4'],
    brief: 'Ambulance dispatch sounds robotic even before the big file copy. The phone’s access port was locked during testing. The regional scheduler still has to handle the afternoon traffic peak.',
    prompt: 'Does the loss begin before congestion? Compare the phone port counters with the queue report during a busy interval.',
    issue: 'A forced phone port causes a duplex mismatch. The upstream copy competes with voice and patient records.',
    fault: 'duplex', dice: 0.95,
    probes: [[dist, 'show interfaces g0/6', 'Read the phone port counters', 'Gi0/6 connects to a negotiating phone. A forced 100/full switch leaves that peer in half duplex. Errors persist in the counters after repair.']],
    fixes: [[dist, 'interface g0/6 · speed auto · duplex auto · end', 'Restore negotiation']],
    check: 'Dispatch line reaches MOS 4.0', tests: [phone],
    why: 'A priority queue can protect a call during contention. It cannot undo link errors already introduced by a duplex mismatch. This site marks calls with DSCP 32. The usual mark for voice is 46, called EF.',
    win: 'Dispatch hears every word. Images and charts are still moving.',
  },
  {
    id: 'M25', title: 'THE SILENT NEIGHBOR', code: 'OSPF · SD-WAN', field: 'F25', n: 3, via: 'branch-share',
    label: 'Branch · circuit failover', objectives: ['1.8', '2.1', '3.1', '5.4'],
    brief: 'The branch’s private circuit has carrier but routes disappeared after a hardening pass. The branch also needs a WAN policy that keeps voice and replication working after a circuit cut.',
    prompt: 'What does a silent OSPF interface still advertise? Why can a link pass a speed test and fail a phone call?',
    issue: 'EDGE-RTR stopped sending OSPF hellos on its transit interface. The WAN policy also misses the application targets.',
    fault: 'ospf-passive-wan',
    probes: [[edge, 'show ip ospf interface g0/3', 'Look for hello traffic', 'A passive interface suppresses hellos. This transit link needs an active adjacency to learn the remote network.']],
    fixes: [[edge, 'router ospf 1 · no passive-interface g0/3 · end', 'Let the routers exchange hellos']],
    wait: 'Allow up to 45 seconds for OSPF. Use show ip ospf neighbor to watch it reach FULL.',
    check: 'Branch share and return path are usable', tests: [branch],
    why: 'A passive setting can be sensible on a user LAN. A transit link needs neighbor discovery. After routes return, use measured application requirements to select the primary and backup paths.',
    win: 'The branch is exchanging routes. Its cut drill passed.',
  },
  {
    id: 'M26', title: 'THE NIGHTLY EXPORT', code: 'IPv6 · CLOUD EGRESS', field: 'F21', n: 2, via: 'backup',
    label: 'Data Quay · export worker', objectives: ['1.3', '1.8', '2.1', '3.4'],
    brief: 'After a restart the clinic cannot upload its IPv6 backup. At Data Quay the export worker also needs to reach the update vendor over IPv4 without a public address of its own.',
    prompt: 'How does a host discover its IPv6 router? Which public source will the vendor see from a private cloud worker?',
    issue: 'A hardening change suppressed every clinic router advertisement. The cloud worker also has an invalid egress plan.',
    fault: 'ra-suppressed',
    probes: [[core, 'ip -6 route', 'Check the upload route', 'An IPv4 gateway cannot carry this IPv6-only upload. The server needs the router’s advertisement.'],
      [edge, 'show running-config interface g0/1.10', 'Read the clinic IPv6 settings', 'Suppressing every advertisement prevents even a new host from learning the default router.']],
    fixes: [[edge, 'interface g0/1.10 · no ipv6 nd ra suppress · end', 'Resume advertisements']],
    wait: 'Wait for the router advertisement and the host address check. Inspect ip -6 route on CORE-SRV.',
    check: 'Clinic IPv6 backup and internet checks pass', tests: [backup],
    why: 'Trace the address family that failed. IPv6 default-router discovery and IPv4 public translation solve different parts of this export.',
    win: 'The upload is moving. The worker stays private.',
  },
  {
    id: 'M27', title: 'ALL QUIET ON THE BOARD', code: 'MONITORING · RETURN ROUTE', field: 'F31', n: 5, via: 'branch',
    label: 'Data Quay · branch telemetry', objectives: ['1.4', '2.1', '3.2', '5.5'],
    brief: 'The branch reports timeouts even though the monitoring board is quiet. Someone cleaned up the OSPF network list. The new management agent also has a different interface index.',
    prompt: 'A healthy routing neighbor can omit a network. Which route must the branch know to reply? Does a quiet graph prove the link is idle?',
    issue: 'The clinic network is missing from OSPF. Monitoring is blind to the busy uplink and its notifications.',
    fault: 'ospf-network-gap',
    probes: [[edge, 'show ip ospf neighbor', 'Check adjacency first', 'A FULL neighbor proves communication on the WAN. It does not prove that the clinic network was included.'],
      [edge, 'show running-config', 'Find the missing network', 'Compare the OSPF network statements with the 10.42.10.0/24 clinic segment. The wildcard for that /24 is 0.0.0.255.']],
    fixes: [[edge, 'router ospf 1 · network 10.42.10.0 0.0.0.255 area 0 · end', 'Include the clinic network']],
    wait: 'Allow the updated route to propagate before testing.',
    check: 'Branch reaches clinic records and replies to dispatch', tests: [branch],
    why: 'Adjacency and route exchange are different checks. Confirm reachability in both directions, then compare the new counter index with a known busy interval.',
    win: 'Records are back at the branch. The right counter is moving.',
  },
  {
    id: 'M28', title: 'A NARROW EXCEPTION', code: 'IPv6 · CLOUD POLICY', field: 'F24', n: 7, via: 'backup',
    label: 'Clinic · private portal', objectives: ['1.3', '1.4', '1.8', '4.3', '5.3'],
    brief: 'A security review closed inbound IPv6 sessions to our servers. Keep that protection. Recover the IPv6 backup and the clinic’s cloud portal, where clients see connections time out.',
    prompt: 'What IPv6 traffic is necessary before a router can even deliver a frame? Which port becomes the destination on a returning TCP packet?',
    issue: 'The edge filter blocks IPv6 neighbor discovery. The cloud also lacks a working, least-scope return policy.',
    fault: 'ipv6-acl-nd',
    probes: [[edge, 'show ipv6 access-list', 'Find the control traffic deny', 'WAN6-IN ends with an explicit deny. Neighbor solicitation and advertisement must be allowed before it. Keep unsolicited web and management sessions blocked.']],
    fixes: [[edge, 'ipv6 access-list WAN6-IN · sequence 45 permit icmp any any nd-na · sequence 46 permit icmp any any nd-ns · end', 'Allow neighbor discovery']],
    check: 'IPv6 backup works and outside sessions stay blocked', tests: [backup],
    why: 'IPv6 uses ICMPv6 to find the next hop. Preserve discovery while filtering unwanted inbound connections. A stateless cloud list also needs an explicit return rule.',
    win: 'Backups and patient visits are through. The protected ports stayed closed.',
  },
  {
    id: 'M29', title: 'THE LAST VISITOR', code: 'FAILOVER · HOST ROUTE', field: 'F38', n: 4, via: 'guest',
    label: 'Central · booking standby', objectives: ['2.1', '3.3', '3.4', '5.3'],
    brief: 'Central is moving bookings onto its standby site. A rehearsal left a host route to the public portal through a retired test box. Restore the portal and prove that even the last cached client can make the cutover.',
    prompt: 'What wins over a perfectly good default route for a single destination? Can a new TTL shorten a previously cached answer?',
    issue: 'A /32 overrides the working default path. A slow standby plan also leaves clients using the old address.',
    inject: eng => ios(eng, edge, 'ip route 203.0.113.80 255.255.255.255 10.42.10.254'),
    probes: [[edge, 'show ip route 203.0.113.80', 'Find the winning route', 'A route matching all 32 address bits overrides the default. Its next hop .254 is the retired test box.']],
    fixes: [[edge, 'no ip route 203.0.113.80 255.255.255.255 10.42.10.254 · end', 'Remove the test override']],
    check: 'Guest kiosk reaches the public portal', tests: [web(kiosk, portal)],
    why: 'A more specific route and a cached DNS answer can each keep a single destination broken. Check the client’s address choice and the router’s forwarding decision separately.',
    win: 'Visitors are booking again. The last cache met the deadline.',
  },
  {
    id: 'M30', title: 'THE RELIEF CREW', code: 'RECOVERY · MULTIPLE SITES', field: 'F36', n: 5, via: 'branch',
    label: 'Branch · disaster exercise', objectives: ['1.6', '2.1', '2.2', '3.3', '5.1'],
    brief: 'Your relief crew is waiting across the river. Two maintenance teams touched different equipment. The branch lost its route and the staff laptop lost its link. Restore both, then prove that the branch recovery plan can survive the next outage.',
    prompt: 'Which symptoms share a path? Separate a local link failure from a lost routing adjacency and compare the two recovery targets.',
    issue: 'The WAN endpoints disagree on the OSPF area. The staff jack is administratively down. The standby plan still needs a timed restore.',
    inject(eng) {
      ios(eng, edge, 'router ospf 1', 'no network 172.16.42.0 0.0.0.3 area 0', 'network 172.16.42.0 0.0.0.3 area 1');
      ios(eng, dist, 'interface g0/3', 'shutdown');
      eng.advance(12);
    },
    probes: [[edge, 'show ip ospf interface g0/3', 'Compare the shared area', 'The branch WAN is in area 0. Both ends of the shared /30 must belong to that area.'],
      [dist, 'show interfaces status', 'Trace the local failure', 'A lost OSPF route to another site cannot explain a disabled local port. STAFF-LAPTOP is on Gi0/3.']],
    fixes: [[edge, 'router ospf 1 · no network 172.16.42.0 0.0.0.3 area 1 · network 172.16.42.0 0.0.0.3 area 0 · end', 'Match the branch area'],
      [dist, 'interface g0/3 · no shutdown · end', 'Reopen the staff jack']],
    wait: 'Allow up to 45 seconds for OSPF and the laptop lease to recover.',
    check: 'Branch and staff both reach clinic records', tests: [branch, web(staff, records)],
    why: 'Solve unrelated failures independently, then verify the complete service. A working network today still needs a tested plan for restoring data and service after a disaster.',
    win: 'The branch has its charts. The relief crew has the recovery results. The lobby is calling.',
  },
];

// Every dependency is evaluated on the live installation. An alternative
// repair is fine if all required paths, protections and field checks survive.
export function responseMission(ticket) {
  const { id, title, code, brief, probes, fixes, tests, issue, why, win, via } = ticket;
  const spec = fieldMission(ticket.field), job = spec.make(ticket.n);
  const action = fixes.map(([dev, lines]) => dev + ' — ' + lines).join('. ');
  const example = job.fields.map(f => f.label + ' ' + display(f, f.ref)).join(' · ');
  const extra = { M21: ['isolation'], M26: ['ipv6'], M27: ['branch-share'], M28: ['inbound6'], M30: ['staff', 'branch-share'] }[id] || [];
  return {
    id, title, code, brief, station: 'map', act: 4, radioStart: brief, radioWin: win, response: ticket,
    objectives: [...new Set([...ticket.objectives, '5.1'])],
    task: ticket.check + '. Use M → Remote site for the ' + spec.tool.toLowerCase() + '. Deploy the plan there. Verify both ends after all repairs.',
    setup(eng) {
      disconnectSite(eng);
      eng.evaluateFlows({ record: false });
      const baseline = eng.s.flows.filter(f => eng.s.flowState[f.id]?.ok).map(f => f.id);
      if (ticket.fault) fault(ticket.fault).inject(eng, () => ticket.dice ?? 0);
      else ticket.inject(eng);
      connectSite(eng, ticket);
      eng.s.remote.baseline = baseline;
      eng.evaluateFlows({ record: false });
    },
    goals: [
      { label: ticket.check, check: eng => {
        eng.evaluateFlows({ record: false });
        return [via, ...extra].every(k => eng.s.flowState[k]?.ok && !eng.s.flowState[k].degraded);
      } },
      { label: ticket.label + ' · all site checks pass', check: eng => eng.s.flows.find(f => f.id === 'remote')?.service?.ok },
    ],
    constraints: [{ label: 'Preserve the working district services', check: eng => eng.s.remote.baseline.every(k => eng.s.flowState[k]?.ok) }],
    evidence: [
      { label: 'M → Remote site → Test site', match: e => e.type === 'site-test' && e.order === id && e.ok },
      ...tests.map(t => ({ label: t.action || t.dev + ' — ' + t.line, match: t.match })),
    ],
    hints: [
      probes[0][2] + ' on ' + probes[0][0] + ' with ' + probes[0][1] + '. The remote instrument is at the service wall or M → Remote site.',
      probes.at(-1)[3] + ' ' + spec.takeaway, [action + '.', ticket.wait, 'Remote site · ' + ticket.label + ' · ' + example].filter(Boolean).join(' '),
    ],
    debrief: { failure: issue, evidence: probes.map(p => p[3]).join(' '), fix: action + '. ' + spec.takeaway, why,
      real: probes.map(([dev, line]) => dev + ' — ' + line), pitfalls: ['Testing the local path alone leaves the remote site unverified. ' + (job.lesson || spec.lesson)] },
    reference(eng) {
      for (const [dev, lines] of fixes) {
        const init = eng.s.devices[dev].os === 'ios' ? ['enable', 'configure terminal'] : [];
        cli(eng)(dev, ...init, ...lines.split(' · '));
      }
      eng.advance(ticket.wait ? 55 : 3);
      commissionSite(eng);
    },
  };
}
