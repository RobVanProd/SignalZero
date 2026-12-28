# Writing for the exam course

The exam course teaches the whole of CompTIA Network+ N10-009: 25 objectives, cut into the points listed in `src/exam/syllabus.js`. Each objective is a chapter: a page to read, questions to practice with, questions kept back for mock exams, and practicals. (The code and this guide call a mock exam a *paper*, for short; the player never reads that word.) This guide says how a chapter is built and how it should sound. `src/exam/content/o14.js` (chapter 1.4) is the model for a page and its practice, `src/exam/content/o33.js` (3.3) for the language of questions kept for papers and for the word list; when this guide and those files seem to disagree, follow the files and tell us.

The course is unofficial. It is not affiliated with or endorsed by CompTIA, and it never says that someone will pass.

## Who reads it

Someone who wants to work with networks and has perhaps nine months of help-desk practice, or none. Bright, busy, not a native reader of standards documents. They may read a page on a phone. They have usually played some incidents of the game, so they know the city of Halden, its clinic and its machines.

Feedback from the owner of the game shapes everything here: it used to throw people into broken networks before teaching the ideas needed to fix them, and one could win by copying commands without understanding. So a chapter teaches the idea first, from cause to effect, and then makes people think: predict, decide, explain, choose. Knowing a term is the start, not the goal. The goal is that someone who holds a chapter can do the thing at work, and therefore answers the exam's question about it.

## Files

For objective 2.3 you write three files and nothing else:

| File | Holds |
|---|---|
| `src/exam/content/o23.js` | `export default { id: '2.3', terms, manual, items, drills }` |
| `src/exam/practicals/p23.js` | `export default [ practical, … ]` |
| `src/exam/figures/f23.js` | `export default { 'figure-name': args => svg(…) }` |

They are plain ES modules without dependencies. They may import from `src/exam/facts.js` (tables several chapters share: ports, Wi-Fi standards, copper, 802.3 names, PoE, administrative distance, classes, channels, voice limits), `src/exam/figures/kit.js`, `src/exam/lab.js`, `src/exam/rng.js`, `src/exam/ipv4-drills.js` and `src/engine/ipv4.js`. If a fact is in `facts.js`, build your table from it instead of typing it again, so that two chapters cannot disagree. If something there is wrong or missing, say so in your report; do not edit it.

Practicals, figures and drills have names that are unique in the whole course (a drill with `each`: name and part together). The bank refuses a drill that exists twice. Start figure names with their topic (`wifi-channels`, `stp-election`).

## Checking

```
node scripts/exam-lint.mjs 2.3                          # must end with "ok"
node scripts/exam-view.mjs manual 2.3 --out DIR         # pictures of the page, one per screen height
node scripts/exam-view.mjs figure wifi-channels --out DIR
node scripts/exam-view.mjs question 2.3/some-id --out DIR
node scripts/exam-view.mjs practical wifi-survey --out DIR     # as given and solved; add --seed 7, --phone
```

The lint knows the rules that can be computed. Look at every figure and every practical with your own eyes as well (open the PNG): the lint cannot see that a drawing is confusing. It also cannot see that a statement is false. That is your job, and later a second reader's.

## The manual page

```js
manual: [
  { id: 'channels', title: 'Channels that do not touch', on: ['overlap', 'g24'], body: [ block, block, … ] },
]
```

Four to seven sections, together 600 to 1,300 words plus tables: ten to fifteen minutes. `on` names the points the section teaches (`overlap` means `2.3.overlap`). Every point of the objective must be taught somewhere. "Taught" means: what it is, what it is for, how one recognizes it or chooses it, and what it gets confused with. A list of definitions is not teaching.

Blocks:

| Block | Use |
|---|---|
| `'A paragraph.'` | One thought, two to four sentences. |
| `{ h: 'Small heading' }` | Rarely needed inside a section. |
| `{ ul: ['…'] }`, `{ ol: ['…'] }` | Real lists. Steps are `ol`. |
| `{ table: { title, cols: […], rows: [[…]], cover: 1, mono: [1], note } }` | Things to compare or to know by heart. `cover: 1` offers to hide column 1 for self-testing. At most four columns; it must be readable on a phone. |
| `{ term: 'text with {{the part that matters}}', title: 'ACCESS-SW', note: 'What to see in it.' }` | Console output. It must look exactly as the device prints it, spacing included. If the simulator can print it, print it with the simulator and copy that. |
| `{ fig: 'name', args: {…}, cap: 'What to notice.' }` | A drawing. |
| `{ ask: 'A question to think about.', a: 'The answer, with the reason.' }` | At least one per page, better two. It asks for a prediction or a decision, not for a definition. |
| `{ trap: '…' }` | Where people go wrong on the exam: near-identical terms, a value that differs between the exam's list and practice, a word that changes the question. |
| `{ rule: '…' }` | The sentence to remember. One or two per page. |
| `{ game: 'M06', text: 'What that incident shows about this.' }` | Link to an incident (`M01` to `M12`, `L01` for the lesson "Next hop", `shift` for the Night Shift). Only where it truly fits. |

