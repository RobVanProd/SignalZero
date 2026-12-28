// Campaign runtime: evaluates the active mission against the engine after every action and tick.
// Pure logic (no DOM) so it can be tested headless.
import { saveAllConfigs } from '../cli/ios-show.js';
import { buildDistrict } from '../content/district.js';
import { MISSIONS, buildMissionStart, refreshFlows } from '../content/missions.js';
import { Engine } from '../engine/engine.js';
import { restoreSite } from '../field/remote.js';
import { restoreRadio } from './wlan.js';
import { restoreVpn } from './tunnels.js';
import { restorePlant } from './plant.js';
import { restoreOps } from './operations.js';
import { restoreBadges } from './badges.js';
import { restoreCloud } from './station-cloud.js';
import { restoreAudio } from './platform-voices.js';
import { restoreMarket } from './market.js';
import { VPN } from '../engine/vpn.js';
import { observed,signoff } from './signoff.js';

/**
 * A stored shift, ready to go on. One from an older version may lack devices that today's incidents need. Then the network
 * is built anew, as it stands when the incident begins that comes next; results and hints are kept. After a win that is
 * the next incident: with the start of the one just won, its fault would be back and nobody would be told. The coach
 * begins again with the network, or it would stand at its last step in front of a fault nobody has looked at.
 */
export function restoreShift({ s, camp, consoles = {} }) {
  const won = camp.phase === 'complete';
  const ticket = MISSIONS[camp.index]?.response;
  const air = MISSIONS[camp.index]?.wireless;
  const vpn = MISSIONS[camp.index]?.vpn;
  const wall = MISSIONS[camp.index]?.wall;
  const restorers = {plant:restorePlant,operations:restoreOps,badges:restoreBadges,cloud:restoreCloud,announcements:restoreAudio,market:restoreMarket};
  const installed = ['plant','ops','badges','cloud','announcements','market'];
  const whole = Object.keys(buildDistrict().devices).every(id => s.devices[id]) &&
    (!wall || (s.vpn && s.devices[VPN.tunnel] && s.links[VPN.site] &&
      installed.slice(0,installed.indexOf(wall.state)+1).every(k=>s[k]) &&
      (wall.state==='plant' || s.devices['EDGE-RTR'].ops))) &&
    (!vpn || (s.vpn && s.devices[VPN.home] && s.devices[VPN.tunnel] && s.devices['HOME-RTR'] && s.links[VPN.client] &&
      (vpn.phase < 2 || s.links[VPN.site]))) &&
    (won || !ticket || s.flows.some(f => f.id === ticket.via));
  const eng = whole ? new Engine(s) : buildMissionStart(buildDistrict, Engine, Math.min(camp.index + (won ? 1 : 0), MISSIONS.length - 1));
  eng.ensure();
  refreshFlows(eng);
  // Completed shifts need only the saved result. Reconnecting live site
  // controls while opening a report would require obsolete carrier data.
  if (whole && !won && (eng.s.remote || ticket)) restoreSite(eng, ticket, camp);
  if (whole && !won && air) restoreRadio(eng, air, camp);
  if (whole && !won && vpn) restoreVpn(eng, vpn.phase, camp);
  if (whole && !won && wall) restorers[wall.key](eng, wall.phase, camp);
  // in a shift from before the address sheet was kept, the incidents that change it are closed already
  if (!eng.s.ipam) for (const r of camp.results ?? []) MISSIONS.find(m => m.id === r.id)?.file?.(eng);
  if (whole) return { eng, camp, consoles };
  return { eng, camp: { ...camp, phase: won ? 'complete' : 'main', okSince: null, startT: eng.s.t, startChange: eng.s.changeSeq, startEvent: eng.s.eventSeq, coach: {} }, consoles: {} };
}

export class Campaign {
  constructor(eng, saved = null) {
    this.eng = eng;
    this.st = saved ?? { index: 0, phase: 'main', okSince: null, startT: 0, startChange: 0, startEvent: 0, hints: {}, results: [], done: false };
    this.evBefore = null;
  }

  get mission() { return MISSIONS[this.st.index]; }
  get done() { return this.st.done; }

  /** Start mission i (runs its scripted setup). */
  begin(i) {
    const eng = this.eng;
    this.st.index = i;
    this.st.done = false;
    this.st.phase = 'main';
    this.st.revision = 0;
    this.st.okSince = null;
    this.st.startT = eng.s.t;
    this.st.startChange = eng.s.changeSeq;
    this.st.armAt = null;
    this.st.cutAt = null;
    this.st.outage = null;
    this.st.trigger = null;
    delete this.st.clearedProof;
    MISSIONS[i].setup?.(eng);
    this.st.startEvent = eng.s.eventSeq; // Exclude CLI changes made by the incident itself.
    eng.evaluateFlows();
    saveAllConfigs(eng);
    this.st.startChange = eng.s.changeSeq;
    return { radio: MISSIONS[i].radioStart };
  }

  markBefore() { this.evBefore = this.eng.s.eventSeq; }

