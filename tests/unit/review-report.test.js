import assert from 'node:assert/strict';
import test from 'node:test';
import { ChangeReview,reviewCSV,reviewResult } from '../../src/field/review.js';
import { DAY } from '../../src/field/run.js';
import { compareRounds,parseRound } from '../../scripts/review-report.mjs';

function pair(delay) {
  let time = 1000;
  const r = new ChangeReview(null,()=>time);
  r.start(false,()=>0.37);
  for(let i=0;i<5;i++) {
    r.predict(0,'unsure');
    r.predict(1,'unsure');
    r.prepare();
    for(const f of r.job.fields) r.edit(f.id,f.start);
    r.filePlan(i===0);
  }
  const first=r.last;
  time+=delay;
  r.start(true,()=>0.54);
  while(r.item) {
    for(const [i,c] of reviewResult(r.item).checks.entries()) r.predict(i,c.reading.ok?'pass':'fail');
    r.prepare();
    for(const f of r.job.fields) r.edit(f.id,f.ref);
    r.filePlan();
  }
  return ['\uFEFF'+reviewCSV(first),reviewCSV(r.last,first)];
}

test('review report separates delay, changed settings, first plans and uncertainty across both exported rounds',()=>{
  const [one,two]=pair(DAY);
  const report=compareRounds(one,two);
  assert.match(report,/Delayed repeat/);
  assert.match(report,/0\/10 correct forecasts   10 unsure   0\/5 working plans   1 returned/);
  assert.match(report,/10\/10 correct forecasts   0 unsure   5\/5 working plans   0 returned/);
  assert.match(report,/Returned → Ready/);
  assert.equal(report.split('Needs work → Ready').length,5);
  assert.match(compareRounds(...pair(DAY-1)),/Early repeat/);
  const [header,...rows]=one.trimEnd().split('\r\n');
  assert.deepEqual(parseRound([header,...rows.reverse()].join('\n')),parseRound(one));
});

test('only a matched pair can be interpreted and unrecognised file contents never reach the report',()=>{
  const [one,two]=pair(DAY);
  const [header,...rows]=two.trimEnd().split('\r\n');
  const table=lines=>[header,...lines].join('\n');
  assert.throws(()=>compareRounds(two,one),/repeat/);
  assert.throws(()=>compareRounds(one,one),/repeat/);
  assert.throws(()=>parseRound(table(rows.slice(0,-1))), /five tickets/);
  assert.throws(()=>parseRound(table([rows[1],...rows.slice(1)])),/domain/);
  assert.throws(()=>parseRound(two.replace('"Yes"','"No"')),/same round/);
  assert.throws(()=>parseRound(two.replace(/"F\d+"/,'"Private value"')),/^Error: Unknown ticket, objective or site\.$/);
  assert.throws(()=>parseRound(two.replace(',"2","0",',',"2","1",')),/forecast/);
  assert.throws(()=>parseRound(one.replace('"Returned",""','"Returned","Yes"')),/release/);
  const first=parseRound(one).tickets[0];
  const next=parseRound(two).tickets[0];
  assert.throws(()=>compareRounds(one,two.replace('"'+next.field+'","'+next.site+'"','"'+first.field+'","'+first.site+'"')),/different sites/);
});
