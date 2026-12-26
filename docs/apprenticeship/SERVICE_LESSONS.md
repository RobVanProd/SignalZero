# Practicing services, routing, switching and links

Open **Practice lessons** on the title screen or **Field missions → Training route**. The latter also works without WebGL at `?field=route`. Begin with Next hop if local delivery, ARP or the default gateway is unfamiliar.

See a working setup before you troubleshoot one. Make a prediction, run the commands and compare the output with **Network**. The command buttons fill the prompt. Press Enter or Run to send the command. On a phone, use the Lesson, Network and Console tabs. The final case hides the command suggestions and trainer notes. Choosing **Show me** records the help and explains a repair. You still need to restore service.

The **Read the output** button appears for recognized diagnostics in guided and supported work with trainer notes on. Choose from up to six recent readings on this console. Compare the same command at the same prompt, interpret one excerpt and look up the terms used. For example, the address range is calculated from the address and mask actually printed. Unseen cases omit this aid. The game never reruns a command to explain it.

Use **Exit lesson** to put the current job down. Return in the same browser to continue with the same settings, ports, recent console output, address sheet, measurements, answers and help record. The clock runs only on the open bench. Write files in nano before leaving. Text still in an editor buffer or at a prompt is not saved. The working copy retains up to 75 output lines and 24 commands per device. Very long packet captures can be repeated.

**Reset bench** discards changes in this step, including its measurements. It preserves the case, predictions and any help already used. The original `?playtest` and older step-only saves start the step over. The opening two-ping demonstration also starts fresh. The training route, campaign and exam keep their own records.

After the final repair, explain the fault before seeing the answer choices. Once you commit to a diagnosis, **Handover** shows the original cause and compares a selection of readings before and after your changes. Reopen the comparison on the completion screen. Look for three things in your note. Name the device, explain why the reading ruled out another cause, and give a test that worked after the change. The game keeps the written explanation for reflection and grades the diagnosis separately.

