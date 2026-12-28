import { BENCH } from './bench.js';
import { circuit,qualityKit,qualityRead } from './quality-bench.js';
import { change,end,fresh,ladder,line,question,reading,port } from './lesson-prompts.js';
import { assignment,current,passed,webRead,webTarget } from './workshop-case.js';

const row=site=>{
  const {port}=circuit(site);
  return line('SW1','show interfaces '+port,['show interfaces','Read the local link, speed, duplex and error counters.'],
    [port,'Dispatch softphone cable. The computer negotiates automatically.']);
};
const first=c=>current(c,'quality-test',e=>!e.busy),second=c=>current(c,'quality-test',e=>e.busy);
const physical=c=>current(c,'quality-port');
const pair=c=>first(c)?.ok && second(c)?.ok;
const plan=site=>{
  const c=circuit(site);
  return [
    ['Dispatch',c.voice+' softphone · SW1 '+c.port+' · Automatic speed and duplex on both ends. Target mean opinion score (MOS) 4.0 or higher.'],
    ['Carrier','900 Mb/s. After shaping, reserve '+c.reserve+' Mb/s for interactive traffic. Keep chart traffic at '+c.charts+' and imaging at '+c.images+' Mb/s.'],
    ['Archive',c.fileGB+' decimal GB in at most '+c.deadline+' seconds. The file allowance includes modeled overhead. Limit the archive group only.'],
    ['Check','Read the dispatch port. Compare quiet and busy trials on copies. '+webTarget(BENCH[site],c.other)],
  ];
};
export function qualityProof(c){
  const p=circuit(c.eng.s.bench);
  const call=(busy,label)=>reading(c,label,p.voice,'quality-test',e=>e.busy===busy,e=>e.metrics.mos>=4 && e.crc===0,
    'Check loss, jitter and new errors with the copy paused and active.');
  return [
    reading(c,'Dispatch link · both automatic','SW1','quality-port',()=>true,e=>e.auto && e.up,
      'Compare the softphone port’s speed and duplex with the site plan.'),
    call(false,'Quiet call'),call(true,'Busy call'),
    reading(c,'Copy, spare and clinical rates',p.voice,'quality-test',e=>e.busy,e=>e.ok,
      'Check the port, remaining capacity, protected groups and copy time against the plan.'),
    webRead(c,p.other),
  ];
}
const done=passed(qualityProof);
const goal=site=>'Read the softphone interface on SW1. In Call test, compare the two calls and meet all targets. '+webTarget(BENCH[site],circuit(site).other);
const failures={
  mismatch:['The switch port was forced at one end.','Automatic detection at the phone can learn a forced 100 Mb/s speed without learning full duplex. New errors appear even during a quiet call.'],
  queue:['The unlimited archive overfilled the queue.','The new errors stayed at zero. Loss appeared when aggregate demand exceeded the circuit.'],
  slow:['The archive limit was too low for its deadline.','Excellent call quality can coexist with a missed copy deadline. Check the minimum sustained rate.'],
  busy:['The cap left too little spare capacity.','Traffic fit at the time of the test but left less reserve than the contract requires.'],
  wrong:['The cap was on a clinical group.','Look at the exported destination. Limiting clinical traffic breaks the service agreement even if it reduces load.'],
  both:['The port mismatch and the archive demand both contributed.','One fault affected both calls. The other remained under load after link negotiation was restored.'],
};
const repairLink=p=>'On SW1 use enable, configure terminal, interface '+p.port+', speed auto, duplex auto, end.';
const repairCap=p=>'The acceptable archive range is '+p.lower+'–'+p.upper+' Mb/s. Apply '+Math.floor((p.lower+p.upper)/2)+' Mb/s to '+p.copyId+' in Call test.';
const finals=assignment(failures,(site,cause)=>{
  const p=circuit(site);
  return {
    title:'The evening copy at '+BENCH[site].name,focus:'SW1',ticket:'Clear the next archive window. The file and both clinical streams have commitments as well as the phone.',
    body:['One or two settings have drifted. Find the error pattern. Use the site’s file size, clinical demand and reserve to set a viable rate.'],
    goal:goal(site),proof:qualityProof,done,learned:['Both calls meet their targets. The clinic keeps its reserve and the archive can finish before the deadline.'],
    explain:'How did the quiet and busy calls differ? Give the lower and upper bounds on the archive and explain what sets each one.',
    q:'Which finding accounted for the original measurements?',
    reveal:[failures[cause][1],cause==='mismatch'||cause==='both'?repairLink(p):'',cause!=='mismatch'?repairCap(p):'',goal(site)].filter(Boolean).join(' '),
  };
});

