// Shared by randomized tickets and the hand-authored handover incidents.
import { parseIp as ip, fmtIp } from '../engine/ipv4.js';
import { net, zoneFile, bnet, BRANCH, WAN6, net6 } from './district.js';
import { dhcpClient, applyDhcpResult, dhcpdStop } from '../engine/services.js';
import { createSession, execute, saveFile } from '../cli/index.js';
import { parseNetplan, renderNetplan } from '../engine/parsers/netplan.js';
import { deployRadio, shiftRadio } from '../game/wlan.js';
// ---- ipv6
import { v6Reboot } from '../engine/net6.js';
import { parseIp6, withIid, eui64 } from '../engine/ipv6.js';

/** Run CLI lines on a device (used by reference solutions and tests). */
export function cli(eng) {
  const S = {};
  return (dev, ...lines) => {
    let r;
    for (const line of lines) {
      S[dev] ||= createSession(eng, dev);
      r = execute(eng, S[dev], line);
    }
    return r;
  };
}

// A ticket starts after the contractor has left. The rollback slot belongs
// to the player and becomes available only after their first deployment.
function injectRadio(eng, changes) {
  const cell = eng.s.wlan;
  deployRadio(eng, { ...cell.config, ...changes }, 'incident');
  cell.previous = null;
  cell.revision = 0;
}

function reboot(eng, id) {
  const d = eng.s.devices[id];
  v6Reboot(eng, d); // ---- ipv6: a reboot forgets what Router Advertisements taught it, then solicits again
  d.dnsCache = {};
  const res = dhcpClient(eng, d, { mode: 'discover', current: null });
  applyDhcpResult(eng, d, res);
}

const P = eng => eng.s.params;

// Keep new console incidents outside the original seed-replay pool.
const app = 'CLINIC-APP', netplan = '/etc/netplan/01-netcfg.yaml';
export const SERVER_MASK = {
  id:'server-mask', title:'Server subnet mask includes the staff network', objectives:['1.7','5.3','5.5'],
  hint:'Compare records from a local desk and from staff. On CLINIC-APP use ip route get with the staff address. Does the selected path agree with IPAM?',
  inject(eng) {
    const d = eng.s.devices[app], {addr,len,gw} = d.ipcfg.static;
    const staff = eng.s.devices['STAFF-LAPTOP'].lease.addr;
    eng.s.clinicPlan = {addr,len,gw,staff};
    d.ipcfg.static.len = 16;
    d.files[netplan] = renderNetplan(d.nic,d.ipcfg.static,fmtIp);
    eng.mutated('Clinic server migrated','incident');
    return {change:'CLINIC-APP migrated to a replacement image. The approved LAN plan is unchanged.'};
  },
  fix(eng) {
    const d = eng.s.devices[app], {addr,len} = eng.s.clinicPlan;
    saveFile(eng,app,netplan,d.files[netplan].replace(fmtIp(addr)+'/16',fmtIp(addr)+'/'+len));
    cli(eng)(app,'netplan apply');
  },
};

// A host route can work around one symptom while the server still claims
// other LANs as local. Require the assigned network on disk and in use.
export function clinicPlanCheck(eng) {
  const plan = eng.s.clinicPlan;
  const d = eng.s.devices[app];
  const matches = cfg => cfg?.addr === plan.addr && cfg.len === plan.len && cfg.gw === plan.gw;
  const ok = matches(d.ipcfg.static) && matches(parseNetplan(d.files[netplan],netplan,d.nic).cfg);
  return {id:'clinic-plan',label:'CLINIC-APP · Approved LAN settings live and saved',ok};
}

/** A review asked for the IPv6 filter at the edge, so throwing it away does not close the ticket: from here on the servers are also tried from outside. */
function watchInbound6(eng) {
  // the address these servers form from the router's prefix and their own MAC address, also while they have none
  const at = id => { const d = eng.s.devices[id]; return withIid(parseIp6(net6(P(eng), 'clinic')), eui64(d.ports[d.nic].mac)); };
  eng.s.flows.push({
    id: 'inbound6', label: 'Internet ✕ our servers over IPv6', from: 'PORTAL', kind: 'probe', expect: 'blocked', district: 'security',
    doors: [{ dst: at('CLINIC-APP'), proto: 'tcp', port: 443, name: 'clinic records from the internet' }, { dst: at('CORE-SRV'), proto: 'tcp', port: 22, name: 'CORE-SRV, SSH from the internet' }],
  });
  eng.evaluateFlows({ record: false });
}
const vl = (eng, r) => eng.s.params.vlans[r];

