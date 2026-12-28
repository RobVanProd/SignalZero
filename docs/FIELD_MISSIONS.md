# Field missions

Open **Field missions** from the title screen or a paused shift. The field desk also runs without the 3D room. Add `?field` to the game URL for the board or `?field=F18` for the roaming walk test. Progress stays in this browser. Returning to the room restores the paused shift.

The **Network+ practice plan** (`?field=plan`) connects each of the 25 objectives to exercises, night incidents and course pages. Try `?field=plan-2.3` for wireless. An open job or due recheck takes priority. A missed question can suggest a related instrument. Expand the lists of decisions and background topics to go straight to the relevant jobs.

1. **Start with working equipment.** Open **How to read this** for definitions. Predict the result of two changes or choose **Show me**. In F01–F10 open **Follow the signal** to see where a path stops. From F11 on, **Walk the checks** explains the readings and shows the math behind decisions. Choose **First stop** to jump to a failure. Compare the readings with the original. Experiment freely and restore the example.
2. **Take a guided job.** Read its site plan. Inspect the failed service and follow the coach to a setting. Try a draft on a copy, then deploy. Some settings need to change together to keep a service running. If a reading gets worse, roll back. Then verify from the user side.
3. **Try a new site alone.** Settings that worked on the last order will fail at the new site. Requesting coaching makes the current attempt guided. The receipt shows the changes, their consequences and a related course practical.
4. **Repeat later.** Return at least 24 hours after your first solo repair. Start a fresh solo assignment on different equipment where that first plan will fail. Recheck credit is recorded per mission.

Try the read-only **test kit** in F91–F95. Select a tool or type a line from its command list. The output comes from the current simulated site. Compare the original observations with the live results. Reading a record changes no device and gives no credit.

After sign-off, **Undo one change on a copy** invites you to predict which tests would fail. **Try three questions** draws from the regular Network+ practice bank. These checks have no effect on your repair record. Exit the course to return to the receipt.

## Training route

Open **Training route** from the board. A direct link such as `?field=route-3` selects a stage. Follow the recommended step to alternate between new skills, solo repairs and calls that require three instruments. The next step comes from your saved orders, so you can move between the route and the subject chapters. Every step is available immediately.

Open **Night shift practice** here to try an incident on a separate copy of the district. Finishing or leaving returns you to the route. Your ongoing campaign keeps its own save. A direct link or a browser without WebGL opens the network desk. Enter from the 3D title screen to practice in the room.

| Stage | What to practice | Suggested order |
|---|---|---|
| 1 · Open the clinic | Get a desk online. Follow the request through its cable, address, lease and name to an application. Then check the rest of the building. | F01 → F02 → F03 → F04 → F05 → F12 → D01 → F06 → F45 → D15 → F50 → F15 → D16 → F17 → F19 → D02 → F67 → F75 → F68 → D24 |
| 2 · Connect the floors | Carry several services on a shared network. Test who can connect, which route wins, how a spare takes over and what the equipment reports. | F07 → F08 → F09 → F39 → D09 → F11 → F31 → F32 → D14 → F61 → F62 → F63 → D21 → F14 → F16 → F43 → D04 → F28 → F57 → D03 |
| 3 · Keep a call alive | Trace a voice or video call from the handset to the far side of town. Isolate radio, transport, load and packet size problems. | F41 → F10 → F54 → D18 → F66 → F69 → F72 → D23 → F18 → F33 → F25 → D05 → F13 → F27 → F42 → D06 → F64 → F65 → F74 → D22 |
| 4 · Run the archive | Link the buildings and scale a public service. Follow the data all the way into storage and test what survives a failure. | F70 → F76 → F77 → D25 → F46 → F47 → F53 → D17 → F48 → F49 → F23 → D07 → F21 → F44 → F52 → D20 → F22 → F51 → F38 → D08 |
| 5 · Protect the district | Decide who should have access and prove everyone else stays out. Preserve the evidence when reports disagree. | F26 → F24 → F30 → D10 → F20 → F56 → F60 → D13 → F29 → F35 → F58 → D11 → F73 → F84 → F89 → D27 → F86 → F87 → F88 → D30 |
| 6 · Lead the handover | Plan recovery, rehearse changes and make trade-offs with incomplete information. Leave a service another engineer can operate. | F36 → F37 → F40 → D12 → F55 → F59 → F34 → D19 → F71 → F78 → F79 → D26 → F80 → F81 → F82 → D28 → F83 → F85 → F90 → D29 |
| 7 · Take the relief desk | Read the tools yourself. Use the records to decide what failed, what a test can prove and when to hand the case to another team. | F91 → F92 → F93 → D31 → F94 → F95 → F96 → D32 → F97 → F98 → F99 → D33 → F100 → F101 → F102 → D34 → F103 → F104 → F105 → D35 |

## Starting points by objective

Open **Training route** and pick the console lesson. Then try a field order with a working example. Find the practical in **Network+ practice plan**. In **Night Shift challenge**, use **Practice focus** to practice that heading on a changed network. The last column counts possible primary fault types. These are starting points within an objective. A single repair cannot assess an entire heading.

The [spreadsheet](FIELD_CROSSWALK.csv) lists field decisions and course practicals by study point. Its last three columns apply to the wider heading. The randomized fault names can give away a diagnosis.

