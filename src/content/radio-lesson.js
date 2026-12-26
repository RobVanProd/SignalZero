import { parseIp as ip } from '../engine/ipv4.js';
import { evaluateRadio } from '../engine/wireless.js';
import { pendingRadio } from '../game/wlan.js';
import { CALLS, surveyPoints } from './radio-bench.js';
import { BENCH } from './bench.js';
import { healthUrl, webReady } from './service-bench.js';
import { fresh, ladder, line, pc, question, reading, rotateCase, saw } from './lesson-prompts.js';

const {A,P} = BENCH;
const adapter = pc('netsh wlan show interfaces',
  ['wlan','Inspect the wireless LAN adapter.'],['show interfaces','Read association state, network name, channel and the negotiated link rate.']);
const page = (v,id='PC-A') => line(id,'curl -i '+healthUrl(v),
  ['-i','Include the HTTP status. Look for 200 from the named service.'],
  [id,id==='PC-A'?'The mobile client uses the AP.':'This wired client reaches the same server through the same switch.']);
const tests = v => [adapter,page(v),page(v,'PC-B')];
const plan = site => [
  ['SW1 + AP','PC-A uses the integrated access point at the lobby desk. PC-B uses Ethernet. Both clients use fixed addresses.'],
  ['Network','HMN-Clinic. PC-A has WPA2 credentials. Keep WPA3 available for newer clients.'],
  ['Channel',site==='A'?'2.4 GHz only · busy ≤ 35% · useful traffic ≥ 35 Mb/s.':'Dual band · busy ≤ 35% · useful traffic ≥ 100 Mb/s.'],
  ...(site==='A' ? [] : [['Coverage','At the wall and dispatch, both directions must reach −67 dBm. The outdoor receiver must hear at most −77 dBm.']]),
  ['Server','SRV · '+BENCH[site].SRV+' · DNS and '+healthUrl(BENCH[site])],
];
const sample = (c,id,ok=()=>true) => saw(c,'floor-reading','Survey',e =>
  e.changeSeq===c.eng.s.changeSeq && e.point===id && ok(e));
const connected = c => saw(c,'wlan-status','PC-A',e => e.changeSeq===c.eng.s.changeSeq);
const wired = c => saw(c,'http','PC-B',e => e.changeSeq===c.eng.s.changeSeq && e.status===200 &&
  e.url===healthUrl(c.v) && e.ip===ip(c.v.SRV) && !e.insecure);
const undone = c => pendingRadio(c.eng.s.wlan);

export function surveyProof(c) {
  const cell=c.eng.s.wlan, rf=evaluateRadio(cell);
  const takes = cell.walk ? surveyPoints : surveyPoints.slice(0,1);
  const notes = {
    desk:'Check both client profiles, airtime and useful rate at this position.',
    wall:'Check both directions against −67 dBm. A stronger AP cannot raise the client’s transmit power.',
    dispatch:'Read the weaker direction at the far desk. −70 dBm is weaker than −67 dBm.',
    street:'The street must hear −77 dBm or less. A smaller negative number such as −70 is louder.',
  };
  return [
    reading(c,'Associated','PC-A','command',e=>!e.unknown && /^netsh\s+wlan\s+show\s+interfaces?$/i.test(e.line),
      ()=>connected(c) && rf.link.up,'Compare the saved SSID and WPA2 support with the AP’s live settings.'),
    ...takes.map(({id,name})=>reading(c,name,'Survey','floor-reading',e=>e.point===id,
      e=>e.ok && !undone(c) && (id!=='desk' || rf.capacity && rf.identity),
      undone(c)?'Apply or discard the draft first.':notes[id])),
  ];
}
export function radioProof(c) {
  const url = healthUrl(c.v);
  const http = id => reading(c,'Health page · HTTP 200',id,'http',e=>e.url===url,
    e=>e.ok && !e.insecure && e.status===200 && e.ip===ip(c.v.SRV) && (id==='PC-A' ? webReady(c) : c.reaches('PC-B','SRV')),
    'Check the name and path. Try the other desk to separate a shared problem from the wireless link.');
  return [...surveyProof(c),http('PC-A'),http('PC-B')];
}
const ready = c => !undone(c) && radioProof(c).every(t=>t.state==='pass');
const verify = v => 'In Radio survey measure PC-A, the wall, dispatch and the street. On PC-A read netsh wlan show interfaces. On both desks run curl -i '+healthUrl(v)+'.';
const reasons = {
  profile:'The saved network name matched. PC-A supports WPA2, so it could not join a WPA3-only AP.',
  name:'The name PC-A saved was missing from the air. Its profile could not join the setup network.',
  overlap:'An 80 MHz channel included the other transmitter. The link rate looked high, but too little airtime remained for useful work.',
  weak:'The AP reached the nearby desk. At dispatch the weaker downlink fell below −67 dBm.',
  spill:'Indoor signal levels passed. The street heard more than the allowed level. The extra AP power did nothing to strengthen a client’s reply.',
  'dns-off':'Both desks lost name resolution. The AP was healthy. Restoring the DNS service let both clients reach the page by name.',
};
export { reasons as radioEffects };
function reveal(site,fault) {
  const change = {
    profile:'Keep the managed HMN-Clinic profile and set Personal security to WPA2/WPA3.',
    name:'Restore the HMN-Clinic network name.',
    overlap:'Try primary channel '+(site==='C'?44:36)+' with a width of 40 MHz.',
    weak:'Raise AP power to 14 dBm.',
    spill:'Reduce AP power to 14 dBm.',
    'dns-off':'On SRV use systemctl status named and systemctl start named. Leave the controller alone.',
  };
  return reasons[fault]+' '+change[fault]+' '+(fault==='dns-off'?'':'Apply the settings. ')+verify(BENCH[site]);
}

