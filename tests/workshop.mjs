// Rehearse a real bench, including controls that produce readings
// independently from the text terminal.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LessonRun } from '../src/game/lesson.js';
import { LESSONS } from '../src/content/lessons.js';
import { webCommand } from '../src/content/workshop-case.js';

export const cli=(r,dev,...commands)=>{
  let out='';
  for(const text of commands.flatMap(c=>c.startsWith('copy run')?[c,'']:[c])){ // Enter answers the question for the file name
    out=r.run(dev,text).lines.map(l=>typeof l==='string'?l:l.text).join('\n');
    assert.doesNotMatch(out,/Invalid input|ambiguous command|unknown command|incomplete command|Invalid interface|% Unrecognized/i,dev+' / '+text);
  }
  return out;
};
export const config=(r,dev,...lines)=>cli(r,dev,'enable','conf t',...lines,'end');
export const page=(r,id='PC-A')=>cli(r,id,webCommand(r.v,id).text);
export const done=r=>assert.ok(r.isDone(),r.step.id+' / '+JSON.stringify(r.step.proof?.(r.ctx()) || r.ctx().events.slice(-2)));
export const reload=r=>new LessonRun(r.lesson,{resume:JSON.parse(JSON.stringify(r.save({dev:'R1'})))});

export function instructions(lesson,{before=()=>{},after=()=>{},inspect=()=>{}}) {
  test(lesson.id+' · walk the lesson using its own guided commands and practice gear',()=>{
    assert.equal(LESSONS[Number(lesson.id.slice(1))-1],lesson);
    let r=new LessonRun(lesson);
    for(const s of lesson.steps.slice(0,-1)){
      assert.equal(r.step.id,s.id);
      if(s.predict)r.predict(1);
      if(s.kind==='task')assert.equal(r.isDone(),false,s.id);
      before(r,s.id);
      for(const {dev,text,words} of s.commands || []){
        assert.ok(words.length);
        const output=cli(r,dev,text);
        inspect(r,s.id,text,output);
      }
      after(r,s.id);
      done(r);
      r=reload(r);
      done(r);
      r.next();
    }
  });
}

export function casesAtSites(lesson,visit,sites=['C','D']){
  for(const [i,site] of sites.entries())for(const fault of lesson.faults){
    test(lesson.id+' · '+site+' · '+fault,()=>{
      const r=new LessonRun(lesson,{startAt:'transfer',seed:i*lesson.faults.length,transferFault:fault});
      assert.equal(r.variant,site);
      assert.ok(r.step.reveal[fault]?.length>40);
      assert.equal(r.isDone(),false);
      visit(r,fault);
      done(r);
      done(reload(r));
      r.reset();
      assert.equal(r.isDone(),false);
    });
  }
}
