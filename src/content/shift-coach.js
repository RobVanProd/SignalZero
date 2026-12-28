import { iosIs } from '../cli/match.js';
import { FIRST_TRAIN } from './first-train.js';
import { PLATFORM_VOICES } from './platform-voices.js';
import { MORNING_MARKET } from './market.js';
import { RESPONSES } from './response.js';
import { POWER_LIGHT, RESTORE_POE } from './power-light.js';
import { LOGBOOK } from './logbook.js';
import { BADGES, ISOLATE } from './badges.js';
import { AIRWAVES, ADAPTER } from './airwaves.js';
import { DISTANCE, VPN_TESTS, TUNNEL_COMMANDS } from './long-distance.js';
import { VPN, branchReadings, payloadCheck } from '../engine/vpn.js';
import { pendingVpn } from '../game/tunnels.js';
import { SURVEY, evaluateRadio } from '../engine/wireless.js';
import { fieldMission } from '../field/index.js';
import { HANDOVER } from './handover.js';
import { parseDhcpd } from '../engine/parsers/dhcpd.js';
import { parseIp } from '../engine/ipv4.js';

const edge = 'EDGE-RTR', sw = 'ACCESS-SW', dist = 'DIST-SW-B', core = 'CORE-SRV';
const kiosk = 'GUEST-KIOSK', staff = 'STAFF-LAPTOP', desk = 'DISPATCH-01';
const chart = 'curl https://clinic.ops.example/health', portal = 'curl https://portal.example.net/';
const ios = dev => [edge, sw, dist].includes(dev);
const device = (c, dev) => c.eng.s.devices[dev];
const sub = (c, vlan) => device(c, edge).subifs['Gi0/1.' + vlan];
const goal = i => c => c.goal(i);
const step = (id, dev, text, title, how, learned, done) => ({
  id, where: dev, cmd: { dev, text }, title, how, learned, done,
});

function inspect(id, dev, text, title, learned) {
  const prefix = ios(dev) ? 'Use enable from > or end from config mode. ' : '';
  return step(id, dev, text, title, prefix + 'Run ' + text + '.', learned,
    c => c.ran(dev, line => (ios(dev) ? iosIs(line,text) : line.trim().toLowerCase().replace(/\s+/g,' ') === text.toLowerCase())));
}

// Explain consequential commands beside the prompt, while the player can still
// predict what each line will change.
const lineNotes = {
  'permit udp any any eq bootps': 'Allow clients without an address to ask for DHCP on UDP 67.',
  'permit udp 10.42.30.0 0.0.0.255 host 10.42.10.10 eq domain': 'Let the guest /24 query just the clinic resolver on UDP 53.',
  'deny ip 10.42.30.0 0.0.0.255 10.42.0.0 0.0.255.255': 'Block the rest of the site /16 after those exceptions.',
  'permit ip any any': 'Allow remaining destinations before the implicit deny.',
  'ip access-group GUEST-IN in': 'Apply the rules as packets enter from guests.',
  'spanning-tree mode rapid-pvst': 'Select rapid convergence for each VLAN.',
  'spanning-tree vlan 1-4094': 'Turn loop prevention back on across all VLANs.',
  'ip dhcp snooping vlan 30': 'Limit filtering to the guest VLAN.',
  'no ip dhcp snooping information option': 'Keep this relay compatible by omitting Option 82.',
  'ip dhcp snooping trust': 'Accept server replies arriving from the relay on this uplink.',
  'ipconfig /release': 'Discard the old address and gateway.',
  'ipconfig /renew': 'Ask for a valid lease on this network.',
};

function repair(id, dev, commands, title, learned, done, edit) {
  const lines = (ios(dev) ? 'configure terminal · ' : '') + commands;
  const how = edit || (ios(dev) ? 'Start at #. Use enable from > or end from config mode. ' : '') + 'Enter the lines in order. On mobile, tap Goals.';
  const commandsToRun = lines.split(' · ');
  return { ...step(id, dev, commandsToRun[0], title, how, learned, done), must: true, lines: commandsToRun, lineNotes };
}

// Verification follows the campaign's current evidence, including proof lost after a regression.
function verify(dev, text = chart, how = 'Request the health page from the affected desk. Look for a healthy response.', index = 0) {
  return { ...step('verify' + (index || ''), dev, text, 'Prove the repair', how, '', c => c.proof(index)), proof: index, must: true };
}

