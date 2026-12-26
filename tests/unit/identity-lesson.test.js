import assert from 'node:assert/strict';
import { IDENTITY_LESSON as lab,identityProof } from '../../src/content/identity-lesson.js';
import { accessTest,configureBadges } from '../../src/game/badges.js';
import { badgeChecks } from '../../src/engine/badges.js';
import { cli,casesAtSites,instructions } from '../workshop.mjs';

const set=(r,settings)=>configureBadges(r.eng,{...r.eng.s.badges.config,...settings});
const act=(r,key)=>accessTest(r.eng,key);
const visit=(r,who,path,insecure=false)=>cli(r,who,'curl -4 -i '+(insecure?'-k ':'')+'https://'+r.eng.s.badges.site.name+path);
const journal=r=>cli(r,'AUTH','journalctl -u freeradius');
const verify=r=>{
  const {staff,nurse}=r.eng.s.badges.site;
  act(r,'chain');act(r,'revoke');act(r,'matrix');
  visit(r,staff,'/rota');visit(r,staff,'/rounds');visit(r,nurse,'/rounds');journal(r);
};
const clean={auth:1812,acct:1813,staff:'front',nurse:'ward',revoked:'previous',closed:'previous',factors:'badge',bundle:'E'};

instructions(lab,{
  before(r,id){
    if(id==='audit'){set(r,{acct:1813});assert.ok(act(r,'audit').ok);}
    if(id==='positions')assert.equal(act(r,'matrix').ok,false);
    if(id==='roles'){set(r,{staff:'front',nurse:'ward'});assert.ok(act(r,'matrix').ok);}
    if(id==='kit')assert.equal(act(r,'revoke').ok,false);
    if(id==='replace'){
      set(r,{revoked:'previous',closed:'previous',factors:'cards'});
      assert.equal(act(r,'revoke').ok,false);
      set(r,{factors:'badge'});assert.ok(act(r,'revoke').ok);
    }
    if(id==='seal')assert.equal(act(r,'chain').ok,false);
    if(id==='names'){set(r,{bundle:'D'});assert.ok(act(r,'chain').ok);}
    if(id==='retire'){set(r,clean);verify(r);}
  }
});

casesAtSites(lab,(r,fault)=>{
  const state=badgeChecks(r.eng);
  assert.equal(state.ok,false);
  const {staff,nurse}=r.eng.s.badges.site;
  verify(r);
  assert.equal(r.isDone(),false);
  if(fault==='silent'){
    const h=r.ctx().events.findLast(e=>e.type==='http' && e.host===staff && e.url.endsWith('/rota'));
    assert.equal(h.status,200);
    assert.equal(h.access.logged,false);
    assert.equal(r.eng.s.devices.AUTH.journal.length,0);
  }
  if(fault==='open'){
    assert.ok(act(r,'matrix').ok);
    assert.equal(act(r,'revoke').ok,false);
  }
  if(fault==='lead'){
    const nurseRow=act(r,'matrix').rows.find(row=>row.who===nurse);
    assert.equal(nurseRow.results[2].status,200);
    assert.equal(nurseRow.expect[2],403);
  }
  set(r,clean);
  assert.ok(identityProof(r.ctx()).every(x=>['pending','stale'].includes(x.state)));
  verify(r);
  assert.ok(r.isDone());
  visit(r,staff,'/rota',true);
  journal(r);
  assert.equal(r.isDone(),false);
  visit(r,staff,'/rota');
  assert.equal(r.isDone(),false);
  assert.match(journal(r),/Reception · revision/);
  assert.ok(r.isDone());
  set(r,{staff:'lead'});
  verify(r);
  assert.equal(r.isDone(),false);
  set(r,{staff:'front',factors:'key',bundle:'D'});
  verify(r);
});
