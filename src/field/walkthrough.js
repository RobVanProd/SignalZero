// Explore changes on a copy of the current installation. A repair can be
// correct without matching the commissioned example. Only the job's tests
// decide what's healthy. The example supplies one path if guidance is needed.
import { healthy } from './instruments.js';

export function changesBetween(before, after) {
  return after.tests.map((test, i) => ({ test, before: before.tests[i] })).filter(({ test, before }) =>
    test.ok !== before.ok || test.reading !== before.reading);
}

export function repairStep(job, config) {
  const live = job.read(config);
  if (healthy(live)) return null;
  const candidates = job.fields.filter(f => f.ref !== config[f.id]);
  // No instrument has more than six fields. Find a small group that brings
  // back a service while preserving all working ones. Among equal sizes
  // prefer earlier checks on the instrument, then the largest improvement.
  let best;
  for (let mask = 1; mask < 2 ** candidates.length; mask++) {
    const fields = candidates.filter((_, i) => mask & (1 << i));
    if (best && fields.length > best.fields.length) continue;
    const copy = { ...config };
    for (const f of fields) copy[f.id] = f.ref;
    const report = job.read(copy);
    const restored = [];
    let regression = false;
    for (const [i, t] of report.tests.entries()) {
      if (live.tests[i].ok && !t.ok) regression = true;
      if (!live.tests[i].ok && t.ok) restored.push(i);
    }
    if (!restored.length || regression) continue;
    const index = restored[0];
    if (best && fields.length === best.fields.length &&
        (index > best.index || (index === best.index && restored.length <= best.restored.length))) continue;
    best = { fields, index, restored, before: live.tests[index], after: report.tests[index] };
  }
  // When the settings are interdependent, show what would happen if a
  // technician changed just one. Never apply the example to the real job.
  if (best?.fields.length > 1) {
    best.separate = best.fields.map(f => {
      const one = job.read({ ...config, [f.id]: f.ref });
      const lost = one.tests.find((t,i) => !t.ok && live.tests[i].ok);
      return { field: f.label, test: lost || one.tests[best.index] };
    });
  }
  return best;
}

// A handover takes the player's actual working configuration as its control.
// Reverting one setting might affect several services or none of them.
export function reverseChange(job, working, previous, id) {
  const field=job.fields.find(f=>f.id===id);
  if (!field || previous[id]===working[id]) return null;
  const before=job.read(working);
  if (!healthy(before)) return null;
  const after=job.read({...working,[id]:previous[id]});
  const failed=after.tests.flatMap((t,i)=>t.ok?[]:[i]);
  return {field,before,after,failed};
}

// Predict from the labels on the verified report. A different setting may
// change the label on a new reading, so retain the test index as its key.
export function comparePrediction(run, marked) {
  const checks=run.before.tests.map((t,i)=>({
    label:t.label, expected:marked.includes(i), failed:!run.after.tests[i].ok,
    before:t.reading, after:run.after.tests[i].reading, tip:run.after.tests[i].tip,
  }));
  const missed=checks.filter(t=>!t.expected && t.failed);
  const protectedChecks=checks.filter(t=>t.expected && !t.failed);
  return {checks,missed,protectedChecks,matched:missed.length===0 && protectedChecks.length===0};
}
