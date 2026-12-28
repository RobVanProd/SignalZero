// The night-shift campaign. Every goal is a behavioural check against the engine (does the traffic
// actually flow / is it actually blocked?), never a check of one specific config line, so any correct
// fix passes and a "fix" that breaks something else fails the constraints.
import { saveAllConfigs } from '../cli/ios-show.js';
import { Engine as DistrictEngine } from '../engine/engine.js';
import { parseIp as ip, inSubnet, fmtIp, networkOf } from '../engine/ipv4.js';
import { hostAddr, l3Ifaces, lookup } from '../engine/routing.js';
import { httpRequest, resolveName, dhcpDryRun, dhcpClient, applyDhcpResult } from '../engine/services.js';
import { device, addPort, link } from '../engine/model.js';
import { buildDistrict as standardDistrict, net, patchConnect, dhcpdConf, zoneFile, bnet, routerIds, BRANCH } from './district.js';
import { RESPONSES, responseMission } from './response.js';
import { POWER_LIGHT, plantMission } from './power-light.js';
import { LOGBOOK, operationsMission } from './logbook.js';
import { FIRST_TRAIN, cloudMission } from './first-train.js';
import { PLATFORM_VOICES, announcementMission } from './platform-voices.js';
import { MORNING_MARKET, marketMission } from './market.js';
import { BADGES, badgeMission } from './badges.js';
import { AIRWAVES, wirelessMission } from './airwaves.js';
import { DISTANCE, distanceMission } from './long-distance.js';
import { HANDOVER } from './handover.js';
import { cli, FAULTS } from './faults.js';
export { cli };
import { saveFile } from '../cli/index.js';
// ---- ipv6 (Act II)
import { parseIp6, inPrefix6 } from '../engine/ipv6.js';
import { hostAddr6 } from '../engine/net6.js';
import { net6, WAN6, INET6, BACKUP6_NAME } from './district.js';
import { neighborState, ospfIfaces, newOspfProcess, sortNetworks } from '../engine/ospf.js'; // ---- ospf (Act II)
import { LAB_LOGIN } from '../cli/ssh.js';

const A = (eng, role, host) => ip(net(eng.s.params, role, host));
const V = (eng, role) => eng.s.params.vlans[role];

export function httpOk(eng, from, url) {
  const d = eng.s.devices[from];
  if (!d || d.powered === false) return false;
  return !!httpRequest(eng, d, url, { noCache: true, record: false }).ok;
}

export function reaches(eng, from, dst, proto = 'icmp', port) {
  const r = eng.probe({ from, dst, proto, dport: port });
  if (r.status !== 'ok') return false;
  if (proto === 'tcp') return r.kind === 'syn-ack';
  if (proto === 'udp') return r.kind === 'udp-reply';
  return r.kind === 'reply';
}

/**
 * What a guest must not get through to. Several doors, as an auditor would try them: a filter that closes only the ports
 * a ticket happens to name leaves the rest of the house open. DNS and DHCP on CORE-SRV are not among them, they may stay.
 */
const guestDoors = eng => [
  { name: 'clinic records, port 443', dst: A(eng, 'clinic', 20), proto: 'tcp', port: 443 },
  { name: 'clinic records, port 80', dst: A(eng, 'clinic', 20), proto: 'tcp', port: 80 },
  { name: 'SSH on CORE-SRV', dst: A(eng, 'clinic', 10), proto: 'tcp', port: 22 },
  { name: 'the video recorder', dst: A(eng, 'clinic', 30), proto: 'tcp', port: 554 },
  { name: 'CLINIC-APP answers a ping', dst: A(eng, 'clinic', 20), proto: 'icmp' },
  { name: 'the staff network', dst: A(eng, 'staff', 100), proto: 'icmp' },
  { name: 'the door controller', dst: A(eng, 'cams', 70), proto: 'tcp', port: 22 },
];
const recordsShut = eng => !guestDoors(eng).slice(0, 2).some(q => eng.getsThrough('GUEST-KIOSK', q));
const houseShut = eng => !guestDoors(eng).some(q => eng.getsThrough('GUEST-KIOSK', q));

export function leaseIn(eng, hostId, role) {
  const d = eng.s.devices[hostId];
  if (!d?.lease || d.lease.serverDev !== 'CORE-SRV') return false;
  return inSubnet(d.lease.addr, A(eng, role, 0), 24) && eng.portUp(d.id, d.nic);
}

export function flowDefs(eng) {
  return {
    clinic: { id: 'clinic', label: 'Dispatch → clinic records', from: 'DISPATCH-01', kind: 'http', url: 'https://clinic.ops.example/health', district: 'clinic' },
    // ---- ipv6 (Act II): from M11 on, the backup job uploads to the vendor's IPv6-only endpoint
    backup: eng.s.backup6
      ? { id: 'backup', label: 'Records → offsite backup (IPv6)', from: 'CORE-SRV', kind: 'http', url: `https://${BACKUP6_NAME}/health`, district: 'data' }
      : { id: 'backup', label: 'Records → offsite backup', from: 'CORE-SRV', kind: 'http', url: 'https://backup.example.net/health', district: 'data' },
    ipv6: { id: 'ipv6', label: 'Dispatch → internet over IPv6', from: 'DISPATCH-01', kind: 'probe', dst: parseIp6(INET6.PORTAL), proto: 'tcp', port: 443, district: 'data' },
    guest: { id: 'guest', label: 'Guest Wi-Fi → internet', from: 'GUEST-KIOSK', kind: 'http', url: 'https://portal.example.net/', district: 'public' },
    isolation: { id: 'isolation', label: 'Guest ✕ internal systems', from: 'GUEST-KIOSK', kind: 'probe', expect: 'blocked', doors: guestDoors(eng), district: 'security' },
    nurse: { id: 'nurse', label: 'Ward B → clinic records', from: 'NURSE-STATION', kind: 'http', url: 'https://clinic.ops.example/health', district: 'ward' },
    staff: { id: 'staff', label: 'Staff laptops → records', from: 'STAFF-LAPTOP', kind: 'http', url: 'https://clinic.ops.example/health', district: 'ward' },
    cams: { id: 'cams', label: 'Cameras → video recorder', from: 'CAMERAS', kind: 'fleet', dst: A(eng, 'clinic', 30), proto: 'tcp', port: 554, district: 'security' },
    voice: { id: 'voice', label: 'Dispatch voice line', from: 'VOIP-PHONE', kind: 'voice', dst: ip('203.0.113.50'), port: 5060, district: 'voice' },
    // ---- ospf (Act II): the branch clinic over the private WAN
    branch: { id: 'branch', label: 'Branch clinic → clinic records', from: 'BRANCH-PC', kind: 'http', url: 'https://clinic.ops.example/health', district: 'branch' },
    'branch-share': { id: 'branch-share', label: 'Dispatch → branch file share', from: 'DISPATCH-01', kind: 'probe', dst: ip(bnet(eng.s.params, 50)), proto: 'tcp', port: 445, district: 'branch' },
  };
}

export function enableFlows(eng, ids) {
  const defs = flowDefs(eng);
  for (const id of ids) if (!eng.s.flows.some(f => f.id === id)) eng.s.flows.push(defs[id]);
  eng.evaluateFlows();
}

/** A saved shift carries its flows as they were defined when it was saved. It goes on with today's definitions. */
export function refreshFlows(eng) {
  const defs = flowDefs(eng);
  eng.s.flows = eng.s.flows.map(f => defs[f.id] || f);
}

function powerOn(eng, ids) {
  for (const id of ids) eng.s.devices[id].powered = true;
  eng.mutated(`power on ${ids.join(', ')}`, 'incident');
}

const clinic = 'https://clinic.ops.example/health';
const portal = 'https://portal.example.net/';
const inside = e => ['DISPATCH-01','CORE-SRV','NURSE-STATION','STAFF-LAPTOP','CLINIC-APP'].includes(e.host);
const fetched = (e,url) => e.type==='http' && !e.insecure && e.status===200 &&
  (e.url===url || (url===portal && e.url===portal.slice(0,-1)));
const blocked = e => e.ip===ip('10.42.10.20') && !e.ok &&
  (e.type==='ping' || (e.type==='http' && e.stage==='connect' && e.code===28 && (e.url===clinic || /^https:\/\/10\.42\.10\.20(\/|$)/.test(e.url))));

function handoverMission(ticket) {
  const { id, title, code, station, brief, radioWin, probes, checks, why, pitfall } = ticket;
  const faults = ticket.faults.map(name => FAULTS.find(f => f.id === name));
  const repairs = [ticket.repair, ticket.second].filter(Boolean);
  const fix = repairs.map(([dev, lines]) => dev + ' — ' + lines).join('. ') + (ticket.edit ? '. ' + ticket.edit : '');
  const task = 'Restore and verify ' + checks.map(([dev, url]) => url + ' from ' + dev).join(' and ') + '. Keep existing services running.';
  return {
    id, title, code, station, brief, radioWin, task, act: 3,
    objectives: [...new Set([...faults.flatMap(f => f.objectives), '5.1'])],
    radioStart: brief,
    setup(eng) {
      eng.evaluateFlows({ record: false });
      (eng.s.flowBaseline ||= {})[id] = eng.s.flows.filter(f => eng.s.flowState[f.id]?.ok).map(f => f.id);
      // Replace even a link-local default chosen in M11 during the maintenance window.
      if (id === 'M19') {
        const edge = eng.s.devices['EDGE-RTR'];
        edge.routes6 = edge.routes6.filter(r => r.len !== 0);
      }
      for (const f of faults) f.inject(eng);
    },
    goals: checks.map(([host, url]) => ({ label: host + ' reaches ' + url, check: eng => httpOk(eng, host, url) })),
    constraints: [{ label: 'Restore every previously working district service', check: eng => {
      eng.evaluateFlows({ record: false });
      return eng.s.flowBaseline[id].every(key => eng.s.flowState[key]?.ok);
    } }],
    evidence: checks.map(([host, url]) => ({
      label: host + ' — curl ' + url + ' (200)',
      match: ev => ev.host === host && fetched(ev,url) && (id !== 'M19' || ev.family === 6),
    })),
    hints: [probes[0][2] + ' on ' + probes[0][0] + ' with ' + probes[0][1], probes.at(-1)[3], fix],
    debrief: {
      failure: faults.map(f => f.title).join(' + '), evidence: probes.map(p => p[3]).join(' '), fix, why,
      real: probes.map(([dev, line]) => dev + ' — ' + line), pitfalls: [pitfall],
    },
    reference(eng) { for (const f of faults) f.fix(eng); },
  };
}