Inline: `**bold**` for a term where it is explained, `` `code` `` for what one types or reads on a device, `[[1.5]]` or `[[1.5|the page on cables]]` to point to another chapter, `[[M06]]` to an incident. Do not nest them: `**` around machine text prints the signs. The choices of `pick` and the right sides of `match` are browser lists and take plain text only.

Begin with something concrete: a situation, a question, a piece of evidence. Say what goes wrong without the thing, then what the thing does about it. Give the exam's own word for everything, in bold, with the everyday or older word next to it once: "**on-path attack** (formerly man-in-the-middle)".

## The words of the exam

An exam is written in the language of the trade. Someone who has learned a thing under its everyday name only does not recognize it there. In December 2026 we compared our questions with free ones of 19 publishers and found that the course explained the ideas and hid the words: of 332 working words of such questions (`docs/exam/exam-language.txt`), 99 occurred in none of our 572 questions kept for papers, among them "network administrator", "unauthorized", "credentials", "mitigate" and "physical layer", and 209 in fewer than four. So the words are now part of the course. `node scripts/exam-words.mjs 2.3` shows which of them a chapter uses, and which the course as a whole still neglects.

```js
terms: [
  ['fault tolerance', 'one part can fail, and the service goes on'],
  ['production environment', 'the systems people work with every day, as opposed to test systems'],
]
```

`terms` becomes the last section of the page, "In the words of the exam", and part of the word list. Every chapter has it; without it the lint fails. Ten to sixteen entries: words and phrases an exam question about this objective would use and that the page does not explain in bold. The term as the exam writes it, at most 44 characters, an abbreviation in parentheses: `electromagnetic interference (EMI)`. The meaning in plain words, at most 110 characters, without a capital at the beginning. Each term has to come up in at least one practice question and to be printed in at least one question kept for papers, in the question, the evidence or an option; the lint counts. Nobody else lists the same term: `grep -n "\['" src/exam/content/*.js` shows what is taken. The general language of exam questions ("cost-effective", "is unable to", "Which of the following should the technician do NEXT?") is in `src/exam/asks.js` and needs no entry here.

## Questions

```js
{ id: 'cochannel', on: ['overlap', 'g24'], lv: 2, q: '…?', a: 'The right one', x: [['wrong', 'why it is wrong here'], ['…', '…'], ['…', '…']], why: '…' }
{ id: 'x-roam', exam: 1, … }                                   // kept for mock papers; ids start with x-
{ …, q: '… (Choose two.)', a: ['one', 'two'], x: [ three or more ] }
{ …, order: ['first', 'second', 'third'] }                      // 3 to 8 steps with exactly one sensible order
{ …, match: [['left', 'right'], …], extra: ['a right side nobody needs'] }
{ …, type: ['show ip route', 'sh ip route'], hint: 'a command' }   // typed answer; list every form that is right, see below
{ …, show: block }                                              // evidence above the options: term, table, fig …
{ …, see: 'channels' }                                          // the section that explains it
```

Typed answers are forgiving about form, not about content. Capitals, repeated spaces, a dot at the end and the space in `7 in` never decide, so do not list such variants. A number may be written `1,433`, `1 433` or `57,2`, and the unit named in `hint` (`watts`, `minutes`, `ms`, `percent`, `links`) may stand behind it. Everything else that is right must be in the list. Fields of a practical follow the same rules; the forms of numbers count there with `type: 'number'`.

After a wrong answer the course offers "Look it up". Without `see` it takes, among the sections that name one of the question's points, the one that shares most words with the question and its explanation. That is right about nine times in ten, so where several sections name the point, give `see`.

Per objective: at least 24 for practice, plus the number kept for papers that the lint asks for (8 in domain 1, 13 in 2, 10 in 3, 12 in 4, 13 in 5). Each point needs at least two practice questions and one kept back. A question may cover up to three points, but only those that one really must know to answer it: a right answer counts as evidence for each.

