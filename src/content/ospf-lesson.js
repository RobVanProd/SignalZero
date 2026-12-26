import { neighborState } from '../engine/ospf.js';
import { lookup } from '../engine/routing.js';
import { parseIp as ip } from '../engine/ipv4.js';
import { TRANSIT } from './network-bench.js';
import { BENCH } from './bench.js';
import { OSPF_CALLS, ospfClock, policyHeld, serves, staleRoute } from './ospf-bench.js';
import { healthUrl, webReady } from './service-bench.js';
import { change, echo, end, fresh, ladder, line, pc, port, question, reading, rotateCase, saw } from './lesson-prompts.js';

const { A, P } = BENCH;
const neighbor = id => line(id,'show ip ospf neighbor',['neighbor','Find the router ID, the FULL state and the peer’s transit address.']);
const route = id => line(id,'show ip route',['O','An installed OSPF route. The brackets show administrative distance, then cost.']);
const iface = (id,port) => line(id,'show ip ospf interface ' + port,[port,'Compare the area, hello interval and dead interval across this link.']);
const pair = [neighbor('R1'),neighbor('R2')];
const routes = [route('R1'),route('R2')];
const timers = [iface('R1','g0/1'),iface('R2','g0/0')];
const clock = 'Use +60 s on the lab clock to allow the routers to exchange information.';
const tests = v => [...pair,...routes,echo('PC-B',v.SRV),pc('curl -i ' + healthUrl(v),
  ['-i','Verify that PC-A can reach DNS and get an HTTP 200 from the named service.'])];
const verify = v => 'On both routers read show ip ospf neighbor and show ip route. On PC-B ping ' + v.SRV +
  '. On PC-A use curl -i ' + healthUrl(v) + '.';
function repair(v,fault) {
  switch (fault) {
    case 'timers':return [...change('R2'), port('R2','g0/0','The link to R1.'),
      line('R2','no ip ospf hello-interval',['no','Remove the override. The hello interval returns to 10 seconds, the derived dead interval to 40.']),end('R2')];
    case 'passive':return [...change('R1'),line('R1','router ospf 11',['11','Edit R1’s existing OSPF process. Its ID is local to R1.']),
      line('R1','no passive-interface g0/1',['no passive-interface','Let this link exchange OSPF messages. Leave the desk interface passive.']),end('R1')];
    case 'missing':return [...change('R2'),port('R2','g0/1','R2’s server-facing interface.'),
      line('R2','ip ospf 27 area 0',['27','R2’s process number.'],['area 0','Include the connected server network in the backbone area.']),end('R2')];
    case 'static':return [...change('R1'),line('R1','no ' + staleRoute(v),
      ['no','Remove only the obsolete route.'],[v['PC-B'],'This old next hop belongs to a PC. It cannot route to the server.']),end('R1')];
  }
}
const full = (eng,id) => neighborState(eng,eng.s.devices[id],id === 'R1' ? 'R2' : 'R1') === 'FULL';
const both = eng => full(eng,'R1') && full(eng,'R2');
const peerPass = (c,id) => saw(c,'ospf-read',id,e => e.what === 'peer' && e.ok && e.changeSeq === c.eng.s.changeSeq) && full(c.eng,id);
const sawBoth = c => ['R1','R2'].every(id => peerPass(c,id));
const inspected = (c,dev,re) => c.events.some(e => e.type === 'command' && e.host === dev && !e.unknown && re.test(e.line));
const sawTimers = c => inspected(c,'R1',/^sh(?:ow)? ip ospf int(?:erface)? g\w*0\/1$/i) && inspected(c,'R2',/^sh(?:ow)? ip ospf int(?:erface)? g\w*0\/0$/i);
const link = line('R1','ping ' + TRANSIT.A.r2, ['ping','Ask the directly connected transit peer for a reply. No learned route is required.']);
const hasRoute = (c,id) => saw(c,'ospf-read',id,e => e.what === 'route' && e.ok && e.changeSeq === c.eng.s.changeSeq) && serves(c.eng,id);
const sent = (c,host) => saw(c,'ping',host,e => e.ip === ip(c.v.SRV) && !e.ok && e.changeSeq === c.eng.s.changeSeq);

