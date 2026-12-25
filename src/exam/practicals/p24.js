// Practicals for objective 2.4.
import { RACK, unitY } from '../figures/f24.js';

// ------------------------------------------------------------------ rack-plan: one rack, from the weights to the air
const PLACES = ['The harbor office', 'The tram depot', 'The city library', 'The town hall', 'The waterworks', 'The hospital laboratory'];
const GEAR = ['UPS', 'Storage array', 'New server', 'Switch'], BLANK = 'Blanking panel';
// heaviest first: the order from the bottom of the rack to the top. A UPS with lithium batteries can be lighter than a storage full of disks.
const ORDERS = [['UPS', 'Storage array', 'New server'], ['UPS', 'New server', 'Storage array'], ['Storage array', 'UPS', 'New server'], ['Storage array', 'New server', 'UPS']];
const CIRCUITS = [[15, 120], [20, 120], [30, 120], [15, 208], [20, 208]];
const may = ([a, v]) => Math.round(a * v * 0.8);
const grade = (w, c) => (w <= may(c) ? 'ok' : w <= c[0] * c[1] ? 'tight' : 'over');
const near = (w, c) => Math.min(Math.abs(w - may(c)), Math.abs(w - c[0] * c[1])) < 40; // no hair's breadth cases
const VERDICT = { ok: 'Yes, as a continuous load', tight: 'Only for a short time, not continuously', over: 'No, it is more than the breaker carries' };
const CAUSE = { switch: 'The switch blows hot air into it', gap: 'Hot air flows back through an open unit', row: 'The next row blows its hot air into it', none: 'No cold air gets into the room' };
const FANS = { r: 'port-side exhaust', l: 'port-side intake' };
const num = n => n.toLocaleString('en-US');
const amount = n => ({ test: s => Number(s.replace(/[^\d.]/g, '')) === n, show: num(n) });
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const units = g => (g.h > 1 ? `Units ${g.u} to ${g.u + g.h - 1}` : `Unit ${g.u}`);
const ALL = 28; // pixels per unit, so that a pick list fits into one

/** The rack from the bottom up: what is in it, and the free spaces with what belongs there. */
function layout(rng, order, s) {
  const high = { UPS: s, 'Storage array': s, 'New server': 5 - s, Switch: 1, [BLANK]: 1 };
  const gap = want => ({ gap: true, h: high[want], want }), has = (name, h, face) => ({ name, h, face });
  const [r1, r2] = rng.shuffle([has('Router', 1, 'router'), has('Firewall', 1, 'router')]);
  const patch = has('Patch panel', 1, 'panel'), fiber = has('Fiber panel', 1, 'fiber'), sw = gap('Switch'), blank = gap(BLANK);
  const middle = rng.pick([[gap(order[1]), r1, blank, r2, gap(order[2])], [blank, r1, gap(order[1]), r2, gap(order[2])], [gap(order[1]), r1, gap(order[2]), r2, blank]]);
  // The free unit that stays empty must not touch the patch panel, or the switch could go there as well.
  const tops = [[fiber, sw, patch], [fiber, patch, sw], [patch, sw, fiber]];
  const top = rng.pick(middle[4] === blank ? tops.slice(0, 2) : tops);
  let u = 1;
  const all = [gap(order[0]), has('Old server', 2, 'server'), ...middle, ...top].map(x => { const at = { ...x, u }; u += x.h; return at; });
  return { units: u - 1, fixed: all.filter(x => !x.gap), gaps: all.filter(x => x.gap).map(({ u: at, h, want }) => ({ u: at, h, want })), high };
}

