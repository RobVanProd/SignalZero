// A field mission has one teaching site and seven work sites. The chapter order
// provides a route for beginners. Every instrument is also available on demand.
import { FIRST_HOP } from './first-hop.js';
import { PATHS } from './paths.js';
import { PLANT } from './plant.js';
import { RADIO } from './radio.js';
import { CLOUD } from './cloud.js';
import { ACCESS } from './access.js';
import { OPERATIONS } from './operations.js';
import { RECOVERY } from './recovery.js';
import { PACKETS } from './packets.js';
import { DESIGN } from './design.js';
import { SERVICES } from './services.js';
import { PROTECTION } from './protection.js';
import { SITE_WORK } from './site-work.js';
import { OBSERVATIONS } from './observations.js';
import { APPLICATIONS } from './applications.js';
import { CONTROL_PLANE } from './control-plane.js';
import { ROLLOUT } from './rollout.js';
import { INCIDENT_DESK } from './incident-desk.js';
import { TEST_KIT } from './test-kit.js';
import { FACILITIES } from './facilities.js';
import { REHEARSALS } from './rehearsals.js';
import { outcomeFor } from './outcomes.js';

const plan = [
  ['First contact', 'Trace a request from a wall jack to a working application.', FIRST_HOP],
  ['Paths through Halden', 'Plan addresses, separate traffic and keep a spare path ready.', PATHS],
  ['Physical plant', 'Trace copper, light, data and power through the equipment room.', PLANT],
  ['Wireless', 'Plan channels, place radios and keep clients moving between cells.', RADIO],
  ['Cloud and edge', 'Route through virtual networks and test the loss of a whole zone.', CLOUD],
  ['Trust and access', 'Restore the right access while keeping private services private.', ACCESS],
  ['Network operations', 'Read telemetry, test a theory and rehearse a safe rollout.', OPERATIONS],
  ['Disaster recovery', 'Lose a router or a whole site. Measure recovery from the user’s end.', RECOVERY],
  ['Inside a packet', 'Follow a packet between links, test its size and deliver it to the right audience.', PACKETS],
  ['Physical and logical design', 'Connect sites, racks and storage. Operate the network during a cut.', DESIGN],
  ['Service delivery', 'Scale a booking service, connect two halls and audit the installed equipment.', SERVICES],
  ['Protecting the district', 'Test access at the network edge, on managed radios and at the equipment room door.', PROTECTION],
  ['On site', 'Match fittings, trace runs, check the rack and test a remote clinic’s backup link.', SITE_WORK],
  ['Follow the evidence', 'Compare user reports, switch records, packet traces and counter changes.', OBSERVATIONS],
  ['Application delivery', 'Follow a file transfer, a voice call and a browser session through their dependencies.', APPLICATIONS],
  ['Network control', 'Select routes, carry IPv6, align clocks and reconcile a cabinet inventory.', CONTROL_PLANE],
  ['Change window', 'Merge a template, rehearse an upgrade and manage provider responsibilities.', ROLLOUT],
  ['Incident desk', 'Review defensive evidence, contain exposure and schedule the final changes.', INCIDENT_DESK],
  ['Test kit', 'Read the address, trace, name, switch and radio measurements behind a diagnosis.', TEST_KIT],
  ['Service boundaries', 'Trace a service through the facility, proxy, translation table, data centers and identity checks.', FACILITIES],
  ['Relief supervisor', 'Decide who owns a repair and which claims the available evidence supports.', REHEARSALS],
];

// Different technicians leave different amounts of the installation intact.
// Rotate the set of existing faults, preserving the site plan and all valid
// repairs. Site zero demonstrates the complete failure on the bench.
function site(spec, n) {
  const job = spec.make(n);
  if (!n) return job;
  const faults = job.fields.filter(f => f.ref !== f.start);
  const seed = n + Number(spec.id.slice(1));
  const repaired = seed % (1 + Math.floor(faults.length / 2));
  for (let i = 0; i < repaired; i++) {
    const f = faults[(i + n + Math.floor(seed / 3)) % faults.length];
    f.start = f.ref;
  }
  return job;
}

export const CHAPTERS = plan.map(([title, blurb, jobs], i) => ({
  title, blurb, no: String(i + 1).padStart(2, '0'),
  jobs: jobs.map(job => ({ ...job, ...outcomeFor(job.id), make: n => site(job, n), chapter: i,
    objectives: [...new Set(job.on.map(k => k.slice(0, 3)))] })),
}));
export const FIELD_MISSIONS = CHAPTERS.flatMap(ch => ch.jobs);
export const fieldMission = id => FIELD_MISSIONS.find(m => m.id === id);
export const fieldFor = objective => FIELD_MISSIONS.filter(m => m.objectives.includes(objective));

// The trainer at a briefing always works on a different plant from the shift.
const warmups = [
  'F01', 'F03', 'F04', 'F08', 'F07', 'F09', 'F03', 'F06', 'F11', 'F29',
  'F10', 'F08', 'F01', 'F94', 'F93', 'F05', 'F21', 'F08', 'F92', 'F02',
  'F16', 'F28', 'F14', 'F33', 'F25', 'F21', 'F31', 'F24', 'F38', 'F36',
  'F19', 'F16', 'F17', 'F18', 'F95',
  'F26', 'F21', 'F27', 'F42', 'F08',
  'F61', 'F13', 'F50', 'F14', 'F15',
  'F32', 'F32', 'F31', 'F102', 'F101',
  'F28', 'F59', 'F73', 'F58', 'F05',
  'F22', 'F21', 'F23', 'F99', 'F38',
  'F43', 'F07', 'F35', 'F33', 'F46',
  'F06', 'F41', 'F29', 'F56', 'F65',
];
export const primerFor = id => fieldMission(warmups[Number(id.slice(1)) - 1]);