| Objective | First console lesson | Field orders | Course practicals | Night fault types |
|---|---|---|---|---|
| 1.1 · The seven OSI layers | L01 · Layer 2 (Ethernet frames, MAC addresses, switches) vs Layer 3 (IP packets, routers) | F01 F02 F05 F41 F42 F53 F74 F97 | Sort the findings in a trouble ticket<br>What is in the frame here? | 4 |
| 1.2 · Appliances, applications and functions | L14 · Separate the proxy listener from the load balancer’s eligible workers | F18 F19 F22 F26 F27 F33 F41 F49 F52 F83 F85 F94 F97 F98 | A network with empty places | 2 |
| 1.3 · Cloud concepts and connectivity | L14 · Scale a virtual private cloud across two availability zones | F21 F22 F23 F24 F27 F51 F53 F83 F99 | Routes and rules for a cloud network | 5 |
| 1.4 · Ports, protocols and traffic types | L01 · Broadcast (ARP request) vs unicast (ARP reply, echo request/reply) | F03 F04 F05 F24 F31 F32 F42 F43 F44 F49 F52 F71 F72 F73 F78 F91 F92 F97 F98 F100 | New firewall rules for the branch | 4 |
| 1.5 · Cables, wireless, transceivers and connectors | L06 · Twisted pairs and connector roles | F12 F13 F49 F50 F61 F62 F64 F65 | Order parts for four links<br>Six parts without labels | 3 |
| 1.6 · Topologies and architectures | L14 · Trace north-south client traffic and east-west traffic inside the provider network | F46 F47 F76 F96 | Three networks for one customer | 1 |
| 1.7 · IPv4 addressing | L01 · Subnets and CIDR prefix lengths (/24, /26), which addresses share a network | F02 F06 F21 F43 F70 F91 | One block, four departments<br>Which of them does not belong? | 4 |
| 1.8 · Modern networks | L09 · Dual stack, link-local scope and Neighbor Discovery | F10 F25 F28 F34 F53 F54 F59 F78 F81 F82 F84 F92 F99 F100 F101 | What has drifted?<br>Four sites on the way to IPv6 | 3 |
| 2.1 · Routing | L04 · Static, default and longest prefix match | F08 F21 F23 F27 F39 F54 F76 F77 F92 F98 | Five packets, one router<br>Who gets the reply?<br>The second site is cut off | 10 |
| 2.2 · Switching | L05 · Access VLANs and allowed tags on a trunk | F07 F09 F11 F42 F48 F53 F57 F66 F69 F76 F78 F94 | A network for the new office<br>Set up a switch from the port list<br>Which port is blocked?<br>One trunk, one fault | 6 |
| 2.3 · Wireless | L11 · Profiles, channel blocks and two-way coverage | F16 F17 F19 F20 F58 F64 F95 | Channel and power on one floor<br>Three networks, one set of access points | 3 |
| 2.4 · Physical installation | L06 · Permanent runs and patch leads | F01 F14 F15 F50 F63 F96 | One rack: space, power and airflow | 3 |
| 3.1 · Processes and procedures | L08 · Document address use | F01 F06 F16 F18 F25 F34 F37 F40 F46 F50 F55 F58 F62 F82 F90 F94 F96 F101 | One draft, four tickets, one night<br>Four lists and what really answers | 2 |
| 3.2 · Monitoring | L13 · Select a port and direction and correlate a capture with switch logs | F31 F32 F33 F34 F35 F40 F47 F68 F69 F80 F86 F102 | Who polls whom, and how securely<br>Three event logs of one night | 2 |
| 3.3 · Disaster recovery | L14 · Test active-active and active-passive recovery against time and data limits | F22 F30 F36 F37 F38 F39 F40 F46 F49 F65 F77 F105 | A recovery plan for four services | 3 |
| 3.4 · Network services: DHCP, DNS and time | L02 · Lease, scope, gateway, DNS options and relay | F03 F04 F10 F32 F38 F44 F45 F54 F75 F79 F87 F91 F93 | A DHCP scope for a new network<br>The DNS records of a small company<br>No address, or the wrong one | 5 |
| 3.5 · Network access and management | L12 · Local console and in-band SSH | F26 F27 F30 F71 F80 F84 F101 | Five ways in, three packets | 1 |
| 4.1 · Security concepts | L05 · Separate visitors and staff | F05 F19 F24 F26 F28 F30 F56 F59 F60 F72 F73 F74 F84 F85 F89 F90 F99 F100 F105 | Who gets in, and how | 4 |
| 4.2 · Attacks | L13 · Identify a rogue DHCP offer without assuming intent | F29 F58 F60 F85 F87 F88 F93 F103 F104 | Three reports, three attacks | 1 |
| 4.3 · Defenses | L05 · Extended access lists, order and direction | F05 F24 F28 F29 F56 F57 F71 F84 F86 F100 F103 | Three lines for the router<br>Keep the guests out<br>Inspect a new switch | 7 |
| 5.1 · The troubleshooting methodology | L01 · Gather information, theory, test, fix, verify full functionality | F05 F29 F34 F35 F40 F58 F60 F67 F88 F90 F101 F103 F104 | What has to happen now? | 42 |
| 5.2 · Cabling and interface issues | L06 · No link, disabled and duplex mismatch | F01 F11 F12 F13 F14 F33 F42 F48 F50 F57 F61 F69 | Three cables on the test bench<br>Five ports, five faults<br>Who gets power? | 6 |
| 5.3 · Network service issues | L01 · Incorrect default gateway, routing table and default routes, incorrect subnet mask (prediction only) | F02 F03 F07 F08 F09 F10 F21 F23 F24 F26 F29 F39 F45 F53 F56 F66 F86 F91 F94 | A week at the help desk<br>One complaint, a whole building to search | 24 |
| 5.4 · Performance issues | L11 · Separate the negotiated rate from useful throughput | F11 F16 F17 F18 F20 F22 F25 F33 F43 F47 F48 F51 F52 F64 F65 F74 F85 | One complaint, four measurements<br>Five devices, five complaints | 2 |
| 5.5 · Tools and commands | L01 · ping, ip (ip route, ip route get, ip neigh), arp and tcpdump (the frame view prints tcpdump -n -e lines) | F12 F62 F66 F68 F91 F92 F93 F94 F95 F98 | Six tickets without their tools<br>Eleven printouts, one fault<br>Which cable do you unplug? | 10 |

