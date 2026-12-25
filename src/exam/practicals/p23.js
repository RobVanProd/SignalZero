// Practicals for objective 2.3, wireless.
import { svg, text, line, rect, circle, path } from '../figures/kit.js';
import { CHANNELS } from '../facts.js';

const minus = n => `${n < 0 ? '−' : ''}${Math.abs(n)}`;
const list = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

// ==================================================================== wifi-survey: channel and power on a floor plan
// The radio model, simple on purpose and close enough to plan with:
//   signal at a point (dBm) = transmit power - loss over the distance - loss in every wall the straight line crosses
//   loss over the distance  = loss over the first meter + 30 * log10(meters): a furnished floor, not open air
//   first meter             = 40 dB at 2.4 GHz, 47 dB at 5 GHz
//   walls                   = light 3 and 4 dB, brick 8 and 13 dB, metal-lined 30 and 35 dB (at 2.4 and 5 GHz)
// Doors, other floors, people and reflections are left out. Values are rounded to whole dB before they are compared,
// so what is judged is exactly what the table on the screen says.
//
// A plan works when every room gets NEED.signal or better at its cross, and the loudest access point there is
// NEED.apart dB louder than any other one on the same or an overlapping channel. PROBLEMS holds only cases in which
// the plans that work form a product: any accepted channel goes with any accepted power, whatever the other access
// points are set to within their accepted values. That is why each field can be marked by itself and still every plan
// that works is accepted. accepted() tries all plans, so the key never rests on that list alone.
const RADIO = { g24: { first: 40, wall: [3, 8, 30] }, g5: { first: 47, wall: [4, 13, 35] } };
const NEED = { signal: -67, apart: 20 };
const POWERS = [8, 11, 14, 17, 20];
const HOUSE = { g24: CHANNELS.g24.clear.map(String), g5: ['36 + 40', '44 + 48', '149 + 153', '157 + 161'] };
const OFFER = { g24: Array.from({ length: 11 }, (_, i) => String(i + 1)), g5: ['36 + 40', '44 + 48', '52 + 56', '60 + 64', '100 + 104', '108 + 112', '149 + 153', '157 + 161'] };

