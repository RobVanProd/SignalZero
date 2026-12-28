// The patch panel, IOS counters and Windows tests all read the same links.
import { BENCH } from './bench.js';
import { PANELS, uplinkReady } from './copper-bench.js';
import { copperCase } from './foundation-cases.js';
import { foundation, line, question, ladder, fresh, saw, echo, enable, change, port, end } from './lesson-prompts.js';

const { A } = BENCH;
const sw = (text, ...words) => line('SW1',text,...words);
const status = sw('show interfaces status', ['show', 'Read the switch.'], ['interfaces status', 'One row per port. Match the description, link state, VLAN, duplex and speed.']);
const detail = (dev, name) => line(dev,'show interfaces ' + name, ['interfaces ' + name, 'Inspect this physical port. The first line gives its state. Look down the output for duplex and speed.']);
const test = sw('test cable-diagnostics tdr interface g0/4', ['test', 'Make a new measurement.'],
  ['tdr', 'Time-domain reflectometry estimates how far along the cable a pulse meets a change.'],
  ['g0/4', 'Send the pulse from the switch uplink.']);
const show = sw('show cable-diagnostics tdr interface g0/4', ['show', 'Read the result of the last test on this port.'],
  ['Pair A–D', 'Four twisted pairs inside the cable. Distances are estimates, in meters.']);
const local = echo('PC-A', A['PC-B']);
const gateway = echo('PC-A', A['R1-lan']);
const linkCheck = (c, host, name) => saw(c,'port-reading',host,e =>
  e.port === name && e.changeSeq === c.eng.s.changeSeq);
const statusSeen = c => linkCheck(c,'SW1',PANELS[c.eng.s.bench].uplink);
const measured = (c,status) => saw(c,'tdr','SW1',e => e.port === PANELS[c.eng.s.bench].uplink &&
  e.sampled === c.eng.s.changeSeq && e.status === status);
const gatewayUp = c => c.verified('PC-A', c.v['R1-lan']) && c.reaches('PC-A', c.v['R1-lan']);
const connected = c => uplinkReady(c.eng) && statusSeen(c) && gatewayUp(c);
const complete = c => connected(c) && c.verified('PC-A', c.v['PC-B']) && c.reaches('PC-A','PC-B');
const verifyB = 'Read show interfaces status on SW1. On PC-A run ping -n 1 10.20.30.100 and ping -n 1 10.20.30.126.';
const goalB = 'Restore the planned 1 Gb/s full-duplex uplink. After the last change, check the switch port and ping PC-B (.100) and the gateway (.126) from PC-A.';
const planB = 'SW1 Gi0/3 goes to P11, 32 m away. P13 leads to R1 Gi0/0. The desks use 10.20.30.64/26.';

export const COPPER_REMEDIES = {
  'carrier': {
    title: 'A light answers one question',
    body: ['A lit Ethernet link means the two ports can exchange physical signals. It says nothing about the intended destination.',
      'Trace both labels. Compare the VLAN, then test one local device and the gateway separately. A green light on a spare port may lead to the wrong place.'],
  },
  'cable-reading': {
    title: 'A test has a place and a time',
    body: ['Start at the port you tested. Compare the estimated length with the known cable run. The end can be an unplugged jack, a bad connector or a break.',
      'Inspect the indicated area. Repeat the measurement after a change. Showing a stored result again will display the old reading.'],
  },
};