## Chapters

There are 105 different instruments with a worked installation and seven job variants apiece. Field decisions and readings use 414 of the course’s 416 study points. The other 2 provide background. See the [point-by-point crosswalk](FIELD_CROSSWALK.csv). A work order can use several concepts at once and cannot grade each one independently. The night column identifies live remote installations in the campaign.

## 01 · First contact

Trace a request from a wall jack to a working application.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F01 · Follow the cord | Trace a wall jack to a compatible enabled switch port. | Patch panel | Move one lead to Console. Compare the link light with the result of swapping two Ethernet leads. | 1.1, 2.4, 3.1, 5.2, 5.5 | — |
| F02 · One hop away | Predict which hosts a PC will try to reach directly. | IPv4 adapter | Shorten the prefix to /24. Look at the ARP target for the distant server. Then lengthen it to /29 and try the printer. | 1.1, 1.7, 5.3, 5.5 | — |
| F03 · A lease for every cart | Restore leases without assigning reserved addresses. | DHCP console | Keep the pool intact but point the relay at the wrong address. Then restore it and change only option 3. Which failure still leaves a valid lease? | 1.4, 3.4, 5.3 | — |
| F04 · A name in two places | Publish a changed address and check the client cache. | DNS publication | Keep the old cached answer and compare the direct lookup with the browser. Both web servers can return HTTP 200. | 1.4, 3.4, 5.5 | — |
| F05 · Past the ping | Find the first failure between a request and a secure response. | Request trace | Change just the certificate name. Then restore it and change the listener port. Compare a failed TLS check with a TCP reset. | 1.1, 1.4, 4.1, 4.3, 5.1 | — |

## 02 · Paths through Halden

Plan addresses, separate traffic and keep a spare path ready.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F06 · Split the floor | Allocate three non-overlapping networks of different sizes. | Address register | Give the second group a larger block. Watch both the usable count and the overlap check. Restore the plan and try another valid layout. | 1.7, 3.1 | — |
| F07 · What crosses the riser | Track tagged and untagged traffic across a trunk. | 802.1Q analyzer | Remove just the data VLAN from the allowed list. Restore it and move it to the native setting. Compare a missing frame with a frame that arrives untagged. | 2.2, 5.3, 5.5 | — |
| F08 · Float the backup | Keep a static route in reserve behind a learned route. | Route lookup | Change /24 to /25 while keeping the distance high. Compare hosts near opposite ends of the branch block. | 2.1, 5.3 | — |
| F09 · Cut one riser | Predict the blocked path and measure reconvergence. | Spanning-tree drill | Set both ends to PVST+. The steady path can still pass. Compare recovery time when the active cable is cut. | 2.2, 5.3, 1.6 | — |
| F10 · Two ways to get an address | Provide an IPv6 address and a default router. | IPv6 host trace | Block neighbor discovery. Compare what disappears with the result of clearing just the autonomous flag. The lab starts with an empty host cache on each run. | 1.8, 3.4, 5.3 | — |

## 03 · Physical plant

Trace copper, light, data and power through the equipment room.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F11 · Clear the video wall | Compare both ends of a link and retest under load. | Interface counters | Change Gi1 to Auto and watch the late collisions. Now force 10 full. Compare a slow link with a down link. | 2.2, 5.2, 5.4, 5.5 | — |
| F12 · When the lift starts | Select and terminate a copper run that passes the site tests. | Cable certifier | Swap the punch-down for a split pair. Compare the wire map and near-end crosstalk (NEXT). Restore it, then leave the shield open during the motor test. | 1.5, 5.2, 5.5 | — |
| F13 · A light at the other end | Balance an optical link budget and check both directions. | Optical power meter | Add 10 dB of attenuation, then swap the receive strand. What is the difference between a weak reading and a dark strand? | 1.5, 5.2 | — |
| F14 · Lights out at roll call | Budget power per port and across the entire switch. | PoE allocation | Restore the display bank to PoE. Then switch it back to wall power and lower just the AP port class. Compare total and per-port failures. | 2.4, 5.2, 5.5 | M23 |
| F15 · Keep dispatch breathing | Size protected power and keep equipment cool. | Rack power planner | Double the battery count. Observe which number changes. Then move a switch from A to B and compare the two power limits. | 2.4, 3.1 | — |

## 04 · Wireless

