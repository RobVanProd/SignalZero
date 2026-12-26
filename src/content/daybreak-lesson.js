// Handover across the three systems. The desks, controller, router and
// provider console share one engine, one revision and one evidence log.
import { parseIp } from '../engine/ipv4.js';
import { parseIp6 } from '../engine/ipv6.js';
import { BENCH } from './bench.js';
import { serviceName } from './service-bench.js';
import { DAYBREAK_CASES, drawDaybreak } from './daybreak-cases.js';
import { V6_FLOORS, hasPrefix } from './dual-bench.js';
import { repairIPv6, v6Effects } from './dual-lesson.js';
import { surveyProof, radioEffects } from './radio-lesson.js';
import { drillProof, RECOVERY_LESSON, recoveryEffects } from './recovery-lesson.js';
import { RECOVERY_FIELDS, examplePlan } from './recovery-bench.js';
import { fresh, ladder, line, pc, question, reading, saw } from './lesson-prompts.js';

const all=Object.keys(RECOVERY_FIELDS);
const intake=site=>'https://'+serviceName(BENCH[site])+'/intake';
const adapter=pc('netsh wlan show interfaces',['State','Read the association state before testing the wireless path.']);
const request=(id,n)=>line(id,'curl -'+n+' -i '+intake('A'),
  ['-'+n,'Use IPv'+n+' only. The other path cannot take over.'],
  ['-i','Read the HTTP status and look for a worker in the response.']);
const calls=id=>[request(id,4),request(id,6)];
const compare=[...calls('PC-B'),...calls('PC-A')];
const plan=site=>{
  const a=V6_FLOORS[site],v=BENCH[site];
  return [
    ['Desks','PC-A on SW1’s AP. PC-B on Ethernet. Fixed IPv4. Both use SLAAC. DNS at '+v.SRV+'.'],
    ['Wi-Fi','HMN-Clinic. Allow WPA2 and WPA3. Busy ≤ 35%. Useful rate ≥ '+(site==='A'?35:100)+' Mb/s.'],
    ...(site==='A'?[]:[['Walk','Wall and dispatch at least −67 dBm each way. At the street, −77 dBm or less.']]),
    ['R1','Gi0/0 '+a.first+'/64 and fe80::1. Advertise the prefix and router. Gi0/1 '+a.gateway+'/64 to SRV.'],
    ['SRV','Fixed '+v.SRV+' and '+a.srv+'/64. Serve '+intake(site)+' on both.'],
    ...RECOVERY_LESSON.plan(site).filter(([heading])=>heading!=='Clinic proxy'),
  ];
};

const web=(c,id,n)=>c.events.findLast(e=>e.type==='http' && e.host===id && e.requestedFamily===n &&
  e.url===c.eng.s.continuity.url && e.changeSeq===c.eng.s.changeSeq && !e.insecure);
const healthyRadio=c=>surveyProof(c).every(t=>t.state==='pass');
function deskProof(c) {
  const {eng,v}=c;
  const site=eng.s.bench, url=intake(site);
  const reply=(id,n)=>reading(c,'Intake · curl -'+n,id,'http',e=>e.url===url && e.requestedFamily===n,
    e=>e.status===200 && !e.insecure && e.intake?.region==='primary' && (e.family||4)===n &&
      (n===4?e.ip===parseIp(v.SRV):e.ip===parseIp6(V6_FLOORS[site].srv) && hasPrefix(eng,id)),
    e=>e.insecure?'Leave certificate checks enabled.':e.stage==='resolve'?'Check the desk link and the DNS answer.':
      e.status===503?'The proxy answered. Follow the request into the worker pool.':
      'Compare IPv'+n+' on the other desk. Check the planned addresses, router, and response from the primary region.');
  return ['PC-A','PC-B'].flatMap(id=>[reply(id,4),reply(id,6)]);
}
const both=c=>deskProof(c).every(t=>t.state==='pass');
export const daybreakProof=c=>[...surveyProof(c),...deskProof(c),...drillProof(c)];
const accepted=c=>daybreakProof(c).every(t=>t.state==='pass');
const verify=site=>'Measure every stop in Radio survey. Run netsh wlan show interfaces on PC-A. On both desks use curl -4 -i and curl -6 -i with '+intake(site)+'. Run all four Recovery drill tests. Repeat every check after the last edit.';