| Lesson | First observation | Change to investigate | Apply it in the district |
|---|---|---|---|
| L02 · The borrowed address | A fresh DHCP lease needs four messages. A normal renewal can use two. | A host with a current lease can keep working while a new client on the same LAN falls back to a link-local address. | M02, M07, M10 |
| L03 · A name on the move | A direct DNS query and a successful health request answer different questions. | An application can keep trying a retired address even while a direct lookup returns the current one. | M03, M15, M16 |
| L04 · The road back | PC-A can reach R1, and a trace shows which routers can respond. | A request reaches SRV. With no route back on R2, its reply never gets home. | M04, M12, M38, M40 |
| L05 · Two desks, one cable | A switch adds a VLAN tag on a shared uplink. A visitor can use DNS on the server. | A separate VLAN still reaches records if the router permits it. A dead trunk can look like a working filter. | M05, M06, M14 |
| L06 · Follow the copper | Both the peer and the gateway answer. A cable test gives an approximate length. | Unplug the front cord. Only the peer replies. Reread the previous sample before taking a new one. | M01, M09, M13 |
| L07 · Opening rounds | Staff and visitors resolve the same name but only staff open the page. | Two faults can produce a single symptom. Keep testing after the first repair. | M20, M30 |
| L08 · Room to grow | The last mask octet fixes the block size and valid boundaries inside a /24. | One additional prefix bit on R1 takes the upper half of the desk range out of its return table. | M08 |
| L09 · One name, two paths | A client can use a link-local router to reach a global destination. | A client can learn a default router and still lack a usable global address. | M11, M19, M60 |
| L10 · After the hello | OSPF neighbors can have different local process IDs. | Even at FULL, a remote route can still be pending, absent or less preferred than a static route. | M12, M25, M40 |
| L11 · Both sides of the air | A high physical rate can coexist with poor throughput. | Test both directions of the link and compare a wired client before changing the AP. | M31–M35 |
| L12 · Keys for the morning | A working application and a working management session prove different things. | Move administration to another source. Rehearse a rollback and check for a saved file that still grants the old permissions. | M12, M50, M52 |
| L13 · Who answered first? | A client can hear several issuers. It accepts one lease. | Compare the client side with a filtered port, match the selected issuer to its switch port, and verify both users after inspecting replies. | M10, M54 |
| L14 · The last good copy | A proxy can work when its application is unavailable. | Sweep the eligible workers. Rehearse each zone outage and check the time to restore the service and the age of the records. | M29, M56, M59, M60 |
| L15 · First admissions | A single URL can reach different servers over several network paths. | Keep PC-B as a wired control. Isolate three causes across the wireless floor, R1 and the provider. | M35, M58, M60 |
| L16 · Two desks, one address | One public address can stand for several private clients if their return traffic can be distinguished. | Match two source sockets, check the coverage of the overload rule and catch a lost reply beyond the edge. | M17, M18, M26, M37, M57 |
| L17 · A little light to spare | Signal, reserve and application delivery are three different checks. | Measure a bidirectional path, correct a duplex patch and trace a weak connector. | M41, M42, M43 |
| L18 · Keep the line open | An energized phone may have no data path. A rack can start on battery without lasting long enough. | Read PoE and VLANs. Protect three devices and verify their services on mains and on a battery copy. | M23, M44, M45 |
| L19 · What the board missed | A quiet board could mean a missing event, a bad measurement or low demand. | Match a time marker and severity series, test SNMP in both directions and calculate the actual outbound rate. | M27, M46, M47, M48, M50 |
| L20 · Can you hear me now? | A shared queue and a duplex error can both damage speech. They behave differently when the upload pauses. | Measure new CRC errors and call quality in two trials. Preserve interactive capacity and a copy deadline. | M24, M25, M49 |
| L21 · Who signed the rota? | A successful sign-in can coexist with missing accounting, an overly broad role or an active session from a missing kit. | Prove required grants and refusals. Retire a lost kit while preserving its replacement. | M22, M51, M52, M53, M55 |
| L22 · Let the reply through | The reply reverses both sockets. A correct TCP rule still depends on IPv6 control traffic. | Inspect first matches on example headers and test actual TCP from both ends of the approved range. | M28, M26, M58 |
| L23 · The last few bytes | VPN reachability, selected routes and usable payload are independent observations. | Maintain an outside path to the peer, compare the public source and prove a one-byte DF boundary. | M36, M37, M38, M39, M40 |
| L24 · Before the doors open | A network must meet the work order, survive handover and enforce both permissions and refusals | Patch, build, inspect and connect a new floor. Correct the branch handoff and sign for both clients. | M04, M05, M07, M30 |

## Repeating a final case

Choose **Another site** on the receipt, **Final case only** on the training route or the separate final case under **Console lessons** in the practice plan. The new assignment saves when opened. Resume the same one after a break. **Show me** records help for this case, even after a reset.

For Lessons 1–6, the first independent call uses Bench B. Later calls use East Clinic or Riverside. Across these two plans the six lessons offer 50 combinations. A new address, port or VLAN changes the evidence. The measured skills still overlap.

| Lesson | What changes on the follow-up |
|---|---|
| Next hop | The router and desk addresses move. Check a missing route, a silent return path and next hops that do or do not answer ARP. |
| The borrowed address | Compare service, relay and scope errors. In one case the PC has an address but receives the wrong gateway. |
| A name on the move | Check whether the problem follows a cached answer, a published address, the name service or HTTPS itself. |
| The road back | Transit addresses and LAN boundaries change. Test the high end of the desk range as well as the low end. |
| Two desks, one cable | Read the new VLANs. A visitor timeout by itself cannot prove correct filtering. |
| Follow the copper | Read different jack numbers, cable lengths and uplink labels. Verify both speed and reachability. |

The first independent repair with a correct diagnosis sets the reference for the recheck. Start a different site and fault at least 24 hours after that result. An immediate repeat changes the plan and cause relative to the previous call. On delayed returns the new plan must differ from the first solo even if that means revisiting the most recent site. The recheck still changes the fault. The original facilitator links below retain their initial plans and do not introduce new foundation faults.

## What the bench models

