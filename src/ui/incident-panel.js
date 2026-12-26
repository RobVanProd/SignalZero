// A field ticket at the 3D service wall. The campaign, the coach and the
// sign-off rows all read evidence from the same live engine revision.
import { engineerButton } from './challenge-help.js';
import { h, clear } from './dom.js';
import { button, buttons, tag, letterhead, facts } from './field-instruments.js';

export function field(key,label,element,suffix = '') {
  return h('div',{class:'fd-setting'},h('label',{for:'op-' + key},label),
    h('div',{},element,suffix && h('b',{},suffix)));
}

export class IncidentPanel {
  constructor(app,kind,state) {
    this.app = app;
    this.p = state;
    this.order = (app.mission() || app.challenge.ch.duty)[kind];
    this.status = h('div',{class:'fd-status',role:'status'});
    this.pane = h('div',{class:'fd-scroll scroll',tabindex:-1});
    this.el = h('div',{class:'fd fd-live pl ' + kind},this.status,this.pane);
  }

  go(id) {
    this.app.closeOverlay();
    this.app.travelTo(id);
  }

  settings(o,fields) {
    this.draft = () => Object.fromEntries(fields.map(([key,,el]) =>
      [key,typeof o[key] === 'number' ? Number(el.value) : el.value]));
    this.pending = () => Object.entries(this.draft()).some(([key,val]) => o[key] !== val);
    for (const [key,,el] of fields) el.oninput = () => {
      el.closest('.fd-setting').classList.toggle('pending',o[key] !== this.draft()[key]);
      this.note.textContent = this.pending() ? 'Changes pending. Readings still use the live settings.' : '';
    };
    return [h('div',{class:'fd-settings'},fields.map(f => field(...f))),
      buttons(button('Apply settings',() => this.act('apply'),'primary small',{'data-pl':'apply'}),
        button('Reset form',() => this.paint(),'small ghost',{'data-pl':'reset'}))];
  }

  ticket() {
    const { app, order:t } = this;
    const hint = app.currentHint();
    this.guide = h('div');
    return h('article',{class:'fd-ticket slip canary holes'},letterhead('field'),tag(t.id + '  /  ' + t.code),
      h('h2',{},t.title), h('p',{},t.task), facts(this.facts()), this.guide,
      app.coach.active && h('details',{},h('summary',{},'How to read this'),h('p',{},t.why),h('p',{},t.tryIt)),
      h('details',{class:'fd-incident-hints'},h('summary',{},'Incident hints'),hint.text && h('p',{},hint.text),
        hint.next && button(hint.label,() => { app.useHint(); this.paint(); },'small',{'data-pl':'hint'}),engineerButton(app)));
  }

  paint(message = '') {
    const { app,pane,order:t } = this;
    const top = pane.scrollTop;
    const details = [...pane.querySelectorAll('details')].map(d => d.open);
    const active = document.activeElement;
    const focus = pane.contains(active) && (active.id || active.dataset.pl);
    this.note = h('div',{class:'fd-note',role:'status'},message);
    this.results = t.tests.map((test,i) => {
      const act = test.test ? button(test.title,() => this.act(test.test),'small',{'data-pl':test.test}) :
        button('Go to ' + test.where, () => this.go(test.where),'small',{'data-pl':'go'+i});
      const info = h('div',{class:'vpn-info','aria-live':'polite'});
      return { test, info, row:h('div',{class:'vpn-reading'},this.actionFor?.(test,act) || act,info) };
    });
    const box = h('section',{class:'glass fd-instrument'},
      this.instrument(),
      this.note,
      h('section',{class:'vpn-checks'},tag('Sign-off  /  After the last change'),this.results.map(r => r.row),
        this.footer?.()));
    clear(pane).append(h('div',{class:'fd-inner fd-desk'},this.ticket(),box));
    pane.querySelectorAll('details').forEach((d,i) => { d.open = !!details[i]; });
    this.last = null;
    this.refresh();
    pane.scrollTop = top;
    if (focus) pane.querySelector('[id="' + focus + '"],[data-pl="' + focus + '"]')?.focus({preventScroll:true});
  }

  refresh() {
    const { app,order:t,p } = this, eng = app.eng;
    const {text,up} = this.live();
    this.tick?.();
    const step = app.coach.active && app.coach.current();
    const tests = app.campaign?.evidenceStatus() || app.challenge.evidence();
    const key = JSON.stringify([tests,step?.id,up,text,eng.s.changeSeq]);
    if (key === this.last) return;
    this.last = key;
    this.status.textContent = text;
    this.status.classList.toggle('up',up);
    for (const [i,entry] of this.results.entries()) {
      const { test, row, info } = entry;
      const reading = p.readings[test.test];
      const fresh = reading?.changeSeq === eng.s.changeSeq;
      const passed = tests[i].ok;
      row.className = 'vpn-reading' + (passed ? ' pass' : fresh && !reading.ok ? ' miss' : '');
      const label = passed ? 'Verified' : !reading ? 'Pending' : !fresh ? 'Retest' :
        reading.ok ? 'Repeat after repair' : 'Failed';
      clear(info).append(h('b',{},label), h('samp',{}, test.cmd || (fresh ? reading.value : test.title)));
    }
    clear(this.guide);
    if (step) this.guide.append(h('aside',{},tag('Next step  /  '+step.title), h('p',{},step.how),
      step.where !== 'WALL' && buttons(button('Go to '+step.where,() => this.go(step.where),'small'))));
  }
}