const renew = (dev, done) => repair('renew', dev, 'ipconfig /release · ipconfig /renew', 'Get a fresh lease',
  'Release discards the old lease. The new discovery reaches servers on the current broadcast domain or through its relay.', done);
const rapid = dev => repair('rapid-' + dev, dev, 'spanning-tree mode rapid-pvst · spanning-tree vlan 1-4094 · end',
  'Enable rapid spanning tree on ' + dev, 'Rapid convergence needs both switches to participate. One path can block data while remaining available as a spare.',
  c => { const s = device(c, dev).stp; return s.mode === 'rapid-pvst' && !s.disabled.some(([a, b]) => a <= 10 && b >= 10); });

export const SHIFT_COACH = {
  M05: [
    inspect('lease', kiosk, 'ipconfig /all', 'Read the guest address', '10.42.10.x belongs to the clinic. A guest should be on 10.42.30.x. Find where the access point plugs in.'),
    inspect('vlan', sw, 'show vlan brief', 'Locate Gi0/6', 'An access port assigns incoming untagged frames to its VLAN. Gi0/6 puts the lobby in the same broadcast domain as records.'),
    repair('move', sw, 'interface g0/6 · switchport access vlan 30 · end', 'Move the AP to VLAN 30',
      'The Wi-Fi link stayed up. The kiosk still remembers its old IP settings, so force a fresh discovery.', c => device(c, sw).ports['Gi0/6'].accessVlan === 30),
    renew(kiosk, goal(0)),
    inspect('exposure', kiosk, chart, 'Can a guest still read records?', 'A router can forward between VLANs. Segmentation also needs a policy at the guest entrance. ACLs use the first matching rule.'),
    repair('filter', edge, 'ip access-list extended GUEST-IN · permit udp any any eq bootps · permit udp 10.42.30.0 0.0.0.255 host 10.42.10.10 eq domain · deny ip 10.42.30.0 0.0.0.255 10.42.0.0 0.0.255.255 · permit ip any any · exit · interface g0/1.30 · ip access-group GUEST-IN in · end',
      'Permit DHCP and DNS before denying internal traffic', 'The wildcard 0.0.0.255 ignores the last octet. Guests can ask for a lease and resolve names, then the deny protects the site. The final permit lets internet traffic out.',
      c => c.goal(1) && c.goal(2) && c.goal(3)),
    verify(kiosk, chart, 'A failed request is the expected result. Prove records are closed.'),
    verify(kiosk, portal, 'Now prove the public portal still opens. Blocking everything would strand visitors.', 1),
  ],
  M06: [
    inspect('loop', sw, 'show spanning-tree vlan 10', 'Who blocks the spare riser?', 'With two paths and no spanning tree, broadcasts circulate repeatedly. Ethernet frames have no hop limit.'),
    rapid(sw), rapid(dist),
    verify('NURSE-STATION', chart, 'Allow the switches to settle, then test from the ward. Watch which link takes over if a riser fails.'),
  ],
  M07: [
    inspect('lease', staff, 'ipconfig /all', 'Look for a lease', '169.254.x.x is self-assigned. A DHCP Discover is a broadcast. What carries it past the staff router?'),
    inspect('compare', edge, 'show running-config interface g0/1.30', 'Inspect a working relay', 'The guest gateway forwards DHCP to 10.42.10.10. Look for the same helper on the interface where staff broadcasts arrive.'),
    inspect('staff', edge, 'show running-config interface g0/1.20', 'Compare the staff gateway', 'A helper on another VLAN never hears staff broadcasts. Put it on the client-facing subinterface.'),
    repair('relay', edge, 'interface g0/1.20 · ip helper-address 10.42.10.10 · end', 'Relay to CORE-SRV',
      'The relay includes its own subnet address so the server can select the staff pool.', c => sub(c, 20).helpers.includes(parseIp('10.42.10.10'))),
    repair('renew', staff, 'ipconfig /renew', 'Request a lease', 'A staff lease supplies a local address, gateway and DNS server. Test all three with one named HTTPS request.', goal(0)),
    verify(staff),
  ],
  M08: [
    inspect('pool', core, 'journalctl -u isc-dhcp-server | grep -i free', 'Look for exhausted scopes', 'A pool from .10 through .30 serves 21 cameras. A /27 leaves five host bits, so even its full usable range is only 32 minus 2.'),
    { id: 'plan', open: 'map:ipam', title: 'Find a free /26', how: 'Open Map → IPAM. Locate the door block at 10.42.40.64/27. Which 64-address block comes next?',
      learned: 'Six host bits give 62 usable addresses. The .128–.191 block avoids the doors. Reserve .128 for the network, .191 for broadcast and .129 for the router.' },
    repair('gateway', edge, 'interface g0/1.40 · ip address 10.42.40.129 255.255.255.192 · end', 'Give VLAN 40 a /26',
      'The router now relays from the new subnet. Match its mask and gateway in the DHCP scope.', c => sub(c, 40).ip?.len <= 26),
    { ...step('scope', core, 'nano /etc/dhcp/dhcpd.conf', 'Edit only the camera block',
      'Use subnet 10.42.40.128 netmask 255.255.255.192 { then range 10.42.40.140 10.42.40.190; and option routers 10.42.40.129; Keep the other lines and closing brace. Save and exit.',
      'The pool includes both endpoints, so 190 − 140 + 1 gives 51 leases. Check syntax before restarting.',
      c => { const p = parseDhcpd(c.file(core, '/etc/dhcp/dhcpd.conf')); return p.ok && p.cfg.subnets.some(s => s.len <= 26 && s.net === parseIp('10.42.40.128')); }), must: true },
    step('test', core, 'dhcpd -t -cf /etc/dhcp/dhcpd.conf', 'Check the file', 'Run the syntax test. Fix any reported line in nano and test again.', 'The file parses. The running service still needs to read it.', c => c.ev(e => e.type === 'configtest' && e.what === 'dhcpd' && e.ok)),
    repair('restart', core, 'systemctl restart isc-dhcp-server', 'Load the new pool', 'Clients keep their existing leases. Cycle only the camera port to trigger immediate requests in this lab.',
      c => { const s = device(c, core).services['isc-dhcp-server']; return s.active && s.cfg.subnets.some(x => x.net === parseIp('10.42.40.128')); }),
    repair('bounce', dist, 'interface g0/4 · shutdown · no shutdown · end', 'Reconnect the camera fleet', 'The server rejects stale addresses so the cameras discover the new pool.', goal(0)),
    verify(core, 'dhcp-lease-list', 'Confirm all 50 cameras have addresses and check the feed count.'),
  ],
  M09: [
    inspect('loss', desk, 'pathping backup.example.net', 'Find where loss begins', 'Loss starting on the first routed hop points to the local path. Compare both ends of the uplink.'),
    inspect('half', sw, 'show interfaces g0/1', 'Check switch duplex and collisions', 'The half-duplex end listens before sending and counts collisions. Compare the router’s duplex and frame errors.'),
    inspect('full', edge, 'show interfaces g0/1', 'Check the far end', 'Forced full duplex at 100 Mb/s leaves the auto side able to detect speed but guessing half duplex. Damaged frames drive retransmission and jitter.'),
    repair('auto', edge, 'interface g0/1 · speed auto · duplex auto · end', 'Let both ends negotiate', 'Watch new loss and call quality. Old error counters can survive a successful repair.', c => c.goal(0) && c.goal(1)),
    verify(desk, 'pathping backup.example.net', 'Repeat the measurement. Look for zero loss, or place a test call from the phone.'),
  ],
  M10: [
    inspect('lease', kiosk, 'ipconfig /all', 'Identify the DHCP server', '192.168.8.1 is outside the approved address plan. A successful lease can still direct users to the wrong gateway.'),
    inspect('snooping', sw, 'show ip dhcp snooping', 'Which ports can send offers?', 'DHCP snooping filters server replies at untrusted ports. Trust the uplink toward the relay. Leave lobby jacks untrusted.'),
    repair('trust', sw, 'ip dhcp snooping · ip dhcp snooping vlan 30 · no ip dhcp snooping information option · interface g0/1 · ip dhcp snooping trust · end',
      'Protect VLAN 30', 'Here the relay expects no added Option 82. New offers are filtered, but the old lease can remain on the kiosk.', goal(2)),
    renew(kiosk, goal(0)),
    verify(kiosk, 'ipconfig /renew', 'Prove the approved server can still renew a guest lease.'),
    verify(kiosk, portal, 'Open the portal. Watch what happens if the rogue moves to another lobby jack.', 1),
  ],
};

