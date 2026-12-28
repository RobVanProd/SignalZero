// R41–R45. Out-of-band access, byte counters, shaping and WAN failover.
import { fieldTools } from '../field.js';

export function dispatch(n) {
  const {pick,rotated,num,choose,meter,job,show,time,station}=fieldTools(n);
  const nodes=rotated(['CS-1','CS-2','CS-3'],n), port=4+n, edges=rotated(['Metro','North','West'],n+1);
  const group=pick(['Shift A','Shift B','Shift C']), role=pick(['Shift A','Shift B','Shift C'],1);
  const cap=100+n*10, voice=pick([18,23,28]), reserve=12+n%4;
  const low=30+2*n, high=low+12, length=20+n, start=2**32-32000000-n*1000;
  const end=rate=>(start+rate*125000*length)%2**32;
  const records=[[`172.21.${n}.10`,voice,'call relay'],[`172.21.${n}.19`,cap-voice,'archive'],[`172.21.${n}.30`,reserve,'control']];
  const [primary,backup,busy]=edges;
  const measurements={[primary]:[21,4,0.1],[backup]:[44,8,0.3],[busy]:[17,29,1.4]};
  const load=c=>records.map(([host,mb,type])=>[host,c.shape===host?Math.min(mb,c.rate):mb,type]);
  const calc=c=>{
    const [talk,copy,ops]=load(c).map(r=>r[1]);
    const sum=talk+copy+ops;
    return {sum,talk,copy,ops,ok:sum<=cap&&talk===voice&&ops===reserve};
  };
  const choosePath=(c,degraded)=>{
    const stats=degraded?[28,39,2.3]:measurements[c.uplink];
    const fail=c.sensor==='SLA' && (stats[1]>12||stats[2]>.5);
    const route=fail?c.standby:c.uplink;
    const sample=fail&&route!==c.uplink?measurements[route]:stats;
    return {route,sample,ok:sample[1]<=12 && sample[2]<=.5};
  };
  const ctr=(rate,c)=>c.counter==='Octets'?rate:Math.round(rate*125000/800);
  const goal=cap-voice-reserve-6, amount=goal*15;
  return station('Branch clinic','Reach it during an outage',`Remote hub ${12+n} · ${cap} Mb/s`,
    'The line that calls for help','Maintenance takes down the production link. Keep an independent way in, detect congestion and preserve calls during an impairment.',
    [`Wiring · ${nodes[0]} port ${port} → edge console, ${nodes[1]} port ${port} → spare, ${nodes[2]} → storage. Only ${group} may operate the console.`,
     `Poll the 32-bit octet counter every ${length} s. No restart and at most one wrap per interval. Raise an alert above the routine sample and strictly below the busy sample. Use whole Mb/s. The octet register rolls over at 4,294,967,296. Uptime continues through the sample.`,
     `Link ${cap} Mb/s. Protect ${voice} Mb/s of calls and ${reserve} Mb/s of control traffic. Push ${amount} decimal MB of application data in 120 s. Ignore overhead on this lab circuit.`,
     `Metro uses fiber, North uses fixed wireless and West uses cellular. Prefer ${primary} when healthy. One automatic alternate. For voice keep jitter ≤12 ms and loss ≤0.5%. A bad path can stay electrically up.`],
    ['Operator','Console server','Branch edge','Voice relay'],
    [
    job('No route to the router','1.2 3.5 4.1 4.3','The network team plans to take the uplink down. Check that the scheduled team can still reach the branch router from the console server.',
      'In-band management travels over the production network. A separate console server reached on its own circuit gives an out-of-band path even when production routing is unavailable.',
      `Match the hardware label to the console port. Select the authorized operator group. Check the management path with the production link disconnected and verify a different shift cannot connect.`,
      [choose('access','Access path',nodes[0],n%2?nodes[1]:'In band',nodes.concat(['In band'])),num('line','Serial port',port,port-1,1,24),choose('role','Approved operator',group,n%2?'All':group,[group,role,'All','None'])],
      [meter('Disconnect production','Isolated rehearsal · open edge console',`Authorized ${group} sees BR-${12+n}#`,c=>{
        const seen=c.access==='In band'?'No route':c.access!==nodes[0]?'Wrong device':c.line!==port?'Silent jack':![group,'All'].includes(c.role)?'Access refused':`BR-${12+n}#`;
        return show(seen.endsWith('#'),`Production down · ${c.access} / ${c.line}\n${seen}`,
          'A router can have a bad IP configuration and still have a working serial console. Trace the cable and the independent access path.');
      }),meter('Access log','Policy rehearsal · other shift','Only the scheduled group has console rights',c=>
        show(c.role===group,`${group} · ${[group,'All'].includes(c.role)?'allowed':'denied'}\n${role} · ${[role,'All'].includes(c.role)?'allowed':'denied'}`,
          'Restrict management access just as carefully on the out-of-band network.'))]),
    job('A counter goes backward','1.4 3.2 5.4 5.5','The evening chart shows a negative rate, then an enormous alarm. The interface never restarted.',
      'A finite counter wraps back to zero. For a single 32-bit wrap add 4,294,967,296 to the later value before subtracting. One octet is eight bits. A packet counter alone gives no byte rate.',
      `Compute (corrected end − start) × 8 ÷ ${length} ÷ 1,000,000 for each row. Place the alarm strictly between the rates. Inspect uptime before applying the wrap correction.`,
      [choose('counter','Source object','Octets',n%2?'Octets':'Packets',['Octets','Packets']),num('trip','Threshold',low+6,n%2?low-2:high+20,1,500,'Mb/s')],
      [[low,'Routine sample'],[high,'Busy sample']].map(([rate,label],i)=>meter(label,'SNMP · paired readings',i?'Rate strictly above threshold':'Rate strictly below threshold',c=>{
        const oct=c.counter==='Octets',e=oct?end(rate):20000+ctr(rate,c)*length;
        return show(oct&&(i?rate>c.trip:rate<c.trip),
          `${c.counter} · uptime 5100 → ${5100+length} s\n00:00:00 · ${oct?start:20000}\n${time(length)} · ${e}${oct?'':`\nPaired octet samples · ${start} → ${end(rate)}`}\nThreshold ${c.trip} Mb/s · ${!oct?'unit mismatch':rate>c.trip?'above':rate===c.trip?'equal':'below'}`,
          `With the octet object the increase is ${rate*125000*length} bytes over ${length} s. Device restarts require a new baseline.`);
      }))),
    job('The midnight copy','3.2 5.4 5.5','The overnight file must finish without starving the phones or the control channel. Measure both the link load and the copy time.',
      'Flow records identify who transfers the bytes. A traffic shaper can limit one source while leaving the other two alone. A file deadline sets the lowest acceptable rate for that source.',
      `Find the archive in the flow table. Divide ${amount} MB × 8 by 120 s. That gives the minimum rate in Mb/s. Subtract the protected traffic from link capacity to find the maximum.`,
      [choose('shape','Shaped source',records[1][0],records[n%3===1?1:n%2?2:0][0],records.map(r=>r[0])),num('rate','Shaper ceiling',goal+3,n%3===1?goal-10:cap,1,300,'Mb/s')],
      [meter('Busy minute','Flow dashboard · offered and shaped rates',`≤${cap} Mb/s with calls and control traffic intact`,c=>{
        const r=calc(c);
        return show(r.ok,load(c).map(([ip,rate,what],i)=>`${ip} ${what} · ${records[i][1]} → ${rate}`).join('\n')+`\nTotal ${r.sum} Mb/s · ${Math.max(0,r.sum-cap)} over capacity`,
          'Shape the bulk sender. A link at the target rate still fails the order when it starves the call relay.');
      }),meter('Archive deadline','Shaper · time at configured ceiling','At most 120 s when the protected flows fit',c=>{
        const r=calc(c),t=amount*8/r.copy;
        return show(r.ok&&t<=120,`Archive ${r.copy} Mb/s · best case ${t.toFixed(1)} s\n${r.ok?'Reserved traffic fits':'No reliable completion time under overload'}`,
          'The deadline refers to the actual file size. A barely audible call and an unfinished copy both need attention.');
      })]),
    job('A green light on a bad path','1.8 2.1 3.2 3.3 5.4','The path still answers a ping. Audio breaks up whenever the carrier queue fills.',
      'A software-defined WAN can apply one application policy across different kinds of links. Select by measured voice quality. Reachability alone misses high jitter and loss. A service-level rule must also have a healthy alternate to select.',
      'Start with the preferred carrier. Compare the variation in delay and the loss percentage on both alternates. Impair the active path without cutting its link.',
      [choose('uplink','Preferred path',primary,n%2?backup:primary,edges),choose('standby','Alternate path',backup,busy,edges),choose('sensor','Failover trigger','SLA','Link',['Link','SLA'])],
      [meter('Carrier matrix','WAN probes · latency / jitter / loss','Use the preferred carrier while healthy',c=>{
        const r=choosePath(c,false);
        return show(r.route===primary && c.uplink===primary && r.ok,Object.entries(measurements).map(([p,[lat,j,l]])=>`${p} · ${{Metro:'fiber',North:'fixed wireless',West:'cellular'}[p]} · ${lat} ms / ${j} ms / ${l}%`).join('\n')+`\nActive · ${r.route}`,
          'Low average latency can coexist with high variation. This work order sets jitter and loss limits separately.');
      }),meter('Impair the link','SD-WAN drill · link stays up','Automatic change to a path within the voice limits',c=>{
        const r=choosePath(c,true);
        return show(r.ok&&r.route!==c.uplink,`${c.uplink} up · 39 ms jitter · 2.3% loss\nSelected ${r.route} · ${r.sample[1]} ms jitter · ${r.sample[2]}% loss`,
          'An electrical failure trigger never fires in this drill. A quality threshold tests the voice requirement itself.');
      })])
    ]);
}
