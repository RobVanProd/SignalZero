import { BENCH } from './bench.js';
import { healthUrl, serviceName } from './service-bench.js';
import { parseIp } from '../engine/ipv4.js';
import { RPS } from '../engine/station-cloud.js';
import { cost, examplePlan, RELEASES, RELEASE_FAULTS, RECOVERY_FIELDS } from './recovery-bench.js';
import { fresh, ladder, line, question, reading, rotateCase } from './lesson-prompts.js';

const intake=v=>'https://'+serviceName(v)+'/intake';
const page=(health=false,id='PC-A')=>line(id,'curl -i '+(health?healthUrl:intake)(BENCH.A),
  ['curl -i','Show the status line and response body.'],
  health?['/health','The front proxy can answer this by itself.']:['/intake','The proxy needs an available application worker for this request.']);
const plan=site=>{
  const v=BENCH[site],o=RELEASES[site];
  return [
    ['Clinic proxy','nginx on SRV · '+v.SRV+' · both desks use '+intake(v)+'.'],
    ['Provider','Two active zones in one virtual private cloud (VPC). Workers reach a shared catalog on a private route. One extra East worker is starting.'],
    ['Peak',o.peak+' requests/s even with either zone out. A ready worker handles '+RPS+' requests/s.'],
    ['Region outage','RTO '+o.rto+' s · RPO '+o.rpo+' min. The reserve has enough workers once active.'],
    ['Daily budget',o.budget+' credits for workers, standby and copies.'],
  ];
};
const all=Object.keys(RECOVERY_FIELDS);
const read=(c,test)=>c.events.findLast(e=>e.type==='intake-drill' && e.test===test && e.changeSeq===c.eng.s.changeSeq);
const config=c=>c.eng.s.continuity.config;
const pageRead=(c,id,status,health=false)=>c.events.findLast(e=>e.type==='http' && e.host===id &&
  e.changeSeq===c.eng.s.changeSeq && e.url===(health?healthUrl:intake)(c.v) && !e.insecure && e.ip===parseIp(c.v.SRV))?.status===status;
const budget=c=>cost(config(c))<=c.eng.s.continuity.order.budget;
const gap=e=>e.list.find(r=>r.status==null)?.reason ||
  (!e.picked?'Check how a worker reaches its data and which probe qualifies it.':
   e.capacity<e.peak?'Compare the surviving workers with peak demand.':'Compare targets selected by the probe with workers able to serve.');
const recoveryReason=e=>!e.worked?'Check the clinic proxy and both client paths first.':
  'Compare the seconds to reopen and the minutes of records at risk with the separate limits.';