for (const t of HANDOVER) {
  SHIFT_COACH[t.id] = [
    ...t.probes.map((p, i) => inspect('probe-' + i, ...p)),
    ...[t.repair, t.second].filter(Boolean).map(([dev, lines, title], i) => repair('fix-' + i, dev, lines, title, t.why, goal(i), t.edit)),
    ...t.checks.map(([dev, url], i) => verify(dev, 'curl ' + url, 'Test from ' + dev + ' after the repairs. Look for HTTP 200.', i)),
  ];
}

// Give the player a prediction to test before any console output or repair is revealed.
export const FIELD_NOTES = {
  M01: 'A link light tells you two interfaces have established a physical connection. If every service beyond one cable fails, which two lights would you compare?',
  M02: 'DHCP lends a client an address, mask, gateway and usually DNS settings. On Windows a 169.254 address is a clue that the client had to choose its own. What would you expect on the lease line?',
  M03: 'DNS maps a name to an address. A cached answer can outlive a server move. If ping succeeds, how could you tell which machine replied?',
  M04: 'A router chooses the most specific matching route. The default route covers everything left over. Where would a trace stop if that route disappeared?',
  M05: 'A VLAN separates broadcasts. A router can still carry traffic between VLANs. Which two requests would prove visitors can browse the internet without reading patient records?',
  M06: 'Switches flood broadcasts. A second cable can send the same frame around again indefinitely. Spanning tree holds one path in reserve. What should happen if the active path breaks?',
  M07: 'A new client broadcasts before it has an address. Routers normally keep broadcasts local. A DHCP relay can carry the request to a server. Which interface hears the client first?',
  M08: 'Each extra host bit doubles the address block. A /27 leaves five bits and 32 addresses, with two reserved. How many host bits would cover fifty cameras and a gateway?',
  M09: 'Full duplex lets both ends transmit at once. Half duplex requires taking turns. If only one side waits, which end would report collisions?',
  M10: 'More than one DHCP server can answer a broadcast. A client may accept the wrong offer. Which lease field would tell you who answered?',
  M11: 'Dual stack gives each address family its own routes. IPv6 hosts learn a default router from router advertisements. Would a successful IPv4 test prove the new path works?',
  M12: 'OSPF routers exchange hello packets before sharing routes. Learning a route and choosing it are separate decisions. What would you check after the two routers become neighbors?',
  M13: 'A cable can be intact while the switch keeps a port disabled. What status would distinguish that from an unplugged cord?',
  M14: 'An access port places a device in one VLAN. A trunk can carry several tagged VLANs over the same cable. Does a working staff laptop prove that every tag can cross?',
  M15: 'A host can answer an echo request while one of its services is down. Compare a ping by address with a fresh DNS query. What would each result prove?',
  M16: 'A browser needs an address, a TCP connection and a TLS handshake before it can request a secure page. It resolves a name, then gets “Connection refused.” What can you conclude?',
  M17: 'Port address translation lets private clients share a public IPv4 address. The router remembers which socket belongs to each client. What if the router forwards a packet with its private source unchanged?',
  M18: 'A server replies directly to a neighbor on its subnet and uses a gateway for distant clients. Which test would still pass if the server lost its gateway?',
  M19: 'IPv6 uses Neighbor Discovery to find a next hop on the local link. Can an address be in the right subnet even when no device owns it?',
  M20: 'The ward has no link. Dispatch reaches the server but gets a refusal. If you restore only the web service, which desk should recover?',
};

