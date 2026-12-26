import { SHIFT_COACH } from './shift-coach.js';
// Step-by-step coach for the first incidents. Each step says what to do, where, and why; it is ticked off by
// observing what the player actually did (commands, opened stations, engine state), never by a button.
// Steps are guidance, not gates: the incident is still won by the behavioural checks in missions.js.
//
// step = { id, title, how, where?, cmd?: { dev, text }, done(ctx) -> bool, learned, basic? }
//   learned  what the result means: text, or (ctx) -> text when more than one repair is accepted
//   open   instead of done: the place to open ('map:ipam' is a tab of the map). Being there is no finding, so this is
//          ticked in its turn only: opening a later place early must not give away what the steps before it find out
//   must   a repair: the coach never moves past it until it is made (diagnostic steps may be skipped)
//   where  station id the HUD marker points at
//   cmd    the exact command to type (shown as a fill-in chip in that device's console)
//   basic  controls lesson, auto-skipped once the player has finished it in any campaign
import { parseDhcpd } from '../engine/parsers/dhcpd.js';
import { parseZone } from '../engine/parsers/zone.js';
import { parseIp, fmtIp } from '../engine/ipv4.js';
import { net } from './district.js';
import { parseIp6 } from '../engine/ipv6.js'; // ---- ipv6
import { ospfIfaces } from '../engine/ospf.js'; // ---- ospf (Act II)

/** Interface token in canonical short form: g0/1, gi0/1, GigabitEthernet0/1 -> g0/1. */
function ifTok(t) {
  const m = /^([a-z]+)-?(\d+(?:\/\d+)*(?:\.\d+)?)$/i.exec(t);
  return m ? m[1][0].toLowerCase() + m[2] : null;
}

/**
 * True when an IOS command line is the target command, allowing IOS unique-prefix abbreviations
 * ("sh int stat"), interface short names, a leading "do", and anything after a pipe.
 */
export function iosIs(line, target) {
  const clean = String(line).toLowerCase().split('|')[0].trim().replace(/^do\s+/, '').replace(/\b([a-z]+)\s+(\d+\/\d+)/g, '$1$2');
  const a = clean.split(/\s+/).filter(Boolean);
  const b = target.toLowerCase().split(/\s+/);
  if (a.length < b.length) return false;
  return b.every((w, i) => (/\d/.test(w) ? ifTok(a[i]) === ifTok(w) || a[i] === w : a[i].length >= Math.min(2, w.length) && w.startsWith(a[i])));
}

const wordsIs = (line, re) => re.test(String(line).trim());

const B = {
  look: {
    id: 'look', basic: true, title: 'Look around',
    how: { desktop: 'Click anywhere on the 3D view to take control of the mouse, then move the mouse to look. Esc gives the mouse back.', touch: 'Drag on the right half of the screen to look around.' },
    done: c => c.app.lookTravel > 1.2,
    learned: 'The small diamond in the middle of the screen is your aim. Whatever it points at, you can use with E (or USE on touch).',
  },
  walk: {
    id: 'walk', basic: true, title: 'Walk',
    how: { desktop: 'Hold W to walk forward; A, S and D strafe and back up.', touch: 'Push the stick in the bottom-left corner to walk.' },
    done: c => c.app.walkTravel > 1.5,
    learned: 'You can walk anywhere in the operations center. The racks are along the left wall, and the dispatch desk is in front of the window. The lobby is the corner room to the right of where you started.',
  },
  map: {
    id: 'map', basic: true, title: 'Open the network map',
    how: { desktop: 'Press M. The map shows every device and cable. Its QUICK TRAVEL tab walks you to any device. Close it with Esc.', touch: 'Tap the network symbol at the top right. The map shows every device and cable; QUICK TRAVEL walks you to any device. Close it with ×.' },
    open: 'map',
    learned: 'On the map, lines are cables: solid blue = working, red dashed = down. Look at EDGE-RTR, the router to the internet: no line joins it to ACCESS-SW, the switch every clinic device plugs into. That missing line is tonight\'s first problem.',
  },
};

