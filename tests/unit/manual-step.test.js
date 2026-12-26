import test from 'node:test';
import assert from 'node:assert/strict';
import { bank } from '../../src/exam/index.js';
import { mark } from '../../src/exam/items.js';
import { sectionCheck,sectionPoints } from '../../src/exam/section.js';
import { ORDER, DAY, RULES, emptyExam, previewQuestion, isNew, choose, checkExposure,
  openRecord, recordJob, markPaper, recentPreview } from '../../src/game/exam.js';
import { relatedOrders, recallRound } from '../../src/field/recall.js';
import { fieldMission } from '../../src/field/index.js';

test('every technical section offers an ordinary question and field work using one of its study points',()=>{
  let checks=0;
  for(const obj of ORDER) for(const part of bank.manual(obj)) {
    if(part.words)continue;
    const label=obj+'#'+part.id;
    const points=sectionPoints(obj,part);
    const {item,view,more}=sectionCheck(bank,obj,part,17);
    assert.equal(item.kind,'one',label);
    assert.ok(item.points.some(p=>points.includes(p)),label);
    assert.ok(bank.practice().includes(item.id) && !bank.isReserve(item.id),label);
    assert.ok(item.why.length,label);
    assert.equal(view.order.filter(i=>mark(item,i).right).length,1,label);
    if(more)assert.notEqual(sectionCheck(bank,obj,part,17,item.id).item.id,item.id);
    assert.ok(relatedOrders([{points}],1)[0].m.applied.some(p=>points.includes(p)),label);
    checks++;
  }
  assert.equal(checks,165);
});

test('all 25 vocabulary sections ask about their own terms and permit another try',()=>{
  for(const obj of ORDER) {
    const part=bank.manual(obj).find(s=>s.words);
    const {item,more}=sectionCheck(bank,obj,part,19);
    assert.equal(item.kind,'one');
    assert.ok(more);
    assert.equal(bank.decks.asks.find(w=>w.id===item.id).page,obj);
    assert.notEqual(sectionCheck(bank,obj,part,19,item.id).item.id,item.id);
    assert.deepEqual(sectionPoints(obj,part),[]);
  }
});

const now=Date.UTC(2026,11,26);
test('previewing a check affects freshness without a course answer or opened objective',()=>{
  const st=emptyExam(now);
  const id='2.4/whypanel';
  previewQuestion(st,bank,bank.decks.asks[0].id,now);
  previewQuestion(st,bank,bank.practice().find(k=>bank.isGenerated(k)),now);
  assert.deepEqual(st,emptyExam(now));
  previewQuestion(st,bank,id,now);
  assert.deepEqual(st,{...emptyExam(now),seen:{[id]:now}});
  const next=openRecord(JSON.parse(JSON.stringify(st)),bank,now+DAY);
  assert.equal(isNew(next,bank,id,now+DAY),false);
  assert.equal(isNew(next,bank,id,now+RULES.paper.rested),true);
  assert.equal(recentPreview(next,id,now+100),true);
  assert.equal(recentPreview(next,id,now+RULES.gap),false);
  assert.equal(recentPreview(next,'2.3/worse',now+100),false);
});

test('practice and field receipts prefer a fresh prompt while preserving access to all points',()=>{
  const st=emptyExam(now);
  const config={objective:'2.3',size:1,seed:77,news:true,now};
  const first=choose(st,bank,config)[0];
  assert.ok(bank.items.has(first));
  previewQuestion(st,bank,first,now);
  assert.notEqual(choose(st,bank,config)[0],first);
  const job=fieldMission('F16');
  const initial=recallRound(job,bank,st,now).filter(id=>bank.items.has(id));
  assert.ok(initial.length);
  initial.forEach(id=>previewQuestion(st,bank,id,now));
  assert.ok(recallRound(job,bank,st,now).every(id=>!initial.includes(id)));
  for(const id of bank.practice()) previewQuestion(st,bank,id,now);
  assert.ok(choose(st,bank,config).length);
  assert.equal(recallRound(job,bank,st,now).length,3);
});

test('an open paper cannot count a newly previewed prompt or a practiced job as unseen',()=>{
  const st=emptyExam(now);
  const job=bank.paperPracticals()[0].id;
  const paper={list:[{id:'2.4/whypanel',unseen:true},{job,unseen:true},{id:'2.3/worse',unseen:true},{id:'old',unseen:false}]};
  previewQuestion(st,bank,'2.4/whypanel',now);
  recordJob(st,job,{score:1,now,seed:10,secs:42});
  checkExposure(st,bank,paper,now+1000);
  assert.deepEqual(paper.list.map(q=>q.unseen),[false,false,true,false]);
  checkExposure(st,bank,paper,now+70*DAY);
  const marked=markPaper(paper,[1,1,0,1]);
  assert.deepEqual([marked.unseen,marked.score,marked.unseenScore],[0.25,0.75,0]);
});
