// Practical for objective 5.1: the course of a case, as somebody wrote it down. Which step is each entry, is one missing
// or too early, and what has to happen now?

/** Nine cases. For each kind of entry one sentence; `hours`: when it was reported; `way` also says which approach it describes; `now` are things to do. */
const CASES = [
  {
    place: 'the clinic, ward B', hours: [7, 10], by: 'a nurse', ticket: 'NURSE-STATION has had no network since this morning.', way: ['up', 'The link light is off, so the technician decides to begin at the cable and to go up from there.'],
    hasty: 'The technician restarts the switch of the ward. NURSE-STATION is still offline.', users: 'The nurse says that neither the records nor the intranet open.', symptoms: 'The PC at the next desk works. On NURSE-STATION the link light is off.', changed: 'The cleaning crew says that the desk was moved last night.', dup: 'The technician tries to open the records on NURSE-STATION. Nothing opens.',
    wrong: 'The technician suspects the network card of the PC.', no: 'A laptop in place of the PC gets no link either. The card is not the cause.', right: 'The technician believes that the cable was damaged when the desk was moved.', yes: 'With a borrowed cable the link light comes on. The theory is confirmed.',
    plan: 'The exchange is set for noon. Only this PC is affected, and the nurse will use another one.', act: 'At noon the technician lays a new cable behind the desk.', rash: 'The technician takes the PC away from the nurse at once and lays a new cable.', check: 'Records, intranet and printer work, the nurse has tried them all. A clip now holds the cable to the wall.', note: 'The technician writes cause and repair into the ticket and closes it.',
    now: { test: 'Try another cable and watch the link light', plan: 'Agree with the nurse on a time for the new cable', act: 'Lay a new cable', check: 'Let the nurse try records, intranet and printer', note: 'Write cause and repair into the ticket' },
  },
  {
    place: 'the library, reading room', hours: [9, 15], by: 'a librarian', ticket: 'The catalog does not open in the reading room.', way: ['half', 'The technician decides to begin in the middle, with a ping, and to go up or down from there.'],
    hasty: 'The technician restarts the catalog server. In the reading room nothing changes.', users: 'A librarian says that the catalog worked until yesterday evening.', symptoms: 'The PCs in the reading room do not find the name. The other floors have no trouble.', changed: 'The change log says that the old DNS server was switched off last night.', dup: 'On a PC in the reading room, the technician tries to open the catalog and fails, too.',
    wrong: 'The technician suspects that the firewall blocks the reading room.', no: 'Its log shows no blocked packets from there. The firewall is not the cause.', right: 'The technician believes that the reading room still asks the old DNS server.', yes: 'One PC gets the new DNS server by hand and finds the name. The theory is confirmed.',
    plan: 'The DHCP scope will be changed at 18:00, after closing. The old value is saved for the way back.', act: 'At 18:00 the technician enters the new DNS server in the DHCP scope.', rash: 'At once, with the reading room full, the technician changes the DHCP scope.', check: 'All floors open the catalog and the internet. The scope is now on the checklist for new servers.', note: 'The technician writes cause and change into the ticket and closes it.',
    now: { test: 'Give one PC the new DNS server by hand', plan: 'Choose a time for the change in the DHCP scope', act: 'Change the DHCP scope', check: 'Open the catalog and the internet on all floors', note: 'Write cause and change into the ticket' },
  },
  {
    place: 'the tram depot', hours: [7, 10], by: 'the guard', ticket: 'Four cameras go dark every evening.', way: ['up', 'The technician decides to begin at layer 1, with cables and power, and to go up from there.'],
    hasty: 'The technician replaces one of the cameras. In the evening the new one goes dark, too.', users: 'The guard says that it begins at dusk and ends at dawn.', symptoms: 'Of sixteen cameras, always the same four lose their link.', changed: 'Last week eight cameras with night lamps were added to the switch.', dup: 'At noon the technician covers the light sensors. The same four cameras go dark.',
    wrong: 'The technician suspects a fault in the four cameras.', no: 'On another switch the four work, even in the dark. The cameras are not the cause.', right: 'The technician believes that the night lamps need more power than the switch can deliver.', yes: 'With the lamps on, the switch reports 370 of 370 watts in use. The theory is confirmed.',
    plan: 'Eight cameras will move to a second switch on Sunday morning, when no tram runs. The guard will watch the gate.', act: 'On Sunday the technician connects eight cameras to the second switch.', rash: 'At once the technician moves eight cameras to a second switch. For an hour nobody sees the gate.', check: 'After dusk all sixteen cameras show a picture. An alarm now warns at 300 watts.', note: 'The technician adds the case to the list of known problems.',
    now: { test: 'Read how many watts are in use with the lamps on', plan: 'Choose a day for moving cameras, and see what it affects', act: 'Connect eight cameras to a second switch', check: 'Wait for dusk and look at all sixteen cameras', note: 'Add the case to the list of known problems' },
  },
  {
    place: 'the harbor office', hours: [7, 8], by: 'a pilot, by phone', ticket: 'The pilots cannot connect to the VPN from their boats.', way: ['down', 'The technician decides to begin with the program and its message, and to go down from there.'],
    hasty: 'The technician restarts the VPN server. The pilots still cannot connect.', users: 'A pilot reads the message on the screen aloud: "The server cannot be trusted."', symptoms: 'All pilots are affected. The staff in the office works as usual.', changed: 'Nobody has touched the server, but no login has worked since midnight.', dup: 'With a laptop on a mobile hotspot, the technician cannot connect either.',
    wrong: 'The technician suspects an update of the VPN program during the night.', no: 'All laptops have the same version as last week. An update is not the cause.', right: 'The technician believes that the certificate of the server ran out at midnight.', yes: 'The certificate says: valid until yesterday. The theory is confirmed.',
    plan: 'The new certificate will be installed at 10:00. The pilots are told, and the old file is kept.', act: 'At 10:00 the technician installs the new certificate.', rash: 'At once the technician installs a new certificate and restarts the server. The website is gone for minutes, too.', check: 'Several pilots open charts and mail, the website works. A reminder is set for a month before the next date.', note: 'The technician writes down what happened and where the certificate is kept.',
    now: { test: 'Look at the dates in the certificate', plan: 'Choose a time for the new certificate and tell the pilots', act: 'Install a new certificate', check: 'Let several pilots open charts and mail, and try the website', note: 'Write down what happened and what was done' },
  },
  {
    place: 'the waterworks', hours: [8, 15], by: 'an operator', ticket: 'The line to the pumping station is very slow.', way: ['up', 'The technician decides to look at layer 1 and layer 2 first, and to go up from there.'],
    hasty: 'The technician replaces the cable to the station. The line stays slow.', users: 'The operator says that the values arrive, but that pictures take minutes.', symptoms: 'Small packets get through, large files crawl. The port of the switch counts late collisions.', changed: 'On Monday a contractor replaced the control unit in the station.', dup: 'The technician copies a large file to the station and sees it crawl.',
    wrong: 'The technician suspects that the line is overloaded.', no: 'The monitoring shows a load of four percent. The load is not the cause.', right: 'The technician believes that the new unit is fixed to full duplex, while the switch negotiates.', yes: 'The unit is fixed to full, the switch shows half. The theory is confirmed.',
    plan: 'The unit will be set to auto at 02:00, when the pumps run on their own. The old setting is written down.', act: 'At 02:00 the technician sets the unit to auto.', rash: 'At once the technician sets the unit to auto. For a minute nobody controls the pumps.', check: 'Files, pictures and alarms arrive at once. Contractors now get a sheet with the right settings.', note: 'The technician adds cause and new setting to the file of the station.',
    now: { test: 'Compare the duplex setting at both ends', plan: 'Choose an hour when the pumps can do without the line', act: 'Set the unit to auto', check: 'Try files, pictures and alarms', note: 'Add the case to the file of the station' },
  },
  {
    place: 'the museum', hours: [18, 19], by: 'the cash desk', ticket: 'At the opening of the exhibition many guests have no internet.', way: ['half', 'The technician decides to begin at layer 3, with the addresses, and to go up or down from there.'],
    hasty: 'The technician restarts all access points. The guests still have no internet.', users: 'Guests say that their phones join the Wi-Fi, but that no page opens.', symptoms: 'The phones of the guests have addresses that begin with 169.254. The cash desk works.', changed: 'Tonight there are 400 guests. On other evenings there are 80.', dup: 'The technician joins the guest Wi-Fi with their own phone. No page opens there either.',
    wrong: 'The technician suspects that too many phones share one radio channel.', no: 'The access points report free channels and strong signals. The radio is not the cause.', right: 'The technician believes that all addresses for guests are given out.', yes: 'The DHCP server shows 200 of 200 addresses in use. The theory is confirmed.',
    plan: 'A larger pool will be entered at 20:00, in the break. Only guests are affected, and the old values are saved.', act: 'At 20:00 the technician enters the larger pool.', rash: 'At once the technician enters a larger pool and restarts the router. The cash desk is offline, too.', check: 'Guests open pages, and cash desk, cameras and scanners work. The pool is now on the checklist for events.', note: 'The technician writes down cause and solution for the next exhibition.',
    now: { test: 'Look up how many addresses the DHCP server has given out', plan: 'Choose a moment for a larger pool, and see who is affected', act: 'Enter a larger pool', check: 'Try the guest Wi-Fi, the cash desk, the cameras and the scanners', note: 'Write down the case for the next exhibition' },
  },
  {
    place: 'the swimming pool', hours: [13, 16], by: 'the cashier', ticket: 'The cash desk cannot take cards.', way: ['down', 'The technician decides to begin with the message on the terminal, and to go down layer by layer.'],
    hasty: 'The technician replaces the card terminal. The new one cannot take cards either.', users: 'The cashier says that cards have failed since lunch.', symptoms: 'The terminal gets no connection to the bank. The PC next to it is online.', changed: 'At noon new rules were loaded into the firewall.', dup: 'The technician tries to pay one cent by card. It fails in the same way.',
    wrong: 'The technician suspects an outage at the bank.', no: 'The bakery next door takes cards of the same bank. The bank is not the cause.', right: 'The technician believes that one of the new rules blocks the terminal.', yes: 'The log of the firewall shows blocked packets from the terminal. The theory is confirmed.',
    plan: 'A rule only for the terminal and the bank is written and approved. The old rules are saved for the way back.', act: 'The technician adds the approved rule to the firewall.', rash: 'At once the technician adds a new rule. Nobody has approved it, and the old rules are not saved.', check: 'A payment gets through, and what should be blocked is blocked. Every rule change now ends with a test payment.', note: 'The technician describes the cause and the new rule in the change log.',
    now: { test: 'Look for blocked packets in the log of the firewall', plan: 'Write a narrow rule and have it approved', act: 'Add a new rule to the firewall', check: 'Try a payment, and see whether the rest is still blocked', note: 'Describe cause and rule in the change log' },
  },
  {
    place: 'the hospital, third floor', hours: [8, 15], by: 'three nurses at once', ticket: 'The whole floor is offline.', way: ['up', 'The technician decides to follow the cables first, and to look at addresses and programs later.'],
    hasty: 'The technician restarts the switch of the floor. A minute later everything is offline again.', users: 'Nurses say that all PCs and phones stopped at the same moment.', symptoms: 'All lights of the switch blink together. No PC on the floor gets an answer.', changed: 'A quarter of an hour before, somebody rearranged the meeting room.', dup: 'From a PC on the floor, the technician tries to reach a server and gets no answer either.',
    wrong: 'The technician suspects that the switch is broken.', no: 'With all cables pulled, the switch passes every test. It is not the cause.', right: 'The technician believes that a cable in the meeting room joins two wall sockets.', yes: 'One of the two sockets is unplugged at the patch panel, and the lights calm down. The theory is confirmed.',
    plan: 'The switch will get spanning tree at 23:00. The wards know that the network will be gone for a minute.', act: 'At 23:00 the technician switches on spanning tree.', rash: 'At once the technician switches on spanning tree. For a minute all phones of the floor are silent.', check: 'PCs, phones and monitors work in all rooms. Sockets that nobody needs are now switched off.', note: 'The technician writes down cause, change and what the team has learned.',
    now: { test: 'Unplug one of the two sockets at the patch panel and watch the lights', plan: 'Choose an hour for switching on spanning tree, and warn the wards', act: 'Switch on spanning tree', check: 'Try PCs, phones and monitors in all rooms', note: 'Write down cause, change and what was learned' },
  },
  {
    place: 'the city hall', hours: [9, 16], by: 'the clerk of the council', ticket: 'The council hall has no Wi-Fi, and the session begins in two hours.', way: ['easy', 'The technician decides to look at the simplest causes first, even at the silly ones.'],
    hasty: 'The technician restarts the Wi-Fi controller. The hall still has no Wi-Fi.', users: 'The clerk says that the Wi-Fi worked yesterday afternoon.', symptoms: 'No device finds the network in the hall. In the corridor it is there.', changed: 'Yesterday evening the hall was cleaned.', dup: 'In the hall, the phone of the technician does not find the network either.',
    wrong: 'The technician suspects a fault in the firmware of the access points.', no: 'The access point in the corridor has the same firmware and works. The firmware is not the cause.', right: 'The technician believes that the access point in the hall has no power.', yes: 'Its light is off, and its plug lies next to the outlet. The theory is confirmed.',
    plan: 'The outlet also feeds the loudspeakers, so it is agreed to do it before the sound check.', act: 'Before the sound check, the technician plugs the access point in.', rash: 'At once the technician plugs it in. The fuse of the outlet blows, and the loudspeakers are silent, too.', check: 'Phones, tablets and loudspeakers work in the whole hall. The plug now has a label: do not unplug.', note: 'The technician writes cause and repair into the ticket and closes it.',
    now: { test: 'Look whether the access point has power', plan: 'Find out what else uses this outlet, and agree on a time', act: 'Plug the access point in', check: 'Try phones, tablets and loudspeakers in the whole hall', note: 'Write cause and repair into the ticket' },
  },
];

