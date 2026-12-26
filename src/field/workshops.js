// Join the three places where a technique is practiced. Progress remains
// owned by the individual modes. No workshop gates a repair or grants it.
import { LESSONS } from '../content/lessons.js';
import { MISSIONS } from '../content/missions.js';
import { primerFor } from './index.js';
import { lessonDue } from '../game/lesson.js';

export const WORKSHOPS = {
  F62:['L24'],
  F26:['L23'], F27:['L23'], F42:['L23'], F78:['L09','L23'],
  F24:['L22'],
  F28:['L21'], F73:['L21'],
  F33:['L20'],
  F25:['L10','L20'], F31:['L19'], F32:['L19'], F79:['L19'],
  F14:['L18'], F15:['L18'],
  F13:['L17'], F50:['L17'],
  F01:['L06'], F02:['L01'], F03:['L02'], F04:['L03'], F05:['L03','L21'], F06:['L08'],
  F07:['L05'], F08:['L04','L10'], F10:['L09'], F54:['L09'],
  F16:['L11'], F17:['L11'], F18:['L11'], F19:['L11'],
  F30:['L12'], F34:['L12'], F101:['L12'],
  F21:['L16'], F98:['L16'],
  F22:['L14'], F36:['L14'], F38:['L14'], F105:['L14','L15'],
  F29:['L13'], F35:['L13'], F66:['L13'],
  F91:['L01'], F92:['L04','L10'], F93:['L03'], F94:['L05','L24'],
};
const reasons = {
  L24:'Build a clinic from its floor plan. Test both desks and leave the accepted settings ready for startup.',
  L23:'Follow the public and private paths. Find the last packet size that fits the managed tunnel.',
  L22:'Trace returning ports, preserve IPv6 discovery and check both permits and denials.',
  L21:'Compare decisions at two desks, the accounting log and the identity of the service.',
  L20:'Compare the same call with and without an upload. Set a limit that preserves both services.',
  L19:'Check the same event on two clocks and measure traffic between polls.',
  L18:'Check a powered port and its data path separately. Transfer the equipment room to a protected supply.',
  L17:'Read both directions of the optical handoff. Find a loss that a ping can miss.',
  L01:'Watch one packet leave a desk. See what a switch does and when a router takes over.',
  L02:'Follow the lease messages across the relay. Restore a new client without disturbing its neighbor.',
  L03:'Watch a Windows client keep an old address after the server changes. Compare the cache and the live answer.',
  L04:'Read both routers. The request can arrive while the reply gets lost.',
  L05:'Follow a tagged frame, then prove the visitor can resolve a name without opening staff records.',
  L06:'Pull an uplink, measure it and repatch it. Compare the local reply with the gateway test.',
  L07:'Put all six foundation lessons together. Two faults share one clinic and you choose the tests.',
  L08:'Draw two ranges, set the router masks and see how one office can lose half its desks.',
  L09:'Check the same page twice. A working IPv4 path can conceal an IPv6 failure.',
  L10:'Pause as the routers synchronize. Compare what each learned with the route it selected.',
  L11:'Compare a wired desk with a wireless one. Read airtime and measure both sides of the link.',
  L12:'Move remote management to the next operator. Verify access before and after a restart rehearsal.',
  L16:'Send two requests from the same source port. Track each reply through the shared address.',
  L15:'Bring Wi-Fi, IPv6 and recovery together. Prove each path before opening the clinic.',
  L14:'Sweep a pool of application workers, then prove capacity and recovery under separate outages.',
  L13:'Watch a client choose between two offers. Capture the exchange on either side of a switch filter.',
};

export function latestWorkshop(saved = {}) {
  const active = LESSONS.filter(l => saved?.[l.id]?.i >= 0 && saved[l.id].i < l.steps.length);
  return active.sort((a,b) => (saved[b.id].touched || saved[b.id].startedAt || 0) -
    (saved[a.id].touched || saved[a.id].startedAt || 0))[0];
}

const lessonById = id => LESSONS.find(l => l.id === id);
const lab = (id, reason, step) => ({ lesson:lessonById(id), id, reason:reason || reasons[id], step });

// Choose at most one detour. An unfinished job or a due field recheck
// stays ahead of optional extensions. A recently practiced skill gets
// first choice of a console lab or a matching call in the district.
export function workshopFor(route, progress, saved, room = false, now = Date.now()) {
  const {next, stages} = route;
  if (next.active) return null;
  const active = latestWorkshop(saved);
  if (active) return lab(active.id, 'Pick up at step ' + (saved[active.id].i + 1) + ' of ' + active.steps.length +
    '. ' + active.steps[saved[active.id].i].title + '.', 'resume');
  if (next.due) return null;
  const past = progress?.lessons || {};
  const tasks = stages.flatMap(s=>s.steps);
  const done = id => past[id] || saved?.[id]?.i === lessonById(id).steps.length;
  const due = LESSONS.find(l => lessonDue(past[l.id],now));
  if (due) return lab(due.id, 'It has been at least a day. Diagnose a different fault at another site without Show me.', 'transfer');
  if (next.job && next.solo && !next.done) {
    const id = WORKSHOPS[next.id]?.find(l=> !done(l));
    if (id) return lab(id);
  }
  if (!done('L01') && !tasks.some(t => t.done || t.time)) return lab('L01');
  if (!done('L07') && LESSONS.slice(0,6).every(l => done(l.id))) return lab('L07');
  if (!done('L24') && ['L05','L06','L07','L08','L12'].every(done)) return lab('L24');
  if (!done('L15') && ['L09','L11','L14'].every(done)) return lab('L15');
  const last = tasks.filter(t => t.done && t.time).sort((a,b) => b.time - a.time)[0];
  if (!last?.job) return null;
  const id = WORKSHOPS[last.id]?.find(l=> !done(l));
  if (id) return lab(id);
  if (!room) return null;
  const incident = MISSIONS.find(m => primerFor(m.id)?.id === last.id && !progress?.missions?.[m.id]?.completions);
  if (!incident) return null;
  return { incident, id:incident.id, reason:'Apply ' + last.id + ' in a separate copy of the district. Your saved shift stays in place.' };
}
