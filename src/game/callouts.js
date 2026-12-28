// Curated rotations in the live district. No changes to the campaign, exam, or random ticket requirements.
import { ChallengeRun } from '../content/challenges.js';
import { carries } from '../engine/switching.js';
import { calloutPlan } from '../content/callout-steps.js';
import { observed, signoff } from './signoff.js';

function calloutGuards(ch) {
  const eng = ch.eng, devices = eng.s.devices, ids = ch.faults.map(f => f.id);
  const checks = [];
  if (ids.includes('stp-off') || ids.includes('trunk-pruned')) {
    const vlans = Object.values(ch.params.vlans);
    const intact = ['ACCESS-SW', 'DIST-SW-B'].every(host => {
      const sw = devices[host];
      return vlans.every(v => !(sw.stp.disabled || []).some(([low, high]) => v >= low && v <= high)) &&
        ['Gi0/23', 'Gi0/24'].every(port => {
          const wire = eng.linkAt(host, port);
          const other = wire && (wire.a.dev === host ? wire.b.dev : wire.a.dev);
          return other === (host === 'ACCESS-SW' ? 'DIST-SW-B' : 'ACCESS-SW') &&
            eng.portUp(host, port) && sw.ports[port].mode === 'trunk' &&
            vlans.every(v => carries(sw, sw.ports[port], v));
        });
    });
    checks.push({ label: 'Both risers carry all assigned VLANs with loop protection', ok: intact });
  }
  if (ids.includes('duplex')) {
    const [host, port] = ch.faults.find(f => f.id === 'duplex').ctx.where;
    const link = eng.linkAt(host, port.replace(/^g/i, 'Gi'));
    const both = link && [link.a, link.b].every(end => {
      const p = devices[end.dev].ports[end.port];
      return p.speed === 'auto' && p.duplex === 'auto';
    });
    checks.push({ label: 'Both voice link partners negotiate speed and duplex', ok: !!both && eng.linkStatus(link.id).up });
  }
  if (ids.includes('acl-dns')) {
    const router = devices['EDGE-RTR'];
    const guest = router.subifs['Gi0/1.' + ch.params.vlans.guest];
    checks.push({ label: 'Keep the guest inbound policy attached', ok: guest?.aclIn === 'GUEST-IN' });
  }
  if (ids.includes('ipv6-acl-nd')) {
    checks.push({ label: 'Keep WAN6-IN filtering inbound traffic', ok: devices['EDGE-RTR'].ports['Gi0/0'].ipv6?.filterIn === 'WAN6-IN' });
  }
  return checks;
}

export class CalloutRun extends ChallengeRun {
  constructor(ch, call, guided = false, topic = null) {
    super(ch);
    this.topic = topic;
    if (!call.seeds.includes(ch.seed) || ch.faults.length !== call.faults.length ||
        !ch.faults.every(f => call.faults.includes(f.id))) throw new Error('Layout does not match ' + call.id);
    // Every branch proof uses in-band access to the branch PC from a local console.
    if (call.faults.some(id => id.startsWith('ospf-')) && !ch.objectives.includes('3.5')) ch.objectives.push('3.5');
    this.call = call;
    this.guided = !!guided;
    this.plan = calloutPlan(ch, call);
    // The duty engineer, live checklist and final receipt use the same
    // proof. Cases can require both a working and a refused connection.
    this.checks = this.plan.proofs.map(step => ({
      label: [step.host, step.text || 'Test call', step.expected].join(' · '), match: step.match,
    }));
    this.readings = new Map();
    this.index = 0;
    this.lastEvent = ch.eng.s.eventSeq;
    this.lastChange = 0;
    this.firstChange = Infinity;
    this.invalidateAt = this.lastEvent;
    this.remotePC = false;
    this.guards = calloutGuards(ch);
    this.checking = false;
    this.lastStep = null;
  }

  observations() {
    return this.plan.findings.map(s => ({ label: s.label, ok: this.readings.has(s.id), early: this.readings.get(s.id) === 'before' }));
  }

  get proofSince() {
    return this.okSince === null ? null : Math.max(this.okSince, this.invalidateAt);
  }

  evidence() {
    return this.checks.map(check => ({ label: check.label, ok: !!observed(this.eng, check, this.proofSince) }));
  }

  ready() {
    return this.lastChange > 0 && this.guards.every(g => g.ok) && this.readings.size === this.plan.findings.length;
  }