`lv` 1 is recall, 2 is applying it to a case, 3 is weighing evidence or choosing between two things that would both work somewhat. "Given a scenario" objectives need at least 60 % of level 2 and 3, the others 40 %.

What makes a good question:

- One idea, one situation, one question. The question can be answered before reading the options.
- Exactly one option is right, and you could defend it to an experienced engineer. If the other options are possible too, the question must contain the fact that rules them out, or ask for MOST likely, BEST or FIRST and make the difference clear.
- Wrong options are what someone with a real misunderstanding would choose: the neighboring term, the right device for another problem, the step that comes later. Never jokes, never invented words, never "all of the above".
- The reason next to a wrong option says why it is wrong **here**, and if possible when it would be right. That is where most learning happens, so do not write "incorrect" or repeat the question.
- `why` explains the right answer from its cause, in one or two sentences. It does not start with "Because" and does not repeat the option.
- The right option does not echo the story. If only one option mentions the printer from the question, it gives itself away to someone who understands nothing.
- The right option is not longer, more careful or more precise than the others. The lint counts this. Nor is it always the short one: on 28 December 2026 the longest option was right in only 11 % of the questions kept for papers, so striking it out helped. Options have the same grammatical form and similar length.
- Numbers as options: pick values that come from real mistakes.
- Do not test spelling, standards dates or vendor trivia.

Practice questions use plain sentences and Halden's machines, but the word of the trade for the thing itself: backup, not copy; query, not question; interference, not disturbance; NIC or network adapter beside network card.

Questions kept for papers are written in the exam's language, sentence by sentence:

- A short case in the third person about a company and the person who has to act: a network administrator, a technician, an engineer, the help desk, a user who reports something. Then "Which of the following is the MOST likely cause?", "Which of the following should the technician do FIRST?", "Which of the following would BEST meet these requirements?". Three quarters of the questions or more ask "Which of the following", at least two thirds name a role or an organization. Vary the companies, and vary the beginning: not every question starts with "A network administrator".
- The formal word for everything: users *are unable to access* a server, *report intermittent connectivity*, a host *fails to obtain an IP address*, an attacker *gains unauthorized access*, an administrator *implements*, *configures*, *verifies*, *mitigates*. Every chapter uses at least a dozen of the words in `src/exam/asks.js`, and all of its own `terms`.
- Options are what an exam prints: *Incorrect subnet mask*, *Exhausted DHCP scope*, *Faulty transceiver*, *Configure port security*. Not a sentence where two words do.
- Ten to forty-five words. Formal does not mean long.
- The reasons and `why` stay in the plain voice of the course. They are read after the answer, by someone who wants to understand.

The exam also asks short and direct questions. So keep three to five per objective for papers that have no story: fewer than 18 words, options of one to three words, all of the same kind.

No question kept for papers is the twin of a practice question. The same idea in another case is what papers are for; the same case with other names measures memory.

Never write down a question you remember from a real exam, a practice test or a book. Invent the case.

### Drills

A drill makes a question from a seed, so the player meets new numbers each time. Use one where the skill is a procedure or a table, not a fact:

```js
drills: [
  { id: 'poe', on: ['poestd'], lv: 2, make: rng => ({ q, a, x: [[…], […], […]], why }) },
  { id: 'port', lv: 1, each: { dns: ['dns'], dhcp: ['dhcp'] }, make: (rng, key) => ({ … }) },   // one id per key
]
```

`rng` has `int(lo, hi)`, `pick(list)`, `chance(p)`, `shuffle(list)`, `some(list, n)`. Never use `Math.random`. Every variant must have one right answer and three different wrong ones; the lint tries 40 seeds, try more yourself.

Options that are numbers are shown in order of size. With the same three mistakes every time, the right one would always stand in the same place, and the player would learn the place. So offer more than three wrong numbers, on both sides of the right one, and let the seed choose: `x: rng.near(right, [[number, reason], …], n => \`${n} ms\`)`, or `rng.around([[text, reason], …smaller], [[text, reason], …bigger])` if they are not plain numbers. The lint complains if one place holds the right option too often.

## Practicals

Practicals are the course's performance-based questions: evidence on one side, something to decide, fill in, arrange or configure on the other. They are made from a seed; "new numbers" gives the same skill in another problem, so vary the **problem**, not only the numbers: which fault, which device, which requirement. Someone who has done one should not be able to do the next one from memory.

`src/exam/practicals/p14.js` is the model for a form, `p22.js` for consoles, and the contract stands at the top of `src/exam/practical.js`:

