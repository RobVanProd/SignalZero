import test from 'node:test';
import assert from 'node:assert/strict';
import { reliefEngine } from '../../src/relief/engine.js';
import { reliefController, reliefProgress } from '../../src/relief/progress.js';
import { reliefView } from '../../src/relief/views.js';

const e=reliefEngine();

function prepare(ctl) {
  const {m,s}=ctl.state();
  for(const t of m.tests) {
    ctl.act('measure',t.k);
    ctl.act(m.read(m.start,t.k).ok?'control':'problem',t.k);
  }
  ctl.act('prepare');
  assert.equal(s.phase,'change');
  return m;
}

function solve(ctl) {
  const m=prepare(ctl),{s}=ctl.state();
  for(const f of m.edit) {
    const j=m.all.indexOf(f);
    ctl.entry(j,String(m.ref[j]));
  }
  ctl.act('deploy');
  for(const k of e.need(m,s))ctl.act('measure',k);
  ctl.act('sign');
  s.question.answers.forEach((a,j)=>ctl.act('judge',j*2+Number(a)));
  ctl.act('submit');
  assert.equal(s.recorded,true);
}

test('A delayed solo check rejects both the original repair and an abandoned walkthrough',()=>{
  let time=5000;
  const ctl=reliefController(e,null,()=>time);
  ctl.act('solo',0);
  solve(ctl);
  const original=ctl.state().log[0].first;
  time+=e.interval;
  ctl.act('guide',0);
  const guided=prepare(ctl);
  ctl.act('hint');
  assert.equal(ctl.state().v.reveal,true);
  ctl.act('board');
  ctl.act('solo',0);
  ctl.act('replace');
  const {m,s,log}=ctl.state();
  assert.equal(s.coach,false);
  assert.equal(e.wouldWork(m,guided.dial(guided.ref)),false);
  assert.equal(e.wouldWork(m,original.values),false);
  assert.equal(log[0].later,undefined);
  solve(ctl);
  assert.equal(log[0].later,time);
  assert.equal(log[0].solo,2);
});

test('When three repairs exhaust the available answers, protect delayed credit and explain the next round',()=>{
  let time=5000;
  const ctl=reliefController(e,null,()=>time);
  const i=11; // Three possible spare runs, repeated across twelve sites.
  ctl.act('solo',i);
  solve(ctl);
  ctl.act('solo',i);
  solve(ctl);
  time+=e.interval;
  ctl.act('guide',i);
  const guided=prepare(ctl);
  ctl.act('hint');
  ctl.act('board');
  ctl.act('solo',i);
  ctl.act('replace');
  const {m,log}=ctl.state();
  assert.equal(e.wouldWork(m,guided.dial(guided.ref)),false);
  assert.equal(e.wouldWork(m,log[i].last.values),false);
  assert.match(reliefView(ctl.state()),/delayed check/);
  solve(ctl);
  assert.equal(log[i].later,undefined);
  ctl.act('solo',i);
  solve(ctl);
  assert.equal(log[i].later,time);
});

test('Switching orders and restoring a save cannot turn the last guided plan into a solo answer',()=>{
  const p=reliefProgress(e);
  for(let i=0;i<e.count;i++)for(let n=0;n<e.variants;n++) {
    const site=e.prepare(i,n);
    const ctl=reliefController(e,p.encode(e.start(site,false,1000),{},false,site.sector),()=>2000);
    ctl.act('aid');
    const guided=prepare(ctl);
    ctl.act('hint');
    ctl.act('board');
    ctl.act('guide',(i+1)%e.count);
    ctl.act('replace');
    const saved=JSON.parse(JSON.stringify(ctl.snapshot()));
    // Recreate the original site's time-based selection on the new device.
    const seconds=2*e.variants+n-1-i*7%e.variants;
    const again=reliefController(e,saved,()=>1000*seconds);
    assert.equal(again.csv(),ctl.csv());
    again.act('solo',i);
    const {m,s,unfinished}=again.state();
    assert.equal(s.coach,false);
    assert.equal(unfinished[i][0],1);
    assert.equal(unfinished[i][1],n);
    assert.equal(e.wouldWork(m,guided.dial(guided.ref)),false,e.code(i)+' / '+n);
  }
});

test('Unaligned subnet requests report legal IPv4 boundaries instead of overflowing the final octet',()=>{
  for(const i of [30,34,115,119])for(let n=0;n<e.variants;n++) {
    const m=e.prepare(i,n),draft=m.ref.slice();
    const prefix=m.all.findIndex(f=>f.id==='len');
    const start=m.all.findIndex(f=>f.id==='start');
    const fixed=m.site.block.start;
    for(const addr of start<0?[fixed]:[0,31,64,127,192,255]) {
      if(start>=0)draft[start]=addr;
      for(let len=m.all[prefix].lo;len<=m.all[prefix].hi;len++) {
        draft[prefix]=len;
        const width=2**(32-len);
        if(addr%width===0)continue;
        assert.equal(m.check(draft),false);
        const t=m.tests.find(x=>x.title===(i<35?'Peering preflight':'Allocation register'));
        const read=m.read(draft,t.k);
        assert.equal(read.ok,false);
        const base=addr-addr%width;
        assert.ok(read.value.includes('.'+base+'–.'+(base+width-1)),read.value);
        assert.doesNotMatch(read.value,/\.(?:25[6-9]|2[6-9]\d|[3-9]\d\d)\b/);
      }
    }
  }
});

test('5 GHz bonding respects 80 MHz block boundaries even for rejected widths',()=>{
  const blocks={36:'36 + 40 + 44 + 48',44:'36 + 40 + 44 + 48',52:'52 + 56 + 60 + 64',
    149:'149 + 153 + 157 + 161',157:'149 + 153 + 157 + 161'};
  for(const i of [60,64])for(let n=0;n<e.variants;n++) {
    const m=e.prepare(i,n),draft=m.ref.slice();
    const k=m.tests.find(t=>t.title==='Bonded slices').k;
    const primary=m.all.findIndex(f=>f.id==='primary'),width=m.all.findIndex(f=>f.id==='width');
    for(const ch of m.all[primary].choices)for(const mhz of m.all[width].choices) {
      draft[primary]=ch;
      draft[width]=mhz;
      const reading=m.read(draft,k);
      const channels=mhz==='80'?blocks[ch]:mhz==='40'?ch+' + '+(+ch+4):ch;
      assert.ok(reading.value.includes(channels),reading.value);
      assert.equal(reading.ok,mhz===m.ref[width]);
      assert.equal(m.check(draft),ch===m.ref[primary]&&mhz===m.ref[width]);
    }
  }
});
