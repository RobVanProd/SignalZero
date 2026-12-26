# Field missions

Open **Field missions** from the title screen or a paused shift. The field desk also runs without the 3D room. Add `?field` to the game URL for the board or `?field=F18` for the roaming walk test. Progress stays in this browser. Returning to the room restores the paused shift.

1. **Start with working equipment.** Try the experiment on the order. Predict what should still work. Compare the changed readings to the original and restore the example.
2. **Take a guided job.** Read its site plan. Inspect the failed service, edit the settings and deploy. Check the new readings. If the change made things worse, roll back. Then verify from the user side.
3. **Try a new site alone.** Settings that worked on the last order will fail at the new site. Requesting coaching makes the current attempt guided. The receipt shows the changes, their consequences and a related course practical.
4. **Repeat later.** Return at least 24 hours after your first solo repair. Start a fresh solo assignment on different equipment where that first plan will fail. Recheck credit is recorded per mission.

There are 40 different instruments with a worked installation and seven job variants apiece. Objective links cover selected parts of each topic. The field registry links to 205 of the course’s 416 study points. These links describe the teaching context, including background knowledge. They do not mean each point is independently assessed. A night incident in the last column uses the instrument as a live dependency.

## 01 · First contact

Trace a request from a wall jack to a working application.

| Job | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|
| F01 · Follow the cord | Patch panel | Move one lead to Console. Compare the link light with the result of swapping two Ethernet leads. | 1.1, 2.4, 3.1, 5.2, 5.5 | — |
| F02 · One hop away | IPv4 adapter | Shorten the prefix to /24. Look at the ARP target for the distant server. Then lengthen it to /29 and try the printer. | 1.1, 1.7, 5.3, 5.5 | — |
| F03 · A lease for every cart | DHCP console | Keep the pool intact but point the relay at the wrong address. Then restore it and change only option 3. Which failure still leaves a valid lease? | 1.4, 3.4, 5.3 | — |
| F04 · A name in two places | DNS publication | Keep the old cached answer and compare the direct lookup with the browser. Both web servers can return HTTP 200. | 1.4, 3.4, 5.5 | — |
| F05 · Past the ping | Request trace | Change just the certificate name. Then restore it and change the listener port. Compare a failed TLS check with a TCP reset. | 1.1, 1.4, 4.1, 4.3, 5.1 | — |

## 02 · Paths through Halden

Plan addresses, separate traffic and keep a spare path ready.

| Job | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|
| F06 · Split the floor | Address register | Give the second group a larger block. Watch both the usable count and the overlap check. Restore the plan and try another valid layout. | 1.7, 3.1 | — |
| F07 · What crosses the riser | 802.1Q analyzer | Remove just the data VLAN from the allowed list. Restore it and move it to the native setting. Compare a missing frame with a frame that arrives untagged. | 2.2, 5.3, 5.5 | — |
| F08 · Float the backup | Route lookup | Change /24 to /25 while keeping the distance high. Compare hosts near opposite ends of the branch block. | 2.1, 5.3 | — |
| F09 · Cut one riser | Spanning-tree drill | Set both ends to PVST+. The steady path can still pass. Compare recovery time when the active cable is cut. | 2.2, 5.3, 1.6 | — |
| F10 · Two ways to get an address | IPv6 host trace | Block neighbor discovery. Compare what disappears with the result of clearing just the autonomous flag. The lab starts with an empty host cache on each run. | 1.8, 3.4, 5.3 | — |

## 03 · Physical plant

Trace copper, light, data and power through the equipment room.

| Job | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|
| F11 · Clear the video wall | Interface counters | Change Gi1 to Auto and watch the late collisions. Now force 10 full. Compare a slow link with a down link. | 2.2, 5.2, 5.4, 5.5 | — |
| F12 · When the lift starts | Cable certifier | Swap the punch-down for a split pair. Compare the wire map and near-end crosstalk (NEXT). Restore it, then leave the shield open during the motor test. | 1.5, 5.2, 5.5 | — |
| F13 · A light at the other end | Optical power meter | Add 10 dB of attenuation, then swap the receive strand. What is the difference between a weak reading and a dark strand? | 1.5, 5.2 | — |
| F14 · Lights out at roll call | PoE allocation | Restore the display bank to PoE. Then switch it back to wall power and lower just the AP port class. Compare total and per-port failures. | 2.4, 5.2, 5.5 | M23 |
| F15 · Keep dispatch breathing | Rack power planner | Double the battery count. Observe which number changes. Then move a switch from A to B and compare the two power limits. | 2.4, 3.1 | — |

## 04 · Wireless

Plan channels, place radios and keep clients moving between cells.

| Job | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|
| F16 · On the same frequency | Channel survey | Move the lobby one channel away from Tickets. Compare that overlap with using exactly the same channel. Widen both APs and inspect the bars. | 2.3, 5.4, 5.5, 3.1 | M21 |
| F17 · Room for a scan | Bonded channel survey | Move the first slot into the radar hold. Then switch bands. Compare regulatory clearance with whether this cart can even join. | 2.3, 5.4, 5.5 | — |
| F18 · Six bays, one call | Roaming walk test | Move AP 2 to the opposite row and turn it up to 22 dBm. Read both directions in the handover bay. Check whether turning up the AP helped the handset transmit. | 1.2, 2.3, 5.4, 3.1, 5.5 | — |
| F19 · Two doors into the ward | WLAN controller | Disable guest client isolation. Visitors can still sign in. Now restore it and put guests on the staff VLAN. Check which protections remain. | 1.2, 2.3, 4.1, 4.3 | — |
| F20 · The morning handover | Airtime scheduler | Move every cart to 5 GHz. Compare the spare capacity on each band. Then switch off the high band and watch the client count. | 2.3, 5.4 | — |

