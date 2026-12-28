import { BENCH } from './bench.js';
import { OFFER_FAULTS, deskPorts, offersReading, policyReady, selectedOffer } from './offers-bench.js';
import { healthUrl, leaseReady } from './service-bench.js';
import { parseIp } from '../engine/ipv4.js';
import { line, pc, enable, change, end, fresh, reading, question, ladder, rotateCase } from './lesson-prompts.js';

const sw=(text,...words)=>line('SW1',text,...words);
const renew=pc('ipconfig /renew',['/renew','With no lease, ask for offers. With a lease, request an extension from the chosen server.']);
const release=pc('ipconfig /release',['/release','Give up the old lease on this practice client so the next request starts with discovery.']);
const all=pc('ipconfig /all',['/all','Compare DHCP Server and Default Gateway. The relay and the server can have different addresses.']);
const trust=sw('show ip dhcp snooping',['snooping','Read the global switch setting, active VLANs, option 82 and the ports trusted for server messages.']);
const logs=sw('show logging | include DHCPOFFER',['show logging','Read switch messages.'],['| include DHCPOFFER','Limit output to dropped DHCP offers. Match source MAC with the MAC table.']);
const page=(v,id)=>line(id,'curl -i '+healthUrl(v),['curl -i','Read the status line from the clinic service. A working desk should see HTTP 200.']);
const plan=site=>{
  const {a,b,uplink,vlan}=deskPorts(site),v=BENCH[site];
  return [
    ['Access VLAN '+vlan,'PC-A (DHCP) on '+a+'. PC-B ('+v['PC-B']+') on '+b+'. Both need the clinic page.'],
    ['Relay','SW1 '+uplink+' leads to R1 Gi0/0 ('+v['R1-lan']+'). Only this port may receive server replies.'],
    ['Address service','SRV '+v.SRV+' is the sole issuer. The relay in this lab expects no option 82.'],
    ['Monitor','A dedicated analyzer copies selected DHCP messages from SW1. The analyzer cannot send traffic.'],
    ['Both desks',healthUrl(v)],
  ];
};
const now=(c,type,where)=>c.events.findLast(e=>e.type===type && e.changeSeq===c.eng.s.changeSeq && where(e));
const seen=(c,what)=>now(c,'desk-read',e=>e.what===what);
const sample=c=>c.eng.s.mirror.history.find(entry=>entry.revision===c.eng.s.changeSeq);
const looked=(c,name,ip)=>now(c,'mirror-open',e=>e.n===sample(c)?.n && e.revision===e.changeSeq && e.name===name && (!ip || e.serverIP===ip));
const readClient=c=>now(c,'ipconfig',e=>e.host==='PC-A');
const offers=c=>sample(c)?.rows.filter(row=>row.name==='Offer') || [];
const observed=c=>{
  const record=sample(c);
  return record?.port===deskPorts(c.eng.s.bench).a && record.direction==='both' &&
    record.rows.map(r=>r.name).join(' ')==='Discover Offer Request ACK' &&
    offers(c)[0].serverIP===c.v.SRV && offers(c)[0].gateway===c.v['R1-lan'];
};

