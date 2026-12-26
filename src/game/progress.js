// Skill evidence model. The record shows each kind independently. The
// challenge scheduler uses a single level to prioritize practice:
//   1 GUIDED     completed a campaign incident tagged with the objective (hints allowed)
//   2 UNGUIDED   solved a randomised Night Shift challenge involving it, with no hints
//   3 DELAYED    another unguided success at least 24 h after the first success on it
//   4 TRANSFER   self-reported: did the equivalent task outside the game (cannot be verified here)
// A level is evidence of practice in this simulator, not proof of exam readiness.
import { OBJECTIVES } from '../content/objectives.js';

export const PROGRESS_KEY = 'signalzero.progress.v1';
const DAY = 24 * 3600 * 1000;
const REVIEW_AFTER = [0, 1 * DAY, 3 * DAY, 7 * DAY, 21 * DAY];

export function emptyProgress() {
  return { v: 1, created: Date.now(), objectives: {}, missions: {}, challenges: [] };
}

function entry(p, id) {
  return (p.objectives[id] ||= { guided: [], unguided: [], transfer: null });
}

export function recordMission(p, mission, result, now = Date.now()) {
  const m = (p.missions[mission.id] ||= { completions: 0, best: null });
  m.completions++;
  if (!m.best || result.simSeconds < m.best.simSeconds) m.best = { simSeconds: result.simSeconds, hints: result.hints };
  // One compact report per incident. A new attempt cannot mix older
  // observations or a faster time into the latest handover.
  if (result.receipt?.length) m.latest = {
    receipt:result.receipt,simSeconds:result.simSeconds,hints:result.hints,completedAt:result.completedAt,
    rehearsal:result.rehearsal,
  };
  for (const o of mission.objectives) entry(p, o).guided.push({ t: now, src: mission.id, hints: result.hints });
}

export function recordChallenge(p, result, now = Date.now()) {
  p.challenges.push({ ...result, t: now });
  for (const o of result.objectives) entry(p, o).unguided.push({ t: now, seed: result.seed, hints: result.hints, unguided: result.unguided });
}

export function recordTransfer(p, objectiveId, note, now = Date.now()) {
  entry(p, objectiveId).transfer = { t: now, note: String(note || '').slice(0, 400), selfReported: true };
}

export function evidence(e) {
  const guided = e?.guided || [], tickets = e?.unguided || [];
  const first = [...guided, ...tickets].reduce((t, x) => Math.min(t, x.t), Infinity);
  const clean = tickets.filter(x => x.unguided);
  return { campaign: !!guided.length, unguided: !!clean.length,
    delayed: clean.some(x => x.t - first >= DAY), transfer: !!e?.transfer };
}

export function level(e) {
  const s = evidence(e);
  if (s.delayed) return s.transfer ? 4 : 3;
  return s.unguided ? 2 : s.campaign ? 1 : 0;
}

export function lastSuccess(e) {
  if (!e) return null;
  const xs = [...e.guided, ...e.unguided].map(x => x.t);
  return xs.length ? Math.max(...xs) : null;
}

/** Objectives ordered by need: lowest evidence first, then most overdue for review. */
export function recommend(p, now = Date.now()) {
  return OBJECTIVES.filter(o => o.coverage !== 'none').map(o => {
    const e = p.objectives[o.id];
    const lvl = level(e);
    const last = lastSuccess(e);
    const due = last === null ? true : now - last >= REVIEW_AFTER[Math.min(lvl, 4)];
    return { id: o.id, title: o.title, level: lvl, due, last, coverage: o.coverage };
  }).sort((a, b) => (a.level - b.level) || (Number(b.due) - Number(a.due)) || ((a.last ?? 0) - (b.last ?? 0)));
}

