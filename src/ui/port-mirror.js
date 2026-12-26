// One authorized shim for the practice switch. The analyzer controls what
// the learner can observe. It never sends a DHCP message or edits SW1.
import { h, clear, overlay, addChildren } from './dom.js';
import { watchDiscovery, inspectOffer } from '../content/offers-bench.js';

const tag=text=>h('div',{class:'eyebrow'},text);
const label={both:'Both directions',rx:'RX only · Into SW1',tx:'TX only · Out of SW1'};
const meaning={
  Discover:'A new client asks for address settings on the local network.',
  Offer:'The issuer proposes an address and options. The client may receive other proposals.',
  Request:'The client broadcasts its selection. Compare option 54 with the replies.',
  ACK:'The selected server confirms the lease. Check the issuer and the default router separately.',
};
const control=(text,key,action,style='')=>h('button',{class:'btn small '+style,type:'button','data-monitor':key,onclick:action},text);
const select=(id,text,pairs,value)=>h('label',{},text,h('select',{id},pairs.map(([k,name])=>
  h('option',{value:k,selected:k===value},name))));
const pair=(name,value)=>[h('dt',{},name),h('dd',{},value)];

export function portMirror(bench) {
  const run=bench.run, eng=run.eng, m=eng.s.mirror;
  const close=()=>{
    ov.remove();
    bench.worksheet=null;
    if (run.finishTask()) bench.after();
    else {
      bench.renderDiagram();
      bench.remember();
    }
  };
  const back=control('Back to lesson','back',close,'primary');
  const upgrade=()=>{back.textContent=run.isDone()?'See result →':'Back to lesson';bench.remember();};
  const options=Object.values(eng.s.devices.SW1.ports).map(p=>[p.name,p.name+'  ·  '+(p.description||'Spare')]);
  const port=select('mirror-port','Source port',options,m.selector.port);
  const mode=select('mirror-direction','Direction',Object.entries(label),m.selector.direction);
  const signal=h('p',{class:'pm-state',role:'status'});
  const arm=control('Arm capture','arm',()=>{
    const at=port.querySelector('select').value, flow=mode.querySelector('select').value;
    if(!watchDiscovery(eng,at,flow)) return;
    run.log('lab-mirror',{lesson:run.lesson.id,step:run.step.id,port:at,direction:flow});
    announce();
    upgrade();
    back.focus({preventScroll:true});
  });
  function announce() {
    arm.textContent=m.armed?'Update capture':'Arm capture';
    signal.textContent=m.armed?'Armed  /  '+m.armed.port+'  ·  '+label[m.armed.direction]+
      (m.renewal?'  ·  Last request was a renewal. On PC-A run ipconfig /release and ipconfig /renew to start discovery.':
        '  ·  Return to PC-A. If it has a lease, use ipconfig /release before ipconfig /renew.'):
      m.history.length?'Capture complete. Arm again for another discovery.':'Arm the mirror before starting a new discovery on PC-A.';
  }

  const records=h('div',{class:'pm-files'});
  const trace=h('div',{class:'pm-trace'});
  function display(n) {
    for(const el of records.children) el.setAttribute('aria-pressed',String(Number(el.dataset.sample)===n));
    clear(trace);
    const sample=m.history.find(x=>x.n===n);
    if (!sample) {
      trace.append(tag('Monitor  /  Idle'),h('p',{},'Choose the port. RX means a frame enters SW1. TX means a frame leaves it. Capture both to see the exchange from this desk.'),
        h('p',{},'This lab records a single DHCP discovery. Existing leases renew directly. To start over on a test client, use ipconfig /release before ipconfig /renew.'));
      return;
    }
    const {rows,revision}=sample;
    const old=revision!==eng.s.changeSeq;
    const line=h('div',{class:'pm-id'},tag('Capture '+n+'  /  '+sample.port+'  /  '+label[sample.direction]),
      h('samp',{},'ID '+sample.xid+'  ·  VLAN '+sample.vlan+'  ·  '+(old?'Earlier revision ':'Revision ')+revision));
    const details=h('section',{class:'pm-detail','aria-live':'polite'});
    const list=h('div',{class:'pm-rows'});
    const active=eng.s.events.filter(e=>e.type==='mirror-open' && e.n===n);
    const opened=new Set(active.map(e=>e.index));
    function inspect(i) {
      const row=rows[i], client=['Request','Discover'].includes(row.name);
      for(const [j,button] of [...list.children].entries()) {
        button.setAttribute('aria-pressed',String(i===j));
        if (opened.has(j)) button.lastElementChild.textContent='Read';
      }
      const fields=[pair('Direction',row.dir==='rx'?'Into SW1':'Out of SW1'),pair('UDP',client?'68 → 67':'67 → 68'),
        pair('Source MAC',row.mac),pair('Source IPv4',row.from)];
      if (row.address) fields.push(pair(row.name==='Request'?'Requested IP':row.name==='ACK'?'Leased IP':'Offered IP',row.address));
      if (row.serverIP) fields.push(pair('Server ID · 54',row.serverIP));
      if (row.gateway) fields.push(pair('Router · 3',row.gateway));
      addChildren(clear(details),tag('DHCP  /  '+row.name),h('dl',{},fields),h('p',{},meaning[row.name]),
        row.name==='Offer' && row.dir==='rx' && h('p',{},'This is a copy at ingress. Check the switch log or mirror the client port to tell if the frame left SW1.'));
    }
    for(const [i,row] of rows.entries()){
      const button=h('button',{type:'button','data-packet':i,'aria-pressed':'false',onclick:()=>{
        inspectOffer(eng,n,i);
        opened.add(i);
        inspect(i);
        upgrade();
      }},h('b',{},row.dir.toUpperCase()),h('span',{},row.name),h('samp',{},row.from),h('small',{},'Inspect'));
      list.append(button);
    }
    trace.append(line);
    if (!rows.length) {
      trace.append(h('p',{},'No matching frames were visible at that point. Check the selected direction, cable and VLAN. A blank trace alone does not prove that a server was silent.'));
      return;
    }
    trace.append(h('div',{class:'pm-grid'},list,details));
    if (active.length) inspect(active.at(-1).index);
    else details.append(tag('Select a frame'),h('p',{},'Read the addresses, direction and options inside a captured message.'));
  }
  for(const sample of m.history) records.append(h('button',{type:'button','data-sample':sample.n,
    onclick:()=>display(sample.n)},'#'+sample.n+'  ·  '+sample.port));
  const panel=h('div',{class:'card glass pm-panel'},
    h('div',{class:'hd'},tag('SW1  /  '+run.v.name+'  /  DHCP only'),h('h2',{},'Port mirror')),
    h('div',{class:'bd'},h('p',{class:'pm-goal'},run.step.goal),
      h('div',{class:'pm-controls'},port,mode,arm),signal,records,trace),
    h('div',{class:'ft'},back));
  const ov=overlay(panel,{cls:'pm-ov',onClose:close});
  announce();
  display(m.history[0]?.n);
  upgrade();
  return ov;
}
