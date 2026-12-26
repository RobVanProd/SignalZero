import test from 'node:test';
import assert from 'node:assert/strict';
import { bank } from '../../src/exam/index.js';
import { mark } from '../../src/exam/items.js';
import { sectionCheck,sectionPoints } from '../../src/exam/section.js';
import { ORDER } from '../../src/game/exam.js';
import { relatedOrders } from '../../src/field/recall.js';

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