export function offersProof(c) {
  const {v,eng}=c, a=deskPorts(eng.s.bench).a;
  const http=id=>reading(c,'Clinic page · HTTP 200',id,'http',e=>e.url===healthUrl(v),
    e=>e.status===200 && !e.insecure && e.ip===parseIp(v.SRV),
    'Keep this desk online. Check the lease, name service and path to the clinic.');
  const ack=reading(c,'Read the captured ACK','SW1','mirror-open',e=>e.name==='ACK',
    e=>e.revision===eng.s.changeSeq && e.serverIP===v.SRV && e.n===sample(c)?.n && observed(c),
    'Mirror '+a+' in both directions on a new discovery. Check for a single approved offer and inspect its ACK.');
  const sniff=reading(c,'Mirror the full exchange','SW1','mirror-sample',()=>true,
    ()=>observed(c),'Capture both directions at '+a+'. Look for a Discover, one approved Offer, the Request and an ACK.');
  return [
    reading(c,'New lease from SRV','PC-A','dhcp',()=>true,
      e=>e.mode==='discover' && e.ok && e.server===parseIp(v.SRV) && leaseReady(c),
      'Release the client lease first. A renewal alone cannot test the current competition between servers.'),
    sniff,ack,
    reading(c,'Read the snooping policy','SW1','desk-read',e=>e.what==='inspection',
      ()=>policyReady(eng),'Compare the operational VLAN, source ports and relay requirements with the plan.'),
    reading(c,'Find the blocked offer','SW1','desk-read',e=>e.what==='drop',
      ()=>policyReady(eng) && now(c,'dhcp',e=>e.host==='PC-A')?.arrivals?.some(f=>f.source==='PC-B' && f.filtered),
      'Read the switch log after the new discovery. An older log alone cannot prove the current settings stopped the offer.'),
    http('PC-A'),http('PC-B'),
  ];
}
const ready=c=>offersProof(c).every(r=>r.state==='pass');
// This reading concerns the relay before a switch edit. Unlike final
// verification, it can count across that edit.
function informationProof(c) {
  const helper=c.events.findLast(e=>e.type==='desk-read' && e.host==='R1' && e.what==='helper');
  const correct=helper?.target===c.v.SRV;
  return [{label:'Read the Gi0/0 helper',host:'R1',state:!helper?'pending':correct?'pass':'fail',
    detail:helper && !correct?'Compare the helper with the address of SRV.':null},...offersProof(c)];
}
const verify=site=>'Arm Port mirror on '+deskPorts(site).a+' in both directions. On PC-A release and renew, then inspect the ACK. Read the snooping policy and drop log on SW1. On both desks run curl -i '+healthUrl(BENCH[site])+'.';
const why={
  off:'The switch had a VLAN list but inspection was off globally. Both replies reached the client.',
  excluded:'The switch feature was on, but it did not cover the client VLAN. Both servers could answer.',
  trusted:'The workstation port was trusted for replies. Its offer arrived along with the relay’s.',
  uplink:'Even the relay’s correct offer arrived through an untrusted port. SW1 blocked both offers.',
  option:'The switch inserted option 82. This relay refused such requests on its client interface. The approved server never heard the discovery.',
  'no-helper':'The client sent a broadcast but R1 had no destination for the relay. The workstation’s local offer was already blocked.',
};
function reveal(site,fault) {
  const v=BENCH[site],p=deskPorts(site);
  const repair={
    off:'ip dhcp snooping',excluded:'ip dhcp snooping vlan '+p.vlan,
    trusted:'interface '+p.b+', no ip dhcp snooping trust',
    uplink:'interface '+p.uplink+', ip dhcp snooping trust',
    option:'no ip dhcp snooping information option',
    'no-helper':'interface Gi0/0, ip helper-address '+v.SRV,
  };
  return why[fault]+' On '+(fault==='no-helper'?'R1':'SW1')+' use enable, configure terminal, '+repair[fault]+' and end. '+
    verify(site)+' Use ipconfig /release then ipconfig /renew. On SW1 use enable, show ip dhcp snooping and show logging.';
}
function makeTransfer(site,fault) {
  return {
    id:'transfer',kind:'task',support:'independent',fresh:fresh(site,'transfer'),diagram:'docs',focus:'PC-A',
    title:'Trace the missing lease at '+BENCH[site].name,
    ticket:'A newly connected desk cannot open the clinic. One setting differs from the approved installation. Your access is limited to this simulated floor.',
    body:['The field team has identified a sharing service on the second workstation. Keep both desks usable. Protect this switch against unapproved DHCP replies while the endpoint team handles the workstation.'],
    goal:verify(site),proof:offersProof,done:ready,
    learned:['The switch filtered the workstation reply. Only the approved offer reached PC-A. Both clients reached the clinic.'],
    explain:{q:'What did you see at the port? Name the setting that explained the observation. How did you check for collateral damage?'},
    check:{q:'Which difference from the plan did you find?',options:Object.entries(OFFER_FAULTS).map(([id,text])=>({text:text+'.',fault:id,why:why[fault]}))},
    reveal:{[fault]:reveal(site,fault)},
  };
}

