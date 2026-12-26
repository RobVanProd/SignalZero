// Optional long check. Exercise both sides of each targeted assignment
// against different addresses, VLANs and combinations of initial settings.
// Usage: node scripts/night-check.mjs [number-of-plans] [first-seed]
import assert from 'node:assert/strict';
import { generateChallenge, ALL_FAULTS, ChallengeRun, healthReport } from '../src/content/challenges.js';
import { walkthrough } from '../src/game/challenge-help.js';
import { observe, measurements, repair } from '../tests/duty-repairs.mjs';

const plans = Number(process.argv[2] || 2);
const start = Number(process.argv[3] || 104729);
assert.ok(Number.isSafeInteger(plans) && plans>0 && Number.isSafeInteger(start));
let failures = 0, total = 0;
const combinations = new Set();
const interpretations = new Set();

for (let plan=0;plan<plans;plan++) {
  const seed = (start + plan * 65537) >>> 0;
  // Use the same addressing for the entire page of tickets, then vary
  // the plan. buildHealthy keeps the last setup privately as plain JSON.
  for(const {id} of ALL_FAULTS) for (const faults of [1,2]) {
    total++;
    let ch;
    try {
      ch = generateChallenge(seed,{primary:id,faults});
      const {eng} = ch;
      const run = new ChallengeRun(ch);
      assert.equal(ch.faults.length,faults);
      assert.ok(ch.faults.some(f=>f.id===id));
      assert.ok(ch.ticket.length && ch.ticket.every(t=>t && typeof t==='string'));
      combinations.add(ch.faults.map(f=>f.id).sort().join(' / '));
      assert.equal(run.evaluate().status,'open');
      const start = JSON.stringify(eng.s);
      for (const [i,f] of ch.faults.entries()) {
        const w = walkthrough(run,i);
        assert.ok(w.before && w.after && w.before!==w.after,'Indistinct readings for '+f.id);
        const {choices,answer,why}=w.question;
        assert.equal(new Set(choices).size,2,f.id);
        assert.ok(choices[answer] && choices.every(c=>c.length>14) && why.length>50,f.id);
        interpretations.add(f.id+' '+choices[answer]+' '+why);
        assert.ok(w.instructions.length || w.adjustment,'Missing example for '+f.id);
        assert.doesNotMatch(JSON.stringify(w),/invalid input|undefined|\*{8}|\bNaN\b/i);
      }
      assert.ok(start===JSON.stringify(eng.s),'A walkthrough changed the live ticket');
      for(const f of ch.faults) repair(eng,f);
      eng.advance(4);
      assert.equal(run.evaluate().status,'verify');
      const wall = eng.s.duty ? measurements(ch) : [];
      const checks = [...wall,...run.checks.slice(wall.length).map(c=>[c.device,c.line])];
      assert.ok(checks.length);
      for(const [i,item] of checks.entries()) {
        run.markBefore();
        observe(eng,item);
        const state = run.evaluate('command');
        assert.equal(state.status,i===checks.length-1?'won':'verify',JSON.stringify(run.evidence()));
      }
      assert.ok(run.result.unguided);
    } catch (error) {
      failures++;
      const now = ch && healthReport(ch.eng);
      console.error('FAIL',seed,id,faults,ch?.faults.map(f=>f.id).join(','),error.message,
        now?.flows.filter(f=>!f.ok).map(f=>f.id).join(','));
    }
  }
  console.log('Plan',seed,'·',total,'tickets ·',combinations.size,'fault sets ·',failures,'failed');
}
console.log(interpretations.size,'distinct explanations including site-specific readings');
if (failures) process.exitCode = 1;
