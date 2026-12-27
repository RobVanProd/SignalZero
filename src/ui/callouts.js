// The call desk uses the same archive tiles, paper forms, consoles and city payoff as the campaign.
import { h, overlay } from './dom.js';
import { sheet } from './forms.js';
import { trainingRoute } from './training.js';
import { CALLS } from '../content/callouts.js';
import { nextCallSite, recordCallout } from '../game/callouts.js';
import { LAB_LOGIN } from '../cli/ssh.js';

function deskShelves() {
  return [
    [0, 5, 'Ward B and the risers'],
    [5, 12, 'Addresses, names and servers'],
    [12, 18, 'The public edge'],
    [18, 22, 'The remote clinic'],
    [22, 32, 'Two faults · first watch'],
    [32, 42, 'Two faults · late watch'],
    [42, 48, 'Three faults · handover'],
  ];
}

function recommendedCall(book, now = Date.now()) {
  const due = CALLS.find(c => book[c.id]?.firstSolo && !book[c.id]?.later && now - book[c.id].firstSolo.at >= 86400000);
  return due || CALLS.find(c => !book[c.id]?.closed) || CALLS.find(c => !book[c.id]?.firstSolo) || CALLS[0];
}

export function callDesk(app, at = null) {
  const book = app.progress.callouts || {};
  const suggested = recommendedCall(book);
  const current = Math.max(0, CALLS.indexOf(at || suggested));
  const shelves = deskShelves();
  const chapter = shelves.findIndex(([from, to]) => current >= from && current < to);
  const [from, to, name] = shelves[chapter];
  const count = field => CALLS.filter(c => book[c.id]?.[field]).length;
  const btn = (txt, action, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick: action }, txt);
  const home = () => { ov.remove(); app.goHome(); };
  const turn = n => { ov.remove(); callDesk(app, CALLS[shelves[n][0]]); };
  const select = call => { ov.remove(); previewCall(app, call); };
  const tile = call => {
    const log = book[call.id] || {};
    const due = log.firstSolo && !log.later && Date.now() - log.firstSolo.at >= 86400000;
    const line = log.later ? 'Proved again on a later shift' : due ? 'Another site is due' :
      log.firstSolo ? 'Solo repair on file' : log.closed ? 'Repaired · try solo' : log.begun ? 'Started · fresh copy' : 'Open file';
    return h('button', { class: 'mtile' + (log.closed ? ' done' : ''), type: 'button', 'data-case': call.id, onclick: () => select(call) },
      h('span', { class: 'c' }, call.id, call === suggested ? ' · RECOMMENDED' : ''),
      h('span', { class: 't' }, call.title), h('span', { class: 's' }, line));
  };
  const sheetBody = [
    h('p', {}, 'Work the simulated consoles in the room. Start with a guided repair, then solve it solo on a different layout. Try a mixed case once you can explain the readings.'),
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Call desk folders' },
      shelves.map(([a, b, title], n) => h('button', { type: 'button', class: n === chapter ? 'on' : '',
        'aria-pressed': String(n === chapter), 'aria-label': title + ', ' + CALLS[a].id + ' to ' + CALLS[b - 1].id,
        title, onclick: () => turn(n) }, CALLS[a].id + '–' + CALLS[b - 1].id))),
    h('h4', {}, name),
    h('div', { class: 'mgrid' }, CALLS.slice(from, to).map(tile)),
    h('p', { class: 'small muted' }, 'Each case has three layouts. Only completed work and attempt counts are saved. The campaign, random Night Shift tickets and exam record stay separate.'),
  ];
  const card = sheet({ form: 'archive', width: 920, eyebrow: 'Night shift · console practice', title: 'Call desk',
    info: [['Closed', count('closed') + ' / ' + CALLS.length], ['Solo', count('firstSolo')], ['Another day', count('later')]] },
    sheetBody, [btn('Title screen', home), btn('Recommended · ' + suggested.id, () => select(suggested), 'primary')]);
  app.hideTitle();
  const ov = overlay(card, { onClose: home, dismissable: false });
}

