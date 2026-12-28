// Night Shift challenges: randomised addressing + injected faults, generated from a verified-healthy network.
// The generator proves every challenge is solvable before handing it out:
//   healthy network passes all checks  ->  injected faults break at least one user-facing flow
//   ->  the reference repair (applied to a copy) restores every check.
import { Engine } from '../engine/engine.js';
import { shiftRadio } from '../game/wlan.js';
import { evaluateRadio } from '../engine/wireless.js';
import { proofFor } from './challenge-proof.js';
import { DUTY_FAULTS, dutyOrder, dutyChecks, additionalService, specialistReport } from './duty-faults.js';
import { buildDistrict, DEFAULT_PARAMS } from './district.js';
import { MISSIONS, enableFlows } from './missions.js';
import { saveAllConfigs } from '../cli/ios-show.js';
import { FAULTS, SERVER_MASK, clinicPlanCheck } from './faults.js';
import { calloutLayout } from './callouts.js';
export { FAULTS };
export const ALL_FAULTS = [...FAULTS, ...DUTY_FAULTS, SERVER_MASK];

// Every randomized incident exercises the troubleshooting method. Other
// objectives only earn a mark if a matching fault is actually in the ticket.
const topics = faults => [...new Set([...faults.flatMap(f => f.objectives), '5.1'])];
export const CHALLENGE_TOPICS = new Set(topics(ALL_FAULTS));
export const primaryFaults = (topic,focus) => ALL_FAULTS.filter(f => {
  if (topic === 'auto') return !focus?.length || focus.some(o => o === '5.1' || f.objectives.includes(o));
  return ['any','5.1'].includes(topic) || f.objectives.includes(topic);
});

export function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rng, xs) => xs[Math.floor(rng() * xs.length)];

export function randomParams(rng) {
  const site = 16 + Math.floor(rng() * 230);
  const pool = [11, 12, 15, 21, 25, 31, 33, 50, 60, 70, 80, 99, 101, 110, 120, 130, 150, 200, 210, 220];
  const take = () => pool.splice(Math.floor(rng() * pool.length), 1)[0];
  const vlans = { clinic: take(), staff: take(), guest: take(), cams: take() };
  vlans.doors = vlans.cams + 1;
  while ([vlans.clinic, vlans.staff, vlans.guest].includes(vlans.doors)) vlans.doors++;
  const used = new Set();
  const oct = () => { let o; do { o = 1 + Math.floor(rng() * 250); } while (used.has(o) || Object.values(vlans).includes(o)); used.add(o); return o; };
  return { site, vlans, octets: { clinic: oct(), staff: oct(), guest: oct(), cams: oct() }, wan: DEFAULT_PARAMS.wan };
}

let kept = null;
/**
 * A repaired district with all challenge services enabled. Playing through the initial
 * repairs takes a quarter of a second, and the same district is often wanted again at once (another attempt, the
 * solution), so the last one is kept as text and handed out as a copy.
 */
export function buildHealthy(params) {
  const key = JSON.stringify(params);
  if (kept?.key !== key) kept = { key, state: JSON.stringify(repaired(params).s) };
  return new Engine(JSON.parse(kept.state));
}

function repaired(params) {
  const eng = new Engine(buildDistrict(params));
  eng.converge();
  eng.s.flows = [];
  enableFlows(eng, ['clinic', 'backup']);
  for (const m of MISSIONS) {
    if (m.act >= 3) continue; // Later acts use one-off installations. Tickets get their own channel plan.
    m.setup?.(eng);
    m.reference(eng);
    eng.advance(3);
  }
  // remove the rogue device from the final mission
  delete eng.s.links.rogue;
  delete eng.s.links.rogue2;
  delete eng.s.devices['ROGUE-AP'];
  for (const l of Object.values(eng.s.links)) l.cut = false;
  eng.s.wlan = shiftRadio(eng.s.params);
  eng.reindex();
  eng.mutated('maintenance window closed', 'system');
  eng.advance(35);
  enableFlows(eng, ['clinic', 'backup', 'guest', 'isolation', 'nurse', 'staff', 'cams', 'voice', 'ipv6', 'branch', 'branch-share']);
  eng.s.changeLog = [];
  eng.s.events = [];
  for (const d of Object.values(eng.s.devices)) { if (d.logging) d.logging = []; if (d.journal) d.journal = d.journal.slice(-20); }
  return eng;
}