// Reflect on the player's actual observations. This does not infer intent,
// reveal the original faults before the explanation, or grade their prose.
export function reviewEvidence(c) {
  const {order,url}=c.eng.s.continuity;
  const air=c.events.find(e=>e.type==='floor-reading' && !e.ok && e.revision===0);
  const b=c.events.filter(e=>e.type==='http' && e.url===url && e.host==='PC-B' && !e.insecure);
  const family=b.find(e=>e.requestedFamily===6 && !e.status &&
    b.some(x=>x.requestedFamily===4 && x.status && e.changeSeq===x.changeSeq));
  const provider=c.events.find(e=>e.type==='intake-drill' &&
    (e.credits>order.budget || (e.test==='region'?e.worked && !e.ok:
      e.capacity<e.peak || e.list.some(r=>r.status===503))));
  return [
    air?'Your first floor survey recorded a problem at '+air.point+'. You can compare it with the final reading.':
      'Next time, measure each location before touching the AP. It gives the relief crew a before and after comparison.',
    family?'On revision '+family.changeSeq+', the wired desk got an HTTP response over IPv4 while IPv6 never reached HTTP. That comparison ruled out a radio-only failure.':
      'Try both address families at the wired desk before editing R1. Even an HTTP 503 on one path tells you that the proxy answered.',
    provider?'The provider tests recorded an unmet limit or a failed request. Check the same test on the final plan to see what the change bought you.':
      'Run the outage drills before changing the provider plan. A test after the repair can establish current health but leaves little evidence of the original problem.',
  ];
}

const names={
  profile:'WPA3 only',name:'wrong SSID',overlap:'busy channel block',weak:'weak dispatch signal',spill:'excess street signal',
  silent:'advertisements suppressed',forwarding:'IPv6 routing off',length:'wrong LAN prefix length',unrouted:'missing server-side IPv6 address',
  probe:'premature readiness',catalog:'no catalog route',east:'too few East workers',west:'too few West workers',
  interval:'stale copies',standby:'slow reserve',budget:'over budget',
};
const alternate={
  profile:'name',name:'profile',overlap:'weak',weak:'spill',spill:'weak',
  silent:'forwarding',forwarding:'silent',length:'unrouted',unrouted:'length',
  probe:'catalog',catalog:'probe',east:'west',west:'east',interval:'standby',standby:'interval',budget:'west',
};
const describe=list=>list.map(k=>names[k]).join('  /  ');
const faults=Object.keys(DAYBREAK_CASES);
const cases=Object.fromEntries(faults.map(k=>[k,describe(Object.values(DAYBREAK_CASES[k]))]));
function options(site,key) {
  const list=Object.values(DAYBREAK_CASES[key]);
  const why=[radioEffects,v6Effects,recoveryEffects].map((group,i)=>group[list[i]]).join(' ');
  const offset=(faults.indexOf(key)+(site==='C'?3:5))%8;
  // Every pair of correct observations still leaves two plausible answers.
  return Array.from({length:8},(_,i)=>{
    const mask=(i+offset)%8;
    return {text:describe(list.map((f,k)=>mask & (1<<k)?alternate[f]:f)),fault:mask?null:key,why};
  });
}

function reveal(site,{radio,v6,cloud}) {
  const floor={
    profile:'Keep WPA2 as well as WPA3 so PC-A can join.',name:'Restore the client’s enrolled SSID, HMN-Clinic.',
    overlap:'On channel '+(site==='C'?44:36)+', narrow the block to 40 MHz so the busy neighbor falls outside it.',
    weak:'Raise AP power to 14 dBm to reach dispatch.',spill:'Lower AP power to 14 dBm to keep the street within limits.',
  };
  const p=examplePlan(site);
  const change={
    probe:'Probe /ready to keep the new worker out until it can serve.',
    catalog:'Select Private route so workers can reach the catalog.',
    east:'Set East to '+p.east+' workers to carry peak demand when West fails.',
    west:'Set West to '+p.west+' workers to carry peak demand when East fails.',
    standby:'Choose '+p.standby+' standby to bring detection, boot and switch time within the limit.',
    interval:'Take a copy every '+p.interval+' min to limit lost work.',
    budget:'Use '+p.east+' workers per zone. Each surviving zone still covers the peak.',
  };
  return 'Radio survey. '+floor[radio]+' Apply. On R1 correct '+names[v6]+' with '+
    repairIPv6(site,v6).map(x=>x.text).join(', ')+'. In Recovery drill, '+change[cloud][0].toLowerCase()+change[cloud].slice(1)+' Apply. '+verify(site);
}

