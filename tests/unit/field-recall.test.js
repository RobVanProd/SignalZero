import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_MISSIONS,fieldMission } from '../../src/field/index.js';
import { relatedOrders,recallRound } from '../../src/field/recall.js';
import { bank } from '../../src/exam/index.js';
import { POINTS } from '../../src/exam/syllabus.js';
import { emptyExam } from '../../src/game/exam.js';

const now=Date.UTC(2026,11,26);

test('all 105 receipts can draw three distinct related prompts then a fresh set without leaking reserved exam items',()=>{
  const pool=new Set(bank.practice());
  for (const m of FIELD_MISSIONS){
    const st=emptyExam(now);
    const first=recallRound(m,bank,st,now);
    assert.equal(new Set(first).size,3,m.id);
    assert.deepEqual(recallRound(m,bank,st,now),first);
    assert.deepEqual(st,emptyExam(now));
    for(const id of first)st.items[id]={last:now,due:now+5000,box:1};
    const second=recallRound(m,bank,st,now+1000);
    assert.equal(new Set([...first,...second]).size,6,m.id);
    for(const id of [...first,...second]) {
      assert.ok(pool.has(id),id);
      assert.ok(bank.pointsOf(id).some(p=>m.applied.includes(p)),m.id+' · '+id);
    }
    st.items[first[0]]={last:now,box:0,due:now+5000};
    assert.equal(recallRound(m,bank,st,now+6000)[0],first[0],m.id);
  }
});

test('recommendations need an exact point used at the instrument, including generated questions and practicals',()=>{
  const applied=new Set(FIELD_MISSIONS.flatMap(m=>m.applied));
  const all=[...bank.all().map(id=>bank.item(id,3)),...bank.practicals()];
  let matched=0;
  for(const it of all){
    const points=it.points||it.on;
    const related=relatedOrders([it]);
    assert.equal(related.length,Number(points.some(p=>applied.has(p))),it.id);
    for(const row of related){
      matched++;
      assert.ok(row.points.every(id=>points.includes(id)&&row.m.applied.includes(id)&&POINTS.has(id)));
    }
  }
  assert.ok(matched>1900);
  assert.deepEqual(relatedOrders([{points:[]},{on:['no.such.topic']},{}]),[]);
});

test('a report chooses different exercises for different missed topics, within a short list',()=>{
  const missed=['F01','F03','F22','F36'].flatMap(id=>fieldMission(id).applied.map(point=>({points:[point]})));
  const list=relatedOrders(missed);
  assert.equal(list.length,3);
  assert.equal(new Set(list.map(r=>r.m.id)).size,3);
  assert.equal(relatedOrders(missed,1).length,1);
  assert.equal(list[0].m.id,'F36','the recovery check also appeared in the capacity questions');
  assert.equal(list[1].m.id,'F03');
  for (const {m} of list)assert.ok(missed.some(x=>x.points.some(p=>m.applied.includes(p))));
});