export default [
  {
    id: 'rack-plan', title: 'One rack: space, power and airflow', on: ['rack', 'load', 'volt', 'ups', 'air'], minutes: 11, exam: true,
    make(rng) {
      const s = rng.pick([2, 3]), order = rng.pick(ORDERS), rack = layout(rng, order, s);
      const lead = order[0] === 'UPS';
      const kg = Object.fromEntries(order.map((n, i) => [n, rng.int(...(i === 0 ? (lead ? (s === 3 ? [46, 55] : [38, 44]) : s === 3 ? [37, 43] : [29, 33]) : i === 1 ? (s === 3 ? [28, 33] : [23, 27]) : s === 3 ? [19, 24] : [17, 20]))]));
      const want = rng.pick(['ok', 'tight', 'over']);
      const first = rng.pick([600, 700, 800]), rows = Array.from({ length: 6 }, (_, i) => first + i * 400);
      let old, add, load, fit = [];
      for (let n = 0; n < 400 && !fit.length; n++) {
        old = { 'Old server': rng.int(28, 42) * 10, Router: rng.int(4, 9) * 10, Firewall: rng.int(6, 12) * 10 };
        add = { 'Storage array': rng.int(38, 64) * 10, 'New server': rng.int(34, 72) * 10, Switch: rng.int(14, 46) * 10 };
        load = sum(old) + sum(add);
        fit = rows.every(r => Math.abs(r - load) >= 30) ? CIRCUITS.filter(c => grade(load, c) === want && !near(load, c)).sort((a, b) => may(a) - may(b)).slice(0, 2) : [];
      }
      const base = rng.int(18, 32), runs = p => base * (1000 / p) ** (lead ? 1.3 : 1.1); // lead loses more at a high load than lithium
      const table = rows.map(p => [p, Math.round(runs(p))]);
      const i = rows.findIndex(p => p > load), have = table[i][1], more = table[i - 1][1];
      const need = rng.chance(0.5) ? Math.max(2, have - rng.int(1, 3)) : Math.max(have + 2, Math.min(more, Math.ceil(runs(load)) + 1));
      const gear = rng.shuffle(GEAR.map(n => ({ n, name: n === 'UPS' ? `UPS, ${lead ? 'lead-acid' : 'lithium-ion'} batteries` : n, h: rack.high[n], w: add[n] ?? null, kg: n === 'Switch' ? rng.int(4, 7) : kg[n] })));
      return { place: rng.pick(PLACES), units: rack.units, fixed: rack.fixed, gaps: rack.gaps, order, gear, old, load, circuit: rng.pick(fit), table, need, fault: rng.pick(['switch', 'gap', 'row']), ports: rng.pick(['l', 'r']), temp: rng.int(30, 36) };
    },
    brief: d => [`${d.place} is getting four new devices for a rack that is already half full. You plan the work before anyone lifts anything.`, 'Decide what goes into each free space. Then check the circuit and the UPS. At the end, look at the second rack in the room: it overheats, and nobody knows why.'],
    shows: d => [
      { title: 'New devices', body: [
        { table: { cols: ['Device', 'Height', 'Watts', 'Weight'], rows: d.gear.map(g => [g.name, `${g.h}U`, g.w === null ? 'powers the rest' : `${g.w} W`, `${g.kg} kg`]) } },
        'The heaviest at the bottom, then upward by weight. Short patch cords. No open units. What is already in the rack stays where it is.',
      ] },
      { title: 'Power', body: [
        `Already in the rack: ${Object.entries(d.old).map(([n, w]) => `${n.toLowerCase()} ${w} W`).join(', ')}. The panels need no power.`,
        `The rack gets one circuit, ${d.circuit[0]} A at ${d.circuit[1]} V. The UPS is plugged into it and powers everything else. Ignore the small losses in the UPS itself.`,
        { table: { title: 'Runtime of the UPS', cols: ['Load', 'Minutes'], rows: d.table.map(([p, t]) => [`${num(p)} W`, String(t)]) } },
        `There is no generator. All servers together need ${d.need} minutes to shut down.`,
      ] },
      { title: 'The second rack, from the side', body: [{ fig: 'airflow-side', args: { fault: d.fault, temp: d.temp, ports: d.ports }, cap: 'The arrows show the airflow. The small squares on the switch are its ports.' }] },
    ],
    form: d => [
      'What belongs in the free spaces?',
      { fig: 'rack-elevation', args: { units: d.units, U: ALL, items: [...d.fixed, ...d.gaps.map(g => ({ u: g.u, h: g.h, name: `free, ${g.h}U`, cls: 'fd l dash' }))] },
        // the lists stand far enough to the left to be in view on a phone
        spots: [...d.gaps].reverse().map(g => ({ key: `place-${g.u}`, label: units(g), x: RACK.x + 152, y: unitY(d.units, g.u, g.h, ALL) + (g.h * ALL) / 2, w: 164, pick: [...GEAR, BLANK] })) },
      { key: 'load', label: 'What is the total electrical load on the UPS?', type: 'number', hint: 'watts' },
      { key: 'limit', label: 'What is the maximum continuous load of the circuit?', type: 'number', hint: 'watts' },
      { key: 'verdict', label: 'Is the circuit sufficient for this load?', pick: [VERDICT.ok, VERDICT.tight, VERDICT.over] },
      { key: 'minutes', label: 'According to the table, what runtime can you safely count on in a power outage?', type: 'number', hint: 'minutes' },
      { key: 'enough', label: 'Is that enough to shut down all servers?', pick: ['yes', 'no'] },
      { key: 'cause', label: 'The second rack: why is the air in the cold aisle so warm?', pick: Object.values(CAUSE) },
      { key: 'fans', label: 'Which fans does the switch in the second rack need?', pick: [FANS.r, FANS.l] },
    ],
    key: d => ({
      ...Object.fromEntries(d.gaps.map(g => [`place-${g.u}`, g.want])),
      load: amount(d.load), limit: amount(may(d.circuit)), verdict: VERDICT[grade(d.load, d.circuit)],
      minutes: amount(d.table.find(([p]) => p > d.load)[1]), enough: d.table.find(([p]) => p > d.load)[1] >= d.need ? 'yes' : 'no',
      cause: CAUSE[d.fault], fans: FANS[d.ports],
    }),
    why: d => {
      const [a, v] = d.circuit, i = d.table.findIndex(([p]) => p > d.load), [p, t] = d.table[i], g = Object.fromEntries(d.gear.map(x => [x.n, x])), twin = g.UPS.h;
      const place = { Switch: 'Right next to the patch panel, so the cords stay short.', [BLANK]: 'All four devices have their place. Left open, this unit would let hot air back to the front.' };
      d.order.forEach((n, k) => { place[n] = k === 0 ? `At ${g[n].kg} kg it is the heaviest of the four${n === 'Storage array' ? ', heavier than this UPS' : ''}. It goes at the bottom.` : g[n].h !== twin ? `It is ${g[n].h}U high, and this is the only space of that size.` : `It is ${g[n].h}U high like the space at the bottom, but at ${g[n].kg} kg it is not the heaviest. So it gets the upper one.`; });
      return {
        ...Object.fromEntries(d.gaps.map(x => [`place-${x.u}`, place[x.want]])),
        load: `${d.gear.filter(x => x.w !== null).map(x => x.w).join(' + ')} for the new devices, ${Object.values(d.old).join(' + ')} for the old ones.`,
        limit: `${a} A x ${v} V = ${num(a * v)} W. A continuous load may use 80 percent of that.`,
        verdict: { ok: `${num(d.load)} W is below the ${num(may(d.circuit))} W for a continuous load.`, tight: `${num(d.load)} W is less than the ${num(a * v)} W of the breaker, but more than the ${num(may(d.circuit))} W for a continuous load. Some of the devices need a second circuit.`, over: `${num(d.load)} W is more than the ${num(a * v)} W of the breaker. The rack needs a larger circuit or a second one.` }[grade(d.load, d.circuit)],
        minutes: `The table has no row for ${num(d.load)} W. Use the next higher load, ${num(p)} W: ${t} minutes. The lower one would promise too much.`,
        enough: `The UPS has a runtime of ${t} minutes, and the servers need ${d.need} minutes to shut down.`,
        cause: { switch: 'In the servers the air flows from cold to hot. In the switch the arrows point the other way.', gap: 'The arrow through the open unit points from the hot aisle to the cold one. A blanking panel closes the gap.', row: 'The next row has its back to the cold aisle. It has to be turned around, so that front faces front.' }[d.fault],
        fans: `The ports face the ${d.ports === 'r' ? 'hot aisle, so the air has to leave' : 'cold aisle, so the air has to come in'} on that side: ${FANS[d.ports]}.`,
      };
    },
  },
];
