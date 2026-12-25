// What is kept of a shift: which tab may write it, and what becomes of one that an older version has stored.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Store, SAVE_KEY, PREFIX } from '../../src/game/store.js';
import { Campaign, restoreShift } from '../../src/game/campaign.js';
import { MISSIONS, buildMissionStart } from '../../src/content/missions.js';
import { buildDistrict } from '../../src/content/district.js';
import { Engine } from '../../src/engine/engine.js';

/** One browser's storage for several tabs. `full` refuses every write, as a full one does. */
const browser = () => {
  const m = new Map();
  const area = { full: false, get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => m.get(k) ?? null, setItem(k, v) { if (area.full) throw new Error('quota'); m.set(k, v); }, removeItem: k => { m.delete(k); } };
  return { area, tab: () => new Store(area), keys: () => [...m.keys()] };
};

test('a shift belongs to the tab that opened it last, whatever the others were told', () => {
  const b = browser();
  const [old, now] = [b.tab(), b.tab()];
  assert.ok(old.owns('shift'), 'nobody has it: a save of an earlier version');
  old.claim('shift');
  assert.ok(old.owns('shift') && !now.owns('shift'));
  now.claim('shift');
  assert.ok(now.owns('shift') && !old.owns('shift'));
  assert.ok(old.owns('lesson'), 'the lesson is another matter');
  old.claim('shift');
  assert.ok(old.owns('shift'), 'and it can be taken back');
  assert.ok(b.keys().every(k => k.startsWith(PREFIX)), '"delete everything" finds it');
});

test('a full or missing storage never looks like another tab', () => {
  const b = browser();
  const [first, second] = [b.tab(), b.tab()];
  first.claim('shift');
  b.area.full = true;
  second.claim('shift');
  assert.ok(second.owns('shift'), 'the warning about the storage is the true one');
  const none = new Store({ getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } });
  none.claim('shift');
  assert.ok(none.owns('shift'));
  assert.equal(none.save(SAVE_KEY, {}), false);
});

/** A shift as the first version stored it: the network after incident i was won, or in the middle of it, without today's branch office. */
const old = (i, phase) => {
  const eng = buildMissionStart(buildDistrict, Engine, i);
  if (phase === 'complete') { MISSIONS[i].reference(eng); eng.advance(5); }
  const s = JSON.parse(JSON.stringify(eng.s));
  for (const id of Object.keys(s.devices)) if (/^BRANCH/.test(id)) delete s.devices[id];
  return { s, camp: { index: i, phase, okSince: 5, startT: 1, startChange: 1, startEvent: 1, hints: { M01: 2 }, results: [{ id: 'M01', reputation: 380 }], done: false, coach: { [MISSIONS[i].id]: ['one', 'two'] } }, consoles: { 'CORE-SRV': { lines: [] } } };
};
const state = (eng, i) => [...MISSIONS[i].goals, ...(MISSIONS[i].constraints || [])].map(g => (g.check(eng) ? '' : g.label)).filter(Boolean);

test('an older shift goes on after a win with the next incident, and that one is won by its own repair', () => {
  for (let i = 0; i < 10; i++) {
    const { eng, camp, consoles } = restoreShift(old(i, 'complete'));
    assert.deepEqual([camp.index, camp.phase, camp.hints, camp.results.length, camp.coach, consoles], [i, 'complete', { M01: 2 }, 1, {}, {}]);
    const c = new Campaign(eng, camp);
    c.next();
    assert.equal(c.st.index, i + 1);
    assert.notDeepEqual(state(eng, i + 1), [], `${MISSIONS[i + 1].id} begins with something to repair`);
    MISSIONS[i + 1].reference(eng);
    eng.advance(5);
    assert.deepEqual(state(eng, i + 1), [], `${MISSIONS[i + 1].id} after ${MISSIONS[i].id}`);
  }
});

test('an older shift in the middle of an incident starts it again, and the coach with it', () => {
  for (const i of [0, 1, 8]) {
    const { eng, camp } = restoreShift(old(i, i === 8 ? 'armed' : 'main'));
    assert.deepEqual([camp.index, camp.phase, camp.coach, camp.okSince], [i, 'main', {}, null]);
    assert.notDeepEqual(state(eng, i), []);
    assert.ok(eng.s.devices['BRANCH-RTR'], 'today\'s devices are there');
  }
});

test('a shift with every device of today is taken as it is', () => {
  const eng = buildMissionStart(buildDistrict, Engine, 1);
  const sv = { s: JSON.parse(JSON.stringify(eng.s)), camp: { index: 1, phase: 'main', coach: { M02: ['open-pc'] } }, consoles: { 'CORE-SRV': { lines: ['x'] } } };
  const r = restoreShift(sv);
  assert.equal(r.camp, sv.camp);
  assert.equal(r.consoles, sv.consoles);
  assert.equal(r.eng.s.t, eng.s.t);
});