Plan channels, place radios and keep clients moving between cells.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F16 · On the same frequency | Plan clear 2.4 GHz channels from a survey. | Channel survey | Move the lobby one channel away from Tickets. Compare that overlap with using exactly the same channel. Widen both APs and inspect the bars. | 2.3, 5.4, 5.5, 3.1 | M21 |
| F17 · Room for a scan | Select a legal bonded channel that meets demand. | Bonded channel survey | Move the first slot into the radar hold. Then switch bands. Compare regulatory clearance with whether this cart can even join. | 2.3, 5.4, 5.5 | — |
| F18 · Six bays, one call | Check both directions through a handover zone. | Roaming walk test | Move AP 2 to the opposite row and turn it up to 22 dBm. Read both directions in the handover bay. Check whether turning up the AP helped the handset transmit. | 1.2, 2.3, 5.4, 3.1, 5.5 | — |
| F19 · Two doors into the ward | Roam between staff radios and isolate visitor traffic. | WLAN controller | Disable guest client isolation. Visitors can still sign in. Now restore it and put guests on the staff VLAN. Check which protections remain. | 1.2, 2.3, 4.1, 4.3 | — |
| F20 · The morning handover | Move capable clients between bands to release airtime. | Airtime scheduler | Move every cart to 5 GHz. Compare the spare capacity on each band. Then switch off the high band and watch the client count. | 2.3, 5.4 | — |

## 05 · Cloud and edge

Route through virtual networks and test the loss of a whole zone.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F21 · One way out | Give a private cloud worker an outbound path. | VPC route tables | Send the private default directly to the internet gateway. Assign a public address to the worker, then check which source the vendor sees. | 1.3, 1.7, 2.1, 5.3 | M26 |
| F22 · Half the city goes dark | Keep the service within capacity after a zone failure. | Load balancer drill | Remove one worker from zone B. Compare normal operation with a zone A outage. Then point the probe at a missing page. | 1.2, 1.3, 3.3, 5.4, 3.2 | — |
| F23 · The missing peer | Verify both routes of a private peering connection. | VPC peering | Leave the direct link up. Redirect only the archive route to Shared. Then try a /21 and compare the low and high peer addresses. | 1.3, 2.1, 5.3, 5.5 | — |
| F24 · Where the reply lands | Permit a request and its reply through different filters. | Cloud policy trace | Set both outbound port limits to the HTTPS server port. Follow the connection request (SYN) and reply (SYN-ACK) separately. | 1.3, 1.2, 1.4, 4.1, 4.3, 5.3 | M28 |
| F25 · Voices over three lines | Select paths by application needs during an outage. | SD-WAN paths | Put calls on the highest-capacity link. Compare loss and jitter. Then use the same circuit for primary and backup and read the cut drill. | 1.8, 3.1, 5.4 | M25 |

## 06 · Trust and access

Restore the right access while keeping private services private.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F26 · House call | Route private DNS, records and public traffic from home. | Remote access client | Change the VPN route to 10.160.8.0/24. The application address still matches. Check the route to the resolver and try the name. | 3.5, 1.2, 4.1, 5.3 | — |
| F27 · Gateway to gateway | Match both ends of a site-to-site connection. | Site-to-site VPN | Translate every source before the VPN. Compare the addresses leaving NAT with the local selector. Then disable translation completely and check public traffic. | 3.5, 1.3, 1.2, 2.1, 4.1 | — |
| F28 · A jack for a stranger | Assign the right network to an admitted device. | 802.1X policy | Set the RADIUS port to the accounting port, 1813. Compare the managed and unregistered clients. Then disable authentication and look for unsafe success. | 4.1, 4.3, 1.8 | M22 |
| F29 · Two offers, one desk | Identify a rogue address offer and recover the client. | DHCP incident log | Leave containment in place and turn off the release and renewal. The switch now protects future exchanges. Check which lease the existing desk still uses. | 4.2, 4.3, 3.2, 5.5, 5.3, 5.1 | — |
| F30 · A way back in | Reach a device through an independent management path. | Console access drill | Select the production circuit. Compare both operator sessions. Then restore the independent path and grant all staff access. Which test catches the exposure? | 3.5, 4.1, 4.3, 3.3 | — |

## 07 · Network operations

Read telemetry, test a theory and rehearse a safe rollout.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F31 · The quiet uplink | Confirm authenticated polling and notification delivery. | SNMP manager | Poll the spare interface instead. Then restore the correct index and move only the trap listener to port 161. Compare the two blind spots. | 3.2, 1.4 | M27 |
| F32 · The clock ran ahead | Align and collect events from several devices. | Event collector | Keep the log destination correct but change the NTP address. Which event now appears first? Then lower the severity limit to 3. | 3.2, 3.4, 1.4, 5.1 | — |
| F33 · The noon copy | Schedule competing traffic and measure the result. | Traffic scheduler | Remove the copy limit. Then put it back and reduce the voice reservation below demand. Compare congestion with priority drops. | 1.2, 3.2, 5.4, 5.2 | M24 |
| F34 · The rollback window | Stage a reversible change and check for drift. | Change rehearsal | Skip the snapshot and run the failure drill. Then restore it and change every switch at once. Compare the effect on recovery and availability. | 3.1, 3.2, 1.8, 5.1 | — |
| F35 · The reply on the wire | Collect evidence at a useful point and repeat the test. | Evidence recorder | Switch from a packet replay to a flow summary. Check which information disappears. Then record only frames entering the switch from the desk. | 3.2, 4.2, 5.1, 5.5 | — |

## 08 · Disaster recovery