function makeTransfer(site,fault) {
  const v=BENCH[site];
  return {
    id:'transfer',kind:'task',title:'Sign off the new lobby at '+v.name,support:'independent',
    diagram:'docs',fresh:fresh(site,'transfer'),focus:'PC-A',
    ticket:'The move team cannot sign off the lobby. One change is needed. Check the whole site, including the wired desk.',
    body:['Use the site plan, your own console tests and the survey instrument. A report from a mobile user can have a cause outside the AP.'],
    goal:verify(v),proof:radioProof,done:ready,
    learned:['The AP accepts the mobile desk, satisfies both radio limits and reaches the named service. Both desks returned HTTP 200 after the last change.'],
    explain:{q:'Which reading distinguished the fault from another possible cause? Describe what you changed and why you tested both desks.'},
    check:{q:'What failed at this site?',options:Object.entries(CALLS).map(([id,text])=>({text:text+'.',fault:id,why:reasons[fault]}))},
    reveal:{[fault]:reveal(site,fault)},
  };
}

export const RADIO_REMEDIES = {
  'air-rate':{title:'Where the airtime goes',body:[
    'The adapter reports the physical rate while a station is sending. A station must wait for other transmissions. Headers, acknowledgments and retries consume more time.',
    'Look at the frequency range covered by a channel. A wide channel can include a busy neighbor even when the two primary channel numbers are different.',
  ]},
  'air-path':{title:'Follow both directions',body:[
    'Received power is expressed relative to one milliwatt. A more negative dBm reading is weaker. For instance, −64 dBm is louder than −70 dBm.',
    'The access point and the client have separate transmitters. Raising AP power changes what the client hears. The client still has its own power limit.',
  ]},
};