PC-A and PC-B are Windows clients. In Lessons 2 and 3, R1 faces them on Gi0/0. Gi0/1 faces SRV, the Ubuntu server on the other network. The two bench plans change the subnet, gateway and server addresses. Lesson 2 uses DHCP and a relay. Lesson 3 uses fixed client settings, a single authoritative BIND zone, application caching and an HTTPS health endpoint.

- **L02** follows discovery, renewal, lease lifetime, APIPA, interface helpers and server logs. An edit in nano lets the player compare a failed startup with a service that starts and issues a lease. The final test requires a successful request on the affected client, usable settings, a working path for new leases and a fresh ping after the last change.
- **L03** follows A records, TTLs, direct and cached lookups, zone edits, serial numbers and application status. A successful test at another path or on another desk cannot satisfy the health check. The live DNS publication must be correct even if a client can use a cached answer. A changed publication also needs a higher serial to meet the operating procedure.
- **L04** adds R2 between R1 and the server LAN. Follow the /30 transit link and compare the configured route with the active table. On the new site, the other router owns the lower usable address. A route back to only PC-A misses PC-B. Prove coverage for the subnet, ping from both PCs and request the HTTPS endpoint from PC-A.
- **L05** puts the desks in different VLANs. SW1 carries both on Gi0/4 to R1’s subinterfaces. Match the port list, allowed VLANs and forwarding status to the first applicable access rule. After any change, show a staff HTTP 200, guest DNS success and guest HTTPS failure at connection time. The evaluator checks both DNS transports and the live filter.
- **L06** adds the district patch controls to the bench. A four-pair reading and port reports come from the same physical links used by the switch and router. A cord placed on a spare can produce a green light while pings from the desk fail. A duplex mismatch can leave the link active below its planned speed. Require an uplink check at 1 Gb/s full duplex and local and gateway replies after the final edit.

The exchange view uses the simulator’s observations. DHCP shows the client side. The router relays to the server separately. TCP setup and application results are summarized. The trunk tag is listed separately from the untagged Ethernet text. Use the up and down arrows on a selected frame to step through the exchange. The DNS server has no secondary and a serial change alone cannot expire an existing client cache. Windows and IOS output have not been validated against physical machines. The Linux comparison in [Lesson 1](VALIDATION.md) has a narrower scope.

## Opening rounds

The clinic connects two Windows clients, two switches, two routers and an Ubuntu server. PC-A needs a lease from SRV via a relay. PC-B is a visitor with a fixed address. Both client VLANs share the patched trunk. R1 routes to R2, and R2 needs a route back to each VLAN.

Begin with a healthy clinic. On the next one, restoring the web service leaves a visitor lookup broken. The two supported calls combine a physical outage with an access policy mistake, then a routing failure with a stopped service. Ask for a concept, evidence or repair hint at each stage. The final call has a site plan, six consoles and a patch panel. Choose the tests yourself. The example below gives the sign-off procedure. Hide it during an independent attempt.

| Order | From | Acceptance test | What the test establishes |
|---|---|---|---|
| 1 | PC-A | `ipconfig /renew` | The staff client can get the right address settings and SRV can serve a new request. |
| 2 | SW1 | `show interfaces status` | The planned uplink to R1 runs at 1 Gb/s full duplex. |
| 3 | PC-A | `curl -i` with the planned health URL | Staff can resolve the records name and receive HTTP 200 from SRV. |
| 4 | PC-B | `nslookup -type=A` with the records name | Visitors can use DNS and see the right published address. |
| 5 | PC-B | `curl -i` with the same health URL | Visitors cannot connect to records. A failed name lookup or a stopped service alone proves no such protection. |

Start with the lease. Take the remaining readings in any order. A change, including a new lease, expires earlier evidence. A failed reading and a test that has never run appear separately. The evaluator checks the live path and policy as well as the results observed by the learner.

Ten fault pairs run on two site plans. **Another clinic** changes sites relative to the reference case and avoids both faults from the previous pair. Write an explanation before looking at the four possible diagnoses. Choosing **Show me** still requires the repair, and the record marks that attempt as assisted. A recheck needs another unaided repair and correct diagnosis on a different site and case, begun at least 24 hours after the first unaided success. The written response is saved locally for reflection. This is one capstone with variants.