export function healthReport(eng) {
  eng.evaluateFlows({ record: false });
  const flows = eng.s.flows.map(f => ({ id: f.id, label: f.label, ok: !!eng.s.flowState[f.id]?.ok && !eng.s.flowState[f.id]?.degraded, detail: eng.s.flowState[f.id]?.detail }));
  const guest = flows.find(f => f.id === 'guest');
  if (guest?.ok && eng.s.wlan) {
    const rf = evaluateRadio(eng.s.wlan);
    if (!rf.identity || !rf.capacity) {
      guest.ok = false;
      guest.label = !rf.identity ? 'Guest Wi-Fi · check client profiles' : 'Guest Wi-Fi · check airtime and payload';
    }
  }
  const duty = additionalService(eng);
  if (duty) flows.push(duty);
  if (eng.s.clinicPlan) flows.push(clinicPlanCheck(eng));
  const storm = eng.storms().size > 0;
  return { ok: flows.every(f => f.ok) && !storm, flows, storm };
}

/** What users say about a monitored service: when it is down, and when it answers but badly. */
const COMPLAINTS = {
  'clinic-plan': ['Check the saved and live CLINIC-APP settings against IPAM after the migration.'],
  clinic: ['Dispatch cannot open clinic records.', 'Clinic records open very slowly at dispatch.'],
  backup: ['The offsite backup job failed.', 'The offsite backup job is running far behind.'],
  guest: ['Lobby guests cannot open the visitor portal.', 'Lobby guests say the Wi-Fi is very slow.'],
  isolation: ['Security scanner: a guest device reached clinic systems.'],
  nurse: ['Ward B nurses cannot load patient records.', 'Patient records load very slowly in Ward B.'],
  staff: ['Staff laptops in Sector B cannot open clinic records.', 'Clinic records open very slowly on staff laptops in Sector B.'],
  cams: ['Some camera feeds are black.', 'Camera feeds stutter.'],
  voice: ['Dispatch cannot place calls.', 'Dispatch calls are choppy and drop words.'],
  ipv6: ['Dispatch says IPv6-only sites will not load.', 'Dispatch says IPv6-only sites load very slowly.'], // ---- ipv6
  branch: ['The branch clinic cannot open clinic records.', 'The branch clinic says clinic records open very slowly.'],
  inbound6: ['Security scanner: our servers can be reached from the internet over IPv6.'],
  'branch-share': ['Dispatch cannot open the branch clinic\'s file share.', 'The branch clinic\'s file share is very slow from dispatch.'],
};

function complaint(eng, id) {
  const message = specialistReport(eng,id);
  if (message) return message;
  const st = eng.s.flowState[id];
  const works = id === 'voice' ? st?.metric?.mos > 1 : st?.ok; // a call that connects, a page that opens
  return COMPLAINTS[id][works ? 1 : 0] ?? COMPLAINTS[id][0];
}

/** Method hints never reveal addresses: they name the layer and the instrument. */
const HINTS = {
  '2.3': 'Check the saved wireless profile at GUEST-KIOSK with netsh wlan show interfaces. Compare it with the access point in M → Wireless.',
  '2.2': 'Work at Layer 2: interface status, VLAN membership, trunks and spanning tree on the switches between the user and the gateway.',
  '3.4': 'Look at the address the affected client actually has (ipconfig /all) and at the service that should have given it.',
  '2.1': 'Follow the packet past the gateway: tracert from the affected client, then the router\'s routing table and NAT.',
  '1.7': 'Compare the client\'s address, mask and gateway with the router interface for that VLAN.',
  '5.4': 'Measure first (pathping / a test call), then read interface error counters along the path.',
  '5.2': 'Check the physical layer: interface status, speed/duplex, error counters, logs.',
  '4.3': 'Read the ACL hit counters (show access-lists) while repeating the failing test.',
  '5.3': 'Separate name, address, path and service: nslookup, ping by IP, tracert, then curl -v.',
  '1.4': 'Which protocol and port does the failing application need, and does anything filter it?',
  '1.8': 'Check IPv6 layer by layer: does the client have a global IPv6 address and a default router (ipconfig, ip -6 addr, ip -6 route)? Does the router advertise, route and resolve neighbors (show ipv6 interface, show ipv6 route, show ipv6 neighbors, show ipv6 access-list)?', // ---- ipv6
};