export const COPPER_LESSON = {
  id: 'L06', code: 'APPRENTICESHIP · LESSON 6', service: 'copper', title: 'Follow the copper',
  short: 'Links', subtitle: 'Patch panels, cable tests and duplex', minutes: 20, prepares: ['M01','M09','M13','M67'],
  objectives: ['1.5','2.4','5.1','5.2','5.5'],
  objectiveNotes: { '1.5': 'Twisted pairs and connector roles', '2.4': 'Permanent runs and patch leads',
    '5.1': 'Compare local and upstream tests', '5.2': 'No link, disabled and duplex mismatch', '5.5': 'TDR and interface readings' },
  ...foundation(copperCase, ['missing-cord','disabled','forced','serial','spare']),
  cases: { 'missing-cord': 'there was no front cord at the patch panel',
    disabled: 'the switch uplink was administratively down', forced: 'the router was fixed at 100 Mb/s full while the switch detected half duplex',
    serial: 'the switch was patched into the router’s serial console', spare: 'the cord ran to a spare switch port on a different network' },
  steps: [
    {
      id: 'intro', kind: 'explain', title: 'Before the first night shift', fresh: fresh('A'),
      body: ['Two desks connect to SW1, a switch that can deliver local traffic between them. They reach other networks through R1, the router. The cable connecting SW1 to R1 is the uplink.',
        'A patch panel brings permanent cables to numbered front jacks. A short cord joins two jacks. You’ll remove a working cord, measure the open end, reconnect it and prove the repair. This is an isolated practice rack.'],
    },
    {
      id: 'normal', kind: 'task', title: 'Learn the normal readings', support: 'guided',
      body: ['Open the patch panel and trace P04 on SW1 to P01 on R1. Close it without moving the cord. The other switch port is a spare. The console jack is for serial management.',
        'Select each command below and press Enter. In the switch output, “a-” means the port is set to negotiate automatically. Full duplex lets both ends send at once. A ping asks for an echo reply from one address.'],
      goal: 'Read SW1 Gi0/4 and R1 Gi0/0. Verify 1,000 Mb/s full duplex. Ping the other desk and the gateway from PC-A.',
      commands: [status,detail('R1','g0/0'),local,gateway],
      done: c => linkCheck(c,'R1','Gi0/0') && complete(c),
      learned: ['Both ends are up at 1 Gb/s full duplex. PC-B answers across the switch. R1 answers across the uplink. You now have two baselines to compare.'],
    },
    {
      id: 'length', kind: 'task', title: 'Measure a good cable', support: 'guided',
      body: ['It is 14 m from SW1 to P04. The short front cord is 1 m. Another 8 m leads from P01 to R1. A cable test sends pulses and times reflections from the pairs.',
        'This simulator models a simple four-pair test and speeds up the wait. Real test support varies by switch. A TDR test can interrupt live service. Use an authorized test window.'],
      predict: question('With the whole path connected, what length do you expect?', 'About 14 m', 'About 23 m',
        'The test includes both permanent runs and the cord joining them.', 1, 'cable-reading'),
      goal: 'Use enable to get the privileged # prompt. Run the cable test and display the recorded result.',
      commands: [enable('SW1'),test,show], done: c => measured(c,'Normal') && uplinkReady(c.eng),
      learned: ['All four pairs read Normal, about 23 m with a margin of error. The test gives a location estimate. It cannot tell you the IP address or VLAN at the far end.'],
    },
    {
      id: 'lift', kind: 'task', title: 'Disconnect only the uplink', support: 'guided',
      body: ['On the practice panel, select the occupied P04 jack once to unplug the front cord. Close the panel. Read Gi0/4 and try both pings again.',
        'Look at the source of a reply line. Windows can count an error as a received packet. A reply from your own address saying “unreachable” is an error.'],
      predict: question('Which destination can PC-A still reach with this cord removed?', 'PC-B only', 'Both destinations',
        'Traffic for PC-B stays on SW1. The gateway is on the other side of the missing cord.', 0, 'carrier'),
      goal: 'Unplug P04. Find notconnect on the uplink, ping PC-B successfully and observe the failed gateway ping.',
      commands: [status,local,gateway],
      done: c => !c.eng.linkAt('SW1','Gi0/4') && statusSeen(c) && c.verified('PC-A',A['PC-B']) &&
        saw(c,'ping','PC-A',e => e.target === A['R1-lan'] && !e.ok && e.changeSeq === c.eng.s.changeSeq),
      learned: ['The desks can still reach each other. The problem is on the path to the router. The switch uplink is enabled but sees no signal.'],
    },
    {
      id: 'reflect', kind: 'task', title: 'Find where the copper stops', support: 'guided',
      body: ['The first show command retrieves the old reading. Compare it with the result after a new test. All four pairs ending at a similar distance suggests a common break or disconnection. Compare the estimate to the label for P04.'],
      predict: question('What does show display before the new test runs?', 'The previous Normal result', 'A new Open result',
        'Show reads the stored sample. Test takes a new measurement.', 0, 'cable-reading'),
      goal: 'Read the previous result. Repeat the test on Gi0/4 and display the fresh Open reading.',
      commands: [enable('SW1'),show,test,show],
      done: c => measured(c,'Open') && !c.eng.linkAt('SW1','Gi0/4'),
      learned: ['The new reading puts the open end at about 14 m, where the permanent run reaches P04. Inspect that point before replacing a long cable.'],
    },
    {
      id: 'join', kind: 'task', title: 'Close the circuit', support: 'guided',
      body: ['Select P04 and then P01 on the panel. The link light comes on when the devices negotiate a signal. Leave P02 alone. A console jack can look like an Ethernet jack while carrying a completely different signal.'],
      goal: 'Patch SW1 Gi0/4 to R1 Gi0/0. Check the switch port and ping the gateway from PC-A.',
      commands: [status,gateway], done: connected,
      learned: ['An active port and an echo from the correct gateway support different claims. One shows a link. The other proves that traffic reaches the intended device.'],
    },
    {
      id: 'permit', kind: 'task', title: 'A dark light with a good cord', support: 'guided', fresh: fresh('A','disabled'),
      body: ['This copy has a correct cord. SW1 reports disabled. The detailed view calls it “administratively down”. Here the maintenance window has ended and you are cleared to enable this port.',
        'Use enable for privileged commands. Configure terminal changes running settings. Select one interface, remove its shutdown instruction, then use end to return to the # prompt.'],
      goal: 'Inspect the disabled uplink, bring it up and verify the switch reading and gateway ping.',
      commands: [status,detail('SW1','g0/4'),...change('SW1'),port('SW1','g0/4','Only the approved uplink.'),
        sw('no shutdown',['no shutdown','Allow the interface to establish a link.']),end('SW1'),status,gateway],
      done: connected,
      learned: ['Replacing the cord would have left the port disabled. Always confirm the port should be active before changing it.'],
    },
    {
      id: 'duplex', kind: 'task', title: 'A link light with poor service', support: 'guided', fresh: fresh('A','forced'),
      body: ['One end is fixed at 100 Mb/s full duplex. The automatic end detects the speed but cannot learn duplex from that partner. With this older 10/100 behavior it falls back to half duplex, where the two ends must take turns.',
        'The disagreement can cause collisions and retransmissions under load. Compare both ends even if a small ping works. Both devices here support Gigabit Ethernet.'],
      predict: question('Can both interfaces be up with a duplex mismatch?', 'No', 'Yes',
        'Carrier and speed can agree even when duplex does not. Check the reading at each end.', 1, 'carrier'),
      goal: 'Compare the switch uplink with R1 Gi0/0. Find 100 half on SW1 and 100 full on R1.',
      commands: [status,detail('R1','g0/0')],
      done: c => statusSeen(c) && linkCheck(c,'R1','Gi0/0') && c.eng.linkAt('R1','Gi0/0') && c.eng.linkStatus(c.eng.linkAt('R1','Gi0/0').id).mismatch,
      learned: ['Neither end lost link. A short ping alone could pass on this impaired circuit. Repair the inconsistent settings.'],
    },
    {
      id: 'negotiate', kind: 'task', title: 'Let both ends negotiate', support: 'guided',
      body: ['Return R1 to automatic speed and duplex. SW1 is already set to auto. Confirm the new rate at each end and verify from the desk.'],
      goal: 'Set R1 Gi0/0 to auto. Verify the two ends show 1 Gb/s full duplex. Ping the gateway.',
      commands: [...change('R1'),port('R1','g0/0','The router port facing the desks.'),
        line('R1','speed auto',['speed auto','Negotiate a supported speed with the other end.']),
        line('R1','duplex auto',['duplex auto','Agree on full or half duplex during negotiation.']),
        end('R1'),detail('R1','g0/0'),status,gateway],
      done: c => connected(c) && linkCheck(c,'R1','Gi0/0'),
      learned: ['The link now reports full duplex at 1,000 Mb/s at both ends. For intermittent trouble, check counters and repeat a representative load test as well.'],
    },
    {
      id: 'green', kind: 'task', title: 'A light on the wrong jack', support: 'supported', diagram: 'docs', fresh: fresh('P','spare'),
      ticket: 'Bench B. A contractor sees a green light, but the gateway is unreachable. The spare switch port is on a separate network.',
      body: [planB], goal: goalB, focus: 'SW1', done: complete, struggle: 'carrier',
      hints: ladder('Identify which switch port actually has the link. Read the port description as well as the light.',
        'Compare show interfaces status on SW1 with the label on the occupied jack. Is the cord on Gi0/3?',
        'Select P14 to unplug the spare. Select P11 and P13. ' + verifyB),
      learned: ['The green light belonged to Gi0/4, a spare in a different VLAN. Gi0/3 is the uplink on this site.'],
    },
    {
      id: 'transfer', kind: 'task', title: 'Inspect a second rack', support: 'independent', diagram: 'docs', fresh: fresh('P','transfer'), focus: 'SW1',
      ticket: 'A different clinic with the Bench B plan failed its uplink test. Its authorized access switch and router should negotiate gigabit service. Maintenance is complete.',
      body: [planB, 'Use the panel labels and the two device consoles. A light alone cannot clear the ticket.'],
      goal: goalB, done: complete,
      explain: { q: 'What did the port readings or cable test tell you? Which final check showed that the right device was connected?' },
      check: { q: 'What failed at this rack?', options: [
        { text: 'The cord used the serial console.', fault: 'serial' },
        { text: 'The router had been fixed at 100 Mb/s full duplex.', fault: 'forced' },
        { text: 'The switch uplink was shut down.', fault: 'disabled' },
        { text: 'The uplink was missing its front cord.', fault: 'missing-cord' },
        { text: 'The cord used a spare switch port.', fault: 'spare' },
      ] },
      reveal: {
        serial: 'The console jack provides no Ethernet link. Unplug P12, then select P11 and P13. ' + verifyB,
        'missing-cord': 'The open end is at the panel. Connect P11 and P13. ' + verifyB,
        disabled: 'Gi0/3 is administratively down. On SW1 run enable, configure terminal, interface g0/3, no shutdown and end. ' + verifyB,
        forced: 'R1 and SW1 disagree on duplex. On R1 use enable, configure terminal, interface g0/0, speed auto, duplex auto and end. ' + verifyB,
        spare: 'The occupied port is a spare on another network. Unplug P14 and connect P11 to P13. ' + verifyB,
      },
    },
  ],
  summary: ['Trace a labeled run through a patch panel. Distinguish disabled, notconnect and connected.',
    'Compare a fresh TDR result with the known length to a jack. Inspect the area it identifies.',
    'Check speed and duplex at both ends. Prove local and upstream service separately.'],
};
