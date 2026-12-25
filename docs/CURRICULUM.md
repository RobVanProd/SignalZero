# Curriculum map (N10-009)

What the shift trains, incident by incident. Builds on the v0.2 plan in [`prototype/v0.2/NETWORK_PLUS_CURRICULUM_PLAN.md`](../prototype/v0.2/NETWORK_PLUS_CURRICULUM_PLAN.md). Objective titles are paraphrased from CompTIA's published N10-009 objectives. Unofficial.

The game has two halves, and they are kept apart on purpose.

- **The shift** (Lesson 1, incidents, Night Shift challenges): practice on a simulated network. It covers part of the exam, in depth. This document describes it.
- **The Network+ course:** all 25 objectives of the exam, as manual pages, questions, practical exercises and mock exams. [`EXAM_COURSE.md`](EXAM_COURSE.md) describes it, with its own record and its own test.

## Evidence ladder (per objective)

| Level | Evidence | Where it comes from |
|---|---|---|
| 1 Guided | Solved a campaign incident tagged with the objective | Scripted incident, hints available, trainer notes on |
| 2 Unguided | Solved a Night Shift challenge involving it with **zero hints** | Randomised addressing/VLANs, injected faults, no trainer notes |
| 3 Delayed | An unguided success ≥ 24 h after the first success on the objective | Same, later |
| 4 Transfer | Player reports doing the equivalent task on real or emulated gear | Self-reported only; the game cannot verify it |

A level is evidence of practice inside this simulator. It is not an exam-readiness score. Answers given in the Network+ course do not count here, and incidents do not count there.

## Campaign incidents

All 20 incidents have an optional step-by-step coach. Act III brings faults from the randomized ticket library into guided practice on the persistent network.

| # | Incident | Fault | What a correct fix requires | N10-009 |
|---|---|---|---|---|
| M01 | The Broken Link | Router–switch patch cord missing; console-port decoys | Read link state / TDR, patch correctly, confirm on a device | 1.5, 2.4, 5.2, 5.5, 5.1 |
| M02 | No One Has an Address | dhcpd crashed on a config syntax error | APIPA recognition, systemctl/journalctl, fix config, `dhcpd -t`, start, renew | 3.4, 5.3, 5.5, 1.4, 1.7 |
| M03 | The Wrong Destination | Stale A record to a live decommissioned server + client cache | Compare DNS vs documentation, edit zone, `rndc reload`, flush cache, verify with curl (ping alone fails the check) | 3.4, 5.3, 5.5, 1.4, 3.1 |
| M04 | The Last Hop | Default route next hop outside the connected /30 (configured, not installed) | tracert, routing table vs running-config, fix route, verify HTTPS | 2.1, 5.3, 5.5, 1.7 |
| M05 | Uninvited Guest | Guest AP in the clinic VLAN | Move VLAN, give the guest a new lease, inbound ACL that still permits DNS and internet, test both directions from the guest | 2.2, 4.1, 4.3, 1.4, 5.3 |
| M06 | Broadcast Storm | Two risers with STP disabled | Read MAC-flap logs/CPU, restore loop prevention or remove the path; aftershock measures outage of the chosen method (rapid failover needs Rapid PVST+ on both switches; PortFast trunk toward the router) | 2.2, 5.3, 3.2, 1.6, 5.1 |
| M07 | A Different Floor | Staff VLAN gateway lacks `ip helper-address` | Broadcast domains vs relay, giaddr scope selection | 3.4, 2.1, 5.3, 1.4 |
| M08 | Fifty Cameras | /27 scope exhausted; overlap trap with door-controller /27 | Size a non-overlapping /26+, change gateway and scope together, force renewals | 1.7, 3.4, 3.1, 5.3 |
| M09 | Mostly Working | One end hard-coded 100/full → partner half duplex | pathping, interface counters on both ends, CDP log, fix both ends, test call MOS ≥ 4.0 | 5.4, 5.2, 2.2, 3.2, 5.5 |
| M10 | Someone Else's Network | Rogue DHCP on a lobby jack | Identify via lease details and MAC table, contain (shut/unplug), prevent (snooping + trusted uplink); aftershock tests prevention | 4.2, 4.3, 3.4, 5.3, 2.2 |
| M11 | The Other Stack | IPv6 was never enabled; the backup vendor accepts uploads over IPv6 only | AAAA vs A, link-local vs global, WAN address, a /64 on the LAN so that hosts configure themselves, default route, no NAT, IPv4 left alone | 1.8, 3.4, 5.3, 5.5 |
| M12 | The Branch Clinic | Two stacked faults: OSPF hello timers differ at the two ends, and a leftover static route beats the OSPF route | Compare both ends over SSH, match the timers, then see that a full adjacency is not yet a working path; administrative distance; prove both directions. The report says how long a silent failure would go unnoticed | 2.1, 1.6, 5.3, 5.5, 3.5 |
| M13 | The Audit Tag | Ward port shut | Distinguish administrative state from carrier loss, enable the jack and verify records | 2.2, 5.2, 5.5, 5.1 |
| M14 | The Missing Tag | VLAN pruned | Trace VLAN 10 across both trunks without dropping other VLANs | 2.2, 5.3, 5.1 |
| M15 | No Answer | Resolver stopped | Compare ICMP with DNS, restore named and verify by name | 3.4, 5.3, 5.1 |
| M16 | The Empty Desk | Web service stopped | Distinguish TCP refusal from DNS and TLS errors, restore nginx | 5.3, 1.4, 5.5, 5.1 |
| M17 | One Public Address | Missing inside NAT role | Restore PAT and reach the IPv4 archive | 2.1, 5.3, 5.1 |
| M18 | Return to Sender | Incorrect server gateway | Compare local and routed access, repair the return path in Netplan | 1.7, 5.3, 2.1, 5.1 |
| M19 | The Phantom Hop | Unused IPv6 next hop | Compare the installed route with the provider address and verify IPv6 uploads can reach the endpoint | 2.1, 1.8, 5.3, 5.1 |
| M20 | Two Calls at Dawn | Web outage plus shutdown jack | Repair both, then collect fresh HTTPS evidence at both desks | 5.3, 1.4, 5.5, 2.2, 5.2, 5.1 |