## 05 · Cloud and edge

Route through virtual networks and test the loss of a whole zone.

| Job | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|
| F21 · One way out | VPC route tables | Send the private default directly to the internet gateway. Assign a public address to the worker, then check which source the vendor sees. | 1.3, 1.7, 2.1, 5.3 | M26 |
| F22 · Half the city goes dark | Load balancer drill | Remove one worker from zone B. Compare normal operation with a zone A outage. Then point the probe at a missing page. | 1.2, 1.3, 3.3, 5.4, 3.2 | — |
| F23 · The missing peer | VPC peering | Leave the direct link up. Redirect only the archive route to Shared. Then try a /21 and compare the low and high peer addresses. | 1.3, 2.1, 5.3, 5.5 | — |
| F24 · Where the reply lands | Cloud policy trace | Set both outbound port limits to the HTTPS server port. Follow the connection request (SYN) and reply (SYN-ACK) separately. | 1.3, 1.2, 1.4, 4.1, 4.3, 5.3 | M28 |
| F25 · Voices over three lines | SD-WAN paths | Put calls on the highest-capacity link. Compare loss and jitter. Then use the same circuit for primary and backup and read the cut drill. | 1.8, 3.1, 5.4 | M25 |

## 06 · Trust and access

Restore the right access while keeping private services private.

| Job | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|
| F26 · House call | Remote access client | Change the VPN route to 10.160.8.0/24. The application address still matches. Check the route to the resolver and try the name. | 3.5, 1.2, 4.1, 5.3 | — |
| F27 · Gateway to gateway | Site-to-site VPN | Translate every source before the VPN. Compare the addresses leaving NAT with the local selector. Then disable translation completely and check public traffic. | 3.5, 1.3, 1.2, 2.1, 4.1 | — |
| F28 · A jack for a stranger | 802.1X policy | Set the RADIUS port to the accounting port, 1813. Compare the managed and unregistered clients. Then disable authentication and look for unsafe success. | 4.1, 4.3, 1.8 | M22 |
| F29 · Two offers, one desk | DHCP incident log | Leave containment in place and turn off lease renewal. The switch now protects future exchanges. Check which lease the existing desk still uses. | 4.2, 4.3, 3.2, 5.5, 5.3, 5.1 | — |
| F30 · A way back in | Console access drill | Select the production circuit. Compare both operator sessions. Then restore the independent path and grant all staff access. Which test catches the exposure? | 3.5, 4.1, 4.3, 3.3 | — |

## 07 · Network operations

Read telemetry, test a theory and rehearse a safe rollout.

| Job | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|
| F31 · The quiet uplink | SNMP manager | Poll the spare interface instead. Then restore the correct index and move only the trap listener to port 161. Compare the two blind spots. | 3.2, 1.4 | M27 |
| F32 · The clock ran ahead | Event collector | Keep the log destination correct but change the NTP address. Which event now appears first? Then lower the severity limit to 3. | 3.2, 3.4, 1.4, 5.1 | — |
| F33 · The noon copy | Traffic scheduler | Remove the copy limit. Then put it back and reduce the voice reservation below demand. Compare congestion with priority drops. | 1.2, 3.2, 5.4, 5.2 | M24 |
| F34 · The rollback window | Change rehearsal | Skip the snapshot and run the failure drill. Then restore it and change every switch at once. Compare the effect on recovery and availability. | 3.1, 3.2, 1.8, 5.1 | — |
| F35 · The reply on the wire | Evidence recorder | Switch from a packet replay to a flow summary. Check which information disappears. Then record only frames entering the switch from the desk. | 3.2, 4.2, 5.1, 5.5 | — |

## 08 · Disaster recovery

Lose a router or a whole site. Measure recovery from the user’s end.

| Job | Instrument | Try this on the working example | Objectives | Night shift |
|---|---|---|---|---|
| F36 · Two clocks for a disaster | Recovery planner | Buy a hot site and a 60-minute copy schedule. Change only the copy interval to 5 minutes. Compare the two limits and the bill. | 3.3 | M30 |
| F37 · The missing hours | Restore sequence | Leave off the final incremental. Compare data loss with time saved. Try the differential instead and check the restore deadline. | 3.1, 3.3, 4.1 | — |
| F38 · The last cached address | Failover timeline | Set the TTL to 20 seconds only at failure. Compare the promotion time with the last cache refresh. Then apply the change a day earlier. | 3.3, 3.4, 3.2 | M29 |
| F39 · One address, two routers | Gateway redundancy | Disable WAN tracking and cut the upstream link. East stays visible on the LAN. Restore tracking, then disable preemption and watch which router remains active after repair. | 2.1, 5.3, 3.3 | — |
| F40 · The cost of being down | Reliability report | Replay the old incidents with a local spare. Which mean changes in the proposed period? Compare the cost with the cheaper remote option. | 3.3, 3.1, 3.2, 5.1 | — |

## What the measurements mean

Each instrument models the equipment and thresholds printed on that order. A local channel plan, signal target, loss allowance, failover delay or traffic rate is specific to that scenario. The exercises leave out much of a production system. Use the course pages for the wider objective and a separate supervised lab to check transfer to actual equipment.