  collect() {
    const state = this.eng.s;
    const changes = state.changeLog.filter(c => c.actor === 'player' && c.seq > this.lastChange);
    if (changes.length) {
      this.firstChange = Math.min(this.firstChange, changes[0].seq);
      this.lastChange = changes.at(-1).seq;
      // A later change invalidates prior evidence, even if the service stayed green throughout.
      this.invalidateAt = state.eventSeq;
      this.okSince = null;
    }
    this.lastStep = null;
    for (const ev of state.events) {
      if (ev.seq <= this.lastEvent || ev.secret || ev.unknown || ev.unsimulated || ev.insecure) continue;
      if (ev.host === 'DISPATCH-01' && ev.target === 'BRANCH-PC') {
        if (ev.type === 'ssh' && ev.ok && ev.stage === 'login') this.remotePC = true;
        if (ev.type === 'ssh-close' || ev.type === 'ssh-lost') this.remotePC = false;
      }
      for (const s of this.plan.findings) {
        if (!this.readings.has(s.id) && s.match(ev)) this.readings.set(s.id, ev.changeSeq < this.firstChange ? 'before' : 'after');
      }
      const step = this.plan.steps[this.index];
      if (step && step.match(ev)) {
        this.lastStep = step;
        this.index++;
      }
    }
    this.lastEvent = state.eventSeq;
  }

  follow(health) {
    const { steps, testsAt, proofs, findings } = this.plan;
    this.checking = false;
    if (this.done) { this.index = steps.length; return; }
    if (health.ok && this.guards.every(g => g.ok) && this.lastChange) {
      const missing = findings.find(s => !this.readings.has(s.id));
      if (missing) {
        // A learner repaired first. Accept a live inspection now and report the missed baseline.
        const n = steps.indexOf(missing);
        const remote = missing.host === 'BRANCH-RTR';
        if (!remote || this.index < n - 1 || this.index > n) this.index = remote ? n - 1 : n;
        return;
      }
      const evidence = this.evidence();
      const need = proofs.find((_, n) => !evidence[n].ok);
      if (need) this.index = steps.indexOf(need) - (need.host === 'BRANCH-PC' && !this.remotePC ? 1 : 0);
    } else if (this.index >= testsAt) {
      // On a routing change the application can take time to recover. Never turn a bad test into proof.
      this.index = testsAt;
      this.checking = true;
    }
  }

  evaluate(source = 'action') {
    if (this.done) return { status: 'won', result: this.result };
    this.collect();
    this.guards = calloutGuards(this.ch);
    if (!this.guards.every(g => g.ok)) this.invalidateAt = this.eng.s.eventSeq;
    const ev = super.evaluate(source);
    this.follow(ev.health);
    if (ev.status === 'won') {
      const early = this.observations().every(o => o.early);
      Object.assign(ev.result, {
        call: this.call.id, early, guided: this.guided,
        receipt: signoff(this.eng, { evidence: this.checks }, { okSince: this.proofSince, startT: this.startT }),
        independent: early && !this.guided && !this.hints && !ev.result.collateral,
        // Curated cases have their own practice record. Never count them as unseen random tickets.
        unguided: false,
      });
    }
    return ev;
  }

  focus() {
    if (!this.checking) return this.plan.steps[this.index];
    return {
      id: this.call.id + '-check', title: 'Watch the service board', must: true, done: () => false,
      how: 'Wait up to a minute for routing, leases and links to settle. If a check stays red, use Review the steps in the console. Check the command output and the intended settings.',
    };
  }

  help() {
    return {
      next: this.done ? null : 1,
      label: this.guided ? 'Review the steps' : 'Call the coach · switches to guided',
      text: this.guided && this.hints ? 'Guided practice. Compare your current settings before repeating a change. Use end at a configuration prompt or exit from a remote session.' :
        this.walked ? 'The duty engineer helped with this ticket. You can still finish the repair or call the coach for the next step.' : '',
    };
  }

  requestHelp() {
    if (this.done) return;
    this.hints++;
    this.guided = true;
    this.index = 0;
    this.checking = false;
    this.lastStep = null;
  }
}

export function nextCallSite(call, book = {}, now = Date.now()) {
  const record = book?.[call.id] || {};
  const sites = call.seeds;
  const rotated = sites.slice();
  const last = sites.indexOf(record.lastSeed);
  if (last >= 0) rotated.push(...rotated.splice(0, last + 1));
  const due = record.firstSolo && now - record.firstSolo.at >= 86400000 && !record.later;
  return rotated.find(seed => (!due || seed !== record.firstSolo.seed) && seed !== record.lastSeed) || rotated[0];
}

export function recordCallout(progress, result) {
  const book = progress.callouts ||= {};
  const row = book[result.call] ||= {};
  const at = result.completedAt, seed = result.seed;
  row.closed = (row.closed || 0) + 1;
  row.lastSeed = seed;
  row.last = { at, seed, early: result.early, guided: result.guided, collateral: result.collateral, independent: result.independent };
  if (result.independent) {
    row.firstSolo ||= { at, seed };
    if (row.firstSolo.seed !== seed && at - row.firstSolo.at >= 86400000) row.later ||= { at, seed };
  }
  return row;
}
