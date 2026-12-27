// R46–R50. Time alignment, restore chains, application readiness and fencing.
import { fieldTools } from '../field.js';
import { PLACE } from '../../brand/halden.js';

export function recovery(n) {
  const {pick,rotated,num,choose,meter,job,show,time,station}=fieldTools(n);
  const outage=5*3600+60*(5+n), off=(n%2?1:-1)*(45+5*n), drift=(n%3?1:-1)*(15+8*n);
  const rpo=pick([120,180,240]), base=780+n*100, radius=2+n%3;
  const snaps=rotated(['A','B','C'],n*2+1), last=base+radius;
  const source={
    [snaps[0]]:{age:60*(radius+1),ok:true,tip:base,limit:radius},
    [snaps[1]]:{age:60,ok:false,tip:last,limit:0},
    [snaps[2]]:{age:60*(radius+4),ok:true,tip:base-3,limit:1}
  };
  const restore=c=>{
    const s=source[c.image],count=Math.min(s.limit,c.logs);
    return {good:s.ok&&c.logs<=s.limit,age:s.age-60*count,tip:s.tip+count,next:s.limit};
  };
  const warm=50+n*3, probe=20+(n%4)*5, limit=warm+probe+60;
  const plan=pick(['Pool 2','Pool 3','Pool 4']), pair=pick(['Pool 2','Pool 3','Pool 4'],1);
  const firstReply=c=>Math.max(warm+probe,c.wait)+10;
  const dates=c=>{
    const set=restore(c);
    return set.good&&set.tip===last&&set.age<=rpo;
  };
  const approved=c=>c.pool===plan && c.path==='Ready';
  const sequence=['Fence → promote → publish','Promote → fence → publish','Fence → publish → promote','Publish → promote → fence'];
  const mark=pick([15,18,21,24,28])+n;
  return station(PLACE.org,'The first train',`Control room · exercise ${n+1}`,
    'The departure board','A regional failure freezes the morning departure list. Reconstruct the event, restore its last committed row and prove a safe cutover before the room opens.',
    [`Reference clock UTC. Alarm ${time(outage)}. Correct both recorded clocks using the simultaneous test pulse. The final confirmed row is ${last}.`,
     `Each log segment contains one minute and advances one row. Replay only a continuous verified chain. Recovery point objective (RPO) ≤${rpo} s. All confirmed rows must survive.`,
     `Standby ${plan} has the replica. Warm-up ${warm} s and a ${probe} s readiness interval run in sequence. DNS caches expire in parallel. Allow 10 s after both. Recovery time objective (RTO) ≤${limit} s. Keep TTL ≥30 s.`,
     `Signed rollback revision ${mark}. Fence the previous writer before promoting a single standby. Publish only after promotion. Test the rollback on an isolated clone.`],
    ['Clock source','Journal',plan,'Board'],
    [
    job('Which event happened first?','3.1 3.2 3.4 5.1','Two event logs put the outage in doubt. Check the order of events and the actual UTC times against the reference pulse.',
      'A timestamp without a common reference can reverse the apparent order of events. Compare each device clock against the same known pulse. Apply a correction to the historical copy, keeping the original evidence intact.',
      'If a clock reads 30 seconds later than a reference pulse, add −30 seconds when analyzing that log. Compare the corrected events after aligning both sources.',
      [num('edge','Edge correction',-off,n%3===1?-off+15:0,-180,180,'s'),num('replica','Replica correction',-drift,n%3===1?-drift+15:n%2?0:-drift,-180,180,'s')],
      [meter('Pulse pair','Time service · simultaneous pulse','Both corrected pulses agree with UTC exactly',c=>{
        const t=outage-90;
        return show(c.edge===-off&&c.replica===-drift,`Reference ${time(t)}\nEdge ${time(t+off)} → ${time(t+off+c.edge)}\nReplica ${time(t+drift)} → ${time(t+drift+c.replica)}`,
          'Adjust copied timestamps by the difference between reference and device. The original log stays available.');
      }),meter('Event timeline','Collector · normalized log copy','Replica stop followed by the edge alarm 12 seconds later',c=>{
        const r=outage-12+drift+c.replica,e=outage+off+c.edge;
        return show(e-r===12,`Replication paused ${time(r)} UTC\nEdge alarm ${time(e)} UTC\nAlarm minus pause · ${e-r} s`,
          'Two clocks can agree with each other and still both be wrong against the reference. Keep the UTC pulse as a control.');
      })]),
    job('A gap in the journal','3.1 3.3 4.1 5.1','The newest snapshot is present. The restore log shows its integrity check failed.',
      'RPO limits how much recent data can be missing. A recent file is useful only if it is verified and the required log chain is intact. A stricter signed transaction target can rule out an otherwise acceptable RPO.',
      `Subtract the image’s row from ${last}. Compare that result with the consecutive log count. Each applied segment advances the recovery point by 60 seconds.`,
      [choose('image','Restore image',snaps[0],n%2?snaps[1]:snaps[2],['A','B','C']),num('logs','Segments to replay',radius,0,0,9)],
      [meter('Restore catalog','Backup system · select a viable chain',`Verified source and consecutive log segments only`,c=>{
        const s=restore(c);
        return show(s.good,['A','B','C'].map(id=>{const v=source[id];return `${id} · ${time(outage-v.age)} · row ${v.tip} · ${v.ok?'verified':'invalid'} · ${v.limit} logs`;}).join('\n')+`\n${s.good?'Chain available':'Source refused or segment missing'}`,
          'Skip damaged copies. Replaying past a missing log leaves an unverifiable restore.');
      }),meter('Read last row','Restore copy · compare with dispatcher receipt',`Row ${last} and no more than ${rpo} s lost`,c=>{
        const s=restore(c);
        return show(dates(c),s.good?`Restored ${time(outage-s.age)} · row ${s.tip}\nOutage ${time(outage)} · gap ${s.age} s`:'No verified restore to inspect',
          'Measure from the final recovered data time to the incident. That interval excludes the time spent recovering.');
      })]),
    job('The false green light','1.2 1.3 3.3 3.4 5.4','A port opens instantly on a cold standby. Verify how long a client with a cached address waits for a real answer.',
      'A listening socket proves a process is accepting connections. A readiness request can also verify dependencies. The restore and cached DNS wait run in parallel, so the slower branch determines recovery time.',
      `Target the pool holding the replica. Select the check that waits for application readiness. Compare the longer of warm-up plus check time and cache time with the first-reply deadline, allowing the last 10 seconds.`,
      [choose('pool','Standby target',plan,n%3===1?plan:n%2?pair:plan,['Pool 2','Pool 3','Pool 4']),choose('path','Health check','Ready',n%3===1?'Ready':'TCP',['TCP','Ready']),num('wait','Planned DNS TTL',60,limit+40,1,600,'s')],
      [meter('Cold start','Proxy · run both probes','Route only after replica readiness on the intended pool',c=>
        show(approved(c),`TCP accepts at +2 s\n${c.pool} /ready · ${c.pool===plan?'200 at +'+(warm+probe)+' s':'503 · no copy'}\nSelected ${c.path}`,
          'An open socket can produce a false positive. Only the readiness endpoint tests the service dependency.')),
       meter('Release drill','Cached client · time first usable reply',`RTO ≤${limit} s · TTL ≥30 s`,c=>{
        const reply=firstReply(c);
        return show(approved(c)&&c.wait>=30&&reply<=limit,
          `Ready path ${warm} + ${probe} s · cached path ${c.wait} s\n${approved(c)?'First accepted reply +'+reply+' s':'Readiness not established'}`,
          'This drill starts with the replica staged. The two waits overlap. A small TTL may meet RTO but breach the specified minimum.');
       })]),
    job('Only one writer','3.1 3.3 4.1 5.1','The former owner can still take writes while promotion is pending. The public must never see two active owners.',
      'Fencing prevents the previous writer from accepting new transactions. Promotion grants write authority. Publishing exposes the new owner to clients. The order also needs a tested way to return to the last signed configuration.',
      `Read the authority log between each action. Preserve the signed revision for rollback. On the rehearsal copy test the last confirmed row against the new owner after takeover.`,
      [choose('steps','Cutover sequence',sequence[0],n%4===1?sequence[0]:sequence[1+n%3],sequence),num('rollback','Rollback revision',mark,n%4===2?mark:mark+1,1,99)],
      [meter('Writer audit','Isolated drill · track authority and publication','No dual writer or premature publication',c=>{
        let old=true,next=false,safe=true;
        const report=c.steps.split(' → ').map(token=>{
          switch(token.toLowerCase()){
            case 'fence':old=false;break;
            case 'promote':next=true;break;
            case 'publish':if(!next||old)safe=false;break;
          }
          if(old&&next)safe=false;
          return token+' · '+Number(Number(old)+Number(next))+' active'+(safe?'':' · unsafe');
        });
        return show(safe&&!old&&next,report.join('\n'),'A short write pause is allowed. Two authorities or publishing an unready target are unsafe even when the final state looks right.');
      }),meter('Return a copy','Rehearse rollback and read the public board',`Signed revision ${mark} restores · row ${last} remains available`,c=>{
        const r=restore(c), service=dates(c)&&approved(c)&&firstReply(c)<=limit;
        return show(c.rollback===mark&&service,`Revision ${c.rollback} · ${c.rollback===mark?'accepted':'unsigned'}\nClone check · ${service?'board row '+r.tip:'restored service unavailable'}`,
          'A configuration rollback and a data restore are different operations. Verify the restored data independently.');
      })])
    ]);
}
