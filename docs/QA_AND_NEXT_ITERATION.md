# SIGNAL//ZERO v0.3 — QA status and next decision gate

> **26 December 2026 · Training branch.** The original audit and proposed learner studies below describe earlier builds. The [current curriculum](CURRICULUM.md) adds the field desk, combined calls, a longer night shift and [working practice networks](apprenticeship/SERVICE_LESSONS.md). Development continued at the owner's request before a new learner trial. Use the [proposed training route pilot](LEARNER_TRIAL.md) for the new work. See the [training checks](TRAINING_CHECKS.md) for the current browser suites and simulator checks. The earlier study remains separate under `?playtest`. Record the build and the exact entry route for each test. Do not infer retention or exam readiness from software checks.

Date: 15 October 2026, with an [amendment of 25 December 2026](#amendment-25-december-2026-v04). The v0.2 QA document is preserved in [`prototype/v0.2/QA_AND_NEXT_ITERATION.md`](../prototype/v0.2/QA_AND_NEXT_ITERATION.md).

## What changed since v0.2 (and which v0.2 limitations it addresses)

| v0.2 limitation | v0.3 status |
|---|---|
| Boolean "deterministic limited model", not packets | Replaced by a topology engine that walks each packet hop by hop (ARP, VLAN tags, STP state, ACLs, TTL, PAT, replies traced independently). Still not a packet-level emulator: no TCP state, no queueing. |
| Fictional device shell (`switch port 6 vlan 30`) | Cisco IOS-style CLI (modes, unique-prefix abbreviations, `?`, Tab, caret errors, running-config), Windows cmd, Ubuntu shell with systemd/journald, dhcpd/BIND/netplan tooling and a nano editor. |
| `audit guest` synthetic probe | Removed. Isolation is proven by testing from the guest kiosk itself. |
| Three.js from a CDN; WebGL unverified | Three.js 0.186.1 bundled into one offline HTML file. Rendering exercised with a real WebGL 2 implementation (SwiftShader) in headless Chromium; screenshots reviewed. |
| One scripted repair per stage | Behavioural win checks; alternative fixes accepted; constraints catch collateral damage; aftershocks measure trade-offs (M06, M10). |
| Broadcast-storm level recommended | Built (M06) with three interventions whose consequences differ measurably. |
| No unseen-network practice | Night Shift generator: randomised addressing, 15 fault classes, solvability proven per challenge. |
| No learning instrumentation | Local telemetry of the metrics your playtest protocol names; JSON export in Settings. |

## Verified (automated, reproducible)

`npm test` — node:test, 62 tests, all passing at the time of writing:

- IPv4 math (masks, ranges, overlap, wildcards).
- Engine: speed/duplex negotiation incl. parallel detection, ACL first-match/implicit-deny/undefined-ACL, ACE parsing, IOS grammar (abbreviation, ambiguity, incomplete, caret position), dhcpd.conf / zone / netplan parsers with real-style errors, STP roles and 802.1D timers and priority changes, TTL through PAT, asymmetric failure when NAT is removed, DHCP INIT-REBOOT NAK after a VLAN move, BPDU guard err-disable.
- Campaign: all 10 incidents start broken; each refuses to complete before verification; each completes with its reference fix plus a verification; aftershocks resolve. Canonical replay starts are unsolved.
- Negative paths: ping is not proof (M03); zone edit without reload changes nothing; stale client cache defeats the fix until flushed; VLAN-only, ACL-only, ACL-without-DNS and ACL-without-permit-any all fail (M05); relay on the wrong subinterface fails (M07); IOS rejects an overlapping /25 and a scope change without a gateway change fails (M08); snooping without a trusted uplink starves legitimate DHCP (M10).
- M06 trade-off is measured, not asserted: Rapid PVST+ outage ≤ 3 s, PVST+ 28–40 s, shut-a-riser ≥ 90 s until the player re-enables the port.
- Accuracy regressions (`tests/unit/accuracy.test.js`, 14 tests, each shown to fail on the pre-fix engine): ACL `established`; IOS NAT/ACL order of operations; PAT un-translating ICMP errors (traceroute through NAT); Rapid PVST+ fast only via edge ports or proposal/agreement with an RSTP neighbour, and M06's mixed-mode outcome; BIND keeping the last good zone after a failed reload and SERVFAIL for a never-loaded primary zone; err-disable recovery needs shut/no shut; interface-only static routes; DNS refused vs timed out; `root primary`/`secondary` macro; valid IOS show/ping commands no longer answered with a fake syntax error; DHCP snooping option 82 vs the IOS relay; IOS defaults (UDP port unreachable, proxy ARP on new subinterfaces); teaching text in M02/M04/M08 matching the simulator.
- Generator: healthy builds across 12 random addressing plans; every fault class breaks a user-facing flow and its reference repair restores all flows; 40 generated challenges (single and double faults) verified solvable; challenge completion requires a post-fix verification.

`npm run test:browser` — Chromium with SwiftShader WebGL 2 (software rendering, not a GPU):

- 14 steps, all passing on commit 3d963d1: title, briefing, M01 solved through the patch-panel UI and a console command, debrief shown and the win recorded exactly once (regression for a double-debrief bug), M02 start, packet-capture view, map/IPAM window, NOC render, a Night Shift challenge (seed 27, DNS service down) fixed from the consoles and closed exactly once, mobile viewport with touch controls and console; no uncaught page errors in any of the three pages. Screenshots in `tests/browser/out/` (a selection in `docs/screenshots/`).

## Not verified (say so plainly)

- **Real GPUs and phones.** Frame rate, thermal behaviour, Safari/iOS WebGL quirks and Android GPU paths are unmeasured. (Firefox and Safari's engine have been tried since, [on Linux and without a graphics card](#other-browsers).) SwiftShader proves the shaders compile and the scene renders, not that it is fast. The Night Ink ink pass runs on every tier (9 depth taps + 1 colour tap per pixel).
- **The art style's effect on play.** Whether "only signal glows" helps players read faults, and whether the halftone screen causes fatigue over 45 minutes, is untested. Add to the playtest: ask each player what the glowing things meant, and log any complaint about the dots.
- **Learning.** No learner has played v0.3. There is no evidence yet of enjoyment, retention or transfer.
- **Output fidelity.** Device outputs imitate real formats from documentation and experience, not from captured traffic or recorded sessions. An independent review found 7 high and 11 medium accuracy defects; all 18 are now fixed with regression tests (`tests/unit/accuracy.test.js`, `tests/unit/realism.test.js`), plus 3 low ones. A seeded fuzz (`tests/unit/fuzz.test.js`) runs about 11,000 random, abbreviated, mutated and garbage commands on every console across all ten incident starts and four generated challenges; it found no crash, and read-only commands never changed a healthy network. Output wording was checked against primary sources where they exist; the table in `docs/SIMULATION_MODEL.md` lists what is confirmed and what is not. Still unconfirmed: Windows nslookup against a closed port, and a few IOS strings (`show ip route 0.0.0.0`, the `show ip interface` NAT line, `% Invalid source interface`). A recorded comparison against real IOS/Windows/Ubuntu sessions has not been done.
- **Network model vs a reference implementation.** The v0.2 plan's differential test against Linux namespaces or an emulator is still open.

## First real play session (owner, n = 1, 15 Oct 2026)

What happened in M01: the player found the fault from evidence (`show interfaces status`, then the TDR "Open" on all pairs at ~2 m) but used all three hints and still could not act. Nothing said that the fix is a patch cord at the panel, or how to reach and use the panel. They tried to click cables; cables were not interactive. They also hit IOS's `% Incomplete command` on `show cable-diagnostics tdr` with no guidance. Verdict in their words: the problem should be broken into steps with feedback "so we understand we are on the right path", plus a tutorial on how everything works.

This falsifies the v0.3 assumption that a briefing plus three hints is enough onboarding for a non-expert. It is one player, so it says nothing about rates, but it was a hard stop, and that is enough to act on. Changes:

- **Step-by-step coach** for incidents 1–4 (`src/content/coach.js`, `src/game/coach.js`). M01 opens with three controls lessons (look, walk, map). Each step says what to do, where, and the exact command. An orange waypoint points at the station. Each step is ticked off by observing what the player actually did, and on completion the coach explains what the result means (e.g. what "Open at 2 m" implies). A rejected command (`% Incomplete`, `% Invalid input`, wrong device) gets a coaching note in the console. Steps never gate the win; a player who fixes things directly skips ahead. On by default; Settings → Step-by-step coach.
- **Inspectable cables:** every patch-panel port's permanent cable is now drawn. Aiming at a cable says what it connects and whether the panel port in front is empty. E on a patch-panel cable opens the panel.
- **M01 hint 3** now says how to do the fix in this game.
- Tests: `tests/unit/coach.test.js` walks M01–M04 through the coach with the real commands. The browser suite asserts the next-step card, the waypoint and a coaching note.

Not yet known: whether the coach over-scaffolds (players follow steps without understanding). Add to the playtest: after M04 with the coach on, give each player M07 (relay, no coach) and record whether they diagnose it unaided. If coach users do worse on unguided M07 than a coach-off group, the coach is teaching button-pressing.

## Owner feedback, 27 Oct 2026: the knowledge gap

The owner's verdict after more play: the game throws you into broken networks before teaching the ideas needed to fix them, and copying commands can win an incident without understanding. More missions, hints or rewards would not fix that. This falsifies the coach's premise (that guided steps on a broken network teach the concepts). Response, in [`docs/apprenticeship/`](apprenticeship/):

- `AUDIT.md`: what M01–M05 assume and where (if anywhere) it is taught. The answer is mostly "after the fact, in a debrief". The DHCP incident is mostly Linux administration around a semicolon.
- `LESSON-01.md`: one complete teaching sequence (working network → guided → changed example → fault → unguided case) for the earliest missing foundation: local delivery, ARP and the default gateway.
- `VALIDATION.md`: the bench compared with the same network built from real Linux kernels (110 of 111 command outputs identical, 10 of 10 frame captures identical; mutation-checked).
- `PLAYTEST.md`: the test that decides whether this approach works. No further lessons until it does.

## Pre-registered playtest (proposal — agree the thresholds before running it)

Participants: 5 non-networking players + 5 Tier-1 technicians (your v0.2 design), no tutorial beyond the in-game briefing. 45 minutes in campaign, then free choice. Export each player's log (Settings → Playtest log → Export JSON).

| Metric (telemetry field) | Proposed gate | If it fails |
|---|---|---|
| First useful action (`firstUsefulActionSec`, median) | ≤ 180 s | Onboarding problem: fix briefing/first station before anything else |
| Hypothesis-driven work (`diagnostic` : `changes` ratio; `unknownCommands` / `commands`) | diagnostic ≥ 2× changes; unknown ≤ 25% | Players are guessing or fighting the shell: improve discoverability, not content |
| Progress (`missionsWon` by 45 min, median) | non-networkers ≥ 3, technicians ≥ 5 | Difficulty curve or navigation |
| Stuck periods (`stuckPeriods` per player) | median ≤ 2 | Identify the incident and the missing affordance |
| **Voluntary repeat** (`voluntaryReplays`, or starting the next incident after the 45 min) | ≥ 6 of 10 continue unprompted | **The core loop is not fun enough. Iterate on the loop; do not add content.** |
| Transfer at 48–72 h: unseen DHCP-relay or DNS fault in Packet Tracer/GNS3, no hints, 20 min | ≥ 3 of 5 non-networkers, ≥ 4 of 5 technicians | Too scripted: shift time from campaign to unguided challenges |

Decision rule: the repeat gate and the transfer gate are the two that decide whether to expand content. Passing everything else while failing either means more missions would scale a problem, not a product.

## Smallest falsifiable next step

Run the 10-player session above on v0.3 as built, with the thresholds fixed in advance. Cost: about one day. It can falsify the two claims everything else rests on: that this loop is enjoyable, and that it transfers. Until then, the right engineering work is fixing what the session exposes, not adding objectives.

## Amendment, 25 December 2026 (v0.4)

Nothing above was changed. No playtest has been run, so every gate is as open as on the day it was proposed, and every threshold stands.

### A course for the exam beside the campaign

The owner's goal, stated on this day: the game should teach everything needed to pass the Network+ exam, and someone who has mastered it should have no problems with the test. The game was far from that. Of the exam's 25 objectives it practised 10 properly, 12 in part and 3 not at all (cloud, wireless, disaster recovery), and it never asked a question in the form the exam uses.

This collides with the decision rule above: no new missions or objectives before the repeat gate and the transfer gate are passed. It was resolved like this, for the owner to confirm or to overrule:

- The rule stands for what it was written for. There are no new incidents and no Lesson 2 to 6.
- The exam material is a separate mode with its own claim, its own bar and its own test: [`EXAM_COURSE.md`](EXAM_COURSE.md). Passing that test says nothing about the campaign, and the other way round.
- `?playtest` hides the course. **Participants of both playtests get that link**, or the logs measure the course as well. If somebody opened it all the same, the report says so.

What the rule was meant to prevent has not gone away: 25 chapters were written before one person had learned from them. Step 0 of the course's own test takes an afternoon, needs six people and can already show that its mock exams are no good. It should come before any further work on content.

### The instrument was wrong, the thresholds were not touched

Made-up logs of players whose behaviour was known showed that the log of v0.3 could not answer the questions in the table above. Someone who followed the coach to the letter failed the gate for hypothesis-driven work, and someone who was stuck for an hour had no stuck period. It was corrected before anybody was measured. New logs carry `inst: 2`, and the report warns about older ones.

| Measure | v0.3 counted | v0.4 counts |
|---|---|---|
| First useful action | from the moment the page loaded, with the title screen in it | from "Begin night shift" |
| Changes | every command that does not only look, so `enable` and typing errors too, but no cable that was plugged in | what changed the network: commands, cables, edited files |
| Unknown commands | as a share of all lines, empty ones included | as a share of all commands |
| The 45 minutes | by the clock on the wall. A break moved the last wins out of them and made going on look voluntary; a log exported half an hour after the player had left passed for a whole session | minutes at the screen |
| Real commands that the game does not simulate | as a look | on their own: they gave the player nothing to go by, and they were no mistake |
| Stuck | only gaps between two successes. Reading a work order for four minutes counted, giving up for an hour did not | every gap until the end of the session, while somebody is at the screen, without the time for reading |
| Voluntary repeat | every use of "Incident replay", even for an incident not yet solved | incidents solved before, and Night Shift after the first win |
| Full log | forgot its beginning, and with it the start of the campaign | keeps its beginning and says that it is full |

`node scripts/playtest-report.mjs <roster.json>` turns the exported logs into gates and a decision. A player whose log ends early counts as open, not as failed. A yes-or-no gate is lost as soon as the players still missing cannot save it. The report names every log in which the exam course was opened before, during or after the session, for Lesson 1 as well. `tests/unit/playtest.test.js` holds the thresholds.

**Whoever leads the session counts the same minutes.** The free choice begins when the player has spent 45 minutes at the screen, not 45 minutes after the start. Settings shows the number beside the export button. If it is announced earlier because of a break, somebody who stops then counts as open, and somebody who goes on counts as still playing.

**One gate cannot tell what it is meant to tell.** Someone who types exactly what the coach says in incidents 1 to 4 looks 16 times and changes 8 things: a ratio of 2.00, which is the threshold. While the coach is on, this gate cannot distinguish investigating from copying. The gate was left as it is. The report shows the ratio for the incidents without a coach beside it, as information. Whether that number should become the gate has to be decided before the first session, not after.

### Lesson 1

One thing was changed: the player's own explanation now comes before the multiple-choice question about the same thing. The playtest scores that explanation, and until now its answer had been on the screen a moment earlier. In addition, "show me" and the time spent on a step now survive a reload. What the lesson teaches, and in which order, is as it was.

### Other browsers

Until this day every test had run in Chromium, while the README promised Firefox and Safari as well. In the night of 25 December the three suites ran in Firefox 162.0.2 and in WebKitGTK 2.52.6, the engine of Safari in a small Linux browser. All 150 checks pass in both. `SZ_ENGINE=firefox` or `SZ_ENGINE=webkit` repeats that; `tests/browser/engines.mjs` says what it needs.

One fault of the game came out. A console takes the keyboard for its prompt 30 ms after it opens, and it did so even if somebody had moved on to a button by then. The slower WebKit lost that race now and then, but it is the same in every browser. It is fixed, and a check that forces the case fails on the old build. Everything else that failed on the way was the test or the tool that drives the browser: Firefox needs half a second to open the sound device, and the first window it opens never counts as active.

On 28 December the interface suite had grown to 239 checks, and the tool that drives the two browsers lacked functions that half of its groups use. It has them now. All 275 checks of the three suites pass in both browsers on the build of that day.

Small faults of the game came out, all fixed:

- Firefox makes the rows of the title's menu 4 px taller, so the title was 3 px too tall for a window of 1060 by 600.
- In WebKit five matching questions of the course slid sideways on a 360 px phone once they were answered: it counts all of a long option as width of the page, although it shows only the part that fits.
- In WebKit the prompt of a Windows console was cut off at 360 px, by 3 px.
- In every browser the coach's address in incident 64 ran out of a 320 px window.
- The command line of the consoles and most fields of the course had letters below 16 px. By many accounts Safari on an iPhone zooms the page in whenever such a field is tapped. That could not be tried here.

The second one was already there on 25 December, and the tool hid it. The window of the small browser could not become narrower than 447 px, so the phone checks of that night ran at 447 px instead of 390 and 360, and nothing said so. The window reaches 320 px now, and a check stops with an error when it does not get the size it asks for.

The group `screens` is new: it opens the game outside the course on a 320 px phone, every incident with its briefing, desk and map, the stations of ten incidents, all calls, lessons, field jobs and practice sets.

**Older iPhones.** Until this day an iPhone that stopped at iOS 15 could not start the game at all. Three.js is written in a way that Safari reads only from 16.4 on, in the very first build already, and so were four regular expressions of ours. One place of that kind is enough to stop the whole script. The build translates Three.js for Safari 15.4 now, and the four expressions are written differently. That Safari cannot mix colors either: boxes in the drawings of the course would have been black, with the text on them gone. They have a plain color for that case. All of this comes from the bundler's table of what each version can read and from the interface suite in Chromium on a page without the newer style rules (243 of 244 checks passed at first; the last one found the black boxes, and passes since). No such iPhone was there to try it, and whether one is fast enough for the 3D room is unknown.

What this does not show: Safari itself, touch on an iPhone (WebKitGTK gets the phone layout, but only a mouse), the sound as it is heard, and how fast anything runs.

### Which build

The session was proposed "on v0.3 as built". The look, the consoles and the scene after a win have changed since. Run both playtests on one build and write its commit down with the results.

## Known issues / risks

- Mobile is playable but dense; the console sidebar is hidden behind a "Goals" toggle on narrow screens.
- Typing-heavy play on touch devices is slow; quick-command chips mitigate but do not solve it.
- Time-dependent mechanics (30 s STP convergence, 5-minute APIPA retries, camera T1 renewals) are realistic but can read as "nothing happened". The `T` fast-forward exists for this; watch whether players find it.
- Visual quality was tuned against software-rendered screenshots; the ink thresholds, halftone cell size and bloom should be rechecked on a real GPU and an OLED phone.
- The training branch spaces out BACKUP, PORTAL, RESOLVER and SIP-GW. Check the extended map and the tunnel paths on physical phones.
