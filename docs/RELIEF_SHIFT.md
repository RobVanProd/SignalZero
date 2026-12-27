# Relief shift

A green link light tells you that a cable has a link. Can you prove which network is on the other end? In the first call, the visitor kiosk is on the records network, the records desk is on the visitors’ network, and a label printer is working. Trace both cords. Measure a working service before moving a plug. Make a change, test both users and print a new label.

**Play from the title menu** or download [relief-shift.html](../dist/relief-shift.html) and open it directly. The [combined game](../dist/signal-zero.html) also accepts `?relief`. If the room cannot start WebGL, Relief shift is available beside the exam course. The original lesson and playtest links stay isolated.

## Why add practice?

The original 12 campaign incidents teach a sequence of repairs on a connected network. The course has a much wider scope. A player might remember the correct cable or repeat a command without understanding which reading rules out another cause. This track changes the plant, the failed measurements and the conditions that must survive the repair.

There are **96 focused work orders and 24 mixed calls** in 24 work areas. The 120 orders each have 12 site plans. Those 1,440 combinations reuse the same equipment models within an area. The final call requires evidence on four systems. An objective tag links a task to a topic for study. It does not establish mastery of every bullet under that objective. See [the per-order crosswalk](RELIEF_ORDERS.csv). Existing campaign and course completion rules are unchanged.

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
| R51–R55 | When a router disappears | Virtual gateway, Routed VLAN, Route source, Spanning tree | Pull the primary feed |
| R56–R60 | Move the right conversation | Phone boot, Audience, Server selection, Carrier policy | All stations stand by |
| R61–R65 | Bring up the roof radios | Channel plan, Antenna, Roaming, Control plane | The crew changes floors |
| R66–R70 | Restore the mobile unit | Carrier, Field network, Noise, Jumbo path | The mobile ward |
| R71–R75 | Commission the wiring room | Distribution, Power, Environment, Rack plan | The room inspection |
| R76–R80 | Open a cloud clinic | Virtual edge, Data boundary, Service model, Elastic pool | A second shift at the quay |
| R81–R85 | Stage a controlled rollout | First boot, Inventory, Version history, Maintenance | No surprises at first boot |
| R86–R90 | Read the monitoring desk | Mirror, Telemetry, Outage budget, Discovery | When the dashboard went quiet |
| R91–R95 | Reconcile names and clocks | Local overrides, Zone trust, Resolver transport, Time source | The wrong ward at noon |
| R96–R100 | Protect the appointment desk | Trust chain, Access decision, Key rotation, Data handling | First patient of the day |
| R101–R105 | Fence off the plant network | Device groups, Admission, Web policy, Screened subnet | An open day at the plant |
| R106–R110 | Reconcile suspicious reports | Neighbor records, Name integrity, Path evidence, Decoys | Two versions of the same night |
| R111–R115 | Rehearse the response plan | Risk review, Handling alerts, Privacy, Tabletop | The walk-through before opening |
| R116–R120 | Open the east concourse | Subnet plan, Power and ports, Application path, Cutover | The first train home |

## First shift

1. Choose **Guided**. Read the signed requirements and the next instrument. Open **Pocket guide** for a definition and a separate example. Make a prediction before opening **Check your reasoning**, then try the same idea on the caller’s equipment. Compare its reading with the target before marking a fault. A control is a reading that already meets its target. Protect it through the change.
2. Choose **Plan the repair**. Work on a draft. Use **Try the draft on a copy** to see the effect of one change. The test copy cannot satisfy the real work order. If you get stuck, **Trace one reading** points to a specific control and the measurement it affects. **Run the example** tries a change on a separate copy and shows the result without filling in your draft. If the evidence is missing, the coach sends you back to the instrument. **Show one working plan** reveals a full example if needed.
3. Apply to the simulated site. Take fresh readings on the changed service, required dependencies and the protected controls. Use **Trace a failed check** in guided mode to investigate a bad deployment. A failed change can be revised or rolled back. Every deployment invalidates older proof.
4. Predict what would happen if the crew put one or more settings back. A copy runs that experiment. Compare actual before and after readings. Predicting incorrectly leaves a repaired service intact and records a practice attempt. After a missed prediction on a mixed call, the handover links to the focused order for that system. Work through it, then return to the mixed call on another layout.
5. Try the order **Solo** at a changed site. Then try the area’s fifth order. The first 23 mixed calls have faults on two or three systems. In R120 all four need attention. A downstream failure can have an upstream cause. Check the whole path before deploying.

## How to use the pocket guide

There is a short worked example for each of the 96 focused systems. Mixed calls group the four examples from that area. Guided learners can open these during measurement, planning and verification. The guide stays closed to every player during the final prediction. Solo learners can review it at handover or switch to Guided earlier. Reading an example never classifies a reading or supplies live proof.

For a first run, leave the full solution folded. Trace the visitor cable, compare the actual VLAN with the requirement, then find out why a label print belongs in the same repair. In the draft, try connecting both leads to one socket and observe the conflict. Resolve it and watch the label printer’s port before applying. After verification, explain which piece of evidence would change if one cord moved back.

## Move the equipment

The diagrams below work in **Plan the repair** by mouse, touch or keyboard. Each control edits the same draft as its labeled field. Changing either updates the other. The live site stays in its original state until you apply the draft.

