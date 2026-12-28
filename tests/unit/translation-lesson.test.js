import assert from 'node:assert/strict';
import test from 'node:test';
import { LessonRun } from '../../src/game/lesson.js';
import { TRANSLATION_LESSON as lab,patProof } from '../../src/content/translation-lesson.js';
import { patScope,compareSockets,patPlan } from '../../src/content/translation-bench.js';
import { healthUrl } from '../../src/content/service-bench.js';
import { natRows } from '../../src/engine/nat.js';
import { LESSONS } from '../../src/content/lessons.js';

const cli=(r,dev,...commands)=>{
  for(const text of commands) {
    const output=r.run(dev,text).lines.map(l=>typeof l==='string'?l:l.text).join('\n');
    assert.doesNotMatch(output,/Invalid input|ambiguous command|unknown command|incomplete command/i,text);
  }
};
const edge=(r,...args)=>cli(r,'R1','enable','conf t',...args,'end');
const table=r=>cli(r,'R1','enable','show ip nat translations');
const send=r=>compareSockets(r.eng);
const pages=r=>['PC-A','PC-B'].forEach(dev=>cli(r,dev,'curl -4 -i '+healthUrl(r.v)));
const ready=r=>assert.ok(r.isDone(),r.step.id+' / '+JSON.stringify(r.step.proof?.(r.ctx()) || r.ctx().events.slice(-2)));

test('one outgoing address has distinct ports, the missing role loses the reply, a stale row coexists with an unreachable supplier gateway',()=>{
  assert.equal(LESSONS[15],lab);
  const r=new LessonRun(lab);
  for(const s of lab.steps.slice(0,-1)){
    assert.equal(s,r.step);
    if(s.predict)r.predict(1);
    if(s.kind==='task')assert.equal(r.isDone(),false,s.id);
    for(const {dev,text,words} of s.commands||[]) {
      assert.ok(words.length);
      if(text==='show ip nat translations')send(r);
      cli(r,dev,text);
    }
    if(s.id==='baseline') {
      const annotated=r.lastFrames.frames.filter(f=>f.detail?.includes('PAT at'));
      assert.ok(annotated.find(f=>f.detail.includes('192.168.10.11')&&f.detail.includes('198.51.100.2')&&f.detail.includes('source socket')));
      assert.ok(annotated.find(f=>f.detail.includes('destination socket')));
    }
    if(s.id==='collision') {
      const pair=send(r);
      assert.ok(pair.ok);
      assert.equal(new Set(pair.calls.map(t=>t.external)).size,2);
      assert.ok(pair.calls.every(t=>t.inside.endsWith(':'+r.v.sport)));
    }
    if(s.id==='edge'){
      const pair=send(r);
      assert.ok(pair.calls.every(t=>t.at==='R2' && !t.translated && t.external===t.inside));
    }
    if(s.id==='return') assert.ok(natRows(r.eng,'R1').length===2 && !r.ctx().events.find(e=>e.type==='socket-pair').ok);
    if(s.id==='scope') {
      cli(r,'R1','show access-lists');
      send(r);
    }
    if(s.id==='cover') {
      edge(r,'ip access-list standard CLINIC','no 10','10 permit 10.20.30.64 0.0.0.63');
      send(r);table(r);pages(r);
    }
    ready(r);
    r.next();
  }
});

const repair=(r,cause)=>{
  const v=r.v;
  switch(cause){
    case 'inside':return edge(r,'int g0/0','ip nat inside');
    case 'outside':return edge(r,'int g0/1','ip nat outside');
    case 'rule':return edge(r,'ip nat inside source list CLINIC interface g0/1 overload');
    case 'route':return edge(r,'ip route 0.0.0.0 0.0.0.0 '+v.handoff.r2);
    case 'gateway':return cli(r,'SRV','ip route replace default via '+v['R1-far']);
    case 'narrow':return edge(r,'ip access-list standard CLINIC','no 10','10 permit '+v.lan.net+' '+v.wildcard);
    default:throw Error('no repair for '+cause);
  }
};

for(const [i,site] of ['C','D'].entries())for(const cause of lab.faults){
  test('PAT · '+site+' · '+cause+' needs both clients and current mappings',()=>{
    let r=new LessonRun(lab,{seed:i*lab.faults.length,startAt:'transfer',transferFault:cause});
    assert.deepEqual(r.v,patPlan(site));
    const original=send(r);
    assert.equal(original.ok,false);
    assert.equal(original.calls[0].ok,cause==='narrow');
    table(r);pages(r);
    assert.equal(r.isDone(),false);
    repair(r,cause);
    assert.ok(patScope(r.eng));
    const kept=r.eng.s.devices.R1.acls.CLINIC;
    r.eng.s.devices.R1.acls.CLINIC={kind:'standard',entries:[]};
    assert.equal(patScope(r.eng),false,'a selector without a line translates nobody');
    r.eng.s.devices.R1.acls.CLINIC=kept;
    assert.ok(patProof(r.ctx()).some(t=>t.state==='stale'));
    assert.ok(send(r).ok);
    r.eng.advance(60);
    table(r);
    pages(r);
    assert.equal(r.isDone(),false);
    assert.ok(send(r).ok);
    table(r);
    ready(r);
    r=new LessonRun(lab,{resume:JSON.parse(JSON.stringify(r.save({})))});
    ready(r);
    edge(r,'int g0/1','no ip nat outside');
    assert.equal(r.isDone(),false);
    assert.ok(patProof(r.ctx()).every(x=>x.state==='stale'));
  });
}

test('translation requires a scoped rule even when the two real clients work, and accepts an equivalent pair of selectors',()=>{
  const r=new LessonRun(lab,{startAt:'transfer',seed:0,transferFault:'narrow'});
  const apply=(...rules)=>edge(r,'no ip access-list standard CLINIC','ip access-list standard CLINIC',...rules);
  apply('permit any');
  assert.ok(send(r).ok);
  table(r);pages(r);
  assert.equal(r.isDone(),false);
  apply('permit 192.168.42.64 0.0.0.31','permit 192.168.42.96 0.0.0.31');
  assert.ok(send(r).ok);
  table(r);pages(r);
  ready(r);
});