```js
{
  id: 'wifi-survey', title: 'Coverage for two floors', on: ['overlap'], minutes: 8, exam: true,
  make(rng) { return d; },          // plain data; everything random happens here
  brief: d => ['The situation and what to deliver.'],
  shows: d => ({ title: 'Survey, Tuesday', body: [blocks] }),   // the evidence: blocks, or { title, body }, or a list of these
  form: d => [fields],
  key: d => ({ field: 'right answer' }),
  why: d => ({ field: 'how one can see it in the evidence' }),
}
```

Fields: `{ key, label, pick: [choices] }`, `{ key, label, type: 'text' | 'number', hint }` (`wide: true` for a long line), `{ key, label, many: [choices] }` (tick all that apply), `{ key, label, order: [steps] }`, `{ grid: { cols, rows: [[text or field, …]] } }`, and fields placed on a drawing: `{ svg or fig, args, spots: [{ key, label, x, y, w, pick }] }` with positions in the drawing's units. Strings between fields are paragraphs. A key is a string, a list of accepted strings, or `{ test: (s, all, typed) => …, show: 'what to print' }`; for `many` and `order` a list. `s` is the answer in small letters and without superfluous spaces, `all` the answers of the whole form, for a field that depends on another one, and `typed` the text as it was entered, for the rare case where a dot at the end or capitals are the point. `live(d, answers)` may return blocks that are drawn again after every change, for example a heat map that follows the access points the player places. It is drawn on mock papers too, so it shows what was chosen, never whether that is right.

On a phone everything stands in one column: the brief, the evidence, the form. So write "the survey" or "the list", not "on the right". Keep choices short enough for their column, about 25 characters in a table with two choice columns. A longer one is printed in full below its field once it is chosen.

Four to fourteen fields, five to twelve minutes. The evidence must be enough to answer every field, and every field must need the evidence. `why` for each field, always.

A practical with consoles uses the game's own engine:

```js
  console: ['SW1', 'PC-NEW'],                 // whose consoles are offered
  net: d => lab({ … }, ['R1 Gi0/1 - SW1 Gi0/1', …]),
  tasks: d => [{ key, text: 'PC-NEW reaches its gateway.', check: eng => reach(eng, 'PC-NEW', '10.1.20.1'), why: 'The command that does it, and the reason.' }],
  solve: d => [['SW1', 'enable', 'configure terminal', …]],
```

`src/exam/lab.js` explains `lab()` and `reach()`. Tasks check the state of the network, never what was typed. Mark tasks that are true from the start with `keep: true` ("the others still work"). The lint runs `solve` for 20 seeds and expects every task to be met, and nothing to be met before. After a mock paper the player sees the commands of `solve` as "one way that works", so write them as a good engineer would type them. If your problem has rare cases, try more seeds yourself.

What the consoles can do. **Switch**: VLANs and their names, access and trunk ports, allowed VLANs, native VLAN, descriptions, shutdown, speed, duplex, spanning tree with priorities, portfast and BPDU guard, DHCP snooping, cable test (TDR), neighbors by CDP and LLDP (off until `lldp run`), MAC table, `show power inline`, `show interfaces …`. **Router**: addresses, subinterfaces, static routes, OSPF, standard and extended ACLs, NAT and PAT, DHCP relay (`ip helper-address`), IPv6 addresses and routes, ARP. **Windows PC**: `ipconfig`, `ping`, `tracert`, `pathping`, `nslookup`, `arp -a`, `route print`, `netstat -ano`, `curl`, `ssh`. **Linux**: `ip`, `ss`, `ping`, `traceroute`, `dig`, `nslookup`, `curl`, `systemctl`, `journalctl`, editing files. Not simulated: port security, voice VLAN, link aggregation, storm control, SVIs, HSRP, 802.1X, SNMP. Such skills need a form practical.

## Figures

Draw with `src/exam/figures/kit.js`: boxes, lines, arrows, zones, device symbols, sequences, packet strips. The classes for colors and areas are explained at the top of that file. The same drawing appears on paper and on a dark screen, so never write a color, only a class. 480 to 660 units wide, text 12 or larger. The first argument after the size is the label for screen readers: say what the drawing shows, in one or two sentences. Never let color alone carry meaning; add a word, a dash or a shape. A figure earns its place by showing a relation (who talks to whom, what overlaps, what is inside what), not by decorating.

## Voice

Halden's network office writes like a calm colleague with experience: exact, short, friendly, never cute.