const walls = (x, y, w, h, k) => [[x, y, x + w, y, k], [x + w, y, x + w, y + h, k], [x + w, y + h, x, y + h, k], [x, y + h, x, y, k]];
/** Three floors, in meters. walls: x1, y1, x2, y2, kind (0 light, 1 brick, 2 metal-lined). closed: the cross in the metal-lined room. */
const FLOORS = {
  ward: { w: 44, h: 24, walls: [[0, 10, 44, 10, 0], [0, 14, 44, 14, 0], [11, 0, 11, 10, 0], [33, 0, 33, 10, 0], [33, 14, 33, 24, 0], ...walls(0, 0, 44, 24, 1), [22, 0, 22, 10, 1], ...walls(13, 14, 9, 10, 2)], cross: [[5.5, 5], [16.5, 5], [27.5, 5], [38.5, 5], [6.5, 19], [27.5, 19], [38.5, 19]], closed: [17.5, 19] },
  hall: { w: 44, h: 24, walls: [[20, 9, 44, 9, 0], [20, 14, 44, 14, 0], [32, 0, 32, 9, 0], ...walls(0, 0, 44, 24, 1), [20, 0, 20, 24, 1], ...walls(35, 14, 9, 10, 2)], cross: [[5, 5], [5, 19], [15, 12], [26, 4.5], [38, 4.5], [27.5, 19]], closed: [39.5, 19] },
  court: { w: 44, h: 26, walls: [[15, 0, 15, 8, 0], [29, 0, 29, 8, 0], [15, 18, 15, 26, 0], [0, 13, 15, 13, 0], ...walls(0, 0, 44, 26, 1), ...walls(15, 8, 14, 10, 1), ...walls(29, 13, 15, 13, 2)], cross: [[7.5, 6], [22, 4], [36.5, 6], [7.5, 20], [22, 22], [22, 13]], closed: [36.5, 20] },
};
/** Where the six access points hang, then the problems: which three are to be set, and channel (as an index) and power of the others. */
const PROBLEMS = [
  ['ward', 'g24', [[8, 16], [22.5, 11.5], [23.5, 19.5], [30.5, 16], [30.5, 8.5], [41, 2]], [['035', '001', 14, 11, 17], ['045', '012', 11, 11, 14], ['034', '001', 11, 17, 14]]],
  ['ward', 'g24', [[10, 11.5], [11, 19.5], [19, 12], [23.5, 8], [28, 2], [34.5, 2.5]], [['035', '001', 11, 17, 14]]],
  ['ward', 'g24', [[3, 19.5], [17.5, 8], [23.5, 12], [24, 3], [35, 3.5], [40.5, 11.5]], [['023', '012', 11, 11, 14], ['034', '012', 11, 14, 17], ['125', '012', 11, 17, 14]]],
  ['ward', 'g24', [[2, 6], [20, 11.5], [26, 8], [29, 15.5], [31.5, 2.5], [35.5, 15.5]], [['135', '012', 14, 17, 11], ['134', '010', 14, 11, 17], ['015', '012', 17, 11, 11]]],
  ['ward', 'g5', [[2, 11.5], [8.5, 7.5], [24, 5.5], [24.5, 12], [31, 11.5], [39.5, 16.5]], [['125', '010', 14, 17, 17], ['135', '012', 14, 14, 17], ['023', '001', 11, 14, 17]]],
  ['ward', 'g5', [[4.5, 21.5], [15, 2], [29, 12.5], [31.5, 21.5], [35, 16.5], [40.5, 21.5]], [['124', '001', 17, 11, 14], ['125', '010', 14, 11, 17], ['134', '010', 14, 11, 17]]],
  ['ward', 'g5', [[2, 16], [11, 12.5], [20, 5.5], [29.5, 16], [41.5, 21.5], [41.5, 12.5]], [['023', '001', 11, 14, 17], ['124', '012', 17, 11, 14]]],
  ['hall', 'g24', [[10.5, 3], [13, 16.5], [14.5, 8.5], [22, 10.5], [32, 17], [41.5, 12]], [['024', '012', 11, 14, 17], ['234', '010', 11, 14, 17], ['014', '010', 11, 14, 11]]],
  ['hall', 'g24', [[3.5, 16], [10, 3.5], [15, 15], [17, 6], [21.5, 21.5], [35.5, 10.5]], [['014', '010', 14, 17, 11], ['023', '001', 11, 17, 14], ['025', '010', 11, 14, 17]]],
  ['hall', 'g24', [[4.5, 8], [10.5, 17.5], [11, 7.5], [17.5, 5.5], [33.5, 15.5], [40, 10.5]], [['014', '012', 17, 14, 11], ['024', '010', 11, 14, 17], ['034', '011', 11, 17, 14]]],
  ['hall', 'g24', [[4, 13.5], [9, 2], [11, 11.5], [18, 5], [32.5, 15.5], [39, 11]], [['245', '001', 17, 11, 11], ['014', '012', 14, 11, 11], ['025', '012', 17, 14, 17]]],
  ['hall', 'g5', [[10, 2], [10.5, 22], [13.5, 15], [18.5, 5.5], [27.5, 16], [41.5, 4.5]], [['013', '001', 11, 14, 17], ['124', '010', 14, 11, 17], ['125', '010', 14, 11, 17]]],
  ['hall', 'g5', [[2, 2.5], [2, 9], [5, 21.5], [21.5, 5], [23.5, 11.5], [35.5, 11]], [['045', '001', 11, 17, 14], ['134', '010', 11, 17, 14], ['135', '001', 17, 14, 11]]],
  ['hall', 'g5', [[8, 16.5], [14.5, 2], [17, 16.5], [21.5, 7.5], [28, 11], [33, 16]], [['124', '010', 11, 14, 11], ['134', '010', 11, 14, 17], ['034', '012', 11, 14, 17]]],
  ['court', 'g24', [[2, 3.5], [10.5, 2], [18.5, 6], [25.5, 16], [26, 10], [27.5, 23]], [['025', '010', 17, 17, 11], ['125', '012', 17, 17, 11], ['024', '010', 14, 17, 14]]],
  ['court', 'g24', [[11, 23.5], [13, 8.5], [16.5, 2], [18.5, 11.5], [24.5, 16.5], [25.5, 9.5]], [['124', '001', 14, 11, 17], ['023', '012', 11, 14, 17], ['025', '012', 11, 11, 11]]],
  ['court', 'g24', [[4.5, 15.5], [8, 24], [17.5, 19.5], [18, 2], [25.5, 21.5], [27.5, 6.5]], [['024', '001', 11, 14, 11], ['135', '012', 14, 14, 17], ['012', '011', 11, 14, 17]]],
  ['court', 'g24', [[10, 23.5], [16.5, 12], [26, 22.5], [26.5, 13.5], [34.5, 10], [40.5, 7.5]], [['013', '012', 11, 14, 17], ['134', '012', 14, 11, 17], ['025', '011', 14, 17, 11]]],
  ['court', 'g5', [[7, 22.5], [9, 15], [13.5, 11], [22.5, 10], [30.5, 5.5], [38, 2]], [['034', '012', 14, 11, 17], ['124', '010', 11, 14, 17]]],
  ['court', 'g5', [[3.5, 16], [7.5, 23.5], [12.5, 19], [18.5, 2], [26, 2], [27, 13.5]], [['024', '010', 11, 17, 14], ['135', '010', 17, 17, 17], ['234', '011', 17, 14, 11]]],
  ['court', 'g5', [[3.5, 17], [8.5, 9.5], [12.5, 5], [16.5, 16], [25, 10.5], [33, 9]], [['123', '011', 17, 11, 14]]],
].flatMap(([floor, band, at, all]) => all.map(([free, ch, ...power]) => ({ floor, band, at, free, ch, power })));