Lose a router or a whole site. Measure recovery from the user’s end.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F36 · Two clocks for a disaster | Meet recovery time and acceptable data loss together. | Recovery planner | Buy a hot site and a 60-minute copy schedule. Change only the copy interval to 5 minutes. Compare the two limits and the bill. | 3.3 | M30 |
| F37 · The missing hours | Rebuild a backup chain and open a recovered record. | Restore sequence | Leave off the final incremental. Compare data loss with time saved. Try the differential instead and check whether it can be read. | 3.1, 3.3, 4.1 | — |
| F38 · The last cached address | Account for cached answers during a standby cutover. | Failover timeline | Set the TTL to 20 seconds only at failure. Compare the promotion time with the last cache refresh. Then apply the change a day earlier. | 3.3, 3.4, 3.2 | M29 |
| F39 · One address, two routers | Keep clients working when the active router loses its uplink. | Gateway redundancy | Disable WAN tracking and cut the upstream link. East stays visible on the LAN. Restore tracking, then disable preemption and watch which router remains active after repair. | 2.1, 5.3, 3.3 | — |
| F40 · The cost of being down | Calculate downtime and compare it with the service target. | Reliability report | Replay the old incidents with a local spare. Which mean changes in the proposed period? Compare the cost with the cheaper remote option. | 3.3, 3.1, 3.2, 5.1 | — |

## 09 · Inside a packet

Follow a packet between links, test its size and deliver it to the right audience.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F41 · A new frame at every hop | Follow one packet through a router and compare the frames. | Packet walk | Keep the router as the next hop but use its IP for the final destination. Then restore the server address, lower TTL and follow each frame. | 1.1, 1.2, 3.1, 5.5 | — |
| F42 · Small messages get through | Fit a large TCP segment through a tunnel. | Tunnel size test | Set the advertised data size to the full tunnel MTU. Compare a small message with the largest upload. Subtract both headers and repeat. | 1.1, 1.4, 2.2, 5.2, 5.4 | — |
| F43 · One feed for the concourse | Deliver a stream once across a shared link. | Group delivery monitor | Switch to individual copies. Now broadcast the same program. Compare shared link load and the number of unrelated desks receiving video. | 1.4, 1.7, 5.4 | — |
| F44 · The overnight mail run | Route mail to an exchanger and verify its return identity. | Mail delivery trace | Leave the MX correct and change the PTR. Compare a message arriving from another server with an outgoing message subject to reverse checks. | 1.4, 3.4 | — |
| F45 · Whose address is this? | Reconcile reservations with an active lease pool. | Lease audit | Change the reserved device to the retired card. Then restore the binding and double the cart lease. Inspect the last arriving cart. | 1.7, 3.4, 5.3 | — |

## 10 · Physical and logical design

Connect sites, racks and storage. Operate the network during a cut.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F46 · When the hub goes dark | Connect sites that must survive a circuit cut. | Metro circuit plan | Start with the star alone. Select Hub outage. Restore one link between clinics and trace who can still reach whom. Add the second link. | 1.6, 3.1, 3.3 | — |
| F47 · Two spines above the hall | Check east-west capacity with one spine unavailable. | Fabric planner | Give Compute two links to one spine. Take each spine offline separately. Then restore diversity and compare the smallest rate with the combined demand. | 1.6, 3.1, 3.2, 5.4 | — |
| F48 · One link on the drawing | Keep a bundle working through a member failure. | Link aggregation drill | Set this switch to passive while its peer waits. Then form the bundle and try the cut with just one member. Compare the data path with the bundle state. | 2.2, 5.2, 5.4 | — |
| F49 · Files and volumes | Choose paths for file and block storage. | Storage path test | Point both paths through fabric A. Compare a normal database mount with the result of losing A. Change the file service port separately. | 1.2, 1.4, 1.5, 1.6, 3.3 | — |
| F50 · The annex riser | Match fibers, optics and patch positions across two closets. | Fiber distribution panel | Select a long-reach module for the short multimode run. Then restore both endpoints and try a different patch panel position. | 1.5, 2.4, 3.1, 5.2 | — |

## 11 · Service delivery

Scale a booking service, connect two halls and audit the installed equipment.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F51 · The morning rush | Grow and shrink worker capacity on a private connection. | Hybrid cloud capacity | Keep the same ceiling but disable automatic scaling. Compare service during the surge with the cost after the rush. Then try the smallest private circuit. | 1.3, 4.1, 5.4 | — |
| F52 · The departure board | Publish cached content without exposing private pages. | Edge cache and anycast | Repeat the preferred edge in both slots. Check normal service, then withdraw that edge. Increase the cache lifetime and compare origin load with stale time. | 1.2, 1.4, 3.3, 5.4 | — |
| F53 · The archive between halls | Carry a tenant network across a correctly sized overlay. | VXLAN mapping | Put the same VLAN number at both edges. Then restore the local mapping and lower the outer MTU. Compare small and full-size packets. | 1.1, 1.8, 1.3, 2.2, 5.3 | — |
| F54 · A name from the old network | Connect IPv6-only clients to an IPv4-only service. | DNS64 and NAT64 | Change only the route to the translator. Look at the answer the client receives. Restore the route and suppress the native record instead. | 1.8, 3.4, 2.1 | — |
| F55 · Last day of support | Schedule updates and retire unsupported assets. | Lifecycle register | Replace an older device that still receives support. Compare the effect on compliance with the effect on the budget. Put the returned unit back on the books. | 3.1, 5.1 | — |

## 12 · Protecting the district