| Try | Hand action | Watch for |
| --- | --- | --- |
| R01 | Choose a desk cord, then a numbered switch port. | Trace the solid and dashed lines. A second plug in one port conflicts. Moving a cord onto the printer’s port displaces a working service. |
| R06, R31, R116 | Split and merge a subnet. In the first two calls, step between aligned starts. | Count the zero bits in the last mask octet. Compare usable space after ordinary or provider reservations. |
| R21 | Tune the west radio. | Compare the channel separation with two occupied neighbors. |
| R62 | Select the antenna. Turn the bridge in five-degree steps or change transmit power on the local radio. | Compare both receiver readings, antenna width and the noise level. The shaded area shows a simplified beam. |
| R74 | Move a chassis one unit at a time. | The occupied rows move together. Keep the existing equipment and air gap clear. |
| R86 | Tap a source port, copy a direction and move the timing marker. | Find a complete request and reply. Monitor traffic is a simulated extract. |

These controls also appear on the matching mixed calls. Confirm your work with new measurements after deployment.

## Two ways to practice

- **Follow a service** through one area. For example, R91 compares local and authoritative name lookups. R92 checks the validity of a signed release. R93 routes a client to an approved encrypted resolver. R94 lines up event clocks. Take R95 solo to find the combination of problems in a different clinic.
- **Follow a concept** from the title screen. Open Training route, choose the objective and expand More practice. Pick a skill by its description. Choose Guided for a demonstration or Solo for an unfamiliar site. Extra work can be repeated without affecting your assigned three tasks.

In **R120**, the platform rehearsal reports whether the whole system works. Find a direct failed reading in each of the four systems and protect a working control. The combined result alone cannot open the change panel. Test the address plan, ports and power, application and release conditions after deploying. An unexpected guest permission still fails even if a ticket sale succeeds.

Earlier progress files retain the original district lamps for R01–R50. Closing the later mixed calls in a district adds a roof light. A lamp records service restoration. Independent attempts and later checks are counted separately.

## What the board records

- **Closed** means the deployed settings pass every required service check, fresh evidence exists, and the two predictions were submitted. A guided closure still counts as a repair.
- **Independent** requires no coach, no classification mistakes, a fault reading for each system edited, a single deployment, no setting that could individually have been left unchanged, and both predictions correct. A working alternative to the example plan can pass.
- **Delayed** requires another independent attempt begun at least 24 hours after the first independent close. The site must differ and the original settings must fail there.
- Leaving after a first measurement records an unfinished attempt. The CSV keeps the first unfinished attempt, first close, latest close and counts, plus the open order if it has a reading. A missing closure is meaningful in a trial. The log is local and editable, so it is unsuitable for proctored assessment.

Progress belongs to this browser and the `signalzero.relief.v1` key. Browsers can isolate local files from each other or block storage. In the combined game, if storage is full or blocked, you can still leave and reopen a field order during the same visit. The title screen and the workbench share the temporary record. Before reloading or closing the tab, choose **Progress files → Save progress**. Restore the JSON backup in the same menu to carry forward the results and your current notes. The CSV excludes free text. Importing a backup replaces this track’s local record. It does not write the campaign or course saves. Use separate browser profiles for separate learners.

## Checking transfer

1. Assign an unfamiliar mixed call using **Solo**. Observe the first instrument, the first wrong hypothesis, the control the learner protects and any help. Count people who stop before a repair.
2. Give focused practice on weak concepts. Ask the learner to explain one reading and predict the next change before applying it.
3. After 48–72 hours, assign the mixed call at another site. Keep the coach off. Ask which measurement eliminated a competing cause, what must still work and how to verify it from the user’s end.
4. Compare completion, first-deployment success, guesswork, unnecessary edits and prediction accuracy separately. Review failed attempts and include a supervised independent lab on different equipment if you need evidence beyond the game.

The software checks test model behavior. No study of new learners or subsequent Network+ results has established an exam pass rate.

## Model and build notes

- These are local simulations with bounded controls. No packets reach real networks. The meter outputs are calculated from the current settings. The model does not implement a complete vendor operating system.
- Read the limits on each work order. The camera power values are switch-side figures. Cooling uses an explicit rack estimate. The 2.4 GHz plan uses channels 1–11. MTU and MSS examples use the stated headers. Provider reservations, ACL windows, wireless permits, time offsets and clinic policies are scenario assumptions. Never use an exercise to authorize a live production, safety or compliance decision.
- `npm ci` and `npm run build` generate both HTML files. Run `npm test` for the full suite or `node --test tests/unit/relief.test.js` for this track. `node tests/browser/relief.mjs` uses Playwright Chromium after `npx playwright install chromium`. Restart the development watcher after editing the workbench modules.
- The sites in `src/relief/sites/` own the device fields, checks, explanations and incident variations. The engine evaluates actual observations, maintains a rollback state and selects changed sites. The controller and views keep live readings, drafts and rehearsal copies separate.
- The offline builder includes only the runtime functions in `reliefProgram`. It writes the assembled workbench into the combined file as an isolated document. The browser attachment leaves playtest routes alone. There are no external scripts or fonts in the standalone track.