export function recoveryProof(c) {
  const http=id=>reading(c,'Open /intake',id,'http',e=>e.url===intake(c.v),
    e=>e.status===200 && !e.insecure && e.ip===parseIp(c.v.SRV) && e.intake?.region==='primary',
    'Check the hostname, proxy service and worker status. The front health page alone cannot prove patient intake.');
  return [http('PC-A'),http('PC-B'),...drillProof(c)];
}
export function drillProof(c) {
  const drill=(test,label)=>reading(c,label,'SRV','intake-drill',e=>e.test===test,e=>e.ok,test==='region'?recoveryReason:gap);
  return [drill('sweep','Sweep the pool'),drill('east','Lose East'),drill('west','Lose West'),
    drill('region','Lose the region'),
    reading(c,'Check cost in a drill','SRV','intake-drill',()=>true,()=>budget(c),
      'Use the cost list to check the daily limit. Count every steady worker and the reserve and copy costs.')];
}
const proved=c=>recoveryProof(c).every(x=>x.state==='pass');
const verify=site=>'Run all four tests in Recovery drill. On both PCs run curl -i '+intake(BENCH[site])+'. Use the current plan for every test.';
export { why as recoveryEffects };
const why={
  probe:'The /live probe admitted the starting worker before it could accept an intake. A single successful page could miss that worker.',
  catalog:'A user could reach the proxy. Behind it the workers had no private route to the shared catalog.',
  east:'Losing West left too little capacity in East. Test the remaining zone against peak demand.',
  west:'Losing East left too little capacity in West. The total capacity hid this shortage.',
  standby:'Detection, activation and switching took longer than the permitted interruption. Shortening the copy interval alone leaves that time unchanged.',
  interval:'The copy was too old at the instant of failure. A quicker start alone cannot recover missing admissions.',
  budget:'Extra steady workers brought daily cost over the limit. The plan must also keep enough workers in each zone.',
  'web-off':'The proxy was stopped on SRV. No client could start HTTPS, even with healthy workers.',
};
const show=site=>{
  const c=examplePlan(site);
  return 'In Recovery drill choose /ready, Private route, '+c.east+' East and '+c.west+' West, '+c.standby+' standby and copies every '+c.interval+' min. Apply the plan. '+verify(site);
};
function makeTransfer(site,fault) {
  const v=BENCH[site];
  return {
    id:'transfer',kind:'task',support:'independent',fresh:fresh(site,'transfer'),diagram:'docs',focus:'PC-A',
    settings:all,title:'Sign off '+v.name,ticket:'The clinic opens in an hour. Last night’s release failed one of our acceptance requirements.',
    body:['Find the cause. Keep both desks working through a single zone failure. Meet the recovery and daily cost limits. The cloud drill takes place on a copy.'],
    goal:verify(site),proof:recoveryProof,done:proved,
    learned:['Both desks reached intake. Every eligible worker served a request. You proved each surviving zone and the reserve plan under the daily limit.'],
    explain:{q:'Which result distinguished this problem from a different cause? What kept one healthy request from settling the question?'},
    check:{q:'What broke the original release?',options:Object.entries(RELEASE_FAULTS).map(([id,text])=>({text:text+'.',fault:id,why:why[id]}))},
    reveal:{[fault]:why[fault]+' '+(fault==='web-off'?'On SRV run systemctl status nginx and systemctl start nginx. '+verify(site):show(site))},
  };
}
export const RECOVERY_REMEDIES={
  'front-door':{title:'Follow the application request',body:[
    'A proxy can answer a health request even when a worker or a private dependency is unavailable.',
    'A process can be alive while it prepares its data. A readiness test asks whether the worker can take traffic now.',
  ]},
  'surviving-zone':{title:'Count what will still run',body:[
    'A zone can fail as a unit. Remove all workers in that zone and add up only the capacity that remains.',
    'Repeat with the opposite zone. Both results have to carry the full peak.',
  ]},
  'two-limits':{title:'Separate the two clocks',body:[
    'Recovery time objective (RTO) is the limit on time without service after a failure.',
    'Recovery point objective (RPO) is the limit on lost work, measured backwards from the failure. Check the timestamp of the newest recoverable data.',
  ]},
};
export const RECOVERY_LESSON={
  id:'L14',code:'APPRENTICESHIP · LESSON 14',service:'recovery',short:'Recovery',title:'The last good copy',
  subtitle:'Balance two zones and open the reserve clinic',minutes:30,prepares:['M29','M56','M59','M60','M65'],
  objectives:['1.2','1.3','1.6','3.3','5.4'],objectiveNotes:{
    '1.2':'Separate the proxy listener from the load balancer’s eligible workers',
    '1.3':'Scale a virtual private cloud across two availability zones',
    '1.6':'Trace north-south client traffic and east-west traffic inside the provider network',
    '3.3':'Test active-active and active-passive recovery against time and data limits',
    '5.4':'Measure remaining capacity at peak load',
  },
  plan,faults:Object.keys(RELEASE_FAULTS),cases:RELEASE_FAULTS,draw:rotateCase(['C','D'],RELEASE_FAULTS),makeTransfer,
  steps:[
    {
      id:'intro',kind:'explain',title:'Six workers and a standby',fresh:fresh('A','start'),
      body:['A clinic desk sends a new admission to SRV. Its HTTPS proxy accepts the client connection. A load balancer chooses an application worker in a cloud network reserved for the clinic. This isolated network is a virtual private cloud, or VPC.',
        'Two separate groups of facilities in one region are called availability zones. East and West both serve users now. A second region waits in reserve.',
        'The network view ends at SRV. Open Recovery drill to follow requests beyond the proxy and test outages on copies.'],
    },
    {
      id:'baseline',kind:'task',title:'One name, two tests',support:'guided',commands:[page(true),page()],
      body:['The /health page checks the proxy. The /intake page must reach a worker. A load balancer uses a probe to decide which workers can receive requests.',
        'Compare the response bodies. Then sweep the pool. A sweep sends one intake request to every worker selected by the probe.'],
      goal:'Open both pages on PC-A. In Recovery drill choose Sweep pool. Compare East and West.',
      done:c=>pageRead(c,'PC-A',200,true) && pageRead(c,'PC-A',200) && read(c,'sweep')?.ok,
      learned:['The status lines both said 200. Only /intake named a worker. The six ready workers served six requests. East’s extra starting worker stayed out of the pool.'],
    },
    {
      id:'live',kind:'task',title:'Alive and still starting',support:'guided',settings:['probe'],
      body:['One new worker in East has started its process. It already answers /live. It needs more time before it can use the catalog and pass /ready. The rehearsal freezes this moment.'],
      predict:question('What happens if the probe accepts any live process?','A request can reach the starting worker.','Every worker will be ready because its process is up.',
        'A process can be alive before it can serve an admission.',0,'front-door'),
      goal:'In Recovery drill set Probe to /live. Apply the plan. Sweep pool and find the 503.',
      done:c=>config(c).probe==='/live' && read(c,'sweep')?.good===6 && read(c,'sweep').list.some(r=>r.status===503),
      learned:['Six admissions worked. One returned HTTP 503 Service Unavailable. A single desk test could miss that failure.'],
    },
    {
      id:'ready',kind:'task',title:'Admit only ready workers',support:'guided',settings:['probe'],
      body:['A readiness check should test what a worker needs to serve a request. In this installation that includes a private data connection.'],
      goal:'Restore /ready, apply and sweep the pool again.',
      done:c=>config(c).probe==='/ready' && read(c,'sweep')?.ok,
      learned:['Six workers qualified. All six answered. A healthy pool today still depends on the route to the catalog.'],
    },
    {
      id:'catalog',kind:'task',title:'Follow the second connection',support:'guided',settings:['catalog'],commands:[page(true),page()],
      body:['User traffic entering or leaving the service network is called north-south traffic. Workers also exchange data with a catalog inside the VPC. That internal flow is east-west traffic. These terms describe direction across boundaries, independent of the names of the zones.'],
      predict:question('Remove only the internal catalog route. Which page can the proxy still serve?','Neither page.','The front /health page.',
        'The proxy can still answer for itself. Each worker needs a private path to the catalog.',1,'front-door'),
      goal:'Set Catalog to No route and apply. Sweep pool. Back at PC-A run both requests against this plan.',
      done:c=>config(c).catalog==='No route' && read(c,'sweep')?.picked===0 && pageRead(c,'PC-A',200,true) && pageRead(c,'PC-A',503),
      learned:['North-south traffic reached the proxy. The missing east-west path kept every worker out of the ready pool.'],
    },
    {
      id:'connect',kind:'task',title:'Reopen the internal path',support:'guided',settings:['catalog'],commands:[page(false,'PC-B')],
      body:['A second client can check the service after the repair. Restore only the missing route.'],
      goal:'Set Catalog to Private route and apply. Sweep pool. Open intake from PC-B.',
      done:c=>read(c,'sweep')?.ok && pageRead(c,'PC-B',200),
      learned:['The catalog path is available again. The shared proxy can send new requests to either zone.'],
    },
    {
      id:'zonal',kind:'task',title:'Cut one zone at a time',support:'guided',
      body:['East has four ready workers and West has two. Both zones handle traffic, an active-active arrangement. Each worker serves 90 requests per second. The clinic needs 225 at peak.',
        'Each drill starts with the same installation. When East fails only West is left, and vice versa.'],
      predict:question('Which failure leaves too little capacity?','Losing West.','Losing East.',
        'Two workers in West provide only 180 requests per second. East can deliver 360.',1,'surviving-zone'),
      goal:'Run Lose East and Lose West. Check the remaining capacity each time.',
      done:c=>read(c,'east')?.capacity===180 && read(c,'east').list.some(r=>r.status===503) && read(c,'west')?.ok,
      learned:['Losing East left a shortfall of 45 requests per second. A surplus in East cannot help after that whole zone is gone.'],
    },
    {
      id:'balance',kind:'task',title:'Move one worker',support:'guided',settings:['east','west'],
      body:['Use horizontal scaling to change the number of workers in each zone. Divide 225 by 90. Round 2.5 up to three workers per surviving zone. There is no need to add to the total.'],
      goal:'Set East and West to three workers each, apply the plan and repeat both zone failures.',
      done:c=>config(c).east+config(c).west===6 && read(c,'east')?.ok && read(c,'west')?.ok,
      learned:['Either zone can now serve 270 requests per second. Both tests passed at the original worker cost.'],
    },
    {
      id:'region',kind:'task',title:'Two clocks at 10:00',support:'guided',
      body:['The reserve region is passive. It receives copies and only takes traffic after promotion. Lose the region just before a scheduled copy at 10:00.',
        'The recovery time objective (RTO) allows 120 seconds to restore service. The recovery point objective (RPO) allows at most five minutes of lost work. Look at the first successful request and the records it recovered.'],
      goal:'Run Lose region. Compare the outage length with the last recovered timestamp.',
      done:c=>read(c,'region')?.worked && read(c,'region').through==='09:45' && read(c,'region').seconds===285,
      learned:['The reserve restored service in 285 seconds. The last recovered admission was at 09:45. The interruption and the 15-minute gap both exceeded their limits.'],
    },
    {
      id:'copy',kind:'task',title:'Save newer records',support:'guided',settings:['interval'],
      body:['Our copy jobs complete on schedule. A failure just before the next copy can cost nearly a full interval of new admissions. Shorter intervals use more resources.'],
      predict:question('Will copying every five minutes also start the cold reserve faster?','Yes, both clocks shrink together.','No, activation time stays the same here.',
        'More frequent copies protect recent records. This exercise models startup time independently.',1,'two-limits'),
      goal:'Set Copy every to 5 min. Apply and run Lose region again.',
      done:c=>read(c,'region')?.worked && read(c,'region').through==='09:55' && read(c,'region').seconds===285,
      learned:['The 09:55 copy now meets the data loss limit. Service still took 285 seconds to return.'],
    },
    {
      id:'warm',kind:'task',title:'Start a warmer reserve',support:'guided',settings:['standby'],
      body:['A cold site needs substantial setup. A warm site has some equipment ready. A hot site keeps the service ready to take over quickly. The listed costs and activation times belong to this provider.',
        'Detection takes 30 seconds and switching at the clinic proxy takes 15 seconds. The remaining 75 seconds are available for activation.'],
      goal:'Choose the least expensive standby that fits the time limit. Apply and run Lose region.',
      done:c=>read(c,'region')?.ok && budget(c),
      learned:['The warm site needed 45 seconds to activate. With detection and switching, the reserve served both desks at 90 seconds. The total was 36 credits.'],
    },
    {
      id:'survey',kind:'task',title:'Before the relief shift',support:'supported',fresh:fresh('P','practice'),
      body:['Another clinic has a smaller peak but less time to recover. The plan is under budget and users report no failures today. Take readings before changing anything.'],
      goal:'Sweep the pool, test both zone failures and lose the region. Compare each result with the new limits.',
      hints:ladder('Which results depend on the number of workers in the surviving zone?',
        'A warm reserve can be too slow at this clinic. Look at the copy time separately.',
        'Run the four tests in Recovery drill. Losing East leaves only one West worker. Compare 90 s with 70 s and 15 min with 10 min.'),
      done:c=>read(c,'sweep')?.ok && read(c,'east')?.capacity===90 && read(c,'west')?.ok && read(c,'region')?.worked,
      learned:['The ordinary requests passed. West needs another worker. The last copy is too old and the reserve is too slow.'],
    },
    {
      id:'repair',kind:'task',title:'A tighter handover',support:'supported',settings:all,proof:recoveryProof,
      body:['Choose an arrangement that can survive either zone loss, restore service within 70 seconds and limit lost work to ten minutes. Stay within 34 credits.'],
      goal:verify('P'),done:proved,hints:ladder('Check the two zone capacities separately. Then subtract detection and switching from the recovery deadline.',
        'Each zone must carry 155 requests per second. The reserve has 25 seconds to activate.',show('P')),
      learned:['Two workers per zone met the peak. The hot site opened after 55 seconds in total. Copies every ten minutes kept the design inside the budget.'],
    },
    {
      id:'proxy',kind:'task',title:'When the proxy itself is down',support:'supported',fresh:fresh('P','web-off'),proof:recoveryProof,
      body:['A later report says that neither the health page nor intake can open. The provider plan was unchanged. The proxy runs nginx on SRV. Compare a failed connection with an HTTP 503.'],
      goal:'Restore the clinic proxy. '+verify('P'),done:proved,
      hints:ladder('A worker problem can still return an HTTP response. A closed listener cannot.',
        'Try curl -i '+healthUrl(BENCH.P)+' on PC-A and systemctl status nginx on SRV.',
        'On SRV run systemctl start nginx. '+verify('P')),
      learned:['The client could not start a connection to the proxy. Restarting nginx restored the listener. Every provider drill then succeeded.'],
    },
    makeTransfer('C','probe'),
  ],
  summary:['Separate the client path from internal dependencies. Test every eligible worker.',
    'Active-active zones still need capacity after either one fails. Check each outage independently.',
    'Prove the time to reopen and the age of the recovered data with the same plan.'],
};