function previewCall(app, call) {
  const back = () => { ov.remove(); callDesk(app, call); };
  const book = app.progress.callouts || {}, log = book[call.id];
  const seed = nextCallSite(call, book);
  const start = guided => {
    ov.remove();
    app.startChallenge({ seed, faults: call.faults.length, call, guided });
  };
  const card = sheet({ form: 'request', eyebrow: 'Call desk · ' + call.id, title: call.title,
    info: [['Layout', String(call.seeds.indexOf(seed) + 1) + ' of 3'], ['Faults', String(call.faults.length)],
      ['Closed', String(log?.closed || 0)], ['Solo', log?.firstSolo ? 'On file' : 'Open']] }, [
    h('p', {}, call.brief),
    h('h4', {}, 'Choose how to work'),
    h('p', {}, h('strong', {}, 'Guided. '), 'The coach points out a reading, explains what it means and walks you through a repair. You type every configuration change.'),
    h('p', {}, h('strong', {}, 'Solo. '), 'Collect all requested findings before the first change. Restore service without a hint or a new outage. Call the coach from a console at any time to switch to guided practice.'),
    h('p', { class: 'small muted' }, 'After a solo repair, return at least 24 hours later for a different layout. This record shows practice in a simulation.'),
  ], [
    h('button', { class: 'btn', onclick: back }, 'All calls'),
    h('button', { class: 'btn' + (log?.closed ? '' : ' primary'), 'data-guided': 'yes', onclick: () => start(true) }, 'Guided'),
    h('button', { class: 'btn' + (log?.closed ? ' primary' : ''), 'data-guided': 'no', onclick: () => start(false) }, 'Solo'),
  ]);
  const ov = overlay(card, { onClose: back, dismissable: false });
}

function proofLine(step) {
  const logIn = step.host === 'BRANCH-PC' ? ' · SSH from DISPATCH-01 as admin to the branch PC. Use the lab login on the ticket.' : '';
  return step.text ? step.host + ' · ' + step.text + logIn : step.title + ' · Test call on VOIP-PHONE';
}

export function takeCallout(app) {
  const run = app.challenge, { ch, call, plan } = run;
  const list = lines => h('ul', { class: 'clean' }, lines.map(line => h('li', {}, line)));
  const cancel = () => { ov.remove(); app.goHome(); if (run.topic) trainingRoute(app, run.topic); else callDesk(app, call); };
  const accept = () => {
    ov.remove();
    const book = app.progress.callouts ||= {};
    const row = book[call.id] ||= {};
    row.begun = (row.begun || 0) + 1;
    row.lastSeed = ch.seed;
    app.saveProgress();
    app.telemetry.log('incident-go');
    app.world.controls.enabled = true;
    app.hud.say('Collect the findings first. Each desk needs a fresh test after your last change.', 'CALL DESK');
    app.evaluate('action');
  };
  const remote = call.faults.some(id => id.startsWith('ospf-'));
  const card = sheet({ form: 'ticket', tone: 'pink', eyebrow: call.id + ' · ' + (run.guided ? 'Guided' : 'Solo'), title: call.title,
    info: [['Site', String(ch.params.site)], ['Findings', String(plan.findings.length)], ['Proofs', String(plan.proofs.length)]] }, [
    h('p', {}, call.brief),
    h('h4', {}, 'What users see'), list(ch.ticket),
    h('h4', {}, 'Collect before changing anything'), list(plan.findings.map(f => f.label)),
    run.guards.length ? [h('h4', {}, 'Required at handover'), list(run.guards.map(g => g.label))] : null,
    h('h4', {}, 'Run after the last change'), list(plan.proofs.map(proofLine)),
    h('p', { class: 'small' }, 'Use IPAM on the map for this site’s addresses and VLANs. The checklist keeps your findings. Recheck earlier tests after any further change.'),
    remote ? h('p', { class: 'mono small' }, `Simulated SSH · ${LAB_LOGIN.user} / ${LAB_LOGIN.password} · BRANCH-RTR 172.16.42.2 from EDGE-RTR · BRANCH-PC 10.${ch.params.site + 1}.10.50 from DISPATCH-01`) : null,
  ], [h('button', { class: 'btn', onclick: cancel }, run.topic ? 'Training route' : 'Call desk'), h('button', { class: 'btn primary', 'data-take-call': call.id, onclick: accept }, 'Take the ticket')]);
  const ov = overlay(card, { onClose: cancel, dismissable: false });
}