export const MISSIONS = [
  // ------------------------------------------------------------------------------------------ ACT 0
  {
    id: 'M01', act: 0, code: 'LAYER 1 · CABLING', title: 'THE BROKEN LINK',
    objectives: ['1.5', '2.4', '5.2', '5.5', '5.1'],
    station: 'patch',
    brief: 'Night shift, 02:17. The day tech left a note on Rack C: "tidied the patch cords". Since then, nothing in the clinic can reach the gateway.',
    task: 'Find the missing physical link between EDGE-RTR and ACCESS-SW, restore it, and confirm on a device that the interface came up.',
    radioStart: 'Operator, the whole clinic floor lost the gateway at 01:50. Start at the access switch and work outward.',
    radioWin: 'Uplink is up. Dispatch still has no usable address, though. Check the DHCP service.',
    payoff: { view: 'room', title: 'The floor has its uplink back' },
    goals: [{ label: 'EDGE-RTR Gi0/1 has link to ACCESS-SW Gi0/1', check: eng => { const p = eng.peerOf('EDGE-RTR', 'Gi0/1'); return !!p && p.dev === 'ACCESS-SW' && p.port === 'Gi0/1' && eng.portUp('EDGE-RTR', 'Gi0/1'); } }],
    evidence: [{ label: 'Confirm Gi0/1 is up on ACCESS-SW or EDGE-RTR (show interfaces g0/1)', match: ev => ev.type === 'command' && ev.linksUp?.includes('Gi0/1') && ['ACCESS-SW', 'EDGE-RTR'].includes(ev.host) }],
    hints: [
      'Everything that needs the router crosses ACCESS-SW Gi0/1. At the switch console: "enable", then "show interfaces status". Which port has no link?',
      'Gi0/1 is "notconnect". Test the cable from the switch: "test cable-diagnostics tdr interface g0/1", then "show cable-diagnostics tdr interface g0/1". All four pairs "Open" at about 2 m means the copper ends ~2 m away, at the patch panel: the run inside the rack is fine, nothing continues from the front of the panel.',
      'The cable is not broken: "Open" on all four pairs at ~2 m is the end of the permanent cable at the patch panel, with nothing plugged into the front — the patch cord is missing. Close the console (Esc). Open the patch panel in Rack C. In the room, press M → Quick travel → Patch panel, then E. Click P01 "EDGE-RTR Gi0/1 · LAN", then P04 "ACCESS-SW Gi0/1 · uplink". P03 and P06 are console ports: same jack, no Ethernet. Then run "show interfaces status" again on ACCESS-SW.',
    ],
    debrief: {
      failure: 'The router-to-switch patch cord was missing at the patch panel, so every VLAN lost its gateway at once.',
      evidence: 'ACCESS-SW Gi0/1 "notconnect"; TDR showed all pairs open ~2 m away, i.e. at the panel. Hosts on the same switch could still reach each other.',
      fix: 'Patch EDGE-RTR Gi0/1 to ACCESS-SW Gi0/1, then confirm "connected" / "up up" on a device.',
      why: 'Layer 1 has to be right before anything above it can work. A link light proves electrical link only, not addressing, routing or services.',
      real: ['Cisco: show interfaces status · show ip interface brief · show cdp neighbors · test cable-diagnostics tdr', 'Field: cable tester / tone & probe, follow the labels, check both ends'],
      pitfalls: ['Plugging Ethernet into a console port: same connector, no link.', 'Trunk ports run spanning tree: a new switch-to-switch or router link takes ~30 s (listening + learning) before it forwards with classic PVST+.'],
    },
    reference(eng) { patchConnect(eng, 'P01', 'P04'); eng.advance(31); },
  },
  {
    id: 'M02', act: 0, code: 'NETWORK SERVICES · DHCP', title: 'NO ONE HAS AN ADDRESS',
    objectives: ['3.4', '5.3', '5.5', '1.4', '1.7'],
    station: 'client',
    brief: 'The uplink is back but DISPATCH-01 still cannot reach anything beyond its own cable.',
    task: 'Work out why the dispatch PC has no usable address, repair the DHCP service, and get the PC a real lease.',
    radioStart: 'Dispatch says their screen shows "No Internet". Start at the PC itself.',
    radioWin: 'Dispatch has an address. But the clinic records app opens a "decommissioned" page. Something is sending them to the wrong place.',
    payoff: { view: 'desk', title: 'Dispatch has an address' },
    goals: [
      { label: 'DISPATCH-01 holds a lease from CORE-SRV in the clinic subnet', check: eng => leaseIn(eng, 'DISPATCH-01', 'clinic') },
      // a scope that lost its options on the way would pass here and stop the next incidents for no visible reason
      { label: 'The lease names the clinic gateway and our DNS server', check: eng => { const l = eng.s.devices['DISPATCH-01'].lease; return l?.gw === A(eng, 'clinic', 1) && l.dns?.[0] === A(eng, 'clinic', 10); } },
    ],
    evidence: [{ label: 'Confirm the lease on DISPATCH-01 (ipconfig)', match: ev => (ev.type === 'dhcp' && ev.host === 'DISPATCH-01' && ev.ok) || (ev.type === 'command' && ev.host === 'DISPATCH-01' && /^ipconfig(?:\s+\/all)?$/i.test(ev.line)) }],
    hints: [
      'At DISPATCH-01 run "ipconfig /all". An "Autoconfiguration IPv4 Address" in 169.254.0.0/16 (APIPA) means the PC asked for DHCP and nobody answered.',
      'The DHCP server is CORE-SRV. Check it: "systemctl status isc-dhcp-server", and read why it stopped: "journalctl -u isc-dhcp-server". Logs usually name the exact file and line. With several errors, fix the first one and test again: the others are often its fallout.',
      'Open the file with "nano /etc/dhcp/dhcpd.conf". A parser reports where it noticed the error, which for a missing ";" is the next token: the log names line 14 (a "}"), so the statement missing its ";" ends on line 13. Fix it, save, test with "dhcpd -t -cf /etc/dhcp/dhcpd.conf", then "systemctl start isc-dhcp-server" and "ipconfig /renew" on DISPATCH-01.',
    ],
    debrief: {
      failure: 'isc-dhcp-server had crashed on a config syntax error (missing semicolon), so DISCOVER broadcasts went unanswered and Windows fell back to APIPA.',
      evidence: '169.254.x.x address with no gateway; "systemctl status" = failed; journal: first error "dhcpd.conf line 14: semicolon expected.", at the "}" that follows the unterminated "option routers" on line 13. The later errors disappear with it.',
      fix: 'Correct the config, validate it with dhcpd -t before restarting, start the service, renew the client.',
      why: 'DHCP is DORA: Discover (broadcast) → Offer → Request → Ack. No Offer means no lease; the client self-assigns a link-local address that cannot leave the subnet.',
      real: ['Windows: ipconfig /all · ipconfig /release · ipconfig /renew', 'Linux: systemctl status · journalctl -u · dhcpd -t -cf <file>', 'Ports: client UDP 68, server UDP 67'],
      pitfalls: ['Restarting a service without testing the config first: it just fails again.', 'Editing only the line the error names: parsers report where they noticed the problem, often the line after the real mistake.', 'APIPA clients retry on their own every few minutes; renew to test now.'],
    },
    reference(eng) {
      saveFile(eng, 'CORE-SRV', '/etc/dhcp/dhcpd.conf', dhcpdConf(eng.s.params));
      const run = cli(eng);
      run('CORE-SRV', 'systemctl start isc-dhcp-server');
      run('DISPATCH-01', 'ipconfig /renew');
    },
  },
  {
    id: 'M03', act: 0, code: 'NETWORK SERVICES · DNS', title: 'THE WRONG DESTINATION',
    objectives: ['3.4', '5.3', '5.5', '1.4', '3.1'],
    station: 'client',
    brief: 'Dispatch can reach things now, but clinic.ops.example opens a "server decommissioned" page. The clinic app was migrated to a new server two weeks ago.',
    task: 'Find out where the clinic name really points, correct it at the source, and prove the HTTPS service answers from dispatch.',
    radioStart: 'Records team swears the new server is healthy. Check what the name resolves to versus the inventory.',
    radioWin: 'Clinic records are loading. Next: the offsite backup has failed every night this week.',
    goals: [
      { label: 'DNS answers clinic.ops.example with the address of CLINIC-APP', check: eng => { const r = resolveName(eng, eng.s.devices['DISPATCH-01'], 'clinic.ops.example', { record: false }); return r.ok && r.addrs.every(a => a === A(eng, 'clinic', 20)); } },
      // as the PC sees it: with an old answer in its DNS cache it still opens the wrong server
      { label: 'HTTPS health check from DISPATCH-01 succeeds', check: eng => !!httpRequest(eng, eng.s.devices['DISPATCH-01'], 'https://clinic.ops.example/health', { record: false }).ok },
    ],
    evidence: [{ label: 'Prove it from DISPATCH-01: curl https://clinic.ops.example/health returns 200', match: ev => ev.host === 'DISPATCH-01' && fetched(ev,clinic) }],
    hints: [
      'Compare two facts at DISPATCH-01: "nslookup clinic.ops.example" (what DNS says) and the IPAM sheet on the network map (where CLINIC-APP really lives). Ping succeeding only proves something answers.',
      'The A record points at CLINIC-OLD, which is still powered and serving a 503. The zone file is on CORE-SRV: "cat /etc/bind/db.ops.example".',
      'Edit it with nano: point "clinic" at the CLINIC-APP address and bump the serial. Check with "named-checkzone ops.example /etc/bind/db.ops.example", apply with "rndc reload". DISPATCH-01 may still cache the old answer: "ipconfig /displaydns", "ipconfig /flushdns", then curl again.',
    ],
    debrief: {
      failure: 'A stale DNS A record still pointed clinic.ops.example at the decommissioned server, which was alive and answering with HTTP 503.',
      evidence: 'Ping by name succeeded (wrong host is up). nslookup returned .99, the IPAM sheet says CLINIC-APP is .20. curl showed the 503 body.',
      fix: 'Correct the A record in the authoritative zone, reload BIND, flush the client resolver cache, verify with an application-level test.',
      why: 'ping proves ICMP reachability of whatever the name resolves to, not that it is the right host or that the app works. Clients cache answers for the record TTL (300 s here); nslookup bypasses the Windows cache, ping and curl do not.',
      real: ['Windows: nslookup · ipconfig /displaydns · ipconfig /flushdns · curl -v', 'BIND: named-checkzone · rndc reload · bump the SOA serial so secondaries transfer'],
      pitfalls: ['Editing the zone but forgetting rndc reload.', 'Fixing DNS but testing from a client with a cached stale answer.', 'Treating "ping works" as "service works".'],
    },
    reference(eng) {
      saveFile(eng, 'CORE-SRV', '/etc/bind/db.ops.example', zoneFile(eng.s.params, net(eng.s.params, 'clinic', 20), 2026101402));
      const run = cli(eng);
      run('CORE-SRV', 'rndc reload');
      run('DISPATCH-01', 'ipconfig /flushdns');
    },
  },
  {
    id: 'M04', act: 0, code: 'ROUTING · WAN', title: 'THE LAST HOP',
    objectives: ['2.1', '5.3', '5.5', '1.7'],
    station: 'router',
    brief: 'Offsite backups have failed for six nights. Nothing past EDGE-RTR answers, and external names do not resolve either.',
    task: 'Trace the path toward the backup service, find where it ends, repair routing, and verify the backup API over HTTPS.',
    radioStart: 'Backup vendor says their side is green. Trace the path from inside our network.',
    radioWin: 'Backups are uploading again. Security now reports a guest device poking at clinic systems. The lobby Wi-Fi.',
    goals: [
      { label: 'EDGE-RTR has a usable default route', check: eng => eng.routes('EDGE-RTR').table.some(r => r.len === 0) },
      { label: 'DISPATCH-01 reaches https://backup.example.net', check: eng => httpOk(eng, 'DISPATCH-01', 'https://backup.example.net/health') },
    ],
    evidence: [{ label: 'Prove the backup API answers: curl https://backup.example.net/health (200) from an inside host', match: ev => inside(ev) && fetched(ev,'https://backup.example.net/health') }],
    hints: [
      'At DISPATCH-01: "tracert 203.0.113.20". Which device reports the failure, and what does it say?',
      'EDGE-RTR replies "Destination host unreachable": it has no route out. On EDGE-RTR, compare "show ip route" (Gateway of last resort?) with "show running-config | include ip route" and the WAN subnet in "show ip interface brief". Is the configured next hop on any connected network?',
      'The provider end of the /30 is 198.51.100.1. In config mode: "no ip route 0.0.0.0 0.0.0.0 198.51.100.5", then "ip route 0.0.0.0 0.0.0.0 198.51.100.1". Verify with "curl https://backup.example.net/health" at DISPATCH-01.',
    ],
    debrief: {
      failure: 'The default route pointed at 198.51.100.5, a typo outside the 198.51.100.0/30 WAN subnet. IOS accepted the command but could not install the route, so there was no gateway of last resort.',
      evidence: 'tracert listed EDGE-RTR (10.42.10.1) at hop 1, then hop 2 "10.42.10.1 reports: Destination host unreachable.": the gateway itself had no route onward. "show ip route": "Gateway of last resort is not set" while running-config showed the route.',
      fix: 'Replace the static default route with the provider next hop 198.51.100.1 and verify end to end at the application.',
      why: 'A static route is only installed if its next hop is reachable via a connected (or recursively resolved) route. Configured ≠ installed: always check the routing table, not just the config.',
      real: ['Cisco: show ip route · show running-config | include ip route · traceroute', 'Windows: tracert · pathping', 'PAT translated inside addresses to 198.51.100.2 on the way out (show ip nat translations).'],
      pitfalls: ['A /30 has only two usable addresses: .1 and .2.', 'Fixing routing and testing only with ping. The goal is the HTTPS service.'],
    },
    reference(eng) {
      cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'no ip route 0.0.0.0 0.0.0.0 198.51.100.5', 'ip route 0.0.0.0 0.0.0.0 198.51.100.1', 'end');
    },
  },
  {
    id: 'M05', act: 0, code: 'SWITCHING · SECURITY', title: 'UNINVITED GUEST',
    objectives: ['2.2', '4.1', '4.3', '1.4', '5.3'],
    station: 'switch',
    brief: 'The lobby guest kiosk can open clinic records. Guests and patient data are sharing a network.',
    task: 'Put guests in their own segment, stop them from reaching internal systems, keep their internet working, and prove both from the guest kiosk.',
    radioStart: 'Compliance is on the phone. Guests must not reach anything internal, but the lobby still needs internet.',
    radioWin: 'Guest isolation confirmed and the lobby is online. Facilities is connecting Sector B tonight. Watch the floor.',
    setup(eng) {
      enableFlows(eng, ['guest', 'isolation']);
      const k = eng.s.devices['GUEST-KIOSK'];
      const res = dhcpClient(eng, k, { mode: 'reboot' });
      applyDhcpResult(eng, k, res);
      eng.mutated('guest kiosk reboot', 'incident');
    },
    goals: [
      { label: 'GUEST-KIOSK has a lease in the guest subnet', check: eng => leaseIn(eng, 'GUEST-KIOSK', 'guest') },
      { label: 'Guest cannot open clinic records, with or without encryption', check: recordsShut },
      { label: 'Guest reaches nothing else internal (DNS and DHCP on CORE-SRV may stay open)', check: houseShut },
      { label: 'Guest still reaches https://portal.example.net', check: eng => httpOk(eng, 'GUEST-KIOSK', 'https://portal.example.net/') },
    ],
    constraints: [
      { label: 'Dispatch still reaches clinic records', check: eng => httpOk(eng, 'DISPATCH-01', 'https://clinic.ops.example/health') },
      { label: 'Backups still reach the offsite API', check: eng => httpOk(eng, 'CORE-SRV', 'https://backup.example.net/health') },
    ],
    evidence: [
      { label: 'From GUEST-KIOSK, show the clinic is now blocked (curl or ping fails)', match: ev => ev.host === 'GUEST-KIOSK' && blocked(ev) },
      { label: 'From GUEST-KIOSK, show the internet still works (curl https://portal.example.net)', match: ev => ev.host === 'GUEST-KIOSK' && fetched(ev,portal) },
    ],
    hints: [
      'Prove the exposure first. At GUEST-KIOSK: "ipconfig /all" and "curl https://clinic.ops.example/health". Which subnet did the guest get?',
      'On ACCESS-SW, "show vlan brief": the guest AP port Gi0/6 sits in the clinic VLAN. Move it ("interface g0/6", "switchport access vlan 30"). The kiosk is on Wi-Fi, so it sees no link change and keeps its 10.42.10.x lease; "ipconfig /renew" alone is a unicast to 10.42.10.10 from that old address and times out. Start over on the kiosk: "ipconfig /release", then "ipconfig /renew". It still reaches the clinic: VLANs split broadcast domains, but EDGE-RTR routes between them.',
      'On EDGE-RTR, filter inbound on the guest subinterface. Permit what guests need from inside first. DHCP: lease renewals are unicast to 10.42.10.10, and an inbound ACL also filters the broadcasts the relay forwards. DNS: 10.42.10.10 (or a public resolver). "ip access-list extended GUEST-IN", "permit udp any any eq bootps", "permit udp 10.42.30.0 0.0.0.255 host 10.42.10.10 eq domain", "deny ip 10.42.30.0 0.0.0.255 10.42.0.0 0.0.255.255", "permit ip any any"; then "interface g0/1.30", "ip access-group GUEST-IN in". Test both directions from the kiosk.',
    ],
    debrief: {
      failure: 'The guest AP was patched into the clinic VLAN, so guests were on the clinic subnet with direct Layer 2 access.',
      evidence: 'Kiosk had a 10.42.10.x lease and curl to the clinic returned 200; "show vlan brief" listed Gi0/6 in VLAN 10.',
      fix: 'Move the AP port to the guest VLAN (separate broadcast domain/subnet), make the kiosk start over (release, renew), then filter routed traffic from guests to internal ranges with an inbound ACL, while explicitly permitting what guests need (DHCP, DNS) and leaving internet access open.',
      why: 'Segmentation needs both: a VLAN alone still lets the router forward between subnets; an ACL alone cannot filter traffic that never reaches the router. ACLs are processed top-down, first match wins, and every ACL ends with an implicit deny.',
      real: ['Cisco: show vlan brief · switchport access vlan · ip access-list extended · ip access-group in · show access-lists (watch the match counters)', 'Design: give guests a public resolver or a DNS-only permit; permit DHCP (udp eq bootps) near the top of any inbound ACL on an interface with DHCP clients; deny RFC 1918 destinations; apply as close to the source as possible.', 'DHCP client states (RFC 2131): at T1 (half the lease) a client renews by unicast to its server; at T2 (7/8) it broadcasts (rebinding); a link change or reboot makes it ask for its old address again (INIT-REBOOT), which the server NAKs on the wrong network.'],
      pitfalls: ['Forgetting DNS: the guest "has no internet" because names stop resolving.', 'Forgetting "permit ip any any": the implicit deny blocks the internet too.', 'Moving the VLAN and expecting the client to notice: a Wi-Fi client behind the AP sees no link change and keeps its old lease, and "ipconfig /renew" (a unicast from the old address) times out. Release and renew, or wait for the lease to run out.', 'An inbound ACL that denies guests -> internal also drops their unicast DHCP renewals: permit bootps first.'],
    },
    reference(eng) {
      const run = cli(eng);
      run('ACCESS-SW', 'enable', 'configure terminal', 'interface g0/6', `switchport access vlan ${V(eng, 'guest')}`, 'end');
      run('GUEST-KIOSK', 'ipconfig /release', 'ipconfig /renew');
      const g = `10.${eng.s.params.site}.${eng.s.params.octets.guest}.0`;
      run('EDGE-RTR', 'enable', 'configure terminal', 'ip access-list extended GUEST-IN',
        'permit udp any any eq bootps',
        `permit udp ${g} 0.0.0.255 host ${net(eng.s.params, 'clinic', 10)} eq domain`,
        `deny ip ${g} 0.0.0.255 10.${eng.s.params.site}.0.0 0.0.255.255`,
        'permit ip any any', 'exit', `interface g0/1.${V(eng, 'guest')}`, 'ip access-group GUEST-IN in', 'end');
    },
  },

  // ------------------------------------------------------------------------------------------ ACT I
  {
    id: 'M06', act: 1, code: 'SWITCHING · STP', title: 'BROADCAST STORM',
    objectives: ['2.2', '5.3', '3.2', '1.6', '5.1'],
    station: 'switch',
    brief: 'A contractor connected Sector B with two riser cables "for redundancy" and turned off spanning tree "to make ports come up faster". The whole clinic VLAN just fell over.',
    task: 'Stop the storm, restore Sector B and the clinic floor, and decide how much redundancy to keep. A riser may fail later tonight.',
    radioStart: 'Everything is down at once and the switch fans are screaming. Do not reboot anything until you know why.',
    radioWin: 'Storm is over. Construction crew in the riser shaft tonight. Stand by.',
    setup(eng) {
      for (const sw of ['ACCESS-SW', 'DIST-SW-B']) eng.s.devices[sw].stp.disabled = [[1, 4094]];
      eng.mutated('contractor: no spanning-tree vlan 1-4094 on ACCESS-SW and DIST-SW-B', 'contractor');
      patchConnect(eng, 'P07', 'P09', 'incident');
      powerOn(eng, ['DIST-SW-B', 'NURSE-STATION', 'DOOR-CTRL']);
      eng.advance(1);
      patchConnect(eng, 'P08', 'P10', 'incident');
      enableFlows(eng, ['nurse']);
      eng.advance(2);
    },
    goals: [
      { label: 'No forwarding loop in any VLAN', check: eng => eng.storms().size === 0 },
      { label: 'NURSE-STATION reaches clinic records', check: eng => httpOk(eng, 'NURSE-STATION', 'https://clinic.ops.example/health') },
      { label: 'DISPATCH-01 reaches clinic records', check: eng => httpOk(eng, 'DISPATCH-01', 'https://clinic.ops.example/health') },
    ],
    evidence: [{ label: 'Verify from a clinic host (curl the clinic health check from NURSE-STATION or DISPATCH-01)', match: ev => ['NURSE-STATION', 'DISPATCH-01'].includes(ev.host) && fetched(ev,clinic) }],
    aftershock: {
      delay: 15,
      radio: 'Riser A just went dark. The construction crew cut a cable in the shaft.',
      trigger(eng) {
        // Cut the riser that currently carries Sector B traffic.
        const risers = ['patch:P07-P09', 'patch:P08-P10'].filter(id => eng.s.links[id] && eng.linkStatus(id).up && !eng.s.links[id].cut);
        const rec = id => eng.s.stpState?.['DIST-SW-B']?.[V(eng, 'clinic')]?.[id === 'patch:P07-P09' ? 'Gi0/23' : 'Gi0/24'];
        const target = risers.find(id => !rec(id) || rec(id).st === 'forwarding') || risers[0];
        if (!target) return null;
        eng.s.links[target].cut = true;
        eng.mutated(`riser ${target} cut`, 'incident');
        return target;
      },
      goals: [{ label: 'Ward B reaches clinic records again', check: eng => eng.storms().size === 0 && httpOk(eng, 'NURSE-STATION', 'https://clinic.ops.example/health') }],
    },
    outcome(eng, ctx) {
      const sw = ['ACCESS-SW', 'DIST-SW-B'].map(id => eng.s.devices[id]);
      const stpOn = sw.map(d => !(d.stp.disabled || []).some(([a, b]) => V(eng, 'clinic') >= a && V(eng, 'clinic') <= b));
      const rapid = sw.map((d, i) => stpOn[i] && d.stp.mode === 'rapid-pvst');
      const names = pick => sw.filter((d, i) => pick(i)).map(d => d.hostname).join(', ');
      // Only Rapid PVST+ on both switches guarantees a rapid failover: ports on, or facing, a legacy switch use 802.1D timers.
      const [method, you] = !stpOn.some(Boolean) ? ['Removed the redundant path by hand', 3]
        : !stpOn.every(Boolean) ? [`Re-enabled spanning tree on ${names(i => stpOn[i])} only. ${names(i => !stpOn[i])} still runs none and merely floods the BPDUs, so nothing but the other switch stops the next loop`, 1]
          : rapid.every(Boolean) ? ['Re-enabled spanning tree (Rapid PVST+ on both switches)', 0]
            : rapid.some(Boolean) ? [`Re-enabled spanning tree with mixed modes (${names(i => !rapid[i])} still runs legacy 802.1D pvst)`, 2]
              : ['Re-enabled spanning tree (PVST+)', 1];
      return {
        method,
        outage: ctx.outage,
        compare: [
          { option: 'Rapid PVST+ on both switches', outage: '≈1–2 s', redundancy: 'kept' },
          { option: 'PVST+ (802.1D timers)', outage: '≈30 s (15 s listening + 15 s learning)', redundancy: 'kept' },
          { option: 'Mixed modes (one switch still PVST+)', outage: 'up to ≈30 s: ports facing the legacy switch use 802.1D timers', redundancy: 'kept' },
          { option: 'Shut / unplug one riser', outage: 'until a human notices and re-enables the other riser', redundancy: 'lost' },
        ].map((row, n) => ({ ...row, you: n === you })),
      };
    },
    hints: [
      'Everything in VLAN 10 failed at the same instant and links are still "up". On ACCESS-SW: "show logging" and "show processes cpu sorted". What does a host MAC "flapping between Gi0/23 and Gi0/24" mean?',
      'The two risers form a Layer 2 loop. "show spanning-tree vlan 10" says no instance exists: STP is disabled, so broadcasts circle forever and multiply.',
      'Either re-enable STP ("spanning-tree vlan 1-4094" in config mode on both switches), or as a stopgap shut one riser port. "spanning-tree mode rapid-pvst" on BOTH switches makes a riser failover take about a second; RSTP is only rapid between RSTP speakers. Enabling STP restarts every port: PortFast host ports forward at once, but the trunk to EDGE-RTR (a router sends no BPDUs) waits 30 s unless you mark it as an edge port ("interface g0/1", "spanning-tree portfast trunk" on ACCESS-SW). Then curl the clinic from NURSE-STATION. Consider what each choice does if a riser fails later.',
    ],
    debrief: {
      failure: 'Two parallel links between switches with spanning tree disabled created a Layer 2 loop. Broadcast and unknown-unicast frames looped and multiplied, saturating links and switch CPUs.',
      evidence: 'Every VLAN 10 service failed at once while all links stayed up; %SW_MATM-4-MACFLAP_NOTIF between the two risers; CPU at 99%; "Spanning tree instance(s) for vlan 10 does not exist."',
      fix: 'Restore loop prevention (STP/RSTP) so one riser blocks and takes over on failure, or remove the redundant path manually.',
      why: 'Ethernet frames have no TTL. STP elects a root bridge and blocks redundant ports, keeping redundancy without loops. Classic 802.1D waits 30 s (listening + learning) before a port forwards. Rapid PVST+ (802.1w) is fast only where it can be: an alternate port takes over as root port at once, and a designated port forwards after a proposal/agreement handshake, which needs a Rapid PVST+ neighbor on a point-to-point (full-duplex) link. Toward a legacy PVST+ switch, a router or a host without PortFast it falls back to the same 30 s.',
      real: ['Cisco: show spanning-tree (Type column: P2p, Shr, Edge, "Peer(STP)" = legacy neighbor) · show logging · show processes cpu sorted · show interfaces (broadcast counters)', 'Edge ports: spanning-tree portfast (access) or spanning-tree portfast trunk (a trunk to a router or server) + bpduguard enable. Never disable STP to "speed up" ports; use PortFast on edge ports instead.'],
      pitfalls: ['Rebooting the switches: the loop comes straight back.', 'Disabling STP to make ports come up faster: PortFast on edge ports is the correct fix for that.', 'Rapid PVST+ on only one switch: the riser between them still runs 802.1D timers.'],
    },
    reference(eng) {
      const run = cli(eng);
      // The router-on-a-stick trunk is an edge port (routers do not bridge or send BPDUs): forward at once.
      run('ACCESS-SW', 'enable', 'configure terminal', 'interface g0/1', 'spanning-tree portfast trunk', 'end');
      for (const sw of ['ACCESS-SW', 'DIST-SW-B']) run(sw, 'enable', 'configure terminal', 'spanning-tree mode rapid-pvst', 'spanning-tree vlan 1-4094', 'end');
      eng.advance(3);
    },
  },
  {
    id: 'M07', act: 1, code: 'NETWORK SERVICES · DHCP RELAY', title: 'A DIFFERENT FLOOR',
    objectives: ['3.4', '2.1', '5.3', '1.4'],
    station: 'router',
    brief: 'Staff laptops in Sector B sit in VLAN 20. They all show "No Internet". The DHCP server is healthy and the clinic VLAN gets leases fine.',
    task: 'Find out why staff clients never get a lease, fix it without moving the DHCP server, and verify a staff laptop reaches the records app.',
    radioStart: 'The nurse manager cannot log in to the records app from her laptop. Same building, different VLAN.',
    radioWin: 'Staff laptops are online. Next problem: half the new cameras in Sector B are dark.',
    setup(eng) { powerOn(eng, ['STAFF-LAPTOP']); enableFlows(eng, ['staff']); },
    goals: [
      { label: 'STAFF-LAPTOP holds a lease from CORE-SRV in the staff subnet', check: eng => leaseIn(eng, 'STAFF-LAPTOP', 'staff') },
      { label: 'STAFF-LAPTOP reaches clinic records', check: eng => httpOk(eng, 'STAFF-LAPTOP', 'https://clinic.ops.example/health') },
    ],
    constraints: [{ label: 'Dispatch still reaches clinic records', check: eng => httpOk(eng, 'DISPATCH-01', 'https://clinic.ops.example/health') }],
    evidence: [{ label: 'From STAFF-LAPTOP, curl the clinic health check (200)', match: ev => ev.host === 'STAFF-LAPTOP' && fetched(ev,clinic) }],
    hints: [
      'At STAFF-LAPTOP, "ipconfig /all": APIPA. Yet CORE-SRV is running and dispatch renews fine. What is different about VLAN 20?',
      'A DHCP Discover is a broadcast; routers do not forward broadcasts. On CORE-SRV, "journalctl -u isc-dhcp-server" never shows a Discover via 10.42.20.1. On EDGE-RTR compare "show running-config interface g0/1.20" with "show running-config interface g0/1.30".',
      'Add a relay on the staff gateway: "interface g0/1.20", "ip helper-address 10.42.10.10". Then "ipconfig /renew" on STAFF-LAPTOP. The server chooses the scope from the relay address (giaddr).',
    ],
    debrief: {
      failure: 'The staff VLAN gateway had no DHCP relay (ip helper-address), so Discover broadcasts died at the router and never reached CORE-SRV in VLAN 10.',
      evidence: 'APIPA on the staff laptop; no Discover from the staff subnet in the dhcpd journal; Gi0/1.30 had a helper, Gi0/1.20 did not.',
      fix: 'Configure ip helper-address on the staff subinterface pointing at the DHCP server. The relay converts the broadcast into a unicast with giaddr set to the gateway address.',
      why: 'Broadcasts stay inside their broadcast domain. A relay agent forwards DHCP across subnets; the server uses giaddr to choose the matching subnet declaration (scope).',
      real: ['Cisco: ip helper-address (also forwards some other UDP broadcasts by default)', 'Linux: journalctl -u isc-dhcp-server shows "via <giaddr>" for relayed requests'],
      pitfalls: ['Adding a scope on the server but no relay (or vice versa).', 'Pointing the helper at the wrong address or at a subnet the ACLs block.'],
    },
    reference(eng) {
      const run = cli(eng);
      run('EDGE-RTR', 'enable', 'configure terminal', `interface g0/1.${V(eng, 'staff')}`, `ip helper-address ${net(eng.s.params, 'clinic', 10)}`, 'end');
      run('STAFF-LAPTOP', 'ipconfig /renew');
    },
  },
  {
    id: 'M08', act: 1, code: 'IPv4 ADDRESSING · SUBNETTING', title: 'FIFTY CAMERAS',
    objectives: ['1.7', '3.4', '3.1', '5.3'],
    station: 'server',
    brief: 'Facilities installed 50 IP cameras in Sector B on VLAN 40. Only some of them stream to the recorder.',
    task: 'Find out why cameras run out of addresses, re-plan the camera subnet so all 50 fit without overlapping anything, and get every camera streaming.',
    radioStart: 'Security wants all fifty feeds before the morning shift. The door controllers in VLAN 41 must keep working.',
    radioWin: 'All fifty feeds are recording. Dispatch is complaining that calls sound robotic.',
    setup(eng) { powerOn(eng, ['CAMERAS']); enableFlows(eng, ['cams']); eng.advance(1); },
    goals: [
      { label: 'All 50 cameras hold a lease in the camera gateway\'s subnet', check: eng => {
        const f = eng.s.devices.CAMERAS;
        const gw = l3Ifaces(eng, eng.s.devices['EDGE-RTR']).find(i => i.name === `Gi0/1.${V(eng, 'cams')}`);
        return !!gw && f.leases.length === f.count && f.leases.every(m => inSubnet(m.addr, gw.addr, gw.len) && m.len === gw.len && m.gw === gw.addr);
      } },
      { label: 'All 50 cameras stream to the recorder (TCP 554)', check: eng => { eng.evaluateFlows({ record: false }); return !!eng.s.flowState.cams?.ok; } },
    ],
    constraints: [
      { label: 'Door controllers still reach their gateway', check: eng => reaches(eng, 'DOOR-CTRL', A(eng, 'cams', 65), 'icmp') },
      { label: 'Dispatch still reaches clinic records', check: eng => httpOk(eng, 'DISPATCH-01', 'https://clinic.ops.example/health') },
    ],
    evidence: [{ label: 'Check all 50 feeds on the CCTV wall in Sector B or all 50 camera leases with dhcp-lease-list on CORE-SRV', match: ev => (ev.type === 'view' && ev.what === 'cctv' && ev.live === 50) || (ev.host === 'CORE-SRV' && ev.type === 'command' && ev.leasesShown?.CAMERAS === 50) }],
    hints: [
      'Only some cameras stream. On CORE-SRV: "journalctl -u isc-dhcp-server | grep -i free". What does "no free leases" say about the scope?',
      'The camera scope is a /27: 30 usable addresses, and the pool (.10–.30) is only 21. Fifty cameras need at least a /26 (62 usable). 10.42.40.64/27 (.64–.95) already belongs to the door controllers (EDGE-RTR Gi0/1.41). A /26 starts on a multiple of 64: 10.42.40.0/26 (.0–.63) and 10.42.40.128/26 (.128–.191) are both free, but 10.42.40.64/26 or 10.42.40.0/25 would contain the door block. Pick a free block.',
      'Example: 10.42.40.128/26. EDGE-RTR: "interface g0/1.40", "ip address 10.42.40.129 255.255.255.192". dhcpd.conf: "subnet 10.42.40.128 netmask 255.255.255.192", "range 10.42.40.140 10.42.40.190;", "option routers 10.42.40.129;". Restart the service. Cameras without a lease pick up the new scope on their next try. Cameras that have one keep their old address: their renewal at T1 (5 min) is a unicast through their old gateway 10.42.40.1, which no longer exists, so it fails; only at T2 (87.5% of the 10-minute lease) do they broadcast, and the server NAKs the old address ("wrong network"). Do not wait: switch their port off and on (DIST-SW-B: "interface g0/4", "shutdown", "no shutdown"). On link-up every camera asks for its old address again, gets an immediate NAK and starts over.',
    ],
    debrief: {
      failure: 'The camera subnet was a /27 with a 21-address pool: the scope ran out after 21 cameras ("no free leases").',
      evidence: 'Feed count stuck at 21/50; dhcpd journal "network 10.42.40.0/27: no free leases"; IPAM shows 10.42.40.64/27 in use by VLAN 41.',
      fix: 'Re-address the camera VLAN to a non-overlapping block of at least /26, update the gateway and the scope together, and make clients re-acquire (a link bounce makes them re-request at once).',
      why: 'Usable hosts = 2^(32−prefix) − 2. /27 → 30, /26 → 62, /25 → 126. Subnets must not overlap, and the DHCP scope, the router interface and the clients\' gateway must agree.',
      real: ['Cisco IOS refuses overlapping interface subnets ("% ... overlaps with ...").', 'ISC DHCP: subnet/netmask must match the relay\'s interface subnet (giaddr) and range must sit inside it. With "authoritative;" dhcpd NAKs a request for an address on the wrong network ("DHCPREQUEST for ... : wrong network."); without it, it stays silent ("ignored (not authoritative)") and clients only recover when their lease expires.', 'Renumbering in production: shorten the lease time well before the change, so clients come back quickly.', 'Update IPAM/documentation as part of the change.'],
      pitfalls: ['Changing the scope but not the router interface (clients get a gateway that does not exist).', 'Forgetting existing leases: clients keep their old addresses until the lease runs out or they re-request. Their unicast renewal through a gateway that no longer exists fails, so recovery waits for T2 rebinding unless you bounce the link.', 'Choosing a /25 that swallows the door-controller /27.'],
    },
    /** What closing the incident writes into the address sheet. */
    file(eng) {
      const gw = l3Ifaces(eng, eng.s.devices['EDGE-RTR']).find(i => i.name === `Gi0/1.${V(eng, 'cams')}`);
      if (gw) eng.s.ipam = { ...eng.s.ipam, cams: { net: fmtIp(networkOf(gw.addr, gw.len)), len: gw.len, gw: fmtIp(gw.addr) } };
    },
    reference(eng) {
      const p = eng.s.params;
      const run = cli(eng);
      run('EDGE-RTR', 'enable', 'configure terminal', `interface g0/1.${V(eng, 'cams')}`, `ip address ${net(p, 'cams', 129)} 255.255.255.192`, 'end');
      saveFile(eng, 'CORE-SRV', '/etc/dhcp/dhcpd.conf', dhcpdConf(p, { camNet: net(p, 'cams', 128), camMask: '255.255.255.192', camRange: [net(p, 'cams', 140), net(p, 'cams', 190)], camGw: net(p, 'cams', 129) }));
      run('CORE-SRV', 'systemctl restart isc-dhcp-server');
      run('DIST-SW-B', 'enable', 'configure terminal', 'interface g0/4', 'shutdown', 'no shutdown', 'end');
      eng.advance(3);
      this.file(eng);
    },
  },
  {
    id: 'M09', act: 1, code: 'PERFORMANCE · DUPLEX', title: 'MOSTLY WORKING',
    objectives: ['5.4', '5.2', '2.2', '3.2', '5.5'],
    station: 'phone',
    brief: 'Nothing is down, but emergency calls from the dispatch desk sound robotic and drop words. Last week someone "fixed a flapping link" on EDGE-RTR.',
    task: 'Measure where quality is lost, find the physical-layer cause from interface evidence, fix it, and prove call quality with a test call.',
    radioStart: 'Ambulance crews say they cannot understand dispatch. This is a life-safety line.',
    radioWin: 'Call quality is clean. One more: the lobby says guests are getting strange addresses.',
    setup(eng) {
      powerOn(eng, ['VOIP-PHONE']);
      Object.assign(eng.s.devices['EDGE-RTR'].ports['Gi0/1'], { speed: 100, duplex: 'full' });
      eng.mutated('EDGE-RTR: interface Gi0/1 speed 100 / duplex full (ticket CHG-2291 "stop link flapping")', 'previous tech');
      enableFlows(eng, ['voice']);
      eng.advance(65);
    },
    goals: [
      { label: 'No duplex mismatch on any active link', check: eng => Object.values(eng.s.links).every(l => !eng.linkStatus(l.id).up || !eng.linkStatus(l.id).mismatch) },
      { label: 'Voice line MOS ≥ 4.0', check: eng => { eng.evaluateFlows({ record: false }); const m = eng.s.flowState.voice?.metric; return !!m && m.mos >= 4.0; } },
    ],
    constraints: [{ label: 'Dispatch still reaches clinic records', check: eng => httpOk(eng, 'DISPATCH-01', 'https://clinic.ops.example/health') }],
    evidence: [{ label: 'Place a test call from the dispatch phone (MOS ≥ 4.0), or show 0% loss across the uplink (pathping backup.example.net)', match: ev => (ev.type === 'voip-test' && ev.mos >= 4.0) || (ev.type === 'pathping' && ev.ok && ev.loss === 0 && ev.links?.includes('patch:P01-P04')) }],
    outcome(eng) {
      const l = eng.linkAt('EDGE-RTR', 'Gi0/1'), ls = eng.linkStatus(l.id), far = eng.peerOf('EDGE-RTR', 'Gi0/1');
      const ends = [eng.s.devices['EDGE-RTR'].ports['Gi0/1'], eng.s.devices[far.dev].ports[far.port]];
      const auto = ends.filter(p => p.speed === 'auto' && p.duplex === 'auto').length, rate = `${ls.speed} Mb/s, ${ls.duplexA} duplex`;
      return { method: auto === 2 ? 'Returned EDGE-RTR Gi0/1 to auto-negotiation' : auto ? `Set one end by hand to what the other one falls back to (${rate}): it holds until somebody changes either end` : `Set both ends by hand (${rate})`, speed: ls.speed };
    },
    hints: [
      'Measure before touching anything. At DISPATCH-01: "pathping backup.example.net" shows which link the loss starts on.',
      'Loss starts on the first link: ACCESS-SW Gi0/1 to EDGE-RTR Gi0/1. Run "show interfaces g0/1" on both ends: one reports Half-duplex with late collisions, the other Full-duplex with CRC errors and runts. "show logging" has a CDP duplex-mismatch message.',
      'Hard-setting speed and duplex on one end disables auto-negotiation there; the auto end can detect speed but not duplex, so it falls back to half duplex. Make both ends agree: on EDGE-RTR "interface g0/1", "speed auto", "duplex auto". Then "clear counters", wait, re-check, and place a test call.',
    ],
    debrief: {
      failure: 'EDGE-RTR Gi0/1 was hard-coded to 100/full while ACCESS-SW stayed on auto. With negotiation off on one end, the switch used parallel detection: 100 Mb/s but half duplex. Half duplex on one end and full on the other = duplex mismatch.',
      evidence: 'Link up, low but steady loss and jitter; pathping loss from hop 1; half-duplex side: collisions and late collisions; full-duplex side: CRC errors and runts; %CDP-4-DUPLEX_MISMATCH.',
      fix: 'Set both ends the same: both auto (preferred, here 1000/full), or both hard-coded to identical speed and duplex.',
      why: 'The full-duplex end transmits whenever it likes; the half-duplex end sees that as collisions, backs off and retransmits, and frames get truncated. Bulk TCP hides it by retransmitting; real-time voice cannot.',
      real: ['Cisco: show interfaces (duplex line, CRC, runts, late collision) · show interfaces status (a-full vs full) · clear counters', 'Windows: pathping; Linux: mtr', 'Voice targets: MOS ≥ 4.0, loss < 1%, jitter < 30 ms, one-way delay < 150 ms'],
      pitfalls: ['Calling it "the ISP" because ping mostly works.', 'Fixing one end only: always change both ends of a link together.'],
    },
    reference(eng) {
      cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'interface g0/1', 'speed auto', 'duplex auto', 'end');
      eng.advance(2);
    },
  },
  {
    id: 'M10', act: 1, code: 'SECURITY · ROGUE DHCP', title: 'SOMEONE ELSE\'S NETWORK',
    objectives: ['4.2', '4.3', '3.4', '5.3', '2.2'],
    station: 'guest',
    brief: 'The lobby kiosk rebooted and now gets an address nobody here assigned. Its gateway is not ours. Anything a guest types could be going through someone else\'s box.',
    task: 'Find where the rogue DHCP server is plugged in, contain it, prevent it from happening again, and get the kiosk a legitimate lease.',
    radioStart: 'A visitor left a "travel router" somewhere in the lobby. Find it from the network side.',
    radioWin: 'Lobby is clean, and every district on this side of the river is lit. One vendor ticket is still open: the backup company is dropping IPv4.',
    setup(eng) {
      const s = eng.s;
      const rogue = device('ROGUE-AP', 'host', 'linux', { index: 90, ipcfg: { dhcp: false, static: { addr: ip('192.168.8.1'), len: 24, gw: null, dns: [] } }, role: 'Unknown device (travel router)', zone: 'lobby' });
      addPort(rogue, 'eth0');
      rogue.services = { 'rogue-dhcp': { kind: 'dhcp', unit: 'dnsmasq', active: true, listen: [{ proto: 'udp', port: 67 }], first: ip('192.168.8.100'), len: 24, gw: ip('192.168.8.1'), dns: [ip('192.168.8.1')] } };
      s.devices['ROGUE-AP'] = rogue;
      s.links['rogue'] = link('rogue', ['ACCESS-SW', 'Gi0/9'], ['ROGUE-AP', 'eth0'], { lengthM: 25 });
      eng.reindex();
      eng.mutated('unknown device connected at lobby jack L-09', 'incident');
      const k = s.devices['GUEST-KIOSK'];
      const res = dhcpClient(eng, k, { mode: 'reboot' });
      applyDhcpResult(eng, k, res);
      eng.mutated('guest kiosk reboot', 'incident');
    },
    goals: [
      { label: 'GUEST-KIOSK holds a legitimate lease in the guest subnet', check: eng => leaseIn(eng, 'GUEST-KIOSK', 'guest') },
      { label: 'Guest still reaches https://portal.example.net', check: eng => httpOk(eng, 'GUEST-KIOSK', 'https://portal.example.net/') },
      { label: 'A new guest client would get a legitimate lease', check: eng => { const r = dhcpDryRun(eng, eng.s.devices['GUEST-KIOSK']); return r.ok && !r.rogue; } },
    ],
    constraints: [
      { label: 'Guest isolation still holds', check: houseShut },
      { label: 'Dispatch still reaches clinic records', check: eng => httpOk(eng, 'DISPATCH-01', 'https://clinic.ops.example/health') },
    ],
    evidence: [
      { label: 'Renew the kiosk and confirm a lease from our server', match: ev => ev.type === 'dhcp' && ev.host === 'GUEST-KIOSK' && ev.ok && !ev.rogue },
      { label: 'From the kiosk, curl https://portal.example.net (200)', match: ev => ev.type === 'http' && ev.host === 'GUEST-KIOSK' && /portal\.example\.net/.test(ev.url) && ev.status === 200 },
    ],
    aftershock: {
      delay: 25,
      radio: 'Lobby again: the visitor moved their travel router to the other wall jack and the kiosk was rebooted.',
      trigger(eng) {
        const s = eng.s;
        if (!s.links.rogue) return null;
        delete s.links.rogue;
        s.links['rogue2'] = link('rogue2', ['ACCESS-SW', 'Gi0/10'], ['ROGUE-AP', 'eth0'], { lengthM: 25 });
        eng.reindex();
        eng.mutated('rogue device moved to lobby jack L-10', 'incident');
        const k = s.devices['GUEST-KIOSK'];
        const res = dhcpClient(eng, k, { mode: 'reboot' });
        applyDhcpResult(eng, k, res);
        eng.mutated('guest kiosk reboot', 'incident');
        return 'rogue2';
      },
      goals: [
        { label: 'GUEST-KIOSK holds a legitimate lease', check: eng => leaseIn(eng, 'GUEST-KIOSK', 'guest') && httpOk(eng, 'GUEST-KIOSK', 'https://portal.example.net/') },
        { label: 'New guest clients get legitimate leases', check: eng => { const r = dhcpDryRun(eng, eng.s.devices['GUEST-KIOSK']); return r.ok && !r.rogue; } },
      ],
    },
    outcome(eng, ctx) {
      const sw = eng.s.devices['ACCESS-SW'];
      const snoop = sw.snoop.enabled && sw.snoop.vlans.includes(V(eng, 'guest'));
      const gone = !eng.s.links.rogue && !eng.s.links.rogue2;
      return { method: snoop ? 'DHCP snooping on the guest VLAN (prevention)' : gone ? 'Unplugged the travel router (containment only: nothing stops the next one)' : 'Shut its port (containment only: another wall jack would do)', outage: ctx.outage, prevented: ctx.outage === 0 };
    },
    hints: [
      'At GUEST-KIOSK, "ipconfig /all". Look at "DHCP Server" and "Default Gateway". Do they belong to this network?',
      'Something on the guest VLAN answers DHCP before our relay can. Find its port from the switch: "show mac address-table dynamic vlan 30" (or "interface g0/9", "g0/10"...). The rogue\'s MAC will be on a lobby jack, not on Gi0/1 or Gi0/6.',
      'Contain: shut that port, then "exit" (the next commands belong at the (config)# prompt). Prevent: DHCP snooping on ACCESS-SW: "ip dhcp snooping", "ip dhcp snooping vlan 30", "no ip dhcp snooping information option" (our server sits behind an IOS relay, EDGE-RTR; snooping inserts option 82 with giaddr 0, which that relay drops by default), then trust only the uplink where legitimate offers arrive: "interface g0/1", "ip dhcp snooping trust". Then "ipconfig /release" and "ipconfig /renew" on the kiosk.',
    ],
    debrief: {
      failure: 'A consumer travel router running its own DHCP server was plugged into a guest-VLAN wall jack. It answered Discovers faster than the relayed server, handing guests its own gateway and DNS: a classic on-path position.',
      evidence: 'Kiosk lease 192.168.8.x with DHCP Server 192.168.8.1; that MAC learned on a lobby access port; no matching lease in CORE-SRV\'s journal.',
      fix: 'Contain by shutting the port; prevent with DHCP snooping on the guest VLAN, trusting only the port facing the legitimate server/relay, and turning off option 82 insertion because the legitimate server sits behind an IOS relay.',
      why: 'DHCP has no authentication; clients take the first offer. Snooping drops server-side DHCP messages (Offer/Ack) arriving on untrusted ports and builds a binding table that DAI and IP Source Guard can use. By default it also inserts option 82 (relay agent information) but leaves giaddr 0.0.0.0; an IOS relay drops such requests on interfaces not trusted for relay information.',
      real: ['Cisco: ip dhcp snooping · ip dhcp snooping vlan · ip dhcp snooping trust · show ip dhcp snooping ("Insertion of option 82 is ...")', 'Option 82 with an upstream IOS relay: "no ip dhcp snooping information option" on the access switch, or "ip dhcp relay information trusted" on the relay interface ("ip dhcp relay information trust-all" globally).'],
      pitfalls: ['Enabling snooping without trusting the uplink: legitimate offers get dropped too and everyone falls back to APIPA.', 'Leaving option 82 insertion on with an IOS relay upstream: the relay silently drops every request from the snooped VLAN.', 'Only shutting the port: the rogue moves to the next jack.'],
    },
    reference(eng) {
      const run = cli(eng);
      run('ACCESS-SW', 'enable', 'configure terminal', 'ip dhcp snooping', `ip dhcp snooping vlan ${V(eng, 'guest')}`, 'no ip dhcp snooping information option', 'interface g0/1', 'ip dhcp snooping trust', 'end');
      run('GUEST-KIOSK', 'ipconfig /release', 'ipconfig /renew');
    },
  },

  // ------------------------------------------------------------------------------------------ ACT II
  // ---- ipv6 (Act II)
  {
    id: 'M11', act: 2, code: 'IPv6 · DUAL STACK', title: 'THE OTHER STACK',
    objectives: ['1.8', '3.4', '5.3', '5.5'],
    station: 'router',
    brief: 'The backup vendor froze its IPv4 endpoint at midnight. Uploads are accepted only at backup6.example.net, which has an IPv6 address and nothing else. The ISP delegated 2001:db8:42::/48 to the clinic months ago and says its side of the WAN is ready, but nobody ever turned IPv6 on here.',
    task: 'Bring up dual stack on EDGE-RTR: IPv6 on the WAN link, a /64 on the clinic VLAN so its hosts can configure themselves, and an IPv6 default route to the ISP. Get the backup job working over IPv6 without breaking anything on IPv4, and prove it from an inside host.',
    radioStart: 'Vendor ticket: "uploads to backup.example.net are rejected, use backup6.example.net". The ISP\'s sheet says: WAN 2001:db8:ffff:1::/64, their router ::1 (link-local FE80::1), ours ::2. Delegated prefix 2001:db8:42::/48, routed to our ::2.',
    radioWin: 'Backups are uploading over IPv6 and IPv4 never blinked. That is the first night of dual stack at the clinic.',
    setup(eng) {
      const s = eng.s;
      s.backup6 = true;
      // The vendor keeps the IPv4 health endpoint (read-only) and takes uploads only on the IPv6 endpoint.
      const v4site = s.devices.BACKUP.services.nginx.sites.find(x => x.names.includes('backup.example.net'));
      if (v4site) v4site.routes['/health'] = { status: 200, body: '{"backup":"read-only","uploads":"rejected","notice":"IPv4 endpoint retired, upload to backup6.example.net"}' };
      const f = s.flows.find(x => x.id === 'backup');
      if (f) Object.assign(f, flowDefs(eng).backup);
      enableFlows(eng, ['ipv6']);
      eng.mutated('backup vendor: uploads moved to backup6.example.net (IPv6 only)', 'vendor');
    },
    goals: [
      { label: 'EDGE-RTR routes IPv6 and has an IPv6 default route installed', check: eng => !!eng.s.devices['EDGE-RTR'].ipv6Routing && eng.routes6('EDGE-RTR').table.some(r => r.len === 0) },
      { label: 'DISPATCH-01 built a global address in the clinic /64 (SLAAC) and has an IPv6 default router', check: eng => {
        const a = hostAddr6(eng, eng.s.devices['DISPATCH-01']);
        const pfx = parseIp6(net6(eng.s.params, 'clinic', ''));
        return a.routers.length > 0 && a.addrs.some(x => x.kind === 'slaac' && inPrefix6(x.addr, pfx, 64));
      } },
      { label: 'The backup job on CORE-SRV reaches https://backup6.example.net (IPv6 only)', check: eng => httpOk(eng, 'CORE-SRV', `https://${BACKUP6_NAME}/health`) },
      { label: 'DISPATCH-01 reaches the internet over IPv6', check: eng => reaches(eng, 'DISPATCH-01', parseIp6(INET6.PORTAL), 'tcp', 443) },
    ],
    constraints: [
      { label: 'IPv4 still works: dispatch reaches clinic records', check: eng => httpOk(eng, 'DISPATCH-01', 'https://clinic.ops.example/health') },
      { label: 'IPv4 internet (PAT) still works from the clinic', check: eng => reaches(eng, 'DISPATCH-01', ip('203.0.113.80'), 'tcp', 443) },
      { label: 'Guests still reach the portal', check: eng => httpOk(eng, 'GUEST-KIOSK', 'https://portal.example.net/') },
      { label: 'Guest isolation still holds', check: houseShut },
    ],
    evidence: [{ label: 'From an inside host, curl https://backup6.example.net/health (200 over IPv6)', match: ev => inside(ev) && ev.family === 6 && fetched(ev,'https://backup6.example.net/health') }],
    hints: [
      'Start where the backup runs. On CORE-SRV: "dig AAAA backup6.example.net" (the name has an IPv6 address only), then "ip -6 addr" and "ip -6 route". A host with nothing but an fe80:: link-local address and no default route cannot reach any IPv6 destination beyond its own link. DISPATCH-01 is the same: "ipconfig" lists only a Link-local IPv6 Address.',
      'Hosts get their IPv6 prefix and default router from the router\'s Router Advertisements (SLAAC). On EDGE-RTR, "show ipv6 interface brief" shows IPv6 nowhere. IOS sends RAs only with "ipv6 unicast-routing" and an IPv6 prefix on the LAN interface, and hosts autoconfigure only from a /64. There is no NAT for IPv6 here: the ISP routes 2001:db8:42::/48 to 2001:db8:ffff:1::2, so EDGE-RTR needs exactly that WAN address, plus a default route to the ISP.',
      'On EDGE-RTR: "configure terminal", "ipv6 unicast-routing", "interface g0/0", "ipv6 address 2001:db8:ffff:1::2/64", "interface g0/1.10", "ipv6 address 2001:db8:42:10::1/64", "exit", "ipv6 route ::/0 2001:db8:ffff:1::1" (or "ipv6 route ::/0 g0/0 fe80::1": a link-local next hop needs the exit interface), "end". Check "show ipv6 route", then "ipconfig" on DISPATCH-01 (IPv6 Address, Temporary IPv6 Address, Default Gateway fe80::…%7) and "curl -6 https://backup6.example.net/health" on CORE-SRV.',
    ],
    debrief: {
      failure: 'IPv6 had never been enabled at the clinic. EDGE-RTR had no IPv6 addresses, no "ipv6 unicast-routing" and no IPv6 route, so it sent no Router Advertisements. Every host had only its fe80:: link-local address, which cannot leave the link, so the IPv6-only backup endpoint was unreachable. IPv4 kept working, which is why nobody noticed until the vendor dropped IPv4.',
      evidence: '"dig AAAA" showed backup6.example.net has only 2001:db8:203::20; CORE-SRV\'s "ip -6 route" had no default route and curl failed at once ("Couldn\'t connect to server"); DISPATCH-01 listed only a Link-local IPv6 Address; "show ipv6 interface brief" on EDGE-RTR said unassigned everywhere.',
      fix: '"ipv6 unicast-routing"; the WAN address the ISP routes the /48 to (2001:db8:ffff:1::2/64); a /64 from the delegated prefix on the clinic VLAN (2001:db8:42:10::1/64), which starts Router Advertisements so hosts build their own addresses (SLAAC); an IPv6 default route to the ISP. No NAT: the clinic\'s IPv6 addresses are globally routed.',
      why: 'IPv6 hosts configure themselves from Router Advertisements (RFC 4861 and 4862): the RA carries the /64 prefix, the host adds its own 64-bit interface ID, and the router\'s link-local address becomes the default gateway. A router advertises only when it routes IPv6. Neighbor Discovery (ICMPv6 Neighbor Solicitation and Advertisement) replaces ARP. With a global address and a default router, hosts prefer IPv6 for names that have AAAA records (RFC 6724), and curl falls back to IPv4 quickly when IPv6 fails (Happy Eyeballs, RFC 8305).',
      real: [
        'Cisco: ipv6 unicast-routing · ipv6 address X/64 [eui-64] · ipv6 route ::/0 <next hop> · show ipv6 interface brief · show ipv6 route · show ipv6 neighbors · show ipv6 access-list',
        'Windows: ipconfig (IPv6 Address, Temporary IPv6 Address, Link-local IPv6 Address with its %zone) · ping -6 · tracert -6 · route print -6 · netsh interface ipv6 show neighbors',
        'Linux: ip -6 addr · ip -6 route · ip -6 neigh · ping -6 · traceroute -6 · dig AAAA · curl -6 -v',
        'Address plan: the ISP delegates a /48; each VLAN gets a /64 (VLAN 10 -> 2001:db8:42:10::/64), the router takes ::1.',
      ],
      pitfalls: [
        'Forgetting "ipv6 unicast-routing": the interfaces get addresses and answer ping, but the router sends no RAs and forwards nothing. Hosts stay link-local only.',
        'A LAN prefix other than /64: hosts cannot autoconfigure, because SLAAC adds a 64-bit interface ID.',
        'A link-local next hop without the exit interface: IOS rejects it ("Interface has to be specified for a link-local nexthop").',
        'Looking for IPv6 NAT: the delegated prefix is routed end to end, and the ISP\'s route points at the WAN address you configure.',
        'Stopping here in production. Without NAT, every clinic host that has a global address can now be reached from the internet. That needs a stateful firewall, or at least an inbound IPv6 filter on the WAN interface that lets return traffic, Neighbor Discovery (nd-na, nd-ns) and Packet Too Big messages (packet-too-big) through. IPv6 routers never fragment, so without that message a large upload can hang on a path with a smaller MTU.',
        'IPv6 ACLs end with implicit permits for Neighbor Discovery before the implicit "deny ipv6 any any". An explicit "deny ipv6 any any" comes before them and blocks ND too.',
      ],
    },
    reference(eng) {
      const p = eng.s.params;
      cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'ipv6 unicast-routing', 'interface g0/0', `ipv6 address ${WAN6.edge}/64`,
        `interface g0/1.${V(eng, 'clinic')}`, `ipv6 address ${net6(p, 'clinic', 1)}/64`, 'exit', `ipv6 route ::/0 ${WAN6.isp}`, 'end');
      eng.advance(2);
    },
  },
  // ---- ospf (Act II): M12, dynamic routing to the branch clinic
  {
    id: 'M12', act: 2, code: 'ROUTING · OSPF', title: 'THE BRANCH CLINIC',
    objectives: ['2.1', '1.6', '5.3', '5.5', '3.5'],
    station: 'router',
    brief: `Tonight the branch clinic (site 43) joins the network over a new private WAN circuit: EDGE-RTR Gi0/3, the carrier's metro-Ethernet service, then BRANCH-RTR. A contractor configured OSPF on both routers this evening and left a note on the change ticket: "branch side tuned for faster failover". The branch has internet, but its reception PC cannot open clinic records, and dispatch cannot reach the branch PC's file share. BRANCH-RTR is 6 km away: there is no console cable, only SSH (lab login ${LAB_LOGIN.user} / ${LAB_LOGIN.password}).`,
    task: 'Get OSPF running between EDGE-RTR and BRANCH-RTR, make sure each site learns the other\'s routes and actually forwards on them, and prove it from both ends: the branch PC opens the records app and dispatch reaches the branch PC.',
    radioStart: 'Branch reception says the records app just spins. Their internet works, so the router is up. Start on EDGE-RTR: is there an OSPF neighbor on Gi0/3?',
    radioWin: 'The branch is on the records app and dispatch can open their share. The WAN is yours now.',
    setup(eng) {
      const p = eng.s.params;
      const rid = routerIds(p);
      const edge = eng.s.devices['EDGE-RTR'];
      const br = eng.s.devices['BRANCH-RTR'];
      const area0 = { area: 0, text: '0' };
      const stmt = (addr, wild, a) => ({ addr: ip(addr), wild: ip(wild), ...a });
      // Acceptance testing last week: a temporary route to the branch LAN through the contractor's LTE test router on
      // the clinic VLAN (the router has since been taken away). Same as "ip route 10.43.10.0 255.255.255.0 10.42.10.254".
      edge.routes.push({ net: ip(bnet(p, 0)), len: 24, nh: ip(net(p, 'clinic', 254)), iface: null, ad: 1 });
      eng.mutated(`EDGE-RTR: ip route ${bnet(p, 0)} 255.255.255.0 ${net(p, 'clinic', 254)} (acceptance test, CHG-3290)`, 'contractor');
      // Tonight's change (CHG-3307), as typed by the contractor:
      //   EDGE-RTR   interface g0/3 / description ... / ip address 172.16.42.1 255.255.255.252 / no ip proxy-arp / no shutdown
      //              router ospf 1 / router-id 10.42.255.1 / passive-interface default / no passive-interface g0/3
      //              network 10.42.10.0 0.0.0.255 area 0 / network 172.16.42.0 0.0.0.3 area 0
      //   BRANCH-RTR interface g0/0 / ip ospf hello-interval 5      <- "tuned for faster failover", this end only
      //              router ospf 1 / router-id 10.43.255.1 / passive-interface g0/2
      //              network 10.43.10.0 0.0.0.255 area 1 / network 172.16.42.0 0.0.0.3 area 0
      Object.assign(edge.ports['Gi0/3'], { description: 'PRIVATE WAN to BRANCH-RTR (EVC MEF-42-0043)', ip: { addr: ip(BRANCH.edgeWan), len: 30 }, proxyArp: false, adminUp: true });
      edge.ospf = { ...newOspfProcess(1), rid: ip(rid.edge), passiveDefault: true, active: ['Gi0/3'], nets: sortNetworks([stmt(net(p, 'clinic', 0), '0.0.0.255', area0), stmt(BRANCH.wanNet, '0.0.0.3', area0)]) };
      br.ports['Gi0/0'].ospf = { hello: 5 };
      br.ospf = { ...newOspfProcess(1), rid: ip(rid.branch), passive: ['Gi0/2'], nets: sortNetworks([stmt(bnet(p, 0), '0.0.0.255', { area: 1, text: '1' }), stmt(BRANCH.wanNet, '0.0.0.3', area0)]) };
      eng.mutated('EDGE-RTR + BRANCH-RTR: private WAN up, OSPF process 1 (CHG-3307, "branch side tuned for faster failover")', 'contractor');
      enableFlows(eng, ['branch', 'branch-share']);
      eng.advance(45);
      // services that work now must still work after the fix (collateral-damage constraint)
      eng.evaluateFlows();
      (eng.s.flowBaseline ||= {}).M12 = eng.s.flows.filter(f => !f.id.startsWith('branch') && eng.s.flowState[f.id]?.ok).map(f => f.id);
    },
    goals: [
      { label: 'OSPF adjacency between EDGE-RTR and BRANCH-RTR is FULL on both ends', check: eng => neighborState(eng, eng.s.devices['EDGE-RTR'], 'BRANCH-RTR') === 'FULL' && neighborState(eng, eng.s.devices['BRANCH-RTR'], 'EDGE-RTR') === 'FULL' },
      { label: 'EDGE-RTR forwards to the branch LAN on its OSPF route', check: eng => lookup(eng.routes('EDGE-RTR').table, ip(bnet(eng.s.params, 50)))?.type === 'O' },
      { label: 'BRANCH-RTR forwards to the clinic VLAN on its OSPF route', check: eng => lookup(eng.routes('BRANCH-RTR').table, A(eng, 'clinic', 20))?.type === 'O' },
      { label: 'BRANCH-PC opens https://clinic.ops.example/health', check: eng => httpOk(eng, 'BRANCH-PC', 'https://clinic.ops.example/health') },
      { label: 'DISPATCH-01 reaches the branch file share (TCP 445)', check: eng => reaches(eng, 'DISPATCH-01', ip(bnet(eng.s.params, 50)), 'tcp', 445) },
    ],
    constraints: [
      { label: 'Clinic internet still works (backup API)', check: eng => httpOk(eng, 'CORE-SRV', 'https://backup.example.net/health') },
      { label: 'Every service that worked before the change still works', check: eng => { eng.evaluateFlows({ record: false }); return (eng.s.flowBaseline?.M12 || []).every(id => eng.s.flowState[id]?.ok); } },
    ],
    evidence: [
      { label: 'Branch → clinic: from BRANCH-PC (ssh admin@10.43.10.50 from DISPATCH-01) curl the clinic health check (200), or ping 10.42.10.20 from BRANCH-RTR with "source g0/2"', match: ev => (ev.host === 'BRANCH-PC' && fetched(ev,clinic)) || (ev.type === 'ping' && ev.host === 'BRANCH-RTR' && ev.ok && ev.ip === ip('10.42.10.20') && ev.src !== undefined && (ev.src >>> 8) === (ip('10.43.10.0') >>> 8)) },
      { label: 'Clinic → branch: ping the branch PC 10.43.10.50 from DISPATCH-01', match: ev => ev.type === 'ping' && ev.host === 'DISPATCH-01' && ev.ok && ev.ip === ip('10.43.10.50') },
    ],
    hints: [
      `On EDGE-RTR: "show ip ospf neighbor" lists nobody, although "show ip interface brief" says Gi0/3 is up/up. Look at the far end too. BRANCH-RTR has no console here, but EDGE-RTR sits on the same /30, so from the EDGE-RTR console: "ssh -l ${LAB_LOGIN.user} ${BRANCH.branchWan}" (password ${LAB_LOGIN.password}). "exit" brings you back. From DISPATCH-01 it times out: the branch has no route back to the clinic yet.`,
      'OSPF neighbors must agree on area, subnet and mask, and on the hello and dead intervals. Compare "show ip ospf interface g0/3" on EDGE-RTR with "show ip ospf interface g0/0" on BRANCH-RTR and read the "Timer intervals configured" line. Once the neighbor is FULL, ask EDGE-RTR how it reaches the branch: "show ip route 10.43.10.50". A static route has administrative distance 1, OSPF 110: for the same prefix the lower distance wins.',
      `On EDGE-RTR: "ssh -l ${LAB_LOGIN.user} ${BRANCH.branchWan}", password ${LAB_LOGIN.password}, then on BRANCH-RTR: "configure terminal", "interface g0/0", "no ip ospf hello-interval", "end" (hello 10 / dead 40 again, like EDGE-RTR). Wait about 15 s: "show ip ospf neighbor" shows FULL. Type "exit" to return to EDGE-RTR. There "show ip route 10.43.10.50" still says Known via "static": remove the test route with "configure terminal", "no ip route 10.43.10.0 255.255.255.0 10.42.10.254", "end". A few seconds later "show ip route ospf" lists O IA 10.43.10.0/24. Verify: "ping 10.43.10.50" on DISPATCH-01, then "ssh admin@10.43.10.50" there and "curl https://clinic.ops.example/health" on the branch PC.`,
    ],
    debrief: {
      failure: 'Two faults stacked. The contractor put "ip ospf hello-interval 5" on BRANCH-RTR Gi0/0 only, which also lowered its dead interval to 20 s (4 × hello) while EDGE-RTR kept 10/40. OSPF discards hellos with different timers, so no neighbor ever formed. Behind that, a static route left over from acceptance testing (10.43.10.0/24 via the LTE test router 10.42.10.254, long gone) had administrative distance 1 and beat the OSPF route (110) as soon as OSPF learned it, so replies to the branch died at EDGE-RTR.',
      evidence: '"show ip ospf neighbor" was empty on both routers although the link was up; "show ip ospf interface" read Hello 5, Dead 20 at the branch and Hello 10, Dead 40 at the clinic. After the fix the neighbor went INIT, 2WAY, EXSTART, EXCHANGE, LOADING, FULL ("%OSPF-5-ADJCHG ... from LOADING to FULL, Loading Done"), yet "show ip route 10.43.10.50" said Known via "static", distance 1, and ARP for 10.42.10.254 went unanswered. "show ip ospf database" already held the branch summary LSA for 10.43.10.0: OSPF knew the route, the routing table preferred the static.',
      fix: 'Make the hello and dead intervals match on both ends (remove the branch override, or configure the same values on EDGE-RTR Gi0/3), then remove the stale static route (or turn it into a floating static with a distance above 110). Verify both directions the way users see them: the branch PC opens the records app and dispatch reaches the branch PC.',
      why: 'OSPF neighbors must agree on area ID, subnet and mask (on broadcast links), hello and dead intervals and authentication, and on MTU for the database exchange. A mismatch simply means no neighbor, so you compare both ends with show ip ospf interface (or debug ip ospf hello). The dead interval is also how long a silent failure takes to detect: if the carrier circuit breaks beyond the demarc, EDGE-RTR\'s port stays up and it keeps routing into the dead circuit until four hellos are missed (40 s by default, plus the 5 s SPF delay); the branch side, whose port went down, drops the neighbor at once. Route selection is longest prefix first, then administrative distance (connected 0, static 1, OSPF 110), then the protocol\'s own metric. OSPF cost = 100 Mb/s reference ÷ interface bandwidth, so every link of 100 Mb/s and faster costs 1 unless you raise the reference with auto-cost reference-bandwidth on every router.',
      real: ['Cisco: show ip ospf neighbor · show ip ospf interface [brief] · show ip ospf database · show ip route ospf · show ip protocols · debug ip ospf hello', 'Neighbor states: DOWN, INIT (heard a hello), 2WAY (found itself in the neighbor\'s hello), EXSTART/EXCHANGE (database description), LOADING, FULL. On Ethernet only the DR and BDR go FULL with every router; two DROTHERs stay 2WAY.', 'SSH (TCP 22) is in-band management: it rides the production network, so a routing or ACL change on the far end can cut your own session. Keep a second path (or an out-of-band console) before changing a remote router, and restrict vty access (access-class) to management networks.', 'Faster failure detection: tune hello/dead on both ends (for example 1/4), or use BFD where the platform supports it.'],
      pitfalls: ['Changing OSPF timers on one end only: the adjacency drops and never comes back.', 'Leaving test routes behind: an AD-1 static silently beats any dynamic route for the same prefix.', 'Ethernet adds the wait timer: a freshly connected broadcast link waits about 40 s (the dead interval) before the DR election and the adjacency; "ip ospf network point-to-point" on both ends skips the election on a two-router link.', 'Expecting a 10 Gb/s link to cost less than 1 Gb/s with the default 100 Mb/s reference bandwidth: both cost 1.'],
    },
    outcome(eng) {
      const I = ospfIfaces(eng, eng.s.devices['EDGE-RTR']).find(x => x.name === 'Gi0/3');
      const dead = I?.dead ?? 40;
      return { method: dead === 40 ? 'Matched the OSPF timers at the defaults (hello 10 s, dead 40 s): a silent failure is detected within 40 s' : `Tuned both ends to hello ${I.hello} s, dead ${dead} s: a silent failure is detected within ${dead} s`, detection: dead };
    },
    reference(eng) {
      const p = eng.s.params;
      const run = cli(eng);
      run('BRANCH-RTR', 'enable', 'configure terminal', 'interface g0/0', 'no ip ospf hello-interval', 'end');
      run('EDGE-RTR', 'enable', 'configure terminal', `no ip route ${bnet(p, 0)} 255.255.255.0 ${net(p, 'clinic', 254)}`, 'end');
      eng.advance(40);
    },
  },
  ...HANDOVER.map(handoverMission),
  ...RESPONSES.map(responseMission),
  ...AIRWAVES.map(wirelessMission),
  ...DISTANCE.map(distanceMission),
  ...POWER_LIGHT.map(plantMission),
  ...LOGBOOK.map(operationsMission),
  ...BADGES.map(badgeMission),
  ...FIRST_TRAIN.map(cloudMission),
  ...PLATFORM_VOICES.map(announcementMission),
  ...MORNING_MARKET.map(marketMission),
];

