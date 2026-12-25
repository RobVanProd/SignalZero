// Practicals for objective 5.2: read a cable tester, read the ports of a switch, share out the watts.
import { POE } from '../facts.js';

const db = v => `${v < 0 ? '\u2212' : v > 0 ? '+' : ''}${Math.abs(v).toFixed(1)}`;
const ABC = ['A', 'B', 'C'];

// ------------------------------------------------------------------ cable-bench
const FAULT = {
  good: 'nothing, the cable is good', open: 'a wire does not arrive (open)', short: 'two wires touch (short)', reversed: 'two wires of one pair are swapped', crossed: 'two whole pairs are swapped',
  split: 'wires 3 and 6 are not twisted together (split)', next: 'the pairs are untwisted too far at one end', long: 'the cable exceeds the maximum length',
};
const FIX = {
  rack: 'new connector or jack at the rack', far: 'new connector or jack at the far end', cable: 'new cable', same: 'wire one end like the other', both: 're-terminate both ends, pair by pair', between: 'a switch in between, or fiber', none: 'nothing, look elsewhere',
};
const WAYS = ['the front desk', 'the camera at the gate', 'the meeting room', 'the archive', 'the loading dock', 'the lab', 'the ticket office', 'the break room'];
const PAIRS = [[1, 2], [3, 6], [4, 5], [7, 8]];
const pairName = p => p.join('-');
const VISIBLE = ['open', 'short', 'reversed', 'crossed'], HIDDEN = ['split', 'next', 'long', 'good'];

function cable(rng, kind, to) {
  const len = kind === 'long' ? rng.int(1180, 1460) / 10 : rng.int(190, 860) / 10;
  const c = { kind, to, lengths: PAIRS.map(() => Math.round((len + rng.int(-4, 4) * len / 1000) * 10) / 10), pins: [], next: [rng.int(352, 468) / 10, rng.int(352, 468) / 10], worst: rng.some(PAIRS, 2).map(pairName).join(' to '), loss: Math.round((len * 0.21 + 0.9) * 10) / 10 };
  if (kind === 'open' || kind === 'short') {
    const i = rng.int(0, 3);
    c.at = rng.pick(['rack', 'far', 'cable']);
    c.pins = kind === 'open' && rng.chance(0.5) ? [rng.pick(PAIRS[i])] : PAIRS[i];
    c.pair = pairName(PAIRS[i]);
    if (c.at === 'rack') c.lengths[i] = rng.int(2, 7) / 10;
    if (c.at === 'cable') c.lengths[i] = Math.round(len * rng.int(25, 75) / 10) / 10;
    c.where = c.lengths[i];
  }
  if (kind === 'reversed') c.pins = rng.pick(PAIRS);
  if (kind === 'crossed') c.pins = [1, 2, 3, 6];
  if (kind === 'split') { c.next = [rng.int(138, 214) / 10, rng.int(138, 214) / 10]; c.worst = '3-6 to 4-5'; }
  if (kind === 'next') { c.at = rng.pick(['rack', 'far']); c.next[c.at === 'rack' ? 0 : 1] = rng.int(182, 274) / 10; }
  c.fix = { good: 'none', open: c.at, short: c.at, reversed: 'same', crossed: 'same', split: 'both', next: c.at, long: 'between' }[kind];
  return c;
}