/**
 * Generate a verified challenge. A bare seed replays the original pool.
 * The full district uses topic: an objective ID, 'any' or 'auto'. The
 * first fault owns the wall. A second fault uses a separate station.
 * Returns { eng, seed, params, faults: [{ id, title, objectives, ctx }], ticket, objectives }
 */
export function generateChallenge(seed, opts = {}) {
  const rng = rngFrom(seed);
  const params = randomParams(rng);
  // A practice set can supply a topic as its return address. Only a
  // random ticket may use that topic to choose different faults.
  const layout = opts.call && calloutLayout(opts.call, seed, rng).map(id => FAULTS.find(f => f.id === id));
  if (layout?.some(f => !f)) throw new Error('Missing fault for ' + opts.call.id);
  const base = buildHealthy(params);
  const h0 = healthReport(base);
  if (!h0.ok) throw new Error(`healthy build is not healthy for seed ${seed}: ${JSON.stringify(h0.flows.filter(f => !f.ok))}`);
  const snapshot = base.snapshot();
  const n = opts.faults === 2 ? 2 : 1;
  const weighted = FAULTS.flatMap(f => (opts.focus?.some(o => f.objectives.includes(o)) ? [f, f, f] : [f]));
  const first = opts.primary ? ALL_FAULTS.filter(f => f.id === opts.primary) :
    opts.topic ? primaryFaults(opts.topic,opts.focus) : weighted;
  if (!layout && !first.length) throw new Error('No such challenge topic');
  const second = FAULTS.filter(f => !f.id.startsWith('wifi-'));
  for (let attempt = 0; attempt < (layout ? 1 : 12); attempt++) {
    const chosen = layout || [pick(rng,first)];
    while (!layout && chosen.length < n) {
      const f = pick(rng, DUTY_FAULTS.includes(chosen[0]) ? second : weighted);
      if (!chosen.includes(f)) chosen.push(f);
    }
    // Reloading the DHCP scope starts a stopped daemon. A client can
    // still lack its lease briefly, which looks like an independent
    // failure in a flow check even though that daemon is running again.
    if (chosen.some(f => f.id==='dhcp-stopped') && chosen.some(f => f.id==='dhcp-bad-router')) continue;
    // Contrast two return-path diagnoses on separate tickets.
    if (chosen.includes(SERVER_MASK) && chosen.some(f => f.id==='server-gateway')) continue;
    // Stop a service last so other setup changes cannot restart it.
    chosen.sort((a, b) => a.id.endsWith('-stopped') - b.id.endsWith('-stopped'));
    const eng = new Engine(JSON.parse(JSON.stringify(snapshot)));
    eng.ensure();
    const ctxs = chosen.map(f => f.inject(eng, rng));
    eng.advance(2);
    const broken = healthReport(eng);
    if (broken.ok) continue;
    // Prove solvability on a copy.
    const proof = new Engine(eng.snapshot());
    proof.ensure();
    chosen.forEach((f, i) => f.fix(proof, ctxs[i]));
    proof.advance(3);
    if (!healthReport(proof).ok) continue;
    // Each fault must hurt by itself, even in a three-fault practice case.
    const failing = broken.flows.filter(f => !f.ok).map(f => f.id);
    const groups = chosen.length === 1 ? [failing] : chosen.map((f, i) => {
      const rest = new Engine(eng.snapshot());
      rest.ensure();
      chosen.forEach((g, k) => { if (k !== i) g.fix(rest, ctxs[k]); });
      rest.advance(3);
      return healthReport(rest).flows.filter(x => !x.ok && failing.includes(x.id)).map(x => x.id);
    });
    if (groups.some(group => !group.length) || !assignmentChecks(eng,groups,chosen).length) continue;
    saveAllConfigs(eng); // whoever made the change also saved it: startup and running configuration agree
    eng.s.changeLog = ctxs.map(c => ({ t: eng.s.t - 600, desc: c.change, actor: 'change record', seq: 0 }));
    eng.s.events = [];
    eng.s.eventSeq = 0;
    eng.s.changeSeq = 0;
    return {
      eng, seed, params, duty:dutyOrder(eng),
      faults: chosen.map((f, i) => ({ id: f.id, title: f.title, objectives: f.objectives, ctx: ctxs[i] })),
      failing, groups,
      ticket: failing.map(id => complaint(eng, id)),
      // 5.1, the method itself: a ticket gives symptoms only, and closing it takes a finding, a change and a proof
      objectives: topics(chosen),
    };
  }
  throw new Error(`could not generate a verified challenge for seed ${seed}`);
}

