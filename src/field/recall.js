// Connect two independent records by exact syllabus point. A multi-topic
// miss tells us a question was hard, not which of its parts was misunderstood.
import { FIELD_MISSIONS } from './index.js';
import { rngOf } from '../exam/rng.js';
import { recentPreview } from '../game/exam.js';

const intersection=(points,m)=>points.filter(p=>m.applied.includes(p));

// Prefer an exercise that covers several of the missed questions. Each
// later suggestion must address a question the others did not touch.
export function relatedOrders(items,limit=3) {
  let pending=items.map(it=>it?.points || it?.on || []).filter(points=>points.length);
  const out=[];
  while(pending.length && out.length<limit) {
    const options=FIELD_MISSIONS.map(m=>{
      const hits=pending.map(points=>intersection(points,m)).filter(row=>row.length);
      return {m,hits:hits.length,points:[...new Set(hits.flat())]};
    }).filter(r=>r.hits);
    options.sort((a,b)=>b.hits-a.hits || b.points.length-a.points.length || a.m.applied.length-b.m.applied.length);
    if(!options.length) break;
    const best=options[0];
    out.push(best);
    pending=pending.filter(points=>!intersection(points,best.m).length);
  }
  return out;
}

// A short recall round uses only normal practice prompts. Prefer overdue
// misses, then unseen prompts, and different aspects of the work order.
// Answers are recorded by the existing course session, never by the job.
export function recallRound(m,bank,st,now) {
  const pool=[];
  for(const id of bank.practice()) {
    const all=bank.pointsOf(id), points=intersection(all,m);
    if(!points.length)continue;
    const seen=st.items[id];
    const priority=recentPreview(st,id,now)?4:!seen?1:seen.due<=now?(seen.box===0?0:2):3;
    pool.push({id,points,priority,last:seen?.last||0,other:all.length-points.length});
  }
  const choices=rngOf('field',m.id,now).shuffle(pool);
  const used=new Set(), result=[];
  while(result.length<3 && choices.length) {
    const available=r=>r.points.filter(p=>!used.has(p)).length;
    choices.sort((a,b)=>a.priority-b.priority || available(b)-available(a) || a.other-b.other ||
      a.last-b.last || bank.level(a.id)-bank.level(b.id));
    const pick=choices.shift();
    for(const p of pick.points)used.add(p);
    result.push(pick.id);
  }
  return result;
}