Test access at the network edge, on managed radios and at the equipment room door.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F56 · Read the temperature | Test allowed and denied flows between security zones. | Zone policy test | Allow new sessions from the collector to Control. Check whether the sensor reading changes. Then remove that permission and put a sensor in the controller VLAN. | 4.1, 4.3, 5.3 | — |
| F57 · The replaced desk | Protect a shared desk port without losing voice service. | Port security drill | Lower the limit below the combined phone and desktop count. Then restore the limit and compare a whole-port shutdown with restricting an extra address. | 4.3, 2.2, 5.2 | — |
| F58 · A second sign-in | Match a suspicious radio to the authorized inventory. | Radio inventory audit | Disable all managed wireless profiles. Compare authorized coverage with the state of the suspect jack. Restore them and keep the report. | 2.3, 4.1, 4.2, 5.1, 3.1 | — |
| F59 · Three hours of access | Limit changes by operator, time and place. | Operator access policy | Remove the location check. Then restore it and extend access by just one hour. Compare the replayed sessions with the work order. | 4.1, 1.8 | — |
| F60 · One badge short | Reconcile a physical access report with clocked evidence. | Facilities event review | Use the badge timestamp directly on the camera. Then correct the time and try closing every door to entry. Check what happens to permitted work. | 2.4, 4.1, 4.2, 3.2, 5.1 | — |

## 13 · On site

Match fittings, trace runs, check the rack and test a remote clinic’s backup link.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F61 · The parts tray | Match fittings to signals and size a rack jumper. | Connector tray | Put the coax bayonet on the workstation run. Compare the third outlet with the rack link. | 1.5, 5.2 | — |
| F62 · Two unlabeled runs | Identify the far end of a copper and an optical run. | Cable tracing receiver | Switch off the desk tracer. Look at the electrical receiver and the enclosed optical detector. | 1.5, 5.5, 3.1 | — |
| F63 · Room for one shelf | Fit a shelf and verify the room before release. | Rack elevation | Shift the shelf up one U. Check clearance and room conditions separately. | 2.4 | — |
| F64 · Across the water | Match rooftop peers and check for disassociation. | Rooftop link survey | Rotate the roof link to an omnidirectional pattern. Compare enrollment with the weakest survey level. | 1.5, 2.3, 5.4 | — |
| F65 · The last ferry | Check a mobile clinic’s standby carrier against its contract. | Carrier cut drill | Move voice to the high satellite and compare the rate and round-trip time with the contract. | 1.5, 5.4, 3.3 | — |

## 14 · Follow the evidence

Compare user reports, switch records, packet traces and counter changes.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F66 · Where the phone went | Trace a desk from IP address to edge port using switch records. | Switch records | Aim the change at the uplink instead of the edge port. Follow the same MAC on the other switch. | 5.5, 2.2, 5.3 | — |
| F67 · Everyone is offline | Reproduce two reports and separate the causes. | Call recorder | Run the shared application test at both desks instead of the moved desk’s original task. Compare the two records. | 5.1 | — |
| F68 · Listen here | Compare tool output to locate a broken request. | Client and server trace | Move the listener to TCP 443 without editing the URL. Find the reset and the name lookup in the capture. | 1.4, 5.5, 3.2 | — |
| F69 · Count what changed | Distinguish new errors from old counter totals. | Counter snapshots | Force only one end of the link. Compare new runts with old and new CRC errors. | 5.2, 2.2, 5.5, 3.2 | — |
| F70 · The address drawers | Migrate legacy address labels to an assigned IPv4 prefix. | IPv4 migration ledger | Try 172.32.6.9 as a private address and keep the loopback check in place. | 1.7 | — |

## 15 · Application delivery

Follow a file transfer, a voice call and a browser session through their dependencies.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F71 · The night archive | Separate boot, transfer and remote management services. | Transfer policy | Ask the FTP client to transfer on TCP 22. Check whether the secure subsystem accepts it. | 1.4, 3.5, 4.3 | — |
| F72 · I hear ringing | Test signaling and audio for all simultaneous calls. | Voice and application ports | Remove the final media port and compare the registration with the last audio check. | 1.4, 4.1 | — |
| F73 · One badge, three services | Verify directory trust, federation and operator auditing. | Identity handoff | Point the browser assertion at the retired service. Compare directory, browser and switch results. | 1.4, 4.1 | — |
| F74 · Hold the line | Keep a private session usable across a long pause. | Session playback | Set the idle timer to exactly the pause. Compare the session resumption with the media format. | 1.1, 4.1, 5.4 | — |
| F75 · Still in staging | Reconcile authoritative records with the desktop view. | DNS delegation trace | Keep the local hosts entry while publishing the correct records. Compare a direct query with the browser destination. | 3.4 | — |

## 16 · Network control

Select routes, carry IPv6, align clocks and reconcile a cabinet inventory.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F76 · One building or four | Place the gateway on the right layer of a campus. | Campus path planner | Keep the right address and VLAN but move the gateway function to a Layer 2 access port. Check the resulting path. | 1.6, 2.1, 2.2 | — |
| F77 · Two ways out | Compare policy and metrics during withdrawal. | Route preference drill | Lower local preference on the contracted exit. Watch the two route selections separately. | 2.1, 3.3 | — |
| F78 · An island of IPv6 | Order a protected dual-family path that fits the packet. | Tunnel service order | Choose AH in place of encrypted ESP and compare the negotiation and confidentiality checks. | 1.8, 1.4, 3.5, 2.2 | — |
| F79 · The clock in the lab | Align timestamps with a traceable time source. | Precision clock trace | Reverse the correction sign. Compare the new sensor error with the logged time service. | 3.4, 3.2 | — |
| F80 · The missing cabinet | Reconcile the managed inventory with a scheduled import. | Management inventory | Reduce the import slot by one minute. Compare the inventory count with the manager’s approval. | 3.2, 3.5, 5.5 | — |

## 17 · Change window

