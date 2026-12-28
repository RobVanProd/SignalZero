# The Network+ course

![The course: twenty-five buildings, one for each exam objective. A window lights for each thing that has been shown twice.](screenshots/course.jpg)

*The picture shows the record of a simulated student after 32 days (`scripts/screenshots.mjs`), not that of a person.*

A course for the CompTIA Network+ exam, N10-009, inside the game. This document says what the course claims, what stands behind the claim today, and how it is going to be tested. How a chapter is written is in [`exam/AUTHORING.md`](exam/AUTHORING.md).

## What we still need to test

Do learners who reach all four practice targets pass the real exam on their first attempt? **There are no learner results yet.** The simulations below check the behavior of the study plan. The [training route pilot](LEARNER_TRIAL.md) separately asks whether a learner can diagnose a changed site days later.

A future exam study should report how many starters reach the targets and how many of those learners pass. Include the time taken and incomplete attempts. An independent review of the course by experienced engineers is still needed.

## What is in it

| | |
|---|---|
| Exam objectives | 25, all of the published list (N10-009, document version 6.0) |
| Points | 416, one for each thing the list names: the smallest unit that is taught, asked about and counted |
| Manual | 25 pages in 165 sections, with 110 drawings |
| Questions for practice | 1,213 written ones, and 310 drills that make a new question every time |
| Questions kept for mock exams | 622, never shown in practice |
| Practicals | 47, with a new problem at every attempt, 7 of them on the game's own consoles |
| Words of the exam | 252 abbreviations, and 445 words that exam questions are written in, all of them asked like flash cards |

The structure follows the published objectives. CompTIA says itself that the examples listed there are not complete and that the exam may contain others. Of the 1,152 free questions we compared, 119 asked for something the list does not name. Every text, question and practical is original. Questions from the real exam are not used, not wanted and not accepted: CompTIA withdraws the certificate of people who learn from them, and a course that contains them measures nothing.

What a screen cannot teach is not in it: how a crimping tool feels, how a crowded rack looks from behind. The pages explain these things and ask about them, because the exam does.

## How it teaches

The owner's finding of 27 October 2026 was that the game throws people into broken networks before teaching the ideas needed to fix them, and that an incident can be won by copying commands. The course answers to that.