const faultWhy = c => ({
  good: 'All eight wires arrive, the noise is far below the signal at both ends, and the loss is within the limit.',
  open: c.pins.length > 1 ? `The lines of pins ${c.pins.join(' and ')} stop in the middle.` : `The line of pin ${c.pins[0]} stops in the middle.`, short: `Wires ${c.pins.join(' and ')} are joined on the map.`,
  reversed: `Only wires ${c.pins.join(' and ')} cross, and they are one pair.`, crossed: 'The pair 1-2 arrives at 3-6, and 3-6 arrives at 1-2.',
  split: 'The map is perfect, yet NEXT fails at both ends, between 3-6 and 4-5. The wires that work as a pair are not twisted with each other.',
  next: `The map is perfect, and NEXT fails at one end only: ${c.next[c.at === 'rack' ? 0 : 1]} dB, and 30.1 are needed.`,
  long: `${Math.max(...c.lengths)} m. The limit for copper is 100 m, and the loss of ${c.loss} dB is above the limit of 24.0.`,
}[c.kind]);
const fixWhy = c => ({
  good: 'The cable carries what it should. The fault is somewhere else: port, device or setting.',
  reversed: 'One end does not follow the same order as the other. Re-terminate that end.', crossed: 'One end is T568A and the other T568B. Give both the same order.',
  split: 'Both ends have the same mistake, so the map looks right. Both must be wired again: 1-2, 3-6, 4-5, 7-8.', next: `The mistake is at the end where NEXT failed: ${c.at === 'rack' ? 'at the rack' : 'at the far end'}. There the pairs must stay twisted up to the contacts.`,
  long: 'No new connector makes it shorter. A switch sends out a fresh signal, and fiber reaches farther.',
}[c.kind] || { rack: `The pair ${c.pair} ends after ${c.where} m. That is in the connector or jack at the rack.`, far: `The pair ${c.pair} is as long as the others, ${c.where} m. So the fault is at the far end.`, cable: `The pair ${c.pair} ends after ${c.where} m, and the others are much longer. The fault is inside the cable.` }[c.at]);

// ------------------------------------------------------------------ interface-evidence
const CAUSES = {
  crc: ['a cable that damages frames', 'replace the patch cable'],
  pair: ['an open wire pair', 'replace the patch cable'],
  duplex: ['a duplex mismatch', 'set both ends to auto'],
  giant: ['jumbo frames from the other end', 'set the same MTU at both ends'],
  drop: ['more traffic than the link can carry', 'add bandwidth'],
  admin: ['a port that was shut by hand', 'find out why someone shut it'],
  err: ['a port that the switch has shut', 'remove the connected device'],
  susp: ['a bundle missing at the other end', 'enable LACP at the other end'],
  weak: ['too little light', 'clean the connectors'],
  dark: ['two strands swapped', 'swap the strands at one end'],
  strong: ['too much light', 'install an attenuator'],
  xmis: ['two modules that do not match', 'use the same module at both ends'],
};
const COUNT = ['crc', 'pair', 'duplex', 'giant', 'drop'], WORD = ['admin', 'err', 'susp'], LIGHT = ['weak', 'dark', 'strong', 'xmis'];
const DESKS = ['the front desk', 'the print room', 'the server room', 'the workshop', 'the counter', 'the storeroom', 'the shift office', 'the control desk'];
const HALLS = ['the east hall', 'the pump house', 'the crane hall', 'the ferry terminal', 'the boiler house'];

const copper = (p, o = {}) => [ // p.calm: the rate of a port without much to do
  `${p.name} is ${o.is || 'up'}, line protocol is ${o.word ? `down (${o.word})` : 'up (connected)'}`,
  ...(o.word ? [] : [
    `  ${o.duplex || 'Full'}-duplex, ${o.speed || 1000}Mb/s, media type is 10/100/1000BaseTX`,
    '  Last clearing of "show interface" counters 00:15:02',
    `  Input queue: 0/75/0/0 (size/max/drops/flushes); Total output drops: ${o.drops || 0}`,
    `  5 minute output rate ${o.rate || p.calm} bits/sec, ${Math.round((o.rate || p.calm) / 9600)} packets/sec`,
    `     ${o.runts || 0} runts, ${o.giants || 0} giants, 0 throttles`,
    `     ${(o.runts || 0) + (o.giants || 0) + (o.crc || 0)} input errors, ${o.crc || 0} CRC, 0 frame, 0 overrun, 0 ignored`,
    `     ${o.late || 0} output errors, ${o.coll || 0} collisions, 1 interface resets`,
    `     0 babbles, ${o.late || 0} late collision, 0 deferred`,
  ]),
].join('\n');
const optic = (p, o) => [
  '                                             Optical   Optical', '             Temperature  Voltage  Current   Tx Power  Rx Power', 'Port         (Celsius)    (Volts)  (mA)      (dBm)     (dBm)', '---------    -----------  -------  --------  --------  --------',
  `${p.short.padEnd(13)}  ${o.temp}       3.28      ${o.ma}   ${o.tx.toFixed(1).padStart(7)}   ${o.rx.toFixed(1).padStart(7)}`,
].join('\n');

