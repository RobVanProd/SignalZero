# Can a learner solve a different problem two days later?

Proposed trial for the expanded training route. **No results have been collected.** Use this to decide which instructions, instruments and explanations need work. Five sampled tickets cannot estimate a Network+ pass rate.

Keep the [original Lesson 1 study](apprenticeship/PLAYTEST.md), [room playtest](QA_AND_NEXT_ITERATION.md) and [exam validation](EXAM_COURSE.md) separate. Each asks a different question and uses different evidence.

## Before anyone plays

Recruit six to ten volunteers who want to learn networking. Include people who have never configured a router. Record prior hands-on experience and whether each person usually uses touch or a keyboard. Agree on the tasks, order, follow-up window and stopping rule before collecting results.

Use a separate browser profile for each person. Record the build, entry route, input method and a random participant code. Use the same profile, origin and build at both visits. Avoid private browsing. Use the ordinary game or `?field=review` for this trial. The original `?playtest` hides the field desk.

Get permission to take notes and say who will see them and when they will be deleted. Collect only the two round CSVs and the [observation sheet](LEARNER_TRIAL.csv). Keep contact details separate. Game saves can contain commands, explanations and personal notes. Leave them with the learner.

## Visit one

1. **Take a baseline.** Open **Field missions → Change review**. Ask the learner to predict two results of each crew proposal. They can choose **Unsure**, approve a plan, amend it or return it. They can inspect the original site records. Give no troubleshooting advice. Before each filing, ask “What reading would change your mind?” Keep the first explanation. The results open after all five submissions.
2. **Keep the first report.** Choose **Download round CSV**. Save the file under the participant code with a visit number. Record help with the controls separately from technical hints. Log unfinished tickets if the learner stops early. An incomplete round has no CSV.
3. **Teach two skills.** Pick two tickets by a rule fixed in advance. For example, rotate domain pairs 1–2, 2–3, 3–4, 4–5 and 5–1 between learners. For each, use **Study** to open the working example, predict one change and read the result. Take the guided order, then try **New solo site**. Ask which setting changed, what it affected and what still worked. Record any demonstration or answer supplied.
4. **Keep the review log intact.** Do not start another review before the return visit. The repeat button always uses the latest filed round. Record time spent learning, visits to other tickets and any additional study. People can take breaks or withdraw at any time.

Reading a report can teach something even on the other three tickets. Count this as exposure. The task difficulty and the number of correct crew proposals can vary across visits. Two rounds are a diagnostic sample.

## Visit two, 48–72 hours after practice

Open **Change review → Same skills, new sites** before revisiting the solutions. Check the five instrument IDs and the new sites. Ask the same questions and keep the first responses. Download the second round CSV. If the learner needs help, record when and what kind. Let them finish with assistance after recording the unaided attempt.

The game marks a repeat delayed when it began at least 24 hours after the previous filing. Record the hours since the end of the teaching session separately. A premature or missed return stays in the roster as such. Never substitute a best result or a zero.

To compare original downloads locally, use Node from the source folder. The files may also be read side by side in a spreadsheet.

```sh
node scripts/review-report.mjs P01-first.csv P01-repeat.csv
```

The script checks for a linked round, the same instrument in each domain and changed sites. It flags early repeats. It cannot identify the learner or verify the exact delay. Use the original CSVs because spreadsheet software may change the format.

## Listen for a reason

Ask for the location of the problem, a reading that distinguishes it from another cause, and how to prove the repair. For a correct proposal, ask why a plausible change would break it. Give one point for each part the learner explains independently.

| Point | What to listen for | Example for an address mask |
|---|---|---|
| Location | Identify the relevant setting and device | “The prefix on the desk is too short.” |
| Evidence | Name a test that distinguishes the cause | “The printer still responds. The desk asks for the remote server’s hardware address on this cable.” |
| Mechanism and proof | Explain the effect and verify a result at the endpoint | “With /26 the remote service falls outside the local range. Retest the page via the gateway and print again.” |

Record the explanation before the report or answer options reveal the result. A correct guess may have no supporting evidence. A returned proposal may come with a good explanation of the risk. Keep both observations.

## What to report

Use one row of the observation sheet per participant, ticket and visit. Keep missing measurements blank. Use **assistance** values of none, controls, technical or demonstration. Use **status** values of completed, stopped, early or absent. Enter 0 or 1 for each explanation point. Use the optional note for a single observed obstacle without personal details.

- Show each participant’s forecasts out of ten, unsure count, releases meeting every requirement out of five and returned tickets. Show the two practiced skills separately. Report how many people returned and how many needed help.
- Pair the first observation with the later one by instrument. Count both improvement and regression. Track learners who filed a working release without explaining why, and learners who explained the problem but could not operate the controls.
- If two learners independently stall at the same control, fix the control and repeat that task. If two make the same mistaken inference after practice, add a worked comparison that separates the two causes. These are proposed revision triggers for this small pilot. Record any changes before the next group.
- Do not sum quiz scores, repairs, forecasts and explanations. A change in this small sample can reflect familiarity with the game. Report the sample and limitations with the observations.

## Check a second setting

Use the [paired console cases](apprenticeship/SERVICE_LESSONS.md#a-facilitators-check-for-transfer) for a separate trial with an unfamiliar network. Then repeat a matching task on a supervised, isolated lab the learner is authorized to use. Change the labels and addressing. Supply the service goal and a known-good comparison. Observe the first measurement, the reason for making a change, the final user test and one service that must stay protected. Keep the lab result separate from self-reported practice and from this trial.
