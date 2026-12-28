// A user's actual console commands and wall instruments. Avoid directly
// setting evidence so a regression in a readback cannot hide behind a
// passing health report.
import { cli } from '../src/content/faults.js';
import { plantTest } from '../src/game/plant.js';
import { accessTest } from '../src/game/badges.js';
import { cloudTest } from '../src/game/station-cloud.js';
import { opsTest } from '../src/game/operations.js';
import { LAB_LOGIN } from '../src/cli/ssh.js';
import { ALL_FAULTS } from '../src/content/challenges.js';

export function repair(eng,fault) {
  ALL_FAULTS.find(f => f.id === fault.id).fix(eng,fault.ctx);
}
export function measurements(ch) {
  const {eng,duty} = ch;
  if (eng.s.managementTarget) return [
    ['EDGE-RTR','enable','show startup-config | include transport input'],
    ['DISPATCH-01','ssh '+LAB_LOGIN.user+'@'+eng.s.managementTarget,LAB_LOGIN.password],
  ];
  return duty[duty.wall.key].tests.map(t=> t.where === 'WALL' ? ['WALL',t.test] :
    t.where === 'VOIP-PHONE' ? [t.where] : [t.where,t.cmd]);
}
export function observe(eng,[where,...cmds]) {
  const s = eng.s;
  if (where === 'WALL' && s.ops) {
    const sample = s.ops.readings.poll?.samples;
    const rate = sample && (sample[1]-sample[0])*8/60/1e6;
    return opsTest(eng,cmds[0],rate);
  }
  if (where === 'WALL') return (s.plant ? plantTest : s.badges ? accessTest : cloudTest)(eng,cmds[0]);
  if (where === 'VOIP-PHONE') return eng.event({ type:'voip-test',host:where,mos:s.flowState.voice.metric.mos });
  if (where === 'CCTV') return eng.event({ type:'view', what:'cctv', live:s.flowState.cams.metric.reach });
  return cli(eng)(where,...cmds);
}