/** Whose floor it is. rooms: in the order of the crosses. old: what knows only 2.4 GHz there. now: what runs on 5 GHz. */
const SITES = {
  ward: [
    { site: 'The hospital', where: 'on its second floor', rooms: ['Ward 1', 'Ward 2', 'Ward 3', 'Reception', 'Pharmacy', 'Staff room', 'Laboratory'], closed: 'X-ray', lining: 'lead', old: 'infusion pumps', now: 'tablets' },
    { site: 'The city library', where: 'on its main floor', rooms: ['Fiction', 'Children', 'Maps', 'Help desk', 'Study A', 'Study B', 'Newspapers'], closed: 'Vault', lining: 'steel', old: 'barcode scanners', now: 'reading tablets' },
  ],
  hall: [
    { site: 'The tram depot', where: 'in the hall and the offices beside it', rooms: ['Track 1', 'Track 2', 'Track 3', 'Office', 'Cafeteria', 'Workshop'], closed: 'Substation', lining: 'steel', old: 'ticket readers', now: 'service tablets' },
    { site: 'The harbor', where: 'in warehouse 3', rooms: ['Racks A', 'Racks B', 'Gate', 'Office', 'Customs', 'Packing'], closed: 'Cold storage', lining: 'metal panels', old: 'handheld scanners', now: 'loading tablets' },
  ],
  court: [
    { site: 'The waterworks', where: 'in the main building', rooms: ['Entrance', 'Office', 'Laboratory', 'Cafeteria', 'Storage', 'Pump hall'], closed: 'Switchgear', lining: 'steel', old: 'flow meters', now: 'service tablets' },
    { site: 'The harbor office', where: 'on the ground floor', rooms: ['Entrance', 'Customs', 'Pilots', 'Kitchen', 'Archive', 'Control room'], closed: 'Vault', lining: 'steel', old: 'badge readers', now: 'tablets' },
  ],
};

const side = (ax, ay, bx, by, x, y) => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
const crosses = (ax, ay, bx, by, [cx, cy, dx, dy]) => side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0;
const lossTo = (d, a, x, y) => RADIO[d.band].first + 30 * Math.log10(Math.max(1, Math.hypot(a.x - x, a.y - y))) + d.walls.reduce((s, w) => s + (crosses(a.x, a.y, x, y, w) ? RADIO[d.band].wall[w[4]] : 0), 0);

/** Losses from every access point to every room, and (when the plan is drawn) to every square meter. Worked out once per problem. */
const known = new WeakMap();
function losses(d) {
  if (!known.has(d)) known.set(d, { rooms: d.aps.map(a => d.rooms.map(r => lossTo(d, a, r.x, r.y))), cells: null });
  return known.get(d);
}
function cellLosses(d) {
  const k = losses(d);
  k.cells ??= d.aps.map(a => Float64Array.from({ length: d.w * d.h }, (_, i) => lossTo(d, a, (i % d.w) + 0.5, Math.floor(i / d.w) + 0.5)));
  return k.cells;
}

/** Do two channels share air? 20 MHz wide at 2.4 GHz they need five numbers between them. The pairs at 5 GHz are disjoint. */
const share = (a, b) => (a.includes('+') ? a === b : Math.abs(a - b) < 5);

/**
 * Who is heard at one point. loss(i): from access point i. set: { ch, power } for each, or null while it is off.
 * When two are equally loud after rounding, the one with the closer rival counts, so the order never matters.
 */
function heard(loss, set) {
  const v = set.map((s, i) => (s ? Math.round(s.power - loss(i)) : -999)), dbm = Math.max(...v);
  let out = { by: -1, dbm, rival: -1, next: -999, gap: Infinity };
  if (dbm === -999) return out;
  v.forEach((x, by) => {
    if (x !== dbm) return;
    let rival = -1, next = -999;
    set.forEach((s, i) => { if (s && i !== by && v[i] > next && share(s.ch, set[by].ch)) { rival = i; next = v[i]; } });
    const gap = rival < 0 ? Infinity : dbm - next;
    if (out.by < 0 || gap < out.gap) out = { by, dbm, rival, next, gap };
  });
  return out;
}
const atRooms = (d, set) => { const L = losses(d).rooms; return d.rooms.map((r, k) => ({ room: r.name, closed: r.closed, ...heard(i => L[i][k], set) })); };
/** The worst thing about a plan, or null when it works. */
function fault(d, set) {
  const all = atRooms(d, set).filter(r => !r.closed);
  const weak = all.filter(r => r.dbm < NEED.signal).sort((a, b) => a.dbm - b.dbm)[0];
  return weak || all.filter(r => r.gap < NEED.apart).sort((a, b) => a.gap - b.gap)[0] || null;
}

/** Tries every plan. Returns the channels and powers that work, for each of the three access points by name. */
const solved = new WeakMap();
function accepted(d) {
  if (solved.has(d)) return solved.get(d);
  const free = d.aps.flatMap((a, i) => (a.ch ? [] : [i]));
  const all = d.usable.flatMap(ch => POWERS.map(power => ({ ch, power })));
  const set = d.aps.map(a => (a.ch ? { ch: a.ch, power: a.power } : null));
  const ok = free.map(() => ({ ch: new Set(), power: new Set() }));
  const L = losses(d).rooms, open = d.rooms.flatMap((r, k) => (r.closed ? [] : [k]));
  const works = () => open.every(k => { const r = heard(i => L[i][k], set); return r.dbm >= NEED.signal && r.gap >= NEED.apart; });
  const go = n => {
    if (n === free.length) { if (works()) free.forEach((i, k) => { ok[k].ch.add(set[i].ch); ok[k].power.add(set[i].power); }); return; }
    for (const s of all) { set[free[n]] = s; go(n + 1); }
    set[free[n]] = null;
  };
  go(0);
  const out = Object.fromEntries(free.map((i, k) => [d.aps[i].name, { i, ch: OFFER[d.band].filter(c => ok[k].ch.has(c)), power: POWERS.filter(p => ok[k].power.has(p)) }]));
  solved.set(d, out);
  return out;
}
const settings = (d, answers) => d.aps.map(a => { const ch = a.ch || answers[`ch-${a.name}`], power = a.power || parseInt(answers[`p-${a.name}`], 10); return ch && power ? { ch, power } : null; });
const solution = d => { const ok = accepted(d); return d.aps.map(a => (a.ch ? { ch: a.ch, power: a.power } : { ch: ok[a.name].ch[0], power: ok[a.name].power[0] })); };

