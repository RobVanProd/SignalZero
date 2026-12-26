// Bring in a second operator without writing to the district. Choosing an
// example during a live repair counts once. Reports are always free to read.
import { h, clear, overlay, ask } from './dom.js';
import { sheet } from './forms.js';
import { walkthrough } from '../game/challenge-help.js';
import { fieldMission } from '../field/index.js';

export function engineerButton(app, kind='btn small') {
  const run = app.challenge;
  if (!run || !app.courseOn || app.mode!=='challenge') return null;
  const button = h('button',{class:kind,type:'button','data-engineer':'open',onclick:async()=>{
    if (!run.walked && !run.done && !await ask({
      title:'Switch to assisted practice?',
      text:'The duty engineer will show a reading before and after a repair on a copy of your ticket. This counts as one hint. Your network stays as you left it.',
      ok:'Show walkthrough',cancel:'Keep trying',
    })) return;
    if (run!==app.challenge || !button.isConnected) return;
    if (run.useWalkthrough()) {
      app.telemetry.log('hint',{mode:'challenge',tier:'walkthrough'});
      app.dirty = true;
      app.evaluate('tick');
    }
    show(app,run);
  }},run.done?'Review the readings': 'Ask the duty engineer');
  return button;
}

function show(app,run) {
  const n = run.ch.faults.length;
  const back = () => ov.remove();
  const readings = h('section',{class:'de-comparison'});
  const notes = h('div',{class:'de-notes'});
  const pick = h('nav',{'aria-label':'Isolated faults'});
  const views = Array(n);
  const turn = i => {
    const data = views[i] ??= walkthrough(run,i);
    [...pick.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    clear(notes);
    const sample = (title,text) => h('div',{},h('b',{},title),h('samp',{},text));
    const start = sample('Before',data.before);
    const reveal = h('button',{type:'button',class:'btn small primary','data-engineer':'compare',onclick:()=>{
      const solution = sample('After the example repair',data.after);
      const field = fieldMission(data.job);
      reveal.replaceWith(solution);
      const title = h('h3',{tabindex:-1},data.title);
      const intro = data.instructions.length > 0 && h('p',{class:'muted'},
        'These lines start at a fresh console. Use only the parts that match your current settings.');
      notes.append(title,h('p',{},data.reason),h('details',{class:'de-repair'},
        h('summary',{},'How the engineer fixed it'),
        data.adjustment && h('p',{},data.adjustment),
        intro || null,
        data.instructions.map(s=>h('div',{},h('b',{},s.host),
          s.edit && h('p',{},'Open the file. Replace each − line with the + line and save. Leave out the symbols.'),
          h('samp',{},s.lines.join('\n'))))),
        h('details',{},h('summary',{},'How to verify the whole ticket'),
          h('p',{},'Restore all services first. Run each check again after your last change.'),
          h('ul',{class:'clean mono small'},data.verify.map(text=>h('li',{},text)))),
        h('button',{class:'linkish',type:'button',onclick:()=>app.openField(data.job)},'Practice separately · '+field.id+'  /  '+field.title));
      solution.tabIndex = -1;
      solution.focus({preventScroll:true});
      solution.scrollIntoView({block:'nearest'});
    }},'Compare after repair');
    clear(readings).append(h('p',{class:'de-question'},data.prompt),
      h('div',{class:'de-test'},data.instrument),
      h('div',{class:'de-pair'},start,reveal));
  };
  if(n>1) for(let i=0;i<n;i++)
    pick.append(h('button',{type:'button',class:'btn small',onclick:()=>turn(i)},'Fault '+(i+1)));
  const info = n>1 ? 'Each copy shows just one fault. Compare the readings to see what that fault explains.' :
    'Look for the clue in this reading from the original ticket. Predict what will change.';
  const card = sheet({form:'engineer',tone:'canary',eyebrow:'Night shift  /  INC-'+String(run.ch.seed).slice(-6),
    title:'Duty engineer',width:840},[
    h('div',{class:'de-top'},h('p',{},info),n>1 && pick),readings,notes,
  ],[h('span',{class:'de-safe'},run.done?'Review only · result unchanged':'Assisted · your live district is unchanged'),
    h('button',{class:'btn primary',type:'button',onclick:back},run.done?'Back to report':'Back to ticket')]);
  const ov = overlay(card,{onClose:back,cls:'duty-example'});
  turn(0);
}
