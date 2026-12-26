import test from 'node:test';
import assert from 'node:assert/strict';
import { findWork } from '../../src/field/catalog.js';
import { FIELD_MISSIONS } from '../../src/field/index.js';
import { SYLLABUS } from '../../src/exam/syllabus.js';
import { CALLS } from '../../src/field/calls.js';

const status = Object.fromEntries(FIELD_MISSIONS.map(m => [m.id, Object.freeze({})]));
const records = Object.fromEntries(CALLS.map(c => [c.id, Object.freeze({})]));
const ids = (query, filter = 'all') => findWork(query, filter, status, records).map(r => (r.job || r.call).id);

test('search reaches every job and call by ID and each syllabus heading by number', () => {
  for (const m of [...FIELD_MISSIONS, ...CALLS]) assert.deepEqual(ids(m.id.toLowerCase()), [m.id]);
  assert.deepEqual(ids('  F1  '), ['F01']);
  assert.deepEqual(ids('D8'), ['D08']);
  for (const o of SYLLABUS) {
    const jobs = FIELD_MISSIONS.filter(m => m.objectives.includes(o.id)).map(m => m.id);
    assert.deepEqual(ids(o.id).filter(id => id.startsWith('F')).sort(), jobs.sort());
  }
});

test('rank real tools and decisions ahead of related reading and accept written-out terms', () => {
  for (const [t, id] of [['show ip route', 'F92'], ['ipconfig /ALL', 'F91'], ['nslookup', 'F93'],
    ['show vlan brief', 'F94'], ['show power inline', 'F95'], ['DNS', 'F04'], ['DHCP', 'F03']]) {
    assert.equal(ids(t)[0], id, t);
  }
  assert.ok(ids('domain name system').includes('F04'));
  assert.ok(!ids('PAT').includes('F01'), 'patch panel is unrelated to translation');
  assert.deepEqual(ids('Wi-Fi'), ids('wifi'));
  assert.ok(ids('DNS', 'calls').includes('D01'));
  assert.deepEqual(ids('...'), []);
});

test('filters distinguish drafts, independent attempts and due rechecks without awarding credit', () => {
  const st = { ...status, F01: { done: true }, F02: { done: true, active: true },
    F03: { done: true, solo: true }, F04: { done: true, solo: true, due: true } };
  const calls = { ...records, D01: { active: {} }, D02: { completed: 1 } };
  const before = structuredClone([st, calls]);
  const match = f => findWork('', f, st, calls).map(r => [(r.job || r.call).id, !!r.solo]);
  assert.deepEqual(match('solo'), [['F01', true]]);
  assert.deepEqual(match('due'), [['F04', true]]);
  assert.deepEqual(match('active'), [['F02', false], ['D01', false]]);
  assert.equal(match('new').length, FIELD_MISSIONS.length - 4);
  assert.equal(match('calls').length, CALLS.length);
  assert.deepEqual([st, calls], before);
});