## Night Shift fault library (challenges)

22 faults, one or two per ticket:

- **Switching:** access port administratively down · host port in the wrong VLAN · VLAN removed from the riser trunks · spanning tree disabled with redundant risers · duplex mismatch on the voice path.
- **Services:** DHCP relay missing on a gateway · DHCP service stopped · DHCP scope hands out the wrong gateway · DNS record points at the wrong host · DNS service down · web service stopped · server has the wrong default gateway.
- **Routing and filtering:** default route next hop wrong · PAT not applied to a VLAN · guest ACL blocks DNS.
- **IPv6:** router advertisements suppressed on the clinic VLAN · IPv6 default route points at a host that does not exist · IPv6 edge ACL blocks Neighbor Discovery.
- **OSPF:** OSPF area mismatch on the private WAN · passive interface on the OSPF uplink · static route overrides the OSPF route · clinic VLAN missing from OSPF.

Each challenge: random site octet, VLAN IDs and subnet octets that deliberately do **not** match the campaign's "VLAN n = 10.x.n.0" convention; healthy build verified; faults injected; reference repair applied to a copy to prove solvability; ticket shows only user symptoms and change-record noise. Every ticket also counts for 5.1, the method: closing one takes a finding, a change and a proof.

## What the simulator covers

| Coverage | Objectives |
|---|---|
| Core (incident + challenge practice) | 1.4, 1.7, 2.1, 2.2, 3.4, 4.3, 5.1, 5.2, 5.3, 5.5 |
| Partial | 1.1, 1.2, 1.5, 1.6, 1.8, 2.4, 3.1, 3.2, 3.5, 4.1, 4.2, 5.4 |
| Not simulated | 1.3 cloud, 2.3 wireless, 3.3 disaster recovery |

"Core" does not mean the whole objective either: 2.1 has static routes, PAT and OSPF, but no first-hop redundancy, EIGRP or BGP. Someone who masters the shift alone would meet many exam questions they have never seen. That is what the course is for. `src/content/objectives.js` says for each objective what is missing.

Domain weights: concepts 23 %, implementation 20 %, operations 19 %, security 14 %, troubleshooting 24 %.

## Next simulated content, in priority order (only after the playtest gate)

1. Wireless (2.3) as a deep system: AP placement, channel overlap, band steering, WPA2/3-Enterprise vs PSK, roaming.
2. First-hop redundancy (2.1) with a WAN failover incident. (OSPF: done, M12.)
3. DHCPv6 and RA guard (1.8, 3.4). (Dual stack with SLAAC: done, M11.)
4. Monitoring (3.2): SNMP/syslog/NetFlow baselines before diagnosis.
5. Remote access (3.5): out-of-band console when in-band management is down; split vs full tunnel VPN.
