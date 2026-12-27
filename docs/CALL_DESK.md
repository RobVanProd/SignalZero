# Call desk

**Purpose.** The first twelve incidents teach a shift on one connected network. Training stops too early if the player can type a remembered sequence but cannot recognize the same fault at another site. On the title screen, choose **Call desk**. It opens after the room loads. Use [Relief shift](RELIEF_SHIFT.md) or the course if the computer cannot run WebGL 2.

There are 48 files and three layouts per file. They use the same 22 causes, simulated device shells, network and live service checks as Night Shift. A layout is a new address plan for an existing case. Each mixed case has a distinct combination of failures. The generator verifies the healthy starting network, checks that the faults break service and tries a reference repair on a copy. In a mixed case it also checks that leaving any one fault in place still breaks the network.

| Files | What to practice | A test that matters |
| --- | --- | --- |
| C01–C05 | Link state, VLANs, trunks, spanning tree and duplex | Do both uplinks carry the assigned networks? Does the actual phone call sound clear? |
| C06–C12 | Leases, relay, server options, DNS, cached answers, listeners and return routing | Can a real user on the far side of a router open a chart? |
| C13–C18 | IPv4 exit, PAT, ordered policy, IPv6 advertisements, routes and discovery | Can a kiosk resolve a public name and still be kept out of records? |
| C19–C22 | OSPF, remote management, passive links, areas, route preference and missing advertisements | From dispatch, reach the branch PC. From that PC, open a chart over the private link. |
| C23–C42 | Twenty two-fault cases | Which symptom survives the first repair? Can you explain the remaining failure without undoing working changes? |
| C43–C48 | Six three-fault handovers | Can you show every owner a working service after the last change? |

## One shift with a mentor

1. Start **C01 · The empty jack** with **Guided**. Read the incident and the requested observations. Use the command chips for inspections. Read the response before entering a change. An administratively disabled port and an empty jack require different work.
2. At the end, try the records request from dispatch. Even a successful result there leaves the ward’s ticket open. Try it from the nursing desk. Look at the service board and the report, then explain which observation ruled out a bad cable.
3. Select **New layout** and **Solo**. The clinic VLAN number and third octet are independent here. Read the new IPAM sheet. A command that worked in the campaign can configure the wrong subnet.
4. Once the basic cases are comfortable, try **C23**. Two users on the same floor have a similar symptom and different problems. Collect evidence on both before making the first change. Call the coach from a console if you need it.
5. Try a new layout at least a day after the solo close. Leave several mixed cases unseen until the end.

## What closes a file

- Collect each requested observation using the actual consoles. The checklist recognizes the designated command and selected equivalents. A missing check can be collected after a repair. The report then marks it late.
- Make a change. Restore all the district service and isolation checks and satisfy the listed safeguards. For example, unplugging a redundant riser cannot pass the loop case.
- Test each named service from the right machine using the URLs and protocols printed on the ticket. The guest policy needs a working public page and a timeout to the resolved records service. Any further configuration change clears prior proof, even if the service stays up.
- **Solo** requires all requested readings before the first player change, no guidance and no additional outage detected by the service monitor. The coach can be called mid-case. **Another day** requires another solo close, a different layout and at least 24 hours since the first solo close. An unchanged repair can still transfer between sites, especially for a stopped daemon. Use the mixed cases to test diagnosis in a different context.
- Closures and starts are local to this browser under the existing progress record’s `callouts` field. Leaving an open case discards the live network. Each new attempt rotates the layout. The desk awards no exam credit and never counts as an unseen random Night Shift ticket.

## Coverage and checks

[Case index](CALLOUTS.csv) lists the causes and objectives for instructors. It contains spoilers. Run the actual site tests with a current Node version after installing dependencies.

```bash
node --test tests/unit/callouts.test.js
ALL_CALL_SITES=1 node --test tests/unit/callouts.test.js
node --test tests/unit/shift-guides.test.js
npm run build
npx playwright install chromium
node tests/browser/callouts.mjs
```

The tests play the advertised commands, edit the simulated configuration files and check live events. They exercise false positives, stale proof, the spare riser, hints and delayed credit. They do not measure human learning. Use the [practice map](PRACTICE_MAP.md) to assign work outside the room and to plan an independent assessment.