## Room to grow

Use the last octet to fit two unequal subnets into a /24. The sheet shows the weights of the mask bits, the resulting host count and each block on a shared scale. Changing the proposed prefix redraws the block. The first address belongs to the network, the second to R1 and the last to broadcast. The guided example covers 50 desks and 20 servers.

The exercise uses conventional IPv4 LANs. A /31 point-to-point link follows different rules. The installed devices represent a low desk address, the highest desk address and the highest server address. Configure both router interfaces and compare their connected and local routes with the approved plan. When a mask narrows, use the exchange view to see where replies stop.

The next office and the six independent sites have no live calculator. Check the sheet to get feedback on the first error. Test a route table reading, both desk pings and the health page after the final change. The sheet only verifies the plan. It never changes R1. Repeating the final case draws a new address plan and a different fault.

## One name, two paths

Switch the address view over the same links. The labels show the planned subnets. The commands and traffic keep using the family selected by the client. The exchange shows the local next hop and the end-to-end IPv6 addresses. Notice that the hop limit changes at R1, while the destination stays fixed.

Compare a healthy client with one that never heard a Router Advertisement and one that learned a router from an advertisement with a /68. In the latter case the Windows client has only a link-local source. Follow the ICMPv6 error back to the desk. A /64 gives this Ethernet client enough room for its 64-bit identifier. SRV has a fixed global address and gateway.

The acceptance tests require PC-A to show automatic addressing and a default router, a direct AAAA lookup over IPv4, an echo from PC-B over IPv6 and the same page fetched by PC-A with both `curl -4` and `curl -6`. A request with automatic fallback cannot stand in for either forced test.

## After the hello

The two routers have one shared Ethernet segment. Use the manual clock in the header from any of the three tabs. The cold start stops when both neighbors reach FULL. The guided **Transition log** in Network shows the current path in each direction, any competing OSPF offer and the state changes during this step. Check the tables before allowing the shortest path calculation to run, and again afterwards.

The subsequent cases use a mismatched Hello interval, a transit port configured as passive, a missing LAN advertisement and a static route to an endpoint. Use both neighbors, both route tables and two different client tests. Keep the user interfaces passive while advertising both LANs. The independent ticket retains the site plan and manual clock. It hides the transition log and command suggestions.

## Both sides of the air

PC-A joins the access point built into SW1. PC-B uses copper. Both desks query the same DNS and HTTPS server. PC-A is enrolled with WPA2. The installation also needs WPA3 for newer clients.

Start with `netsh wlan show interfaces` and a named page from each client. Change AP admission and observe which path survives. Compare useful throughput on two channels. The 5 GHz exercise shows how narrowing the occupied block can increase delivered capacity. At the far desk, measure the weaker direction twice after changing AP power. The separate outdoor limit concerns coverage. It does not prevent unauthorized access.

The final cases rotate between two plans and six causes. The radio may have a wrong name or security mode, excessive overlap, insufficient coverage or too much signal outdoors. A stopped DNS service can also explain a caller’s report. Check association and both pages. Measure the mobile desk, the wall, dispatch and the street after the last change. The preview is never proof. Reopening the instrument preserves earlier readings for comparison.

## Keys for the morning

The printed order identifies two desks. The operator can start SSH on R1. The other desk must be refused by a source filter and keep access to the clinic page. Compare the addresses in `show access-lists` with `show running-config | section line vty` and `show startup-config | section line vty`.

Open **Change window** and call both desks. A refusal by the VTY list shows that the source filter applied. A closed service or a broken path produces a different result. The test stops before anyone enters credentials. Capture the original section. During the rehearsal, disable remote access and confirm that the clinic page still works. Restore the live lines from the independent console and call both desks again.

Switch the authorized desk. The live calls now differ from the startup copy. Review the live change and check the page before saving. Read the saved file and rehearse it. Only the remote lines are in scope. An unrelated edit to the router blocks the rehearsal even if the calls appear to work.