export const QUALITY_LESSON={
  id:'L20',code:'APPRENTICESHIP · LESSON 20',short:'Voice & queues',service:'quality',title:'Can you hear me now?',
  subtitle:'Diagnose voice quality and shape a transfer',minutes:26,
  prepares:['M24','M25','M49','M61','M64'],objectives:['1.4','2.2','3.2','5.2','5.4','5.5'],
  objectiveNotes:{
    '1.4':'Voice signaling and interactive traffic','2.2':'Speed and duplex negotiation','3.2':'Flow records and utilization',
    '5.2':'CRC counts during a duplex mismatch','5.4':'Jitter, loss, queuing and traffic shaping','5.5':'Read interface errors before and after a load change',
  },
  scope:'The softphone uses SIP signaling. A simplified voice model estimates quality from the simulated path. No audio plays. A shared first-in, first-out queue adds loss, jitter and delay when overloaded. A scheduler paces one bulk group before the queue. The other groups represent measured demand from additional departments outside the diagram. A 10-second trial uses a disposable copy. File time assumes sustained rates and proportional sharing under overload.',
  kit:qualityKit,read:qualityRead,plan,consoles:['SW1','R1','R2'],...finals,
  steps:[
    {
      id:'intro',kind:'explain',title:'One call, two tests',fresh:fresh('A'),
      body:['Dispatch uses a computer as a phone. Some calls sound broken. There is also an archive upload every evening. You need to know whether that transfer causes the trouble.',
        'Run the same test on two copies of the network. Pause the archive on one. Keep it active on the other. The only planned difference is the extra traffic.',
        'Mean opinion score (MOS) summarizes perceived voice quality on a 1–5 scale. Here it is an estimate using delay, jitter and loss. The target is 4.0 or higher.'],
    },
    {
      id:'first',kind:'task',title:'Listen to a healthy line',support:'guided',focus:'SW1',
      body:['Round-trip time is the delay there and back. Jitter is variation in packet delay. Late or missing packets can make speech sound choppy even when the phone registers.',
        'Check the port and both columns in Call test. The current archive limit keeps the load below the circuit rate. The test also counts new frames that failed a cyclic redundancy check (CRC) at the switch.'],
      commands:[row('A')],goal:'Inspect the softphone port. Run a paused call and a copying call in Call test.',
      done:c=>physical(c)?.auto && pair(c),
      learned:['The port negotiated properly. Both calls score above 4.0, the copy fits and neither trial adds CRC errors.'],
    },
    {
      id:'flood',kind:'task',title:'Let the queue fill',support:'guided',
      body:['The export groups traffic by destination over 60 seconds. The archive offers 6.60 GB each minute, or 880 Mb/s. Charts and imaging add 200 Mb/s. The carrier admits 900 Mb/s.',
        'Set the archive group K limit to 1,000 Mb/s. This no longer constrains the sender. Apply and repeat both trials.'],
      predict:question('Where should a queue problem show up?','In both calls, with more CRC errors.','Only in the loaded call, with delay and loss.','Excess demand builds a queue. It does not change the bit pattern on the softphone cable.',1),
      goal:'Raise K to 1,000 Mb/s. Apply, pause and call, then run copy and call.',
      done:c=>first(c)?.ok && second(c)?.spare===-180 && !second(c).crc && second(c).metrics.mos<4,
      learned:['1,080 Mb/s was offered. The negative 180 Mb/s is unmet demand. No new CRC errors appeared. The queue delayed or dropped packets.'],
    },
    {
      id:'throttle',kind:'task',title:'Find the lower bound',support:'guided',
      body:['Traffic shaping paces a transfer before the busy queue. Cut the archive limit to 400 Mb/s. One decimal gigabyte is 8,000 megabits, so 30 GB needs 240,000 megabits of work.'],
      predict:question('At 400 Mb/s, does the copy meet an eight-minute deadline?','No. It needs 600 seconds.','Yes. It needs 75 seconds.','Convert bytes to bits first. 240,000 divided by 400 is 600 seconds.'),
      goal:'Apply 400 Mb/s to K and run the busy trial. Compare call quality with copy time.',
      done:c=>second(c)?.seconds===600 && second(c).metrics.mos>=4,
      learned:['The call recovered. The file needs 240,000 ÷ 480 = 500 Mb/s or more to finish on time.'],
    },
    {
      id:'budget',kind:'task',title:'Find the upper bound',support:'guided',
      body:['Set aside 90 Mb/s for bursts. Preserve the 120 and 80 Mb/s clinical groups. The archive can use at most 900 − 90 − 120 − 80 = 610 Mb/s.',
        'Choose any whole limit from 500 to 610 Mb/s. Keep both clinical groups intact.'],
      goal:'Apply a limit within the range to the archive only. Repeat both trials.',
      done:pair,learned:['A range of limits works. The file deadline gives a minimum. Protected traffic and the reserve give a maximum.'],
    },
    {
      id:'errors',kind:'task',title:'Now the quiet call fails',support:'guided',fresh:fresh('A','mismatch'),focus:'SW1',
      body:['The scheduler already meets the budget. Check Gi0/1 on SW1. One end has been forced to 100 Mb/s full duplex. The automatic peer detects 100 Mb/s but falls back to half duplex.',
        'A duplex mismatch can leave the link up. Compare the interface’s accumulated CRC count with new errors in each 10-second trial.'],
      commands:[row('A')],goal:'Read Gi0/1 and run both calls without changing the settings.',
      done:c=>physical(c)?.crc>0 && first(c)?.crc>0 && second(c)?.crc>0,
      learned:['Errors accumulate with the archive paused too. Look at the local link before changing the queue.'],
    },
    {
      id:'restore',kind:'task',title:'Restore negotiation',support:'guided',focus:'SW1',
      body:['Return both controls to auto. Read the port again. Existing totals may still include old errors. Compare new measurements with and without the copy.'],
      commands:[...change('SW1'),port('SW1','Gi0/1','The voice desk on this switch.'),
        line('SW1','speed auto',['speed auto','Allow the two ends to negotiate speed.']),
        line('SW1','duplex auto',['duplex auto','Allow the link partners to agree on duplex.']),end('SW1'),row('A')],
      goal:'Restore automatic speed and duplex on SW1. Read that interface and run both trials.',
      done:c=>physical(c)?.auto && pair(c),learned:['Old CRC totals are history. New frames arrived cleanly in each trial.'],
    },
    {
      id:'separate',kind:'task',title:'Isolate more than one cause',support:'supported',fresh:fresh('P','practice'),focus:'SW1',
      body:['Dispatch moved to another port. Compare the two trials before making any changes. Look at the queue and new errors.'],
      goal:'Read the new dispatch interface and take both call measurements.',
      hints:ladder('A busy link and a damaged frame can coexist.','The softphone is on PC-B here.','Run show interfaces Gi0/2 on SW1 and both trials in Call test.'),
      done:c=>physical(c)?.crc>0 && first(c)?.crc>0 && second(c)?.spare<0,
      learned:['CRC errors appear in both columns. The extra loss and negative spare in the busy trial point to a second problem.'],
    },
    {
      id:'dual',kind:'task',title:'Clear the line and the queue',support:'supported',focus:'SW1',proof:qualityProof,
      body:['Take the two repairs in sequence. Compare the trial results after the first change. Read the new flow labels and deadline before setting the limit.'],
      goal:goal('P'),done,
      hints:ladder('Start with the error that appears in both columns.','Allow both ends to negotiate. The archive needs at least 36 × 8,000 ÷ 450 Mb/s.',repairLink(circuit('P'))+' '+repairCap(circuit('P'))+' '+goal('P')),
      learned:['The 36 GB file needs 640 Mb/s. Clinical demand and reserve leave up to 670 Mb/s. The link and the traffic limit now meet both constraints.'],
    },
    finals.makeTransfer('C','wrong'),
  ],
  summary:['Use a quiet call as the control. Repeat it under the actual workload.',
    'New link errors and queue loss have different causes. Check what changes when the copy pauses.',
    'Shape the bulk group between the file deadline minimum and the circuit budget maximum.'],
};