export function ospfProof(c) {
  const { v,eng } = c;
  const peers = id => reading(c,'FULL neighbor',id,'ospf-read',e => e.what === 'peer',
    e => e.ok && full(eng,id),
    'Compare the link, area, hello and dead intervals and passive settings. Let time pass and read again.');
  const entry = id => reading(c,'O · ' + (id === 'R1' ? v.far.net : v.lan.net),id,'ospf-read',e => e.what === 'route',
    e => e.ok && serves(eng,id) && policyHeld(eng,id) && !eng.s.devices[id].routes.length,
    'Verify the installed route covers the far LAN. Keep the planned timers, area and passive LAN policy. Remove any temporary static routes.');
  return [peers('R1'),peers('R2'),entry('R1'),entry('R2'),
    reading(c,'Ping ' + v.SRV,'PC-B','ping',e => e.ip === ip(v.SRV), e => e.ok && c.reaches('PC-B','SRV'),
      'Test again after the routes in both directions have appeared.'),
    reading(c,'Health page · HTTP 200','PC-A','http',e => e.url === healthUrl(v),
      e => e.status === 200 && webReady(c), 'The named page needs both a working lookup and a path for the reply.')];
}
const ready = c => ospfProof(c).every(t => t.state === 'pass');
const explanations = {
  timers:'The two ends heard incompatible timers. They never became neighbors, even though one could ping the other.',
  passive:'R1 advertised no Hellos on the transit link. Passive mode belongs on the endpoint LANs in this plan.',
  missing:'The neighbors reached FULL. R2 had no server LAN in OSPF to advertise, so R1 could not learn it.',
  static:'Both neighbors were FULL and R1 learned the prefix. A static route for that same prefix won by administrative distance.',
};
function explainRepair(v,fault) {
  const cmds = repair(v,fault);
  return 'On ' + cmds[0].dev + ' use ' + cmds.map(c => c.text).join(', ') + '. ' + clock + ' ' + verify(v);
}
function makeTransfer(site,fault) {
  const v = BENCH[site];
  return {
    id:'transfer', kind:'task', title:'The branch is dark at ' + v.name, support:'independent', diagram:'docs', fresh:fresh(site,'transfer'),
    ticket:'The transit cable tests good. The desks cannot open the branch page. One routing change went live overnight.',
    body:['Check the two routers against the plan. Keep the user LANs passive. Use the clock after a change. Tests made before the routes appear need to be repeated.'],
    goal:verify(v), focus:'R1', proof:ospfProof,done:ready,
    learned:['Both routers are exchanging information, each has selected its OSPF route to the opposite LAN, and the clients can use the service.'],
    explain:{q:'Where did the path break? Cite one reading about the neighbors and one about the route actually in use. How did you prove recovery?'},
    check:{q:'Which condition caused the outage?', options:Object.entries(OSPF_CALLS).map(([id,text]) =>
      ({text:text + '.',fault:id,why:explanations[fault]}))},
    reveal:{[fault]:explanations[fault] + ' ' + explainRepair(v,fault)},
  };
}

export const OSPF_REMEDIES = {
  'ospf-choice':{title:'FULL is one milestone',body:[
    'FULL means the neighbors have synchronized their link-state information. It takes time to compute a path. A network that nobody advertised will still be missing.',
    'For two entries covering the same prefix, default administrative distance favors a static route (1) over OSPF (110). Use the live routing table to see what won.',
  ]},
  'ospf-hello':{title:'Who hears a Hello?',body:[
    'The transit interfaces must send and accept Hellos. Compare their area, timers and network. Process numbers are local and may differ.',
    'A passive endpoint interface can still contribute its prefix to OSPF. It will never form a neighbor there. Use a passive interface on a client floor and an active one on this router link.',
  ]},
};

