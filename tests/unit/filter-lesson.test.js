import test from 'node:test';
import assert from 'node:assert/strict';
import { FILTER_LESSON as lab,filterProof } from '../../src/content/filter-lesson.js';
import { returnOrder,policyTrial } from '../../src/content/filter-bench.js';
import { healthUrl } from '../../src/content/service-bench.js';
import { cli,config,page,casesAtSites,instructions } from '../workshop.mjs';
import { LessonRun } from '../../src/game/lesson.js';

const testList=r=>policyTrial(r.eng);
const show=r=>cli(r,'R1','show ipv6 access-list REPLIES');
const edit=(r,...rows)=>config(r,'R1','ipv6 access-list REPLIES',...rows);
const ipv6=(r,id)=>cli(r,id,'curl -6 -i '+healthUrl(r.v));
const check=r=>{
  testList(r);
  show(r);
  ipv6(r,'PC-A');ipv6(r,'PC-B');
  page(r);
};
const replace=r=>edit(r,'no sequence 20','sequence 20 '+returnOrder(r.variant).rule);
instructions(lab,{after(r,id){
  if(['pair','blocked','restore','ports','return'].includes(id))testList(r);
  if(id==='excess')check(r);
  if(id==='reduce'){replace(r);check(r);}
}});

casesAtSites(lab,(r,fault)=>{
  check(r);
  const before=filterProof(r.ctx());
  assert.equal(r.isDone(),false);
  if(['flag','broad','detached'].includes(fault)){
    assert.equal(before[0].state,'pass');
    assert.equal(before[1].state,'fail');
    assert.equal(before.at(-2).state,'pass');
  }
  if(fault==='na'||fault==='ns'||fault==='discovery'){
    const rules=[];
    if(fault!=='na')rules.push('sequence 8 permit icmp any any nd-ns');
    if(fault!=='ns')rules.push('sequence 9 permit icmp any any nd-na');
    edit(r,...rules);
  }else if(fault==='early')edit(r,'no sequence 15');
  else if(fault==='detached')config(r,'R1','int g0/1','ipv6 traffic-filter REPLIES in');
  else replace(r);
  assert.equal(r.isDone(),false);
  assert.ok(filterProof(r.ctx()).every(t=>t.state==='stale'));
  check(r);
});

test('header samples are necessary but insufficient. Catch a gap in the middle, preserve error reporting, accept a split interval',()=>{
  const r=new LessonRun(lab,{startAt:'transfer',transferFault:'broad',seed:0});
  const p=returnOrder(r.variant),mid=(p.low+p.high+1)>>1;
  const range=(k,a,b)=>'sequence '+k+' '+p.source+' range '+a+' '+b+' established';
  edit(r,'no sequence 20',range(22,p.low,mid-2),range(23,mid,p.high));
  let t=testList(r);
  assert.ok(t.rows.every(x=>x.ok) && t.calls.every(x=>x.ok));
  assert.equal(t.safe,false);
  edit(r,'no sequence 22',range(22,p.low,mid-1));
  check(r);assert.ok(r.isDone());
  edit(r,'no sequence 2');
  check(r);assert.equal(r.isDone(),false);
  edit(r,'sequence 2 permit icmp any any packet-too-big');
  check(r);assert.ok(r.isDone());
});