export const TRANSFER_LABS = {
  '1.1': 'In a lab, follow a request from your workstation to a server across a router. Mark the frame, packet, transport segment and application data. Point to two fields that change at the router and two that stay the same.',
  '1.2': 'Draw a path across a switch, router and firewall in a simulator. Use the device tables and a permitted request to explain where each forwarding or filtering decision happened.',
  '1.3': 'On an isolated virtual network, put a service in a private subnet with a separate front end. Check that only the front end can reach the service. Record which responsibilities would move to a managed platform.',
  '1.4': 'In a lab capture, find a DNS query over UDP and an HTTPS connection over TCP. Identify the client and server ports and the three messages that open the TCP connection.',
  '1.5': 'Test two spare patch cords with a cable tester. Record both wire maps. Label the media, connectors and supported speeds at the two ends of a known working link.',
  '1.6': 'In a simulator, draw and build a star, then add a redundant path. Remove one link in each design. Record which stations lose service and explain the difference.',
  '1.7': 'Split 192.168.50.0/24 for 100, 50 and 20 hosts without overlap. Configure two of the networks on an emulated router. Verify local delivery, delivery across networks and the last usable address on each.',
  '1.8': 'In a dual-stack lab, reach the same service by IPv4 and IPv6. Compare the two routing tables, address resolution and the default gateways. Confirm IPv4 still works after an IPv6 change.',
  '2.1': 'Build two routers in a simulator. Add a default route, follow the path, then remove it and observe what still works. Restore the route and verify both directions.',
  '2.2': 'Join two emulated switches with redundant links. Read the spanning-tree roles. Disconnect the forwarding link and record which port takes over and when traffic returns.',
  '2.3': 'Use the signal and channel readings of your own test access point. Measure the same device at three marked spots. Change one radio setting, repeat the walk and explain what changed.',
  '2.4': 'Use the equipment labels and manuals from a lab rack. Map each connection, total the power requirements and check the outlet and UPS ratings. Mark the airflow direction and any shared point of failure.',
  '3.1': 'Document one small change on a practice switch. Save its original state, write a rollback plan, make the change and carry out the rollback. Check your diagram and notes against the restored ports.',
  '3.2': 'On a virtual switch, record traffic counters with the lab idle and during a known file transfer. Match a simulated link outage to its log entry. Explain the difference between an event and a sampled counter.',
  '3.3': 'Restore a disposable lab configuration from a dated backup. Time the recovery and compare its contents with the last good copy. State the downtime and lost work in minutes against your targets.',
  '3.4': 'Renew an address on a test VM. Read the lease and its router and DNS options, look up a lab name and check the clock source. Explain which services would still work with a stale name record.',
  '3.5': 'Connect to a lab device by its local console and by a permitted management connection. Remove the simulated management link and use the remaining path to restore it. Document the fallback.',
  '4.1': 'In an isolated lab, compare a read-only account with an operator role. Check a permitted view, a refused change and the audit log. Identify where identity and permissions were checked.',
  '4.2': 'Use a prepared defensive training log. Identify the first abnormal event and compare it with a known-good timeline. Write a benign alternative explanation and what evidence would distinguish the two.',
  '4.3': 'On an emulated router, isolate a guest subnet from internal services while retaining its approved DNS and web access. Confirm both allowed and denied traffic with policy counters.',
  '5.1': 'Work through a fault in a simulator with a partner. Have them report just the symptoms. Document the scope, theory, test, expected impact, rollback, fix and user verification before they reveal the cause.',
  '5.2': 'Use a lab simulator to compare a working Ethernet link and a faulty link. Record speed, duplex, link state and changes in interface counters during a transfer. Repeat after the repair.',
  '5.3': 'In a lab, check a service by address and by name. Compare the results with a name lookup, a route trace and an application request. Identify the first failing dependency and retest it after the fix.',
  '5.4': 'Measure round-trip time and loss on your lab network while idle and under a controlled transfer. Compare the destination with intermediate hops. Check whether the delay continues to the destination.',
  '5.5': 'On your own workstation, read the adapter settings, neighbor cache and route table. Predict the next hop for a chosen lab service, then verify it and record the command output that supports your conclusion.',
};
