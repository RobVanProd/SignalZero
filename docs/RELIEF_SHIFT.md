# Relief shift

A green link light tells you that a cable has a link. Can you prove which network is on the other end? In the first call, the visitor kiosk is on the records network, the records desk is on the visitors’ network, and a label printer is working. Trace both cords. Measure a working service before moving a plug. Make a change, test both users and print a new label.

**Play from the title menu** or download [relief-shift.html](../dist/relief-shift.html) and open it directly. The [combined game](../dist/signal-zero.html) also accepts `?relief`. If the room cannot start WebGL, Relief shift is available beside the exam course. The original lesson and playtest links stay isolated.

## Why add practice?

The original 12 campaign incidents teach a sequence of repairs on a connected network. The course has a much wider scope. A player might remember the correct cable or repeat a command without understanding which reading rules out another cause. This track changes the plant, the failed measurements and the conditions that must survive the repair.

The count is **50 work orders**. Each has 12 site plans. Those 600 combinations reuse ten equipment models. An objective tag links a task to a topic for study. It does not establish mastery of every bullet under that objective. See [the per-order crosswalk](RELIEF_ORDERS.csv). Existing campaign and course completion rules are unchanged.

| Orders | Work area | Instruments and systems | Mixed call |
| --- | --- | --- | --- |
| R01–R05 | Patch the ticket hall | Patch leads, Cable register, Phone VLAN, Link bundle | The arrivals queue |
| R06–R10 | Addresses before opening | Address plan, Lease desk, ARP capture, Return route | The first departure |
| R11–R15 | Protect the last run | Fiber, Ducts, PoE, Cooling | The night electrician |
| R16–R20 | The IPv6 admission cart | RA source, RA Guard, Relay, Resolver | The ward opens |
| R21–R25 | Hear both sides | Spectrum, Survey, 802.1X, Inventory | A call at the doors |
| R26–R30 | Inside the fabric | Underlay, Tenant, Packet size, Controller | An archive crosses the river |
| R31–R35 | Private cloud crossing | Allocation, Private path, Access group, Return ACL | One public door |
| R36–R40 | Outside maintenance | Remote pool, Split tunnel, Jump host, Audit log | The contractor’s hour |
| R41–R45 | Reach it during an outage | Console, SNMP, Flow rates, WAN policy | The line that calls for help |
| R46–R50 | The first train | Event clock, Restore chain, Readiness, Cutover | The departure board |

## First shift

1. Choose **Guided**. Read the signed requirements and the next instrument. Compare its reading with the target before marking a fault. A control is a reading that already meets its target. Protect it through the change.
2. Choose **Plan the repair**. Work on a draft. Use **Try the draft on a copy** to see the effect of one change. The test copy cannot satisfy the real work order. **Show one working plan** is available when you are stuck.
3. Apply to the simulated site. Take fresh readings on the changed service, required dependencies and the protected controls. A failed change can be revised or rolled back. Every deployment invalidates older proof.
4. Predict what would happen if the crew put one or more settings back. A copy runs that experiment. Compare actual before and after readings. Predicting incorrectly leaves a repaired service intact and records a practice attempt.
5. Try the order **Solo** at a changed site. Then try the area’s fifth order. A mixed call contains two or three faults. A downstream failure can have an upstream cause. Check the whole path before deploying.

## What the board records

- **Closed** means the deployed settings pass every required service check, fresh evidence exists, and the two predictions were submitted. A guided closure still counts as a repair.
- **Independent** requires no coach, no classification mistakes, a fault reading for each system edited, a single deployment, no setting that could individually have been left unchanged, and both predictions correct. A working alternative to the example plan can pass.
- **Delayed** requires another independent attempt begun at least 24 hours after the first independent close. The site must differ and the original settings must fail there.
- Leaving after a first measurement records an unfinished attempt. The CSV keeps the first unfinished attempt, first close, latest close and counts, plus the open order if it has a reading. A missing closure is meaningful in a trial. The log is local and editable, so it is unsuitable for proctored assessment.

Progress belongs to this browser and the `signalzero.relief.v1` key. Browsers can isolate local files from each other or block storage. **Progress files** saves and restores a JSON backup including the current notes. The CSV excludes free text. Importing a backup replaces this track’s local record. It does not write the campaign or course saves. Use separate browser profiles for separate learners.

## Checking transfer

1. Assign an unfamiliar mixed call using **Solo**. Observe the first instrument, the first wrong hypothesis, the control the learner protects and any help. Count people who stop before a repair.
2. Give focused practice on weak concepts. Ask the learner to explain one reading and predict the next change before applying it.
3. After 48–72 hours, assign the mixed call at another site. Keep the coach off. Ask which measurement eliminated a competing cause, what must still work and how to verify it from the user’s end.
4. Compare completion, first-deployment success, guesswork, unnecessary edits and prediction accuracy separately. Review failed attempts and include a supervised independent lab on different equipment if you need evidence beyond the game.

The software checks test model behavior. No study of new learners or subsequent Network+ results has established an exam pass rate.

## Model and build notes

- These are local simulations with bounded controls. No packets reach real networks. The meter outputs are calculated from the current settings. The model does not implement a complete vendor operating system.
- Read the limits on each work order. The camera power values are switch-side figures. Cooling uses an explicit rack estimate. The 2.4 GHz plan uses channels 1–11. MTU and MSS examples use the stated headers. Provider reservations, ACL windows, time offsets and care-site policies are scenario assumptions.
- `npm ci` and `npm run build` generate both HTML files. Run `npm test` for the full suite or `node --test tests/unit/relief.test.js` for this track. `node tests/browser/relief.mjs` uses Playwright Chromium after `npx playwright install chromium`. Restart the development watcher after editing the workbench modules.
- The sites in `src/relief/sites/` own the device fields, checks, explanations and incident variations. The engine evaluates actual observations, maintains a rollback state and selects changed sites. The controller and views keep live readings, drafts and rehearsal copies separate.
- The offline builder includes only the runtime functions in `reliefProgram`. It writes the assembled workbench into the combined file as an isolated document. The browser attachment leaves playtest routes alone. There are no external scripts or fonts in the standalone track.