function makeTransfer(site,fault) {
  return {
    id:'transfer',kind:'task',title:'Open '+BENCH[site].name,support:'independent',diagram:'docs',focus:'PC-B',
    fresh:fresh(site,'transfer'),survey:true,drill:true,settings:all,
    ticket:'Three problems remain after an overnight change. The first admission is due at 07:00. You have the floor plan and the release limits.',
    body:['Choose an observation that could disprove each theory before you change anything. Restore intake and leave a record the relief operator can repeat.'],
    goal:verify(site),proof:daybreakProof,done:accepted,review:reviewEvidence,
    learned:['Both desks reached the primary clinic over both address families. The final plan met coverage, capacity, recovery and cost limits.'],
    explain:{q:'Write the handover. Give an observation for each original fault, what it ruled out and one check that could have passed while something was still broken.'},
    check:{q:'Which conditions did you inherit on the floor, on R1 and at the provider?',options:options(site,fault)},
    reveal:{[fault]:reveal(site,DAYBREAK_CASES[fault])},
  };
}

export const DAYBREAK_LESSON={
  id:'L15',code:'APPRENTICESHIP · LESSON 15',service:'daybreak',short:'Handover',title:'First admissions',
  subtitle:'Trace three failures across one clinic before opening time',minutes:35,prepares:['M35','M58','M60'],
  objectives:['1.8','2.3','3.3','5.1','5.3','5.4','5.5'],objectiveNotes:{
    '1.8':'Compare both Internet Protocol versions at two desks',
    '2.3':'Test association, channel occupancy and signal limits',
    '3.3':'Prove that recovery goals survive the repair',
    '5.1':'Use a control, change one system at a time and hand over tested results',
    '5.3':'Separate a shared IPv6 fault from a client problem',
    '5.4':'Check local airtime and remote capacity independently',
    '5.5':'Compare console output, floor measurements and outage tests',
  },
  faults,cases,draw:drawDaybreak,makeTransfer,plan,
  steps:[
    {
      id:'intro',kind:'explain',title:'The last handover',fresh:fresh('A'),
      body:['It is 06:10. The overnight team is leaving. Before you accept the clinic, find out what a working service looks like from each desk.',
        'PC-A uses Wi-Fi. PC-B has a cable. Both reach the same proxy, which forwards admissions to a worker. A change on the floor, on R1 or behind the proxy can interrupt the same page.',
        'Bring the skills from One name, two paths, Both sides of the air and The last good copy. You have time to repeat tests. The opening time is part of the story.'],
    },
    {
      id:'baseline',kind:'task',title:'Change one variable per comparison',support:'guided',focus:'PC-B',
      body:['Use the same URL throughout. First keep the desk fixed and switch between IPv4 and IPv6. Then compare the same family at the other desk.',
        'Read the body as well as the status. A different worker can handle the next admission.'],
      predict:question('If PC-B gets HTTP 200 using IPv4, which path have you tested?',
        'Every path to the clinic','The wired desk over IPv4','The wired request never used the wireless link or IPv6. It also reached just one worker.',1,'v6-family'),
      commands:compare,goal:'Get four HTTP 200 replies from /intake. Look for the primary region and a worker number on each.',
      done:both,proof:deskProof,
      learned:['The same name worked over each path. Keep this set of four requests for comparison throughout the handover.'],
    },
    {
      id:'control',kind:'task',title:'Keep a wired control',support:'guided',fresh:fresh('A','morning'),survey:true,
      ticket:'Call from the next clinic. The wireless desk cannot open intake. A separate monitor also reports a failure.',
      body:['Measure PC-A in Radio survey. Read the adapter. Leave the AP unchanged for now. Test from the wired desk to find out whether a second fault is visible without Wi-Fi.'],
      commands:[adapter,...calls('PC-B')],goal:'Take a PC-A survey reading, read its adapter, then compare the two wired requests before making any change.',
      done:c=>saw(c,'floor-reading','Survey',e=>e.point==='desk' && !e.associated && e.changeSeq===c.eng.s.changeSeq) &&
        saw(c,'wlan-down','PC-A',e=>e.changeSeq===c.eng.s.changeSeq) && web(c,'PC-B',4)?.status===200 && web(c,'PC-B',6)?.stage==='connect',
      learned:['PC-A was disconnected. PC-B got a reply over IPv4 and could not connect over IPv6. A radio repair alone cannot account for that second failure.'],
    },
    {
      id:'associate',kind:'task',title:'Restore one path',support:'guided',survey:true,
      body:['PC-A saved HMN-Clinic. The AP is advertising HMN-Setup. Restore the planned name, then try each address family separately.'],
      predict:question('After association, what do you expect on PC-A?','Only IPv4 works','Both paths work',
        'Both desks use the same R1. The wired desk already showed a second problem.',0,'v6-family'),
      goal:'Set Network name to HMN-Clinic. Apply and measure PC-A. Check the adapter, then compare both requests there.',
      commands:[adapter,...calls('PC-A')],
      done:c=>healthyRadio(c) && web(c,'PC-A',4)?.status===200 && web(c,'PC-A',6)?.stage==='connect',
      learned:['Now the same family fails on both desks. Move the investigation to the part of the path they share.'],
    },
    {
      id:'router',kind:'task',title:'Follow the shared failure',support:'guided',
      body:['A lookup for an AAAA record can travel over IPv4. Check the result and look for a usable IPv6 address on the client. R1 has both prefixes but IPv6 forwarding is off.',
        'Enable IPv6 routing so R1 can advertise the prefix and forward traffic. Test all four paths again.'],
      commands:[pc('nslookup -type=AAAA '+serviceName(BENCH.A),['AAAA','Ask for the server’s IPv6 address.']),
        pc('ipconfig /all',['/all','Compare the desk’s addresses to the plan. A link-local address cannot reach the server LAN.']),
        line('R1','show ipv6 interface g0/0',['g0/0','Find the desk prefix and look for router advertisements.']),
        ...repairIPv6('A','forwarding'),...compare],
      goal:'Check DNS, the adapter and R1. Turn on IPv6 routing. Get all four HTTP 200 results on the repaired network.',
      proof:deskProof,done:both,
      learned:['Both desks learned a prefix and default router. Each request reached a worker. We still have no evidence of what happens if the region fails.'],
    },
    {
      id:'outage',kind:'task',title:'Look past four green lights',support:'guided',drill:true,
      body:['An admission is written every minute. Rehearse losing the primary region just before the 10:00 copy. Compare the reopening time and the newest recoverable admission against the plan.'],
      predict:question('Could the standby open on time and still lose too much work?','No, it is the same test','Yes, the copy can be old',
        'A short outage can leave a large gap in the records. The activation time and the copy interval are independent.',1,'two-limits'),
      goal:'In Recovery drill choose Lose region. Read the timeline and the last copy timestamp.',
      done:c=>saw(c,'intake-drill','SRV',e=>e.test==='region' && e.worked && e.seconds<=120 && e.loss>5 && e.changeSeq===c.eng.s.changeSeq),
      learned:['The reserve answered in 90 seconds. Its records stopped at 09:45. The 120-second reopening limit passed, but 15 minutes of admissions were at risk against a five-minute limit.'],
    },
    {
      id:'signoff',kind:'task',title:'Test the version you hand over',support:'guided',survey:true,drill:true,settings:['interval'],
      body:['In Recovery drill select a copy every 5 min, apply, then try each of the four tests. Each uses a fresh copy of the same installation.',
        'Check the radio again and repeat the requests. A single record with the latest configuration makes the handover reproducible.'],
      goal:'Apply the five-minute interval. Run the four drills. In Radio survey measure PC-A. Now use the commands below.',
      commands:[adapter,...compare],proof:daybreakProof,done:accepted,
      learned:['At the same simulated failure time the reserve now holds admissions through 09:55. The cost fits. Either zone can handle peak traffic, and neither address family regressed.'],
    },
    {
      id:'support',kind:'task',title:'The call from Bench B',support:'supported',diagram:'docs',fresh:fresh('P','relief'),survey:true,drill:true,settings:all,
      ticket:'One team reports slow intake. Another is missing IPv6. The release manager cannot sign off peak demand.',
      body:['The floor has four survey stops now. Treat each complaint as a theory. Capture an observation before each edit. Check the zone that survives a failure.'],
      hints:ladder('A high link rate can hide a busy channel. If the desktops have no global address, look at R1. Try each zone cut separately.',
        'Compare the occupied block with nearby channels. On R1 read show ipv6 interface g0/0. After losing East, compare the remaining capacity with 155 requests/s.',
        'Apply 40 MHz on channel 44. On R1 use enable, configure terminal, interface g0/0, no ipv6 nd ra suppress, end. Set West to 2 workers and apply. '+verify('P')),
      goal:verify('P'),proof:daybreakProof,done:accepted,review:reviewEvidence,
      learned:['Narrowing the block returned airtime. Advertising the prefix restored both desks. Two workers in West can handle 180 requests/s if East fails.'],
    },
    makeTransfer('C',faults[0]),
  ],
  summary:['Compare one variable at a time. A wired desk can isolate a wireless fault.',
    'Test both address families. Confirm which path actually worked.',
    'Prove capacity, recovery and cost after the last edit. Hand over the evidence.'],
};
