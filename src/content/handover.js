// Act III pairs similar symptoms. Each check is also a user-side verification target.
// The same diagnosis and repair notes feed the coach, escalating hints and incident report.
const records = 'https://clinic.ops.example/health';
const ward = ['NURSE-STATION', records];
const desk = ['DISPATCH-01', records];
const staff = ['STAFF-LAPTOP', records];
const server = 'CLINIC-APP', edge = 'EDGE-RTR', sw = 'DIST-SW-B';
const port = 'interface g0/2 · no shutdown · end';
const startWeb = 'systemctl start nginx';

export const HANDOVER = [
  {
    id: 'M13', title: 'THE AUDIT TAG', code: 'ACCESS · PORT STATE', station: 'switch',
    faults: ['port-shut'], checks: [ward],
    brief: 'A cable auditor left a paper tag on the Ward B jack. The nurse has no link light. Staff at the next desk can still open records.',
    radioWin: 'The link light is back. Ward B just printed the first chart.',
    probes: [
      [sw, 'show interfaces status', 'Find the ward jack', 'Find Gi0/2. Compare its status with connected and unused ports. Disabled means the switch has deliberately turned this port off.'],
      [sw, 'show interfaces g0/2', 'Read the first line', 'Administratively down points to a configuration choice. A loose cable alone would leave the interface enabled.'],
    ],
    repair: [sw, port, 'Reopen the audited jack'],
    why: 'An Ethernet port needs both administrative permission and physical carrier. After link-up, allow time for forwarding and DHCP before testing the app.',
    pitfall: 'Replacing the cord leaves a shutdown command in force.',
  },
  {
    id: 'M14', title: 'THE MISSING TAG', code: 'SWITCHING · 802.1Q', station: 'switch',
    faults: ['trunk-pruned'], checks: [ward],
    brief: 'Ward B is calling again. This time the jack is lit and the trouble began during a riser cleanup. Staff on VLAN 20 can still work.',
    radioWin: 'Charts are crossing the riser again. Both floors are staying on the line.',
    probes: [
      [sw, 'show vlan brief', 'Find the local VLAN', 'Gi0/2 belongs to VLAN 10. An access port assigns untagged traffic to a VLAN. Check how that VLAN leaves the floor.'],
      [sw, 'show interfaces trunk', 'Read both allowed lists', 'Look for 10 on Gi0/23 and Gi0/24 under allowed VLANs. A trunk can carry staff frames while discarding every clinic frame.'],
    ],
    repair: [sw, 'interface range g0/23 - 24 · switchport trunk allowed vlan add 10 · end', 'Restore the clinic on both risers'],
    why: 'A trunk multiplexes VLANs using tags. Allow VLAN 10 on both paths so spanning tree can choose a forwarding path and keep the other in reserve.',
    pitfall: 'Omitting add replaces the allowed list and can strand the other VLANs.',
  },
  {
    id: 'M15', title: 'NO ANSWER', code: 'SERVICES · DNS', station: 'client',
    faults: ['named-stopped'], checks: [desk],
    brief: 'Dispatch has a list of server addresses on paper. Addresses still answer, but even the clinic bookmark has stopped working. The last backup of the zone is six hours old.',
    radioWin: 'The bookmark works. Leave the zone backup on the shelf.',
    probes: [
      [desk[0], 'ping 10.42.10.10', 'Test the resolver by address', 'An echo reply places CORE-SRV on the network. ICMP tells us nothing about a DNS listener on port 53.'],
      [desk[0], 'nslookup clinic.ops.example', 'Ask for a fresh answer', '“No response from server” means no DNS reply. NXDOMAIN would be a DNS reply saying the requested name does not exist.'],
      ['CORE-SRV', 'systemctl status named', 'Check the DNS process', 'named is the DNS daemon. An inactive service explains why even an intact zone cannot answer.'],
    ],
    repair: ['CORE-SRV', 'systemctl start named', 'Start the resolver'],
    why: 'A DNS query depends on a reachable host and an answering process. Compare a direct network test with a fresh lookup before touching records.',
    pitfall: 'Restoring an older zone can undo good changes while leaving the daemon down.',
  },
  {
    id: 'M16', title: 'THE EMPTY DESK', code: 'TRANSPORT · TCP 443', station: 'client',
    faults: ['nginx-stopped'], checks: [desk],
    brief: 'Dispatch reports the same broken bookmark after a certificate renewal. This time the browser fails almost instantly.',
    radioWin: 'Records are open again. The new certificate stayed in place.',
    probes: [
      [desk[0], 'nslookup clinic.ops.example', 'Rule out the previous fault', '10.42.10.20 is the records server. The name points to the right place. Now test the service itself.'],
      [desk[0], 'curl -v ' + records, 'Watch the connection', 'A refusal on TCP 443 arrives before TLS can check a certificate. Look for a listener on the destination host.'],
      [server, 'systemctl status nginx', 'Inspect the web service', 'nginx handles HTTPS here. With the service stopped the host can answer ping while the application stays dark.'],
    ],
    repair: [server, startWeb, 'Bring the listener back'],
    why: 'DNS supplies the address. TCP establishes a connection, TLS secures it, then HTTP can request the chart. The first failed stage narrows the search.',
    pitfall: 'A refusal can also come from a rejecting firewall. Confirm service state before changing policy.',
  },
  {
    id: 'M17', title: 'ONE PUBLIC ADDRESS', code: 'ROUTING · PAT', station: 'router',
    faults: ['nat-inside-missing'], checks: [['DISPATCH-01', 'https://backup.example.net/health']],
    brief: 'Dispatch cannot read the legacy IPv4 backup status page after a router template change. Names outside the clinic no longer resolve, so the IPv6 upload job waits too. The old endpoint is read-only.',
    radioWin: 'The archive status is visible. Uploads are going over IPv6 again.',
    probes: [
      [edge, 'show ip route', 'Find the way out', 'A gateway of last resort gives the router a path out. How will the provider return traffic to a private 10.42 address?'],
      [edge, 'show running-config interface g0/1.10', 'Check the inside boundary', 'Look for ip nat inside on the clinic subinterface. Overload needs an inside and an outside to translate this flow.'],
    ],
    repair: [edge, 'interface g0/1.10 · ip nat inside · end', 'Mark the private side'],
    why: 'Port address translation lets many clients share 198.51.100.2. The router tracks ports to deliver each reply to the correct private socket.',
    pitfall: 'A working IPv6 path proves little about IPv4 translation. Inspect show ip nat translations after generating IPv4 traffic.',
  },
  {
    id: 'M18', title: 'RETURN TO SENDER', code: 'ROUTING · RETURN PATH', station: 'server',
    faults: ['server-gateway'], checks: [staff],
    brief: 'A rebuilt records server works from dispatch. Staff across the router get silence. The build sheet lists a retired test router at 10.42.10.254.',
    radioWin: 'Staff can retrieve charts from the other subnet again.',
    probes: [
      [desk[0], 'curl ' + records, 'Establish a local baseline', 'Dispatch and the server share a /24. They can exchange frames directly using ARP, even with a broken default route.'],
      [staff[0], 'curl ' + records, 'Cross a subnet boundary', 'A request from VLAN 20 needs a routed reply. Check the server’s route back to 10.42.20.0/24.'],
      [server, 'ip route', 'Read the server default', 'The default via .254 points at the retired router. The live interface for this subnet is 10.42.10.1.'],
    ],
    repair: [server, 'nano /etc/netplan/01-netcfg.yaml · netplan apply', 'Fix the server gateway'],
    edit: 'In nano change via: 10.42.10.254 to via: 10.42.10.1. Keep the indentation, save and exit before applying.',
    why: 'Each endpoint makes its own next-hop decision. A server can receive the first TCP segment and still fail to deliver its reply.',
    pitfall: 'Saving a Netplan file leaves the running routes unchanged until you apply it.',
  },
  {
    id: 'M19', title: 'THE PHANTOM HOP', code: 'IPv6 · NEXT HOP', station: 'router',
    faults: ['ipv6-default-route'], checks: [['CORE-SRV', 'https://backup6.example.net/health']],
    brief: 'The legacy status page is green, yet the IPv6 backup missed its window. The carrier confirms its router is 2001:db8:ffff:1::1. Compare that with the maintenance change.',
    radioWin: 'The upload queue is draining. One more call before handover.',
    probes: [
      ['CORE-SRV', 'curl -6 https://backup6.example.net/health', 'Force the failing family', 'The backup uses an AAAA record. A successful IPv4 check cannot verify this path.'],
      [edge, 'show ipv6 route', 'Compare ::/0 with the carrier sheet', 'The WAN /64 includes ::9, so a default through it can be installed. That says nothing about whether a neighbor owns ::9.'],
    ],
    repair: [edge, 'no ipv6 route ::/0 2001:db8:ffff:1::9 · ipv6 route ::/0 2001:db8:ffff:1::1 · end', 'Use the carrier router'],
    why: 'After a route lookup, IPv6 Neighbor Discovery still needs a link-layer address for the selected next hop. An unused on-link address passes the subnet check and fails that second step.',
    pitfall: 'Adding another equal-cost default can leave traffic using the broken path.',
  },
  {
    id: 'M20', title: 'TWO CALLS AT DAWN', code: 'HANDOVER · MULTIPLE FAULTS', station: 'client',
    faults: ['nginx-stopped', 'port-shut'], checks: [desk, ward],
    brief: 'The day shift is at the door. Dispatch gets a connection error. Ward B lost records at the same time, but their link light is dark. Decide which symptoms one outage could explain.',
    radioWin: 'Both desks have signed off. Hand the log to the morning crew.',
    probes: [
      [desk[0], 'curl -v ' + records, 'Start with the shared service', 'If the server refuses a connection, check its listener. Can a stopped web process explain a dark Ethernet jack?'],
      [sw, 'show interfaces g0/2', 'Look for independent evidence', 'A disabled access port affects one desk. Repair the common service and the local link, then retest both after the last change.'],
    ],
    repair: [server, startWeb, 'Restore records for dispatch'],
    second: [sw, port, 'Restore the ward link'],
    why: 'Group symptoms by scope. A common failure can hide a second local failure. After each change compare what recovered with what you predicted.',
    pitfall: 'Closing the incident after the first successful chart leaves the ward offline.',
  },
];
