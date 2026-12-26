import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNNEL_LESSON as lab,tunnelProof } from '../../src/content/tunnel-lesson.js';
import { LessonRun } from '../../src/game/lesson.js';
import { updateProfile,profile,testProfile } from '../../src/content/tunnel-bench.js';
import { cli,config,page,casesAtSites,instructions } from '../workshop.mjs';

const apply=(r,changes)=>updateProfile(r.eng,{...r.eng.s.vpn.config,...changes});
const trial=r=>testProfile(r.eng);
const fix=(r,allowance=0)=>{
  const p=profile(r.variant);
  return apply(r,{route:p.expected,mss:p.max-allowance,peer:p.office,dns:p.dns});
};
const df=(r,n,ip=r.v.SRV)=>cli(r,'PC-A','ping -4 -n 1 -f -l '+n+' '+ip);
const routes=r=>cli(r,'R1','show ip route');
const verify=r=>{
  const p=profile(r.variant);
  trial(r);routes(r);page(r);
  df(r,p.payload);df(r,p.payload+1);
};

instructions(lab,{
  before(r,id){
    if(id==='full')apply(r,{route:'0.0.0.0/0'});
    if(id==='split' || id==='segment')fix(r);
    if(['base','full','name','split','small','segment'].includes(id))trial(r);
    if(id==='compare'){routes(r);cli(r,'PC-A','ipconfig /all');trial(r);}
    if(id==='correct'){fix(r);verify(r);}
  },
});
casesAtSites(lab,(r,cause)=>{
  verify(r);
  assert.equal(r.isDone(),false);
  const a=trial(r),p=profile(r.variant);
  if(cause==='exit')assert.ok(a.page && !a.exit);
  if(cause==='partial')assert.ok(a.viaDNS==='Local' && a.viaPage==='Tunnel' && !a.dns);
  if(cause==='large'||cause==='tiny')assert.ok(a.dns && a.page && a.exit && !a.copy.ok);
  if(cause==='moved'||cause==='peer')assert.ok(!a.up);
  assert.ok(fix(r,16));
  assert.ok(tunnelProof(r.ctx()).every(e=>e.state!=='pass'));
  verify(r);assert.ok(r.isDone());
  for(const n of [p.min-1,p.min,p.max+1,p.max]){
    apply(r,{mss:n});verify(r);
    assert.equal(r.isDone(),n===p.min||n===p.max);
  }
});

test('the local desk path retains its original MTU and the private handoff relies on the public peer route',()=>{
  const r=new LessonRun(lab,{startAt:'base'});
  const p=profile(r.variant);
  assert.match(df(r,1472,r.v['PC-B']),/Reply from/);
  assert.match(df(r,1472),/fragmented/);
  assert.ok(trial(r).ok);
  config(r,'R1','int gi0/2','shutdown');
  assert.equal(trial(r).up,false);
  config(r,'R1','int gi0/2','no shutdown');
  assert.ok(trial(r).ok);
  assert.equal(apply(r,{mss:Infinity}),false);
  assert.equal(apply(r,{route:p.split,peer:'192.0.2.123'}),false);
});
