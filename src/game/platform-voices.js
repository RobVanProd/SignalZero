// Operator controls for the station plant. Each change belongs to this
// work order only. Keep the live revision distinct from test samples.
import { PROGRAMS, MEDIA_PORT, CONTROL_PORT, measurements, program } from '../engine/platform-voices.js';

const groups=PROGRAMS.map(p=>p.group);
const ports=[MEDIA_PORT,CONTROL_PORT];
const trunks=['12','42','12,42','12,42,99'];
export const AUDIO_FIELDS=[
  {mode:['Delivery',['Unicast','Multicast','Broadcast']],group:['Multicast group',groups],
    port:['Multicast UDP port',ports]},
  {westTags:['West trunk · allowed VLANs',trunks],westVlan:['W3 access VLAN',[12,42,99]]},
  {querier:['IGMP querier',['Off','VLAN 12','VLAN 42']],forward:['Group forwarding',['Snoop','Flood']],
    leave:['West uplink on leave',['Immediate','Check group']]},
  {priority:['Serve first',['Arrival order','Audio first','Audio + captions']],limit:['Archive shaper · Mb/s',[4,8,9,12]]},
  {spareGroup:['Reserve group',groups],sparePort:['Reserve UDP port',ports],spareTags:['Reserve trunk · allowed VLANs',trunks],
    misses:['Misses before takeover · 0 disables',[0,1,2,3,5]]},
];
const tests=[['speakers','taps'],['speakers','tags'],['age','leave'],['rush','archive'],['gap','cut']];
const normal={
  mode:'Multicast',port:MEDIA_PORT,sparePort:MEDIA_PORT,westTags:'12,42',westVlan:42,
  querier:'VLAN 42',forward:'Snoop',leave:'Check group',
  priority:'Audio + captions',limit:8,spareTags:'12,42',misses:2,
};
const faults=[
  {mode:'Unicast',group:groups[1],port:CONTROL_PORT},
  {westTags:'12',westVlan:99},
  {querier:'Off',leave:'Immediate'},
  {priority:'Arrival order',limit:12},
  {spareGroup:groups[0],sparePort:CONTROL_PORT,spareTags:'12',misses:1},
];
const initial=(phase,previous)=>{
  const group=program({phase}).group;
  const config={...normal,group,spareGroup:group,...faults[phase]};
  // Both accepted shaping presets stay in service for the final rehearsal.
  if (phase===4 && previous?.phase===3 && previous.config?.limit===9) config.limit=9;
  return config;
};

export function beginAudio(eng,phase) {
  const s=eng.s;
  s.flows=s.flows.filter(f=>f.id!=='announcements');
  eng.evaluateFlows({record:false});
  const baseline=s.flows.filter(f=>s.flowState[f.id]?.ok).map(f=>f.id);
  s.announcements={phase,config:initial(phase,s.announcements),readings:{},baseline};
  s.flows.push({id:'announcements',label:'Platform voices',kind:'announcements',from:'DISPATCH-01',district:'public'});
  eng.mutated('Central Station · audio order '+(phase+1),'incident');
  eng.evaluateFlows({record:false});
}

export function restoreAudio(eng,phase,camp) {
  const s=eng.s,site=s.announcements;
  const base=initial(phase);
  const valid=site?.phase===phase && site.config && AUDIO_FIELDS.every((fields,index)=>
    Object.entries(fields).every(([key,[,values]])=>values.includes(site.config[key]) &&
      (index===phase || site.config[key]===base[key] || (phase===4 && key==='limit' && site.config.limit===9))));
  if (!valid || !s.flows.some(f=>f.kind==='announcements')) {
    beginAudio(eng,phase);
    camp.startEvent=s.eventSeq;
    camp.okSince=null;
    return;
  }
  if (!Array.isArray(site.baseline)) site.baseline=s.flows.filter(f=>f.id!=='announcements').map(f=>f.id);
  site.readings={};
  for (const ev of s.events) if (ev.type==='audio-test' && ev.phase===phase &&
    ev.seq>camp.startEvent && tests[phase].includes(ev.test)) site.readings[ev.test]=ev;
  eng.changed();
  eng.evaluateFlows({record:false});
}

export function deployAudio(eng,draft) {
  const site=eng.s.announcements;
  if (!site || !draft) return false;
  const fields=AUDIO_FIELDS[site.phase];
  const edits=Object.entries(draft);
  if (edits.some(([k,v])=>!Object.hasOwn(fields,k) || !fields[k][1].includes(v))) return false;
  const changed=edits.filter(([k,v])=>v!==site.config[k]);
  if (!changed.length) return false;
  for (const [k,v] of changed) site.config[k]=v;
  eng.mutated('Platform voices · '+changed.map(([k,v])=>fields[k][0]+' '+v).join(' · '));
  eng.evaluateFlows({record:false});
  return true;
}

export function audioTest(eng,test) {
  const site=eng.s.announcements;
  if (!site || !tests[site.phase].includes(test)) return;
  const result=measurements(site)[test];
  const ev=eng.event({type:'audio-test',phase:site.phase,test,...result});
  site.readings[test]=ev;
  return ev;
}
