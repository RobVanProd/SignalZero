import { h } from './dom.js';
import { workshop,settingsPanel,instrumentButton } from './workshop.js';
import { buttons,grid,tag } from './field-instruments.js';
import { accessTest,configureBadges } from '../game/badges.js';
import { FACTORS,ROLES,SCOPES,certificates } from '../engine/badges.js';

function receiptGrid(e) {
  if(!e?.rows)return null;
  const status=r=>(r.status || 'No HTTP')+(r.logged?' ✓':'');
  return h('div',{class:'wp-decisions'},grid(['Desk','Rota','Rounds','Publish'],e.rows.map(row=>[
    row.who,...row.results.map((r,i)=>h('span',{class:r.logged && r.status===row.expect[i]?'pass':'miss'},status(r))),
  ])),h('p',{class:'fd-sub'},'✓ Accounting receipt recorded. A 403 means the service refused the requested permission.'));
}
export function identityLab(bench){
  const {eng,step}=bench.run,b=eng.s.badges,site=b.site;
  const check=step.id==='transfer' || step.id==='retire';
  const bundle=check || ['seal','names'].includes(step.id);
  const kit=check || ['kit','replace'].includes(step.id);
  const roles=check || ['positions','roles'].includes(step.id);
  const aaa=check || ['missing','audit','first'].includes(step.id);
  const editable=!['first','missing','positions','kit','seal'].includes(step.id);
  const names=certificates(eng);
  const fields=[
    ...(aaa?[
      ['auth','Authentication',[1812,1813,514],'UDP'],['acct','Accounting',[1812,1813,514],'UDP'],
    ]:[]),
    ...(roles?[
      ['staff',site.staff+' · Reception',Object.entries(ROLES)],['nurse',site.nurse+' · Ward',Object.entries(ROLES)],
    ]:[]),
    ...(kit?[
      ['revoked','Revoke badges for',Object.entries(SCOPES)],['closed','Close sessions for',Object.entries(SCOPES)],
      ['factors','Replacement sign-in',Object.entries(FACTORS)],
    ]:[]),
    ...(bundle?[['bundle','Certificate on SRV',Object.keys(names).map(id=>[id,id+' · '+names[id].name])]]:[]),
  ];
  const tests=[
    ...(bundle?[['chain','Check certificate']]:[]),
    ...(aaa?[['audit','Test sign-in']]:[]),
    ...(kit?[['revoke','Check both kits']]:[]),
    ...(roles?[['matrix','Test permissions']]:[]),
  ];
  return workshop(bench,{
    title:'Access desk',subtitle:'Clinic  /  '+site.name,cls:'pl badge-lab',
    message:editable?'Apply your changes before testing.':'Inspection only. Compare the installed settings with the plan.',
    paint(act){
      const read=key=>{
        const r=b.readings[key];
        return r?(r.changeSeq===eng.s.changeSeq?'':'Retest · ')+r.value:'Awaiting test';
      };
      const cert=id=>names[id];
      const domain=text=>h('span',{},text.split('.').map((word,i)=>i?['.',h('wbr'),word]:word));
      return [
        buttons(...tests.map(([key,text])=>instrumentButton(act,key,text))),
        grid(['Test','Latest reading'],tests.map(([key,text])=>[text,read(key)])),
        roles && receiptGrid(b.readings.matrix),
        tag('Installed on SRV  /  Revision '+eng.s.changeSeq),
        editable ? settingsPanel(b.config,fields,act):grid(['Setting','Value'],fields.map(([k,label,items])=>[
          label,items.find(item=>item[0]===b.config[k])?.[1] || b.config[k],
        ])),
        bundle && h('section',{class:'wp-block'},tag('Available certificates'),
          grid(['ID','Name','Issuer','Dates'],Object.keys(names).map(id=>[id,domain(cert(id).name),cert(id).issuer,cert(id).expired?'Expired':'Current'])),
          h('p',{class:'fd-sub'},'Clients trust District CA. The staging issuer belongs to a different environment.')),
        h('p',{class:'fd-sub'},'These trials use simulated managed clients. The permission test requests all six actions and writes accounting events to AUTH when available. No real credentials are used.'),
      ];
    },
    act(key,input){
      if(key==='apply')return configureBadges(eng,{...b.config,...input})?'Access policy updated. Repeat tests on this revision.':'The policy is unchanged.';
      const e=accessTest(eng,key);
      return {ok:e.ok,text:e.value};
    },
  });
}
