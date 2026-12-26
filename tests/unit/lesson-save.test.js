import test from 'node:test';
import assert from 'node:assert/strict';
import { packNetwork, unpackNetwork } from '../../src/game/lesson-save.js';
import { LESSONS } from '../../src/content/lessons.js';
import { LessonRun } from '../../src/game/lesson.js';

const clone=x=>JSON.parse(JSON.stringify(x));

test('changed devices, histories and removed fields round trip without mutating the checkpoint',()=>{
  const snap={ filler:'unchanged'.repeat(300), n:null, rack:{ live:1, ports:[1,2], removed:true } };
  const state={ filler:snap.filler, n:[], rack:{ live:null, ports:[], newPort:{'0':'Gi0/1'} } };
  const packed=packNetwork(snap,state);
  assert.equal(packed.version,2);
  const restored=unpackNetwork(snap,clone(packed));
  assert.deepEqual(restored,state);
  restored.rack.newPort['0']='other';
  assert.equal(snap.rack.removed,true);
  assert.deepEqual(unpackNetwork(snap,packed),state);
  assert.deepEqual(unpackNetwork(snap,{version:1,engine:state}),state);
  assert.equal(unpackNetwork({...snap,n:true},packed),null);
  assert.equal(unpackNetwork(snap,{...packed,changes:{missing:{live:[]}}}),null);
  assert.equal(unpackNetwork(snap,{...packed,changes:{rack:[1,2]}}),null);
  assert.equal(unpackNetwork(snap,{...packed,changes:JSON.parse('{"__proto__":{"inherited":[true]}}')}),null);
  assert.equal({}.inherited,undefined);
});

test('every console saves its real network, evidence and session, including legacy whole-network copies',()=>{
  for (const l of LESSONS) {
    const r=new LessonRun(l,{startAt:'transfer',seed:13});
    r.run('PC-A','ping '+r.v.SRV);
    r.run('R1','enable');
    const file=clone(r.save({dev:'R1'}));
    const old=clone(file);
    assert.equal(file.live.version,2,l.id);
    old.live={...old.live,version:1,engine:clone(r.eng.s)};
    for(const resume of [file,old]){
      const next=new LessonRun(l,{resume});
      assert.deepEqual(clone(next.eng.s),clone(r.eng.s),l.id);
      assert.deepEqual(next.ctx().events,r.ctx().events,l.id);
      assert.equal(next.restored.dev,'R1');
    }
    file.live.base='a different starting network';
    assert.equal(new LessonRun(l,{resume:file}).restored,null);
  }
});
