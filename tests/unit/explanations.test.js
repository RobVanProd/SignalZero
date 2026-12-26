import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../../src/content/missions.js';
import { COACH } from '../../src/content/coach.js';
import { FIELD_NOTES } from '../../src/content/shift-coach.js';
import { BRIEF_CHECKS, briefChoices } from '../../src/content/brief-checks.js';
import { commandNote } from '../../src/content/command-notes.js';

test('each briefing offers two predictions and links its explanation to an observation', () => {
  assert.deepEqual(Object.keys(BRIEF_CHECKS), MISSIONS.map(m=>m.id));
  let first = 0;
  for (const {id} of MISSIONS) {
    const c = BRIEF_CHECKS[id];
    assert.ok(FIELD_NOTES[id] && c.why && c.tryIt, id);
    assert.notEqual(c.right,c.alternative);
    const choices = briefChoices(id);
    assert.deepEqual(new Set(choices), new Set([c.right,c.alternative]));
    assert.deepEqual([...choices].reverse(),briefChoices(id,1));
    first += +(choices[0] === c.right);
  }
  assert.ok(Math.abs(first - MISSIONS.length/2) <= 1);
});

test('each suggested command carries an explanation before submission', () => {
  const lines = new Set();
  for (const {id} of MISSIONS) for (const step of COACH[id]) if (step.cmd) {
    for (const line of step.lines || [step.cmd.text]) {
      const note = commandNote(step,line);
      assert.ok(note && note.length > 18, id + ' · ' + line);
      assert.doesNotMatch(note, /undefined|null/);
      lines.add(line);
    }
  }
  assert.ok(lines.size >= 130);
  assert.match(commandNote({}, 'ping -f -l 1392 10.43.10.50'), /28 header bytes.*1392/);
  assert.match(commandNote({}, 'ip route 10.43.10.0 255.255.255.0 172.31.42.2 200'),/distance 200/);
});