// The network and the remote service have separate evidence. Opening the
// controller proves neither. Skipping a diagnostic never prevents a solution.
for (const t of RESPONSES) {
  const spec = fieldMission(t.field);
  FIELD_NOTES[t.id] = t.prompt;
  const fixes = t.fixes.map(([dev, lines, title], i) => {
    const first = i === 0 && t.fixes.length > 1;
    const done = !first ? goal(0) : t.id === 'M22'
      ? c => device(c, dist).ports['Gi0/2'].accessVlan === 10
      : c => c.eng.s.flowState['branch-share']?.ok && c.eng.s.flowState.branch?.ok;
    const s = repair('repair-' + i, dev, lines, title, first ? t.probes[i].at(-1) : t.why, done);
    if (t.wait && !i) s.how += ' ' + t.wait;
    return s;
  });
  SHIFT_COACH[t.id] = [
    ...t.probes.map((p, i) => inspect('probe-' + i, ...p)), ...fixes,
    { id: 'remote', title: 'Work the remote site', where: 'WALL', how: 'Use M → Remote site or E at the service wall. Read the order and deploy the settings for ' + spec.tool + '.', done: goal(1), must: true, learned: spec.takeaway },
    { id: 'site-proof', title: 'Test the site', where: 'WALL', how: 'In M → Remote site, press Test site. A green instrument still needs a user test over the restored link.', proof: 0, must: true, done: c => c.proof(0), learned: 'The site and its carrier passed together. Confirm service from the local end too.' },
    ...t.tests.map((u, i) => u.line ? verify(u.dev, u.line, 'Repeat the user test from ' + u.dev + ' after all changes.', i + 1) :
      { id: 'proof-' + i, title: 'Check the live service', where: u.dev, how: u.action, proof: i + 1, must: true, done: c => c.proof(i + 1), learned: '' }),
  ];
}