/** One port with one fault: what the switch prints, and what else is known about it. */
function evidence(rng, kind, i, used) {
  const light = LIGHT.includes(kind);
  const short = light ? `Te0/${i + 1}` : `Gi0/${used.int(i)}`;
  const p = { kind, short, name: light ? `TenGigabitEthernet0/${i + 1}` : `GigabitEthernet${short.slice(2)}`, to: rng.pick(light ? HALLS : DESKS), calm: rng.int(210, 6900) * 1000 };
  const n = rng.int(1200, 39000);
  const opt = { temp: (rng.int(290, 340) / 10).toFixed(1), ma: (rng.int(320, 350) / 10).toFixed(1), tx: -rng.int(16, 28) / 10 };
  const far = -rng.int(16, 28) / 10;
  const make = {
    crc: () => ({ text: copper(p, { crc: n }), n }),
    pair: () => ({ text: copper(p, { speed: 100 }), note: 'Port and device both support 1 Gbps, and both are set to auto.' }),
    duplex: () => { const late = Math.round(n / 3); return { text: copper(p, { duplex: 'Half', speed: 100, coll: n, late }), n: late, note: 'The port is set to auto. The device is an old controller with fixed settings.' }; },
    giant: () => ({ text: copper(p, { giants: n }), n }),
    drop: () => { const rate = rng.int(958, 993) * 1e6, lost = rng.int(1400, 9800); return { text: copper(p, { drops: lost, rate }), n: lost, rate }; },
    admin: () => ({ text: copper(p, { is: 'administratively down', word: 'disabled' }) }),
    err: () => ({ text: `${copper(p, { is: 'down', word: 'err-disabled' })}\n\n%PM-4-ERR_DISABLE: bpduguard error detected on ${short}, putting ${short} in err-disable state` }),
    susp: () => ({ text: `${copper(p, { word: 'suspended' })}\n\n%EC-5-L3DONTBNDL2: ${short} suspended: LACP currently not enabled on the remote port.` }),
    weak: () => { const rx = -rng.int(152, 196) / 10; return { text: optic(p, { ...opt, rx }), rx, note: 'Both ends have a 10GBASE-LR module. It works with levels from \u221214.4 to +0.5 dBm. The link worked for a year, until the panel was moved last week.' }; },
    dark: () => ({ text: optic(p, { ...opt, rx: -40 }), note: `The link is new. Both ends have a 10GBASE-LR module. The other end sends ${db(far)} dBm and receives \u221240.0 dBm, too.` }),
    strong: () => { const rx = rng.int(8, 21) / 10; return { text: optic(p, { ...opt, tx: rng.int(18, 34) / 10, rx }), rx, note: `Both ends have a 10GBASE-ER module, made for 40 km. It works with levels from \u221215.8 to \u22121.0 dBm. The link is ${rng.int(3, 9) * 100} m long.` }; },
    xmis: () => ({ text: optic(p, { ...opt, rx: -rng.int(310, 366) / 10 }), note: `The module here is a 10GBASE-LR (1310 nm). The module at the other end is a 10GBASE-SR (850 nm). Both send.` }),
  }[kind]();
  return { ...p, ...make };
}
const portWhy = e => ({
  crc: `${e.n} frames arrived with a wrong checksum in 15 minutes, and speed and duplex are right.`, pair: 'All counters are clean, but the link runs at 100 Mbps. 1 Gbps needs four pairs, 100 Mbps only two.',
  duplex: `The port runs at half duplex and counts ${e.n} late collisions. The controller has fixed settings and gave no answer, so the port had to assume half.`, giant: `${e.n} frames were longer than this port accepts, and nothing else is wrong.`,
  drop: `No damaged frames, but ${e.n} frames found no room in the queue. The port sends ${Math.round(e.rate / 1e6)} Mbps, and 1,000 is the limit.`, admin: '"Administratively down" means that somebody typed `shutdown`.',
  err: 'The log names BPDU guard: somebody has connected a switch.', susp: 'The log says it: LACP is not enabled on the port at the other end.',
  weak: `${db(e.rx || 0)} dBm arrives, and the module needs at least \u221214.4.`, dark: 'Both ends send, and neither receives anything. So transmit meets transmit.', strong: `${db(e.rx || 0)} dBm arrives, and the module takes at most \u22121.0.`, xmis: 'The two modules use light of different wavelengths. Each sends what the other cannot read.',
}[e.kind]);
const doWhy = {
  crc: 'It is the part most likely to be damaged, and the quickest to replace.', pair: 'A good cable has four working pairs, and the link comes back at 1 Gbps.', duplex: 'If both ends negotiate, both choose full duplex.', giant: 'Both ends of a link must agree on the largest frame size.',
  drop: 'The frames are healthy. Only more bandwidth helps: a faster link or a second one.', admin: 'There was a reason. If it is gone, `no shutdown` re-enables the port.', err: 'As long as that switch is connected, the port will be shut again. Once it is gone, enter `shutdown` and `no shutdown`.', susp: 'A bundle needs both ends. The port then comes up by itself.',
  weak: 'Connectors were pulled and put back last week. Dirt is the first suspect, and cleaning takes two minutes.', dark: 'At one end only. Two swaps would cancel each other out.', strong: 'It takes away a fixed amount of light.', xmis: 'Both ends need the same standard.',
};