export const COACH = {
  ...SHIFT_COACH,
  M01: [
    B.look, B.walk, B.map,
    {
      id: 'open-sw', title: 'Open the switch console', where: 'ACCESS-SW',
      how: 'Follow the orange marker to RACK B and point at the ACCESS-SW switch until it says "PRESS E", then press E. (Or: M → Quick travel → ACCESS-SW, then E.)',
      open: 'ACCESS-SW',
      learned: 'You are on the switch\'s serial console, just as you would be with a console cable. Every device in the clinic plugs into this switch.',
    },
    {
      id: 'enable', title: 'Enter privileged mode', where: 'ACCESS-SW', cmd: { dev: 'ACCESS-SW', text: 'enable' },
      how: 'Type enable and press Enter.',
      done: c => c.ran('ACCESS-SW', l => iosIs(l, 'enable')),
      learned: 'The prompt changed from ">" to "#": privileged EXEC mode. Many show commands also work without it, but cable tests, the log, the configuration and every change need it.',
    },
    {
      id: 'status', title: 'Check which ports have a link', where: 'ACCESS-SW', cmd: { dev: 'ACCESS-SW', text: 'show interfaces status' },
      how: 'Type show interfaces status (the quick command chip fills it in for you).',
      done: c => c.ran('ACCESS-SW', l => iosIs(l, 'show interfaces status')),
      learned: 'Gi0/1, the uplink to the router, says "notconnect": no electrical link at all. That is Layer 1, the physical layer. Nothing above it (addresses, routing, apps) can work until it is fixed.',
    },
    {
      id: 'tdr-run', title: 'Test the cable on Gi0/1', where: 'ACCESS-SW', cmd: { dev: 'ACCESS-SW', text: 'test cable-diagnostics tdr interface g0/1' },
      how: 'Type test cable-diagnostics tdr interface g0/1. The switch sends pulses down the cable and times the echoes (a TDR test).',
      done: c => c.ran('ACCESS-SW', l => iosIs(l, 'test cable-diagnostics tdr interface g0/1')),
      learned: 'The test is running. Cisco prints the results with a separate show command.',
    },
    {
      id: 'tdr-show', title: 'Read the cable test result', where: 'ACCESS-SW', cmd: { dev: 'ACCESS-SW', text: 'show cable-diagnostics tdr interface g0/1' },
      how: 'Type show cable-diagnostics tdr interface g0/1. The word "interface" is required.',
      done: c => c.ran('ACCESS-SW', l => iosIs(l, 'show cable-diagnostics tdr interface g0/1')),
      learned: 'All four pairs are "Open" about 2 m away. "Open" means the copper ends there with nothing attached. The cable from this switch port runs about 2 m to the patch panel in RACK C, so the cable is fine: nothing is plugged into the front of the panel. The day tech removed a patch cord.',
    },
    {
      id: 'go-patch', title: 'Go to the patch panel', where: 'PATCH',
      how: 'Close the console (Esc or ×). Turn to RACK C next to the switch, point at the PATCH PANEL and press E. (Or: M → Quick travel → Patch panel, then E.)',
      open: 'PATCH',
      learned: 'Each port on the front of the panel is permanently wired, behind the panel, to the device on its label. You fix this by plugging a patch cord into the front.',
    },
    {
      id: 'patch', must: true, title: 'Plug in the patch cord', where: 'PATCH',
      how: 'Click P01 "EDGE-RTR Gi0/1 · LAN", then click P04 "ACCESS-SW Gi0/1 · uplink". If you pick the wrong port, click a cord\'s port to unplug it. P03 and P06 are console ports: same plug, but no Ethernet.',
      done: c => c.goal(0),
      learned: 'Link light ON: the router and switch negotiated 1000 Mb/s full duplex. A link light proves the cable, not the network above it, so check it from a device.',
    },
    {
      id: 'verify', title: 'Prove it from the switch', where: 'ACCESS-SW', cmd: { dev: 'ACCESS-SW', text: 'show interfaces status' },
      how: 'Close the panel, open ACCESS-SW again and run show interfaces status. Gi0/1 should now say "connected".',
      done: () => false,
      learned: '',
    },
  ],

  M02: [
    {
      id: 'open-pc', title: 'Go to the dispatch PC', where: 'DISPATCH-01',
      how: 'Follow the marker to the dispatch desk in front of the window and press E on the PC.',
      open: 'DISPATCH-01',
      learned: 'This is the user\'s Windows PC. Start troubleshooting where the user is: see what the PC itself thinks.',
    },
    {
      id: 'ipconfig', title: 'Look at the PC\'s address', where: 'DISPATCH-01', cmd: { dev: 'DISPATCH-01', text: 'ipconfig /all' },
      how: 'Type ipconfig /all.',
      done: c => c.ran('DISPATCH-01', l => wordsIs(l, /^ipconfig\s+\/all\b/i)),
      learned: '"Autoconfiguration IPv4 Address 169.254.x.x" is APIPA: Windows asked for an address by DHCP, nobody answered, so it made one up. 169.254 addresses cannot leave the local cable. The clinic\'s DHCP server is CORE-SRV.',
    },
    {
      id: 'open-srv', title: 'Open the DHCP server', where: 'CORE-SRV',
      how: 'Close the PC (Esc). Go to RACK D and press E on the server KVM screen, or M → Quick travel → CORE-SRV.',
      open: 'CORE-SRV',
      learned: 'CORE-SRV is an Ubuntu Linux server running two services: ISC DHCP (isc-dhcp-server) and DNS (named).',
    },
    {
      id: 'status', title: 'Is the DHCP service running?', where: 'CORE-SRV', cmd: { dev: 'CORE-SRV', text: 'systemctl status isc-dhcp-server' },
      how: 'Type systemctl status isc-dhcp-server.',
      done: c => c.ran('CORE-SRV', l => /^(sudo\s+)?systemctl\s+status\s+isc-dhcp-server\b/i.test(l.trim())),
      learned: '"Active: failed". The service crashed, so DHCP requests reach the server but nothing is listening. Next: find out why it stopped.',
    },
    {
      id: 'journal', title: 'Read why it stopped', where: 'CORE-SRV', cmd: { dev: 'CORE-SRV', text: 'journalctl -u isc-dhcp-server' },
      how: 'Type journalctl -u isc-dhcp-server to read the service\'s log.',
      done: c => c.ev(e => e.type === 'journal' && e.host === 'CORE-SRV' && /dhcp/.test(e.unit || '')),
      learned: 'Read from the top: the first error is the one that counts. "dhcpd.conf line 14: semicolon expected." Line 14 is only a "}". A parser reports where it noticed the problem, so the ";" is missing at the end of line 13. The errors after it are usually fallout: without that ";" the parser lost its place.',
    },
    {
      id: 'edit', must: true, title: 'Fix the config file', where: 'CORE-SRV', cmd: { dev: 'CORE-SRV', text: 'nano /etc/dhcp/dhcpd.conf' },
      how: 'Type nano /etc/dhcp/dhcpd.conf. Add the missing ";" at the end of line 13, then save with Ctrl+O and Enter, and exit with Ctrl+X (or use the buttons at the bottom of the editor).',
      done: c => { const t = c.file('CORE-SRV', '/etc/dhcp/dhcpd.conf'); return t !== null && parseDhcpd(t).ok; },
      learned: 'Saved. A changed config file does nothing until the service reads it again.',
    },
    {
      id: 'test', title: 'Test the config before starting', where: 'CORE-SRV', cmd: { dev: 'CORE-SRV', text: 'dhcpd -t -cf /etc/dhcp/dhcpd.conf' },
      how: 'Type dhcpd -t -cf /etc/dhcp/dhcpd.conf. It checks the file without starting anything.',
      done: c => c.ev(e => e.type === 'configtest' && e.host === 'CORE-SRV' && e.what === 'dhcpd' && e.ok),
      learned: 'No errors. Always test a config before (re)starting a service; otherwise it just fails again, and now you have two problems.',
    },
    {
      id: 'start', must: true, title: 'Start the DHCP service', where: 'CORE-SRV', cmd: { dev: 'CORE-SRV', text: 'systemctl start isc-dhcp-server' },
      how: 'Type systemctl start isc-dhcp-server. It prints nothing, whether the service stays up or not, so look: systemctl status isc-dhcp-server.',
      done: c => c.ev(e => e.type === 'systemctl' && e.host === 'CORE-SRV' && /dhcp/.test(e.unit || '') && e.active),
      learned: 'Running. The server answers requests now, but the PC gave up earlier and will only retry every few minutes. Make it ask now.',
    },
    {
      id: 'renew', title: 'Get the PC a real address', where: 'DISPATCH-01', cmd: { dev: 'DISPATCH-01', text: 'ipconfig /renew' },
      how: 'Go back to DISPATCH-01 and type ipconfig /renew.',
      done: c => c.goal(0),
      learned: 'The PC went through DORA: Discover (broadcast), Offer, Request, Ack. It now has a 10.42.10.x address, a gateway and a DNS server from CORE-SRV.',
    },
    {
      id: 'verify', title: 'Confirm the lease', where: 'DISPATCH-01', cmd: { dev: 'DISPATCH-01', text: 'ipconfig /all' },
      how: 'Type ipconfig /all and check "DHCP Server" and "IPv4 Address".',
      done: () => false, learned: '',
    },
  ],

  M03: [
    {
      id: 'lookup', title: 'Ask DNS where the clinic app is', where: 'DISPATCH-01', cmd: { dev: 'DISPATCH-01', text: 'nslookup clinic.ops.example' },
      how: 'At DISPATCH-01 type nslookup clinic.ops.example. nslookup asks the DNS server directly.',
      done: c => c.ev(e => e.type === 'dns' && e.host === 'DISPATCH-01' && /clinic\.ops\.example/.test(e.name || '')),
      learned: 'DNS (CORE-SRV, 10.42.10.10) answers 10.42.10.99. Is that really the clinic app? Compare with the documentation.',
    },
    {
      id: 'ipam', title: 'Check the documentation', where: 'HOLO',
      how: 'Press M (or use the network table) and open the IPAM & DOCS tab. Find 10.42.10.99 and CLINIC-APP.',
      open: 'map:ipam',
      learned: '10.42.10.99 is CLINIC-OLD, decommissioned but still powered on. CLINIC-APP lives at 10.42.10.20. The DNS record is stale: it still points at the old server.',
    },
    {
      id: 'edit', must: true, title: 'Fix the DNS record', where: 'CORE-SRV', cmd: { dev: 'CORE-SRV', text: 'nano /etc/bind/db.ops.example' },
      how: 'On CORE-SRV type nano /etc/bind/db.ops.example. Change the "clinic" A record to 10.42.10.20 and add 1 to the serial number. Save (Ctrl+O, Enter) and exit (Ctrl+X).',
      done: c => {
        const t = c.file('CORE-SRV', '/etc/bind/db.ops.example');
        if (c.goal(0)) return true; // repaired another way, for example with a CNAME
        if (t === null) return false;
        const z = parseZone(t, 'ops.example');
        const a = z.ok ? z.records.filter(r => r.type === 'A' && r.name === 'clinic.ops.example') : [];
        return a.length > 0 && a.every(r => r.addr === parseIp(net(c.eng.s.params, 'clinic', 20)));
      },
      learned: 'The file is correct now, but the DNS server still serves the old copy it loaded at startup.',
    },
    {
      id: 'check', title: 'Check the zone file', where: 'CORE-SRV', cmd: { dev: 'CORE-SRV', text: 'named-checkzone ops.example /etc/bind/db.ops.example' },
      how: 'Type named-checkzone ops.example /etc/bind/db.ops.example.',
      done: c => c.ev(e => e.type === 'configtest' && e.host === 'CORE-SRV' && e.what === 'zone' && e.ok),
      learned: '"OK" and the new serial. As with dhcpd -t: test before you load.',
    },
    {
      id: 'reload', must: true, title: 'Load the corrected zone', where: 'CORE-SRV', cmd: { dev: 'CORE-SRV', text: 'rndc reload' },
      how: 'Type rndc reload.',
      done: c => c.goal(0),
      learned: 'BIND now answers 10.42.10.20. But the dispatch PC cached the old answer and will keep using it until the record\'s TTL (300 s) runs out.',
    },
    {
      id: 'flush', title: 'Clear the PC\'s DNS cache', where: 'DISPATCH-01', cmd: { dev: 'DISPATCH-01', text: 'ipconfig /flushdns' },
      how: 'At DISPATCH-01 type ipconfig /flushdns (ipconfig /displaydns shows what it had cached).',
      done: c => {
        const e = c.eng.s.devices['DISPATCH-01'].dnsCache?.['clinic.ops.example'];
        return !e || e.expires <= c.eng.s.t || (e.addrs || [e.addr]).every(a => a === parseIp(net(c.eng.s.params, 'clinic', 20)));
      },
      learned: 'The old answer is out of the cache. Browsers, ping and curl use that cache; nslookup does not, which is why nslookup can look fixed while the app is still broken.',
    },
    {
      id: 'verify', title: 'Test the actual app', where: 'DISPATCH-01', cmd: { dev: 'DISPATCH-01', text: 'curl https://clinic.ops.example/health' },
      how: 'Type curl https://clinic.ops.example/health. Ping only proves something answers; curl proves the app works.',
      done: () => false, learned: '',
    },
  ],

  M04: [
    {
      id: 'trace', title: 'Trace the path to the backup service', where: 'DISPATCH-01', cmd: { dev: 'DISPATCH-01', text: 'tracert 203.0.113.20' },
      how: 'At DISPATCH-01 type tracert 203.0.113.20 (the backup service\'s address). Use the address, not the name: tonight even external names fail to resolve, because the DNS server also needs the internet to look them up.',
      done: c => c.ev(e => e.type === 'trace' && e.host === 'DISPATCH-01' && e.stop === 'host-unreachable' && e.ip >>> 16 !== 0x0a2a), // not to a neighbor in 10.42
      learned: 'Hop 1 is the clinic gateway, EDGE-RTR (10.42.10.1). Hop 2: "10.42.10.1 reports: Destination host unreachable." The router itself has nowhere to send traffic for the internet.',
    },
    {
      id: 'open-rtr', title: 'Open the router console', where: 'EDGE-RTR',
      how: 'Go to RACK A and press E on EDGE-RTR (or M → Quick travel → EDGE-RTR).',
      open: 'EDGE-RTR',
      learned: 'EDGE-RTR connects the clinic VLANs to the internet provider on Gi0/0.',
    },
    {
      id: 'route', title: 'Read the routing table', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'show ip route' },
      how: 'Type enable, then show ip route.',
      done: c => c.ran('EDGE-RTR', l => iosIs(l, 'show ip route')),
      learned: '"Gateway of last resort is not set" and no "S*" line: the router has no default route installed, so anything not in a clinic subnet is dropped.',
    },
    {
      id: 'config', title: 'Compare with the configuration', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'show running-config | include ip route' },
      how: 'Type show running-config | include ip route, then show ip interface brief to see the WAN address on Gi0/0.',
      done: c => c.ran('EDGE-RTR', l => iosIs(l, 'show running-config')),
      learned: 'The config says "ip route 0.0.0.0 0.0.0.0 198.51.100.5", but Gi0/0 is 198.51.100.2 on a /30, which holds only .1 and .2. The next hop .5 is not on any connected network, so IOS keeps the line but cannot install it. The provider\'s end is .1.',
    },
    {
      id: 'fix', must: true, title: 'Replace the default route', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'configure terminal' },
      how: 'From #, enter these lines in order. Use the next hop that belongs to the connected provider network.',
      lines: ['configure terminal', 'no ip route 0.0.0.0 0.0.0.0 198.51.100.5', 'ip route 0.0.0.0 0.0.0.0 198.51.100.1', 'end'],
      done: c => c.goal(0) && c.goal(1),
      learned: c => {
        const r = c.eng.routes('EDGE-RTR').table.find(x => x.len === 0);
        return r?.nh ? `Installed. "show ip route" now shows "S* 0.0.0.0/0 [${r.ad}/0] via ${fmtIp(r.nh)}" and a gateway of last resort.` : 'Installed. "show ip route" now shows an "S*" line for 0.0.0.0/0. It names only the exit interface, so the router sends an ARP request for every internet address and depends on the provider answering for them (proxy ARP). Naming the next hop 198.51.100.1 avoids that.';
      },
    },
    {
      id: 'verify', title: 'Test the backup service', where: 'DISPATCH-01', cmd: { dev: 'DISPATCH-01', text: 'curl https://backup.example.net/health' },
      how: 'At DISPATCH-01 type curl https://backup.example.net/health.',
      done: () => false, learned: '',
    },
  ],
};

