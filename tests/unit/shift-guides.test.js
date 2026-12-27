// Follow the player-facing instructions on the campaign engine, without executing mission reference repairs for the incident under test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict } from '../../src/content/district.js';
import { MISSIONS, buildMissionStart } from '../../src/content/missions.js';
import { Campaign } from '../../src/game/campaign.js';
import { Coach } from '../../src/game/coach.js';
import { COACH } from '../../src/content/coach.js';
import { execute, createSession, saveFile } from '../../src/cli/index.js';

function walkShift({buildMissionStart,Engine,buildDistrict,MISSIONS,createSession,execute,saveFile,Campaign,Coach,COACH},opts={}) {
  const finished=[];
  for(let id=5;id<=10;id++){
    if(opts.only&&opts.only!==id)continue;
    const index=id-1,mission=MISSIONS[index],eng=buildMissionStart(buildDistrict,Engine,index);
    const camp=new Campaign(eng,{index,phase:'main',okSince:null,startT:eng.s.t,startChange:eng.s.changeSeq,startEvent:eng.s.eventSeq,hints:{},results:[],done:false});
    const sessions={},notes=[],seen=[],warnings=[],records=[];
    const app={eng,campaign:camp,mode:'campaign',settings:{coach:true},progress:{},touch:false,saveProgress(){},telemetry:{log(event,info){if(event==='coach-step')seen.push(info.step);}},sound:{ok(){}},hud:{say(what){notes.push(what);},coachPulse(){}}};
    const coach=new Coach(app);
    coach.reset(mission);
    const update=source=>{camp.evaluate(source);coach.update();};
    const wait=sec=>{eng.advance(sec);camp.tick();update('tick');};
    update('action');
    for(let attempts=0;attempts<42&&camp.st.phase==='main';attempts++){
      const step=coach.current();
      if(!step?.cmd){warnings.push('No command '+step?.id);break;}
      const {dev,text}=step.cmd;
      const sess=sessions[dev]??=createSession(eng,dev);
      camp.markBefore();
      const r=execute(eng,sess,text);
      const out=r.lines.map(l=>typeof l==='string'?l:l.text).join('\n');
      const event=eng.s.events.at(-1);
      if(event?.unknown||event?.unsimulated||/^% (?:Invalid|Incomplete|Unknown|Unrecognized|Ambiguous)|command not found|not recognized as/i.test(out))warnings.push(step.id+' '+text+' '+out.slice(0,160));
      if(step.id==='scope'){
        const path='/etc/dhcp/dhcpd.conf';
        const before=eng.s.devices['CORE-SRV'].files[path];
        const file=before.replace('10.42.40.0 netmask 255.255.255.224','10.42.40.128 netmask 255.255.255.192')
          .replace('range 10.42.40.10 10.42.40.30','range 10.42.40.140 10.42.40.190')
          .replace('option routers 10.42.40.1;','option routers 10.42.40.129;');
        saveFile(eng,dev,path,file);
      }
      update('command');
      if(camp.st.phase==='main')wait(1);
      if(camp.st.phase==='main'&&coach.current()===step)wait(36);
      records.push({step:step.id,text,dev,report:out.slice(0,230),phase:camp.st.phase,next:coach.current()?.id});
      if(coach.current()===step&&camp.st.phase==='main'){warnings.push('No progress after '+step.id);break;}
    }
    // Recovery resets okSince. Capture the player proof that armed it first.
    const proof=camp.evidenceStatus();
    if(camp.st.phase==='armed'){
      wait(80);
      if(camp.st.phase==='after')wait(90);
    }
    const expected=COACH[mission.id].map(s=>s.id);
    const missing=expected.slice(0,-1).filter(k=>!seen.includes(k));
    finished.push({id,phase:camp.st.phase,expected:expected.length,notes:notes.length,seen:seen.length,missing,warnings,records,ok:mission.goals.map(g=>!!g.check(eng)),proof});
  }
  return finished;
}

test('M05 to M10 · follow every coach instruction in order through fresh evidence and scripted disruptions', () => {
  const data = walkShift({ buildMissionStart, Engine, buildDistrict, MISSIONS, createSession, execute, saveFile, Campaign, Coach, COACH });
  assert.equal(data.length, 6);
  for (const r of data) {
    const label = 'M' + r.id;
    assert.deepEqual(r.warnings, [], label + ' rejected a command');
    assert.deepEqual(r.missing, [], label + ' skipped a step');
    assert.equal(r.records.length, r.expected, label + ' actions');
    assert.equal(r.notes, r.expected - 1, label + ' explanations before proof');
    assert.equal(r.phase, 'complete', label + ' did not survive the full incident');
    assert.ok(r.ok.every(Boolean), label + ' service still down');
    assert.ok(r.proof.every(p => p.ok), label + ' missing fresh proof');
  }
});
