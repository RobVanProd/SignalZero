// The two halls share a managed station switch. These deterministic samples
// stay inside the station plant. Its public transcript uses the district's
// simulated DNS, transport, HTTPS, worker and catalog paths.
import { BOARD, DEPARTURES } from './station-cloud.js';

export const AUDIO_PATH = '/announcements';
export const AUDIO_URL = 'https://' + BOARD + AUDIO_PATH;
export const PROGRAMS = DEPARTURES.map(train => ({
  ...train,group:'239.42.' + train.track + '.' + Number(train.service),
}));
export const program = site => PROGRAMS[site.phase===4 ? 1 : 0];
export const VOICE=42, CAPTIONS=12, LAB=99;
export const MEDIA_PORT=5004, CONTROL_PORT=5005;
export const SPEAKERS = ['E1','E2','E3','W1','W2','W3'];
export const LINK=10, STREAM=2; // Mb/s, including framing in this model
export const QUERY=30, AGE=90, LEAVE=15;
export const STARTUP=1, DEADLINE=4;
const has = (trunk,tag) => trunk.split(',').includes(String(tag));

// The far-end monitor sees any admitted tag, even when no decoder uses it.
export function trunkReport(site,reserve=false) {
  const c=site.config, path=reserve ? c.spareTags : c.westTags;
  const audio=has(path,VOICE), captions=has(path,CAPTIONS), lab=has(path,LAB);
  return {audio,captions,lab,ok:audio && captions && !lab};
}

// Each uplink aggregates three listeners. The station drops unregistered
// multicast, a site policy. Startup reports seed the table. Immediate
// leave can prune a shared uplink until the next general query.
export function membership(site,at=0,depart=false) {
  const c=site.config;
  const last=c.querier==='VLAN 42' ? Math.floor(at/QUERY)*QUERY : 0;
  const active=at-last<AGE;
  const left=depart && at>=LEAVE;
  const pruned=left && c.leave==='Immediate' && last<LEAVE;
  return {last,active,left,pruned,east:active,west:active && !pruned};
}

// A port receiving a copy is different from the decoder playing it.
// Stock decoders also accept directed and broadcast audio on UDP 5004.
export function delivery(site,{at=0,depart=false,reserve=false}={}) {
  const c=site.config, plan=program(site);
  const mode=reserve ? 'Multicast' : c.mode;
  const group=reserve ? c.spareGroup : c.group;
  const port=reserve ? c.sparePort : mode==='Multicast' ? c.port : MEDIA_PORT;
  const member=membership(site,at,depart);
  const tags=trunkReport(site);
  const source=reserve ? trunkReport(site,true) : {audio:true,captions:true};
  const intended=mode!=='Multicast' || group===plan.group;
  const flood=mode==='Broadcast' || (mode==='Multicast' && c.forward==='Flood');
  const copies=mode==='Unicast' ? SPEAKERS.length : 1;
  const demand=copies*STREAM+1; // captions share the trunk on VLAN 12
  const full=demand<=LINK;
  const canPass=west=>source.audio && (!west || tags.audio);
  const plays=SPEAKERS.map(id=>{
    const west=id[0]==='W';
    const vlan=id==='W3' ? c.westVlan : VOICE;
    const joined=!(id==='W3' && member.left);
    const known=west ? member.west : member.east;
    const onWire=canPass(west) && vlan===VOICE &&
      (flood || mode==='Unicast' || (intended && known && joined));
    const heard=joined && onWire && intended && port===MEDIA_PORT && full;
    const reason=!joined ? 'Left group' : !source.audio ? 'Source tag blocked' :
      west && !tags.audio ? 'West tag blocked' : vlan!==VOICE ? 'Wrong access VLAN' :
      !intended ? 'Different group' : !onWire ? 'No group entry' : port!==MEDIA_PORT ? 'Wrong UDP port' :
      !full ? 'Packet loss' : 'Clear';
    return {id,west,vlan,joined,onWire,heard,reason};
  });
  const taps=[false,true].map(west=>canPass(west) && flood);
  const captions=source.captions && tags.captions;
  const count=west=>plays.filter(r=>r.west===west && r.heard).length;
  const east=count(false),west=count(true),wanted=plays.filter(r=>r.joined).length;
  const total=east+west;
  return {mode,group,port,member,tags,plays,copies,demand,full,taps,captions,east,west,total,wanted,
    isolated:!taps.some(Boolean),ok:total===wanted && captions};
}

