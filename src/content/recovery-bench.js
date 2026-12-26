// One revision of a provider plan can be tested several ways. Failure
// drills use full copies. No live cache, client or clock changes as a
// side effect of a rehearsal, even when a command on SRV broke service.
import { Engine } from '../engine/engine.js';
import { httpRequest } from '../engine/services.js';
import { intakePool } from '../engine/intake.js';
import { RPS, BOOT, DETECT } from '../engine/station-cloud.js';

export const RELEASES={
  A:{peak:225,rto:120,rpo:5,budget:36},
  P:{peak:155,rto:70,rpo:10,budget:34},
  C:{peak:260,rto:105,rpo:2,budget:40},
  D:{peak:175,rto:60,rpo:5,budget:38},
};
export const SWITCH=15;
export const RESERVE={Cold:4,Warm:9,Hot:16};
export const COPIES={1:9,2:6,5:3,10:2,15:1};
export const RECOVERY_FIELDS={
  probe:['Probe',['/live','/ready']],
  catalog:['Catalog',['Private route','No route']],
  east:['East workers',[0,1,2,3,4,5]],
  west:['West workers',[0,1,2,3,4,5]],
  standby:['Standby',Object.keys(RESERVE)],
  interval:['Copy every',Object.keys(COPIES).map(Number)],
};
export const RELEASE_FAULTS={
  probe:'The load balancer admitted a worker still starting up',
  catalog:'The internal route to the catalog was missing',
  east:'East alone could not carry the peak load',
  west:'West alone could not carry the peak load',
  standby:'The reserve could not start in time',
  interval:'Too many minutes of new records were at risk',
  budget:'The capacity allocation exceeded the budget',
  'web-off':'The clinic proxy service was stopped',
};
export const RECOVERY_TESTS=['sweep','east','west','region'];

export function cost(c) {
  return (c.east+c.west)*4+RESERVE[c.standby]+COPIES[c.interval];
}

export function examplePlan(variant) {
  const {peak,rto,rpo}=RELEASES[variant];
  const need=Math.ceil(peak/RPS);
  const standby=Object.keys(BOOT).find(key=>BOOT[key]+DETECT+SWITCH<=rto);
  return {probe:'/ready',catalog:'Private route',east:need,west:need,standby,interval:rpo};
}

export function recoveryKit(eng,fault,url) {
  const order=RELEASES[eng.s.bench];
  const config=examplePlan(eng.s.bench);
  const edits={
    start:{east:4,west:2,standby:'Cold',interval:15},
    probe:{probe:'/live'},catalog:{catalog:'No route'},
    east:{east:config.east-1},west:{west:config.west-1},
    standby:{standby:'Cold'},interval:{interval:15},
    budget:{east:config.east+1},practice:{east:config.east+1,west:config.west-1,standby:'Warm',interval:15},
  };
  Object.assign(config,edits[fault]);
  const web=eng.s.devices.SRV.services.nginx;
  web.sites[0].routes['/health'].body='{"proxy":"accepting"}';
  eng.s.continuity={order:{...order},config,url};
}

// Accept only known values and only the control group open for practice.
// A different, valid design can pass even on the independent ticket.
export function deployIntake(eng,settings) {
  const live=eng.s.continuity?.config;
  const keys=Object.keys(settings || {});
  if(!live || !keys.length || !keys.every(k=>Object.hasOwn(RECOVERY_FIELDS,k) && RECOVERY_FIELDS[k][1].includes(settings[k]))) return false;
  const delta=keys.filter(k=>live[k]!==settings[k]);
  if (!delta.length) return false;
  for(const k of delta) live[k]=settings[k];
  eng.mutated('Clinic intake · '+delta.map(k=>k+' '+settings[k]).join(' · '),'player');
  return true;
}

function request(copy,id,sport) {
  const {url}=copy.s.continuity;
  const r=httpRequest(copy,copy.s.devices[id],url,{sport});
  return {id,status:r.status ?? null,stage:r.stage,...(r.intake || {}),reason:r.intake?.reason || r.error?.msg};
}

function testWorkers(copy,cut) {
  const site=copy.s.continuity;
  site.cut=cut;
  const {capacity,peak,picked,lanes,serving}=intakePool(site);
  const list=Array.from({length:Math.max(picked,1)},(_,i)=>request(copy,i%2?'PC-B':'PC-A',52000+i));
  const good=list.filter(r=>r.status===200 && r.region==='primary' && r.zone!==cut).length;
  return {ok:picked>0 && good===list.length && picked===serving && capacity>=peak,
    list,good,capacity,peak,lanes,picked};
}

const clock=minutes=>String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
function testRegion(copy) {
  const site=copy.s.continuity;
  const {standby,interval}=site.config;
  // A change is committed every minute. The 10:00 failure occurs just
  // before its copy, giving the worst scheduled recovery point in the lab.
  const failure=10*60;
  const last=Math.floor((failure-1)/interval)*interval;
  site.cut='region';
  site.through=clock(last);
  const down=request(copy,'PC-A',53000);
  const launch=DETECT+BOOT[standby];
  copy.s.t+=launch;
  const switching=request(copy,'PC-B',53001);
  copy.s.t+=SWITCH;
  site.promoted=true;
  const recovered=['PC-A','PC-B'].map((id,i)=>request(copy,id,53002+i));
  const worked=down.status===503 && switching.status===503 &&
    recovered.every(r=>r.status===200 && r.region==='reserve' && r.through===site.through);
  const seconds=launch+SWITCH;
  const loss=failure-last;
  return {down,switching,recovered,launch,seconds,loss,through:site.through,worked,
    ok:worked && seconds<=site.order.rto && loss<=site.order.rpo};
}

export function recoveryDrill(eng,test) {
  if (!eng.s.continuity || !RECOVERY_TESTS.includes(test)) return;
  const copy=new Engine(eng.snapshot());
  const out=test==='region'?testRegion(copy):testWorkers(copy,test==='sweep'?null:test);
  const {config}=eng.s.continuity;
  return eng.event({type:'intake-drill',host:'SRV',test,...out,config:{...config},credits:cost(config)});
}