export const OFFERS_REMEDIES={
  'mirror-side':{title:'Follow the port, then the packet',body:[
    'RX and TX belong to the switch. A Discover from the workstation enters the switch on the desk port. An Offer goes out that port toward the workstation.',
    'An empty capture on one side of a filter need not mean a silent source. Compare ingress with egress and check the drop log.',
  ]},
  'dhcp-choice':{title:'A lease is a choice',body:[
    'Look at the server identifier in the selecting Request and the following ACK. Only the confirmed settings are installed.',
    'A current lease can outlive a policy change. Release and renew on an authorized test desk to exercise discovery again.',
  ]},
};
export const OFFERS_LESSON={
  id:'L13',code:'APPRENTICESHIP · LESSON 13',service:'offers',short:'Offers',title:'Who answered first?',
  subtitle:'Read a port mirror and contain an unwanted DHCP offer',minutes:25,prepares:['M10','M54','M68'],
  objectives:['3.2','3.4','4.2','4.3','5.5'],objectiveNotes:{
    '3.2':'Select a port and direction and correlate a capture with switch logs',
    '3.4':'Server identification, options and relay behavior','4.2':'Identify a rogue DHCP offer without assuming intent',
    '4.3':'Trust only the approved relay port','5.5':'Read a DHCP exchange and the MAC table together',
  },
  plan,read:offersReading,faults:Object.keys(OFFER_FAULTS),cases:OFFER_FAULTS,draw:rotateCase(['C','D'],OFFER_FAULTS),makeTransfer,
  steps:[
    {
      id:'intro',kind:'explain',title:'Two addresses on one offer',fresh:fresh('A','baseline'),
      body:['PC-A needs an address. R1 carries its DHCP requests to SRV on a different network. PC-B has a fixed address. The two desks share an access switch.',
        'A switch can copy selected traffic to a monitoring port. This is port mirroring, also called SPAN on many switches. Our authorized analyzer is limited to one DHCP discovery at a time.',
        'Watch the address that identifies the server inside a reply. It can differ from the router that handed the message to your desk.'],
    },
    {
      id:'baseline',kind:'task',title:'Capture a normal exchange',support:'guided',commands:[renew,all],
      body:['Capture the desk port in both directions. Discover asks for service. Offer proposes settings. Request names the chosen server. ACK confirms the lease. The transaction ID ties these four messages together.',
        'In replies, option 54 identifies the server. Option 3 supplies the default router. Compare them with the relay and the Windows settings.'],
      goal:'Open Port mirror. Arm Gi0/1 in both directions. Return, renew PC-A and read its settings. Reopen Port mirror and select the ACK.',
      done:c=>observed(c) && readClient(c) && looked(c,'ACK',c.v.SRV),
      learned:['The reply arrived from R1 on the local cable. SRV at 192.168.20.10 issued the lease. The default gateway is 192.168.10.1.'],
    },
    {
      id:'side',kind:'task',title:'Where did the replies go?',support:'guided',commands:[release,renew],
      body:['The switch labels direction from its own perspective. RX is a frame entering the switch from the attached device. TX is a frame leaving the switch toward that device.'],
      predict:question('If the mirror copies only RX at the desk port, which messages will it capture?','Only the client’s Discover and Request.','Only the server’s Offer and ACK.',
        'The desk sends its own messages into SW1. The switch transmits the replies to the desk.',0,'mirror-side'),
      goal:'Arm Gi0/1 with RX only. On PC-A release and renew. Inspect the captured Request.',
      done:c=>sample(c)?.direction==='rx' && sample(c).port==='Gi0/1' && sample(c).rows.length===2 && looked(c,'Request',c.v.SRV),
      learned:['An observer watching just one direction could miss every reply and conclude that no server answered. PC-A received its lease.'],
    },
    {
      id:'compete',kind:'task',title:'One request, two offers',support:'guided',fresh:fresh('A','off'),commands:[renew,all],
      body:['A returned workstation is sharing addresses by mistake. Inspection on SW1 is off. Several replies to one Discover can be legitimate on other networks. This clinic has exactly one approved issuer.',
        'This simulated client selects the first valid offer. Real client selection can vary. Compare the two server identifiers, then inspect the ACK.'],
      predict:question('If an approved Offer appears in the capture, must PC-A be using it?','Yes, any approved reply settles it.','No. Check the selecting Request and ACK.',
        'An Offer is only a proposal. Compare the selection and the settings PC-A actually received.',1,'dhcp-choice'),
      goal:'Arm Gi0/1 in both directions. Renew PC-A and read its settings. Select both Offers and the ACK in Port mirror.',
      done:c=>sample(c)?.port==='Gi0/1' && offers(c).length===2 && readClient(c) &&
        [c.v.SRV,c.v['PC-B']].every(a=>looked(c,'Offer',a)) && looked(c,'ACK',c.v['PC-B']),
      learned:['The local reply won. The assigned address looked plausible, but the gateway was PC-B. The sharing service is unauthorized. These readings say nothing about intent.'],
    },
    {
      id:'locate',kind:'task',title:'Trace the source to a jack',support:'guided',focus:'SW1',
      body:['Find the Ethernet source of the selected ACK in the last capture. Use the switch’s MAC address table to map that source to a port. Compare it with the site plan.'],
      goal:'Read the MAC address table and the current DHCP snooping settings on SW1.',
      commands:[sw('show mac address-table dynamic',['mac address-table dynamic','Learned addresses only. Find 0200.0000.0a12, the source of the selected ACK. Read across to the port.']),trust],
      done:c=>seen(c,'mac') && seen(c,'inspection'),
      learned:['The source was on Gi0/2, where PC-B is connected. The switch knew its VLAN and relay port but DHCP snooping was disabled globally.'],
    },
    {
      id:'guard',kind:'task',title:'Protect new clients',support:'guided',focus:'SW1',
      body:['DHCP snooping lets SW1 reject server messages arriving from an untrusted access port. The client can still send requests and ordinary traffic. Only the uplink to the approved relay should be trusted.',
        'This switch already has VLAN 12 selected and Gi0/4 trusted. Turn on inspection. Leave the old lease on PC-A for one more reading.'],
      predict:question('Will changing SW1 immediately replace the lease already on PC-A?','No, the lease remains.','Yes, inspection assigns the new gateway.',
        'The switch controls which messages pass. It does not rewrite settings the PC already accepted.',0,'dhcp-choice'),
      commands:[...change('SW1'),sw('ip dhcp snooping',['ip dhcp snooping','Enable inspection globally on the VLANs already selected.']),end('SW1'),trust,all],
      goal:'Enable snooping. Read the switch setting and PC-A’s existing lease. Do not renew yet.',
      done:c=>policyReady(c.eng) && seen(c,'inspection') && readClient(c) && selectedOffer(c.eng)===c.v['PC-B'],
      learned:['PC-A still lists PC-B as its gateway. Exercise discovery again to see what the switch will allow now.'],
    },
    {
      id:'ingress',kind:'task',title:'Catch a blocked reply',support:'guided',
      body:['This model mirrors incoming frames before the snooping policy filters them. Capture the workstation’s port. Read the switch log for a separate record of the drop.',
        'In this lab SW1 passes the request from PC-A to every port, so the workstation hears it and answers. Some switches send client requests only to trusted ports. Then there is no offer to log, and an empty log is no fault.'],
      goal:'Arm Gi0/2 with RX only. Release and renew PC-A. Inspect the captured Offer from PC-B and read the drop log on SW1.',
      commands:[release,renew,enable('SW1'),logs],
      done:c=>sample(c)?.port==='Gi0/2' && sample(c).direction==='rx' && looked(c,'Offer',c.v['PC-B'])?.filtered &&
        selectedOffer(c.eng)===c.v.SRV && seen(c,'drop'),
      learned:['The unwanted frame entered Gi0/2. SW1 logged a drop for its source. SRV issued the lease. A frame on ingress is no guarantee of delivery.'],
    },
    {
      id:'verify',kind:'task',title:'Prove service for both desks',support:'guided',proof:offersProof,
      body:['Return the mirror to PC-A. Capture a complete exchange across the filter. A fresh lease, the switch log and two application requests check different parts of the repair.'],
      goal:verify('A'),commands:[release,renew,trust,logs,page(BENCH.A,'PC-A'),page(BENCH.A,'PC-B')],done:ready,
      learned:['The extra offer was stopped. There was one approved reply at the client, and both staff members can still work.'],
    },
    {
      id:'relay',kind:'task',title:'A switch that blocks too much',support:'supported',fresh:fresh('P','uplink'),
      body:['A different switch started filtering replies after maintenance. Compare the ports in the plan with the trusted interfaces. A discovery from PC-A should bring back an offer.'],
      goal:'Arm the PC-A port in both directions, renew, then check the snooping policy and drop log. Examine why no reply reached PC-A.',
      hints:ladder('The switch can also block legitimate server messages.',
        'Compare the relay source and the switch log. Use the actual port numbers on this site.',
        'Arm Gi0/2 in both directions. On PC-A run ipconfig /renew. On SW1 use enable, show ip dhcp snooping and show logging.'),
      done:c=>sample(c)?.port==='Gi0/2' && sample(c).direction==='both' && sample(c).rows.length===1 &&
        seen(c,'inspection') && seen(c,'drop') && !selectedOffer(c.eng),
      learned:['SW1 dropped even the legitimate offer arriving on the relay uplink. That port is Gi0/3 here.'],
    },
    {
      id:'admit',kind:'task',title:'Trust the relay port only',support:'supported',proof:offersProof,
      body:['The command ip dhcp snooping trust applies to a particular switch interface. Use it on the link that leads to R1. The client ports must stay untrusted.'],
      goal:verify('P'),hints:ladder('Trust is about where a server message enters the switch.',
        'Change only Gi0/3. Check show ip dhcp snooping after the edit.',reveal('P','uplink')),
      done:ready,learned:['The relay reply can enter through the trusted uplink. The other source remains filtered.'],
    },
    {
      id:'information',kind:'task',title:'When the relay refuses a request',support:'supported',fresh:fresh('P','option'),proof:informationProof,
      body:['Option 82 can carry a relay or switch circuit identifier. This switch inserts it before R1 handles the broadcast. The relay in this lab rejects such messages with an unset relay address.',
        'First check R1 Gi0/0 for a helper pointing at SRV. Then inspect the option setting on SW1. Other installations may require option 82. Follow the site policy.'],
      goal:'On R1 check show ip interface Gi0/0. Correct the switch’s relay information setting. '+verify('P'),
      hints:ladder('A trusted uplink can still carry no replies if the relay never sends the request.',
        'The helper should point to 10.20.31.25. On SW1 look for “Insertion of option 82”.',reveal('P','option')),
      done:c=>informationProof(c).every(r=>r.state==='pass'),
      learned:['The helper was correct. Removing insertion on the switch matched this relay’s requirements. Complete all changes under the approved network policy.'],
    },
    makeTransfer('C','trusted'),
  ],
  summary:['Trace the selected server inside a single exchange. Match its local sender to a port.',
    'Read port direction from the switch. Compare both sides of a filter and correlate with logs.',
    'Keep the approved relay reachable. Verify a fresh lease and check ordinary service on both clients.'],
};