- American spelling. Sentence case in titles.
- Short sentences, common words, active verbs. Address the reader as "you". One comma less rather than one more.
- No dashes between clauses; write two sentences. No exclamation marks. No rhetorical build-up, no "simply", "just", "obviously", "in today's world".
- The word of the trade for the thing, plain words around it. "Another network on channel 6 **interferes**", not "disturbs". "The packet **matches** line 20", not "fits". "The query is **denied**", not "turned away". A reader who meets the word forty times here knows it on the day.
- English that nobody has translated. A record *is* in the zone, it does not *stand* there; the server *is* in VLAN 10, it does not *lie* there. *The company*, *our network*, *the building*, not "the house". *You* or *the technician*, not "one". *Someone who*, more often than "whoever". *Missing from*, *replaced with*, *an email*.
- Explain by cause and effect. Prefer "the switch does not know the port yet, so it sends the frame to all" to "unknown unicast flooding occurs".
- People are "they". No jokes at anyone's expense, users least of all.
- Characters: plain ASCII plus what western European languages need, `…`, `↑`, `↓` and the minus sign `−`. Other symbols are not in the game's fonts.

## True or left out

Everything must be true in the real world first, and consistent with the exam second. Where the exam's list and practice differ (587 called SMTPS, for example), teach both and say which one the exam wants, in a `trap`. If you are not sure about a value, look it up; if it stays unclear, leave it out and mention it in your report. Say "usually" where it is usually. Do not claim to know how the exam weighs or scores anything beyond what is published: at most 90 questions, 90 minutes, multiple-choice and performance-based, 720 on a scale of 100 to 900.

The objectives document belongs to CompTIA. Use it to know the scope. Never copy its sentences.

## Halden, for your examples

The clinic's network (site 42): VLAN 10 CLINIC 10.42.10.0/24, VLAN 20 STAFF 10.42.20.0/24, VLAN 30 GUEST 10.42.30.0/24, VLAN 40 CAMERAS 10.42.40.128/26, VLAN 41 DOORS 10.42.40.64/27. Gateways are the first address of each network, on EDGE-RTR (Gi0/1.10, .20, .30, .40, .41).

| Machine | What it is |
|---|---|
| EDGE-RTR | Router. Gi0/0 198.51.100.2/30 to the provider (198.51.100.1), Gi0/1 trunk to ACCESS-SW, Gi0/3 172.16.42.1/30 to the branch |
| ACCESS-SW, DIST-SW-B | Switches, 24 ports with PoE. Two risers join them: Gi0/23 and Gi0/24 |
| CORE-SRV 10.42.10.10 | Linux: DHCP and DNS (`ops.example`) |
| CLINIC-APP 10.42.10.20 | Patient records, HTTPS, `clinic.ops.example` |
| CLINIC-OLD 10.42.10.99 | The server that was replaced and still runs |
| CCTV-NVR 10.42.10.30 | Video recorder |
| DISPATCH-01 10.42.10.100 | Windows PC at the dispatch desk |
| NURSE-STATION 10.42.10.101, VOIP-PHONE 10.42.10.102 | Ward B, behind DIST-SW-B |
| STAFF-LAPTOP 10.42.20.100, GUEST-KIOSK 10.42.30.50, DOOR-CTRL 10.42.40.70 | One in each of the other networks; 50 cameras in VLAN 40 |
| BRANCH-RTR, BRANCH-PC 10.43.10.50 | The branch clinic, 10.43.10.0/24, over a private line and OSPF |
| Internet | 203.0.113.0/24: backup .20, SIP gateway .50, resolver .53, portal .80 |

Incidents: M01 The broken link (cabling), M02 No one has an address (DHCP), M03 The wrong destination (DNS), M04 The last hop (WAN routing), M05 Uninvited guest (guest network, ACL), M06 Broadcast storm (spanning tree), M07 A different floor (DHCP relay), M08 Fifty cameras (subnetting), M09 Mostly working (duplex mismatch), M10 Someone else's network (rogue DHCP server), M11 The other stack (IPv6), M12 The branch clinic (OSPF). The Night Shift has 22 kinds of single faults.

Use these machines in the manual and in practice questions where they fit, and do not contradict them: the clinic has two switches, not twenty. For everything the clinic does not have (a data center, a cloud, a wireless controller), invent another place in Halden: the hospital, the harbor, the tram depot, the library, the waterworks. Addresses for examples: private ranges, or 192.0.2.0/24, 198.51.100.0/24 and 203.0.113.0/24, and 2001:db8::/32.
