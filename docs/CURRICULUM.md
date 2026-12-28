# Curriculum map (N10-009)

What the shift trains, incident by incident. Builds on the v0.2 plan in [`prototype/v0.2/NETWORK_PLUS_CURRICULUM_PLAN.md`](../prototype/v0.2/NETWORK_PLUS_CURRICULUM_PLAN.md). Objective titles are paraphrased from CompTIA's published N10-009 objectives. Unofficial.

## How to play the course

Start with **Lesson 1**. Its optional walkthrough introduces the switch, router, IP packet and Ethernet frame through two live pings. Compare the request before and after R1. Both copies name the server as the IP destination. R1 replaces the Ethernet header before forwarding the packet. The demo clears its routes, consoles and learned addresses when the lesson begins. The original `?playtest` skips this introduction. Work through a field example before each unfamiliar incident. At the bench, predict what should change, try it and compare the readings. Then repair a different installation on your own. On night shift, put those techniques together on the same network and verify the repair from the desk that reported it.

The same six units appear on **Practice lessons** and **Training route**. Get a desk online (L01–03), restore the clinic (L04–07), connect the next floor (L08–11), hand over a service (L12–15), keep a call alive (L16–20) and open a new wing (L21–24). These are suggestions. Search by command, lesson or incident number, topic or objective. Each unit counts completed lessons. **Try solo** shows labs you have completed without an independent diagnosis yet. **Recheck due** offers a changed site once a day has passed. An unfinished lesson stays under **In progress** so you can finish or reset it first.

Continue with [Lessons 2 and 3](apprenticeship/SERVICE_LESSONS.md) for DHCP and DNS. Follow a new lease through the relay. Compare cached and published answers during an application move. Both lessons let the learner edit a separate server and practice a fresh case without command suggestions.

[Lessons 4 and 5](apprenticeship/SERVICE_LESSONS.md) add a branch router and a managed switch. Compare a missing return route with a bad default. Test the access VLAN, trunk and inbound policy without dropping allowed traffic. Each ends with a changed address plan and one of four undisclosed faults.

Before M01, try Lesson 6 for the physical link. Pull the cord, compare local and gateway pings, run a new cable test and negotiate the link at both ends. Distinguish a spare with a green light from a correct uplink.

