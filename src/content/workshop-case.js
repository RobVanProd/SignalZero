// Independent orders use a changed site and hide the cause until the
// learner submits a diagnosis. A reveal is recorded as assisted practice.
import { fresh, rotateCase, reading } from './lesson-prompts.js';
import { healthUrl } from './service-bench.js';
import { parseIp } from '../engine/ipv4.js';

export function assignment(failures,write,sites=['C','D']) {
  const cases=Object.fromEntries(Object.entries(failures).map(([id,row])=>[id,row[0]]));
  const makeTransfer=(site,fault)=>{
    const {q,reveal,explain,...details}=write(site,fault);
    return { id:'transfer',kind:'task',diagram:'docs',support:'independent',fresh:fresh(site,'transfer'),
      ...details,explain:{q:explain},reveal:{[fault]:reveal},
      check:{q,options:Object.entries(failures).map(([cause,[text,why]])=>({text,why,fault:cause}))} };
  };
  return {cases,faults:Object.keys(cases),draw:rotateCase(sites,cases),makeTransfer};
}

export const passed=proof=>c=>proof(c).every(x=>x.state==='pass');
export const current=(c,type,match=()=>true)=>c.events.findLast(e=>e.type===type && e.changeSeq===c.eng.s.changeSeq && match(e));
export const webRead=(c,host='PC-A')=>reading(c,'Clinic page · HTTP 200',host,'http',
  e=>e.url===healthUrl(c.v) && e.family!==6,
  e=>e.status===200 && e.ip===parseIp(c.v.SRV) && !e.insecure,
  'Check the name, the address and the return path to this client.');
export const webCommand=(v,dev='PC-A')=>({ dev,text:'curl -4 -i '+healthUrl(v),
  words:[['curl','Fetch the named page from '+dev+'.'],['-4','Use IPv4.'],['-i','Include the response headers. Look for HTTP 200.']] });
export const webTarget=(v,host='PC-A')=>'Fetch '+healthUrl(v)+' from '+host+'.';