// ------------------------------------------------------------------ poe-budget
const WATT = { 1: 4, 2: 7, 3: 15.4, 4: 30, 5: 45, 6: 60, 7: 75, 8: 90 };
const LOADS = { 1: ['desk phone', 'door reader'], 2: ['desk phone with a color screen', 'small camera'], 3: ['camera', 'small access point'], 4: ['access point', 'pan-tilt-zoom camera'], 5: ['video phone'], 6: ['access point with four radios'], 7: ['laptop dock'], 8: ['information display'] };
const std = p => `${p.name} (${p.std}${p.std === '802.3bt' ? `, type ${p.type}` : ''})`;
const SUPPLY = [45, 62, 75, 95, 124, 150, 185, 240, 370];
const RUNS = 'gets power', EMPTY = 'dark: budget exceeded', WEAK = 'dark: port limit exceeded';
const w1 = v => String(Math.round(v * 10) / 10);
const sum = list => list.reduce((a, l) => a + WATT[l.cls], 0);

function share(sw) { // the rule of the task, port by port
  let left = sw.budget;
  return sw.loads.map(l => {
    const w = WATT[l.cls], before = left;
    if (w > sw.max) return { ...l, w, before, state: WEAK };
    if (w > left + 1e-9) return { ...l, w, before, state: EMPTY };
    left -= w;
    return { ...l, w, before, state: RUNS };
  });
}

