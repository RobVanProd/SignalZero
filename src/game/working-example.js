import { Engine } from '../engine/engine.js';
import { buildMissionStart, MISSIONS } from '../content/missions.js';
import { buildDistrict } from '../content/district.js';
import { DISTRICT } from '../content/briefing/district.js';
import { RESPONSE } from '../content/briefing/response.js';
import { REMOTE } from '../content/briefing/remote.js';
import { WALL } from '../content/briefing/wall.js';

export const EXAMPLES = { ...DISTRICT, ...RESPONSE, ...REMOTE, ...WALL };

function readings(engine, points) {
  engine.evaluateFlows({record:false});
  return points.map(p=>p.read(engine));
}

function demonstrate(e, m, points) {
  m.reference(e);
  e.advance(5);
  return readings(e, points);
}

// The player can have a different wiring plan or route from an earlier
// shift. Prefer the same district and keep reference commands, traffic,
// lookup caches, counters and elapsed time entirely off the live engine.
export function workingExample(eng, m) {
  const points = EXAMPLES[m.id];
  const caller = readings(new Engine(eng.snapshot()),points);
  let demo = demonstrate(new Engine(eng.snapshot()),m,points);
  if (demo.some(r=>!r.ok)) {
    demo = demonstrate(buildMissionStart(buildDistrict,Engine,MISSIONS.indexOf(m)),m,points);
  }
  return points.map(({name,where,why},i)=>({ name,where,why, demo:demo[i], caller:caller[i] }));
}
