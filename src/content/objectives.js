// CompTIA Network+ N10-009 objective map (titles paraphrased from the published exam objectives).
// `coverage` states honestly what this build exercises. Not affiliated with or endorsed by CompTIA.
export const OBJECTIVES = [
  { id: '1.1', domain: 1, title: 'OSI reference model', coverage: 'partial', note: 'Compare physical carrier, network reachability, transport and application checks at the bench. Trace a lit outlet through the switch, router, TCP, TLS and an order receipt in M67.' },
  { id: '1.2', domain: 1, title: 'Networking appliances, applications and functions', coverage: 'partial', note: 'Run switches, routers and servers on shift. Exercise access points, load balancers, filters and queueing in field missions.' },
  { id: '1.3', domain: 1, title: 'Cloud concepts and connectivity', coverage: 'partial', note: 'Model cloud subnets, gateways, zones, peering and policies. Test the managed station board through its public listener and two worker subnets (M56–M60). No provider account is involved.' },
  { id: '1.4', domain: 1, title: 'Ports, protocols, services and traffic types', coverage: 'core', note: 'Trace DHCP, DNS, HTTPS, video and signaling traffic. Compare unicast, broadcast and IPv4 multicast at station receivers and unrelated ports in M61–M63.' },
  { id: '1.5', domain: 1, title: 'Transmission media and transceivers', coverage: 'partial', note: 'Copper patching, console vs Ethernet ports, TDR, cable certification and optical loss budgets.' },
  { id: '1.6', domain: 1, title: 'Topologies, architectures and types', coverage: 'partial', note: 'Redundant risers, branch paths and shared failure domains.' },
  { id: '1.7', domain: 1, title: 'IPv4 network addressing', coverage: 'core', note: 'Prefix length and who is on-link, gateway placement (Apprenticeship L01); APIPA, subnet sizing, overlap (M02, M08, challenges). Plan variable-length networks for M66 and M70. IPv6 addressing belongs to 1.8.' },
  { id: '1.8', domain: 1, title: 'Evolving use cases (IPv6, SDN/SD-WAN, VXLAN, zero trust...)', coverage: 'partial', note: 'Route IPv6, troubleshoot advertisements, neighbor discovery and access lists. Test SD-WAN path selection at the service wall.' },
  { id: '2.1', domain: 2, title: 'Routing technologies (static, dynamic, NAT/PAT, FHRP...)', coverage: 'core', note: 'Static and default routes, inter-VLAN routing, PAT, OSPF and administrative distance. Simulate gateway redundancy at the bench. The router shell does not run BGP or EIGRP.' },
  { id: '2.2', domain: 2, title: 'Switching technologies and features', coverage: 'core', note: 'VLANs, 802.1Q trunks, STP/RSTP, speed/duplex, PortFast, BPDU guard.' },
  { id: '2.3', domain: 2, title: 'Wireless devices and technologies', coverage: 'core', note: 'Configure the lobby AP, measure both directions in the room, compare channel width with usable airtime, and retest the portal. Field labs add roaming and staff access. Radio readings are modeled.' },
  { id: '2.4', domain: 2, title: 'Physical installation factors', coverage: 'partial', note: 'Trace patch labels, budget switch power, allow for startup loads, rack cooling and battery runtime.' },
  { id: '3.1', domain: 3, title: 'Organizational processes and procedures (documentation, change management)', coverage: 'partial', note: 'IPAM, change logs, running and startup configurations, rollback rehearsal and survey records.' },
  { id: '3.2', domain: 3, title: 'Network monitoring technologies', coverage: 'partial', note: 'Compare the edge buffer with a receiver journal. Poll outbound octets, test notifications, calculate a rate and isolate a large flow (M47–M49).' },
  { id: '3.3', domain: 3, title: 'Disaster recovery concepts', coverage: 'partial', note: 'Choose recovery time and data loss targets. Rehearse router, zone and regional loss. Measure service recovery through both IPv4 and IPv6 caches in M60.' },
  { id: '3.4', domain: 3, title: 'IPv4 and IPv6 network services (DHCP, DNS, NTP...)', coverage: 'core', note: 'Scopes, relay, leases, DNS zones and caching, AAAA, SLAAC. The district adds NTP and field instruments add DHCPv6.' },
  { id: '3.5', domain: 3, title: 'Network access and management methods', coverage: 'partial', note: 'Local consoles, SSH, remote access and managed site VPNs on shift. Compare management paths and fallback access at the field desk.' },
  { id: '4.1', domain: 4, title: 'Basic network security concepts', coverage: 'partial', note: 'Test managed sessions, RADIUS, separate factor types, role permissions and service identity (M51–M55).' },
  { id: '4.2', domain: 4, title: 'Types of attacks', coverage: 'partial', note: 'Correlate rogue DHCP, an unapproved AP, a missing signed-in kit and conflicting replies using the supplied evidence.' },
  { id: '4.3', domain: 4, title: 'Network security features, defense techniques and solutions', coverage: 'core', note: 'Preserve protections while restoring service. Practice access lists, DHCP snooping, BPDU guard and admission policy.' },
  { id: '5.1', domain: 5, title: 'Troubleshooting methodology', coverage: 'core', note: 'Every incident requires evidence, a change, and verification; debriefs reconstruct the method.' },
  { id: '5.2', domain: 5, title: 'Cabling and physical interface issues', coverage: 'core', note: 'Unplugged/incorrect patch, duplex mismatch, counters, TDR.' },
  { id: '5.3', domain: 5, title: 'Network service issues', coverage: 'core', note: 'DHCP, DNS, VLAN, routing, ACL, STP loop faults.' },
  { id: '5.4', domain: 5, title: 'Performance issues', coverage: 'partial', note: 'Loss, jitter and voice quality, interference, congestion under load and capacity after a failure.' },
  { id: '5.5', domain: 5, title: 'Tools and protocols for troubleshooting', coverage: 'core', note: 'ping, tracert/traceroute, pathping, nslookup/dig, curl, ipconfig/ip, show commands, journalctl.' },
];

export const DOMAINS = {
  1: { name: 'Networking Concepts', weight: 23 },
  2: { name: 'Network Implementation', weight: 20 },
  3: { name: 'Network Operations', weight: 19 },
  4: { name: 'Network Security', weight: 14 },
  5: { name: 'Network Troubleshooting', weight: 24 },
};
