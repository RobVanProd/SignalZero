import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS } from '../../src/content/lessons.js';
import { MISSIONS } from '../../src/content/missions.js';
import { OBJECTIVES } from '../../src/content/objectives.js';
import { UNITS, lessonIndex } from '../../src/game/lesson-index.js';

const ids = (q, f, saved, records, now) => lessonIndex(saved, records, q, f, now)
  .flatMap(u => u.rows.map(r => r.lesson.id));

test('lessons appear once in sequence and can be found by number, incident and mapped objective', () => {
  assert.ok(UNITS.every(u => u.title && u.goal && u.ids.length));
  assert.deepEqual(ids(''), LESSONS.map(l => l.id));
  for (const [i, l] of LESSONS.entries()) {
    for (const s of [l.id, 'Lesson ' + (i + 1), String(i + 1)]) assert.deepEqual(ids(s), [l.id], s);
  }
  for (const m of MISSIONS) {
    const expected = LESSONS.filter(l=>l.prepares.includes(m.id)).map(l=>l.id);
    assert.deepEqual(ids(m.id), expected);
    assert.deepEqual(ids('incident ' + Number(m.id.slice(1))), expected);
  }
  for (const o of OBJECTIVES) {
    const expected = LESSONS.filter(l=>l.objectives.includes(o.id)).map(l=>l.id);
    assert.ok(expected.length);
    assert.deepEqual(ids(o.id), expected, o.id);
  }
  assert.deepEqual(ids('show ip nat translations'), ['L16']);
  assert.deepEqual(ids('TDR'), ['L06']);
  assert.ok(ids('ipconfig /renew').includes('L02'));
  assert.deepEqual(ids('wi-fi'), ids('wifi'));
  assert.deepEqual(ids('☐'), []);
});

test('an in-progress replay protects the current network from a new final case', () => {
  const now = 100000000, ago = now - 86400000;
  const saved = { L02:{i:4}, L04:{i:0} };
  const p = { L02:{firstSolo:{at:ago}}, L03:{firstSolo:{at:ago}}, L05:{completedAt:ago},
    L06:{firstSolo:{at:ago},recheck:{at:now}} };
  const copy = structuredClone([saved,p]);
  const query = (f,t=now) => ids('', f, saved, p, t);
  assert.deepEqual(query('active'), ['L02','L04']);
  assert.deepEqual(query('due', now-1), []);
  assert.deepEqual(query('due'), ['L03']);
  assert.deepEqual(query('solo'), ['L05']);
  assert.deepEqual(query('new'), ['L01', ...LESSONS.slice(6).map(l=>l.id)]);
  assert.equal(lessonIndex(saved,p,'L01')[0].done,2);
  assert.deepEqual([saved,p], copy);
});
