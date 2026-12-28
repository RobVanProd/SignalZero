# SIGNAL//ZERO

![SIGNAL//ZERO: a dark city at night, seen from a network operations room. One building is lit.](docs/brand/social-card.jpg)

A first-person network operations game, and a course for the CompTIA Network+ exam (N10-009) inside it. You are the only engineer on site at 02:17 and half the district is dark. Every fault has to be found from evidence, repaired on real-style device consoles, and proven from where the users are. The city outside the window lights up only when the services actually work.

**Version 0.5** (28 December 2026). The v0.2 prototype is preserved unchanged in [`prototype/v0.2/`](prototype/v0.2/).

## Play

**[Play SIGNAL//ZERO](https://robvanprod.github.io/SignalZero/)** · [Try a first practice set](https://robvanprod.github.io/SignalZero/?practice=1.1) · [Keyboard and touch desk](https://robvanprod.github.io/SignalZero/?desk)

Download [signal-zero.html](dist/signal-zero.html) for the complete offline game. Keep using the same browser profile and origin to continue a saved shift.

GitHub Pages automatically tests, builds and deploys the latest source when changes are pushed to the default branch (`ccr-4b891939-1lgafn`). The deployment can also be started manually from the repository's **Actions → Deploy game to GitHub Pages** workflow.

To build and play offline:

```bash
npm ci
npm run build           # -> dist/signal-zero.html (single file, works offline)
```

Open `dist/signal-zero.html` in a current Chrome, Edge, Firefox or Safari. If your browser blocks local files, serve the folder (`npx serve dist`) and open the printed URL. The 3D room needs WebGL 2. Without it the [day shift title screen](docs/screenshots/day-title.jpg) offers the full training route. **Begin night shift** or **Night Shift challenge** opens a [network desk](docs/screenshots/desk.jpg) with the same district and saved shift. Three.js and the fonts are bundled, so no network access is needed at runtime. Progress is stored in the browser and nowhere else.

- **Desktop:** click to capture the mouse, `WASD` move, `E` use, arrow keys turn the view and `Page Up` / `Page Down` tilt it without a mouse, `M` map / IPAM / quick travel, `H` field guide, `T` fast-forward time ×8 (for STP timers and DHCP renewals), `Esc` close / menu.
- **Touch:** left stick to move, drag the right side to look, `USE` to open what you are looking at. Map and menu are in the bar at the top.
- **Network desk** · To play without a first-person camera, open **Settings → Use network desk** from the title, or append `?desk` to the URL. Select a station by name to work there. Select a link count to follow a connection. On smaller screens switch between **Work order**, **Stations** and **Services**. You still have to make the change and run the checks yourself.
- Graphics quality (Low / Medium / High) is auto-detected; change it in Settings or with `?q=low|medium|high`.
- For a playtest, add `?playtest`: the course and field desk stay hidden for the original room study.

## A first session

1. **Start the lesson.** In **Next hop**, ping another desk, then a server across a router. Follow each frame. Look for the address that changes at the router and the one that stays the same. Repair a new case and read your handover.

2. **Continue on the training route.** Try F01 at the clinic patch panel. Change one lead on the working example, predict which outlets will fail and test it. Take a guided job. Then try a different site solo.

3. **Check what stuck.** Choose **Try three questions** on the repair receipt. Come back at least a day after your first solo repair and choose **Recheck**. The old settings will fail on the new site.

4. **Try another site.** On the title, open **Practice sets** and choose [1.1](https://robvanprod.github.io/SignalZero/?practice=1.1). Predict what happens when a lead goes into a console jack. Use **First stop** in the trace to find the break, repair the copy and check your reasoning. Then swap two leads and predict whether the third outlet will stay up. Trace the two wrong connections in R01, then separate phone and PC traffic on a shared jack in R03 solo. Run the practical to track how a frame changes between hops.

If you already know the basics, choose **Begin night shift** for the campaign or **Network+ course** for the manual, questions and timed exams. The title also offers **Training route** at any time.

## How practice works

Seven stages lead through 105 field missions. Each dispatch call combines three of those instruments into a single investigation. Along the way, you can try a console lesson or work an incident on a separate copy of the city. The route suggests the next step. You can open any job.

The [curriculum](docs/CURRICULUM.md) maps the work to all 25 N10-009 objectives. The [field guide](docs/FIELD_MISSIONS.md) lists each job. The [study point spreadsheet](docs/FIELD_CROSSWALK.csv) shows which decisions or measurements use 414 of the 416 course points. Two points provide background. The [campaign coverage table](docs/PRACTICE_MAP.md) compares the first 12, 20, 40, 60 and 70 calls. The first 20 involve 20 of the 25 objectives. All 25 appear by M40, though just one job touches 4.2. By M70 each objective appears in at least four jobs. Check whether you can explain and reproduce a fix at a different site before moving on. Mission totals alone cannot establish exam readiness.

<details>
<summary>Use a working example, follow a signal or look up a field job</summary>

Every working example and guided job includes a walkthrough. In F01–F10 open **Follow the signal** to trace traffic. In the other orders use **Walk the checks** to examine readings and calculations. Choose **First stop** to see where to investigate. Compare a working request with the separate site requirements. For instance, F05 can return HTTP 200 while the firewall still permits other destinations.

After a repair, open **Undo one change on a copy** on the receipt. Choose one setting and predict every check it would break. Compare the readings against your own working setup. The signed-off service stays up.

Choose **Try three questions** on a field receipt to recall the ideas behind the repair. The questions use the ordinary course practice bank. **Exit** brings you back to the receipt. Practice results and submitted exam reports can also suggest field exercises under **Try it on the field desk**. Choose one to apply a topic you missed. **Back to course** returns to your review.

Use **Find field work** to jump to a term, objective or command. Try `DNS`, `2.3` or `show ip route`. Filter for drafts, new jobs, first solo attempts, due rechecks or dispatch calls.

At **F91–F95**, choose a tool or type a command from the test kit. Compare the recorded evidence with the current simulated result. The console works offline and has no access to a real network.

</details>

<details>
<summary>Read a console and work up to a full clinic installation</summary>

Open **Practice lessons** for six units of console work. Search by topic, command, incident or objective. Try `show ip nat translations`, `M01` or `2.3`. Filter the list for unfinished lessons, first solo attempts or due rechecks. Completed lessons remain available from related incident briefings.

**Exit lesson** saves the current task in this browser, including the most recent tests. **Reset bench** starts that step over. Save changes in the file editor before leaving. In Lesson 2, compare the messages behind a new lease and a renewal. In Lesson 3, find out why two tools on the same PC can disagree about an address. In Lesson 4, trace a reply across two routers. In Lesson 5, follow an 802.1Q tag and prove a visitor can resolve a name while only staff can open the records page. For the first night call, use Lesson 6 to practice with the same patch controls and cable test as the room. You can also open these lessons from a related incident briefing and return to the paused shift.

During a guided task, change **Command guide** from **All lines** to **One at a time** for a shorter list. **From memory** shows the purpose and supplied values. Try typing the command or choose **Show line**. The guide follows accepted examples, including common IOS abbreviations. Try another valid command whenever you like. The task checks the live result.

Select the underlined prompt to check the current device, operating system and mode. For instance, `SW1(config-if)#` means you are editing an interface. The guide shows which one. After a rejected command choose **See why** for help getting to the right prompt. No command runs when you open the guide.

When you see **Read the output** in a guided console, open it to work through the actual reply. Try an interpretation or choose **Explain it**. Compare two runs of a command or check the terms underneath. This leaves the console untouched and carries no score.

Once you can use those tools, try **Lesson 7 · Opening rounds**. Trace one request across a clinic, then diagnose two faults on another site without suggested commands. Prove staff can work and visitors stay out of the records system. On the training route, choose **New clinic** for a different case without repeating the walkthrough.

After the Wi-Fi, dual-stack and recovery workshops, take **Lesson 15 · First admissions**. Compare the same page on a wired desk and a wireless one. Find three problems at one site. Verify all four paths and rehearse outages before accepting the handover.

To build a network from a plan, try **Lesson 24 · Before the doors open**. Configure the switch, router gateways, relay and policy from an empty clinic LAN. Bring both desks online and sign for positive and negative tests.

Each of the 25 Network+ objectives links to at least one of the 24 console lessons. Every lesson ends with an independent case. Use **Training route → Final case only** for follow-ups. An unaided repair with a matching diagnosis counts as solo. Try a different plan and fault at least a day later for a recheck. After submitting the final diagnosis, compare readings from your actual setup before and after the repair. The handover shows the original fault alongside your own explanation. The game cannot judge your written reasoning.

</details>

<details>
<summary>Check your progress or practice a weak topic</summary>

In **Network+ course**, choose **Start reading** on the record. It opens one section at a time. When browsing **Manual** directly, choose **One section at a time**. Read a short part, answer a quick question and try a field job that uses the idea. **Back to course** returns to the same question and explanation. These open-book checks carry no score. On a phone, use **Find in manual** for search and contents. **Whole page** restores the reference view.

**Practice sets** has a [three-task assignment for every objective](docs/PRACTICE_MAP.md). The warm-up uses a working field instrument. Predict the result of a change, repair it, and compare readings at the affected service. The practice record distinguishes a guided repair, a first independent repair and a repeat on a different site after a day. To share one topic, append `?practice=3.2` to the game URL with the objective you want.

Open **Practice sets → Call desk** for the console case folders. **Practice sets → Relief shift** opens a board of work orders. In either, a working service is part of the test. Verify the right user's connection and protect the ones that already worked.

Use **Field missions → Network+ practice plan** to pick an objective. Revisit a missed point, open a course practical, take a dispatch call or draw a night ticket. **Save a practice record → Download CSV** gives you a row for each of the 25 objectives. It leaves out your answers, notes and commands. Direct links such as `?field=plan-2.3` open an objective without loading the room.

For a short check across all five domains, open **Field missions → Change review**. Predict two outcomes on each of five proposals. Approve or edit the plan. Reports open after the fifth decision. Rehearse a missed case, study the linked instrument and use **Same skills, new sites** to repeat later. A missed forecast, failed release or returned plan directs you back to the relevant job in **Network+ practice plan**. Direct entry is `?field=review`.

For an unseen incident choose **Night Shift challenge**. **Practice focus** draws from a topic you select or one that needs work. If you stall, choose **Ask the duty engineer** under Goals or on the pause menu. Accepting the walkthrough costs one hint. Choose which explanation fits a reading from your ticket, then compare the result after a repair on a copy. The repair and final checks on the live ticket are yours to carry out. After closing a ticket you can **Review the readings** for free.

Choose **3.2** for a chance to investigate a disputed traffic report. Use the Operations panel to compare the circuit contract with two counter readings and test whether the notification arrives. Choose **1.7** to practice address problems, including a server migration that leaves only remote staff unable to open records. Check the return path as well as the client.

</details>

<details>
<summary>Work a night shift, inspect packets or continue a previous campaign</summary>

Each coached night briefing offers an optional **radio check**. Choose what you expect to see, then use the indicated measurement in the room. The coach explains each suggested console command before you send it. Trying both predictions costs no reputation and cannot sign off a service.

Choose **Compare a working line** on any of the 70 coached work orders. See a healthy reading, predict what the caller will see and try the test on a copy. After three checks, **Read the pattern** connects the results and suggests a measurement to take in the room. Use **Show me** to watch without guessing.

At a night console, try `ping` or `curl`, then open **Packet capture → Follow the packet**. Step across each link and select a field to explain a change. **First stop** finds where a request or reply got stuck. For a DHCP renewal use **Follow the exchange**. Repeat the same command as your next capture on this device to compare findings. Playback pauses the shift and requires trainer notes. Independent challenges leave interpretation to you.

A report starts with the measurements you used to close the call. The coach explains common near misses, such as measuring packet loss on a path that never crosses the repaired link. Use **Incident replay → Read reports** to review your most recent checks without changing your shift. Replaying an incident updates that report on your next successful repair.

At the end of each of the 70 incidents, **Call from relief** changes one part of a copy of your network. Read the two original measurements and predict which checks still pass. Compare the new readings, or use **Show me** for an explanation. Your shift, hints and course record stay as they were.

Under **Try it at another site** on an incident report, choose **Guided** or **Solo** for a related work order. The current shift stays paused. Close the order to unlock the comparison, then return to the original report. You can also reopen the latest report through **Incident replay**.

In **Mutual Aid** (M21–M30), **M → Remote site** opens a second instrument on the service wall. Deploy and test there, then check the local endpoint.

In **Airwaves** (M31–M35), open **M → Wireless**. Compare the kiosk’s saved profile with the access point. Look at airtime and width, walk to the service wall and dispatch desk for two-way signal readings, and retest the portal from the kiosk.

In **Long Distance** (M36–M40), open **M → Tunnels**. Follow the on-call nurse’s private chart request and public video traffic. Recover a branch over a managed VPN, measure the largest packet it carries and rehearse loss of the primary circuit on a copy.

In **Power and Light** (M41–M45), use **M → Plant** or the Rack C panel to read an optical trace, check a powered phone and rehearse a mains failure. The crew handles isolated fiber work. Test both directions and confirm a service from its endpoint.

In **The Logbook** (M46–M50), open **M → Operations**. Compare clocks and logs, poll an interface, translate octets into a rate and use flow records to protect a call without missing a copy deadline. Verify the new policy on a restart rehearsal.

In **Badges** (M51–M55), open **M → Access**. Match a staff request to its accounting record. Restore the smallest suitable roles, retire a missing kit, reconcile a lobby radio with the switch table and check a service identity. Use the managed test sessions supplied by the simulation.

In **First Train** (M56–M60), open **M → Cloud**. Bring the departures board online. Test every worker behind the public address, check both directions of a private connection and rehearse zone and regional failures. Compare recovery for IPv4 and IPv6 clients.

In [**Platform Voices**](docs/topics/platform-voices.md) (M61–M65), open **M → Audio**. The first train is boarding and six platform speakers share a narrow link. Follow the announcement from encoder to decoder, check who can hear it after a minute of silence, then keep the captions on time during an archive upload. Rehearse a failed encoder before the train leaves.

In [**Morning Market**](docs/topics/market.md) (M66–M70), open **M → Market**. Plan three networks for the stalls. The gateway you choose in M66 comes back when you trace a missing order in M67. Match leases with the inventory, keep neighboring stalls private and get all 29 receipts through when a shared duct goes down.

The final report suggests one repair to try next. Rechecks due after a day come first. Otherwise the report looks for an incident where you used hints, then a recent one you can revisit independently. Open the related site with or without help and compare your results without changing the completed campaign.

Completed shifts from the 12-, 20-, 30-, 35-, 40-, 45-, 50-, 55-, 60- and 65-incident builds continue at the next call. Open the game in the same browser profile and origin to use the existing save.

</details>

## What the game is

| Mode | What it trains |
|---|---|
| **Practice lessons** | 24 console labs with working examples, guided tasks and independent cases. Start with one packet crossing a room. Finish by bringing a new clinic online. |
| **Day shift · Field missions** | 105 interactive work orders across 21 chapters. Predict the result of 210 changes on working equipment, compare readings, deploy and verify at a different site. Revisit a changed setup solo and come back a day later. Available without WebGL through `?field` or a direct link such as `?field=F18`. |
| **Dispatch calls** | 35 cases that combine the 105 instruments in groups of three. Choose tests, interpret changes against the site limits, flag evidence, repair and call back. Try `?field=dispatch`. |
| **[Practice sets](docs/PRACTICE_MAP.md)** | 25 assignments with two short experiments on a working copy, a guided repair, a separate solo task and a course practical. These use the existing labs and the two boards below. |
| **[Call desk](docs/CALL_DESK.md)** | 48 console cases. Diagnose one, two or three faults from device output. Repeat at another of three sites. |
| **[Relief shift](docs/RELIEF_SHIFT.md)** | 120 work orders across 24 areas. Measure before changing settings, protect a healthy service, deploy the fix and retest. Each order has 12 site plans. |
| **Change review** | Review a proposal from each exam domain. Eight mixed rounds use 40 field instruments. The first forecasts and the submitted plans stay separate. |
| **Network+ course** | All 25 exam objectives, split into 416 points: manual pages to read, the words the exam uses for what they explain, questions with a reason for every wrong answer, practical exercises, mock exams with the length and the clock of the real one, and a plan that brings back what you are about to forget. See [`docs/EXAM_COURSE.md`](docs/EXAM_COURSE.md). |
| **Night shift** (70 incidents, Act 0 through Act XII, optional step-by-step coaching throughout) | Restore the city from the operations room or network desk. Keep services working as new faults arrive. The [campaign list](docs/CURRICULUM.md#campaign-incidents) describes every assignment. |
| **Incident replay** | Any solved incident from a clean copy of the network at that point. Read the latest sign-off for each completed call. |
| **Night Shift challenge** | Unguided: randomized addressing and VLAN IDs, one or two faults from a library of 42, a caller report and a change log. Choose any of the 25 headings under **Practice focus**, follow a recommendation or ask for a surprise. The generator proves each challenge is solvable before handing it out. Verify the affected services after your last change. Each closure explains the underlying fault and suggests a related exercise. |
| **Skill evidence** | Separate campaign, unguided, delayed and self-reported lab evidence. Every objective has at least one randomized ticket. The record distinguishes recurring topics from headings where only selected skills are practiced. |

<details>
<summary>See all 24 console lessons</summary>

| Lesson | Practical work |
|---|---|
| **Lesson 1 · Next hop** | How a host decides where to send a packet: address and prefix length, ARP for the next hop, the default gateway, the return path. It shows a working network first, then guided use, a changed example, one fault, and an unguided case. See [`docs/apprenticeship/`](docs/apprenticeship/). |
| **Lessons 2 and 3** | Work with Windows clients, an IOS router and Ubuntu services. Repair DHCP and DNS on a separate practice network, then explain the cause of an unfamiliar fault. [Guide and transfer cases](docs/apprenticeship/SERVICE_LESSONS.md). |
| **Lessons 4 and 5** | Read routing tables in both directions. Predict what happens on a trunk, configure access ports and test visitor isolation against working services. [Guide and transfer cases](docs/apprenticeship/SERVICE_LESSONS.md). |
| **Lesson 6** | Measure a good cable. Unplug the uplink, inspect a stored TDR reading, patch the right port and compare speed and duplex at both ends. |
| **Lesson 7 · Opening rounds** | Practice five acceptance tests on one network. Repair a pair of faults, explain each cause and return another day to recheck your skills. |
| **Lesson 8 · Room to grow** | Divide a /24 between two floors. Use the live mask ruler, install the routes and catch a failure that affects only the high end of the range. |
| **Lesson 9 · One name, two paths** | See a desk learn IPv6, follow a link-local next hop, then prove a named service works separately over IPv4 and IPv6. |
| **Lesson 10 · After the hello** | Move the clock one second at a time. Compare the OSPF neighbor state, route calculations and the path actually in use. |
| **Lesson 11 · Both sides of the air** | Compare a wired desk with a Wi-Fi client. Tune channel width, measure the weaker direction and distinguish radio trouble from a shared DNS outage. |
| **Lesson 12 · Keys for the morning** | Transfer remote management to a new operator. Rehearse a rollback and see what happens if only the running configuration changes. |
| **Lesson 13 · Who answered first?** | Mirror a single discovery. Compare two lease offers, trace the selected reply to its port and protect the other desk’s access. |
| **Lesson 14 · The last good copy** | Compare proxy and worker health. Test each zone outage, then recover the service and the records under two separate limits. |
| **Lesson 15 · First admissions** | Diagnose a wireless, IPv6 and provider problem together. Compare observations from both clients before and after the repairs. |
| **Lesson 16 · Two desks, one address** | Send two requests using the same TCP source port. Trace each translation and track the response back to the right client. |
| **Lesson 17 · A little light to spare** | Pair optics across a span, calculate both receiver levels and trace a loss that a working page did not reveal. |
| **Lesson 18 · Keep the line open** | Separate phone power from connectivity. Move critical loads to protected outlets and test a simulated mains failure. |
| **Lesson 19 · What the board missed** | Reconcile two clocks and two logs. Sample a 64-bit output counter and choose an alert threshold. |
| **Lesson 20 · Can you hear me now?** | Compare a quiet call with a busy one. Correct a duplex mismatch and pace an archive between two rate limits. |
| **Lesson 21 · Who signed the rota?** | Check two managed accounts, six permission decisions, their accounting receipts and the identity of the service. |
| **Lesson 22 · Let the reply through** | Compare IPv4 and IPv6. Preserve Neighbor Discovery and allow the approved reply interval without opening new sessions. |
| **Lesson 23 · The last few bytes** | Observe local and office exits. Route to both the private name server and application. Find the exact echo and TCP limits. |
| **Lesson 24 · Before the doors open** | Use a floor plan to build a clinic LAN. Stage the two VLANs and visitor policy before connecting the desks. Correct the handoff and save the accepted configuration. |

</details>

### Design rules

- **Coach, then fade.** The coached incidents are broken into small steps. Each step says what to do and where, an orange marker points at the place, and the coach explains each result as it appears. Steps are detected from what you actually did and never block a correct fix. Disable coaching in Settings to try the same incidents independently. In randomized challenges you can request a hint or ask the duty engineer for a walkthrough. Either records the ticket as assisted.
- **The shift has no quiz gates.** The simulator checks behavior. Can Ward B open the records app over HTTPS? Do visitors stay out? A different repair can pass if it satisfies the same checks. The optional predictions in the room leave the result unchanged.
- **Fix, then verify.** An incident completes only after the player produces evidence from a user-facing test *after* the fix (e.g. `curl` from the affected PC).
- **Several valid interventions with measurable trade-offs.** In the broadcast storm, Rapid PVST+, PVST+ and "shut a riser" all stop the storm; a scripted riser cut later measures the outage each choice causes (1 to 2 s with Rapid PVST+ on both switches, about 30 s with PVST+ or a mixed pair, or until a human reacts). In the rogue DHCP incident, shutting the port contains it; DHCP snooping prevents the repeat.

## Look and sound

The world is an ink drawing, and **only live signal glows**: link LEDs, packets, screens, and the windows of districts whose services work. People write on paper forms, machines speak in light, and a healthy city hums a chord in which an outage is a missing note. What it all stands for is in [`docs/IDENTITY.md`](docs/IDENTITY.md), how the picture is made in [`docs/ART_DIRECTION.md`](docs/ART_DIRECTION.md).

![Title](docs/screenshots/title.jpg)
![Inspecting two Ethernet frames carrying the same packet](docs/screenshots/intro.jpg)

<details>
<summary>Day shift, the apprenticeship and change review</summary>

![Tracing a patch lead on a working copy](docs/screenshots/practice.jpg)
![Training route through the clinic](docs/screenshots/route.jpg)
![A server route before and after the repair](docs/screenshots/handover.jpg)
![Drawing conclusions from actual client settings](docs/screenshots/reading.jpg)
![Practice bench showing the four messages in a DHCP exchange](docs/screenshots/lease.jpg)
![Clinic acceptance readings and the visitor DNS path through two routers](docs/screenshots/clinic.jpg)
![A working IPv4 example in the field](docs/screenshots/field.jpg)
![Calculating a network boundary](docs/screenshots/subnet.jpg)
![A four-stop wireless survey](docs/screenshots/survey.jpg)
![Management permissions before and after restart](docs/screenshots/window.jpg)
![A DHCP offer on the port mirror](docs/screenshots/offers.jpg)
![Availability and data loss after a regional outage](docs/screenshots/recovery.jpg)
![Two clients sharing one public address](docs/screenshots/translation.jpg)
![A call under load compared with a quiet call](docs/screenshots/quality.jpg)
![Testing the payload limit in a private tunnel](docs/screenshots/tunnel.jpg)
![Building a new clinic from a service order](docs/screenshots/commission.jpg)
![A worked example on the change review desk](docs/screenshots/review.jpg)

</details>

![Operations center with the HUD](docs/screenshots/noc.jpg)

<details>
<summary>Night shift, the course and phone controls</summary>

![Choosing a console from the two-dimensional network desk](docs/screenshots/desk.jpg)
![Comparing the caller’s uplink with a working line](docs/screenshots/working-line.jpg)
![Console](docs/screenshots/console.jpg)
![A packet crossing the edge router and changing its source address](docs/screenshots/packet.jpg)
![Surveying wireless service in the lobby](docs/screenshots/wireless.jpg)
![Optical link at the Rack C handoff](docs/screenshots/plant.jpg)
![Reviewing clinic permissions with two managed identities](docs/screenshots/access.jpg)
![Recovery of the station board](docs/screenshots/station.jpg)
![W2 goes silent when W3 leaves the station announcement group](docs/screenshots/audio.jpg)
![A draft address plan overlaps the till and chiller subnets at the market](docs/screenshots/market.jpg)
![Checking what a DNS reply means with the duty engineer](docs/screenshots/engineer.jpg)
![Incident report](docs/screenshots/debrief.jpg)
![Closing an independent night ticket](docs/screenshots/ticket-closed.jpg)
![The Network+ course](docs/screenshots/course.jpg)
![A short reading, a recall question and a related field job](docs/screenshots/manual.jpg)
![Phone layout](docs/screenshots/mobile.jpg)

</details>

## How it is built

```
src/engine/     deterministic network engine (no DOM): L1 negotiation, 802.1Q, PVST+/RSTP, IPv4 and IPv6 routing, OSPF,
                ACLs, PAT, DHCP/DNS/HTTPS services, packet path tracing, simulated clock
src/cli/        device shells: Cisco IOS-style (modes, abbreviations, ?, Tab), Windows cmd, Ubuntu shell, SSH between them
src/content/    the district topology, 70 missions, challenge generator + fault library, coach, N10-009 map
src/field/      day shift instruments, site variations, service tests and field records
src/relief/     Relief shift work orders, site models, measurements, practice records and offline workbench
src/exam/       the course: syllabus, 25 chapters, practical exercises, figures, question bank (no DOM)
src/game/       campaign, challenge, lesson and course runtime, skill evidence, saves, playtest log, app controller, audio
src/world/      Three.js world: rooms, racks, cables routed through trays, packet particles, holo table, city;
                Night Ink pipeline (style.js: toon materials, ink/halftone pass, print pass)
src/brand/      the mark, the inks, the city's districts: one source for page, world and icon
src/ui/         HUD, consoles, nano editor, patch panel, packet capture, map/IPAM, menus, lesson bench
src/ui/exam/    the course's pages, questions, exercises and mock exams
tests/unit/     node:test suites (engine, parsers, CLI grammar, missions, generator, course, identity)
tests/browser/  end-to-end checks in Chromium; the room, the course and the desk in Firefox and WebKit too
docs/           simulation model, curriculum, course, identity, QA status and the next falsifiable step
```

```bash
npm test                # unit + mission + generator + course tests (node:test)
npm run test:browser    # the shift, played through the real UI; needs `npm run build` first; screenshots -> tests/browser/out/
npm run test:lesson     # Lesson 1 through desktop and phone controls, after a build
npm run test:field      # orientation, lessons 2–24, change review, field orders, calls and saves
npm run test:desk       # phone campaign, 70 briefings, 42 readings and seven unaided repairs without WebGL
node scripts/night-check.mjs 16  # try every type alone and paired on 16 site plans
npm run test:practice   # practice sets, Relief shift and Call desk on desktop and phone-sized screens
node tests/browser/upgrade.mjs --legacy  # use earlier builds from Git history to test real save upgrades
npm run test:ui         # dialogs, small screens, contrast of every text, the course; needs `npm run build` first
SZ_ENGINE=firefox npm run test:ui    # any of the three in Firefox or WebKit; tests/browser/engines.mjs says what that needs
npm run dev             # rebuild on every change
node scripts/tools-compare.mjs     # server consoles vs recorded output of the real Ubuntu tools (also part of npm test)
node scripts/lab-compare.mjs       # Lesson 1 vs the real-kernel lab in docs/apprenticeship/lab (also part of npm test)
node scripts/exam-lint.mjs 1.4     # check a chapter of the course
node scripts/field-guide.mjs       # regenerate the work order guide and per-topic CSV
node scripts/review-report.mjs first.csv repeat.csv   # compare matched Change review downloads
node scripts/playtest-report.mjs roster.json    # score exported playtest logs against the pre-registered gates
node scripts/exam-step0.mjs roster.json         # score saved mock exams against step 0 of the exam test
```

## Honest status

- **Learning still needs learner trials.** The [training route pilot](docs/LEARNER_TRIAL.md) pairs first attempts with changed sites 48–72 hours after practice. The [original lesson](docs/apprenticeship/PLAYTEST.md), [service lessons](docs/apprenticeship/SERVICE_LESSONS.md) and [campaign protocol](docs/QA_AND_NEXT_ITERATION.md) give facilitators different things to check. Automated playthroughs show that the cases can be solved. The effects on understanding, enjoyment and transfer remain open questions.
- **Exam outcomes are unknown.** The four course targets measure recall, practical work, timed papers and independent repairs. The [course guide](docs/EXAM_COURSE.md) explains how to test whether these predict an exam result. Check your understanding with an independent practice test.
- **Simulation, missions, generator and course** have [repeatable training checks](docs/TRAINING_CHECKS.md). The [earlier QA report](docs/QA_AND_NEXT_ITERATION.md) records what prompted the coach and the original pilot.
- **Realism:** the server consoles print the same as the real Ubuntu tools on all 210 recorded commands; in Lesson 1, 110 of 111 commands and all 10 frame captures match real Linux kernels ([`docs/apprenticeship/VALIDATION.md`](docs/apprenticeship/VALIDATION.md)). Cisco IOS and Windows output has not been compared with real devices ([`docs/SIMULATION_MODEL.md`](docs/SIMULATION_MODEL.md)).
- **Browser checks** include the 3D room in headless Chromium with software WebGL 2. The room, the exam course, the offline first field job, the introductory walkthrough and a saved night shift have also run in [Firefox and WebKit on Linux](docs/QA_AND_NEXT_ITERATION.md#other-browsers). Frame rate, legibility over a full shift and behavior on physical phones still need testing.

Unofficial. Not affiliated with or endorsed by CompTIA or Cisco. Network+ is a trademark of CompTIA. The course's questions are written for this game; none comes from the real exam. Addresses use RFC 1918 and documentation ranges (198.51.100.0/24, 203.0.113.0/24); domains use `.example`. Third-party licenses (three.js MIT; fonts SIL OFL 1.1): [`docs/THIRD_PARTY.md`](docs/THIRD_PARTY.md).