// ---- ipv6 (Act II): first exposure to IPv6, coached in small steps like incidents 1-4.
const r6 = c => c.eng.s.devices['EDGE-RTR'];
const has6 = (c, port, text) => (r6(c).ports[port] || r6(c).subifs[port])?.ipv6?.addrs?.some(a => a.addr === parseIp6(text));
COACH.M11 = [
  {
    id: 'ipconfig', title: 'Look at the PC\'s IPv6 addresses', where: 'DISPATCH-01', cmd: { dev: 'DISPATCH-01', text: 'ipconfig' },
    how: 'At DISPATCH-01 type ipconfig.',
    done: c => c.ran('DISPATCH-01', l => /^ipconfig(\s+\/all)?\s*$/i.test(l.trim())),
    learned: 'Above the IPv4 lines there is a "Link-local IPv6 Address" fe80::…%7. Every IPv6 interface gives itself one; "%7" is the zone (the interface number), needed because every link uses the same fe80:: prefix. There is no "IPv6 Address" and the Default Gateway is IPv4 only: nothing on this network has told the PC about an IPv6 prefix or router.',
  },
  {
    id: 'lookup', title: 'Ask DNS for the new backup endpoint', where: 'DISPATCH-01', cmd: { dev: 'DISPATCH-01', text: 'nslookup backup6.example.net' },
    how: 'Type nslookup backup6.example.net.',
    done: c => c.ev(e => e.type === 'dns' && e.host === 'DISPATCH-01' && /backup6/.test(e.name || '')),
    learned: 'One address, 2001:db8:203::20: an AAAA record and no A record, so this name works only over IPv6. The PC asked its DNS server over IPv4 and got the IPv6 answer without trouble; reaching that address is the problem.',
  },
  {
    id: 'server-route', title: 'Check the backup server\'s IPv6 routes', where: 'CORE-SRV', cmd: { dev: 'CORE-SRV', text: 'ip -6 route' },
    how: 'Open CORE-SRV (it runs the backup job) and type ip -6 route.',
    done: c => c.ran('CORE-SRV', l => /^ip\s+-6\s+r/i.test(l.trim())),
    learned: 'Only "fe80::/64": the server can reach its link-local neighbors and nothing else, so "curl" fails at once ("Network is unreachable"). IPv6 hosts learn their prefix and default router from Router Advertisements (RAs) sent by the router, and none has arrived.',
  },
  {
    id: 'brief', title: 'See where IPv6 is enabled on the router', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'show ipv6 interface brief' },
    how: 'Open EDGE-RTR, type enable, then show ipv6 interface brief.',
    done: c => c.ran('EDGE-RTR', l => iosIs(l, 'show ipv6 interface brief')),
    learned: '"unassigned" under every interface: IPv6 is not enabled anywhere on EDGE-RTR. A router with no IPv6 sends no Router Advertisements, which is why the clinic hosts are link-local only.',
  },
  {
    id: 'routing', must: true, title: 'Turn on IPv6 routing', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'ipv6 unicast-routing' },
    how: 'Type configure terminal (after enable, if the prompt still ends in ">"), then ipv6 unicast-routing.',
    lines: ['configure terminal', 'ipv6 unicast-routing'],
    done: c => !!r6(c).ipv6Routing,
    learned: 'EDGE-RTR now forwards IPv6 and will send RAs on every LAN interface that has IPv6. Without this command an IOS router is an IPv6 host: it can hold addresses and answer pings, but it advertises and forwards nothing.',
  },
  {
    id: 'wan', must: true, title: 'Address the WAN link', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'ipv6 address 2001:db8:ffff:1::2/64' },
    how: 'Type interface g0/0, then ipv6 address 2001:db8:ffff:1::2/64 (the address on the ISP\'s sheet).',
    lines: ['interface g0/0', 'ipv6 address 2001:db8:ffff:1::2/64'],
    done: c => has6(c, 'Gi0/0', '2001:db8:ffff:1::2'),
    learned: 'This is the address the ISP routes the clinic\'s whole 2001:db8:42::/48 to. There is no NAT for IPv6 here: every clinic address is globally unique and is routed end to end. That also means nothing hides the clinic\'s hosts from the internet anymore; that is a firewall\'s job.',
  },
  {
    id: 'lan', must: true, title: 'Give the clinic VLAN a /64', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'ipv6 address 2001:db8:42:10::1/64' },
    how: 'Type interface g0/1.10 (the clinic VLAN subinterface), then ipv6 address 2001:db8:42:10::1/64.',
    lines: ['interface g0/1.10', 'ipv6 address 2001:db8:42:10::1/64'],
    done: c => c.goal(1),
    learned: 'At once EDGE-RTR sent a Router Advertisement on VLAN 10 carrying 2001:db8:42:10::/64. Every host there built its own address from it (SLAAC): the prefix plus a 64-bit interface ID, which is why the prefix must be a /64. Their default router is EDGE-RTR\'s link-local address.',
  },
  {
    id: 'default', must: true, title: 'Add the IPv6 default route', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'ipv6 route ::/0 2001:db8:ffff:1::1' },
    how: 'Type exit, then ipv6 route ::/0 2001:db8:ffff:1::1, then end. (A link-local next hop needs the exit interface too: ipv6 route ::/0 g0/0 fe80::1.)',
    lines: ['exit', 'ipv6 route ::/0 2001:db8:ffff:1::1', 'end'],
    done: c => c.goal(0) && c.goal(3),
    learned: '"show ipv6 route" now has an "S ::/0 [1/0]" line with the ISP\'s router as the next hop. ::/0 is the IPv6 default route, the same idea as 0.0.0.0/0.',
  },
  {
    id: 'slaac', title: 'Look at the PC again', where: 'DISPATCH-01', cmd: { dev: 'DISPATCH-01', text: 'ipconfig' },
    how: 'At DISPATCH-01 type ipconfig.',
    done: c => c.ev(e => e.type === 'ipconfig6' && e.host === 'DISPATCH-01'),
    learned: 'Now there is an "IPv6 Address" (2001:db8:42:10:… with a random-looking interface ID that Windows keeps), a "Temporary IPv6 Address" that Windows prefers for outgoing connections (privacy, RFC 4941), and a Default Gateway fe80::…%7 listed before the IPv4 gateway.',
  },
  {
    id: 'verify', title: 'Run the backup check over IPv6', where: 'CORE-SRV', cmd: { dev: 'CORE-SRV', text: 'curl -6 https://backup6.example.net/health' },
    how: 'At CORE-SRV type curl -6 https://backup6.example.net/health. (curl -v shows which address family it used.)',
    done: () => false, learned: '',
  },
];