/** Why these values are right: what goes wrong with the next ones, the other access points set as in the key. */
function because(d, name, field) {
  const ok = accepted(d)[name], set = solution(d), good = ok[field];
  const bad = (field === 'ch' ? d.usable : POWERS).filter(v => !good.includes(v));
  const near = field === 'ch' ? bad : [bad.filter(v => v < good[0]).at(-1), bad.find(v => v > good.at(-1))].filter(v => v !== undefined);
  const say = v => {
    const f = fault(d, set.map((s, i) => (i === ok.i ? { ...s, [field]: v } : s)));
    const on = field === 'ch' ? `On ${v}` : `At ${v} dBm`;
    return f.dbm < NEED.signal ? `${on}, ${f.room} is left with ${minus(f.dbm)} dBm.` : `${on}, ${d.aps[f.rival].name} comes within ${f.gap} dB of ${d.aps[f.by].name} at ${f.room}.`;
  };
  return `${list(good)}${field === 'power' ? ' dBm' : ''} ${good.length > 1 ? 'work' : 'works'}. ${near.map(say).join(' ')}`;
}

// ------------------------------------------------------------------ the drawing that follows the answers
const S = 14, X0 = 12, Y0 = 12; // units per meter, and the corner of the building
/** Puts each label where it covers least: below, above, right or left of its mark. */
function placed(marks, w, h) {
  const boxes = marks.map(m => [m.x - m.r, m.y - m.r, m.x + m.r, m.y + m.r]);
  const over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  return marks.map(m => {
    const hh = m.lines * 14 + 2, g = m.r + 2, dx = m.w / 2, dy = g + hh / 2;
    const tries = [[0, dy], [0, -dy], [g + dx, 0], [-g - dx, 0], [dx, dy], [-dx, dy], [dx, -dy], [-dx, -dy]].map(([x, y]) => [m.x + x - dx, m.y + y - hh / 2, m.x + x + dx, m.y + y + hh / 2]);
    const cost = b => boxes.reduce((s, o) => s + over(b, o), 0) + (b[0] < 2 || b[1] < 2 || b[2] > w - 2 || b[3] > h - 2 ? 1e4 : 0);
    const best = tries.map((b, i) => [cost(b) + i * 0.5, b]).sort((a, b) => a[0] - b[0])[0][1];
    boxes.push(best);
    return best;
  });
}
const edges = (d, f) => { const m = d.walls.filter(v => v[4] === 2); return [f(...m.flatMap(v => [v[0], v[2]])), f(...m.flatMap(v => [v[1], v[3]]))]; };