Merge a template, rehearse an upgrade and manage provider responsibilities.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F81 · Two marked copies | Resolve a template conflict while preserving a newer change. | Configuration review | Carry over the old alert threshold from the approved staff branch. Compare the alert with the network assignments. | 1.8, 3.1 | — |
| F82 · No second truck | Plan licensed deployment waves with a rollback point. | Provisioning rehearsal | Update the whole shipment together. Check what remains online if that wave fails. | 1.8, 3.1 | — |
| F83 · Who patches the machine? | Assign a service owner and size a virtual appliance pool. | Service responsibility matrix | Remove the spare virtual firewall and compare normal traffic with the loss of one instance. | 1.2, 1.3 | — |
| F84 · Visitors at the gate | Publish one application while limiting document export. | Browser access policy | Keep the correct URL but allow every download. Inspect the request for the confidential report. | 1.8, 3.5, 4.3, 4.1 | — |
| F85 · Hold the appointment line | Protect legitimate requests during provider mitigation. | Provider response drill | Return the provider service to alert-only. Compare the approved request rate with total load at the origin. | 1.2, 4.2, 4.1, 5.4, 5.1 | — |

## 18 · Incident desk

Review defensive evidence, contain exposure and schedule the final changes.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F86 · The first alarm | Review edge alerts and restore authorized desk access. | Edge protection review | Keep the correct role but reduce the identity limit below the number of enrolled desk devices. | 4.2, 4.3, 5.3, 3.2 | — |
| F87 · Check the binding | Separate local address evidence from name-service evidence. | Integrity evidence | Keep encrypted resolver transport while dropping validation. Inspect the supplied bogus-record test. | 4.2, 3.4, 5.5, 5.1 | — |
| F88 · Three voices | Route reports to the right protective response. | Response handoff | Route the suspicious message to the paper-records team. Check which other reports are still handled correctly. | 4.2, 5.1 | — |
| F89 · Only what we need | Apply a retention schedule and check stored copies. | Retention ledger | Keep the live disk protected but leave snapshots in the clear. Read the stored-copies check. | 4.1 | — |
| F90 · Before sunrise | Prioritize approved safeguards within a change window. | Risk and change register | Defer the largest exposure. Compare available minutes with the total score covered. | 4.1, 3.1, 5.1 | — |

## 19 · Test kit

Read the address, trace, name, switch and radio measurements behind a diagnosis.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F91 · Three carts | Use address and neighbor records to restore two carts. | Cart test kit | Choose another local neighbor as gateway. Compare the lease count with the echo replies. | 1.7, 1.4, 5.3, 5.5, 3.4 | — |
| F92 · The quiet hop | Compare traces and installed routes in both IP families. | Dual-stack traces | Give the static route distance 255. Check the primary trace and the cut test separately. | 1.8, 2.1, 5.5, 1.4 | — |
| F93 · The signed mistake | Separate an obsolete publication from a confirmed false reply. | Answer comparison | Change the signed address and refresh the cache. Check whether validation also detects factual mistakes by the owner. | 3.4, 5.5, 4.2 | — |
| F94 · The missing floor | Reconcile physical, VLAN and routing views of a switch. | Switch inspection | Remove the local VLAN. Compare the port setting with the active trunk list. | 1.2, 2.2, 3.1, 5.5, 5.3 | — |
| F95 · Above the ceiling | Compare power, channel and transfer measurements. | Radio test kit | Leave only the temporary ad hoc pair. Compare the power report with the local transfer test. | 2.3, 5.5, 5.2 | — |

## 20 · Service boundaries

Trace a service through the facility, proxy, translation table, data centers and identity checks.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F96 · Behind the service door | Trace a facility tag to a locked rack with enough space. | Facility drawings | Raise the tray one position. Check the occupied unit above it and the cable destination. | 2.4, 3.1, 1.6 | — |
| F97 · A sign on each side | Publish the correct proxy listener and block the shortcut. | Proxy boundary | Keep the proxy working while allowing a direct request. Look for the exposure that a successful page load cannot show. | 1.2, 1.4, 1.1 | — |
| F98 · The empty import | Read a legacy file trace and restore its separate data path. | Archive replay | Reduce the translation budget by one. Observe the successful login and count the returned blocks. | 1.4, 2.1, 1.2, 5.5 | — |
| F99 · Both copies | Place each copy and size the link between data centers. | Placement and interconnect | Move only the replica to another region. Compare the tenancy reading with the locality check. | 1.3, 1.8, 4.1 | — |
| F100 · One more badge | Admit one device, verify the directory and restrict each session. | Session policy | Admit the registered address without repeating the user and device check. See how the revoked-session test behaves. | 1.4, 4.1, 4.3, 1.8 | — |

## 21 · Relief supervisor

Decide who owns a repair and which claims the available evidence supports.

| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|---|
| F101 · The change that came back | Restore the approved policy through its authoritative console. | Release console | Push a local configuration to a controller-owned switch. Watch the next sync and compare software and policy versions. | 1.8, 3.1, 3.5, 5.1 | — |
| F102 · Who filled the link? | Calculate the loaded direction and identify the largest traffic group. | Telemetry replay | Switch to the other direction. Compare the measured rate with the original alert threshold. | 3.2 | — |
| F103 · Two reports and a move | Separate a table incident, a segment violation and a planned move. | Protective work queue | Return the table incident to service. Compare the release decision with the work order that is still open. | 4.2, 4.3, 5.1 | — |
| F104 · What can we prove? | Distinguish a local address claim from verified interception. | Independent evidence | Treat an approved replacement as evidence of interception. Compare the conclusion with the independently verified record. | 4.2, 5.1 | — |
| F105 · The relief meeting | Lead a tabletop exercise without interrupting live users. | Recovery tabletop | Keep the timeline intact but replace the discussion with an outage. Read the authorization check. | 3.3, 4.1 | — |