for (const item of AIRWAVES) {
  FIELD_NOTES[item.id] = item.prompt;
  const stops = item.walk ? SURVEY : [];
  SHIFT_COACH[item.id] = [
    inspect('adapter', kiosk, ADAPTER, 'Read the wireless adapter', item.observation),
    ...(item.wired ? [
      inspect('wired', sw, 'show interfaces status', 'Check the Ethernet uplink', 'Gi0/6 is disabled. An externally powered radio can keep advertising after its cable stops carrying traffic.'),
      repair('ethernet', sw, 'interface g0/6 · no shutdown · end', 'Restore the wired port',
        'Now the AP can bridge frames onto the guest VLAN. Inspect the channel next.', c => c.eng.portUp('GUEST-AP', 'eth0')),
    ] : []),
    { id: 'tune', title: 'Tune the lobby radio', where: 'WALL', must: true,
      how: 'Use M → Wireless. ' + item.experiment + ' Apply settings to change the live radio.',
      learned: item.why, done: c => {
        const r = evaluateRadio(c.eng.s.wlan);
        return r.identity && r.capacity && r.coverage;
      } },
    ...stops.map((p, i) => ({
      id: 'walk-' + i, title: 'Measure at ' + p.name, where: p.id, must: true, proof: i,
      how: 'Go to ' + p.name + '. Press M → Wireless and take a sample there. The controller also offers quick travel.',
      learned: 'The weaker direction must reach at least −67 dBm here. A sample proves only the current settings.',
      done: c => c.proof(i),
    })),
    verify(kiosk, ADAPTER, 'Confirm the kiosk is connected. Compare the channel and link rate with the controller.', stops.length),
    verify(kiosk, portal, 'From the same kiosk, fetch the public page. Look for HTTP 200.', stops.length + 1),
  ];
}

for (const t of DISTANCE) {
  FIELD_NOTES[t.id] = t.prompt;
  const live = ({ eng }) => {
    const v = eng.s.vpn;
    if (!v || pendingVpn(v)) return false;
    if (t.phase === 0) return eng.s.flowState.oncall.ok;
    if (t.phase === 1) return v.config.route === VPN.full && v.config.dns === VPN.dns;
    if (t.phase === 2) return branchReadings(eng).site && v.config.returnNet === VPN.local;
    return payloadCheck(v).ok && v.config.route === VPN.full && v.config.peer === VPN.annex && v.config.returnNet === VPN.local;
  };
  SHIFT_COACH[t.id] = [
    ...(t.inspect ? [inspect('read-path', t.desk ? desk : edge, t.inspect, t.desk ? 'Try a larger echo' :
      t.phase === 1 ? 'Read the remote handoff' : 'Read the installed routes', t.observation)] : []),
    { id: 'policy', title: 'Check the tunnel profile', where: 'WALL', must: true,
      how: 'Open M → Tunnels. ' + t.adjust + ' Apply the profile.', learned: t.why, done: live },
    ...(t.lines ? [repair('routing', edge, t.lines.join(' · '), t.cliTitle, t.why, goal(t.phase === 1 ? 1 : 0))] : []),
    ...t.tests.map((test, i) => TUNNEL_COMMANDS[test] ?
      verify(desk, TUNNEL_COMMANDS[test], test === 'over' ?
        'Confirm that the next byte exceeds the path limit. The expected result is a fragmentation warning.' :
        'Run the echo test from dispatch after completing the repair.', i) :
      { id: 'vpn-' + test, title: VPN_TESTS[test], proof: i, where: 'WALL', must: true, done: c => c.proof(i),
        how: 'Open M → Tunnels. Press ' + VPN_TESTS[test] + '. ' +
          (test === 'cut' ? 'This removes the carrier only on a copy and repeats the service checks.' :
            'Read the returned path and result. Repeat the checks if you change a setting.'), learned: '' }),
  ];
}