// Over one second the archive offers 600 packets in ten bursts. Each
// packet occupies 1,250 bytes on the wire, so ten fit in a 10 ms window
// on this 10 Mb/s link. Shape the archive before the switch. The switch
// keeps arrival order within each class and buffers up to 15 after service.
export const ARCHIVE=600, BUFFER=15;
const samples=new Map();
export function rush(site) {
  const {priority,limit}=site.config;
  const key=priority+'/'+limit;
  if (samples.has(key)) return samples.get(key);
  const stats=()=>({sent:0,late:0,dropped:0});
  const tally={voice:stats(),captions:stats(),archive:stats()};
  const expedited=type=>type==='voice' && priority!=='Arrival order' ||
    type==='captions' && priority==='Audio + captions';
  let backlog=0,peak=0;
  const chart=[], queue=[];
  for (let tick=0;tick<100;++tick) {
    if (tick%10<5) backlog+=12;
    const offer=Math.min(backlog,limit);
    backlog-=offer;
    for (let i=0;i<offer;i++) queue.push({type:'archive',tick});
    queue.push({type:'voice',tick},{type:'voice',tick},{type:'captions',tick});
    queue.sort((a,b)=>Number(expedited(b.type))-Number(expedited(a.type)));
    for (const frame of queue.splice(0,LINK)) {
      tally[frame.type].sent++;
      if (frame.tick<tick) tally[frame.type].late++;
    }
    for (const frame of queue.splice(BUFFER)) tally[frame.type].dropped++;
    peak=Math.max(peak,queue.length);
    if (tick<10) chart.push(Object.freeze({offer,waiting:queue.length}));
  }
  const timely=(r,n)=>r.sent===n && !r.late;
  const sound=timely(tally.voice,200),text=timely(tally.captions,100);
  const copy=tally.archive.sent===ARCHIVE;
  for (const value of Object.values(tally)) Object.freeze(value);
  const r=Object.freeze({...tally,peak,backlog,sound,text,copy,ok:sound && text && copy,chart:Object.freeze(chart)});
  samples.set(key,r);
  return r;
}

function firstFault(sample) {
  const r=sample.plays.find(p=>p.joined && !p.heard);
  return r?' · '+r.id+' '+r.reason:'';
}

// The standby latches on for the rest of a rehearsal once promoted. A
// healthy main encoder keeps sending audio through a missed heartbeat.
export function failover(site,loss) {
  const c=site.config;
  const missed=loss ? Infinity : 1;
  const promote=c.misses>0 && c.misses<=missed;
  const main=!loss && delivery(site);
  const spare=promote && delivery(site,{reserve:true});
  const overlap=main && spare ? main.plays.filter((r,i)=>r.heard && spare.plays[i].heard).length : 0;
  const seconds=promote ? c.misses+STARTUP : null;
  const run=loss ? spare : main;
  const live=!!run && run.ok && run.isolated;
  const timely=promote && seconds<=DEADLINE;
  const ok=live && (loss ? timely && trunkReport(site,true).ok : !promote);
  return {ok,live,promote,seconds,timely,overlap,heard:run ? run.total : 0,
    captions:!!run && run.captions,fault:run ? firstFault(run) : ''};
}

// Pure rehearsal samples. Only the operator's explicit tests create
// sign-off events, never an automatic health poll or a briefing.
export function measurements(site) {
  const base=delivery(site);
  const checks={
    speakers:{ok:base.ok,value:base.total+' / '+base.wanted+' clear · captions '+(base.captions?'live':'missing')+firstFault(base)},
  };
  if (site.phase===0) {
    checks.taps={ok:base.total>0 && base.isolated,
      value:base.taps.filter(Boolean).length+' / 2 desk ports received audio · '+base.demand+' / '+LINK+' Mb/s'+
        (base.total?'':' · No complete call to verify')};
  } else if (site.phase===1) {
    const t=base.tags;
    checks.tags={ok:t.ok,value:[[CAPTIONS,t.captions],[VOICE,t.audio],[LAB,t.lab]]
      .map(([tag,on])=>tag+(on?' passed':' blocked')).join(' · ')};
  } else if (site.phase===2) {
    for (const [name,at,depart] of [['age',95,false],['leave',LEAVE+1,true]]) {
      const r=delivery(site,{at,depart});
      checks[name]={ok:r.ok && r.isolated,value:at+' s · '+r.total+' / '+r.wanted+' clear · '+
        r.taps.filter(Boolean).length+' desk copies'};
    }
  } else if (site.phase===3) {
    const r=rush(site);
    checks.rush={ok:r.sound && r.text,value:r.voice.late+' late audio · '+r.captions.late+
      ' late captions · '+(r.voice.dropped+r.captions.dropped)+' dropped'};
    checks.archive={ok:r.copy,value:r.archive.sent+' / '+ARCHIVE+' backup packets · '+r.backlog+
      ' held · '+r.archive.dropped+' dropped'};
  } else if (site.phase===4) {
    const single=failover(site,false),cut=failover(site,true);
    checks.gap={ok:single.ok,value:'One miss · '+(single.promote?'Two encoders active':'Main only')+
      ' · '+single.overlap+' duplicate receivers'};
    checks.cut={ok:cut.ok,value:'Main down · '+(cut.seconds===null?'No promotion':cut.seconds+' s to start')+
      ' · '+cut.heard+' / 6 clear · captions '+(cut.captions?'live':'missing')+' · 99 '+
      (trunkReport(site,true).lab?'passed':'blocked')+cut.fault};
  }
  return checks;
}

export function audioPlan(site) {
  const tests=Object.values(measurements(site));
  const fail=tests.find(t=>!t.ok);
  return {ok:!fail,detail:(fail || tests[0]).value};
}

// A transcript reports one normal service interval. It cannot certify a
// circuit cut, performance under load or isolation of unrelated ports.
export function audioResponse(site,base) {
  const r=delivery(site),train=program(site);
  const audio={line:train.service,east:r.east,west:r.west,captions:r.captions};
  return {
    status:r.ok?200:503,board:{...base.board,audio},
    body:JSON.stringify({...audio,announcement:r.captions ?
      'Service '+train.service+' to '+train.destination+' from track '+train.track : 'Captions unavailable'}),
  };
}