/**
 * Fault library. inject() changes the healthy network the way a real incident or bad change would;
 * fix() is the reference repair (what an engineer would type), used to prove solvability. The first objective chooses
 * the text of a hint (HINTS in challenges.js); a fault that needs another one has its own `hint`.
 */
export const FAULTS = [
  {
    id: 'port-shut', title: 'Access port administratively down', objectives: ['2.2', '5.2', '5.5'],
    inject(eng) { const r = cli(eng); r('DIST-SW-B', 'enable', 'configure terminal', 'interface g0/2', 'shutdown', 'end'); return { change: 'DIST-SW-B: interface Gi0/2 shutdown (cable audit, ticket CHG-3110)' }; },
    fix(eng) { cli(eng)('DIST-SW-B', 'enable', 'configure terminal', 'interface g0/2', 'no shutdown', 'end'); eng.advance(2); },
  },
  {
    id: 'wrong-access-vlan', title: 'Host port in the wrong VLAN', objectives: ['2.2', '5.3', '1.7'],
    inject(eng) { cli(eng)('DIST-SW-B', 'enable', 'configure terminal', 'interface g0/2', `switchport access vlan ${vl(eng, 'guest')}`, 'end'); reboot(eng, 'NURSE-STATION'); return { change: 'DIST-SW-B: port moves for the ward remodel' }; },
    // No link change on a VLAN move: the PC keeps its guest-subnet lease, and a plain renew (unicast through a gateway it
    // can no longer reach) times out. Release and renew (or bounce the port) makes it start over.
    fix(eng) { cli(eng)('DIST-SW-B', 'enable', 'configure terminal', 'interface g0/2', `switchport access vlan ${vl(eng, 'clinic')}`, 'end'); cli(eng)('NURSE-STATION', 'ipconfig /release', 'ipconfig /renew'); },
  },
  {
    id: 'trunk-pruned', title: 'VLAN removed from the riser trunks', objectives: ['2.2', '5.3'],
    inject(eng) { cli(eng)('DIST-SW-B', 'enable', 'configure terminal', 'interface range g0/23 - 24', `switchport trunk allowed vlan remove ${vl(eng, 'clinic')}`, 'end'); return { change: 'DIST-SW-B: trunk cleanup' }; },
    fix(eng) { cli(eng)('DIST-SW-B', 'enable', 'configure terminal', 'interface range g0/23 - 24', `switchport trunk allowed vlan add ${vl(eng, 'clinic')}`, 'end'); eng.advance(3); },
  },
  {
    id: 'helper-missing', title: 'DHCP relay missing on a gateway', objectives: ['3.4', '2.1', '5.3'],
    inject(eng) { cli(eng)('EDGE-RTR', 'enable', 'configure terminal', `interface g0/1.${vl(eng, 'staff')}`, 'no ip helper-address', 'end'); reboot(eng, 'STAFF-LAPTOP'); return { change: 'EDGE-RTR: removed legacy helper addresses' }; },
    fix(eng) { cli(eng)('EDGE-RTR', 'enable', 'configure terminal', `interface g0/1.${vl(eng, 'staff')}`, `ip helper-address ${net(P(eng), 'clinic', 10)}`, 'end'); cli(eng)('STAFF-LAPTOP', 'ipconfig /renew'); },
  },
  {
    id: 'dhcp-stopped', title: 'DHCP service stopped', objectives: ['3.4', '5.3', '5.5'],
    inject(eng) { dhcpdStop(eng, eng.s.devices['CORE-SRV']); eng.journal(eng.s.devices['CORE-SRV'], 'systemd', 'Stopped isc-dhcp-server.service - ISC DHCP IPv4 server.'); eng.mutated('dhcpd stopped', 'incident'); reboot(eng, 'NURSE-STATION'); return { change: 'CORE-SRV: patching window (kernel update)' }; },
    fix(eng) { cli(eng)('CORE-SRV', 'systemctl start isc-dhcp-server'); cli(eng)('NURSE-STATION', 'ipconfig /renew'); },
  },
  {
    id: 'dhcp-bad-router', title: 'DHCP scope hands out the wrong gateway', objectives: ['3.4', '1.7', '5.3'],
    inject(eng) {
      const f = '/etc/dhcp/dhcpd.conf';
      const c = eng.s.devices['CORE-SRV'].files[f];
      saveFile(eng, 'CORE-SRV', f, c.replace(`option routers ${net(P(eng), 'staff', 1)};`, `option routers ${net(P(eng), 'staff', 254)};`));
      cli(eng)('CORE-SRV', 'systemctl restart isc-dhcp-server');
      reboot(eng, 'STAFF-LAPTOP');
      return { change: 'CORE-SRV: dhcpd.conf cleanup' };
    },
    fix(eng) {
      const f = '/etc/dhcp/dhcpd.conf';
      const c = eng.s.devices['CORE-SRV'].files[f];
      saveFile(eng, 'CORE-SRV', f, c.replace(`option routers ${net(P(eng), 'staff', 254)};`, `option routers ${net(P(eng), 'staff', 1)};`));
      cli(eng)('CORE-SRV', 'systemctl restart isc-dhcp-server');
      cli(eng)('STAFF-LAPTOP', 'ipconfig /release', 'ipconfig /renew');
    },
  },
  {
    id: 'dns-stale', title: 'DNS record points at the wrong host', objectives: ['3.4', '5.3', '5.5'],
    hint: 'The address of the affected client is fine. Check what the name of the application resolves to (nslookup), and compare that with the documentation (IPAM sheet).',
    inject(eng) { saveFile(eng, 'CORE-SRV', '/etc/bind/db.ops.example', zoneFile(P(eng), net(P(eng), 'clinic', 99), 2026101509)); cli(eng)('CORE-SRV', 'rndc reload'); for (const h of ['DISPATCH-01', 'NURSE-STATION', 'STAFF-LAPTOP']) eng.s.devices[h].dnsCache = {}; return { change: 'CORE-SRV: zone restored from an old backup' }; },
    fix(eng) { saveFile(eng, 'CORE-SRV', '/etc/bind/db.ops.example', zoneFile(P(eng), net(P(eng), 'clinic', 20), 2026101510)); cli(eng)('CORE-SRV', 'rndc reload'); for (const h of ['DISPATCH-01', 'NURSE-STATION', 'STAFF-LAPTOP']) cli(eng)(h, 'ipconfig /flushdns'); },
  },
  {
    id: 'named-stopped', title: 'DNS service down', objectives: ['3.4', '5.3'],
    hint: 'Separate the name from the path: does the same test work with the address instead of the name? If it does, look at the service that resolves names.',
    inject(eng) { eng.s.devices['CORE-SRV'].services.named.active = false; eng.s.devices['CORE-SRV'].services.named.since = eng.s.t; eng.journal(eng.s.devices['CORE-SRV'], 'systemd', 'named.service: Deactivated successfully.'); eng.mutated('named stopped', 'incident'); for (const h of ['DISPATCH-01', 'NURSE-STATION', 'STAFF-LAPTOP', 'GUEST-KIOSK']) eng.s.devices[h].dnsCache = {}; return { change: 'none recorded' }; },
    fix(eng) { cli(eng)('CORE-SRV', 'systemctl start named'); },
  },
  {
    id: 'default-route', title: 'Default route next hop wrong', objectives: ['2.1', '5.3', '5.5'],
    inject(eng) { cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'no ip route 0.0.0.0 0.0.0.0 198.51.100.1', 'ip route 0.0.0.0 0.0.0.0 198.51.100.9', 'end'); for (const d of Object.values(eng.s.devices)) if (d.dnsCache) d.dnsCache = {}; return { change: 'EDGE-RTR: WAN migration prep' }; },
    fix(eng) { cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'no ip route 0.0.0.0 0.0.0.0 198.51.100.9', 'ip route 0.0.0.0 0.0.0.0 198.51.100.1', 'end'); },
  },
  {
    id: 'nat-inside-missing', title: 'PAT not applied to a VLAN', objectives: ['2.1', '5.3'],
    inject(eng) { cli(eng)('EDGE-RTR', 'enable', 'configure terminal', `interface g0/1.${vl(eng, 'clinic')}`, 'no ip nat inside', 'end'); return { change: 'EDGE-RTR: interface template re-applied' }; },
    fix(eng) { cli(eng)('EDGE-RTR', 'enable', 'configure terminal', `interface g0/1.${vl(eng, 'clinic')}`, 'ip nat inside', 'end'); },
  },
  {
    id: 'acl-dns', title: 'Guest ACL blocks DNS', objectives: ['4.3', '1.4', '5.3'],
    inject(eng) {
      const dns = eng.s.devices['EDGE-RTR'].acls['GUEST-IN'].entries.find(e => e.proto === 'udp' && e.dop?.ports?.includes(53));
      cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'ip access-list extended GUEST-IN', `no ${dns.seq}`, 'end');
      eng.s.devices['GUEST-KIOSK'].dnsCache = {};
      return { change: 'EDGE-RTR: ACL hardening (security review)', seq: dns.seq };
    },
    fix(eng, ctx) { const g = `10.${P(eng).site}.${P(eng).octets.guest}.0`; cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'ip access-list extended GUEST-IN', `${ctx.seq} permit udp ${g} 0.0.0.255 host ${net(P(eng), 'clinic', 10)} eq domain`, 'end'); },
  },
  {
    id: 'stp-off', title: 'Spanning tree disabled with redundant risers', objectives: ['2.2', '5.3', '3.2'],
    inject(eng) { for (const sw of ['ACCESS-SW', 'DIST-SW-B']) eng.s.devices[sw].stp.disabled = [[1, 4094]]; eng.mutated('STP disabled', 'contractor'); eng.advance(2); return { change: 'contractor: "faster port bring-up"' }; },
    fix(eng) { for (const sw of ['ACCESS-SW', 'DIST-SW-B']) cli(eng)(sw, 'enable', 'configure terminal', 'spanning-tree vlan 1-4094', 'end'); eng.advance(3); },
  },
  {
    id: 'duplex', title: 'Duplex mismatch on the voice path', objectives: ['5.2', '5.4', '2.2'],
    inject(eng, rng) {
      const ports = [['EDGE-RTR', 'g0/1'], ['DIST-SW-B', 'g0/23'], ['DIST-SW-B', 'g0/6']];
      const which = ports[Math.floor(rng() * ports.length)];
      cli(eng)(which[0], 'enable', 'configure terminal', `interface ${which[1]}`, 'speed 100', 'duplex full', 'end');
      eng.advance(61);
      return { change: `${which[0]}: interface ${which[1]} hard-coded`, where: which };
    },
    fix(eng, ctx) { cli(eng)(ctx.where[0], 'enable', 'configure terminal', `interface ${ctx.where[1]}`, 'speed auto', 'duplex auto', 'end'); eng.advance(2); },
  },
  {
    id: 'nginx-stopped', title: 'Web service stopped', objectives: ['5.3', '1.4', '5.5'],
    inject(eng) { eng.s.devices['CLINIC-APP'].services.nginx.active = false; eng.s.devices['CLINIC-APP'].services.nginx.since = eng.s.t; eng.journal(eng.s.devices['CLINIC-APP'], 'systemd', 'nginx.service: Deactivated successfully.'); eng.mutated('nginx stopped', 'incident'); return { change: 'CLINIC-APP: certificate renewal script ran' }; },
    fix(eng) { cli(eng)('CLINIC-APP', 'systemctl start nginx'); },
  },
  {
    id: 'server-gateway', title: 'Server has the wrong default gateway', objectives: ['1.7', '5.3', '2.1'],
    hint: 'Traffic needs a way back as well. Compare a client in the server\'s own subnet with one in another subnet, then check the address, mask and gateway at both ends of the conversation.',
    inject(eng) {
      const d = eng.s.devices['CLINIC-APP'];
      d.ipcfg.static = { ...d.ipcfg.static, gw: ip(net(P(eng), 'clinic', 254)) };
      d.files['/etc/netplan/01-netcfg.yaml'] = renderNetplan(d.nic, d.ipcfg.static, fmtIp);
      eng.mutated('CLINIC-APP gateway changed', 'incident');
      return { change: 'CLINIC-APP: rebuilt from a template' };
    },
    fix(eng) {
      const d = eng.s.devices['CLINIC-APP'];
      saveFile(eng, 'CLINIC-APP', '/etc/netplan/01-netcfg.yaml', d.files['/etc/netplan/01-netcfg.yaml'].replace(`via: ${net(P(eng), 'clinic', 254)}`, `via: ${net(P(eng), 'clinic', 1)}`));
      cli(eng)('CLINIC-APP', 'netplan apply');
    },
  },
  // ---- ipv6 (Act II)
  {
    id: 'ra-suppressed', title: 'Router advertisements suppressed on the clinic VLAN', objectives: ['1.8', '5.3'],
    // "suppress" alone would still answer the Router Solicitation a rebooting host sends; "all" stops that too.
    inject(eng) {
      cli(eng)('EDGE-RTR', 'enable', 'configure terminal', `interface g0/1.${vl(eng, 'clinic')}`, 'ipv6 nd ra suppress all', 'end');
      reboot(eng, 'DISPATCH-01');
      v6Reboot(eng, eng.s.devices['CORE-SRV']); // a static-IPv4 server: only its learned IPv6 state is lost
      return { change: 'EDGE-RTR: "rogue RA" hardening on the clinic VLAN; CORE-SRV and DISPATCH-01 rebooted for patching' };
    },
    fix(eng) { cli(eng)('EDGE-RTR', 'enable', 'configure terminal', `interface g0/1.${vl(eng, 'clinic')}`, 'no ipv6 nd ra suppress', 'end'); },
  },
  {
    id: 'ipv6-default-route', title: 'IPv6 default route points at a host that does not exist', objectives: ['2.1', '1.8', '5.3'],
    hint: 'Follow the packet past the gateway in the address family that fails: tracert -6 from the affected client, then the router\'s IPv6 routes and neighbors. Does the next hop exist?',
    // ::9 is inside the connected WAN /64, so IOS installs the route; Neighbor Discovery for it then fails and
    // EDGE-RTR returns ICMPv6 address unreachable.
    inject(eng) { cli(eng)('EDGE-RTR', 'enable', 'configure terminal', `no ipv6 route ::/0 ${WAN6.isp}`, 'ipv6 route ::/0 2001:db8:ffff:1::9', 'end'); return { change: 'EDGE-RTR: WAN migration prep (IPv6)' }; },
    fix(eng) { cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'no ipv6 route ::/0 2001:db8:ffff:1::9', `ipv6 route ::/0 ${WAN6.isp}`, 'end'); },
  },
  {
    id: 'ipv6-acl-nd', title: 'IPv6 edge ACL blocks Neighbor Discovery', objectives: ['4.3', '1.8', '5.3'],
    hint: 'Read the counters of the IPv6 access lists (show ipv6 access-list) while repeating the failing test. An IPv6 link does not work without ICMPv6: which types must still get through?',
    // An explicit "deny ipv6 any any" comes before IOS's implicit nd-na / nd-ns permits.
    inject(eng) {
      cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'ipv6 access-list WAN6-IN', 'permit tcp any any established', 'permit icmp any any echo-reply', 'permit icmp any any unreachable', 'permit icmp any any time-exceeded', 'permit icmp any any packet-too-big', 'deny ipv6 any any log', 'exit', 'interface g0/0', 'ipv6 traffic-filter WAN6-IN in', 'end');
      watchInbound6(eng);
      return { change: 'EDGE-RTR: IPv6 edge filter added (security review SR-118: nobody on the internet may open a connection to our servers)' };
    },
    fix(eng) { cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'ipv6 access-list WAN6-IN', 'sequence 45 permit icmp any any nd-na', 'sequence 46 permit icmp any any nd-ns', 'end'); },
  },
  // ---- ospf (Act II): the branch clinic over the private WAN. Faults change one router the way a real change would;
  // waits let the dead timer / SPF delay play out (the far end only notices a silent change after its dead interval).
  {
    id: 'ospf-area-mismatch', title: 'OSPF area mismatch on the private WAN', objectives: ['2.1', '5.3', '5.5'],
    inject(eng) {
      cli(eng)('BRANCH-RTR', 'enable', 'configure terminal', 'router ospf 1', `no network ${BRANCH.wanNet} 0.0.0.3 area 0`, `network ${BRANCH.wanNet} 0.0.0.3 area 1`, 'end');
      eng.advance(12);
      return { change: 'BRANCH-RTR: OSPF area cleanup (contractor ticket CHG-3412: "branch is area 1")' };
    },
    fix(eng) {
      cli(eng)('BRANCH-RTR', 'enable', 'configure terminal', 'router ospf 1', `no network ${BRANCH.wanNet} 0.0.0.3 area 1`, `network ${BRANCH.wanNet} 0.0.0.3 area 0`, 'end');
      eng.advance(45);
    },
  },
  {
    id: 'ospf-passive-wan', title: 'Passive interface on the OSPF uplink', objectives: ['2.1', '5.3'],
    inject(eng) {
      cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'router ospf 1', 'passive-interface g0/3', 'end');
      eng.advance(12);
      return { change: 'EDGE-RTR: routing hardening, passive-interface on every interface (security review SR-77)' };
    },
    fix(eng) {
      cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'router ospf 1', 'no passive-interface g0/3', 'end');
      eng.advance(45);
    },
  },
  {
    id: 'ospf-stale-static', title: 'Static route overrides the OSPF route', objectives: ['2.1', '5.3', '5.5'],
    inject(eng) {
      cli(eng)('EDGE-RTR', 'enable', 'configure terminal', `ip route ${bnet(P(eng), 0)} 255.255.255.0 ${net(P(eng), 'clinic', 254)}`, 'end');
      eng.advance(2);
      return { change: 'EDGE-RTR: temporary route for the branch LTE backup test' };
    },
    fix(eng) {
      cli(eng)('EDGE-RTR', 'enable', 'configure terminal', `no ip route ${bnet(P(eng), 0)} 255.255.255.0 ${net(P(eng), 'clinic', 254)}`, 'end');
      eng.advance(3);
    },
  },
  {
    id: 'ospf-network-gap', title: 'Clinic VLAN missing from OSPF', objectives: ['2.1', '5.3'],
    inject(eng) {
      cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'router ospf 1', `no network ${net(P(eng), 'clinic', 0)} 0.0.0.255 area 0`, 'end');
      eng.advance(12);
      return { change: 'EDGE-RTR: OSPF network statements cleaned up (CHG-3420)' };
    },
    fix(eng) {
      cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'router ospf 1', `network ${net(P(eng), 'clinic', 0)} 0.0.0.255 area 0`, 'end');
      eng.advance(20);
    },
  },
  {
    id: 'wifi-profile', title: 'Guest network incompatible with the kiosk profile', objectives: ['2.3', '5.3'],
    inject(eng, rng) {
      injectRadio(eng, rng() < .5 ? { ssid: 'HMN-Setup' } : { mode: 'WPA3' });
      return { change: 'Guest AP replaced and a site profile applied at commissioning' };
    },
    fix(eng) {
      deployRadio(eng, { ...eng.s.wlan.config, ssid: 'HMN-Guest', mode: 'WPA2/WPA3' });
    },
  },
  {
    id: 'wifi-airtime', title: 'Lobby airtime shared with a busy neighbor', objectives: ['2.3', '5.4'],
    hint: 'Check the kiosk with netsh wlan show interfaces. Compare signal, busy time and channel overlap on M → Wireless.',
    inject(eng) {
      const channel = eng.s.wlan.nearby[0].channel;
      injectRadio(eng, { channel });
      return { change: 'New channel plan activated before ticketing opened' };
    },
    fix(eng) {
      const { channel } = shiftRadio(eng.s.params).config;
      deployRadio(eng, { ...eng.s.wlan.config, channel, width: 20 });
    },
  },
];
