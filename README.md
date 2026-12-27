# SIGNAL//ZERO

![SIGNAL//ZERO: a dark city at night, seen from a network operations room. One building is lit.](docs/brand/social-card.jpg)

A first-person network operations game, and a course for the CompTIA Network+ exam (N10-009) inside it. You are the only engineer on site at 02:17 and half the district is dark. Every fault has to be found from evidence, repaired on real-style device consoles, and proven from where the users are. The city outside the window lights up only when the services actually work.

**Version 0.4** (25 December 2026). The v0.2 prototype is preserved unchanged in [`prototype/v0.2/`](prototype/v0.2/).

## Play

**New to networks?** Start with **Lesson 1**, then take the night shift. All twelve campaign incidents now have an optional coach. On the incident report, look for **Try it at another site**. Choose **Guided** or **Solo**, then return to the report to compare the two repairs.

- **[Call desk](docs/CALL_DESK.md)** has 48 additional room cases. Type changes in the device consoles, collect findings before editing and test each caller’s service after the last change.
- **[Relief shift](docs/RELIEF_SHIFT.md)** has 120 hands-on work orders. Choose **Guided** and open the **Pocket guide** to try a smaller example first. In **Two green lights**, trace two connections and run a print job before moving patch cords. Later you can split a subnet, aim an antenna and capture both sides of a conversation.
- **Training route** on the title screen links all 25 N10-009 topics to a short lesson, a guided file, an independent assignment and a course practical. Open **More practice** to pick extra skills by name. Across the topics, you can reach all 48 cases, 120 work orders and 47 practicals. The [practice map](docs/PRACTICE_MAP.md) lists these assignments for instructors.
- **Skill evidence → Practice by objective** shows your progress across all 25 sets. Return to a topic or repeat a solo repair on a different layout after a day.

Try **R120 · The first train home** after practicing R116–R119. Diagnose all four systems, protect a working service, deploy one plan and verify a ticket sale and guest isolation.

Open [the combined offline game](dist/signal-zero.html) or [just Relief shift](dist/relief-shift.html) using GitHub’s **Download raw file** button. Open the downloaded HTML in a browser. The separate workbench needs no installation, WebGL or network. See the [work orders and instructor guide](docs/RELIEF_SHIFT.md). The public site below follows the default branch.

**[Play the default branch live](https://robvanprod.github.io/SignalZero/)**. Download the combined game above for the added missions on this branch.

GitHub Pages automatically tests, builds and deploys the latest source when changes are pushed to the default branch (`ccr-4b891939-1lgafn`). The deployment can also be started manually from the repository's **Actions → Deploy game to GitHub Pages** workflow.

To build and play offline:

```bash
npm install
npm run build           # -> dist/signal-zero.html (single file, works offline)
```

Open `dist/signal-zero.html` in a current Chrome, Edge, Firefox or Safari. If your browser blocks local files, serve the folder (`npx serve dist`) and open the printed URL. The room needs WebGL 2; the exam course opens without it. Three.js and the fonts are bundled, so no network access is needed at runtime. Progress stays in your browser unless you export it. If you see a temporary storage warning, use **Progress files → Save progress** in Relief shift before reloading or closing the tab.

- **Desktop:** click to capture the mouse, `WASD` move, `E` use, arrow keys turn the view and `Page Up` / `Page Down` tilt it without a mouse, `M` map / IPAM / quick travel, `H` field guide, `T` fast-forward time ×8 (for STP timers and DHCP renewals), `Esc` close / menu.
- **Touch:** left stick to move, drag the right side to look, `USE` to open what you are looking at. Map and menu are in the bar at the top.
- Graphics quality (Low / Medium / High) is auto-detected; change it in Settings or with `?q=low|medium|high`.
- For a playtest, add `?playtest`: the course stays hidden, so it cannot influence the session.

## What the game is

| Mode | What it trains |
|---|---|
| **Lesson 1: Next hop** (start here; a 2D bench, not the 3D world) | How a host decides where to send a packet: address and prefix length, ARP for the next hop, the default gateway, the return path. It shows a working network first, then guided use, a changed example, one fault, and an unguided case. See [`docs/apprenticeship/`](docs/apprenticeship/). |
| **Network+ course** | All 25 exam objectives, split into 416 points: manual pages to read, the words the exam uses for what they explain, questions with a reason for every wrong answer, practical exercises, mock exams with the length and the clock of the real one, and a plan that brings back what you are about to forget. See [`docs/EXAM_COURSE.md`](docs/EXAM_COURSE.md). |
| **Night shift** (12 incidents, one persistent network, all 12 with a step-by-step coach) | Guided: physical patching, DHCP service failure, stale DNS and client cache, a default route that is configured but not installed, VLAN and ACL segmentation, a broadcast storm with an aftershock, DHCP relay, new subnets for 50 cameras, duplex mismatch and voice quality, rogue DHCP, IPv6 dual stack, OSPF to a branch over SSH. |
| **Call desk** | 22 single faults, 20 pairs and six triple-fault cases in the room. Each comes with a guide, a solo mode and three site layouts. |
| **Relief shift** | 96 focused work orders and 24 mixed calls with live meters, a test copy, rollback and a handover. Works without WebGL. |
| **Incident replay** | Any solved incident from a clean copy of the network at that point. |
| **Night Shift challenge** | Unguided: randomized addressing and VLAN IDs, one or two faults from a library of 22, a trouble ticket that names symptoms only. The generator proves each challenge is solvable before handing it out. |
| **Skill evidence** | Per N10-009 objective: guided → unguided → delayed (24 h or more later) → transfer (self-reported). |

Design rules:

- **Coach, then fade.** The coached incidents are broken into small steps. Each step says what to do and where, an orange marker points at the place, and the coach explains each result as it appears. Steps are detected from what you actually did and never block a correct fix. The coach is optional on every campaign incident. Turn it off for another try. A Night Shift challenge solved with a hint does not count as unguided. The original facilitator links retain their registered coaching conditions.
- **The shift has no quiz gates.** Win conditions are behavioral checks against the simulator ("does Ward B's HTTPS request to the records app actually succeed?"), never "did you type this exact line". Any correct fix passes; a "fix" that breaks another service fails the constraints. Questions live in the course, because the exam asks them.
- **Fix, then verify.** An incident completes only after the player produces evidence from a user-facing test *after* the fix (e.g. `curl` from the affected PC).
- **Several valid interventions with measurable trade-offs.** In the broadcast storm, Rapid PVST+, PVST+ and "shut a riser" all stop the storm; a scripted riser cut later measures the outage each choice causes (1 to 2 s with Rapid PVST+ on both switches, about 30 s with PVST+ or a mixed pair, or until a human reacts). In the rogue DHCP incident, shutting the port contains it; DHCP snooping prevents the repeat.

## Look and sound

The world is an ink drawing, and **only live signal glows**: link LEDs, packets, screens, and the windows of districts whose services work. People write on paper forms, machines speak in light, and a healthy city hums a chord in which an outage is a missing note. What it all stands for is in [`docs/IDENTITY.md`](docs/IDENTITY.md), how the picture is made in [`docs/ART_DIRECTION.md`](docs/ART_DIRECTION.md).

![Title](docs/screenshots/title.jpg)
![Operations center with the HUD](docs/screenshots/noc.jpg)
![Console](docs/screenshots/console.jpg)
![Incident report](docs/screenshots/debrief.jpg)
![The Network+ course](docs/screenshots/course.jpg)
![Phone layout](docs/screenshots/mobile.jpg)

## How it is built

```
src/engine/     deterministic network engine (no DOM): L1 negotiation, 802.1Q, PVST+/RSTP, IPv4 and IPv6 routing, OSPF,
                ACLs, PAT, DHCP/DNS/HTTPS services, packet path tracing, simulated clock
src/cli/        device shells: Cisco IOS-style (modes, abbreviations, ?, Tab), Windows cmd, Ubuntu shell, SSH between them
src/content/    the district topology, 12 missions, 48 call files, challenge generator + fault library, coach, N10-009 map
src/relief/     24 work areas, 120 additional work orders, meters, walkthrough, practice records and offline launcher
src/exam/       the course: syllabus, 25 chapters, practical exercises, figures, question bank (no DOM)
src/game/       campaign, challenge, lesson and course runtime, skill evidence, saves, playtest log, app controller, audio
src/world/      Three.js world: rooms, racks, cables routed through trays, packet particles, holo table, city;
                Night Ink pipeline (style.js: toon materials, ink/halftone pass, print pass)
src/brand/      the mark, the inks, the city's districts: one source for page, world and icon
src/ui/         HUD, consoles, nano editor, patch panel, packet capture, map/IPAM, menus, lesson bench
src/ui/exam/    the course's pages, questions, exercises and mock exams
tests/unit/     node:test suites (engine, parsers, CLI grammar, missions, generator, course, identity)
tests/browser/  end-to-end tests in Chromium with real WebGL (SwiftShader); they write screenshots
docs/           simulation model, curriculum, course, identity, QA status and the next falsifiable step
```

```bash
npm test                # unit + mission + generator + course tests (node:test)
npm run test:browser    # the shift, played through the real UI; needs `npm run build` first; screenshots -> tests/browser/out/
npm run test:lesson     # Lesson 1 through the real UI (desktop and phone); needs `npm run build` first
node tests/browser/relief.mjs       # field equipment, worked examples, saves and mobile layouts
node tests/browser/callouts.mjs     # training route, coached calls and fresh proof
npm run test:ui         # dialogs, small screens, contrast of every text, the course; needs `npm run build` first
npm run dev             # rebuild on every change
node scripts/tools-compare.mjs     # server consoles vs recorded output of the real Ubuntu tools (also part of npm test)
node scripts/lab-compare.mjs       # Lesson 1 vs the real-kernel lab in docs/apprenticeship/lab (also part of npm test)
node scripts/exam-lint.mjs 1.4     # check a chapter of the course
node scripts/playtest-report.mjs roster.json    # score exported playtest logs against the pre-registered gates
```

## Honest status

- **Learning: not yet tested with learners.** Nothing here shows that players enjoy it, learn from it, or transfer skills. The next decision gates are the Lesson 1 playtest ([`docs/apprenticeship/PLAYTEST.md`](docs/apprenticeship/PLAYTEST.md)) and the campaign playtest ([`docs/QA_AND_NEXT_ITERATION.md`](docs/QA_AND_NEXT_ITERATION.md)). Relief shift is an additional practice track with a [separate transfer check](docs/RELIEF_SHIFT.md#checking-transfer).
- **Exam: nobody has yet sat it after this course.** The course covers every point of the published objectives, and it has its own bar for "ready". Whether people who reach that bar pass the real exam is an open question with a test attached ([`docs/EXAM_COURSE.md`](docs/EXAM_COURSE.md)). Until then, treat the bar as a study aid and check yourself with an independent practice test.
- **Simulation, missions, generator and course:** covered by automated tests ([`docs/QA_AND_NEXT_ITERATION.md`](docs/QA_AND_NEXT_ITERATION.md)).
- **Realism:** the server consoles print the same as the real Ubuntu tools on all 210 recorded commands; in Lesson 1, 110 of 111 commands and all 10 frame captures match real Linux kernels ([`docs/apprenticeship/VALIDATION.md`](docs/apprenticeship/VALIDATION.md)). Cisco IOS and Windows output has not been compared with real devices ([`docs/SIMULATION_MODEL.md`](docs/SIMULATION_MODEL.md)).
- **Rendering.** The original game was exercised in headless Chromium with software WebGL 2. The added Call desk and Relief shift browser tests still need a Chromium run. Frame rate on real devices is unmeasured. Whether the art style helps or hinders reading the network over a full shift is untested.

Unofficial. Not affiliated with or endorsed by CompTIA or Cisco. Network+ is a trademark of CompTIA. The course's questions are written for this game; none comes from the real exam. Addresses use RFC 1918 and documentation ranges (198.51.100.0/24, 203.0.113.0/24); domains use `.example`. Third-party licenses (three.js MIT; fonts SIL OFL 1.1): [`docs/THIRD_PARTY.md`](docs/THIRD_PARTY.md).