// ---- ospf (Act II): M12 is the learner's first contact with a routing protocol and with in-band management, so it
// is coached in small steps like incidents 1-4. Commands typed on BRANCH-RTR go through the SSH session opened in the
// EDGE-RTR console, so those steps point at (and fill the prompt of) the EDGE-RTR console; they are ticked by what ran
// on BRANCH-RTR.
const wanIf = (eng, dev, name) => ospfIfaces(eng, eng.s.devices[dev]).find(i => i.name === name) || null;
function timersMatch(eng) {
  const a = wanIf(eng, 'EDGE-RTR', 'Gi0/3');
  const b = wanIf(eng, 'BRANCH-RTR', 'Gi0/0');
  return !!a && !!b && a.hello === b.hello && a.dead === b.dead && a.area === b.area;
}
/** How many hellos in a row must be lost before the neighbor counts as dead ("four" with every usual setting). */
function deadCount(eng) {
  const i = wanIf(eng, 'EDGE-RTR', 'Gi0/3');
  const n = Math.floor(i.dead / i.hello);
  return ['no', 'one', 'two', 'three', 'four', 'five', 'six'][n] ?? String(n);
}
const ranRoute = (c, dev) => c.ran(dev, l => /^\s*(do\s+)?sh\w*\s+ip\s+ro\w*\s+\d/i.test(l));