function floorPlan(d, set) {
  const foot = Y0 + d.h * S, w = X0 * 2 + d.w * S, h = foot + 58;
  const px = (x, y) => [X0 + x * S, Y0 + y * S];
  const tone = ch => ['fd', 'fg', 'fa'][d.usable.indexOf(ch)] || 'fv';
  const L = cellLosses(d), area = {}, mixed = [];
  for (let y = 0; y < d.h; y++) for (let x = 0, run = null; x <= d.w; x++) {
    const r = x < d.w ? heard(i => L[i][y * d.w + x], set) : null;
    const now = r && r.by >= 0 && r.dbm >= NEED.signal ? tone(set[r.by].ch) : null;
    if (run && run.t !== now) { const [X, Y] = px(run.x, y), n = (x - run.x) * S; (area[run.t] ||= []).push(`M${X} ${Y}h${n}v${S}h${-n}z`); run = null; }
    if (now && !run) run = { t: now, x };
    if (now && r.gap < NEED.apart) { const [X, Y] = px(x, y); mixed.push(`M${X} ${Y + S}l${S} ${-S}`); }
  }
  const marks = [
    ...d.aps.map((a, i) => { const [x, y] = px(a.x, a.y); return { x, y, r: 8, lines: 2, w: d.band === 'g5' ? 104 : 80, ap: a, s: set[i] }; }),
    ...d.rooms.map(r => { const [x, y] = px(r.x, r.y); return { x, y, r: 6, lines: 1, w: r.name.length * 6.6 + 6, room: r }; }),
  ];
  const plates = placed(marks, w, foot);
  const used = [...new Set(set.filter(Boolean).map(s => s.ch))].sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  const [a1, b1] = px(...edges(d, Math.min)), [a2, b2] = px(...edges(d, Math.max));
  return svg(w, h, `Floor plan with six access points and ${d.rooms.length} rooms. Colored areas are covered with ${minus(NEED.signal)} dBm or better. The table below has the values at each cross.`,
    Object.entries(area).map(([t, p]) => `<path d="${p.join('')}" class="${t} h"/>`),
    mixed.length ? `<path d="${mixed.join('')}" class="r"/>` : '',
    d.walls.filter(v => v[4] < 2).map(([x1, y1, x2, y2, k]) => line(...px(x1, y1), ...px(x2, y2), k ? 'k' : 'l')),
    rect(a1, b1, a2 - a1, b2 - b1, 'k'), rect(a1 + 4, b1 + 4, a2 - a1 - 8, b2 - b1 - 8, 'k'),
    plates.map(b => `<rect x="${b[0]}" y="${b[1]}" width="${b[2] - b[0]}" height="${b[3] - b[1]}" rx="3" class="n h" fill-opacity="0.82"/>`),
    marks.map((m, i) => {
      const b = plates[i], cx = (b[0] + b[2]) / 2;
      if (m.room) return path(`M${m.x - 5} ${m.y}h10M${m.x} ${m.y - 5}v10`, 'k') + text(cx, b[1] + 12, m.room.name, { size: 12 });
      return circle(m.x, m.y, 7, m.ap.ch ? 'n k' : 'n a') + circle(m.x, m.y, 2.4, `h ${m.ap.ch ? 'k' : 'a'}`) + text(cx, b[1] + 12, m.ap.name, { size: 12, b: true }) + text(cx, b[1] + 26, m.s ? `ch ${m.s.ch.replaceAll(' ', '')}, ${m.s.power} dBm` : 'off', { size: 12 });
    }),
    used.map((ch, i) => rect(X0 + i * 102, foot + 10, 18, 13, `${tone(ch)} l`) + text(X0 + i * 102 + 23, foot + 21, `ch ${ch.replaceAll(' ', '')}`, { size: 12, anchor: 'start' })),
    rect(X0, foot + 34, 18, 13, 'n l'), text(X0 + 23, foot + 45, `weaker than ${minus(NEED.signal)} dBm`, { size: 12, anchor: 'start' }),
    rect(X0 + 164, foot + 34, 18, 13, 'n l'), path(`M${X0 + 165} ${foot + 46}l11 -11M${X0 + 171} ${foot + 46}l10 -10`, 'r'), text(X0 + 187, foot + 45, `two on one channel, less than ${NEED.apart} dB apart`, { size: 12, anchor: 'start' }),
    line(w - X0 - 10 * S, foot + 40, w - X0, foot + 40, 'k'), text(w - X0 - 5 * S, foot + 34, '10 m', { size: 12 }));
}

const survey = {
  id: 'wifi-survey', title: 'Channel and power on one floor', on: ['overlap', '5.4.chan', '5.4.cover'], minutes: 10, exam: true,
  make(rng) {
    const p = rng.pick(PROBLEMS), F = FLOORS[p.floor], { rooms, closed, ...site } = rng.pick(SITES[p.floor]);
    const mx = rng.chance(0.5), my = rng.chance(0.5);
    const X = x => (mx ? F.w - x : x), Y = y => (my ? F.h - y : y);
    const chans = rng.shuffle(HOUSE[p.band]), fixed = [...'012345'].filter(i => !p.free.includes(i));
    const aps = p.at.map(([x, y], i) => { const k = fixed.indexOf(String(i)); return { x: X(x), y: Y(y), ch: k < 0 ? null : chans[p.ch[k]], power: k < 0 ? null : p.power[k] }; })
      .sort((a, b) => a.x - b.x || a.y - b.y).map((a, i) => ({ name: `AP-${i + 1}`, ...a }));
    return {
      ...site, band: p.band, w: F.w, h: F.h, walls: F.walls.map(([a, b, c, e, k]) => [X(a), Y(b), X(c), Y(e), k]), aps,
      rooms: [...F.cross.map(([x, y], i) => ({ name: rooms[i], x: X(x), y: Y(y) })), { name: closed, x: X(F.closed[0]), y: Y(F.closed[1]), closed: true }],
      usable: HOUSE[p.band].filter(c => chans.indexOf(c) < 3), taken: chans[3] || null,
    };
  },
  brief: d => {
    const mine = d.aps.filter(a => !a.ch).map(a => a.name), theirs = d.aps.filter(a => a.ch).map(a => a.name);
    return [
      `${d.site} is getting new Wi-Fi ${d.where}. ${d.band === 'g24' ? `The ${d.old} there support only the **2.4 GHz** band.` : `The ${d.now} there use the **5 GHz** band.`} Six access points are mounted. ${list(theirs)} are already configured and stay as they are. Set the channel and the transmit power of **${list(mine)}**. The plan and the table follow your choices.`,
      { ul: [
        `In every room the strongest access point must reach ${minus(NEED.signal)} dBm or better at the cross. One room is out of reach whatever you set. Name it.`,
        `In the other rooms the strongest access point must be at least ${NEED.apart} dB above any other one on the same or an overlapping channel.`,
        d.band === 'g24' ? 'Channels are 20 MHz wide. Use only the three non-overlapping channels.' : 'Channels are 40 MHz wide, so each takes two numbers. Do not use those on which an access point has to give way to radar. The ships in the harbor use radar all day.',
        d.taken ? `The building next door uses ${d.taken}. Leave that pair free.` : null,
      ].filter(Boolean) },
    ];
  },
  shows: d => ({ title: 'How to read the plan', body: [`A thin line is a light wall and takes ${RADIO[d.band].wall[0]} dB from a signal. A thick line is brick and takes ${RADIO[d.band].wall[1]} dB. The double line is a wall lined with ${d.lining}. It takes ${RADIO[d.band].wall[2]} dB.`, 'Signal strength in dBm is a negative number, and closer to zero is stronger: −60 dBm is stronger than −70 dBm.'] }),
  form: d => [
    { grid: { cols: ['Access point', 'Channel', 'Power'], rows: d.aps.filter(a => !a.ch).map(a => [a.name, { key: `ch-${a.name}`, pick: OFFER[d.band] }, { key: `p-${a.name}`, pick: POWERS.map(p => `${p} dBm`) }]) } },
    { key: 'closed', label: 'Which room is out of reach for all six?', pick: d.rooms.map(r => r.name).sort() },
  ],
  key: d => ({ ...Object.fromEntries(Object.entries(accepted(d)).flatMap(([n, a]) => [[`ch-${n}`, a.ch], [`p-${n}`, a.power.map(p => `${p} dBm`)]])), closed: d.rooms.find(r => r.closed).name }),
  why: d => {
    const k = d.rooms.findIndex(r => r.closed), best = Math.max(...losses(d).rooms.map(l => Math.round(POWERS.at(-1) - l[k])));
    const rule = d.band === 'g24' ? ` Only ${list(d.usable)} do not overlap.` : ` The pairs from 52 to 144 have to give way to radar, and ${d.taken} is taken.`;
    return {
      ...Object.fromEntries(Object.keys(accepted(d)).flatMap((n, i) => [[`ch-${n}`, because(d, n, 'ch') + (i ? '' : rule)], [`p-${n}`, because(d, n, 'power')]])),
      closed: `Its walls are lined with ${d.lining} and take ${RADIO[d.band].wall[2]} dB. With every access point at ${POWERS.at(-1)} dBm the best signal in there would still be ${minus(best)} dBm. This room needs its own access point inside.`,
    };
  },
  live: (d, answers) => {
    const set = settings(d, answers);
    return [
      { svg: floorPlan(d, set) },
      { table: { title: 'At the crosses', cols: ['Room', 'Strongest', 'Next on its channel', 'Gap'], rows: atRooms(d, set).map(r => [r.room, r.by < 0 ? 'nothing' : `${d.aps[r.by].name}, ${minus(r.dbm)} dBm`, r.rival < 0 ? 'none' : `${d.aps[r.rival].name}, ${minus(r.next)} dBm`, r.rival < 0 ? '' : `${r.gap} dB`]), note: 'The third column includes overlapping channels.' } },
    ];
  },
};

