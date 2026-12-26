// A teaching sequence across the subject chapters. Each dispatch call follows
// the last of its three instruments. No new ledger, gates or combined score.
import { fieldMission } from './index.js';
import { CALLS } from './calls.js';

const sections = [
  ['Open the clinic',
    'Get a desk online. Follow the request through its cable, address, lease and name to an application. Then check the rest of the building.',
    '01 02 03 04 05 12 06 45 50 15 17 19 67 75 68'],
  ['Connect the floors',
    'Carry several services on a shared network. Test who can connect, which route wins, how a spare takes over and what the equipment reports.',
    '07 08 09 39 11 31 32 61 62 63 14 16 43 28 57'],
  ['Keep a call alive',
    'Trace a voice or video call from the handset to the far side of town. Isolate radio, transport, load and packet size problems.',
    '41 10 54 66 69 72 18 33 25 13 27 42 64 65 74'],
  ['Run the archive',
    'Link the buildings and scale a public service. Follow the data all the way into storage and test what survives a failure.',
    '70 76 77 46 47 53 48 49 23 21 44 52 22 51 38'],
  ['Protect the district',
    'Decide who should have access and prove everyone else stays out. Preserve the evidence when reports disagree.',
    '26 24 30 20 56 60 29 35 58 73 84 89 86 87 88'],
  ['Lead the handover',
    'Plan recovery, rehearse changes and make trade-offs with incomplete information. Leave a service another engineer can operate.',
    '36 37 40 55 59 34 71 78 79 80 81 82 83 85 90'],
  ['Take the relief desk',
    'Read the tools yourself. Use the records to decide what failed, what a test can prove and when to hand the case to another team.',
    '91 92 93 94 95 96 97 98 99 100 101 102 103 104 105'],
];

const covered = new Set();
export const ROUTE = sections.map(([name, goal, order], index) => {
  const jobs = order.split(' ').map(id => fieldMission('F' + id));
  const steps = [];
  for (const job of jobs) {
    covered.add(job.id);
    steps.push({ id: job.id, job, index });
    for (const call of CALLS) {
      if (call.stations.some(s => s.field === job.id) && call.stations.every(s => covered.has(s.field)))
        steps.push({ id: call.id, call, index });
    }
  }
  return { name, goal, index, steps };
});

const tasks = ROUTE.flatMap(section => section.steps);

export function itinerary(status, calls) {
  const steps = tasks.map(step => {
    const { id, job, call } = step;
    if (call) {
      const f = calls[id];
      const ready = call.stations.every(s => status[s.field].solo);
      const active = !!f.active, done = !!f.completed;
      return { ...step, active, done, ready, time: f.active?.started || f.last?.at || 0, title: call.title,
        label: active ? 'Resume' : done ? 'Report' : 'Take call',
        purpose: !ready ? 'Try the three related jobs solo before taking this call, or go straight to the caller.' :
          'Choose your tests from the caller’s symptoms. Flag a measurement, repair the service and call back.' };
    }
    const s = status[id];
    return { ...step, active: s.active, done: s.solo, title: job.title, due: s.due, time: s.time, state: s.label,
      label: s.active ? 'Resume' : s.due ? 'Recheck' : s.done ? s.solo ? 'Replay' : 'Try solo' : 'Start',
      purpose: s.active ? 'Pick up your saved draft and check the live readings.' :
        s.due ? 'Check what you remember at a changed site, without coaching.' :
          s.done ? 'Try another site without coaching. Your previous settings will fail here.' : job.action,
      solo: !!s.done };
  });
  const latest = steps.filter(t => t.active).sort((a,b) => b.time - a.time)[0];
  const overdue = steps.filter(t => t.due);
  // Keep the next new job visible even with a backlog of later rechecks.
  const fresh = steps.find(t => !t.done && (!t.call || t.ready));
  const review = steps.filter(t => t.call && !calls[t.id].last?.first).sort((a,b) => a.time - b.time)[0];
  const next = latest || overdue[0] || fresh || review || [...steps].sort((a,b) => a.time - b.time)[0];
  const stages = ROUTE.map(r => {
    const tasks = steps.filter(t => t.index === r.index);
    const count = key => tasks.filter(t => t[key] && t.done).length;
    return { ...r, steps: tasks, solo: count('job'), calls: count('call') };
  });
  return { stages, next, fresh, overdue };
}
