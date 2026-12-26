// Read-only exposure history for drawing another installation. Seeing a site
// in a review or a call never adds a field completion (or the reverse).
import { callUsing } from './calls.js';
import { DISPATCH_KEY, openDispatch } from './dispatch.js';
import { REVIEW_KEY, openReview, reviewResult } from './review.js';
import { settings } from './instruments.js';
import { FIELD_KEY,openFile } from './run.js';

export function otherSites(load,id,mode) {
  const visits=[];
  if (mode!=='review') {
    const review=openReview(load(REVIEW_KEY));
    for(const r of review.history) {
      const t=r.items.find(t=>t.field===id);
      if(!t) continue;
      const row=reviewResult(t);
      visits.push({n:t.n,at:r.at,config:row.ok?t.release:settings(row.job,'ref')});
    }
    const t=review.active?.items.find(t=>t.field===id);
    if(t)visits.push({n:t.n,active:true});
  }
  if (mode!=='dispatch') {
    const call=callUsing(id);
    const index=call.stations.findIndex(s=>s.field===id);
    const {last,active}=openDispatch(load(DISPATCH_KEY+call.id));
    const slot=last?.slots[index];
    if(slot)visits.push({n:slot.n,at:last.at,config:slot.config});
    if(active)visits.push({n:active.slots[index].n,active:true});
  }
  if(mode==='dispatch') {
    // The review and call drawers already consult completed field orders.
    const active=openFile(load(FIELD_KEY+id)).active;
    if(active)visits.push({n:active.n,active:true});
  }
  return visits;
}