The two final plans each have five variants. The original source may still be selected, the filter may be unattached, SSH can be disabled, the input list can also include Telnet, or only the startup configuration may still refer to the old desk. The review checks which precautions were taken before the first save. Later tests can prove a working service while leaving this part of the review unchanged.

## Who answered first?

Arm **Port mirror** on the port in the site plan. RX means traffic entering SW1. TX means traffic leaving SW1. On PC-A run `ipconfig /renew`. If the desk already holds a lease, use `ipconfig /release` first. Existing leases can renew without a new discovery. Reopen the mirror and select a frame to inspect its source and options. The last six captures stay available for comparison.

In a reply, option 54 identifies the server. Compare it with option 3, the default router, and the local sender’s MAC. Check the selected server in the Request and ACK. Use `show mac address-table`, `show ip dhcp snooping` and `show logging` on SW1 to cross-check the location and policy. The second desk is running a sharing service by mistake. Keep both desks usable.

The final sites vary the ports, VLAN and addressing. Some switches admit too many offers. Others stop the correct reply, insert relay information this router refuses or feed a router without a helper. Test after the last change. Capture a complete exchange on the client port and inspect the ACK. Confirm the unwanted offer was stopped and verify a named application from both desks.

## The last good copy

Open `/health` and `/intake` at the same hostname. Compare the response bodies as well as the status line. The proxy on SRV can answer its own health check. The second request needs a working application worker. The provider is bringing one additional worker online in East. A probe that accepts the starting process too soon can send a real request to it. Even a successful application response only proves that request.

In **Recovery drill**, compare the client path and the internal path to the catalog. Try both worker probes. Test each active zone on its own. Count the workers in the *surviving* zone. In this model each can handle 90 requests per second. Use **Costs and activation times** to plan the reserve. A regional failure occurs at 10:00 just before a copy. The load balancer can return an HTTP 503 during the interruption. Compare the timestamp that comes back from the reserve with the failure time.

The two independent sites rotate through eight causes. Problems can affect readiness, the internal route, available capacity on either side, standby activation, the age of the data, cost or the proxy service. The orders have different peak rates, recovery objectives and budgets. A valid alternative plan can pass. All four rehearsals and both desk requests must use the current installation.

## First admissions

Play this after Lessons 9, 11 and 14. You have the same site plan on both desks, one wireless and one wired. Keep the hostname and page constant. Compare the two desks on the same address family. Then keep one client fixed and change just the family. Record whether you got as far as an HTTP response. A 503 is evidence that a request reached a listener.

The last site has one of five radio problems, one of four IPv6 problems and one of seven provider problems. That gives 140 combinations on each of two floors. A recheck changes all three causes. This variety exercises the same core skills. The 14 checks cover association, all four survey stops, both address families from each desk, the pool sweep, the zone tests, regional recovery and cost. A change to any of the three systems expires the earlier readings.

The debrief looks for a survey on the original AP settings, a failed wired IPv6 connection alongside a wired IPv4 response and evidence of a provider problem. These observations can help you review the sequence of your investigation. Missing an observation has no penalty. Give the next operator your own account of how you ruled out another cause before selecting a diagnosis.

## Two desks, one address

Read the pair of TCP attempts beside the router’s translation table. Have the player identify the inside local and inside global socket for each desk. Then take away an interface role. Ask which address the supplier saw, where the reply stopped and what R2 would have needed to return a packet with that destination.

A second failure leaves two correct mappings in place. Check the gateway from SRV. In the later /26, one successful order can conceal an incomplete selector. The acceptance list requires both named transactions, the current pair in the table and coverage of every usable address in the approved network. Two narrower permit entries can satisfy the same contract.

## A little light to spare

Use the given −6.5 dBm launch and 3.4 dB path loss to calculate −9.9 dBm at the far end. Subtract a receiver minimum of −19 dBm for a 9.1 dB margin. When a 30 m connection develops 7 dB of extra loss, ask why the application still works. Read the idealized OTDR trace, dispatch the simulated crew to a distance, then take another trace.

The following practice uses a single strand carrying two wavelengths. Accept either orientation of a compatible pair. At transfer, differentiate physical problems from an administrative shutdown or missing return route. The optical test must pass in both directions and both routers must see the link.