const STEP = { doc: 'Document', identify: 'Identify', impl: 'Implement', plan: 'Plan', test: 'Test', theory: 'Theory', verify: 'Verify' }; // short, because the column is narrow; by the alphabet, so that the list does not give the order away
const NAMES = { doc: 'Document the case', identify: 'Identify the problem', impl: 'Implement the solution, or escalate', plan: 'Make a plan of action, with its effects', test: 'Test the theory', theory: 'Establish a theory of probable cause', verify: 'Verify that everything works, and prevent a repeat' };
/** kind of entry -> its step, and why */
const KIND = {
  hasty: ['impl', 'This is a repair, even if it comes much too early and does not help.'], users: ['identify', 'The people who were there are asked. That brings facts, and facts are step 1.'], symptoms: ['identify', 'What fails and what works: these are symptoms, so this is still step 1.'],
  changed: ['identify', 'What has changed is one of the facts of step 1. Nobody has drawn a conclusion yet.'], dup: ['identify', 'The technician makes the fault appear again. That is still a part of step 1.'], way: ['theory', 'Choosing where to look first is part of the search for a theory.'],
  wrong: ['theory', 'This is a guess about the cause. Whether it is true, nobody knows yet.'], no: ['test', 'A theory is put to the test. The answer is no, and that is a result, too.'], right: ['theory', 'This is a guess about the cause. Nobody has checked it yet.'], yes: ['test', 'A theory is put to the test, and the answer is yes.'],
  plan: ['plan', 'What, when, who is affected, how to get back: that is a plan. Nothing has been repaired yet.'], act: ['impl', 'This is the repair itself.'], rash: ['impl', 'This is the repair itself, even if nobody has planned it.'], check: ['verify', 'Two halves of one step: everything is checked, and a repeat is prevented.'], note: ['doc', 'The case is written down for whoever comes next.'],
};
const WAY = { up: 'Bottom to top', down: 'Top to bottom', half: 'Divide and conquer', easy: 'Question the obvious' };
const WAY_WHY = { up: 'The search begins at the lowest layer and goes up.', down: 'The search begins at the program and goes down.', half: 'The search begins in the middle, and the first result decides the direction.', easy: 'Before any system, the simplest causes get a look.' };
const FLAW = {
  none: ['Nothing is missing and nothing is out of order', 'Each step follows the one before it. The case is not finished yet, but it is on the right way.'],
  hasty: ['A repair came before anybody knew the problem', 'The first action was a repair. Nobody had asked a question or looked at anything, and it did not help.'],
  notest: ['The plan was made for a theory that nobody has tested', 'The plan builds on a guess. If the guess is wrong, the repair will not help and may do harm.'],
  noplan: ['The repair was done without a plan', 'The cause was known. But nobody had thought about the right time, the effects and the way back.'],
  nocheck: ['The report was written before everything was checked', 'The case looks finished on paper, but nobody has looked whether everything works again.'],
};
const TODO = { theory: 'Name the most likely cause', again: 'Look for another possible cause' };
const TODO_WHY = {
  theory: 'The facts are collected. Now they need an explanation: a theory.', again: 'The test has answered no. So the way leads back to a new theory.', test: 'There is a theory, and nobody knows yet whether it is right.', plan: 'The cause is confirmed. Before anything is repaired comes the plan.',
  act: 'The plan is ready. Now it is carried out.', check: 'The repair is done. Now everything has to be checked, not only what was broken.', note: 'Everything is checked, and a repeat is prevented. What is left is the documentation.',
};
/** How far the case has come: what is wrong with it, the entries after the facts, how many facts, and what comes next. */
const COURSE = [
  ['none', ['wrong', 'no', 'right'], 3, 'test'], ['none', ['wrong', 'no', 'right', 'yes'], 2, 'plan'], ['none', ['right', 'yes'], 3, 'plan'], ['none', ['right', 'yes', 'plan'], 3, 'act'], ['none', ['right', 'yes', 'plan', 'act'], 2, 'check'], ['none', ['right', 'yes', 'plan', 'act', 'check'], 2, 'note'],
  ['none', ['wrong', 'no'], 3, 'again'], ['none', ['wrong', 'no'], 4, 'again'], ['hasty', ['right'], 3, 'test'], ['hasty', ['right', 'yes'], 3, 'plan'], ['hasty', [], 4, 'theory'], ['notest', ['right', 'plan'], 3, 'test'], ['notest', ['wrong', 'no', 'right', 'plan'], 2, 'test'], ['noplan', ['right', 'yes', 'rash'], 3, 'check'], ['nocheck', ['right', 'yes', 'plan', 'act', 'note'], 2, 'check'],
];

