// Survey probes, live controller and draft spectrum on the same floor.
// The field buttons read the deployed model. A preview never supplies proof.
import { h, clear, overlay } from './dom.js';
import { KIOSK, STREET, SURVEY, block } from '../engine/wireless.js';
import { controlsFor, settingLabel, deployRadio, pendingRadio } from '../game/wlan.js';
import { sampleFloor, surveyPoints } from '../content/radio-bench.js';
import { occupiedBands, heatMap } from './radio-survey.js';

const tag = text => h('div',{class:'eyebrow'},text);
const button = (caption,key,action,style='')=>h('button',{type:'button',class:'btn small '+style,'data-air':key,onclick:action},caption);
const reading = (r,desk) => {
  if (desk) return [r.associated ? 'Associated' : 'Disconnected',r.phy+' Mb/s link',r.busy+'% busy',r.payload+' Mb/s useful'].join('  ·  ');
  return '↓ '+r.down+' dBm'+(r.up===null?' · Outdoor receiver':'   ↑ '+r.up+' dBm');
};

export function radioLab(bench) {
  const run = bench.run, eng = run.eng, cell = eng.s.wlan;
  const close = () => {
    ov.remove();
    bench.worksheet=null;
    if (run.finishTask()) bench.after();
    else {
      bench.renderDiagram();
      bench.renderTerm();
      bench.remember();
    }
  };
  let position=0;
  const selected = new Map();
  const apply = button('Apply','apply',()=>{
    const previous = cell.config;
    if (!deployRadio(eng)) return;
    run.log('lab-radio',{lesson:run.lesson.id,step:run.step.id,
      changed:Object.keys(previous).filter(k=>cell.config[k]!==previous[k])});
    bench.renderDiagram();
    repaint('New settings live. Repeat your measurements.');
  },'primary');
  const discard = button('Discard draft','discard',()=>{
    cell.draft={...cell.config};
    for(const [key,select] of selected) select.value=String(cell.config[key]);
    repaint('Draft discarded. Live settings are unchanged.');
  });
  const settings = controlsFor(cell).map(([key,name,values])=>{
    const select=h('select',{id:'air-'+key,onchange:()=>{
      cell.draft[key]=values[select.selectedIndex];
      repaint();
    }},values.map(value=>h('option',{value:String(value),selected:value===cell.draft[key]},settingLabel(key,value))));
    selected.set(key,select);
    return h('div',{},h('label',{for:'air-'+key},name),select);
  });
  const live = h('div',{class:'rl-live'});
  const spectrum = h('div',{class:'rl-spectrum'});
  const floor = h('div',{class:'rl-map'});
  const message = h('div',{class:'rl-note',role:'status'});
  const exit = button('Back to lesson','back',close,'primary');
  const log = h('div',{class:'rl-log'});
  const stops=surveyPoints.slice(0,cell.walk ? 4 : 1).map(({id,name},i)=>{
    const read=h('samp',{'aria-live':'polite'});
    const measure=button('Measure '+name,id,()=>{
      if (!sampleFloor(eng,id)) return;
      position=i;
      repaint(name+' measured on live settings.');
    });
    return {id,read,measure,row:h('div',{class:'rl-row'},measure,read)};
  });

  function repaint(note) {
    const c=cell.config, d=cell.draft, changed=pendingRadio(cell), valid=!!block(d);
    const selectedAction = [apply,discard].includes(document.activeElement);
    apply.disabled=!changed || !valid;
    discard.disabled=!changed;
    clear(live).append(tag('On air  /  Revision '+cell.revision),h('samp',{},c.ssid+'  ·  '+c.mode+
      '  ·  Ch '+c.channel+'  /  '+c.width+' MHz'+(cell.walk?'  ·  '+c.power+' dBm':'')));
    message.textContent = note || (!valid?'The 2.4 GHz radio cannot use an 80 MHz channel. Reduce width or change bands.':
      changed?'Preview only. Apply or discard before measuring.':'No draft. Survey buttons read the live AP.');
    clear(spectrum).append(tag(changed?'Preview  /  Draft':'Spectrum  /  Live'),
      valid?occupiedBands(d,cell.nearby):h('p',{},'Choose a valid block to preview its overlap.'));
    const events=eng.s.events.filter(e=>e.type==='floor-reading');
    for(const [i,t] of stops.entries()) {
      const r=events.findLast(e=>e.point===t.id);
      const stale=r && r.changeSeq!==eng.s.changeSeq;
      t.read.textContent=r?(stale?'Retest · ':'')+reading(r,i===0):'No reading';
      t.row.classList.toggle('current',!!r && !stale);
      t.measure.disabled=changed;
    }
    if (selectedAction && !changed) stops[0].measure.focus({preventScroll:true});
    if(cell.walk) clear(floor).append(heatMap(c,[KIOSK,...SURVEY,STREET][position],true));
    clear(log);
    if(events.length) {
      log.append(tag('Recent samples  /  Newest first'));
      for(const r of events.slice(-8).reverse()) {
        const label=surveyPoints.find(t=>t.id===r.point).name;
        log.append(h('p',{},h('b',{},'R'+r.revision+'  '+label),
          h('samp',{},'Ch '+r.channel+' · '+r.width+' MHz · '+r.power+' dBm   /   '+reading(r,r.point==='desk'))));
      }
    }
    exit.textContent=run.isDone()?'See result →':'Back to lesson';
    bench.remember();
  }
  const head = h('div',{class:'hd'},tag('SW1 + AP  /  '+run.v.name),h('h2',{},'Radio survey'));
  const panel = h('div',{class:'card glass rl-window'},head,
    h('div',{class:'bd'},h('p',{class:'rl-goal'},run.step.goal),h('div',{class:'rl-body'},
      h('div',{},live,h('div',{class:'rl-settings'},settings),h('div',{class:'rl-actions'},apply,discard),message,spectrum),
      h('div',{},tag('Survey  /  Live only'),
        h('p',{},'PC-A needs '+cell.minimum+' Mb/s useful or more with at most 35% busy. Keep WPA2 and WPA3.'),
        cell.walk && h('p',{},'↓ AP to client   ·   ↑ Client to AP. Both ≥ −67 dBm indoors. Street ≤ −77 dBm.'),
        stops.map(t=>t.row),
        cell.walk && h('details',{class:'rl-plot'},h('summary',{},'View live coverage map'),floor),log))),
    h('div',{class:'ft'},exit));
  const ov=overlay(panel,{onClose:close,cls:'rl-ov'});
  repaint();
  return ov;
}