## Dispatch calls

Open **Dispatch calls** on the board or use `?field=dispatch`. For an individual call, try `?field=D06`. These 35 calls combine existing instruments. The caller describes the required outcome. One or two stations have problems. Choose a local test and compare the current values with the site requirements and the last good reading. A change may still be within limits. Flag the measurement you suspect. Your first lead stays on the report, even when it is healthy.

A healthy station is read-only. On a failing station, deploy the repair, then test it locally. **Call back** repeats all three checks. Closing a call records its result separately, without field, shift or exam credit. Replaying changes both the affected stations and the installations.

| Call | A | B | C |
|---|---|---|---|
| D01 · First patient | F12 · Certify the new outlet | F04 · Look up the admissions site | F05 · Open a secure session |
| D02 · Morning rounds | F17 · Send a test scan | F19 · Cross the hall as staff | F03 · Renew the whole fleet |
| D03 · A borrowed desk | F57 · Plug in the replacement set | F28 · Present a staff identity | F07 · Follow voice and data upstairs |
| D04 · Platform change | F14 · Cold-start the platform switch | F16 · Survey the ticket radios | F43 · Send a platform bulletin |
| D05 · Stay on the line | F18 · Walk the concourse | F33 · Start the noon copy | F25 · Drop the primary carrier |
| D06 · The last image | F13 · Measure the optical link | F27 · Send between the clinics | F42 · Compare small and bulk uploads |
| D07 · Open the archive | F23 · Request a record from the ward | F48 · Unplug a replication member | F49 · Remove one storage fabric |
| D08 · The eight o’clock rush | F51 · Replay the morning rush | F22 · Take each service zone offline | F38 · Promote the standby site |
| D09 · Permission to cut | F09 · Cut the active riser | F39 · Remove the router uplink | F08 · Withdraw the branch route |
| D10 · Work from home | F26 · Connect the nurse’s device | F24 · Open the internal portal | F30 · Reach the emergency console |
| D11 · Second opinion | F58 · Reconcile the radio inventory | F29 · Compare the address offers | F35 · Review the saved exchange |
| D12 · The flood drill | F36 · Time an isolated recovery | F37 · Open the recovered index | F40 · Replay circuit outages |
| D13 · Temperature rounds | F20 · Run both radio cells at handover | F56 · Send a reading to the collector | F60 · Match badge and camera events |
| D14 · A missing minute | F11 · Replay the video wall feed | F31 · Replay the uplink alerts | F32 · Align the event records |
| D15 · Annex addressing | F06 · Check the building allocations | F02 · Print and retrieve a chart | F45 · Cycle the kiosk and carts |
| D16 · The night electrician | F15 · Rehearse a power failure | F50 · Trace the floor fiber | F01 · Test the three wall outlets |
| D17 · Two halls, three clinics | F47 · Remove each spine in turn | F53 · Move a full frame between halls | F46 · Remove the metropolitan hub |
| D18 · Two generations | F10 · Start the new records terminal | F41 · Trace the older desk request | F54 · Look up the two booking targets |
| D19 · An hour to change | F55 · Audit returned and installed units | F59 · Try the technician’s access window | F34 · Run a rollout and rollback |
| D20 · Publish the timetable | F44 · Deliver the staff notice | F52 · Read through both edge sites | F21 · Update the private worker |
| D21 · Keys to the cabinet | F63 · Inspect the shelf | F62 · Locate both runs | F61 · Check the parts tray |
| D22 · Consent by video | F74 · Replay the consultation | F65 · Cut the main link | F64 · Follow the roof peers |
| D23 · The queue at dispatch | F66 · Locate the moved phone | F72 · Ring every position | F69 · Repeat the load trial |
| D24 · First morning at reception | F67 · Repeat both reports | F75 · Open the published site | F68 · Record the booking exchange |
| D25 · The campus move | F70 · Read the new address ledger | F76 · Check the campus gateway | F77 · Withdraw the primary routes |
| D26 · A timestamp from the island | F79 · Compare the sensor clocks | F78 · Carry a full observation | F71 · Accept the archive |
| D27 · A visiting team | F84 · Open the visiting portal | F73 · Sign in as staff | F89 · Review the day’s export |
| D28 · The overnight shipment | F80 · Refresh the cabinet list | F81 · Review the candidate | F82 · Interrupt the upgrade |
| D29 · Keep the line open | F83 · Take one worker offline | F85 · Compare provider traffic | F90 · Review the change budget |
| D30 · One incident or three? | F87 · Compare trusted records | F88 · Replay the phone reports | F86 · Review the switch timeline |
| D31 · Lists at the bedside | F91 · Read the cart reports | F92 · Trace both families | F93 · Compare name servers |
| D32 · Opening the annex | F94 · Read the replacement switch | F95 · Compare power and airtime | F96 · Follow the reader label |
| D33 · Archive release | F97 · Request the feed | F98 · Replay an import | F99 · Measure the site copy |
| D34 · After synchronization | F100 · Check a kiosk session | F101 · Reconcile the release | F102 · Read the interval |
| D35 · The morning briefing | F103 · Assign the switch reports | F104 · Review the gateway record | F105 · Start the discussion |

## What the measurements mean

Each instrument models the equipment and thresholds printed on that order. A local channel plan, signal target, loss allowance, failover delay or traffic rate is specific to that scenario. Use the course pages for the wider objective and a separate supervised lab to check transfer to actual equipment.