// ==================================================================== wlan-setup: three networks on the same access points
const BAND = ['2.4 GHz', '5 GHz', '6 GHz'];
const SECURITY = ['Open network', 'WPA2-Personal', 'WPA2-Enterprise', 'WPA3-Personal', 'WPA3-Enterprise'];
const CLIENTS = { none: 'nothing special', apart: 'client isolation', portal: 'captive portal', both: 'portal and isolation' };
const knows = n => list(BAND.slice(0, n).map((b, i) => (i === n - 1 ? b : b.replace(' GHz', ''))));

// Kinds of devices: their age, how many of the three bands they know (counted from 2.4 GHz up) and their newest WPA.
// Whatever knows 6 GHz knows WPA3, as the standard demands.
const SHEET = {
  own: [[['new', 3, 3]], [['new', 3, 3], ['six years old', 2, 2]], [['new', 3, 3], ['three years old', 2, 3]], [['three years old', 2, 3]]],
  key: [[['', 1, 2]], [['', 2, 2]], [['', 2, 3]], [['new', 2, 3], ['old', 1, 2]], [['new', 3, 3], ['old', 2, 3]], [['', 1, 3]]],
  guest: [[['newer', 3, 3], ['oldest', 2, 2]], [['newer', 3, 3], ['oldest', 1, 2]]],
};
/** own, key, guest: name of the network, who asks for it, their devices, what those need and the VLAN that holds it. */
const PLACES = [
  { name: 'The hospital', where: 'its new east wing', pre: 'HOSP',
    vlans: { OFFICE: 'email, files, printers', RECORDS: 'patient records', DEVICES: 'monitoring server', VOICE: 'call server', TECH: 'heating, doors, sensor server', GUEST: 'the internet, nothing else', MGMT: 'the switches and access points themselves' },
    own: [['ADMIN', 'Administration', 'laptops', 'email and printers', 'OFFICE'], ['WARD', 'Nursing', 'tablets', 'the patient records', 'RECORDS']],
    key: [['MONITOR', 'Medical technology', 'bedside monitors', 'the monitoring server', 'DEVICES'], ['PHONE', 'Switchboard', 'Wi-Fi phones', 'the call server', 'VOICE'], ['SENSOR', 'Building services', 'fridge sensors', 'the sensor server', 'TECH']],
    guest: ['VISITOR', 'Front desk', 'Patients and visitors'] },
  { name: 'The harbor', where: 'pier 4', pre: 'PORT',
    vlans: { OFFICE: 'email, files, printers', STOCK: 'warehouse server', CRANES: 'crane planning server', VOICE: 'call server', TECH: 'gates, sensor server', GUEST: 'the internet, nothing else', MGMT: 'the switches and access points themselves' },
    own: [['CUSTOMS', 'Customs', 'laptops', 'email and printers', 'OFFICE'], ['CRANE', 'Crane control', 'tablets', 'the crane planning server', 'CRANES']],
    key: [['SCAN', 'Warehouse', 'handheld scanners', 'the warehouse server', 'STOCK'], ['PHONE', 'Switchboard', 'Wi-Fi phones', 'the call server', 'VOICE'], ['TIDE', 'Building services', 'tide sensors', 'the sensor server', 'TECH']],
    guest: ['CREW', 'Seafarers\' club', 'Ship crews'] },
  { name: 'The city library', where: 'its new reading hall', pre: 'LIB',
    vlans: { OFFICE: 'email, files, printers', CIRC: 'circulation server, catalog', VOICE: 'call server', TECH: 'doors, sensor server', GUEST: 'the internet, nothing else', MGMT: 'the switches and access points themselves' },
    own: [['STAFF', 'Administration', 'laptops', 'email and printers', 'OFFICE'], ['DESK', 'Circulation desk', 'tablets', 'the circulation server', 'CIRC']],
    key: [['SCAN', 'Circulation desk', 'barcode scanners', 'the circulation server', 'CIRC'], ['PHONE', 'Switchboard', 'Wi-Fi phones', 'the call server', 'VOICE'], ['CLIMATE', 'Archive', 'climate sensors', 'the sensor server', 'TECH']],
    guest: ['PATRON', 'Front desk', 'Patrons'] },
];
/** What a department says about sign-in and about its clients. sec: Personal, Enterprise or Open. cl: see CLIENTS. */
const SAYS = {
  own: [
    { sec: 'Enterprise', text: 'Everyone signs in with their own account. When someone leaves, that one account is disabled and nobody else notices.', cl: 'none', ask: 'Colleagues send files to one another directly.', why: 'They send files to one another directly, and isolation would stop that.' },
    { sec: 'Enterprise', text: 'Everyone signs in with their own account, so the log shows who was connected and when.', cl: 'none', ask: 'There are no other requirements.', why: 'Nobody asked for a portal or for isolation.' },
  ],
  key: [
    { sec: 'Personal', text: 'They have no user accounts. One long passphrase is stored in all of them.', cl: 'apart', ask: 'Each one talks only to the server. None of them may reach any of the others.', why: 'They talk only to the server and may not reach one another. That is client isolation. A portal would lock out devices without a browser.' },
    { sec: 'Personal', text: 'They have no user accounts. One long passphrase is stored in all of them.', cl: 'none', ask: 'They also exchange data with one another directly.', why: 'They exchange data with one another directly, and isolation would stop that.' },
  ],
  guest: [
    { sec: 'Open', text: 'They get no password.', cl: 'both', ask: 'A page with the terms of use comes first, and they have to accept them. No one may reach another person\'s device.', why: 'The page with the terms is a captive portal. Keeping devices away from one another is client isolation.' },
    { sec: 'Personal', text: 'They all get the password of the week, printed on a card.', cl: 'apart', ask: 'There is no web page in between. No one may reach another person\'s device.', why: 'No page, so no portal. Keeping devices away from one another is client isolation.' },
    { sec: 'Open', text: 'They get no password.', cl: 'portal', ask: 'A page with the terms of use comes first, and they have to accept them. In the evening classes they copy files from one another.', why: 'The page with the terms is a captive portal. Isolation would stop them from copying files from one another.' },
  ],
};