const wallProof = (t,tab,key) => t.tests.map((test,i) =>
  test.cmd ? verify(test.where,test.cmd,test.how,i) : {
    id:key+'-'+i,title:test.title,proof:i,where:test.where,must:true,done:c=>c.proof(i),
    how:(test.test ? 'Open M → '+tab+'. Press '+test.title+'. ' : '')+test.how,learned:'',
  });

for (const t of POWER_LIGHT) {
  FIELD_NOTES[t.id] = t.prompt;
  const atRack = (id, title, how, learned, done) => ({ id, title, where:'WALL', must:true,
    how:'Open M → Plant. ' + how, learned, done });
  const actions = t.phase === 3 ? [repair('supply', dist, RESTORE_POE.join(' · '),
    'Enable power detection', t.why, goal(0))] : t.phase === 1 ? [
      atRack('cross','Connect transmit to receive','Use Cross pair. Compare the two receiver margins.',t.observation, goal(0)),
      atRack('locate','Locate the excess loss','Take a new trace. Find the event larger than 0.5 dB.',
        'The drop at 0.03 km is a connector 30 meters from this end. The cable continues past it.',
        c => c.ev(e => e.type === 'plant-test' && e.test === 'trace')),
      atRack('service','Recover the margin','Request isolated cleaning at 30 m. Read both margins again.',t.why, goal(1)),
    ] : [atRack('plant', ['Match the modules','','Pair the wavelengths','','Assign protected outlets'][t.phase],
      t.adjust,t.why,goal(0))];
  SHIFT_COACH[t.id] = [
    ...(t.inspect ? [inspect('inspect', ...t.inspect, t.observation)] : []),
    ...actions,
    ...wallProof(t,'Plant','plant'),
  ];
}

for (const t of LOGBOOK) {
  FIELD_NOTES[t.id] = t.prompt;
  SHIFT_COACH[t.id] = [
    ...(t.inspect ? [inspect('inspect', ...t.inspect, t.observation)] : []),
    t.lines ? repair('settings',edge,t.lines.join(' · '),t.fixTitle,t.why,goal(0)) :
      { id:'manager',title:t.fixTitle,where:'WALL',must:true,
        how:'Open M → Operations. ' + t.walkthrough + ' Apply the settings.',learned:t.why,
        done:c => c.goal(0) && c.goal(1) },
    ...wallProof(t,'Operations','desk'),
  ];
}

for (const t of BADGES) {
  FIELD_NOTES[t.id] = t.prompt;
  const actions = t.phase === 3 ? [
    repair('isolate',sw,ISOLATE.join(' · '),t.fixTitle,
      'The wired address ends in 6101. The survey can still hear a transmitter using its own power.',goal(0)),
    {id:'collect',title:'Recover the spare',where:'WALL',must:true,
      how:'Open M → Access. Find the tag outside the installation order. Request collection by the crew.',learned:t.why,done:goal(1)},
  ] : [
    {id:'access',title:t.fixTitle,where:'WALL',must:true,
      how:'Open M → Access. ' + t.walkthrough, learned:t.why,done:goal(0)},
  ];
  SHIFT_COACH[t.id] = [
    inspect('inspect',...t.inspect,t.observation),
    ...actions,
    ...wallProof(t,'Access','access'),
  ];
}

for (const t of FIRST_TRAIN) {
  FIELD_NOTES[t.id] = t.prompt;
  SHIFT_COACH[t.id] = [
    inspect('inspect',...t.inspect,t.observation),
    {id:'cloud',title:t.fixTitle,where:'WALL',must:true,
      how:'Open M → Cloud. ' + t.walkthrough,learned:t.why,done:goal(0)},
    ...wallProof(t,'Cloud','station'),
  ];
}

for (const t of PLATFORM_VOICES) {
  FIELD_NOTES[t.id] = t.prompt;
  SHIFT_COACH[t.id] = [
    inspect('inspect',...t.inspect,t.observation),
    {id:'audio',title:t.fixTitle,where:'WALL',must:true,
      how:'Open M → Audio. ' + t.walkthrough,learned:t.why,done:goal(0)},
    ...wallProof(t,'Audio','audio'),
  ];
}

for (const t of MORNING_MARKET) {
  FIELD_NOTES[t.id] = t.prompt;
  SHIFT_COACH[t.id] = [
    inspect('inspect',...t.inspect,t.observation),
    {id:'market',title:t.fixTitle,where:'WALL',must:true,
      how:'Open M → Market. '+t.walkthrough,learned:t.why,done:goal(0)},
    ...wallProof(t,'Market','market'),
  ];
}