  goalsFor(phase = this.st.phase) {
    const m = this.mission;
    return phase === 'after' ? m.aftershock.goals : m.goals;
  }

  evidenceStatus() {
    const m = this.mission;
    const since = this.st.okSince;
    return (m.evidence || []).map(req => ({
      label: req.label,
      ok: !!observed(this.eng,req,since),
    }));
  }

  /** Evaluate the mission. source: 'command' | 'tick' | 'action'. */
  evaluate(source = 'action') {
    if (this.st.done) return { status: 'done' };
    const eng = this.eng;
    const m = this.mission;
    const phase = this.st.phase;
    // A won mission stays won until next(); re-evaluating must not record a second result.
    if (phase === 'complete') return { status: 'complete', goals: [], constraints: [], evidence: [] };
    if (phase === 'armed') return { status: 'armed', goals: [], constraints: [], evidence: [] };
    // Even a healthy change to the remote plant makes the previous
    // sign-off stale. Both observations belong to the deployed revision.
    const revision = m.vpn || m.wall ? eng.s.changeSeq : eng.s.remote?.active.changes ?? eng.s.wlan?.revision;
    if (revision !== undefined && revision !== this.st.revision) {
      this.st.okSince = null;
      this.st.revision = revision;
    }
    const goals = this.goalsFor().map(g => ({ label: g.label, ok: !!g.check(eng) }));
    const constraints = phase === 'main' ? (m.constraints || []).map(c => ({ label: c.label, ok: !!c.check(eng) })) : [];
    const allOk = goals.every(g => g.ok) && constraints.every(c => c.ok);
    if (!allOk) {
      this.st.okSince = null;
      return { status: 'open', goals, constraints, evidence: this.evidenceStatus() };
    }
    if (this.st.okSince === null) this.st.okSince = source === 'command' && this.evBefore !== null ? this.evBefore : eng.s.eventSeq;
    if (phase === 'after') {
      this.st.outage = Math.max(0, Math.round(eng.s.t - this.st.cutAt));
      return this.complete(goals, constraints);
    }
    const evidence = this.evidenceStatus();
    if (!evidence.every(e => e.ok)) return { status: 'verify', goals, constraints, evidence };
    if (m.aftershock) {
      // These checks belong to the first restoration. The follow-up
      // fault can outlive the event buffer and change the configuration.
      this.st.clearedProof = signoff(eng,m,this.st);
      this.st.phase = 'armed';
      this.st.armAt = eng.s.t + m.aftershock.delay;
      return { status: 'cleared', goals, constraints, evidence, radio: m.radioWin.split('.')[0] + '.' };
    }
    return this.complete(goals, constraints, evidence);
  }

  /** Advance scripted events; returns an evaluation or null. */
  tick() {
    if (this.st.done) return null;
    const eng = this.eng;
    const m = this.mission;
    if (this.st.phase === 'armed' && eng.s.t >= this.st.armAt) {
      const what = m.aftershock.trigger(eng);
      this.st.trigger = what;
      if (!what) return this.complete([], []);
      this.st.phase = 'after';
      this.st.cutAt = eng.s.t;
      this.st.okSince = null;
      const r = this.evaluate('tick');
      return { ...r, radio: m.aftershock.radio, aftershock: true };
    }
    if (this.st.phase === 'after') return this.evaluate('tick');
    return null;
  }

  useHint() {
    const m = this.mission;
    const n = Math.min(m.hints.length, (this.st.hints[m.id] || 0) + 1);
    this.st.hints[m.id] = n;
    return { tier: n, text: m.hints[n - 1] };
  }

  complete(goals, constraints, evidence = []) {
    const eng = this.eng;
    const m = this.mission;
    const changes = eng.s.changeLog.filter(c => c.seq > this.st.startChange && c.actor === 'player');
    const cmds = eng.s.events.filter(e => e.seq > this.st.startEvent && e.type === 'command');
    const hints = this.st.hints[m.id] || 0;
    const outcome = m.outcome ? m.outcome(eng, { outage: this.st.outage }) : null;
    m.file?.(eng);
    let rep = 500 - hints * 60;
    if (outcome?.outage !== undefined && outcome.outage !== null) rep += outcome.outage <= 5 ? 150 : outcome.outage <= 45 ? 60 : 0;
    const result = {
      id: m.id, title: m.title, simSeconds: Math.round(eng.s.t - this.st.startT), hints, changes: changes.length,
      changeList: changes.map(c => c.desc), commands: cmds.length, unknownCommands: cmds.filter(c => c.unknown).length,
      receipt: this.st.clearedProof ?? signoff(eng,m,this.st),
      outcome, reputation: Math.max(100, rep), completedAt: Date.now(),
    };
    this.st.results.push(result);
    this.st.phase = 'complete';
    return { status: 'won', goals, constraints, evidence, result, radio: m.radioWin };
  }

  /** Move to the next mission after a win. */
  next() {
    if (this.st.index + 1 >= MISSIONS.length) { this.st.done = true; return { done: true }; }
    return this.begin(this.st.index + 1);
  }

  get reputation() { return this.st.results.reduce((a, r) => a + r.reputation, 0); }
}