const setup = {
  id: 'wlan-setup', title: 'Three networks, one set of access points', on: ['g24', 'g5', 'g6', 'wpa2', 'wpa3', 'psk', 'guest', 'portal'], minutes: 9, exam: true,
  make(rng) {
    const P = rng.pick(PLACES), n = rng.int(11, 90), net = n === 42 || n === 43 ? n + 50 : n, /* 10.42 and 10.43 are the clinic and its branch */ ids = rng.shuffle([110, 120, 130, 140, 150, 160, 170, 180]).slice(0, Object.keys(P.vlans).length).sort((a, b) => a - b);
    const vlans = rng.shuffle(Object.entries(P.vlans)).map(([name, holds], i) => ({ id: ids[i], name, holds }));
    const mix = rng.pick([['own', 'key', 'guest'], ['own', 'key', 'guest'], ['own', 'key', 'key'], ['own', 'own', 'guest']]);
    const left = { own: rng.shuffle(P.own), key: rng.shuffle(P.key), guest: [P.guest] };
    const nets = mix.map(kind => {
      const [ssid, asks, who, needs, vlan] = left[kind].shift(), say = rng.pick(SAYS[kind]);
      const types = rng.pick(SHEET[kind]).map(([age, bands, wpa]) => ({
        name: kind === 'guest' ? `${who}: ${age} phones` : `${who[0].toUpperCase()}${who.slice(1)}${age ? `, ${age}` : ''}`,
        the: kind === 'guest' ? `the ${age} phones` : age.includes(' ') ? `the ${who} that are ${age}` : `the ${age} ${who}`.replace('  ', ' '),
        bands, wpa, login: kind === 'key' ? 'passphrase only' : 'passphrase or account',
      }));
      return { kind, ssid: `${P.pre}-${ssid}`, asks, who, needs: needs || null, vlan: vlan || 'GUEST', types, sec: say.sec, text: say.text, cl: say.cl, ask: say.ask, clWhy: say.why };
    });
    const host = rng.shuffle([11, 12, 21, 22, 31, 41]);
    const servers = rng.shuffle([['RAD-1', 'RADIUS'], ['DIR-1', 'directory with all accounts, LDAPS'], ['NET-1', 'DHCP and DNS'], ['LOG-1', 'syslog']]).map(([name, does], i) => ({ name, does, ip: `10.${net}.9.${host[i]}` }));
    return { name: P.name, where: P.where, vlans, nets: rng.shuffle(nets), servers };
  },
  brief: d => [
    `${d.name} is equipping ${d.where} with Wi-Fi. Three networks run on the same access points. The departments have stated their requirements. Turn them into settings that follow these rules:`,
    { ul: [
      'One band for each network: the highest one that all its devices support. So 2.4 GHz stays free for those that support nothing else.',
      'The strongest security that all its devices support and that fits the way they sign in.',
      'The VLAN with the services they need, and no other.',
      'A portal or client isolation only where somebody asks for it.',
    ] },
  ],
  shows: d => [
    { title: 'What the departments asked for', body: d.nets.map(n => `**${n.ssid}** (${n.asks}). ${n.kind === 'guest' ? `${n.who} bring their own phones and need internet access.` : `The ${n.who} need ${n.needs}.`} ${n.text} ${n.ask}`) },
    { title: 'What the devices support', body: [{ table: { cols: ['Device', 'Bands', 'Newest security', 'Can sign in with'], rows: d.nets.flatMap(n => n.types.map(t => [t.name, knows(t.bands), `WPA${t.wpa}`, t.login])) } }] },
    { title: 'What is already in place', body: [{ table: { cols: ['VLAN', 'Name', 'What is in it'], rows: d.vlans.map(v => [String(v.id), v.name, v.holds]), mono: [0, 1] } }, { table: { cols: ['Server', 'Address', 'What it does'], rows: d.servers.map(s => [s.name, s.ip, s.does]), mono: [0, 1] } }] },
  ],
  form: d => [
    { grid: { cols: ['Setting', ...d.nets.map(n => n.ssid)], rows: [['band', 'Band', BAND], ['sec', 'Security', SECURITY], ['vlan', 'VLAN', d.vlans.map(v => `${v.id} ${v.name}`)], ['cl', 'For the clients', Object.values(CLIENTS)]].map(([k, what, pick]) => [what, ...d.nets.map(n => ({ key: `${k}-${n.ssid}`, pick }))]) } },
    { key: 'radius', label: `Which address do the access points contact when someone signs in to ${d.nets.filter(n => n.sec === 'Enterprise').map(n => n.ssid).join(' or ')}?`, type: 'text', hint: 'an IP address' },
  ],
  key: d => ({
    ...Object.fromEntries(d.nets.flatMap(n => { const wpa = Math.min(...n.types.map(t => t.wpa)), v = d.vlans.find(x => x.name === n.vlan); return [[`band-${n.ssid}`, BAND[Math.min(...n.types.map(t => t.bands)) - 1]], [`sec-${n.ssid}`, n.sec === 'Open' ? SECURITY[0] : `WPA${wpa}-${n.sec}`], [`vlan-${n.ssid}`, `${v.id} ${v.name}`], [`cl-${n.ssid}`, CLIENTS[n.cl]]]; })),
    radius: d.servers.find(s => s.name === 'RAD-1').ip,
  }),
  why: d => ({
    ...Object.fromEntries(d.nets.flatMap(n => {
      const low = n.types.reduce((a, b) => (b.bands < a.bands ? b : a)), weak = n.types.reduce((a, b) => (b.wpa < a.wpa ? b : a)), v = d.vlans.find(x => x.name === n.vlan);
      const limit = weak.wpa === 2 ? `But ${weak.the} support nothing newer than WPA2.` : low.bands === 3 ? 'All its devices support WPA3, and 6 GHz allows nothing older.' : 'All its devices support WPA3.';
      return [
        [`band-${n.ssid}`, low.bands === 3 ? 'All its devices support 6 GHz, so the network can use it.' : `${low.the[0].toUpperCase()}${low.the.slice(1)} support ${low.bands === 1 ? 'only 2.4 GHz' : '2.4 and 5 GHz, but not 6 GHz'}${n.types.length > 1 ? ', and one band has to fit all' : ''}.`],
        [`sec-${n.ssid}`, n.sec === 'Open' ? 'No password means an open network. The page in the browser is not encryption.' : `${n.sec === 'Enterprise' ? 'Separate accounts mean Enterprise: 802.1X with a RADIUS server.' : 'One passphrase for all means Personal.'} ${limit}`],
        [`vlan-${n.ssid}`, n.kind === 'guest' ? `They need the internet and nothing else. That is VLAN ${v.id}.` : `They need ${n.needs}. That is in VLAN ${v.id}.`],
        [`cl-${n.ssid}`, n.clWhy],
      ];
    })),
    radius: 'In Enterprise mode the access points forward every sign-in to a RADIUS server, and that is RAD-1. The directory holds the accounts, but the access points do not talk to it. The RADIUS server does.',
  }),
};

export default [survey, setup];
