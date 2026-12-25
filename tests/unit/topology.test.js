// The network drawing has to stay readable: students find faults by looking at which line is missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, buildMissionStart } from '../../src/content/missions.js';
import { buildDistrict } from '../../src/content/district.js';
import { Engine } from '../../src/engine/engine.js';
import { MAP, PLACE, ZONES, onTable, placeOf, strands } from '../../src/content/topology.js';

const [BW, BH] = MAP.box;
const box = ([x, y], pad = 0) => ({ x0: x - BW / 2 - pad, x1: x + BW / 2 + pad, y0: y - BH / 2 - pad, y1: y + BH / 2 + pad });

/** Does the segment a-b pass through the box? (Liang-Barsky) */
function crosses([ax, ay], [bx, by], r) {
  let [t0, t1] = [0, 1];
  for (const [p, q] of [[ax - bx, ax - r.x0], [bx - ax, r.x1 - ax], [ay - by, ay - r.y0], [by - ay, r.y1 - ay]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

test('every device of every incident has its own place on the map', () => {
  for (let i = 0; i < MISSIONS.length; i++) {
    const eng = buildMissionStart(buildDistrict, Engine, i);
    for (const d of Object.values(eng.s.devices)) assert.ok(PLACE[d.id], `${MISSIONS[i].id}: ${d.id} has no place`);
  }
});

test('no two boxes touch and all of them are inside the drawing', () => {
  const ids = Object.keys(PLACE);
  for (const id of ids) {
    const r = box(PLACE[id]);
    assert.ok(r.x0 >= 4 && r.y0 >= 4 && r.x1 <= MAP.w - 4 && r.y1 <= MAP.h - 4, `${id} is cut off`);
  }
  for (const a of ids) for (const b of ids) {
    if (a >= b) continue;
    const [p, q] = [box(PLACE[a], 4), box(PLACE[b], 4)];
    assert.ok(p.x1 <= q.x0 || q.x1 <= p.x0 || p.y1 <= q.y0 || q.y1 <= p.y0, `${a} and ${b} overlap`);
  }
});

test('no cable runs through a device it does not belong to', () => {
  const eng = buildMissionStart(buildDistrict, Engine, MISSIONS.length - 1);
  const st = eng.s;
  assert.ok(Object.keys(st.links).length > 20);
  for (const l of Object.values(st.links)) for (const d of Object.values(st.devices)) {
    if (d.id === l.a.dev || d.id === l.b.dev) continue;
    assert.ok(!crosses(placeOf({ id: l.a.dev }), placeOf({ id: l.b.dev }), box(placeOf(d), 3)), `${l.id} runs through ${d.id}`);
  }
});

test('the two risers between the switches are drawn as two cables', () => {
  const eng = buildMissionStart(buildDistrict, Engine, 5);
  const riser = strands(Object.values(eng.s.links)).filter(({ l }) => [l.a.dev, l.b.dev].sort().join() === 'ACCESS-SW,DIST-SW-B');
  assert.equal(riser.length, 2);
  const across = riser.map(({ l, off }) => off * Math.sign(placeOf({ id: l.b.dev })[1] - placeOf({ id: l.a.dev })[1]));
  assert.equal(Math.abs(across[0] - across[1]), 12);
});

test('each frame encloses the devices that stand in it, and the table drawing stays on the table', () => {
  for (const [id, p] of Object.entries(PLACE)) {
    const z = ZONES.filter(f => p[0] > f.x && p[0] < f.x + f.w && p[1] > f.y && p[1] < f.y + f.h);
    if (id === 'CARRIER') { assert.equal(z.length, 0); continue; }
    assert.equal(z.length, 1, `${id} stands in ${z.length} frames`);
    const r = box(p);
    assert.ok(r.x0 > z[0].x && r.x1 < z[0].x + z[0].w && r.y0 > z[0].y + 18 && r.y1 < z[0].y + z[0].h, `${id} pokes out of ${z[0].id}`);
    assert.ok(Math.hypot(...onTable({ id })) <= 1.0001, `${id} floats off the table`);
  }
});
