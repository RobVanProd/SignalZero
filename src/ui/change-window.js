// The change window keeps the desk comparison visible while a learner
// compares settings. A new measurement always comes from a button press.
import { h, clear, overlay } from './dom.js';
import { changePlan, DESKS, measureWindow, windowReport } from '../content/change-bench.js';

const tag=text=>h('div',{class:'eyebrow'},text);
const caption={
  offered:'SSH prompt',filtered:'Source denied',refused:'SSH closed',unreachable:'No connection',
};
const code=lines=>h('pre',{},lines.join('\n'));
const button=(text,key,on,style='')=>h('button',{class:'btn small '+style,type:'button','data-window':key,onclick:on},text);
export function changeWindow(bench) {
  const run=bench.run, eng=run.eng, order=eng.s.changeOrder;
  const plan=changePlan(run.variant), v=run.v;
  const result=h('div',{class:'cw-report'});
  const backup=h('div',{class:'cw-backup'});
  const message=h('p',{class:'cw-response',role:'status'});
  const close=()=>{
    ov.remove();
    bench.worksheet=null;
    if (run.finishTask()) bench.after();
    else {
      bench.renderDiagram();
      bench.renderTerm();
      bench.remember();
    }
  };
  const finish=button('Back to lesson','back',close,'primary');
  const measure=action=>{
    const e=measureWindow(eng,action);
    if (!e) return;
    run.log('lab-window',{lesson:run.lesson.id,step:run.step.id,action});
    const note={
      capture:'VTY section captured. The checkpoint stays here across saves.',
      rollback:'Checkpoint restored on the live router. Repeat both desk calls.',
      call:'Live calls completed. A prompt is an offer to sign in. Neither desk entered a password.',
      boot:e.blocked?'Rehearsal paused. Check for changes outside the approved lines.':
        'Rehearsal complete. Only the copy used the saved lines. Live service continued.',
    };
    update(note[action]);
    if (action==='capture') (restore.disabled?finish:restore).focus({preventScroll:true});
  };
  const capture=button('Capture VTY','capture',()=>measure('capture'));
  const restore=button('Restore checkpoint','rollback',()=>measure('rollback'));
  const latest=action=>eng.s.events.findLast(e=>e.type==='window-action' && e.action===action);
  function update(note) {
    const report=windowReport(eng);
    const status=(key,name)=>{
      const e=latest(key);
      const stale=e && (e.changeSeq!==eng.s.changeSeq || key==='boot' && e.saves!==order.saves);
      return h('tr',{class:stale?'old':''},
        h('th',{scope:'row'},name,e && h('small',{},stale?'Retest':'Rev '+e.changeSeq)),
        DESKS.map(id=>h('td',{},!e?'Awaiting call':e.blocked?'Paused':caption[e.calls[id]])));
    };
    const readings=h('table',{},h('thead',{},h('tr',{},h('th',{scope:'col'},'Test'),
      DESKS.map(id=>h('th',{scope:'col'},id,h('small',{},v[id]))))),
      h('tbody',{},status('call','Live'),status('boot','Startup copy')));
    clear(result).append(readings);
    clear(backup);
    if (order.checkpoint) backup.append(code(latest('capture')?.lines ||
      ['line vty 0 4',...(order.checkpoint.acl?[' access-class '+order.checkpoint.acl+' in']:[]),
       ' login local',' transport input '+(order.checkpoint.transport.join(' ') || 'none')]));
    else backup.append(h('p',{},'Capture the current remote lines before editing. Restore replaces only the live VTY section.'));
    capture.disabled=!!order.checkpoint || !report.inScope || run.step.id==='baseline';
    restore.disabled=!order.checkpoint || run.step.id==='capture';
    message.textContent=note || (run.step.id==='baseline' ? 'Take a reading first. Capture unlocks on the next step.' :
      'Call each desk against R1 over TCP 22. The copy uses the saved VTY settings.');
    if (!report.inScope || !report.savedScope) message.textContent='Settings outside line vty also changed. Reverse those edits or reset this step before release.';
    finish.textContent=run.isDone()?'See result →':'Back to lesson';
    bench.remember();
  }
  const head=h('div',{class:'hd'},tag(plan.ticket+'  /  R1  /  '+v.name),h('h2',{},'Change window'));
  const panel=h('div',{class:'card glass cw-panel'},head,
    h('div',{class:'bd'},h('p',{class:'cw-goal'},run.step.goal),h('div',{class:'cw-body'},
      h('section',{},tag('Management calls  /  '+order.host),result,
        h('div',{class:'cw-actions'},button('Call both desks','call',()=>measure('call'),'primary'),
          button('Rehearse startup','boot',()=>measure('boot'))),
        message,
        h('details',{},h('summary',{},'How to read a refusal'),
          h('p',{},'Source denied means the router heard the request and its VTY list excluded that address. SSH closed means R1 did not offer SSH. No connection means the request or reply could not complete.'))),
      h('section',{},tag('For release'),h('p',{},plan.operator+' only · SSH. '+plan.clerk+' keeps the clinic page.'),
        tag('Rollback copy  /  VTY'),backup,h('div',{class:'cw-actions'},capture,restore),
        h('p',{class:'small'},'Return to the local R1 console to edit and save the policy.')))),
    h('div',{class:'ft'},finish));
  const ov=overlay(panel,{cls:'cw-ov',onClose:close});
  update();
  return ov;
}