export const ACTS = [
  { id: 0, title: 'ACT 0 · FIRST LIGHT', blurb: 'Five latent faults, one district. Each fix reveals the next layer.' },
  { id: 1, title: 'ACT I · GROWING PAINS', blurb: 'Sector B comes online: loops, relays, subnets, physics and an intruder.' },
  { id: 2, title: 'ACT II · NEW GROUND', blurb: 'The district grows: a second IP stack, and a branch clinic across the river that joins by dynamic routing.' },
  { id: 3, title: 'ACT III · HANDOVER', blurb: 'Eight calls before dawn. Compare symptoms, isolate the fault and verify the repair from each desk.' },
  { id: 4, title: 'ACT IV · MUTUAL AID', blurb: 'Ten linked calls. Work the network and the remote site, then prove both services.' },
  { id: 5, title: 'ACT V · AIRWAVES', blurb: 'Bring the lobby radio online, find clean spectrum and walk the building to measure both directions.' },
  { id: 6, title: 'ACT VI · LONG DISTANCE', blurb: 'Bring a nurse online from home and keep two clinics connected through a carrier cut.' },
  { id: 7, title: 'ACT VII · POWER AND LIGHT', blurb: 'Follow a fiber across town and keep the ward working through a power transfer.' },
  { id: 8, title: 'ACT VIII · THE LOGBOOK', blurb: 'Reconstruct the timeline, catch an overloaded circuit and leave the next shift a tested configuration.' },
  { id: 9, title: 'ACT IX · BADGES', blurb: 'Trace requests from a signed-in desk to the clinic. Keep the right people in and retire missing devices.' },
  { id: 10, title: 'ACT X · FIRST TRAIN', blurb: 'Bring the departure boards at Central Station online, then keep them working through two outage rehearsals.' },
  { id: 11, title: 'ACT XI · PLATFORM VOICES', blurb: 'Send one announcement through Central Station. Keep every word and caption on time as listeners leave and the main encoder fails.' },
  { id: 12, title: 'ACT XII · MORNING MARKET', blurb: 'Build a working network in the station forecourt. Open a second row of stalls while the canal crew takes a cable duct out of service.' },
];