COACH.M12 = [
  {
    id: 'nbr', title: 'Look for an OSPF neighbor', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'show ip ospf neighbor' },
    how: 'Open the EDGE-RTR console in RACK A. Type enable, then show ip ospf neighbor.',
    done: c => c.ran('EDGE-RTR', l => iosIs(l, 'show ip ospf neighbor')),
    learned: 'Nothing at all is printed: EDGE-RTR has no OSPF neighbor, although Gi0/3 to the carrier is up. OSPF routers learn routes only from neighbors, and two routers become neighbors only when their hello packets agree on area, subnet and mask, and on the hello and dead timers.',
  },
  {
    id: 'if-edge', title: 'Read the clinic end\'s OSPF settings', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'show ip ospf interface g0/3' },
    how: 'Type show ip ospf interface g0/3.',
    done: c => c.ran('EDGE-RTR', l => iosIs(l, 'show ip ospf interface g0/3')),
    learned: 'Area 0, network type BROADCAST, Cost: 1, and "Timer intervals configured, Hello 10, Dead 40": the defaults. The cost is the 100 Mb/s reference bandwidth divided by the interface bandwidth (1000 Mb/s), rounded down and never below 1. "Neighbor Count is 0". Now look at the other end of the circuit.',
  },
  {
    id: 'ssh', title: 'Log in to the branch router over SSH', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'ssh -l admin 172.16.42.2' },
    how: 'BRANCH-RTR is at the branch, 6 km away: no console cable. EDGE-RTR shares the /30 with it (172.16.42.0/30), so connect from here: ssh -l admin 172.16.42.2. At "Password:" type the lab password nightshift and press Enter.',
    done: c => c.ev(e => e.type === 'ssh' && e.stage === 'login' && e.ok && e.target === 'BRANCH-RTR'),
    learned: 'The prompt reads BRANCH-RTR#: you are on the branch router, inside the EDGE-RTR console window. SSH (TCP 22) is in-band management: it travels over the network you are repairing. From DISPATCH-01 it would time out, because the branch has no route back to the clinic VLAN yet; EDGE-RTR gets an answer because it talks from its own address on the shared /30.',
  },
  {
    id: 'if-branch', title: 'Read the branch end\'s OSPF settings', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'show ip ospf interface g0/0' },
    how: 'Still at the BRANCH-RTR# prompt, type show ip ospf interface g0/0 (Gi0/0 is the branch router\'s WAN port).',
    done: c => c.ran('BRANCH-RTR', l => iosIs(l, 'show ip ospf interface g0/0')),
    learned: '"Hello 5, Dead 20": the contractor\'s "faster failover" tweak, made on this end only. Setting the hello interval also set the dead interval to four times the hello. Each router discards hellos whose timers differ from its own, so neither one ever lists the other as a neighbor.',
  },
  {
    id: 'fix-timers', must: true, title: 'Make the timers match', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'configure terminal' },
    lines: ['configure terminal', 'interface g0/0', 'no ip ospf hello-interval', 'end'],
    how: 'On BRANCH-RTR type, one per line: configure terminal · interface g0/0 · no ip ospf hello-interval · end. (Setting the same timers on EDGE-RTR Gi0/3 would also work: what matters is that both ends agree.)',
    done: c => timersMatch(c.eng),
    learned: c => `Both ends now send a hello every ${wanIf(c.eng, 'EDGE-RTR', 'Gi0/3').hello} s and declare a neighbor dead after ${wanIf(c.eng, 'EDGE-RTR', 'Gi0/3').dead} s. The next hellos are accepted, and the neighbor moves through INIT, 2WAY, EXSTART, EXCHANGE and LOADING to FULL within a few seconds.`,
  },
  {
    id: 'full', title: 'Watch the adjacency come up', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'show ip ospf neighbor' },
    how: 'Wait a few seconds, then type show ip ospf neighbor on BRANCH-RTR. Repeat until the State column reads FULL.',
    done: c => c.goal(0),
    learned: c => `FULL: both routers now hold the same link-state database. On Ethernet the state also names the neighbor's role: one router is elected DR and the other BDR (highest priority, then highest router ID; the router that has the job keeps it). The Dead Time column counts down from ${wanIf(c.eng, 'EDGE-RTR', 'Gi0/3').dead} and resets with every hello. If ${deadCount(c.eng)} hellos in a row are lost it reaches zero and the neighbor is declared dead: that is how long a silent failure (a cut beyond the carrier's box, where the port stays up) takes to detect.`,
  },
  {
    id: 'route', title: 'Ask the clinic router how it reaches the branch', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'show ip route 10.43.10.50' },
    how: 'Type exit to close the SSH session (the prompt returns to EDGE-RTR#), then show ip route 10.43.10.50.',
    done: c => c.goal(0) && ranRoute(c, 'EDGE-RTR'),
    learned: 'Known via "static", distance 1, via 10.42.10.254: a test router from last week\'s acceptance test, long gone. OSPF has learned 10.43.10.0/24 (show ip ospf database lists it), but for the same prefix the route with the lower administrative distance wins: connected 0, static 1, OSPF 110. Replies to the branch are sent to a router that no longer exists.',
  },
  {
    id: 'fix-static', must: true, title: 'Remove the stale static route', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'configure terminal' },
    lines: ['configure terminal', 'no ip route 10.43.10.0 255.255.255.0 10.42.10.254', 'end'],
    how: 'On EDGE-RTR type, one per line: configure terminal · no ip route 10.43.10.0 255.255.255.0 10.42.10.254 · end',
    done: c => c.goal(1),
    learned: 'With the static gone, the OSPF route is installed: the routing table takes the best remaining source for the prefix.',
  },
  {
    id: 'ospf-route', title: 'Read the OSPF route', where: 'EDGE-RTR', cmd: { dev: 'EDGE-RTR', text: 'show ip route ospf' },
    how: 'Type show ip route ospf.',
    done: c => c.goal(1) && c.ran('EDGE-RTR', l => iosIs(l, 'show ip route ospf')),
    learned: '"O IA 10.43.10.0/24 [110/2] via 172.16.42.2, …, GigabitEthernet0/3": O = OSPF and IA = inter-area (the branch LAN is in area 1, behind BRANCH-RTR, which joins area 1 to the backbone area 0 as an area border router). [110/2] = administrative distance 110, cost 2 (1 for EDGE-RTR Gi0/3 plus 1 for the branch LAN), then the next hop, the route\'s age and the exit interface.',
  },
  {
    id: 'verify', title: 'Prove it from both ends', where: 'DISPATCH-01', cmd: { dev: 'DISPATCH-01', text: 'ping 10.43.10.50' },
    how: 'At DISPATCH-01: ping 10.43.10.50. Then ssh admin@10.43.10.50 (password nightshift, the branch PC runs Windows OpenSSH Server for remote support) and, on the branch PC, curl https://clinic.ops.example/health.',
    done: () => false, learned: '',
  },
];

export function coachSteps(missionId) { return COACH[missionId] || null; }
