// A service-wall tab, mounted for as long as the tab stays open. Only the
// carrier and evidence strip update on a tick. Typing never loses focus.
import { h, clear } from './dom.js';
import { button, deploymentPanel, facts, tag, letterhead } from './field-instruments.js';
import { remoteRun, deploySite, verifySite } from '../field/remote.js';
import { fieldNotes } from './field-notes.js';

export class RemotePanel {
  constructor(app) {
    this.app = app;
    this.el = h('div', { class: 'fd fd-live' });
    this.status = h('div', { class: 'fd-status', role: 'status' });
    this.pane = h('div', { class: 'fd-scroll scroll', tabindex: '-1' });
    this.el.append(this.status, this.pane);
    this.paint();
  }

  refresh() {
    const { eng, campaign } = this.app;
    const f = eng.s.flows.find(f => f.kind === 'remote');
    const link = eng.s.flowState[f.via], passed = campaign.evidenceStatus()[0]?.ok;
    const path = eng.s.flows.find(l => l.id === f.via);
    const ready = link?.ok && !link.degraded;
    const text = (ready ? '✓ ' : '× ') + path.label + '  /  ' + (link?.detail || 'No report') + '  ·  ' +
      (passed ? 'Site verified' : !f.service?.ok ? 'Site work pending' : !ready ? 'Waiting for carrier' : 'Site test required');
    if (this.status.textContent !== text) this.status.textContent = text;
    this.status.classList.toggle('up', ready);
  }

  paint(message = '') {
    const app = this.app, eng = app.eng, order = app.mission().response;
    const run = remoteRun(eng), job = run.job, live = run.live;
    const coached = app.coach.active;
    const save = () => { app.touchedNetwork(); return true; };
    const act = kind => {
      if (app.scene || app.campaign?.st.phase === 'complete') return;
      let msg = '';
      if (kind === 'discard') run.discard();
      else if (kind === 'test') {
        const ok = verifySite(eng);
        msg = ok ? 'Site test passed.' : 'Site test failed. Check both the carrier and the site readings.';
      } else {
        const result = deploySite(eng, run, kind === 'undo');
        msg = result?.changed ? 'Revision ' + run.state.changes + ' deployed. Compare the readings below.' : 'No change to live settings.';
      }
      save();
      app.evaluate('action');
      if (kind === 'test' && eng.s.flowState.remote.ok && !app.scene) {
        const proof = app.campaign.evidenceStatus();
        msg += proof[0].ok ? ' Next · ' + proof.find(e => !e.ok)?.label : ' Restore all district services before signing off.';
      }
      this.paint(msg);
    };
    const hints = app.currentHint();
    const ticket = h('article', { class: 'fd-ticket slip canary holes' }, letterhead('field'),
      tag(order.id + '  /  Live incident  ·  ' + order.label), h('h2', {}, run.spec.title),
      h('p', {}, job.ticket), facts(job.facts),
      coached && h('aside', {}, tag('Coach'), job.lesson || run.spec.lesson, fieldNotes(run.spec)),
      h('details', { class: 'fd-incident-hints' }, h('summary', {}, 'Incident hints'),
        hints.text && h('p', { style: { whiteSpace: 'pre-line' } }, hints.text),
        hints.next && button(hints.label, () => { app.useHint(); this.paint(); this.pane.querySelector('.fd-incident-hints').open = true; }, 'small')));
    const instrument = deploymentPanel({ run, live, save, act, message, coached, tips: coached, remote: true });
    const top = this.pane.scrollTop;
    for (const previous of this.pane.querySelectorAll('details[open]')) {
      const current = ticket.querySelector('.' + previous.className);
      if (current) current.open = true;
    }
    const focused = this.el.contains(document.activeElement);
    clear(this.pane).append(h('div', { class: 'fd-inner fd-desk' }, ticket, instrument));
    this.pane.scrollTop = top;
    if (focused) this.pane.focus({ preventScroll: true });
    this.refresh();
  }
}
