// Exercises the shipped work orders from the same ESM modules used by scripts/build.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reliefDocument } from '../../src/relief/offline.js';
import { reliefAudit, reliefSaveAudit, reliefFlowAudit, reliefMeterAudit, reliefDiversityAudit,
  reliefMountAudit, reliefInstallAudit, reliefTransferAudit } from '../support/relief.js';

test('Relief shift · all sites are repairable and reject shortcuts, stale readings and broken services', () => {
  const q = reliefAudit();
  assert.equal(q.orders, 50);
  assert.equal(q.focused, 40);
  assert.equal(q.mixed, 10);
  assert.equal(q.sites, 600);
  assert.equal(q.workingRepairs, q.sites);
  assert.equal(q.latePasses, q.sites);
  assert.ok(q.validAlternatives > 0);
  assert.equal(Object.keys(q.headings).length, 25);
  assert.ok(Object.values(q.headings).every(ids => ids.length >= 2));
});

test('Relief shift · meters distinguish a pass from a fail across perturbed configurations', () => {
  const q = reliefMeterAudit();
  assert.ok(q.configurations > 20000 && q.captures > 150000);
});

test('Relief shift · changing unmeasured systems or making gratuitous edits cannot earn solo credit', () => {
  const q = reliefTransferAudit();
  assert.equal(q.old, 600);
  assert.ok(q.blind > 0 && q.extra > 0);
  assert.equal(q.printer, 12);
});

test('Relief shift · alternate sites change which probes fail, including on mixed calls', () => {
  const q = reliefDiversityAudit();
  assert.equal(q.varied, 40);
  assert.equal(q.mixed, 10);
});

test('Relief shift · use only rendered actions, validate numeric edits and preserve unfinished attempts', () => {
  const q = reliefFlowAudit();
  assert.equal(q.solved, 600);
  assert.equal(q.solo, 300);
  assert.equal(q.attempts, q.solved);
  assert.deepEqual(q.forecasts, ['00','01','10','11']);
});

test('Relief shift · restore all stages of an order and carry forward the evidence', () => {
  const q = reliefSaveAudit();
  assert.equal(q.resumed, 750);
  assert.equal(q.completed, 50);
  assert.equal(q.csvRows, 100);
});

test('Relief shift · offline event handlers handle an interrupted handover and a stale tab', () => {
  const q = reliefMountAudit();
  assert.ok(q.conflictHandled && q.rehearsalRestore && q.noteEscaping);
});

test('Relief shift · integrate once, preserve both existing playtest routes and leave the room intact', () => {
  const text = readFileSync(new URL('../../src/index.html', import.meta.url), 'utf8');
  const q = reliefInstallAudit(text);
  assert.ok(q.originalPreserved);
  assert.equal(q.invalidRejected, 5);
  const doc = reliefDocument();
  assert.ok(doc.includes('data-relief-app="standalone"'));
  assert.equal((doc.match(/<\/script>/g) || []).length, 1);
  assert.ok(!/\b(?:fetch|WebSocket|XMLHttpRequest)\s*\(/.test(doc));
});
