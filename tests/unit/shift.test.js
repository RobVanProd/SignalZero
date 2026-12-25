// What is kept of a shift: which tab may write it, and what becomes of one that an older version has stored.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Store, SAVE_KEY, PREFIX } from '../../src/game/store.js';
import { Campaign, restoreShift } from '../../src/game/campaign.js';
import { MISSIONS, buildMissionStart, cli } from '../../src/content/missions.js';
import { buildDistrict, dhcpdConf } from '../../src/content/district.js';
import { Engine } from '../../src/engine/engine.js';
import { saveFile } from '../../src/cli/index.js';
import { ipamRows } from '../../src/ui/mapview.js';
import { countLines } from '../../src/ui/editor.js';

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

// ------------------------------------------------------------------ the address sheet
const cameras = eng => { const r = ipamRows(eng.s.params, eng).find(x => / CAMERAS$/.test(x.what)); return `${r.subnet} ${r.gw}`; };

test('the address sheet is documentation: a wrong address on the router does not get into it, closing incident 8 does', () => {
  const i = MISSIONS.findIndex(m => m.id === 'M08'), eng = buildMissionStart(buildDistrict, Engine, i), run = cli(eng);
  assert.equal(cameras(eng), '10.42.40.0/27 10.42.40.1');
  run('EDGE-RTR', 'enable', 'configure terminal', 'interface g0/1.40', 'ip address 172.31.9.1 255.255.255.0', 'end');
  assert.equal(cameras(eng), '10.42.40.0/27 10.42.40.1', 'a mistake is not the plan');
  run('EDGE-RTR', 'configure terminal', 'interface g0/1.40', 'ip address 10.42.40.1 255.255.255.224', 'end');
  // another free block than the one the hints use
  run('EDGE-RTR', 'configure terminal', 'interface g0/1.40', 'ip address 10.42.40.193 255.255.255.192', 'end');
  const p = eng.s.params;
  saveFile(eng, 'CORE-SRV', '/etc/dhcp/dhcpd.conf', dhcpdConf(p, { camNet: '10.42.40.192', camMask: '255.255.255.192', camRange: ['10.42.40.200', '10.42.40.253'], camGw: '10.42.40.193' }));
  run('CORE-SRV', 'systemctl restart isc-dhcp-server');
  run('DIST-SW-B', 'enable', 'configure terminal', 'interface g0/4', 'shutdown', 'no shutdown', 'end');
  eng.advance(3);
  const camp = new Campaign(eng, { index: i, phase: 'main', okSince: null, startT: 0, startChange: 0, startEvent: 0, hints: {}, results: [], done: false });
  camp.evaluate('action');
  run('CORE-SRV', 'dhcp-lease-list');
  assert.equal(camp.evaluate('action').status, 'won');
  assert.equal(cameras(eng), '10.42.40.192/26 10.42.40.193');
  assert.equal(cameras(buildMissionStart(buildDistrict, Engine, i + 1)), '10.42.40.128/26 10.42.40.129', 'later incidents start with the sheet as it was filed');
});

test('a shift from before the sheet was kept gets it from the incidents that are closed', () => {
  const eng = buildMissionStart(buildDistrict, Engine, 9), s = JSON.parse(JSON.stringify(eng.s));
  delete s.ipam;
  assert.equal(cameras(restoreShift({ s, camp: { index: 9, phase: 'main', results: [{ id: 'M07' }, { id: 'M08' }] } }).eng), '10.42.40.128/26 10.42.40.129');
  const early = JSON.parse(JSON.stringify(buildMissionStart(buildDistrict, Engine, 3).s));
  assert.equal(cameras(restoreShift({ s: early, camp: { index: 3, phase: 'main', results: [{ id: 'M01' }] } }).eng), '10.42.40.0/27 10.42.40.1');
});

test('nano counts lines as nano does', () => {
  assert.deepEqual(['', 'a', 'a\n', 'a\nb', 'a\nb\n', 'a\n\n'].map(countLines), ['0 lines', '1 line', '1 line', '2 lines', '2 lines', '2 lines']);
});
