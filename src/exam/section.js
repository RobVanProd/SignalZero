// A short, ungraded check while reading. Only the ordinary practice pool
// and this page's vocabulary supply prompts. No exam form or learner record.
import { present } from './items.js';
import { rngOf } from './rng.js';

export function sectionPoints(obj, section) {
  return (section.on || []).map(point=>/^\d\.\d\./.test(point)?point:obj+'.'+point);
}

export function sectionCheck(bank,obj,section,seed,previous=null) {
  const rng=rngOf('manual',obj,section.id,seed);
  let pool=[];
  if(section.words) {
    pool=bank.decks.asks.filter(w=>w.page===obj).map(w=>bank.item(w.id,seed));
  } else {
    const points=sectionPoints(obj,section);
    const ids=[...new Set(points.flatMap(p=>bank.about(p)))];
    const choices=ids.filter(id=>!bank.isReserve(id) && bank.objectiveOf(id)===obj)
      .map(id=>bank.item(id)).filter(q=>q.kind==='one');
    // Prefer a prompt whose own explanation links back to this section.
    // For summaries spanning several sections, require a shared study point.
    const exact=choices.filter(q=>{
      const s=bank.sectionFor(q);
      return s?.obj===obj && s.id===section.id;
    });
    pool=exact.length?exact:choices;
  }
  if(!pool.length) return null;
  const choices=rng.shuffle(pool).sort((a,b)=>
    Number(a.id===previous)-Number(b.id===previous) || Number(!!a.show)-Number(!!b.show) || a.lv-b.lv);
  const item=choices[0];
  return {item,view:present(item,rng),more:pool.length>1};
}
