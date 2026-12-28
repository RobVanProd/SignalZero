# Checking the training build

The [curriculum](CURRICULUM.md) describes what the game attempts to teach. These checks answer narrower questions. For example, can a player tell which side of a router supplied an address, try the wrong command, recover and prove service from the affected desk? A passing browser test establishes that the controls and feedback work for the tested path. Use the [learner trial](LEARNER_TRIAL.md) to investigate what players understand.

## Reproduce the checks

The deployment workflow uses Node.js 22. The development checks also run on Node.js 24. Use the locked package versions and the matching Playwright browser. The offline game itself needs none of these development tools.

```sh
npm ci
npm run build
npm test
node scripts/exam-lint.mjs
node scripts/night-check.mjs 16
```

Each of the 16 site plans draws every one of 42 fault types once on its own and once with a partner. The script opens each explanation, checks that its two readings differ and that the actual network stays unchanged, then runs a repair and the required service tests. The 1,344 trials include repeated fault combinations. The [study point spreadsheet](FIELD_CROSSWALK.csv) distinguishes individual decisions or readings from supporting material. Run `node scripts/field-guide.mjs` after changing the mapping. The documentation tests check that the committed guide and spreadsheet agree with the source.

For the full browser checks, install the Chromium build for the locked Playwright version with `npx playwright install chromium` or set `CHROMIUM_PATH` to a current Chromium executable. Run the suites in sequence on machines where software rendering shares CPU time with tests. They read the last build at startup. Set `SZ_HTML` to test another file.

| Command | What to look for |
|---|---|
| `npm run test:lesson` | Work through the original first lesson, including the unassisted diagnosis, and check the small-screen controls. |
| `npm run test:field` | Work through the introduction, other console lessons, field jobs and calls. Check deployment, undo, independent sites, handovers, saved work, review rounds and returns from the course. |
| `npm run test:browser` | Render the room, close a call once, resume the saved campaign in both views and repair a randomized ticket. Screenshots go to `tests/browser/out/`. |
| `npm run test:desk` | With WebGL unavailable, inspect the patch panel, run commands, reopen a save and try every incident briefing and every fault’s reading. Five unaided repairs have to reach the course record. Two more tickets test the server migration and uplink monitor through the desk controls. |
| `npm run test:practice` | Predict and repair both examples for each objective. Complete a manual example, R01, R03, a course practical and a delayed recheck on another layout. Open and resume work orders, then verify a console repair from the affected user on a touch desk and in the room. |
| `node tests/browser/upgrade.mjs --legacy` | Continue shifts completed at M12, M20, M40, M60 and M65 in the next incident. Check unfinished desk, lesson and field work, and read the current final report twice. With a source archive, omit `--legacy` and set `SZ_PREVIOUS_HTML` to a copy of the 60-incident game. |
| `npm run test:ui` | Check menus, service panels, guided tickets, which tab may save changes, keyboard and touch controls, the question bank, the practicals and a mock paper. Open every screen on a 320 px phone and see whether it fits. |

The Call desk has three layouts per file. Run `ALL_CALL_SITES=1 node --test tests/unit/callouts.test.js` to exercise all 144. The Relief shift tests cover all 1,440 combinations of order and site. To check the objective links and the 50 short repairs in another engine, run `SZ_BROWSER=firefox node tests/browser/practice-sets.mjs` or use `webkit`.

After changing a mission or assignment, run `node scripts/field-guide.mjs` and `node scripts/practice-map.mjs` to update the instructor indexes. The unit tests compare these with the shipped registries.

## Shorter runs

A change to the first hour of play can be checked without replaying the full campaign.

```sh
npm run test:field -- offline welcome reading recall route questions
npm run test:desk -- campaign migration
npm run test:ui -- course duty
```

The field and desk suites also accept `SZ_BROWSER=firefox` and `SZ_BROWSER=webkit` with the matching Playwright installation. For example, after `npx playwright install firefox webkit` and installing any browser dependencies needed on the host, run the following in a POSIX shell.

```sh
for browser in firefox webkit
do
  SZ_BROWSER=$browser npm run test:field -- offline welcome questions flat connections
  SZ_BROWSER=$browser npm run test:desk -- campaign
done
```

The offline check in Chromium supplies the built HTML from disk while the browser is offline. Set `SZ_TEST_FILE=1` where direct file navigation is allowed. Firefox opens the file offline. The WebKit runner blocks HTTP requests while opening the file because its offline switch rejects local documents too. All three check for unexpected requests, reload an unfinished order, finish it and take another site solo. Other browser checks use loopback HTTP with a fresh profile. Keep the same browser profile and address between visits when playing for real. Moving a local file or changing the address can put old saves out of reach.

## Are the facts right?

On 28 December 2026 AI agents compared the texts of the training branch with outside sources: 105 field jobs, 120 relief orders, 48 calls, incidents M01 to M70 and Lessons 2 to 24. They looked for statements that a network engineer would call wrong, and for each one named an RFC, a standard or a vendor document. Other agents then tried to refute it. The exam course has [its own account](EXAM_COURSE.md#how-the-content-was-made-and-what-its-checks-are-worth).

| | First reading | Second reading |
|---|---|---|
| Readers | 8, each with one part | 5, in reverse order, on the uncorrected text, without knowing what had been found |
| Findings | 30 | 16 |
| Upheld | 24, and 6 in part | 16 |
| Not found by the other reading | 20 | 6 |

All 36 are corrected, in about 50 places. Typical ones: a client that renews its lease from the rogue server which the job has just disconnected, a secondary name server called not authoritative, a tap that reads an HTTPS status out of encrypted traffic, connector advice that fits one of eight sites and not the others.

The second reading was there to measure the first. The first had found 10 of its 16. Two readings that overlap by that much suggest about 11 more errors of this kind that neither has found, with a range from 0 to 24. Expect the higher end: both were done by agents of one kind, and what one of them passes over the other tends to pass over too. **No network engineer has read these texts yet.** If something is wrong, an [issue](https://github.com/RobVanProd/SignalZero/issues) with the number of the job is enough.

## Limits

The 3D tests use headless Chromium with software WebGL 2. The alternative engines exercise the day shift and the network desk. A narrow viewport or a simulated touch input cannot establish performance on a phone. The simulator has [documented limits](SIMULATION_MODEL.md). A fresh installation can reuse a concept, instrument or fault. The number of calls closed cannot tell you whether somebody can explain the result on an unfamiliar network or pass a certification exam.
