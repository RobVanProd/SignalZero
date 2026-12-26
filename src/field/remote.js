// Campaign-only work. The site is connected to an existing service flow.
// Its deployed settings, draft and rollback point live with the shift.
// Neither the field history nor the exam record participates in a win.
import { fieldMission } from './index.js';
import { healthy, settings } from './instruments.js';
import { FieldRun } from './run.js';

const clock = eng => () => Math.round(eng.s.t * 1000);
export function remoteRun(eng) {
  const file = eng.s.remote;
  return new FieldRun(fieldMission(file.spec), file, { site: file.n, clock: clock(eng) });
}

export function disconnectSite(eng) {
  eng.s.flows = eng.s.flows.filter(f => f.id !== 'remote');
  delete eng.s.flowState.remote;
  delete eng.s.remote;
}

export function connectSite(eng, ticket, saved = null) {
  const { id, field, n, via, label } = ticket;
  const spec = fieldMission(field);
  const uplink = eng.s.flows.find(f => f.id === via);
  if (!uplink) throw new Error(id + ' has no carrier service ' + via);
  eng.s.remote = { id, spec: field, n, active: saved?.active };
  eng.s.flows.push({ id: 'remote', kind: 'remote', via, from: uplink.from, district: spec.district, label });
  refreshSite(eng);
}

export function restoreSite(eng, ticket, camp) {
  const saved = eng.s.remote;
  disconnectSite(eng);
  if (!ticket) return;
  const matches = saved?.id === ticket.id && saved.spec === ticket.field;
  // Rebuild the service and its dependency from the mission, not the
  // serialized lights. Losing a draft does not lose the actual district.
  connectSite(eng, ticket, matches ? saved : null);
  eng.s.remote.baseline = matches && Array.isArray(saved.baseline) ? saved.baseline :
    eng.s.flows.filter(f => f.id !== 'remote').map(f => f.id);
  if (eng.s.remote.active !== saved?.active) camp.okSince = null;
  eng.evaluateFlows({ record: false });
}

// Also run this on restore. Saved status lights never supply proof.
export function refreshSite(eng) {
  const flow = eng.s.flows.find(f => f.kind === 'remote');
  if (!flow || !eng.s.remote) return;
  const report = remoteRun(eng).live;
  const failure = report.tests.find(t => !t.ok);
  flow.service = { ok: !failure, detail: failure ? failure.label + ' · ' + failure.reading : 'Site checks pass' };
}

export function deploySite(eng, run, rollback = false) {
  if (run.state !== eng.s.remote?.active) return { changed: false, errors: {} };
  const result = rollback ? run.undo() : run.deploy();
  if (result?.changed) {
    refreshSite(eng);
    eng.mutated(run.spec.tool + ' · ' + (rollback ? 'rollback' : 'deploy') + ' · rev ' + run.state.changes);
    eng.evaluateFlows({ record: false });
  }
  return result;
}

export function verifySite(eng) {
  const run = remoteRun(eng);
  if (run.dirty) return false;
  refreshSite(eng);
  eng.evaluateFlows({ record: false });
  const ok = healthy(run.live) && eng.s.flowState.remote.ok;
  run.state.checked = run.state.changes;
  run.state.attempts++;
  eng.event({ type: 'site-test', order: eng.s.remote.id, revision: run.state.changes, ok });
  return ok;
}

export function commissionSite(eng) {
  const run = remoteRun(eng);
  run.state.draft = settings(run.job, 'ref');
  deploySite(eng, run);
}