In [Lesson 7 · Opening rounds](apprenticeship/SERVICE_LESSONS.md#opening-rounds), apply the first six lessons on one clinic network. Diagnose two faults, including cases where the first masks the second. Show that access works for the right people. Repeat at a site with different addresses and different faults.

Before M08, try **Lesson 8 · Room to grow**. Use the address sheet for two floors. Compare the host count with the usable range and the blocks with R1’s table. A narrower mask leaves one desk working. Restore the missing path and try another site without the calculator.

Before M11, try **Lesson 9 · One name, two paths**. Use the same cables and page for both address families. Compare a missing default router, a prefix unsuitable for SLAAC and a missing route on the server side. The client must test both protocols explicitly.

Before M12, use **Lesson 10 · After the hello**. Stop the OSPF clock when both neighbors first reach FULL. Compare routing tables then and ten seconds later. Check the difference between a link fault, a missing advertisement and a static route preferred over a learned path.

Before M31, try **Lesson 11 · Both sides of the air**. Compare a Wi-Fi client with a wired desk. Measure what the users can send, what they can hear and what escapes into the street. Check whether two failed pages point to a service both clients depend on.

Before M50, try **Lesson 12 · Keys for the morning**. Preserve a rollback copy, move administration to another source and verify that the former operator can still use the clinic. Repeat both desk calls on a copy using the saved settings.

Before M10, try **Lesson 13 · Who answered first?** Watch both directions of a switch port. Distinguish a missing offer from one the switch blocked, and compare a new lease with the client’s previous settings.

Before M56, try **Lesson 14 · The last good copy**. Sweep every eligible worker behind a clinic proxy. Simulate the loss of each zone separately. After a regional outage, compare the time to the first successful request with the age of the records the client recovered.

Use [Lesson 15 · First admissions](apprenticeship/SERVICE_LESSONS.md#first-admissions) to bring Lessons 9, 11 and 14 together. Keep a wired control, compare the same transaction over each address family, then rehearse provider failures. The handover asks for observations that distinguished the three causes.

For the internet handoff in M17 and M18, try **Lesson 16 · Two desks, one address**. Make two clients choose the same source port. Follow the translated sockets in each direction and test the provider path.

Before the outside plant and power calls in M41–M45, try **Lessons 17 and 18**. Compute receiver power and margin at both ends, then locate excess loss. Compare phone power with data access and prove the critical loads survive a mains failure.

Before M46–M49, use **Lessons 19 and 20**. Reconcile event times, test the monitoring path, derive a rate from two counter samples and compare a quiet call with a busy one. Set a limit that preserves speech and still finishes the file on time.

For access and policy calls, try **Lessons 21 and 22**. Check the permissions, accounting and revocation of both operators. On the IPv6 bench, test both directions of a connection, the entire approved interval of reply ports and the control traffic the link needs.

Before M36–M40, use **Lesson 23 · The last few bytes**. Follow name resolution, application traffic and public video through different exits. Find the largest echo payload and calculate a TCP segment size for that handoff.

Once you have practiced the clinic, subnet and change labs, take **[Lesson 24 · Before the doors open](apprenticeship/SERVICE_LESSONS.md#before-the-doors-open)**. Build the LAN from a signed order, inspect the local work and accept service in both directions. Diagnose a missing part of the branch handoff. Leave saved settings behind for the next shift.

The game keeps separate records.

- **Night shift** tracks the campaign, randomized tickets and work you report doing outside the game.
- **Day shift** tracks individual field missions. A solo job uses no coach. A recheck requires another solo repair started at least 24 hours after the first one, on a site where the original solution fails.
- **Dispatch** records the first measurement flagged on each call and the result of the final callback. You can close the call after an incorrect first lead.
- **Change review** keeps forecasts and the first submitted plan for each of five proposals. Only this mode uses the review log.
- **Command guide** in a guided task can show all lines, one at a time or only the device and clues. With **From memory**, type the line in the console. **Show line** brings back the example and word notes. Selecting an underlined prompt shows the active device, mode and target. After a command is rejected, **See why** can explain how to reach the right mode. These aids disappear on the independent case. Browsing the guide never runs a command.
- **Practice lessons** keep a working copy for the current task, including measurements, terminal sessions, predictions and use of help. **Reset bench** returns to the beginning of the step and clears its measurements. All 24 lessons keep the last 12 final cases, the first unaided repair with the right diagnosis, and a later result on another plan. The recheck must begin 24 hours or more after that first success and use a different fault. The written explanation is for reflection. A human must judge the reasoning.
- **The Network+ course** covers the 25 published objectives in manual pages, questions, practical exercises and mock exams. See [the course guide](EXAM_COURSE.md). Its points include terminology, comparisons and processes that cannot all be tested by a simulated outage.

These records measure different things. The same technique can appear on the bench, in a campaign incident and on a course practical. Adding the counts would overstate the number of distinct skills.

## What to practice next

For a particular objective, open **Practice sets** or select **Guided and solo set** in the practice plan. Each set starts with two experiments on a copy of a working field installation. Predict a result, change the controls to recover the service and check the before and after readings. These experiments give no credit. The set then tracks one repair with coaching available, another solved independently and a separate unaided course practical.

The [practice map](PRACTICE_MAP.md) assigns all 25 objectives. The [Call desk](CALL_DESK.md) adds 48 console cases with three layouts each, including 20 pairs of faults and six triples. [Relief shift](RELIEF_SHIFT.md) adds 96 focused jobs and 24 mixed investigations, each with 12 site plans. Layouts and combinations are variations of the same assignment. These records stay separate from Night Shift tickets and the exam.

A campaign report also offers a related Relief shift job on another site. The report remains open underneath. Finish the job to unlock **Compare the two repairs** and identify which reading mattered on each network.

Use **Find field work** for a topic or command across chapters. An order with a matching tool comes before a passing mention in a lesson. An objective number such as `2.3` matches the documented links. Select **Dispatch calls** to search the callers and their three instruments. **Ready for solo** finds a first independent attempt after guided work. **Rechecks due** opens a fresh solo attempt or resumes an existing draft.

For a continuous sequence, choose **Training route** on the title or field desk. After a guided repair, the route offers a related console lesson. After an independent repair it can suggest an incident on a separate district copy. An active job or call takes precedence over extra work. The seven stages put each dispatch call after its three instruments. [See the full order](FIELD_MISSIONS.md#training-route). A saved draft takes priority, then a due recheck, then new work. The route offers the next new step even with reviews pending. Replaying a suggested night incident uses an independent copy of the city. A win records the same guided evidence as other incident replays.

Look for a console lab on related field examples. For instance, F01 leads to cable tests, F24 to the IPv6 policy lab, F33 to a voice quality comparison and F94 to a commissioning order. Exit the lab to return to the example. A visit from a night briefing stays attached to the paused shift instead.

On **Field missions → Network+ practice plan**, choose one of the five domains. Each objective lists a suggested next job, related night calls, review points and two kinds of topic links. The plan reads existing records. Simply opening it grants no credit.

The [105 field missions](FIELD_MISSIONS.md) use 414 of the 416 points in the course in a decision or measurement. The remaining two, Nmap and the definition of an exploit, provide background through the course. See the [per-topic spreadsheet](FIELD_CROSSWALK.csv). For instance, F66 asks you to trace a desk through switch records. You use ARP information there. Read the client cache with the simulated `arp -a` command in F91. The test kit lets players select tools or type the listed commands. The night shift and course add practice with the device consoles.

In the example and during guided work, open **Follow the signal** on the first ten instruments or **Walk the checks** on the others. Choose a path and step through it. Each path stops at its first failure. Check other paths too. In F18, try turning up the access point. Compare the downlink with the handheld’s reply and the street reading. **First stop** goes to a failed step. Compare the reading with the working example or your last deployment. Solo calls leave the interpretation to you.

A field receipt offers **Undo one change on a copy**. Put one setting back to its earlier value. Predict which checks will fail, including the possibility that all will still pass. Compare the results with the working installation. This uses the settings you actually deployed, including valid alternatives to the example. Repaired dispatch stations and working change releases offer the same experiment. The result stays off the service record.

The mapping describes opportunities to practice. Some points occur in both roles, and an order can involve many points at once. A repair earns a single work order receipt. Repeat it on a changed site, then try a dispatch call where the symptoms could fit several instruments.

### Checking your progress

On a verified field order, **Try three questions** opens a short round in the course. Every question shares at least one study point with a decision or reading on that order. The round prefers overdue misses, then new questions. Answers use the course’s usual marking and review schedule. Exit the course to see the receipt again. An open draft on that job takes priority if you started another attempt elsewhere.

Practice summaries and mock exam reports offer up to three jobs under **Try it on the field desk**. An imperfect or assisted practical also suggests an exercise. The suggestions use study points from the relevant questions. A question can cover several concepts, so treat the exercise as a place to investigate. It cannot tell which idea caused a mistake. A repair leaves the course score intact. A topic with no related field decision stays in the manual. During a timed mock exam all suggestions wait until the paper is filed.

Every one of the 25 N10-009 objectives links to at least one of the 24 console lessons. Each objective also lists field orders, three-instrument dispatch calls, course practicals, night incidents and targeted Night Shift assignments. From the plan, choose a course practical and check your work. Exit the course to return to that objective. A practical counts as held after two unaided scores of at least 90% separated by 20 hours. Field rechecks require another site and at least 24 hours since the first solo closure.

Choose **Save a practice record → Download CSV** to compare snapshots between sessions. Each row gives the linked and completed activities, solo console diagnoses, console and field rechecks due, delayed night evidence, self-reported outside practice and the suggested field job. An activity can appear under several objectives, so adding those counts would double count work. Exporting a snapshot changes no record. The file contains no commands, personal notes, exercise answers or saved network. It cannot restore a save.

## A short check across the five domains

Open **Field missions → Change review** or use `?field=review`. Predict whether two named checks will pass if the crew applies its proposal unchanged. **Unsure** records uncertainty. You can inspect original site records. A proposed setting has no effect on those earlier readings.

Choose **Prepare release**. Approve the whole proposal, change it or send it back. Check the other constraints even when both predictions are positive. Filing closes that ticket. The five results open together. The report compares your two forecasts with the original proposal. It tests your own plan against every requirement. A returned plan supplies no evidence of a working release.

The practice plan reads the last filed result for each reviewed instrument still in the log. It highlights missed forecasts, unsuccessful releases and returned plans under the sampled objective. Open drafts and due field rechecks still come first. A later solo pass at a different site clears that suggestion. The original report stays on file. On a repeat, **Compare the two sites** shows both sets of forecasts and the release decision for this instrument.

Each mixed round uses one instrument per domain. Eight mixed rounds rotate through 40 instruments drawn from the existing field orders. They sample all 25 headings, with two forecasts per order. Each heading can encompass many more skills. The five-ticket format gives equal space to the domains. The exam uses different weights.

When choosing a site, the game now also checks recent visits to that instrument in the other two modes. It favors installations outside open assignments where the previous settings fail. The seven sites per instrument can recur. A saved draft and the conditions of a due field recheck take priority.

The log retains the ten latest rounds. Choose any ticket and **Try again on a copy** to practice with the exact data without rewriting your first result. **Same skills, new sites** repeats the most recent round on changed installations. A repeat started at least 24 hours after filing that round is marked delayed. A new mix continues the instrument rotation. **Download round CSV** exports only five rows of summary information. It omits answers, configuration, and free text.

## Night shift evidence by objective

| Column | Evidence | Where it comes from |
|---|---|---|
| Campaign | Solved a campaign incident tagged with the objective | Scripted incident, hints available, trainer notes on |
| Unguided | Solved a Night Shift challenge involving it with **zero hints** | Randomised addressing/VLANs, injected faults, no trainer notes |
| Delayed | An unguided success ≥ 24 h after the first success on the objective | Same, later |
| Transfer | Player reports doing the equivalent task on real or emulated gear | Self-reported only; the game cannot verify it |

These columns are independent. An unguided ticket can come before a campaign incident. All 25 objectives now have randomized Night Shift practice. A ticket can cover one part of an objective. A single success does not establish mastery of the entire heading. The outside lab for each objective asks you to record what you observed on equipment or in a separate emulator. Your note stays on this device. No column predicts an exam score.

## Campaign incidents

You can play the same shift in the 3D operations room or at the [network desk](screenshots/desk.jpg). The desk opens automatically for night work without WebGL. To choose it on another device, use **Settings → Use network desk** on the title screen. The browser keeps the campaign, reports and proof in the same profile. A replay leaves the saved shift alone.

At the desk, read **Work order** first. Select the highlighted station or the button on the NEXT STEP slip. You still type or select commands, decide what to change and verify the result. Select a link count to follow the connections. On the first call, all six installed links at ACCESS-SW can have carrier while the uplink is missing. Check which neighbor is absent, then confirm the empty run with the cable test. A connected port marked **Admin down** has a different explanation. Check its intended role before enabling it.

For radio surveys choose **Survey** at the wall or the dispatch desk. Check the receiver location. Select **Take sample here** after the repair and repeat at the other stop. Moving the receiver alone records no evidence.

Open **Compare a working line** on a coached briefing. Each of the 70 calls offers three measurements. Compare an example repair with a snapshot of the caller’s network. Try a prediction or use **Show me**. Read the three results together, then take the suggested test into the room. On M01, for instance, the same server can reach its neighbor and lose contact with the router. Only one of those pings needs the uplink. On M52, reception and ward staff need different results for the same web request. The comparisons stay off the shift clock, service record and exam record.

Use the brief radio exchange to predict an observation before opening a console. Choose either reply to see the reasoning and a check to perform in the room. Both replies are available without penalty. The coach explains what each proposed command measures or changes. No prediction, hint or filled prompt is evidence of a repair. The original `?playtest` flow omits the added radio exchange.

At the console, use **Packet capture → Follow the packet** with trainer notes on. Follow one recorded probe from the command. Select a row to explain the time to live, translation, VLAN tag or next hardware address. Try the reply separately. In M18 the application sees the request but cannot send the response. In M19 the router sends an error back after failing to find an IPv6 neighbor. For DHCP, **Follow the exchange** shows which client-side messages were recorded. Repeat the same command as the next capture on that device and compare **Findings**. Playback keeps the shift paused and grants no evidence.

On the incident report, **Your sign-off** lists the successful measurements from the last configuration in the order you took them. A denied connection can be a successful check. The two incidents with a follow-up fault retain the readings from before it struck. The case notes show one possible repair. **Incident replay → Read reports** keeps one recent report per incident. Reports become available as you close tickets on this build. Old saves cannot reconstruct tests that were never recorded.

The optional **Call from relief** uses the actual repaired network. The operator asks which of two checks would pass after a change. Compare the measurements from the repaired state and an isolated copy. For example, M07 removes a relay and tests a unicast renewal and a broadcast discovery. M26 asks whether two successful public requests establish that a worker stayed private. M52 compares ordinary access with an action that must be refused. A status of 403 passes that second test.

The comparison stays in the latest report, even if the shift goes on. You can predict again or see the measurements immediately. This is a chance to learn what each test proves. It gives no exam points or unguided credit.

All 70 incidents have an optional step-by-step coach. Act III brings faults from the randomized ticket library into guided practice on the persistent network. Act IV adds a second installation to each ticket. Use the service wall or **M → Remote site**. Its readings depend on the deployed configuration. The site test also needs a working path across the district. Verify both ends after the repairs.

In Act V, **M → Wireless** controls the actual simulated access point. Compare the draft with the live status before applying a change. The receipt for M34 and M35 requires measurements from both physical stops, a fresh adapter reading and a successful guest portal request.

In Act VI, **M → Tunnels** separates a draft route decision from the live test results. Ask where a private DNS request and a public video call should go before trying either. At the branch, compare the public endpoints, installed routes and application tests. A new change invalidates the earlier sign-off. The last incident runs a carrier outage rehearsal on a copy of the current network.

In Act VII, open **M → Plant**. Follow the transmitter at Rack C to the far receiver. Distinguish a disabled Ethernet handoff from a working link with little spare margin. Compare data and inline power at the switch. Rehearse the emergency outlets on a copy and check the door again on the live network.

In Act VIII, open **M → Operations**. Correlate timestamps before comparing the edge buffer with the remote journal. Poll the actual edge interface, time the change in its outbound octets and trace the busy interval to a group of flows. Show the saved policy will work before handing off the router.

In Act IX, open **M → Access**. Compare an HTTP denial with a sign-in failure and an unavailable identity service. Check that an allowed action still works after you remove excessive privileges. Match the radio address to the crew’s wired address before disabling the port. Test the certificate against the name customers actually use.

In Act X, open **M → Cloud**. Test the same public address with two different paths. Trace the departure feed to its vendor and catalog before checking each zone under load. Choose a standby, copy schedule and DNS plan for two separate recovery targets. Rehearse a regional outage and watch each client refresh its own cached answer.

In [Act XI](topics/platform-voices.md), open **M → Audio**. Try F43 first to hear how one sender reaches several listeners. Trace the group, VLAN and UDP port at each speaker, then check a desk that should stay quiet. Watch a receiver leave the group and compare the next call. Keep the recording moving without making announcements or captions late. Rehearse both a lost heartbeat and a sustained failure.

In [Act XII](topics/market.md), open **M → Market**. Start with F06 to plan network sizes. Check each block on the ruler, then follow a real order in the simulation from the till to dispatch. Keep the address register handy for the weighing desk. Test local isolation separately from the routed rules. Raise the preview load and predict how many orders would survive a duct cut before running the full drill.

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
| M21 | Tickets at the Gate | Guest DNS denied and conflicting channels | Keep clinic access blocked, permit DNS, separate audible radios and verify the guest portal | 1.1, 2.3, 4.3, 5.4, 5.5, 5.1 |
| M22 | Borrowed Desk | Guest VLAN and incorrect admission policy | Restore the nurse VLAN and lease, test identities and prove access to records | 2.2, 4.1, 4.3, 5.3, 5.1 |
| M23 | Black Frames | Isolated recorder and overloaded power supply | Restore the recorder VLAN, check switch and port limits, confirm 50 feeds | 1.2, 2.2, 2.4, 5.2, 5.1 |
| M24 | Please Repeat | Duplex mismatch and congested queue | Negotiate the phone link, allocate capacity under load, make a good call | 1.2, 2.2, 3.2, 5.2, 5.4, 5.1 |
| M25 | The Silent Neighbor | Passive OSPF transit and broken WAN failover | Restore the adjacency and choose paths that meet targets during a cut | 1.8, 2.1, 3.1, 5.4, 5.1 |
| M26 | The Nightly Export | Suppressed advertisements and missing cloud egress | Restore IPv6 router discovery and private IPv4 outbound translation | 1.3, 1.8, 2.1, 3.4, 5.1 |
| M27 | All Quiet on the Board | OSPF omits the clinic and monitoring misses the link | Advertise the return route and poll the right counter, then test the branch | 1.4, 2.1, 3.2, 5.5, 5.1 |
| M28 | A Narrow Exception | Neighbor discovery blocked and cloud list drops replies | Allow necessary control traffic and scoped replies while protecting inbound sessions | 1.3, 1.4, 1.8, 4.3, 5.3, 5.1 |
| M29 | The Last Visitor | Stale host route and slow standby | Restore longest-prefix forwarding and meet the deadline for the last cached client | 2.1, 3.3, 3.4, 5.3, 5.1 |
| M30 | The Relief Crew | Branch area mismatch, staff port shut and poor restore plan | Restore two independent paths, meet data loss and time targets and prove all three results | 1.6, 2.1, 2.2, 3.3, 5.1 |
| M31 | The Name on the Glass | Incompatible SSID and security mode | Rejoin a saved WPA2 profile, retain WPA3 for modern clients and verify the guest portal | 1.2, 2.3, 4.1, 5.3, 5.1 |
| M32 | Five Bars, No Seats | Neighbor competing for airtime | Compare overlapping channels and recover usable throughput in 2.4 GHz | 1.5, 2.3, 5.4, 5.5, 5.1 |
| M33 | The Widest Lane | Bonded channel takes in imaging traffic | Meet a payload budget on a narrower clear channel pair in 5 GHz | 2.3, 5.4, 5.5, 5.1 |
| M34 | Hear Me Back | Weak coverage across the glass | Balance uplink and downlink with a street limit, then log two readings in the room | 2.3, 3.1, 5.4, 5.5, 5.1 |
| M35 | On Air, Off Line | Changed spectrum and a disabled wired uplink | Restore Ethernet, retune the radio, repeat the walk and prove service from the kiosk | 1.1, 2.2, 2.3, 5.2, 5.4, 5.1 |
| M36 | The House Call | Laptop resolves a private name on the public path | Route the private subnet to its resolver, keep home video and prove the management block | 3.5, 3.4, 5.3, 4.3, 5.1 |
| M37 | The Wrong Exit | Supervised traffic has the wrong public source | Use a full tunnel and enable translation on the remote handoff | 3.5, 2.1, 1.7, 5.3, 5.1 |
| M38 | Across the River | Failed metro line, incorrect public peer and return subnet | Restore the backup and test both private networks | 3.5, 2.1, 5.3, 5.5, 5.1 |
| M39 | The Last Eighty Bytes | Small transfers succeed while a full image stalls | Size TCP data and verify the largest unfragmented echo plus the first failure | 1.1, 2.2, 5.4, 5.5, 5.1 |
| M40 | The Relief Line | Standby outranks a healthy primary and exceeds its new budget | Restore route preference, full-tunnel exit and payload budget, then rehearse a cut | 2.1, 3.3, 3.5, 5.3, 5.4, 5.1 |
| M41 | The Other End | Wrong optical medium and reach | Match both ends to OS2 and prove the backup works | 1.1, 1.5, 2.4, 5.2, 5.5, 5.1 |
| M42 | The Dim Strand | Reversed strands mask a lossy connector | Restore polarity, isolate the event by distance and verify the margin | 1.5, 2.4, 5.2, 5.5, 5.1 |
| M43 | One Strand Left | Both ends transmit the same wavelength | Fit complementary bidirectional optics and prove the call | 1.5, 1.6, 2.4, 5.2, 5.1 |
| M44 | A Dark Handset | The switch withholds inline power | Restore detection and verify the allocation and the call | 1.2, 2.2, 2.4, 5.2, 5.5, 5.1 |
| M45 | Thirty Minutes | The UPS overloads and the door is unprotected | Move critical loads, check startup and runtime, rehearse a cut and verify the door | 2.4, 3.1, 3.3, 5.4, 5.1 |
| M46 | Five Minutes Early | The edge clock runs ahead | Select the reachable NTP peer and compare a new marker | 1.4, 3.2, 3.4, 5.5, 5.1 |
| M47 | Quiet Collector | Notifications stay local | Correct the host and threshold, send markers and find the right pair at the receiver | 1.4, 3.2, 5.3, 5.5, 5.1 |
| M48 | Around the Dial | The monitor misses a busy minute | Fix the poll and alert, compute the rate and prove traps arrive separately | 1.4, 3.2, 5.4, 5.5, 5.1 |
| M49 | The Archive Pulse | A copy crowds out calls | Meet the archive deadline and capacity target and place a call | 1.4, 3.2, 5.4, 5.5, 5.1 |
| M50 | The Next Boot | Replacement router has stale settings | Restore the approved clock and log policy, save it and rehearse a restart | 3.1, 3.2, 3.3, 3.4, 5.5, 5.1 |
| M51 | The Missing Receipt | RADIUS destinations are reversed | Restore authentication and accounting and confirm a staff request was recorded | 1.4, 3.2, 4.1, 4.3, 5.3, 5.1 |
| M52 | Two Desks, Two Keys | Incorrect permission assignments | Pass six access checks including intentional denials | 4.1, 4.3, 5.3, 5.5, 5.1 |
| M53 | The Lost Satchel | Missing kit retains access and the replacement uses two secrets | Close the affected session, revoke its factor and prove the replacement works | 3.1, 4.1, 4.2, 4.3, 5.1 |
| M54 | The Second Antenna | Unapproved radio on the lobby network | Correlate inspection and switch records, isolate the jack, recover the spare and retest | 2.3, 3.1, 4.2, 4.3, 5.5, 5.1 |
| M55 | The Name on the Seal | Service name mismatch | Match the name and validity to a trusted bundle and verify a protected request | 1.4, 4.1, 4.3, 5.3, 5.5, 5.1 |
| M56 | An Empty Platform | Listener works with no usable targets | Check readiness separately from liveness and sweep all admitted workers | 1.2, 1.3, 3.2, 5.3, 5.5, 5.1 |
| M57 | The Vendor List | Private subnet bypasses approved translator | Restore the registered source and remove the public worker mapping | 1.3, 2.1, 4.3, 5.3, 5.1 |
| M58 | Across the Peer | Incorrect private and return routes, stateless reply blocked | Route both worker subnets, admit replies and exclude the adjacent subnet | 1.3, 1.7, 2.1, 4.3, 5.3, 5.1 |
| M59 | A Hall Goes Dark | Uneven placement across two zones | Keep peak capacity in either zone alone within the combined budget | 1.3, 1.6, 3.3, 5.4, 5.1 |
| M60 | The First Train | Slow recovery with old data and an unchanged AAAA record | Meet time and data targets, test both DNS moves and verify both live clients | 1.3, 1.8, 3.3, 3.4, 5.5, 5.1 |
| M61 | Six Speakers, One Line | A shared line cannot carry six individual copies | Select a multicast group and media port, then test every listener and an excluded desk | 1.4, 1.7, 5.4, 5.1 |
| M62 | The West Hall | A missing trunk tag and a misplaced receiver | Trace the affected hall and port, carry both required VLANs and keep the unrelated tag out | 2.2, 5.3, 5.1 |
| M63 | After the Chime | Receivers fall silent after membership ages out | Keep membership fresh and preserve the other listeners when one receiver leaves | 1.4, 3.2, 5.3, 5.1 |
| M64 | Every Word Counts | An archive burst disrupts audio and captions | Shape the upload and prioritize timely delivery while meeting the archive target | 1.2, 3.2, 5.4, 5.1 |
| M65 | One Voice on Track Three | The reserve encoder can interrupt or duplicate a call | Rehearse a missed heartbeat and sustained loss, then prove only one source serves audio and captions | 1.6, 2.2, 3.3, 5.4, 5.1 |
| M66 | Room for Every Stall | The three groups need space alongside a reserved block | Allocate the smallest adequate IPv4 blocks, place each router and verify all 143 client addresses | 1.7, 3.1, 5.3, 5.1 |
| M67 | A Light on the Counter | A till has carrier and no order | Trace the switch neighbor, gateway, TCP and HTTPS to the two items in basket F17 | 1.1, 1.4, 5.2, 5.5, 5.1 |
| M68 | The Borrowed Scale | A replacement scale and printer receive competing offers | Reconcile both timelines with the inventory, correct the reservation and renew both leases | 3.1, 3.4, 4.2, 4.3, 5.1 |
| M69 | Neighbors at the Market | Adjacent stalls can reach each other | Block all six local paths and allow routed traffic to just the two shared services | 2.2, 4.1, 4.3, 5.3, 5.1 |
| M70 | Raise the Shutters | Two circuits share a duct | Address the annex, select an independent path and verify all receipts, leases and separation through a duct cut | 1.6, 1.7, 3.3, 5.4, 5.1 |

## Field missions

See the [field guide to the installations](FIELD_MISSIONS.md). Each has one working example and seven site variants. A new order uses different constraints so copying the last repair will fail. The service wall uses some of the same instruments on the night shift. It never awards independent field credit.

## Dispatch calls

The [35 dispatch calls](FIELD_MISSIONS.md#dispatch-calls) reuse the same 105 instruments. For example, on D06 the player chooses between optical, site-to-site and packet size tests. A small payload can cross the tunnel while a large one fails. A healthy test can rule out a cause. If the player flags that healthy result, the debrief records the false lead. Passing the call requires fixing the affected installations, locally verifying each repair and repeating all three checks.

## Night Shift fault library (challenges)

42 faults, with one or two on a ticket. Use **Practice focus** to choose an objective, ask for a recommendation using the practice record, or draw from the full library. An objective selection guarantees a matching problem. A double ticket can combine a service wall assignment with a separate network fault.

- **Switching:** access port administratively down · host port in the wrong VLAN · VLAN removed from the riser trunks · spanning tree disabled with redundant risers · duplex mismatch on the voice path.
- **Services:** DHCP relay missing on a gateway · DHCP service stopped · DHCP scope hands out the wrong gateway · DNS record points at the wrong host · DNS service down · web service stopped · server has the wrong default gateway · server subnet mask includes the staff network.
- **Routing and filtering:** default route next hop wrong · PAT not applied to a VLAN · guest ACL blocks DNS.
- **IPv6:** router advertisements suppressed on the clinic VLAN · IPv6 default route points at a host that does not exist · IPv6 edge ACL blocks Neighbor Discovery.
- **OSPF:** OSPF area mismatch on the private WAN · passive interface on the OSPF uplink · static route overrides the OSPF route · clinic VLAN missing from OSPF.
- **Wireless** covers a guest network incompatible with the kiosk profile and lobby airtime shared with a busy neighbor.
- **Plant** covers a wrong converter optic, excessive connector loss, unmatched single-fiber wavelengths, desk phone port policy and critical equipment outside UPS limits.
- **Access** covers misdirected RADIUS messages, overbroad or missing clinic permissions, incomplete lost-kit response, an unapproved access point and an untrusted clinic identity.
- **Cloud** covers an incorrect load balancer health test or listener, broken private worker egress, incomplete private peering policy, inadequate zone redundancy or excess cost, and regional recovery outside objectives.
- **Monitoring** covers an incorrect outbound monitoring profile. Calculate the alarm from the site contract, file a fresh rate from two outbound octet readings and test trap delivery separately.
- **Administration** covers management transport lost after a line change. Use the local console to restore an approved management path and verify a fresh session and the saved policy.

The generator randomizes the site octet, VLAN IDs and subnet octets independently. It verifies a healthy build, injects faults and applies a reference repair to a copy before releasing a ticket. All tickets practice troubleshooting (5.1). A solved ticket establishes recovery and testing, without grading a learner’s private reasoning.

On a service wall assignment, open **M → Plant**, **Operations**, **Access** or **Cloud** to read the local work order. Follow its acceptance checks and the affected users in **Verify**. The installation and service contracts use the campaign’s equipment model. The initial faults, site addresses and companion outages can change.

The generator also checks what would fail if only one of two faults were present. After the last repair, the Verify list names an affected service for each independent outage. A shared service needs only one endpoint test, alongside any required equipment checks. A new change invalidates previous checks. The debrief explains why each fault produced its symptoms.

On an IPv4 default route ticket, an IPv6 backup can fail because DNS also depends on the IPv4 route. Test the IPv4 path from the guest kiosk. For a clinic translation or duplex fault, make a call from the ward. The phone crosses the edge and a call measures quality as well as reachability. Follow the ticket’s **Verify** list when a second fault affects the same service.

On the clinic migration ticket, compare a local desk with staff. Check the live and saved server settings against IPAM. Use `ip route get` on the clinic server to see where it would send a reply to the staff laptop. After fixing the server, repeat that lookup and load the records page from the affected desk.

### Comparing an unfamiliar reading

**Ask the duty engineer** on the pause menu, on a console's Goals panel or under Incident hints. The example uses the addressing and configuration that arrived with the ticket. On a two-fault call it repairs the other fault in a copy to isolate the reading. Choose one of two interpretations to get feedback about that reading or go straight to **Compare after repair**. For example, check both the power policy and the interface state on a silent desk phone. Either one or both can prevent the phone from working. The choices are unscored. Expand the repair or verification notes or practice the related field mission on a separate site. A walkthrough counts as one hint for the ticket, regardless of how many times it is opened. After closure, **Review the readings** leaves the original result alone.

## What the simulator covers

| Coverage | Objectives |
|---|---|
| Core (incident + challenge practice) | 1.4, 1.7, 2.1, 2.2, 2.3, 3.4, 4.3, 5.1, 5.2, 5.3, 5.5 |
| Partial | 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.4, 3.1, 3.2, 3.3, 3.5, 4.1, 4.2, 5.4 |
| Not simulated | None at the top level. Many individual exam points have no simulated equivalent. |

Core topics have repeated exposure on the district network. Partial topics have focused exercises. For example, routing includes static routes, PAT, OSPF and a gateway redundancy drill. The router shell cannot run EIGRP or BGP. See `src/content/objectives.js` for details and the course for wider coverage. Every heading can be practiced on a randomized night ticket. A ticket can exercise just one skill within that heading.

The published domain weights are concepts 23%, implementation 20%, operations 19%, security 14% and troubleshooting 24%. The game does not convert service repairs into an exam score.

## Validation still needed

Use the original playtest protocol for the first shift. The [training route pilot](LEARNER_TRIAL.md) includes a [blank observation sheet](LEARNER_TRIAL.csv) and a local comparison of paired review downloads. Run a separate trial with learners on previously unseen field sites and new combined faults. Ask them to explain the cause, predict which readings should stay healthy, verify their own changes and repeat later without prompts. Record where their reasoning or use of the instruments breaks down. Software tests check that the repairs work. They cannot demonstrate learning or an exam pass rate.