function callReport(app, result, row) {
  const run = app.challenge, { call, ch } = run;
  const again = () => { ov.remove(); app.goHome(); previewCall(app, call); };
  const desk = () => { ov.remove(); app.goHome(); if (run.topic) trainingRoute(app, run.topic); else callDesk(app, call); };
  const home = () => { ov.remove(); app.goHome(); };
  const late = run.observations().filter(o => !o.early);
  const next = CALLS[CALLS.indexOf(call) + 1];
  const pages = ch.objectives.slice().sort().map(id => h('button', { class: 'linkish', type: 'button',
    onclick: () => app.openExam('manual', { objective: id }) }, id));
  const card = sheet({ form: 'closure', eyebrow: call.id + ' · ticket closed', title: call.title,
    info: [['Proofs', run.plan.proofs.length], ['Changes', result.changes], ['Other outages', result.collateral],
      ['Record', result.independent ? 'Solo' : result.guided ? 'Guided' : 'Practice']] }, [
    h('h4', {}, 'What happened'),
    h('ul', { class: 'clean' }, ch.faults.map(f => h('li', {}, f.title))),
    h('p', {}, call.lesson),
    h('h4', {}, 'Evidence from this shift'),
    h('ul', { class: 'clean' }, run.plan.proofs.map(t => h('li', {}, t.title))),
    late.length ? h('p', {}, 'Collected after the first change · ' + late.map(o => o.label).join(' · ') + '. Next time, collect all findings before editing.') : null,
    result.collateral ? h('p', {}, 'Your changes interrupted another service. On the next attempt, protect the working paths while repairing the failed one.') : null,
    h('p', {}, result.independent ? row.later ? 'You have also passed this case on another layout at least a day later.' :
      'Independent close. Revisit this case after a day to test it on another site.' :
      'The repair is on file. For solo credit, collect all findings before making a change and protect the other services without a coach.'),
    h('p', { class: 'pages' }, 'Review in the field manual · ', pages.map((page, n) => [n ? ' · ' : '', page])),
    app.kept === false ? h('p', { role: 'status' }, 'Storage unavailable. This repair may be kept only in this window.') : null,
  ], [
    h('button', { class: 'btn', onclick: home }, 'Title screen'),
    h('button', { class: 'btn', onclick: desk }, run.topic ? 'Training route' : 'All calls'),
    h('button', { class: 'btn' + (!next ? ' primary' : ''), onclick: again }, 'New layout'),
    next && !run.topic ? h('button', { class: 'btn primary', onclick: () => { ov.remove(); app.goHome(); previewCall(app, next); } }, 'Next · ' + next.id) : null,
  ]);
  const ov = overlay(card, { onClose: desk, dismissable: false });
}

function syncCallCoach(app, run, statusChanged) {
  const coach = app.coach;
  const lastId = coach.current()?.id;
  if (run.guided) {
    coach.steps = run.plan.steps.slice();
    if (run.checking) coach.steps.splice(run.index, 0, run.focus());
    coach.done = new Set(coach.steps.slice(0, run.index).map(s => s.id));
    coach.mission = run.call;
    if (run.lastStep && lastId === run.lastStep.id && !run.done) coach.celebrate(run.lastStep);
  }
  app.hud.setCoach(coach);
  if (lastId !== coach.current()?.id || statusChanged) {
    app.dirty = true;
    if (app.overlayKind === 'term' && app.term.ov && !app.editorOpen) app.term.renderSide();
  }
}

export function showCallStatus(app, ev, health, goals) {
  const run = app.challenge, { call, plan } = run;
  if (run.reported) return ev;
  const observations = run.observations();
  const title = { code: call.id + (run.guided ? ' · GUIDED' : ' · SOLO'), title: call.title };
  const outstanding = observations.filter(o => !o.ok);
  title.task = outstanding.length ? 'Collect the findings before changing equipment. Late readings still count for practice.' :
    health.ok && run.ready() ? 'Use the listed checks from the named devices. Any further change resets proof.' :
      'Restore every service. Keep the working paths available.';
  const evidence = run.evidence().map((test, i) => {
    const step = plan.proofs[i];
    const label = step.host === 'BRANCH-PC' ?
      `BRANCH-PC · ssh ${LAB_LOGIN.user}@10.${run.ch.params.site + 1}.10.50 from DISPATCH-01 (${LAB_LOGIN.password}), then ${step.text}` :
      proofLine(step);
    return { label, ok: test.ok };
  });
  const items = goals.filter(g => !g.ok);
  const overall = { label: 'Every monitored service', ok: health.ok };
  const controls = run.guards.map(g => ({ ...g }));
  const changed = app.lastEval?.status !== ev.status;
  // Console sidebars and the room checklist both show goals. Keep the safeguards visible in both.
  app.lastEval = { status: ev.status, goals: [...observations, ...controls, ...items, overall], evidence, constraints: [] };
  app.hud.setMission(title, app.lastEval);
  syncCallCoach(app, run, changed);
  if (ev.status === 'won') {
    run.reported = true;
    const row = recordCallout(app.progress, ev.result);
    app.saveProgress();
    app.telemetry.log('callout-closed', { id: call.id, independent: ev.result.independent, guided: run.guided });
    app.showPayoff(null, ev.result.simSeconds, () => callReport(app, ev.result, row));
  }
  return ev;
}