## Keep the line open

Ask the player to trace each load to the outlet keeping it alive. The phone draws power from the switch. The recorder and door controller have their own plugs. A working display on the handset can hide the wrong VLAN. Compare automatic detection, actual supply and data forwarding.

At 111 W a 60 Wh budget gives 32 full minutes. With a 22 W display that drops to 27 minutes. A separate printer exercise exceeds both startup limits. The transfer test isolates changes to a copy. Ask which failures remained on the live side and which appeared only during transfer. Repeat with a new switchport map and one or two causes.

## What the board missed

Use the R1 buffer and the SRV journal to match a single sequence of event IDs. Have the learner predict which severities should survive forwarding. A free-running clock can send a valid event with a misleading timestamp. The monitor can be healthy when clients have no way back.

Compare the 32-bit and high-capacity output counts over one simulated minute. Calculate a rate as the octet difference × 8 ÷ 60 ÷ 1,000,000. Alert at 85% of 900 Mb/s. Check notifications and queries independently. A new series requires a new journal reading and a fresh poll requires its own calculation.

## Can you hear me now?

The first contract calls for 30 decimal GB in eight minutes. That is at least 500 Mb/s. The 900 Mb/s circuit already needs 200 Mb/s for clinical traffic and a 90 Mb/s reserve, so 610 Mb/s is the maximum. Any whole limit in this interval works. The later sites change the voice port, group labels, file and capacity calculation.

Compare two matched trials. Ask which errors appear in both, which increase only on the busy line and how old totals could still be visible after a good repair. Compare the file time and clinical group rates again after the calls pass.

## Who signed the rota?

The simulated gateway on SRV asks AUTH for a RADIUS decision and a separate accounting receipt. Compare an allowed /rota and a denied /rounds request from reception with the decisions in the FreeRADIUS journal. Keep the denial. A role permitting both desks to publish fails the review.

Distinguish retiring a badge from ending its existing session. Require two distinct factor types on the replacement. Read the HTTPS error before changing a role. A trust, date or name failure can obscure a permissions error. The final site checks the full decision table, a verified request from each desk and a receipt on the current revision.

## Let the reply through

Inspect REPLIES where server-side traffic enters R1. A final explicit deny can block Neighbor Discovery before the TCP entry sees a reply. Preserve the four ICMPv6 error types. Restore the specific missing controls and recheck the original request.

The policy tester evaluates header examples without recording hits. Two separate TCP requests through the routed network exercise the range endpoints and increment actual counters. The order also checks the entire interval, including gaps between permits. It allows adjacent ranges and requires the approved final deny. The established keyword here tests transport flags. A stateful firewall also keeps connection history.

## The last few bytes

Look at the /32 peer route in R1, then at the private destination and default. Compare the video source when the default changes. A split route that contains the web host can leave the private resolver outside.

Subtract the contracted envelope from 1,500 bytes. With an 80-byte envelope the inner limit is 1,420. Subtract 28 for Windows IPv4 ICMP data and 40 for the TCP data maximum. Ask for two DF probes one byte apart and an application check. A small request can still work with an oversized segment budget. The next site has a different envelope and exit policy.

## Before the doors open

Start with the working floor. Trace one desk from its access port to the shared uplink and on to its logical gateway. On an empty LAN, patch SW1 to R1, create the named VLANs and restrict the trunk. Bring up both gateways. Relay DHCP for staff only. Let visitors resolve the service over UDP and TCP without granting access to the page. Ask the installer to connect the desks after local inspection.

Bench B changes the port assignment, masks, VLAN numbers and server address. Its return route to visitors is missing. The independent handoff moves to East Clinic or Riverside. A default route, one of the return routes or one of the three server processes is missing. Have the learner explain how they isolated the missing item. Accept numeric port 53 and equivalent service names. Compare the last working settings with the startup configuration on each changed device. A visitor timeout alone is insufficient.

## A facilitator’s check for transfer

Use a separate browser profile for each participant. Tell the learner which service should work, then let them choose what to measure. Keep notes on any missing controls or unclear instructions. The following direct links select a specific final case, restart that lesson and omit the rest of the course. Keep the fault parameter out of view while the learner works.