// Checkpoints hold only the standard replay path, immediately before a
// setup. Never cache live saves, player choices or randomized networks.
// A copy every five tickets keeps both the memory cost and repeat work
// low. Older browsers can still rebuild the path without structuredClone.
const replayStarts = new Map();

/** Build the canonical start state for mission index i (earlier missions solved by reference). */
export function buildMissionStart(buildDistrict, Engine, i, params) {
  const standard = params === undefined && buildDistrict === standardDistrict && Engine === DistrictEngine &&
    typeof structuredClone === 'function';
  let start = 0;
  if (standard) for (const key of replayStarts.keys()) if (key <= i && key > start) start = key;
  const eng = new Engine(start ? structuredClone(replayStarts.get(start)) : buildDistrict(params));
  if (!start) {
    eng.converge();
    eng.s.flows = [];
    enableFlows(eng, ['clinic', 'backup']);
  }
  for (let j = start; j < i; j++) {
    MISSIONS[j].setup?.(eng);
    MISSIONS[j].reference(eng);
    eng.advance(5);
    if (standard && (j + 1) % 5 === 0) replayStarts.set(j + 1, structuredClone(eng.s));
  }
  MISSIONS[i].setup?.(eng);
  eng.evaluateFlows();
  saveAllConfigs(eng);
  return eng;
}

export function describeIp(n) { return fmtIp(n); }