function assignmentChecks(eng,groups,faults) {
  if (!eng.s.duty) return proofFor(eng,groups,faults);
  const other = groups.filter((_,i)=>faults[i]?.id !== eng.s.duty);
  const readings = proofFor(eng,other,faults.filter(f => f.id !== eng.s.duty));
  if (other.length && !readings.length) return [];
  const all = dutyChecks(eng);
  return [...all,...readings.filter(r => !all.some(t => t.label === r.label))];
}

/** Evaluates a challenge run: every flow healthy, no loop, and the player verified after the fix. */
export class ChallengeRun {
  constructor(ch) {
    this.ch = ch;
    this.eng = ch.eng;
    this.okSince = null;
    this.evBefore = null;
    this.hints = 0;
    this.walked = false;
    // Only the generated district. Never replay a player's commands or
    // advance the district used to attribute a loss while time passes.
    this.arrival = JSON.stringify(this.eng.s);
    this.startT = this.eng.s.t;
    this.done = false;
    // the same network without anybody touching it: it tells what fails by itself while time passes
    this.untouched = new Engine(this.eng.snapshot());
    this.untouched.ensure();
    this.own = new Set(ch.failing);
    this.checks = assignmentChecks(this.eng, ch.groups || [ch.failing],ch.faults);
    this.hurt = new Set();
  }

  /** Services that broke after a change by the player and would not have broken without one. */
  blame(flows) {
    for (const f of flows) {
      if (f.ok || this.own.has(f.id) || this.hurt.has(f.id)) continue;
      const touched = this.eng.s.changeLog.some(c => c.actor === 'player');
      const alone = touched ? healthReport(this.untouched).flows.find(x => x.id === f.id) : null;
      (touched && alone?.ok !== false ? this.hurt : this.own).add(f.id);
    }
  }

  markBefore() { this.evBefore = this.eng.s.eventSeq; }

  // A curated case may also require a documented finding or a protected
  // configuration. Check this before awarding closure, even on a green site.
  ready() { return true; }

  evidence() {
    const s = this.eng.s;
    const last = s.changeLog.findLast(c => c.actor === 'player')?.seq ?? 0;
    return this.checks.map(({ label, match }) => ({ label, ok: this.okSince !== null &&
      s.events.some(e => e.seq > this.okSince && e.changeSeq >= last && match(e)) }));
  }

  evaluate(source = 'action') {
    if (this.done) return { status: 'won', result: this.result };
    const h = healthReport(this.eng);
    const behind = this.eng.s.t - this.untouched.s.t;
    if (behind > 0) this.untouched.advance(behind);
    this.blame(h.flows);
    if (!h.ok) { this.okSince = null; return { status: 'open', health: h }; }
    if (this.okSince === null) this.okSince = source === 'command' && this.evBefore !== null ? this.evBefore : this.eng.s.eventSeq;
    if (!this.ready()) return { status: 'open', health: h };
    const verified = this.checks.length > 0 && this.evidence().every(e => e.ok);
    if (!verified) return { status: 'verify', health: h };
    this.done = true;
    const changes = this.eng.s.changeLog.filter(c => c.actor === 'player').length;
    this.result = {
      seed: this.ch.seed, faults: this.ch.faults.map(f => f.id), objectives: this.ch.objectives,
      simSeconds: Math.round(this.eng.s.t - this.startT), hints: this.hints, changes,
      collateral: this.hurt.size, unguided: this.hints === 0, completedAt: Date.now(),
    };
    return { status: 'won', health: h, result: this.result };
  }

  get methodHints() { return this.hints - Number(this.walked); }

  useWalkthrough() {
    if (this.done || this.walked) return false;
    this.walked = true;
    this.hints++;
    return true;
  }

  hint() {
    this.hints++;
    const f = ALL_FAULTS.find(x => x.id === this.ch.faults[(this.methodHints - 1) % this.ch.faults.length].id);
    return f.hint || HINTS[f.objectives[0]] || 'Start where the user is: reproduce the symptom, then test one layer at a time.';
  }
}