| After studying | One final case | Different case 48–72 hours later |
|---|---|---|
| DHCP | `?lesson=L02&start=transfer&fault=stopped` | `?lesson=L02&start=transfer&fault=no-helper` |
| DNS | `?lesson=L03&start=transfer&fault=old-cache` | `?lesson=L03&start=transfer&fault=old-zone` |
| Routing | `?lesson=L04&start=transfer&fault=bad-default` | `?lesson=L04&start=transfer&fault=small-return` |
| Switching | `?lesson=L05&start=transfer&fault=wrong-floor` | `?lesson=L05&start=transfer&fault=detached` |
| Cabling | `?lesson=L06&start=transfer&fault=missing-cord` | `?lesson=L06&start=transfer&fault=forced` |
| Integrated clinic | `?lesson=L07&start=transfer&fault=A3` | `?lesson=L07&start=transfer&fault=A6` |
| Subnetting | `?lesson=L08&start=transfer&fault=desk-mask` | `?lesson=L08&start=transfer&fault=server-gateway` |
| Dual stack | `?lesson=L09&start=transfer&fault=length` | `?lesson=L09&start=transfer&fault=unrouted` |
| OSPF | `?lesson=L10&start=transfer&fault=passive` | `?lesson=L10&start=transfer&fault=static` |
| Wireless | `?lesson=L11&start=transfer&fault=overlap` | `?lesson=L11&start=transfer&fault=dns-off` |
| Change control | `?lesson=L12&start=transfer&fault=both-desks` | `?lesson=L12&start=transfer&fault=boot-only` |
| Monitoring and DHCP inspection | `?lesson=L13&start=transfer&fault=trusted` | `?lesson=L13&start=transfer&fault=option` |
| Availability and recovery | `?lesson=L14&start=transfer&fault=probe` | `?lesson=L14&start=transfer&fault=interval` |
| First admissions | `?lesson=L15&start=transfer&fault=profile-length-catalog` | `?lesson=L15&start=transfer&fault=spill-unrouted-interval` |
| Two desks, one address | `?lesson=L16&start=transfer&fault=inside` | `?lesson=L16&start=transfer&fault=gateway` |
| A little light to spare | `?lesson=L17&start=transfer&fault=dust` | `?lesson=L17&start=transfer&fault=return-route` |
| Keep the line open | `?lesson=L18&start=transfer&fault=two` | `?lesson=L18&start=transfer&fault=pair` |
| What the board missed | `?lesson=L19&start=transfer&fault=return-route` | `?lesson=L19&start=transfer&fault=both` |
| Can you hear me now? | `?lesson=L20&start=transfer&fault=mismatch` | `?lesson=L20&start=transfer&fault=both` |
| Who signed the rota? | `?lesson=L21&start=transfer&fault=silent` | `?lesson=L21&start=transfer&fault=review` |
| Let the reply through | `?lesson=L22&start=transfer&fault=na` | `?lesson=L22&start=transfer&fault=detached` |
| The last few bytes | `?lesson=L23&start=transfer&fault=partial` | `?lesson=L23&start=transfer&fault=coupled` |
| Before the doors open | `?lesson=L24&start=transfer&fault=staff` | `?lesson=L24&start=transfer&fault=page` |

Alternate the order for half of the group. On each case, record whether the learner asked for help. Before showing the multiple-choice explanation, let them answer in their own words. Give one point for each observable part.

1. The explanation places the fault on the correct device and service.
2. It cites a reading that distinguishes the cause from a plausible alternative.
3. It explains the mechanism and uses the affected client’s final result to support the repair.

Keep the explanation, independent repair and later repair as separate outcomes. A learner who recovered the service by trying several changes can still need help explaining the mechanism. A learner who could explain it but could not find the editor needs different support. Repeat in an authorized lab on different addresses and tools before drawing any conclusion about real-world transfer.

This is a proposed exercise. No learner results have been collected for these lessons. The original [Lesson 1 protocol](PLAYTEST.md) still measures only L01.
