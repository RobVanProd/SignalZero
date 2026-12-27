# Curriculum map (N10-009)

What the shift trains, incident by incident. Builds on the v0.2 plan in [`prototype/v0.2/NETWORK_PLUS_CURRICULUM_PLAN.md`](../prototype/v0.2/NETWORK_PLUS_CURRICULUM_PLAN.md). Objective titles are paraphrased from CompTIA's published N10-009 objectives. Unofficial.

[Choose a guided file and independent follow-up for each objective](PRACTICE_MAP.md). The campaign, Call desk, Relief shift and exam course maintain separate evidence.

- **The shift** (Lesson 1, incidents, Night Shift challenges): practice on a simulated network. It covers part of the exam, in depth. This document describes it.
- **The Network+ course:** all 25 objectives of the exam, as manual pages, questions, practical exercises and mock exams. [`EXAM_COURSE.md`](EXAM_COURSE.md) describes it, with its own record and its own test.

- **[Call desk](CALL_DESK.md)** adds 48 cases in the room. A solo close requires the requested observations before the first change, working services, fresh user tests and no hints or additional monitored outages. It never contributes to the independent random-ticket count.
- **[Relief shift](RELIEF_SHIFT.md)** adds 96 focused repairs and 24 mixed calls. A receipt records a verified repair, a prediction about a changed setting and whether the player solved the order at a different site later. These receipts leave the existing exam and campaign rules unchanged.

## Evidence ladder (per objective)

| Level | Evidence | Where it comes from |
|---|---|---|
| 1 Guided | Solved a campaign incident tagged with the objective | Scripted incident, hints available, trainer notes on |
| 2 Unguided | Solved a Night Shift challenge involving it with **zero hints** | Randomised addressing/VLANs, injected faults, no trainer notes |
| 3 Delayed | An unguided success ≥ 24 h after the first success on the objective | Same, later |
| 4 Transfer | Player reports doing the equivalent task on real or emulated gear | Self-reported only; the game cannot verify it |

A level is evidence of practice inside this simulator. It is not an exam-readiness score. Answers given in the Network+ course do not count here, and incidents do not count there.

## Campaign incidents

All twelve campaign incidents have an optional step-by-step coach. It reacts to commands, the configuration and service results. In M05 the player checks both a blocked clinic request and a working portal. In M06 the second riser tests the repair. In M07 they compare a working relay with the silent staff gateway. In M08 they size a subnet, protect an adjacent range, edit a real simulated DHCP file and renew the bank. In M09 they compare both ends of a link. In M10 they trace an unwanted DHCP response to a switch port and test the policy after the device moves.

Every incident report offers a [related field order](PRACTICE_MAP.md) on different equipment. Try the repair with guidance or take it solo. Return to the report to compare the evidence and continue the campaign.

The original facilitator links (`?playtest` and `?lesson`) retain coaching on M01–04 and M11–12. Those conditions keep the earlier trial protocol comparable. Run new trials of the full walkthrough separately.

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

## Night Shift fault library (challenges)

22 faults, one or two per ticket:

- **Switching:** access port administratively down · host port in the wrong VLAN · VLAN removed from the riser trunks · spanning tree disabled with redundant risers · duplex mismatch on the voice path.
- **Services:** DHCP relay missing on a gateway · DHCP service stopped · DHCP scope hands out the wrong gateway · DNS record points at the wrong host · DNS service down · web service stopped · server has the wrong default gateway.
- **Routing and filtering:** default route next hop wrong · PAT not applied to a VLAN · guest ACL blocks DNS.
- **IPv6:** router advertisements suppressed on the clinic VLAN · IPv6 default route points at a host that does not exist · IPv6 edge ACL blocks Neighbor Discovery.
- **OSPF:** OSPF area mismatch on the private WAN · passive interface on the OSPF uplink · static route overrides the OSPF route · clinic VLAN missing from OSPF.

Each challenge: random site octet, VLAN IDs and subnet octets that deliberately do **not** match the campaign's "VLAN n = 10.x.n.0" convention; healthy build verified; faults injected; reference repair applied to a copy to prove solvability; ticket shows only user symptoms and change-record noise. Every ticket also counts for 5.1, the method: closing one takes a finding, a change and a proof.

## What the original room simulation covers

This table describes the campaign and random ticket engine. The separate Relief shift instruments add cloud, wireless and recovery practice. The [coverage table](PRACTICE_COVERAGE.csv) distinguishes the four records.

| Coverage | Objectives |
|---|---|
| Core (incident + challenge practice) | 1.4, 1.7, 2.1, 2.2, 3.4, 4.3, 5.1, 5.2, 5.3, 5.5 |
| Partial | 1.1, 1.2, 1.5, 1.6, 1.8, 2.4, 3.1, 3.2, 3.5, 4.1, 4.2, 5.4 |
| Not simulated | 1.3 cloud, 2.3 wireless, 3.3 disaster recovery |

"Core" does not mean the whole objective either: 2.1 has static routes, PAT and OSPF, but no first-hop redundancy, EIGRP or BGP. Someone who masters the shift alone would meet many exam questions they have never seen. That is what the course is for. `src/content/objectives.js` says for each objective what is missing.

Domain weights: concepts 23 %, implementation 20 %, operations 19 %, security 14 %, troubleshooting 24 %.

## Candidates for further integration into the 3D room

The items below were on the original room roadmap. Some are now playable in the separate workbench. A supervised learner trial should still test what transfers.

1. Wireless (2.3) as a deep system: AP placement, channel overlap, band steering, WPA2/3-Enterprise vs PSK, roaming.
2. First-hop redundancy (2.1) with a WAN failover incident. (OSPF: done, M12.)
3. DHCPv6 and RA guard (1.8, 3.4). (Dual stack with SLAAC: done, M11.)
4. Monitoring (3.2): SNMP/syslog/NetFlow baselines before diagnosis.
5. Remote access (3.5): out-of-band console when in-band management is down; split vs full tunnel VPN.