export default [
  {
    id: 'case-order', title: 'What has to happen now?', on: ['gather', 'users', 'symptoms', 'changed', 'dup', 'approach', 'divide', 'test', 'retest', 'plan', 'impl', 'verify', 'doc'], minutes: 7, exam: true,
    make(rng) {
      const c = rng.int(0, CASES.length - 1), [flaw, after, facts, next] = rng.pick(COURSE);
      // the right theory grows out of what has changed, so then this fact is always there
      const known = after.includes('right') ? ['changed', ...rng.some(['users', 'symptoms', 'dup'], facts - 1)] : rng.some(['users', 'symptoms', 'changed', 'dup'], facts);
      const way = after.length > 0 && (after.length + facts < 6 || rng.chance(0.4));
      const log = [...(flaw === 'hasty' ? ['hasty'] : []), ...['users', 'symptoms', 'changed', 'dup'].filter(k => known.includes(k)), ...(way ? ['way'] : []), ...after];
      const unfair = { theory: ['test'], again: ['test'], plan: ['check'] }[next] || (flaw === 'noplan' ? ['plan'] : []); // could be defended
      const wrong = ['test', 'plan', 'act', 'check', 'note'].filter(k => k !== next && !unfair.includes(k)), sure = next === 'act' ? [] : ['act'];
      return { c, flaw, next, log, no: rng.int(2100, 9800), at: `${String(rng.int(...CASES[c].hours)).padStart(2, '0')}:${rng.pick(['05', '10', '20', '35', '50'])}`, choice: rng.shuffle([next, ...sure, ...rng.some(wrong.filter(k => !sure.includes(k)), 3 - sure.length)]) };
    },
    brief: d => [`A case from ${CASES[d.c].place}. The list shows what was done, in the order in which it happened. The case is not finished yet.`, 'Give each entry its step of the troubleshooting method. Then judge the course of the case, and say what has to happen now.'],
    shows: d => [
      { title: `Ticket ${d.no}`, body: [`**${CASES[d.c].ticket}**`, { table: { cols: ['Place', 'Reported by', 'Time'], rows: [[CASES[d.c].place, CASES[d.c].by, d.at]] } }] },
      { title: 'The steps in alphabetical order', body: [{ table: { cols: ['In the form', 'In full'], rows: Object.keys(STEP).map(k => [STEP[k], NAMES[k]]) } }] },
    ],
    form: d => [
      { grid: { cols: ['', 'What happened', 'Step'], rows: d.log.map((k, i) => [String(i + 1), k === 'way' ? CASES[d.c].way[1] : CASES[d.c][k], { key: `step-${i + 1}`, label: `Entry ${i + 1}: step`, pick: Object.values(STEP) }]) } },
      ...(d.log.includes('way') ? [{ key: 'way', label: `Entry ${d.log.indexOf('way') + 1} describes a certain approach. Which one?`, pick: Object.values(WAY) }] : []),
      { key: 'flaw', label: 'What is wrong with the course of this case so far?', pick: Object.values(FLAW).map(f => f[0]) },
      { key: 'next', label: 'What has to happen now?', pick: d.choice.map(k => TODO[k] || CASES[d.c].now[k]) },
    ],
    key: d => ({ ...Object.fromEntries(d.log.map((k, i) => [`step-${i + 1}`, STEP[KIND[k][0]]])), way: WAY[CASES[d.c].way[0]], flaw: FLAW[d.flaw][0], next: TODO[d.next] || CASES[d.c].now[d.next] }),
    why: d => ({
      ...Object.fromEntries(d.log.map((k, i) => [`step-${i + 1}`, KIND[k][1]])), way: WAY_WHY[CASES[d.c].way[0]], flaw: FLAW[d.flaw][1],
      next: `${TODO_WHY[d.next]}${d.flaw === 'notest' ? ' The plan has to wait for that.' : d.flaw === 'nocheck' ? ' A report does not replace that.' : d.flaw === 'noplan' ? ' For a plan it is too late now.' : ''}`,
    }),
  },
];