export const OSPF_LESSON = {
  id:'L10', code:'APPRENTICESHIP · LESSON 10', service:'ospf', title:'After the hello', clock:ospfClock,
  short:'OSPF', subtitle:'Follow a route from neighbor discovery to the table', minutes:30,
  prepares:['M12','M25','M40'], objectives:['2.1','5.3','5.5'],
  objectiveNotes:{'2.1':'OSPF, convergence and administrative distance','5.3':'Distinguish a missing route from a preferred wrong route','5.5':'Interface, neighbor and route readings'},
  faults:Object.keys(OSPF_CALLS), cases:OSPF_CALLS, draw:rotateCase(['C','D'],OSPF_CALLS), makeTransfer,
  plan:site => {
    const v = BENCH[site], t = TRANSIT[site];
    return [
      ['R1','Process 11, router ID 10.255.0.1. Desks on Gi0/0 ' + v.lan.net + '/' + v.lan.len + '.'],
      ['R2','Process 27, router ID 10.255.0.2. Servers on Gi0/1 ' + v.far.net + '/' + v.far.len + '.'],
      ['Transit',t.cidr + '. R1 Gi0/1 ' + t.r1 + ' to R2 Gi0/0 ' + t.r2 + '. Hello 10 s, dead 40 s.'],
      ['OSPF','All three networks in area 0. Both LANs passive. Transit active. No static routes.'],
      ['Service',v.SRV + ' · ' + healthUrl(v)],
    ];
  },
  steps:[
    {
      id:'intro', kind:'explain', title:'Who told R1 about the servers?', fresh:fresh('A'),
      body:['In Lesson 4 we told each router where to send a packet. When a link changes, someone has to update those static instructions.',
        'Open Shortest Path First (OSPF) lets routers learn the network from one another. The routers send Hello messages, share a description of their links, then each calculates its own best paths.',
        'Start with a working branch, then watch it come up from a cold start. The lab clock pauses between commands. Use its buttons to advance the network at your pace.'],
    },
    {
      id:'healthy', kind:'task', title:'Two routers, one area', support:'guided',
      body:['R1 and R2 share a small transit network. Area 0 is the backbone where they exchange link information. A unique router ID identifies each speaker. The process number is local to that router.',
        'A Hello every 10 seconds tells the peer the router is still there. If no valid Hello arrives within 40 seconds, the dead timer expires. The two ends must agree on both intervals.'],
      predict:question('Can local process 11 and process 27 become neighbors?', 'Yes, if area and link settings agree', 'No, both must use 11',
        'The process number belongs to the local configuration. The area number travels in OSPF messages.',0,'ospf-hello'),
      goal:'Inspect the two transit interfaces, then check the neighbor on both routers. Look for FULL.',
      commands:[...timers,...pair],done:c => sawTimers(c) && sawBoth(c),
      learned:['FULL means these two routers synchronized their link-state databases. DR and BDR are the designated router and its backup on this Ethernet segment. They help organize the exchange.'],
    },
    {
      id:'routes', kind:'task', title:'See what each router chose', support:'guided', proof:ospfProof,
      body:['In show ip route, C is directly connected and O is an installed OSPF path. R1 needs a path to the server LAN. R2 needs one back to the desks.',
        'An entry marked [110/2] gives two different numbers. The first is administrative distance, used to choose a source for a prefix. The second is the path cost OSPF calculated.'],
      goal:verify(A),commands:tests(A),done:ready,
      learned:['R1 forwards to ' + TRANSIT.A.r2 + '. R2 sends replies to ' + TRANSIT.A.r1 + '. The application test uses both routing tables.'],
    },
    {
      id:'sync', kind:'task', title:'Stop at the first FULL', support:'guided', fresh:fresh('A','cold'), hold:both,
      body:['This is the same branch just after startup. On this Ethernet segment, the routers first hear each other, then elect a designated router and exchange database information.',
        'Advance with +60 s. This step pauses automatically at the first FULL on both routers. Read the transition log in Network and the tables on R1 and R2.'],
      predict:question('Will the new OSPF routes already be installed at the first FULL in this lab?', 'Yes, immediately', 'No, the calculation still has to run',
        'Here a change starts a five-second delay before shortest path first (SPF) runs. Different platforms and configurations have different delays.',1,'ospf-choice'),
      goal:'Advance to FULL. Check both neighbors, read R1’s table and try PC-B’s ping while the clock is held.',
      commands:[...pair,route('R1'),echo('PC-B',A.SRV)],
      done:c => sawBoth(c) && saw(c,'ospf-read','R1',e => e.what === 'route' && !e.ok && e.t === c.eng.s.t) &&
        !serves(c.eng,'R1') && sent(c,'PC-B') && c.events.some(e => e.type === 'lab-clock'),
      learned:['The routers agree about the topology. Their tables still lack the remote prefixes. This is a moment during convergence. Do not change a good cable to fix it.'],
    },
    {
      id:'spf', kind:'task', title:'Let the calculation run', support:'guided',
      body:['Advance another 10 seconds. Use the log to find the instant that routes appeared. A routing protocol converges as routers update their view of the network after a change.'],
      goal:'Use +10 s. Check the O routes in both tables and repeat the exact same ping.',
      commands:[...routes, echo('PC-B',A.SRV)],
      done:c => hasRoute(c,'R1') && hasRoute(c,'R2') && c.verified('PC-B',A.SRV),
      learned:['The same request now succeeds without a single configuration change. Time was the missing ingredient.'],
      check:question('Which observation shows R1 has selected a route learned from this peer?', 'An O entry for the remote prefix','A FULL neighbor',
        'The O entry is in the forwarding decision. FULL alone describes the adjacency.',0,'ospf-choice'),
    },
    {
      id:'mismatch', kind:'task', title:'The peer answers a ping', support:'guided', fresh:fresh('A','timers'),
      ticket:'A contractor shortened R2’s Hello interval. The transit addresses still work. The branch page does not.',
      body:['Compare the link ping with the neighbor table. Check the intervals on each physical end. This network has already run for 90 seconds.'],
      predict:question('Does a successful ping to the other router prove OSPF works?', 'Yes','No',
        'IP can deliver a local echo while OSPF rejects incompatible Hello messages.',1,'ospf-hello'),
      goal:'On R1 ping the transit peer, read the neighbor list and compare both OSPF interface reports.',
      commands:[link,neighbor('R1'),...timers],
      done:c => c.verified('R1',TRANSIT.A.r2) && saw(c,'ospf-read','R1',e => e.what === 'peer' && !e.ok) && sawTimers(c) && !both(c.eng),
      learned:['R2 says Hello 5, Dead 20. R1 says Hello 10, Dead 40. Sending more pings cannot make those settings agree.'],
    },
    {
      id:'align', kind:'task', title:'Match the timers', support:'guided', proof:ospfProof,
      body:['Remove R2’s interface override. After end, advance the clock by 60 seconds before collecting evidence. An early reading must be repeated.'],
      goal:verify(A), commands:[...repair(A,'timers'),...tests(A)],done:ready,
      learned:['Both routers now accept the Hellos. The remote LANs appear in the tables again. Every service check belongs to the repaired network.'],
    },
    {
      id:'choice', kind:'task', title:'FULL and still offline', support:'guided', fresh:fresh('A','static'),
      body:['An old static route on R1 covers the same server LAN as the route learned over OSPF. Its next hop is PC-B. That computer does not forward other hosts’ traffic.',
        'Compare the selected S entry in show ip route with the OSPF offer in the transition log. Both cover /24. The default static distance is 1. The OSPF distance is 110.'],
      predict:question('Which source wins for the same prefix?', 'The static route with distance 1', 'OSPF with distance 110',
        'Lower administrative distance wins for the same prefix. The router then forwards by longest matching prefix among installed routes.',0,'ospf-choice'),
      goal:'Read the R1 neighbor and table. Try a ping from PC-A and see which device receives the frame.',
      commands:[neighbor('R1'),route('R1'),echo('PC-A',A.SRV)],
      done:c => peerPass(c,'R1') && saw(c,'ospf-read','R1',e => e.what === 'route' && !e.ok) &&
        lookup(c.eng.routes('R1').table,ip(A.SRV))?.type === 'S' && sent(c,'PC-A'),
      learned:['The old entry can be installed because its next hop belongs to a connected network. That tells us nothing about the PC’s ability to forward the frame.'],
    },
    {
      id:'prefer', kind:'task', title:'Remove the stale entry', support:'guided',proof:ospfProof,
      body:['Remove just this obsolete route. Both neighbors are already FULL, so the learned path can take over immediately.'],
      goal:verify(A),commands:[...repair(A,'static'),...tests(A)],done:ready,
      learned:['A static route can also serve as a backup. In that design its administrative distance must be higher than the preferred source for the same prefix. Try F08 to test a backup.'],
    },
    {
      id:'passive',kind:'task',title:'One port should speak',support:'supported',diagram:'docs',fresh:fresh('P','passive'),focus:'R1',proof:ospfProof,
      ticket:'R1 has no neighbor. A policy change marked both of its ports passive.',
      body:['A passive interface participates in OSPF without sending Hellos. That lets the router advertise a connected client network to peers on a different interface. Only the transit port should speak here.',
        'Use router ospf with R1’s local process number. Apply no passive-interface to its transit port. ' + clock],
      hints:ladder('The desk LAN should be advertised but has no other router. The transit link must exchange Hellos.',
        'Check show ip protocols and show ip ospf interface g0/1 on R1. Confirm the local process ID in the plan.',explainRepair(P,'passive')),
      goal:verify(P),done:ready,learned:[explanations.passive],
    },
    {
      id:'advertise',kind:'task',title:'A missing network',support:'supported',diagram:'docs',fresh:fresh('P','missing'),focus:'R2',proof:ospfProof,
      ticket:'The adjacency is FULL. R2 has its own server network connected, but R1 never learned it.',
      body:['Compare show ip ospf interface brief with the two LANs in the plan. An interface can be up while absent from OSPF.',
        'Use the interface command ip ospf followed by R2’s process number and area 0 to include the LAN. The passive setting already exists. ' + clock],
      hints:ladder('Look at the router closest to the missing destination. It must advertise that network.',
        'On R2 compare show ip interface brief and show ip ospf interface brief. Look for Gi0/1.',explainRepair(P,'missing')),
      goal:verify(P),done:ready,learned:[explanations.missing],
    },
    makeTransfer('C','timers'),
  ],
  summary:['Separate physical reachability, neighbor formation, route selection and application service.',
    'Use both ends of a link to check timers. Keep the user LANs passive and advertise their networks.',
    'Wait for convergence when appropriate, then prove the selected path in each direction.'],
};