export const RADIO_LESSON = {
  id:'L11',code:'APPRENTICESHIP · LESSON 11',service:'radio',short:'Wi-Fi',title:'Both sides of the air',
  subtitle:'Separate a wireless fault from a service failure',minutes:25,
  prepares:['M21','M31','M32','M33','M34','M35'],objectives:['2.3','5.3','5.4','5.5'],
  objectiveNotes:{'2.3':'Profiles, channel blocks and two-way coverage','5.3':'Compare a wired peer using the same service',
    '5.4':'Separate the negotiated rate from useful throughput','5.5':'Wireless interface and service checks'},
  faults:Object.keys(CALLS),cases:CALLS,draw:rotateCase(['C','D'],CALLS),makeTransfer,plan,
  steps:[
    {
      id:'intro',kind:'explain',title:'The caller is on Wi-Fi',fresh:fresh('A'),
      body:['PC-A uses a wireless access point (AP). The radio and SW1 share one box. PC-B has an Ethernet cable to that box. The two desks have the same gateway and use the same clinic service.',
        'Use PC-B as a comparison. If it works while PC-A fails, concentrate on what differs between them. If both fail, start looking for a dependency they share.',
        'You will test a working installation, change the radio deliberately, then take an unfamiliar call. All changes stay on this practice floor.'],
    },
    {
      id:'baseline',kind:'task',title:'Read a working link',support:'guided',commands:tests(A),
      body:['The service set identifier (SSID) is the name a client uses to select a network. Association joins the access point. This site already enrolled PC-A with WPA2. Its address is fixed.',
        'An adapter can be connected while a service is down. Prove the named application from each desk.'],
      predict:question('Does “connected” prove the clinic page will open?','Yes, the AP tested the server','No, I still need to test the service',
        'Association is local. The page also needs DNS, routing and HTTPS.',1),
      goal:'Read the wireless adapter on PC-A. Open the health page on both desks and look for HTTP 200.',
      done:c=>connected(c) && wired(c) && webReady(c),
      learned:['PC-A lists HMN-Clinic, WPA2 and channel 6. PC-B gets to the same page without a radio. Keep that comparison in mind.'],
    },
    {
      id:'disconnect',kind:'task',title:'Leave one client behind',support:'guided',
      body:['This site has older and newer clients. A transition profile lets the older client use WPA2 and a capable client use WPA3. A WPA3-only policy would require migrating the older client first.',
        'Test that change here. The security setting changes on the AP, while PC-A keeps its enrolled profile.'],
      predict:question('Which desk should still open the page with the AP set to WPA3 only?','PC-B on Ethernet','Both desks',
        'Changing wireless admission affects the mobile client. The wired link has no such dependency.'),
      goal:'Open Radio survey. Choose WPA3 and Apply. Return to the lab, read the adapter again, then check the page from PC-B.',
      commands:[adapter,page(A,'PC-B')],
      done:c=>!undone(c) && c.eng.s.wlan.config.mode==='WPA3' && wired(c) &&
        saw(c,'wlan-down','PC-A',e=>e.changeSeq===c.eng.s.changeSeq),
      learned:['PC-A could see no usable association. The working wired request showed that the shared server could still answer.'],
    },
    {
      id:'restore',kind:'task',title:'Bring back the mobile desk',support:'guided',commands:[adapter,page(A)],
      body:['The controller separates a draft from the live radio. A preview lets you try a setting without interrupting service. Apply makes it live.'],
      goal:'Set Personal security to WPA2/WPA3 and Apply. Read PC-A’s association and test its health page again.',
      done:c=>!undone(c) && evaluateRadio(c.eng.s.wlan).identity && connected(c) && webReady(c),
      learned:['The adapter reports WPA2 because that is what this client selected. The AP also offers WPA3 to modern clients. A real site may require a stricter policy.'],
    },
    {
      id:'share',kind:'task',title:'A strong but slow connection',support:'guided',fresh:fresh('A','crowded'),
      body:['A radio shares airtime with stations on the same channel. High signal strength can coexist with a long wait to transmit.',
        'The adapter reports the physical link rate. The survey estimates how much useful data arrives after contention, overhead and retries.'],
      predict:question('Does a 72.2 Mb/s link leave 72.2 Mb/s for an application?','Yes, when signal is strong','No, the client must share airtime',
        'Even a strong station has to wait its turn and exchange control messages.',1,'air-rate'),
      goal:'Read the adapter. In Radio survey, measure PC-A before changing anything. Compare busy time with the useful rate.',
      commands:[adapter],done:c=>connected(c) && sample(c,'desk',e=>e.busy>80 && e.channel===1),
      learned:['Ticketing occupies channel 1. The adapter reports 72.2 Mb/s, but with 88% busy time the model estimates only 5 Mb/s of useful data.'],
    },
    {
      id:'narrow',kind:'task',title:'Find room between two neighbors',support:'guided',commands:tests(A),proof:radioProof,
      body:['In this 2.4 GHz plan the 20 MHz channels centered on 1, 6 and 11 do not overlap. Ticketing uses 1. The café uses 11. Channel 3 overlaps channel 1 even though its number differs.',
        'Use the spectrum bars to compare channel 3 with channel 6. Keep a 20 MHz width. Only a measurement on the deployed radio counts.'],
      goal:'Apply channel 6. Measure PC-A, read the adapter and test the page on both clients.',
      done:ready,learned:['The link rate stayed at 72.2 Mb/s. The clear block raised the useful estimate to 42 Mb/s.'],
    },
    {
      id:'width',kind:'task',title:'The fastest rate on the screen',support:'guided',fresh:fresh('P','overlap'),
      body:['This lobby can use 5 GHz. Its current 80 MHz block spans four 20 MHz channels. Another radio occupies part of that space.',
        'Use the center of the diagram to see which blocks overlap. The first channel number is only the primary channel.'],
      predict:question('Could reducing width improve useful throughput?','Yes, if it avoids the busy part','No, a lower physical rate always carries less',
        'Clear airtime can outweigh the loss of peak rate. Measure again after narrowing.',0,'air-rate'),
      goal:'Read the current link rate on PC-A. Measure PC-A on the original 80 MHz plan.',
      commands:[adapter],done:c=>connected(c) && sample(c,'desk',e=>e.width===80 && e.busy>70),
      learned:['A 433.3 Mb/s link shares its block with the mobile clinic. The site needs at least 100 Mb/s of usable traffic.'],
    },
    {
      id:'clear',kind:'task',title:'Take the clearer half',support:'guided',commands:[adapter,page(P)],
      body:['In this plan a 40 MHz channel uses either 36 and 40, or 44 and 48 together. The mobile clinic occupies channel 36. Select a block away from it.'],
      goal:'Apply primary channel 44 with a 40 MHz width. Measure PC-A again, read its adapter and check the page.',
      done:c=>!undone(c) && connected(c) && webReady(c) && sample(c,'desk',e=>e.width===40 && e.channel>=44 && e.ok),
      learned:['The lower link rate of 200 Mb/s now carries an estimated 117 Mb/s of useful data. The narrower block meets the application target.'],
    },
    {
      id:'edge',kind:'task',title:'One radio cannot speak for both',support:'guided',fresh:fresh('P','weak'),
      body:['dBm measures power relative to one milliwatt. A −60 dBm signal is stronger than −70 dBm. Every 3 dB is about a doubling or halving of power.',
        'The downlink travels from AP to client. The uplink is the reply. The client transmits at 14 dBm and the AP at just 6 dBm. Check both directions at the far desk.'],
      predict:question('If the AP transmits louder, what changes first?','The AP hears a stronger reply','The client hears the AP more clearly',
        'Changing one transmitter leaves the other transmitter at the same power.',1,'air-path'),
      goal:'Open Radio survey. Measure the service wall and dispatch at the existing 6 dBm.',
      done:c=>['wall','dispatch'].every(id=>sample(c,id,e=>e.power===6)),
      learned:['The service wall clears −67 dBm. At dispatch the client hears only −73 dBm even though the AP hears a −65 dBm reply.'],
    },
    {
      id:'loud',kind:'task',title:'Why maximum power can fail',support:'guided',
      body:['This lobby must keep the signal at the street at or below −77 dBm. The boundary is a site requirement. Signal strength never replaces authentication.'],
      predict:question('Which outdoor reading meets the site limit?','−72 dBm','−80 dBm',
        'More negative means weaker. −80 dBm is below the limit while −72 dBm exceeds it.',1,'air-path'),
      goal:'Apply 22 dBm. Measure dispatch and the street. Look at the uplink again.',
      done:c=>['dispatch','street'].every(id=>sample(c,id,e=>e.power===22)),
      learned:['Dispatch now hears −57 dBm. Its reply still arrives at −65 dBm. The street hears −71 dBm, too loud.'],
    },
    {
      id:'balance',kind:'task',title:'Meet the indoor and outdoor limits',support:'supported',proof:radioProof,
      body:['Find one power setting that works in both directions at both indoor stops and also satisfies the street limit. Test the clients after the last change.'],
      goal:verify(P),done:ready,
      hints:ladder('More negative dBm readings mean lower received power. Balance the far indoor desk against the street.',
        'At the far desk the client’s 14 dBm transmitter reaches the AP with 2 dB to spare.',
        'Set AP power to 14 dBm and Apply. '+verify(P)),
      learned:['Both sides of the indoor link meet the target. The street now hears −79 dBm.'],
    },
    {
      id:'shared',kind:'task',title:'A working radio and two failed pages',support:'supported',fresh:fresh('P','dns-off'),
      ticket:'The first caller was on Wi-Fi. Now the wired desk has called about the same page.',
      body:['A name lookup needs the wireless path on PC-A and the DNS server at SRV. A message about resolving a name can follow a failure of either one. Compare the two desks before changing the AP.'],
      goal:'Try curl -i '+healthUrl(P)+' on both desks. Check the adapter on PC-A. Read systemctl status named on SRV.',
      hints:ladder('PC-B uses no radio. Both desks use the same DNS service.','On SRV, named is the DNS service.',
        'Run netsh wlan show interfaces on PC-A. Run curl -i '+healthUrl(P)+' on both PCs. Use systemctl status named on SRV.'),
      done:c=>connected(c) && !c.eng.s.devices.SRV.services.named.active && c.ran('SRV',/^(?:sudo )?systemctl status named$/i) &&
        ['PC-A','PC-B'].every(id=>saw(c,'http',id,e=>e.url===healthUrl(P) && !e.ok && e.changeSeq===c.eng.s.changeSeq)),
      learned:['The clients have different first links. Both failed at a shared dependency. An AP change could have interrupted other clients without fixing the outage.'],
    },
    {
      id:'service',kind:'task',title:'Restore the shared dependency',support:'supported',proof:radioProof,
      body:['Bring DNS back on SRV. All measurements must follow the last change. Make sure the wireless installation still meets its contract.'],
      hints:ladder('A stopped resolver cannot answer even if the host is online.',
        'Use systemctl on the server. The unit is named.','On SRV use systemctl start named. '+verify(P)),
      goal:verify(P),done:ready,learned:['Both desks can use the clinic again. The original radio settings already met the floor plan.'],
    },
    makeTransfer('C','overlap'),
  ],
  summary:['Compare the same service on a wireless and a wired client. Check association before relying on an address.',
    'Read the whole channel block. The best application rate can come from a narrower channel with more clear airtime.',
    'Measure both directions at the far desk, test the boundary and repeat the named service after each change.'],
};
