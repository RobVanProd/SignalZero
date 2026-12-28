// R36–R40. Address pools, split tunnels, jump hosts and command accounting.
import { fieldTools } from '../field.js';

export function remote(n) {
  const {pick,rotated,num,choose,meter,job,show,time,station}=fieldTools(n);
  const third=60+2*n, ip='10.91.'+third+'.', service=n%4*64;
  const desk=service+9, relay=service+48, camera=(service^64)+9;
  const pool=rotated(['Amber','Pearl','Jade','Indigo'],n);
  const ranges={ [pool[0]]:[`172.22.${third}.0`,27,'free'],[pool[1]]:[`172.22.${third+1}.0`,28,'free'],
    [pool[2]]:[`192.168.${n+1}.0`,24,'remote home'],[pool[3]]:[`172.24.${third}.0`,25,'ward LAN']};
  const count=17+n,auth=pick(['Gateway A','Gateway B','Gateway C']);
  const permitted=pick(['Jump 1','Jump 2','Jump 3'],2),from=540+n*15,until=from+45;
  const source=pick(['Reader','Auditor','Operator']), privileges={Reader:['status'],Auditor:['status','journal'],Operator:['status','journal','change']};
  const required={Reader:'inspect status only',Auditor:'read status and journal',Operator:'read status and journal and apply a change'}[source];
  const tunnel=(c,to)=>{
    const step=2**(32-c.mask);
    return c.net%step===0&&to>=c.net&&to<c.net+step;
  };
  const access=(c,jump,t,managed)=>managed&&t>=c.from&&t<c.to&&(c.jump===jump||c.jump==='All');
  const concentrators=['Gateway A','Gateway B','Gateway C'];
  const hosts=['Jump 1','Jump 2','Jump 3'];
  const session=c=>ranges[c.pool][2]==='free'&&2**(32-ranges[c.pool][1])-3>=count&&c.gateway===auth;
  const task=privileges[source];
  return station('Service annex','Outside maintenance',`Service window ${n+1} · NOC annex`,
    'The contractor’s hour','External support has one maintenance window. Prepare remote access, minimize the network it reaches and preserve the audit trail.',
    [`${count} concurrent VPN clients. Reserve the network, broadcast and one gateway address. Exclude ranges overlapping a home or ward LAN. Directory maps this team to ${auth}.`,
     `One private route for ${ip}${service}/26. Reach ${ip}${desk} and ${ip}${relay} over the VPN. Keep adjacent camera .${camera} outside. The untrusted camera network already has a local route of last resort.`,
     `Use a managed workstation through ${permitted} only. Allow ${time(from*60).slice(0,5)}–${time(until*60).slice(0,5)} UTC, including the start and excluding the end. The controller stores minutes after midnight.`,
     `The contractor must ${required}. Grant only those commands. Record every allowed and denied command centrally. The management channel is already protected.`],
    ['Contractor','VPN gateway','Jump host','Service desk'],
    [
    job('Connected twice','1.7 3.5 5.3','The remote team needs simultaneous access. Verify who can connect and whether replies take an unambiguous route.',
      'Remote-access VPN clients need unique addresses. A VPN pool overlapping another local route can send replies to the wrong interface. Check address capacity and address ownership separately.',
      'For each prefix subtract its length from 32 to find the host bits. Raise two to that power, then remove the three reserved addresses. Check the home and ward reservations before selecting a pool.',
      [choose('pool','Client lease pool',pool[0],n%2?pool[1]:pool[2],pool),choose('gateway','Concentrator',auth,pick(concentrators,1),concentrators)],
      [meter('Lease board','VPN register · parallel logins',`At least ${count} concurrent leases`,c=>{
        const cap=2**(32-ranges[c.pool][1])-3;
        return show(cap>=count,Object.keys(ranges).sort().map(k=>`${k} · ${ranges[k][0]}/${ranges[k][1]} · ${ranges[k][2]}`).join('\n')+`\n${c.pool} · ${cap} usable for clients`,
          'Large private address space is not automatically available. Another network may own the same addresses.');
      }),meter('Join the gateway','Managed test client · establish and return','Team gateway accepts an unambiguous return path',c=>
        show(c.gateway===auth&&ranges[c.pool][2]==='free',`${c.gateway} · ${c.gateway===auth?'team assigned':'no team mapping'}\nPool ${c.pool} · ${ranges[c.pool][2]}`,
          'An accepted connection can still have ambiguous routing. Look at the pool alongside the concentrator.'))]),
    job('A tunnel too wide','2.1 3.5 4.3 5.3','Support needs the desk and relay inside the tunnel. The camera beside them must stay local.',
      'A split tunnel uses routes to select which packets enter the tunnel. Here the single explicit destination prefix is preferred over a local default. Shorter prefixes cover a wider range.',
      'For a /26 the network begins on a multiple of 64. Trace an address close to the top of the block as well as the bottom. Check both boundaries for unwanted coverage.',
      [num('net','Tunnel destination start',service,service&128,0,255,'last octet'),num('mask','Tunnel prefix',26,n%2?25:24,24,30,'bits')],
      [meter('Remote probes','Route lookup · both services',`Both .${desk} and .${relay} use the tunnel`,c=>
        show(tunnel(c,desk)&&tunnel(c,relay),[desk,relay].map(t=>`${ip}${t} → ${tunnel(c,t)?'VPN':'local default'}`).join('\n')+
          (c.net%(2**(32-c.mask))?'\nRoute rejected · not aligned':''),
          'One responding desk cannot establish reachability for the entire assigned network.')),
       meter('Local camera','Route lookup · neighboring networks','No address outside the approved /26 uses the tunnel',c=>{
         const extra=Array.from({length:256},(_,x)=>x).filter(x=>tunnel(c,x)&&(x<service||x>=service+64));
         return show(!extra.length,`${ip}${camera} → ${tunnel(c,camera)?'VPN':'local default'}\n${extra.length} addresses outside contract enter tunnel`,
           'Use both the allowed services and an excluded destination to verify a split tunnel.');
       })]),
    job('Forty-five minutes','3.5 4.1 4.3','A third party needs a bounded session through an approved intermediate machine.',
      'A jump host concentrates management access on an audited path. Restricting its identity and the maintenance window removes two ways an approved account might be used outside its scope.',
      'Convert each time to minutes by multiplying the hour by 60 and adding the minutes. Try the approved path at both edges and an unapproved path in the middle.',
      [choose('jump','Accepted source',permitted,n%3===1?permitted:'All',[...hosts,'All','None']),num('from','Start after midnight',from,n%3===2?from:from-30,0,1439,'min'),num('to','End after midnight',until,n%3===2?until:n%2?until+15:until-10,1,1440,'min')],
      [meter('Boundary replay','Managed client · four timestamps','Only the two inside samples are admitted',c=>{
        const ts=[from-1,from,until-1,until],ok=ts.map(t=>access(c,permitted,t,true));
        return show(!ok[0]&&ok[1]&&ok[2]&&!ok[3],ts.map((t,j)=>`${time(t*60)} · ${ok[j]?'accepted':'denied'}`).join('\n'),
          'The first instant is inside the window. The closing time must already be outside.');
      }),meter('Source replay','Policy clone · inspect jump hosts',`Only a managed client through ${permitted} passes`,c=>{
        const t=from+23;
        return show(hosts.every(h=>access(c,h,t,true)===(h===permitted)),hosts.map(h=>h+' · '+(access(c,h,t,true)?'accepted':'denied')).join('\n')+'\nUnmanaged · denied',
          'The posture check is in place. Restrict the management source too.');
      })]),
    job('A receipt for each action','1.4 3.2 3.5 4.1','The support desk has a session recording. The central command log still cannot account for every operation.',
      'Authentication identifies the user. Authorization decides which operations are permitted. Accounting creates a record of what happened. A login record alone cannot answer which commands ran.',
      'Use the role matrix to find the smallest set that performs the assignment. Send both successful and denied command decisions to the accounting collector, then run the full remote path.',
      [choose('role','Command role',source,n%4===1?source:pick(['Reader','Auditor','Operator'],1),Object.keys(privileges)),
       choose('log','Central accounting','All commands',pick(['Login only','Allowed only']),['Login only','Allowed only','All commands'])],
      [meter('Authorization matrix','Policy engine · compare effective operations','Grant exactly the contracted operations',c=>
        show(task.every(k=>privileges[c.role].includes(k))&&task.length===privileges[c.role].length,
          Object.keys(privileges).map(r=>`${r} · ${privileges[r].join(', ')}`).join('\n')+`\nAssigned · ${c.role}`,
          'An extra privileged operation violates the assignment even if the contractor never uses it.')),
       meter('End-to-end journal','Remote session · inspect four synthetic decisions','Central log has all four decisions including denials',c=>{
         const active=session(c)&&tunnel(c,desk)&&tunnel(c,relay)&&access(c,permitted,from,true);
         const lines=active?['status','journal','change','admin'].filter(k=>c.log==='All commands'||(c.log==='Allowed only'&&privileges[c.role].includes(k))):[];
         return show(lines.length===4,active?`${lines.length}/4 logged\n`+lines.map(k=>k+' · '+(privileges[c.role].includes(k)?'allowed':'denied')).join('\n'):'No session through the assigned path',
           'A denied administrative operation is deliberately included. Its refusal belongs in the accounting record too.');
       })])
    ]);
}
