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
