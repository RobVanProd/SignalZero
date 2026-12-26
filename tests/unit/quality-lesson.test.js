import test from 'node:test';
import assert from 'node:assert/strict';
import { QUALITY_LESSON as lab,qualityProof } from '../../src/content/quality-lesson.js';
import { circuit,callTrial } from '../../src/content/quality-bench.js';
import { configureOps } from '../../src/game/operations.js';
import { traffic } from '../../src/engine/operations.js';
import { cli,config,page,casesAtSites,instructions } from '../workshop.mjs';

const shape=(r,ceiling,shaper=circuit(r.variant).copyId)=>configureOps(r.eng,{ceiling,shaper});
const both=r=>[callTrial(r.eng,false),callTrial(r.eng,true)];
const auto=r=>config(r,'SW1','int '+circuit(r.variant).port,'speed auto','duplex auto');
const verify=r=>{
  const p=circuit(r.variant);
  cli(r,'SW1','show interfaces '+p.port);both(r);page(r,p.other);
};
instructions(lab,{after(r,id){
  if(id==='first')assert.ok(both(r).every(t=>t.ok));
  if(id==='flood'){
    shape(r,1000);
    const [a,b]=both(r);
    assert.ok(a.ok && !b.ok && b.metrics.jitter>a.metrics.jitter && b.metrics.loss>0);
    assert.equal(b.crc,0);
  }
  if(id==='throttle'){shape(r,400);assert.equal(both(r)[1].seconds,600);}
  if(id==='budget'){shape(r,517);both(r);}
  if(id==='separate')cli(r,'SW1','sh int gi0/2');
  if(id==='errors' || id==='separate')assert.ok(both(r).every(t=>!t.ok && t.crc>0));
  if(id==='restore')assert.ok(both(r).every(t=>t.ok));
  if(id==='dual'){auto(r);assert.deepEqual(both(r).map(t=>t.ok),[true,false]);shape(r,669);verify(r);}
}});

casesAtSites(lab,(r,fault)=>{
  const c=circuit(r.variant);
  verify(r);
  assert.equal(r.isDone(),false);
  if(fault==='slow'||fault==='busy')assert.ok(both(r).every(t=>t.metrics.mos>=4));
  if(['both','mismatch'].includes(fault))auto(r);
  if(fault==='both'){verify(r);assert.equal(r.isDone(),false);}
  if(fault!=='mismatch')shape(r,c.lower);
  assert.ok(qualityProof(r.ctx()).every(t=>t.state==='stale'));
  verify(r);
  assert.ok(r.isDone());
  for(const [n,ok] of [[c.lower-1,false],[c.lower,true],[c.upper+1,false],[c.upper,true]]){
    shape(r,n);
    verify(r);
    assert.equal(r.isDone(),ok,'archive cap '+n);
  }
});

test('exactly the feasible interval satisfies each archive contract. A cap on either clinical group never does',()=>{
  for(const site of ['A','P','C','D']){
    const p=circuit(site);
    for(let ceiling=1;ceiling<=1000;ceiling++)for(const row of p.groups){
      const load=traffic({...p,shaper:row.id,ceiling});
      assert.equal(load.ok,row.id===p.copyId && ceiling>=p.lower && ceiling<=p.upper);
    }
  }
});