export default [
  {
    id: 'cable-bench', title: 'Three cables on the test bench', on: ['term', 'txrx', 'xtalk', 'atten', 'cat'], minutes: 8, exam: true,
    make(rng) {
      const seen = rng.pick(VISIBLE), hidden = rng.pick(HIDDEN);
      const third = rng.pick([...VISIBLE, ...HIDDEN].filter(k => k !== seen && k !== hidden));
      const to = rng.some(WAYS, 3);
      return { cables: rng.shuffle([seen, hidden, third]).map((k, i) => cable(rng, k, to[i])) };
    },
    brief: () => ['An electrician has run three Cat 5e cables from a rack. None of them has been used yet. The tester was connected at the rack. It prints a wire map, the length of each pair, and what it measured at 100 MHz.', 'Say what is wrong with each cable and what you would do about it. The map shows which wire has a fault, and the lengths show where it is. Less than 1 m from one end means the connector or jack at that end. If the wires do not arrive as they should, the tester skips the other measurements.'],
    shows: d => d.cables.map((c, i) => ({
      title: `Cable ${ABC[i]}: rack to ${c.to}`, body: [
        { fig: 'cable-wiremap', args: { kind: c.kind === 'split' ? 'split' : ['open', 'short', 'reversed', 'crossed'].includes(c.kind) ? c.kind : 'ok', pins: c.pins, ends: ['rack', 'far end'] } },
        { table: { title: 'Length of each pair, measured from the rack', cols: PAIRS.map(p => `Pair ${pairName(p)}`), rows: [c.lengths.map(v => `${v.toFixed(1)} m`)] } },
        { table: { cols: ['Measured', 'Value', 'Limit'], rows: VISIBLE.includes(c.kind) ? [['NEXT at the rack', 'not measured', 'at least 30.1 dB'], ['NEXT at the far end', 'not measured', 'at least 30.1 dB'], ['Insertion loss', 'not measured', 'at most 24.0 dB']]
          : [['NEXT at the rack', `${c.next[0].toFixed(1)} dB (${c.worst})`, 'at least 30.1 dB'], ['NEXT at the far end', `${c.next[1].toFixed(1)} dB (${c.worst})`, 'at least 30.1 dB'], ['Insertion loss', `${c.loss.toFixed(1)} dB`, 'at most 24.0 dB']] } },
      ],
    })),
    form: d => [
      ...d.cables.flatMap((c, i) => [{ key: `fault${i}`, label: `Cable ${ABC[i]}: what is wrong?`, pick: Object.values(FAULT) }, { key: `fix${i}`, label: `Cable ${ABC[i]}: what do you do?`, pick: Object.values(FIX) }]),
      { key: 'lamps', label: 'A simple tester has eight LEDs. It only tests continuity: whether each wire arrives at its pin. Which of the cables would pass?', many: d.cables.map((c, i) => `Cable ${ABC[i]}`) },
    ],
    key: d => ({ ...Object.fromEntries(d.cables.flatMap((c, i) => [[`fault${i}`, FAULT[c.kind]], [`fix${i}`, FIX[c.fix]]])), lamps: d.cables.map((c, i) => (VISIBLE.includes(c.kind) ? null : `Cable ${ABC[i]}`)).filter(Boolean) }),
    why: d => ({ ...Object.fromEntries(d.cables.flatMap((c, i) => [[`fault${i}`, faultWhy(c)], [`fix${i}`, fixWhy(c)]])), lamps: 'Such a tester only sees where a wire comes out. It knows nothing about noise, loss or length.' }),
  },

  {
    id: 'interface-evidence', title: 'Five ports, five faults', on: ['crc', 'giant', 'drop', 'admin', 'err', 'susp', 'xmis', 'xsig', 'txrx', 'term'], minutes: 9, exam: true,
    make(rng) {
      const kinds = [...rng.some(COUNT, 2), rng.pick(WORD), rng.pick(LIGHT)];
      kinds.push(rng.pick([...COUNT, ...WORD, ...LIGHT].filter(k => !kinds.includes(k))));
      const nums = rng.some(Array.from({ length: 22 }, (_, i) => i + 2), 5);
      const list = rng.shuffle(kinds).map((k, i) => evidence(rng, k, i, { int: q => nums[q] }));
      const taken = new Set(); // two ports never lead to the same place
      for (const e of list) { while (taken.has(e.to)) e.to = rng.pick(LIGHT.includes(e.kind) ? HALLS : DESKS); taken.add(e.to); }
      return { ports: list };
    },
    brief: () => ['Five ports of a switch at the waterworks have problems, each for a different reason. All counters were cleared 15 minutes ago.', 'Use the evidence to identify the cause of each problem, and decide what to do FIRST.'],
    shows: d => d.ports.map(e => ({ title: `${e.short}: to ${e.to}`, body: [{ term: e.text, note: e.note || undefined }] })),
    form: d => [{ grid: { cols: ['Port', 'What is the cause?', 'What do you do first?'], rows: d.ports.map((e, i) => [e.short, { key: `cause${i}`, pick: Object.values(CAUSES).map(c => c[0]) }, { key: `do${i}`, pick: [...new Set(Object.values(CAUSES).map(c => c[1]))] }]) } }],
    key: d => Object.fromEntries(d.ports.flatMap((e, i) => [[`cause${i}`, CAUSES[e.kind][0]], [`do${i}`, CAUSES[e.kind][1]]])),
    why: d => Object.fromEntries(d.ports.flatMap((e, i) => [[`cause${i}`, portWhy(e)], [`do${i}`, doWhy[e.kind]]])),
  },

  {
    id: 'poe-budget', title: 'Who gets power?', on: ['budget', 'poestd'], minutes: 7, exam: true,
    make(rng) {
      for (;;) {
        const p = rng.pick([POE[0], POE[1], POE[1]]);
        const weak = p.type === 1 ? 4 : 5; // the first class this port cannot feed
        const small = p.type === 1 ? [1, 2, 3, 3] : [1, 2, 3, 4, 4];
        const cls = rng.shuffle([rng.int(weak, 8), ...Array.from({ length: 7 }, () => rng.pick(small))]);
        const names = {};
        const loads = cls.map((c, i) => { const what = rng.pick(LOADS[c]); names[what] = (names[what] || 0) + 1; return { port: i + 1, cls: c, what }; });
        const sw = { std: p.std, max: p.port, budget: rng.pick(p.type === 1 ? [45, 62, 75] : [62, 95, 124, 150]), loads };
        const out = share(sw);
        const dark = out.filter(l => l.state === EMPTY);
        const need = sum(loads.filter(l => WATT[l.cls] <= p.port));
        const sizes = SUPPLY.filter(s => s > sw.budget).slice(0, 4);
        // one to three without watts, and one behind them that still fits: otherwise the rule would not matter
        if (!dark.length || dark.length > 3 || !out.some(l => l.state === RUNS && l.port > dark[0].port) || !sizes.some(s => s >= need) || sizes[0] >= need && rng.chance(0.5)) continue;
        return { ...sw, sizes, need, far: loads.find(l => WATT[l.cls] > p.port).port };
      }
    },
    brief: d => [
      `A ticket office has a new switch with 8 PoE ports. Each port supports ${std(POE.find(p => p.std === d.std))} and supplies at most ${d.max} W. The power budget is ${d.budget} W for all ports together.`,
      { h: 'How this switch allocates its power' },
      { ol: ['A device that needs more power than one port can supply stays dark, no matter how much is left.', 'The other ports are served one by one, from the lowest number up.', 'For each device, the switch sets aside the full amount of its class, even if the device uses less.', 'If that is more than what is left, the device gets nothing, and the switch continues with the next port.'] },
      'Determine what happens when the switch is turned on.',
    ],
    shows: () => ({ title: 'What the switch sets aside', body: [{ table: { cols: ['Class of the device', 'Watts at the port'], rows: Object.entries(WATT).map(([c, w]) => [`class ${c}`, `${w} W`]) } }] }),
    form: d => [
      { grid: { cols: ['Port', 'Device', 'What happens?'], rows: d.loads.map(l => [String(l.port), `${l.what}, class ${l.cls}`, { key: `p${l.port}`, pick: [RUNS, EMPTY, WEAK] }]) } },
      { key: 'used', label: 'How many watts does the switch set aside in total?', type: 'number', hint: 'watts' },
      { key: 'std', label: `The device on port ${d.far} needs power, too. Which is the lowest PoE standard that is sufficient for it?`, pick: POE.map(std) },
      { key: 'supply', label: `The device on port ${d.far} gets an injector of its own. Which is the smallest power supply that lets the switch power all the others?`, pick: d.sizes.map(s => `${s} W`) },
    ],
    key: d => {
      const out = share(d);
      return { ...Object.fromEntries(out.map(l => [`p${l.port}`, l.state])), used: w1(sum(out.filter(l => l.state === RUNS))), std: std(POE.find(p => p.port >= WATT[d.loads[d.far - 1].cls])), supply: `${d.sizes.find(s => s >= d.need)} W` };
    },
    why: d => {
      const out = share(d), runs = out.filter(l => l.state === RUNS), far = d.loads[d.far - 1];
      return {
        ...Object.fromEntries(out.map(l => [`p${l.port}`, l.state === WEAK ? `Class ${l.cls} needs ${l.w} W, and one port supplies at most ${d.max} W.` : l.state === RUNS ? `${w1(l.before)} W was left, and class ${l.cls} takes ${l.w} W. ${w1(l.before - l.w)} W remains.` : `Class ${l.cls} needs ${l.w} W, and only ${w1(l.before)} W was left.`])),
        used: `${runs.map(l => l.w).join(' + ')} = ${w1(sum(runs))} W.`,
        std: `Class ${far.cls} takes ${WATT[far.cls]} W at the port. The standards supply 15.4, 30, 60 and 90 W.`,
        supply: `Without port ${d.far} the devices need ${w1(d.need)} W together. ${d.sizes.find(s => s >= d.need)} W is the first size that is enough.`,
      };
    },
  },
];