1. **The idea first.** A page explains one idea at a time in a case from the city, says why it is so, and only then names the term. Questions come afterwards.
2. **Then test yourself.** Reading feels like knowing. A window lights only after two right answers at least 20 hours apart, and "I guessed" counts as wrong. Of the ten common study techniques that Dunlosky and others compared in 2013 ([doi:10.1177/1529100612453266](https://doi.org/10.1177/1529100612453266)), testing oneself and spreading it over days are the two they rate as highly useful.
3. **The point comes back, the question does not.** A point is asked about again after 1, 3, 7, 16 and 35 days, each time with another question where there is one. Someone who remembers the question instead of the subject gets no credit for it.
4. **Every wrong answer has its reason.** Not just "wrong", but what you would have to believe to choose it, and why it is not so.
5. **Hands on.** At the top of each objective in the manual, open **Try a change on a working network**. Predict what a change will break, follow the trace and repair the copy. Compare your reasoning, then open the related field job or return to the page. The example is unscored. Practicals give you a plan to fill in, a port to configure, evidence to sort. The [training branch](CURRICULUM.md) links the practice consoles, field desk, 70 incidents and Night Shift challenges to the corresponding course pages. Course credit still depends on the course tests.
6. **Then a mock exam, as on exam day.** 90 questions in 90 minutes, practical ones first, in the published weights of the five domains, without a score or explanations until the end.

On the record, **Start reading** opens one section at a time. Use **Whole page** for a reference view. This choice lasts for the course session. Opening **Manual** directly starts in the reference view unless you have already selected a mode. Each of the 165 technical sections offers a quick question drawn from ordinary practice and an exercise using a study point from the section. Each of the 25 vocabulary lists has a check on its own terms. The answer and explanation are available with the book open. An open-book answer awards no credit. Seeing the question on screen marks it as familiar for later practice and mock exams. A question below the fold stays unseen until it comes into view. Opening the last section alone does not mark a page as read. On narrow screens, **Find in manual** opens the search and contents. **Whole page** restores the reference view.

Every page says what its abbreviations stand for. Select one at its first use in a section, and the words appear behind it. A closed list at the end of the page has all of them. Questions do not help this way: the exam uses the letters without spelling them out.

On the record, choose **Take a Night Shift ticket** to try a new repair. The five-ticket target counts tickets closed without hints. Opening or abandoning one adds no credit. Use the same browser profile for practice and the course. Browsers without WebGL use the network desk for the same ticket and verification tests.

The course remembers when a written prompt comes into view, even in an ungraded check. Practice favors a different question when possible. A recently seen prompt cannot count as new on a mock exam, even if the paper was paused before the check. A question lower on a page you have yet to scroll to is still new.

After marking, **Try it on the field desk** links review topics to the [field instruments](FIELD_MISSIONS.md) that use them. **Back to course** keeps the report open. After closing an order from the field board, **Try three questions** draws related questions from the regular practice bank. Course marks and the field record remain separate. The mock exam has no field links while the clock runs.

## Which practical attempt counts?

Choose **Check my work** to record the first result for those numbers. **Keep working** lets you correct a console setup and check it again. That follow-up shows the current state while the original score stays on the record. **Show me** demonstrates a solution. The best score shown on each practical counts unaided attempts only.

Choose **New numbers** for a new attempt. The receipt shows when the next pass can count. Further practice cannot erase the first attempt, best unaided score or pair of spaced passes when the record reaches 12 attempts. Previous saves retain the evidence still present in them. A result discarded by an older version cannot be reconstructed.

## The bar

The record card says "You meet the bar" when all four are true. The numbers are `RULES` in `src/game/exam.js`. They are a judgement: CompTIA does not publish how answers turn into the 720 of 900 points that pass, so nobody outside can calculate them.

| Condition | Why |
|---|---|
| 95 % of the 416 points held, and at least 90 % of every objective. Held means correct twice at least 20 hours apart, with the most recent check correct and within the last 45 days | A gap must not hide behind a good average |
| Every practical passed twice, at least 20 hours apart, without help, with at least 90 % | Once can be luck, or the memory of an hour ago |
| Two full mock exams in a row with at least 85 %, no domain below 75 %, and two thirds of the questions new. New: never shown, or not for 60 days | One good result happens. The exam must measure knowledge, not recognition |
| Five Night Shift tickets closed without a hint | Networks and faults nobody has explained before |

The course uses a 20-hour gap so a learner can start a little earlier the following day. The field desk, console lessons and Night Shift track independent follow-ups separately, with a 24-hour gap.

The plan ("Next" on the record card) always names one thing to do. From 15 waiting questions on, they come before anything new. Mock exams come a week apart, the one after a good one after three days. Once the last one is a week old, or if there has been none, a full mock exam comes before the waiting questions, however many there are: someone who never gets to the end of them must still find out where they stand.

## What a computer can say about this

Two scripts put made-up students through the course. They show whether the rules hang together. They say nothing about people, because a student who behaves as we programmed them can only confirm what we believed.

**Can one get there by guessing?** `node scripts/exam-odds.mjs`: students who truly know a share of the points and guess the rest take our mock exams. "Informed" guessers can always rule out one wrong option first.

| Truly knows | Average score | Passes one | Two in a row within six |
|---|---|---|---|
| 70 % | 73 % | 0 % | 0 % |
| 80 % | 80 % | 6 % | 2 % |
| 85 % | 84 % | 27 % | 29 % |
| 90 % | 87 % | 65 % | 84 % |
| 95 % | 92 % | 94 % | 100 % |

(Informed guessers, 200 mock exams with 1,000 students each. Blind ones do worse: two in a row at 85 % in 12 of 100 cases, at 90 % in 74.) So the mock exams stop anyone who knows less than 80 %. They let through three in ten of those who know 85 %. The other conditions have to do the rest.

**Does the plan lead anywhere, and how long does it take?** `node scripts/exam-learner.mjs`: a simulated student whose memory follows FSRS-5 with its published default parameters does each day what the course suggests. Reading speed, how much sticks from a page and how well knowledge carries over to a new question are our estimates.

Eight students of each kind; all 32 got there. Computed again on 28 December 2026, after 167 questions had been added. Little changed: only the fastest of the slow students need longer than before, 7 days more at an hour a day and 17 at half an hour.

| Student | A day | At the bar after | Work | Answers | Full mock exams | Expected on unseen questions 1 / 14 / 30 days later, without any study |
|---|---|---|---|---|---|---|
| quick to learn | 60 min | 52 to 62 days | 59 to 67 h | 2,500 to 2,800 | 2 to 3 | 88 to 89 / 85 to 86 / 81 to 83 % |
| quick to learn | 30 min | 107 to 120 days | 67 to 75 h | 3,000 to 3,500 | 2 to 3 | 88 to 89 / 86 / 84 % |
| slow | 60 min | 100 to 157 days | 110 to 155 h | 4,200 to 6,200 | 2 to 11 | 81 to 82 / 75 to 78 / 70 to 74 % |
| slow | 30 min | 213 to 271 days | 138 to 175 h | 5,700 to 7,500 | 3 to 11 | 82 to 83 / 77 to 79 / 74 to 76 % |

Three things came out that are worth knowing before one trusts the bar.

- **It lets people through who are not safe.** The slow student meets it with 81 to 83 % expected on questions they have never seen. The two mock exams that let them through are 3 to 12 points above that, 7 on average, because they have seen some of the questions, and because two good days in a row are partly luck. Nobody can say how far 81 % is from passing. The figure itself is mostly our assumption: we let this student carry only 85 of 100 known points over to a new question, so with a perfect memory it would still be 85 %. Whether people are like that is a question for step 1.
- **It goes stale.** Without repetition the expected score falls by several points within two weeks. The record card therefore says: book the exam for one of the next few days, and keep answering until then.
- **The first version of the plan did not work.** It repeated every question until it stuck, which took over 150 hours or ended with no unseen questions left. The second one had a dead end for slow learners, which only showed with the complete question bank. Both are tests now (`tests/unit/exam-plan.test.js`).

## How the content was made, and what its checks are worth

Pages, questions and practicals were written by AI agents and read a second time by other agents of the same kind, who had not written them. The same kind means: they may share blind spots. This is why step 0 below needs people.

**The second reader answers first and looks at the key afterwards**, questions, drills and practicals alike, then settles every difference with a primary source: RFCs, IEEE summaries, vendor documents. Then they check the statements that would hurt most if they were wrong, whether the page teaches what the questions ask, and whether an answer gives itself away.

| The second readers of the 25 chapters | |
|---|---|
| Answered before looking at the key | 4,496 answers. 4,491 matched the key on the first try, the other five were slips of the reader |
| Corrected afterwards | 543 places: 118 misleading, 86 asked about but not taught, 85 false, 80 unclear, 51 with a second option one could defend, 46 where the answer gave itself away, 19 taught but never asked about, 1 wrong key, 57 others |

One more reader went through all 25 pages in the order in which they are learned. They still found 27 places, most of them words used before they were explained, some up to sixteen chapters early.

**Agreement is not proof.** In chapter 1.7 the second reader agreed with the key in all 223 answers, and one key was still wrong: both had made the same mistake about a PC that calls a 169.254 address. A second key had been right once and is no longer true for today's browsers. Both were found by the reading afterwards, not by the comparison. Most of what was wrong stood in explanations, where no comparison looks.

What a machine checks in every test run: that every point is taught, asked about in practice and in at least one question kept for mock exams; that every one of 400 variants of each drill has one right answer and three different wrong ones; that every practical can be solved and is not solved from the start; that console practicals are solved by the commands we say solve them; that the right option is not the longest one, nor always in the same place; that no text is cut off, hidden or printed as "undefined". `python3 scripts/ipv4-check.py` works out all IPv4 questions a second time without the game's code; to show that it would notice, `--break` falsifies every key first, and it catches all of them.

What no machine here can check is whether a sentence is true.

## What questions by others found

Pages and questions came from the same hands, so they cannot show what is missing. Four agents therefore collected 1,152 free practice questions for N10-009 from 17 other publishers, among them CompTIA itself, Professor Messer, Wiley (Sybex), Pearson, Crucial Exams, ITU Online and Proftia. For each one they asked: does our page give the answer? None of these questions is in this repository. 119 ask for something the published objectives do not name, 38 were faulty. That leaves 995.

| Domain | Questions | The page answers it | The page, and one step of thinking | Together | Not on the page |
|---|---|---|---|---|---|
| 1 Concepts | 396 | 239 | 111 | 88 % | 46 |
| 2 Implementation | 173 | 134 | 23 | 91 % | 16 |
| 3 and 4 Operations, Security | 300 | 247 | 41 | 96 % | 12 |
| 5 Troubleshooting | 126 | 88 | 30 | 94 % | 8 |
| All | 995 | 708 (71 %) | 205 | 92 % | 82 |

What was missing came down to 72 gaps, most of them terms that no page explained. They were closed afterwards, except for two terms that the objectives do not name (switch stacks, split horizon). That brought 222 new questions. Second readers answered all 309 new or changed ones before looking at the key, agreed with every key, and then still corrected 90 places; of 66 that had to change once more, all agreed again, and another 30 places were corrected. **So the table describes the course before the repair:** whoever closes gaps with a set of questions can no longer test with it. That took a second set, see below, and it is what step 1 of the test is for, with a publisher nobody here has looked at.

What the figures are worth: the judge was an agent of the same kind as the authors, and it knew the answers. The largest sets weigh most, and they differ: in the sense of "together", the pages carried 83 % of the questions in the two Wiley books, and 97 % of all others in domain 1. Proftia's set, a quarter of all questions, is the simplest one. One publisher calls its questions "real" on one page and "original" on another; its 55 questions are in the count.

### The second set: written down before its first question was read

25 December 2026, 13:08 UTC. The first set is used up: the course was changed to fit it. This is the plan for a second one. It stands in the history of this file before the result does.

**What is measured.** The pages as published in version 0.4.0 (commit `4e8b8e2`), frozen as text. Nothing in the course changes until the result stands.

**With what.** Free practice questions for N10-009 by publishers that were not used before. Whole sets, in their order, every question. Sets for the older N10-008 do not count, and nothing that offers "real" exam questions is opened. Five publishers are not looked at either, so that step 1 below still has a test that nobody here has seen: Dion Training, Boson, MeasureUp, Pocket Prep and CompTIA's CertMaster Practice.

**How.** Some agents collect. They do not see the course, and for every question they write down what one has to know to pick the right option and to reject the most tempting wrong one, whether the published objectives name it (in doubt: yes), and whether the question is faulty. In the first round the judge decided the last two after having looked for the answer in our pages, which is the wrong order. Then two judges search the pages, each alone, and copy the passage that gives the answer; a script checks that it is there word for word. Another reader tries to show that the passage does not settle the question, and has the last word. None of them is told what result is hoped for.

**What counts as what.** Counted are the questions that the objectives cover and that are not faulty.

- *Passed*, if the lower end of the 95 % interval for "the page, if need be with one step of thinking" lies above 92 %. That was the value of the first set before the repair.
- *Failed*, if the share itself is 92 % or less. Then closing the gaps has fitted the course to the first set and to nothing else.
- *Open*, in between, or with fewer than 100 questions.
- *A fault*, whatever the share: every place where our page or key leads to the wrong option of a question that is right.

Expected are 95 % or more together, and 80 % or more from the page directly. Two more things are measured without a mark, because nobody knows what is normal. How many of the questions could the pages of before the repair already answer? And how many ask for something that our page says, but that none of our questions ever asks? Whoever only answers our questions would never have been tested on that.

### The second set: what came out

28 December 2026. 1,016 questions by 13 publishers: AMAADOR Academy, Ascert, Blackbat, CertSafari, Enterprise Techie, it-learn.io, IT Practice Exams, IT Support Group, rlwilliamson.dev, SMEnode Labs, StudyPDF, TechExam.Pro and Valley 4 Techs. Six are faulty and none asks for anything off the list, so 1,010 count.

| Domain | Questions | The page answers it | The page, and one step of thinking | Together | Not on the page | The page leads elsewhere |
|---|---|---|---|---|---|---|
| 1 Concepts | 314 | 226 | 76 | 96 % | 9 | 3 |
| 2 Implementation | 166 | 128 | 26 | 93 % | 12 | 0 |
| 3 and 4 Operations, Security | 304 | 242 | 48 | 95 % | 12 | 2 |
| 5 Troubleshooting | 226 | 169 | 41 | 93 % | 16 | 0 |
| All | 1,010 | 765 (75.7 %) | 191 | 94.7 % | 49 | 5 |

**By the rule above this is passed:** the interval goes from 93.1 to 95.9 %, and the mark was 92. **Both expectations were missed:** 94.7 % together instead of 95, and 75.7 % from the page directly instead of 80.

The rule is also kinder than it should be. It takes 1,010 questions as independent, and questions by one publisher are not.

- If whole publishers are drawn instead of single questions, the interval goes from 90.4 to 99.1 %. That does not lie above 92 %.
- The pages answer all 250 questions of TechExam.Pro. Without them it is 92.9 % of 760, with an interval from 90.8 to 94.5 %. By the same rule that would be *open*.
- Publishers differ more than domains do. Nine of the 13 are at 95 % or more. rlwilliamson.dev, which often asks for the reason behind a thing, is at 89.4 % of 339 questions. Valley 4 Techs, with open questions about first ideas, is at 71.9 % of 32.

**Five faults, in four places.** Here a careful reader of our pages picks a wrong option:

- *What does a cable category promise?* Our page says "speed and length". It is a tested bandwidth in megahertz. Speed and length follow from it together with the Ethernet standard.
- *How many hops from leaf to leaf?* (two questions) Our list of words counts every switch in a fabric. Leaf, spine, leaf then makes three. Usually it is called two.
- *Which field is an inventory missing most often when something breaks?* Our page stresses the serial number, the question the owner. That is a matter of opinion, and theirs is at least as good.
- *Which device decides in 802.1X whether the port lets anything through?* Our page says that the switch does not decide and the authentication server does. That is right about the person signing in (RFC 3748, section 2.3). The port itself is controlled by the switch, and our page should say both.

**What was missing.** In the first set most gaps were terms that no page explained. Here that is about a third of the 54, such as the smart jack (three questions), the two types of hypervisor or spear phishing. The others ask what happens and why: TCP slows down after a loss, an average hides short peaks, entries in a MAC address table expire (three questions each), a static route with a distance of 255 is never used.

**Did closing the gaps of the first set help with these questions? Next to nothing.** The pages of before that repair could already answer 94.2 % of the second set (two readers judged a random sample of 240 questions against the old text; the interval goes from 91.0 to 96.3 %). After the repair it is 94.7 %. Among the 240 there are four that only the new pages answer and three that only the old ones did. The 72 closed gaps were what one group of publishers had asked, and others ask other things. The same has to be expected of the 54 found here.

**What do our own questions never ask?** Of the 956 questions that the pages answer, our own questions ask for the same knowledge in 872 (91 %). In 65 it is only touched in an explanation, and in 19 (2 %) nowhere: what a CNAME excludes, what a larger buffer does on a full link, why one distant client slows down a whole wireless cell. Whoever only practices would not have been tested on those. The lists of terms and abbreviations do not count here, although they can be asked as well. None of our answers was contradicted. Four explanations were: one is false (after an expired lease a Windows PC has an address from 169.254, not none), and three are true in their case but said as if they held always.

What the figures are worth: as in the first round the judges are agents of the same kind as the authors. The two who judged alone agreed in 99.1 % of all cases on whether the page answers a question. That shows that they read alike, not that they are right. Some of the free sets look machine-written too. About twenty groups of questions ask the same thing twice or more. And a page that answers a question is not yet a person who does.

### What became of the gaps

The pages were changed only after this result stood, on the same day. The five faults and the four explanations are corrected, and so is every other place that said the same. What the 49 questions needed is on the pages now, and our own questions ask for the 19 things that they had never asked. That took 117 new questions for practice and 50 for mock exams.

Closing the gaps of the first set had done next to nothing for the second. So four agents who were not allowed to open the course also wrote down what an examiner could ask at each point of the list beyond its definition: what happens, why, and what people wrongly believe instead. That made 497 statements, 279 of them checked at a source and 218 from the writers' own knowledge. The pages of before say 333 of them directly and 111 more with one step of thinking, together 89.3 %. A second reader judged every fifth and agreed in all 98 cases on whether a statement is covered. The 53 that were missing are on the pages now. No rule was fixed for this number in advance, and it is no third test: the statements, the course and the judgments all come from agents of the same kind.

Everything new was read more than once. A second reader answered 215 new questions before seeing the key, and all 215 answers agree with it; 108 places were corrected on the way. Others then read what that reader had changed: 285 statements, 12 of them false or too strong. Three more answered all 186 new or changed questions in their final form, and all 202 answers agree (the drills come twice). That is worth less than it looks. The list printed the names of the questions, and some names gave the answer away. Since then the list carries numbers. The 120 questions that changed after this round were answered that way, and 147 of 147 answers agree. The last 24 of them were answered twice more: 68 of 68. Another reader checked the 423 sentences of these late changes and found 11 that were wrong, too general or easy to misread. One was a false explanation.

Thirteen pairs of questions turned out to ask the same thing in the same case. Eleven mock exam questions were replaced for it.

One fault stays. The length of an option says something about it: the longest option is the right one in only 13 % of the mock exam questions that have one, and by chance it would be 25 %. Somebody who knows nothing, but never picks the longest, is right in 28 % instead of 25 %. The course checker now reports this for each chapter.

The price is length. Besides its tables the manual has 11 % more words, and 24 of the 25 pages are now longer than the 1,300 words that our guide allows for one sitting. Before, it was 21.

With this the second set is used up as well. How the present pages would do with questions by yet other publishers is not known.

### Our own questions, attacked

The same agents turned on our own questions.

- **Answers without the question.** An agent that knows the subject saw only the options of 200 questions and picked the right one in 162. In 74 cases that was knowledge: the other three were false whatever was asked. In 93 it went by the look and was right in 73. A person without knowledge would do worse; how much worse nobody has measured. The questions that gave most away were rewritten.
- **Twins.** In a quarter of all simulated first mock exams two questions asked the same thing, and a first mock exam held 12 on average that practice had already asked in other words. 51 questions were replaced, after which it was 7. In 63 pairs the same idea appears in another case, on purpose.

## The language of the exam

Someone can know a thing and still not recognize it in an exam question. So the free questions and sample chapters of 19 publishers, about 156,000 words, were also read for their language. 332 words come up in them again and again around the technical terms: *mitigate*, *cost-effective*, *end user*, *intermittent*, *with the least administrative effort*. They are listed in [`docs/exam/exam-language.txt`](exam/exam-language.txt), single words without any sentence they came from. `node scripts/exam-words.mjs` counts how many of the 622 questions kept for mock exams print each of them. The reasons that one reads after answering do not count.

| | Before | Since 25 December 2026 |
|---|---|---|
| Words of the 332 that no mock exam question used | 99 | 0 |
| Words that fewer than four of them used | 209 | 64 |
| Questions that ask "Which of the following" | 48 % | 95 % |
| Questions that name a role or an organization | 62 % | 76 % |
| Length of a question, median | 29 words | 33 words |

For comparison: 86 % of Professor Messer's free questions ask "Which of the following".

58 of the 99 stood nowhere in the course, neither on a page nor in a question: *network administrator*, *mitigate*, *intermittent*, *unauthorized*. Someone who had mastered it would have met them for the first time on exam day. Three things changed:

- **Every page ends with the words of the exam** for what it has just explained in plain ones, 384 terms in all. First the idea, then its name: the order of the course stays as it was.
- **A general list, *How the exam asks***, explains the words that decide a question (FIRST, BEST, MOST likely) and 54 others around them. Both lists can be asked like the abbreviations.
- **The questions kept for mock exams speak that language.** Pages and practice questions keep their plain sentences, with the term of the trade for the thing itself. A test reports every term that no mock exam question prints.

A reworded question can break without anybody noticing. Readers of the same kind as above therefore answered the changed questions, drills and practicals before they saw the key: 2,162 answers, and 2,162 agree with it. Reading everything again afterwards, they still proposed 660 corrections, all of them made: 539 to the wording, 68 to the pages, 41 to facts, 11 where a second option could be defended, and 1 where the answer gave itself away. Some repair what the rewording had broken. Others are slips that all earlier readers had passed over, such as a rule in the switch practical that was broken in every single task, or MAC addresses that no network card can have.

This says what free questions by others sound like. The course has been fitted to them, so they cannot measure it any more, and nobody here has seen the exam itself. Whether the words help on exam day is part of what step 1 below measures.

## The test

Proposed on 25 December 2026. Change the thresholds before the first person takes part, not after.

**Step 0. Does a mock exam measure what it should?** One afternoon, six people: three who hold Network+ or have worked as network engineers for years, three who have never dealt with networks. Each takes one full mock exam in a fresh browser (`Mock exam`), without opening the course. Afterwards the engineers go through what they got wrong and say where they would defend their answer.

| | Passed if | If not |
|---|---|---|
| Order | every engineer scores higher than every novice. By chance that happens once in 20 times | the mock exam measures something else. Stop |
| Level | every engineer reaches 70 % | the mock exam is harder than the job, or strange. Look at what they missed before anything else |
| Keys | an engineer can defend their answer in at most 3 of the 270 questions | the chapters need a reading by people before anybody learns from them |
| Time | every engineer hands in before the clock ends | our mock exams ask for more than the real one does in the same 90 minutes. Fewer or shorter practicals |

The time is a guess so far. The questions of a mock exam have about 50 words each and its five practicals about 1,600 together. At reading speeds and pauses that we assumed, it takes a quick reader 40 minutes and a slow one 75 to 80. Nobody has been timed. The report says how long practicals and questions took.

Even without a single defended answer, 270 questions only show that at most 1.1 % of all are wrong (95 % confidence): up to 23 of 2,145.

One engineer and 90 minutes are enough to fail the last three. **This is the smallest next step, and it needs no preparation.**

*Added on 25 December 2026, before anyone has taken part; no threshold has changed.* The report of a mock exam has a button `Save as a file`. The file holds each question with the answer given, the key, the reason and the seconds spent. It contains no name and nothing about the computer, and it is sent nowhere. It says how much of the course had been opened in that browser before the clock started, so that a browser that was not fresh shows. `node scripts/exam-step0.mjs <roster.json> --missed E1` prints what the engineer `E1` got wrong, as the sheet to go through with them. Without `--missed` the script says which of the four conditions passed, failed or are still open. How the roster looks stands at the top of the script.

**Step 1. Does it carry over to questions we did not write?** Ten people who reached the bar take a complete practice test by a publisher who has nothing to do with this project, once, on the clock, never seen before. Which test, and its pass mark, is written down here before the first of them begins. Passed if at least 8 of 10 reach that pass mark. If the course gets nine of ten people there, this step succeeds with a probability of 93 %; if only six of ten, with 17 %.

**Step 2. The exam.** Twenty people who reached the bar, had not taken the exam before and were going to take it anyway do so within 14 days. At least ten of them have worked with networks for less than a year. Passed if at least 18 of 20 pass on the first attempt. The third failure ends the step.

- 18 of 20 show that at least 72 % of such people pass (95 % confidence, one-sided). They do not show 90 %. That would take 29 of 29, or 45 of 46.
- If the true rate is 95 %, this step succeeds with 92 %; at 90 % with 68 %; at 80 % with 21 %; at 70 % with 4 %. So a course that is really good can fail here, one that is not good hardly passes.

Who takes part is written down when they start the course, not when they reach the bar. All of them are reported: how many started, how many reached the bar, after how many hours, and what they knew before. Someone who reaches the bar and does not take the exam within the 14 days is replaced and counted; with more than four of them the step is void.

**Decision rule.** Steps are taken in this order, and none begins before the one before it is passed. If step 1 or 2 fails, the course is changed and tested with new people. After an exam, CompTIA's score report shows [in which areas a candidate needs to improve](https://comptia.org/testing/testing-options/after-your-exam): these are the chapters to look at first. The bar may be raised after a failure. It is not lowered after a success.

**What may be said, and when.**

| After | The game may say |
|---|---|
| today | Nobody has yet compared this bar with real exam results |
| step 1 | *n* of 10 people who reached the bar passed a practice test by someone else on the first try |
| step 2, whatever its result | *n* of 20 people who reached the bar passed the exam on the first attempt |

Never: that somebody will pass.

**While this is open,** the course stays out of the playtests of the campaign and of Lesson 1: links for participants carry `?playtest`, which hides it. Those tests ask what the game itself teaches ([`QA_AND_NEXT_ITERATION.md`](QA_AND_NEXT_ITERATION.md), [`apprenticeship/PLAYTEST.md`](apprenticeship/PLAYTEST.md)).

## When the exam changes

N10-009 started on 20 June 2024. CompTIA gives 2027 as the estimated year in which it retires, and no date.

Its successor is under way. On 25 December 2026 CompTIA had a draft of the objectives for Network+ V10, exam N10-010, [on its site](https://www.comptia.org/en-us/resources/comptia-exam-objectives-under-development/) (document version 1.2). It has the same five domains with other weights (20, 19, 21, 17 and 23 %), the same pass mark, and an objective of its own on the use of AI. Not in this course are, among other things, AI, privileged access management, ways of dealing with risk, GraphQL, SOAP and MLAG. When V10 starts, CompTIA does not say; the dates to be found are guesses by others. Nothing here was built for it: it is a draft, and content stands still until the tests above are done. Whoever starts now should look on CompTIA's page which of the two can be booked before planning a date.

When a new version is published: compare its objectives with `src/exam/syllabus.js`, change the points, and `node scripts/exam-lint.mjs` lists every point that is not taught, not asked about or no longer asked for. What players hold is stored by point, so it survives where the point does.

## If something is wrong

A question shows its number once it is answered. Send the number and what is wrong to the [issues of this repository](https://github.com/RobVanProd/SignalZero/issues). `node scripts/exam-view.mjs question 1.4/x-udp` shows a written question again, `question gen/fit --seed 2871634001` a drill with the same numbers. A question whose key is wrong is corrected or removed at once. A question that two people read differently is wrong too.
