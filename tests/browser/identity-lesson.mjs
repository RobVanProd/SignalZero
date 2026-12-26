import assert from 'node:assert/strict';
import { IDENTITY_LESSON as lab } from '../../src/content/identity-lesson.js';
import { clinicRoles } from '../../src/content/identity-bench.js';
import { runLessons,typed } from './service-lessons.mjs';
import { drawer,phone } from './workshop.mjs';

const tool=(p,updates,...actions)=>drawer(p,'identity',async(c,act)=>{
  if(updates){
    for(const [key,value] of Object.entries(updates))await c.locator('#wp-'+key).selectOption(value);
    await act('apply');
  }
  for(const key of actions)await act(key);
  if(updates && actions.includes('matrix'))assert.match(await c.locator('.wp-note').innerText(),/6 \/ 6/);
});
const kit={revoked:'previous',closed:'previous',factors:'badge'};
const permissions={staff:'front',nurse:'ward'};
const prepare=async(p,s)=>{
  if(s.id==='audit')await tool(p,{acct:'1813'},'audit');
  if(s.id==='roles')await tool(p,permissions,'matrix');
  if(s.id==='seal')await tool(p,null,'chain');
  if(s.id==='names')await tool(p,{bundle:'D'},'chain');
  if(s.id==='kit')await phone(p);
};
async function solve(p,l,s){
  if(s.id==='positions')return tool(p,null,'matrix');
  if(s.id==='kit')return tool(p,null,'revoke');
  if(s.id==='replace')return tool(p,kit,'revoke');
  const {staff,nurse,name}=clinicRoles(s.fresh.variant);
  await tool(p,{...kit,...permissions,auth:'1812',acct:'1813',bundle:'E'},'chain','revoke','matrix');
  const cmd='curl -4 -i https://'+name;
  await typed(p,staff,cmd+'/rota',cmd+'/rounds');
  await typed(p,nurse,cmd+'/rounds');
  await typed(p,'AUTH','journalctl -u freeradius');
}
export async function identityLesson(p,url){
  await runLessons(p,url,[lab],solve,undefined,prepare);
  console.log('PASS RADIUS receipt, least privilege, kit retirement, factor types and HTTPS service identity');
}
