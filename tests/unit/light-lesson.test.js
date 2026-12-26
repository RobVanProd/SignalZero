import assert from 'node:assert/strict';
import { LIGHT_LESSON as lab, lightProof, measureLight } from '../../src/content/light-lesson.js';
import { changePlant,plantTest } from '../../src/game/plant.js';
import { TRANSIT } from '../../src/content/network-bench.js';
import { fmtMask } from '../../src/engine/ipv4.js';
import { cli,config,page,casesAtSites,instructions } from '../workshop.mjs';

const meter=r=>plantTest(r.eng,'meter');
const trace=r=>plantTest(r.eng,'trace');
const assign=(r,key,value)=>assert.equal(changePlant(r.eng,key,value),true);
const brief=r=>['R1','R2'].forEach(id=>cli(r,id,'sh ip int br'));
const check=r=>{meter(r);brief(r);page(r);};

instructions(lab,{
  before(r,id){
    if(id==='calculate'){
      for(const [a,b] of [[-9.9,-28.9],[-3.1,9.1],[null,9.1],[-9.9,null]]){
        assert.equal(measureLight(r.eng,a,b).ok,false);
        assert.equal(r.isDone(),false);
      }
      assert.equal(measureLight(r.eng,-9.9,9.1).ok,true);
    }
    if(id==='normal'){
      assert.ok(meter(r).ok);
      assign(r,'rack','SX');
      assert.equal(meter(r).ok,false);
      assert.equal(r.eng.linkStatus('transit').up,false);
      assign(r,'rack','LX');
      assert.ok(meter(r).ok);
    }
    if(id==='black')assert.equal(meter(r).ok,false);
    if(id==='marginal'){
      assign(r,'crossed');
      assert.equal(r.eng.linkStatus('transit').up,true);
      assert.match(meter(r).value,/2.1 dB/);
    }
    if(id==='locate'){
      assert.match(trace(r).value,/7.5 dB/);
      assert.equal(changePlant(r.eng,'clean',2440),false);
      assign(r,'clean',30);
      assert.ok(trace(r).ok);
      assert.ok(meter(r).ok);
    }
    if(id==='single'){meter(r);brief(r);}
    if(id==='complement'){
      assign(r,'rack','D');
      check(r);
    }
  },
});

casesAtSites(lab,(r,fault)=>{
  check(r);
  assert.equal(r.isDone(),false);
  const proof=lightProof(r.ctx());
  if(fault==='dust')assert.deepEqual(proof.map(t=>t.state),['fail','pass','pass','pass']);
  if(fault==='return-route')assert.deepEqual(proof.map(t=>t.state),['pass','pass','pass','fail']);
  if(fault==='disabled')assert.deepEqual(proof.map(t=>t.state),['pass','fail','fail','fail']);
  switch(fault) {
    case 'reach':assign(r,'rack','LX');break;
    case 'remote':assign(r,'carrier','LX');break;
    case 'cross':assign(r,'crossed');break;
    case 'dust':trace(r);assign(r,'clean',30);break;
    case 'wrong-end':case 'strands':assign(r,'rack','U');break;
    case 'disabled':config(r,'R1','int g0/1','no shut');break;
    case 'return-route':config(r,'R2','ip route '+r.v.lan.net+' '+fmtMask(r.v.lan.len)+' '+TRANSIT[r.variant].r1);break;
    default:throw Error('unknown repair '+fault);
  }
  assert.equal(r.isDone(),false);
  assert.ok(lightProof(r.ctx()).every(t=>t.state==='stale'));
  check(r);
});
