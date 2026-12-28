// From a signed floor plan to a tested installation. The supplied
// services, runner and physical patch panel are shared with Lesson 7.
import { fmtMask } from '../engine/ipv4.js';
import { BENCH } from './bench.js';
import { PANELS,uplinkReady } from './copper-bench.js';
import { FLOORS,TRANSIT,guestRules } from './network-bench.js';
import { serviceName,healthUrl } from './service-bench.js';
import { clinicPlan,clinicProof } from './clinic-lesson.js';
import { commissionKit,inspection,pathsReady,matchesStartup,namesReady,desksReady,tagsReady,
  gatewayReady,policyReady } from './commission-bench.js';
import { line,question,ladder,fresh,reading,saw,change,enable,end,port } from './lesson-prompts.js';
import { assignment,passed } from './workshop-case.js';

const {A,P}=BENCH;
const sw=(cmd,term,text)=>line('SW1',cmd,[term,text]);
const edge=(cmd,term,text)=>line('R1',cmd,[term,text]);
const membership=sw('show vlan brief','brief','Find both VLANs. Which access ports sit beside each name?');
const trunks=sw('show interfaces trunk','trunk','Compare the allowed, active and forwarding lists on the uplink.');
const status=sw('show interfaces status','status','Match the planned uplink to a connected port at 1 Gb/s full duplex.');
const brief=edge('show ip interface brief','brief','Read both logical interfaces under the physical Gi0/0. Check the IP and both up columns.');
const save=dev=>line(dev,'copy running-config startup-config',['running','Configuration in force now.'],['startup','Configuration the device will load at startup. The order matters.']);
const tests=v=>[
  line('PC-A','ipconfig /renew',['/renew','Request a staff lease. This begins a new set of checks.']),
  status,
  line('PC-A','curl -i '+healthUrl(v),['-i','Read HTTP 200 from the named page.']),
  line('PC-B','nslookup -type=A '+serviceName(v),['-type=A','Ask specifically for the IPv4 address.']),
  line('PC-B','curl -i '+healthUrl(v),['-i','Use the same page from the visitor desk. Expect a connection failure after the name resolves.']),
];
const routes=dev=>line(dev,'show ip route',['route','Read the installed routes and next hops. A missing prefix affects all its addresses.']);
const statics=e=>e.what==='route' && ['all','S'].includes(e.table);
const sawTable=(c,dev)=>saw(c,'show',dev,statics);
const vlanRead=c=>c.ran('SW1',/^sh\w*\s+vl\w*\s+br/i);
const trunkRead=c=>c.ran('SW1',/^sh\w*\s+int\w*\s+tr/i);
const gatewayRead=c=>c.ran('R1',/^sh\w*\s+ip\s+int\w*\s+br/i);
const patchRead=c=>uplinkReady(c.eng) && saw(c,'port-reading','SW1',e=>e.port===PANELS[c.eng.s.bench].uplink &&
  e.speed===1000 && e.duplex==='full' && e.changeSeq===c.eng.s.changeSeq);

function patch(site) {
  const p=PANELS[site];
  return 'Connect '+p.router+' to '+p.switch+' on the patch panel.';
}

function vlans(site){
  const {staff,guest}=FLOORS[site];
  return [[staff,'STAFF'],[guest,'VISITORS']].flatMap(([n,name])=>[
    sw('vlan '+n,'vlan','Create or open local VLAN '+n+'.'),
    sw('name '+name,'name','Label it '+name+' for the next operator.'),
  ]);
}
function access(site){
  const {staff,guest}=FLOORS[site];
  return [staff,guest].flatMap((vlan,i)=>[
    port('SW1','Gi0/'+(i+1),i?'PC-B visitor lead.':'PC-A staff lead.'),
    sw('switchport mode access','access','Use one untagged network at this desk.'),
    sw('switchport access vlan '+vlan,'vlan','Classify frames arriving from this desk as VLAN '+vlan+'.'),
  ]);
}
function trunk(site){
  const {staff,guest}=FLOORS[site];
  return [port('SW1',PANELS[site].uplink,'Shared link to the router.'),
    sw('switchport trunk encapsulation dot1q','dot1q','Tag frames with IEEE 802.1Q, as R1 expects. This switch also knows an older tag and refuses trunk mode until one is chosen.'),
    sw('switchport mode trunk','trunk','Carry multiple VLANs across a shared link.'),
    sw('switchport trunk allowed vlan '+staff+','+guest,'allowed','Replace the allowed list with just the two approved tags. Leave the native VLAN at 1.')];
}
function gateway(site,staff){
  const v=BENCH[site],f=FLOORS[site],n=staff?f.staff:f.guest;
  const addr=staff?v['R1-lan']:f.gateway,mask=fmtMask(staff?v.lan.len:f.len);
  return [port('R1','Gi0/0.'+n,'Create a logical port under Gi0/0. The suffix follows the site naming rule.'),
    edge('encapsulation dot1Q '+n,'dot1Q','Match frames carrying VLAN tag '+n+'. The suffix alone cannot select traffic.'),
    line('R1','ip address '+addr+' '+mask,[addr,'The router’s address on this network.'],[mask,'The mask sets the connected prefix.']),
    ...(staff?[edge('ip helper-address '+v.SRV,'helper','Forward local DHCP requests to the server across the router.')]:[])];
}
function policy(site){
  const v=BENCH[site],f=FLOORS[site];
  return [edge('ip access-list extended VISITORS','extended','Create a filter that can match a destination and a service port.'),
    ...guestRules(v).map((cmd,i)=>line('R1',cmd,['any','Any source entering this visitor interface.'],
      ['host','Exactly one destination, '+v.SRV+'.'],['domain',i?'TCP 53 for DNS over TCP.':'UDP 53 for ordinary queries.'])),
    edge('exit','exit','Leave the list. Anything unmatched is implicitly denied.'),
    port('R1','Gi0/0.'+f.guest,'The first routed interface reached by visitor traffic.'),
    edge('ip access-group VISITORS in','in','Apply the list as packets enter R1 from visitors.')];
}
const allSwitch=eng=>namesReady(eng) && desksReady(eng) && tagsReady(eng) && uplinkReady(eng);
const installed=eng=>!eng.s.install.leads && inspection(eng).every(([,ok])=>ok);
const stored=eng=>['SW1','R1','R2'].every(id=>matchesStartup(eng,id));

export function commissionProof(c) {
  const {eng}=c;
  const item=(host,label,ok,detail)=>({host,label,state:ok?'pass':'pending',detail:ok?null:detail});
  return [
    item('Installer','Two desk leads released',installed(eng),'Review local work at the installation board.'),
    ...clinicProof(c),
    reading(c,'Default to R2','R1','show',statics,()=>pathsReady(eng,'R1'),'Check the installed default and the path to SRV.'),
    reading(c,'Both return networks','R2','show',statics,()=>pathsReady(eng,'R2'),'Check both full prefixes and the next hop to R1.'),
    item('SW1 / R1 / R2','Startup matches live settings',!eng.s.install.leads && stored(eng),'Check for unsaved devices on the installation board after connection.'),
  ];
}
const accepted=passed(commissionProof);
const order='Release both desks in Installation board. Renew PC-A first, then check the uplink, staff page, visitor DNS, blocked page and routing tables on R1 and R2. Save the changes on all affected devices.';
function plan(site) {
  const rows=clinicPlan(site);
  return [
    ['Spare',PANELS[site].spare+' is reserved for VLAN 30 SPARE. Keep it unpatched.'],
    ['Build','Name the two VLANs STAFF and VISITORS. Use Gi0/0.<VLAN> on R1. No address on the parent. Relay only staff DHCP to SRV.'],
    ...rows.slice(0,6),
    ['Server',BENCH[site].SRV+' on the branch LAN. Required units on SRV are isc-dhcp-server, named and nginx.'],
    rows.at(-1),
    ['Save','Keep startup and running configurations in sync on SW1, R1 and R2.'],
  ];
}
const commands=items=>items.map(c=>c.text).join(' → ')+'.';
const switchGuide=site=>patch(site)+' On SW1 use '+commands([...change('SW1'),...vlans(site),...access(site),...trunk(site),end('SW1'),membership,trunks]);
const routerGuide=site=>'On R1 use '+commands([...change('R1'),...gateway(site,true),...gateway(site,false),edge('exit','exit','Return to global settings.'),...policy(site),end('R1'),brief]);
const finishGuide=v=>'In Installation board connect the desks. '+tests(v).map(c=>c.dev+' · '+c.text).join(' → ')+
  '. On both routers run show ip route. On each changed switch or router use enable and copy running-config startup-config. Press Enter at the file name.';
function missingRoute(site,id){
  const t=TRANSIT[site],dev=id==='exit'?'R1':'R2',net=id==='exit'?{net:'0.0.0.0',len:0}:id==='staff'?BENCH[site].lan:FLOORS[site];
  return 'On '+dev+' use enable → configure terminal → ip route '+net.net+' '+fmtMask(net.len)+' '+(id==='exit'?t.r2:t.r1)+' → end.';
}
const failures={
  exit:['R1 had no default toward R2.','Both desks depend on R1 sending traffic to the branch. Look for S* in the R1 table.'],
  staff:['R2 lacked the staff return prefix.','DHCP replies to the relay and staff requests both need a route back to the staff network.'],
  visitors:['R2 lacked the visitor return prefix.','Staff traffic can work while DNS answers to the visitor network have no way back.'],
  address:['The DHCP service was stopped.','A statically configured visitor can still resolve the name while the staff lease fails.'],
  name:['The DNS service was stopped.','Both clients need an A record. A working lease gives the client a server address, without testing the resolver.'],
  page:['The HTTPS service was stopped.','A name can resolve for both desks even when nothing is listening on TCP 443.'],
};
const finals=assignment(failures,(site,id)=>{
  const unit={address:'isc-dhcp-server',name:'named',page:'nginx'}[id];
  const repair=unit?'On SRV use systemctl start '+unit+'.':missingRoute(site,id);
  return {
    title:'Open '+BENCH[site].name,focus:'SW1',
    ticket:'Commission the new floor from the plan. The branch crew missed one route or service in the handoff. Find and correct it.',
    body:['The LAN starts empty. The spare stays untouched. Compare the supplied routing tables and services with the order, then build the floor and collect evidence at both desks.',
      'The installation board can approve the local wiring while an upstream fault still prevents service.'],
    goal:order,proof:commissionProof,done:accepted,
    learned:['Both networks are in service. Staff can reach the page, visitors can resolve it and only the staff desk can open it. The installed settings match the saved copies.'],
    explain:'What was missing from the handoff? Cite one reading and explain why a visitor timeout alone could never prove this floor was ready.',
    q:'Which handoff problem did you find before opening?',
    reveal:failures[id][0]+' '+repair+' '+switchGuide(site)+' '+routerGuide(site)+' '+finishGuide(BENCH[site]),
  };
});

export const COMMISSION_LESSON={
  id:'L24',code:'APPRENTICESHIP · LESSON 24',service:'commission',title:'Before the doors open',
  short:'Commissioning',subtitle:'Build and accept a clinic from a floor plan',minutes:55,
  objectives:['1.7','2.1','2.2','3.1','3.4','4.3','5.1','5.2','5.3','5.5'],
  objectiveNotes:{
    '1.7':'Choose gateways and masks from the order','2.1':'Build router subinterfaces and verify both directions',
    '2.2':'Commission tagged and untagged switch ports','3.1':'Read the plan, accept service and save changes',
    '3.4':'Configure relay and confirm lease and DNS','4.3':'Install and test a scoped visitor permit',
    '5.1':'Isolate an incomplete handoff and retest','5.2':'Patch and check the assigned ports',
    '5.3':'Distinguish service faults from missing routes','5.5':'Use console tables, name queries and application tests',
  },
  prepares:['M04','M05','M07','M30','M70'],kit:commissionKit,plan,consoles:['SW1','R1','R2'],...finals,
  scope:'You build the LAN on a simulated IOS switch and router. Staff and visitor leads wait for an installer. The local review checks the named interfaces, listed tags and only DNS permits to SRV. WAN interfaces, a spare circuit, static visitor settings and service configuration are provided. Links converge immediately. Saving compares the saved configuration text with the current settings. This exercise does not boot a device.',
  steps:[
    {
      id:'intro',kind:'explain',title:'A second clinic for the district',fresh:fresh('A','example'),
      body:['The waiting room opens at six. Two desks, a switch and the router’s LAN port need commissioning. The branch crew supplies the wide area link and the server.',
        'First visit the working clinic. Then build a floor like it from an empty LAN. Use the site plan for what should exist and the consoles for what actually exists.',
        'If these consoles are new, start with Lessons 2, 4, 5 and 6. Lesson 7 rehearses a repair on the same equipment. You can leave this build and return to the current task.'],
    },
    {
      id:'example',kind:'task',title:'Walk the working floor',support:'guided',
      body:['Find Gi0/1 and Gi0/2 in the VLAN table. Each desk sends plain Ethernet frames. The switch assigns them to separate broadcast domains.',
        'Only one cable goes to R1. Follow both VLAN numbers down the trunk display and find the two logical interfaces on R1 that receive them.'],
      predict:question('How many physical uplinks do the two networks need?','One tagged link','A separate cable per VLAN','An 802.1Q tag identifies the VLAN on the shared cable. The switch removes it on the way to an ordinary desk.'),
      commands:[membership,trunks,brief],goal:'Inspect the access ports, trunk and R1 interface summary.',
      done:c=>vlanRead(c) && trunkRead(c) && gatewayRead(c),
      learned:['Ports 1 and 2 are in 10 and 20. Port 4 carries both to Gi0/0.10 and Gi0/0.20 on R1. The physical parent has no IP address.'],
    },
    {
      id:'patch',kind:'task',title:'Take over the empty rack',support:'guided',fresh:fresh('A','new'),
      body:['The crew has left two loose desk leads. The installation board keeps them off the switch until you have separated staff and visitors.',
        'Patch the uplink first. Look for the router’s Ethernet jack. The serial console cannot carry the LAN.'],
      commands:[status],goal:patch('A')+' Then read the uplink speed and duplex on SW1.',done:patchRead,
      learned:['The link is up at 1 Gb/s full duplex. Both desk ports should still say notconnect.'],
    },
    {
      id:'names',kind:'task',title:'Give each network a name',support:'guided',
      body:['Create VLAN 10 for staff and VLAN 20 for visitors. Operators read names. Switches use the numbers to forward frames.',
        'Use end to return directly to the privileged # prompt before a show command.'],
      commands:[...change('SW1'),...vlans('A'),end('SW1'),membership],
      goal:'Create both VLANs with the approved names. Check the VLAN table.',
      done:c=>namesReady(c.eng) && vlanRead(c),
      learned:['Both rows exist. Neither owns a desk port yet. VLAN 30 belongs to the spare circuit.'],
    },
    {
      id:'access',kind:'task',title:'Assign the two desk leads',support:'guided',
      body:['Select the port by its jack number. An access port assigns a single VLAN to untagged frames. Moving to another interface changes which port receives the next command.'],
      commands:[...change('SW1'),...access('A'),end('SW1'),membership],
      goal:'Set Gi0/1 to staff and Gi0/2 to visitors. Read their memberships again.',
      done:c=>desksReady(c.eng) && namesReady(c.eng) && vlanRead(c),
      learned:['The access ports now classify traffic separately. Their cables are still held by the installer.'],
    },
    {
      id:'trunk',kind:'task',title:'Carry just the approved tags',support:'guided',
      body:['Turn the shared port into a trunk. An unrestricted trunk would also accept the spare VLAN. Limit the list to 10 and 20. Leave native VLAN 1 unused.'],
      predict:question('Do the desk access commands automatically set the trunk list?','Yes, it follows the desk assignments.','No, the uplink has a separate allowed list.','A local VLAN and a tag allowed across an uplink are two different settings.',1),
      commands:[...change('SW1'),...trunk('A'),end('SW1'),trunks],
      goal:'Configure the trunk to R1. Confirm the allowed and forwarding lists.',
      done:c=>allSwitch(c.eng) && trunkRead(c),
      learned:['Both tags can reach the router. R1 still needs to associate each tag with a gateway.'],
    },
    {
      id:'staff',kind:'task',title:'Give DHCP a way out',support:'guided',
      body:['Create the staff subinterface on R1. Match the switch tag with encapsulation dot1Q. The interface address becomes the gateway for the subnet.',
        'A new staff PC broadcasts to find a DHCP server. The helper on the receiving interface forwards it to the known server and identifies the client subnet.'],
      commands:[...change('R1'),...gateway('A',true),end('R1'),brief],
      goal:'Build Gi0/0.10 with the staff address and helper. Check the interface summary.',
      done:c=>gatewayReady(c.eng,true) && gatewayRead(c),
      learned:['R1 owns 192.168.10.1/24 on tag 10. The helper points to 192.168.20.10, the server across R2.'],
    },
    {
      id:'visitor',kind:'task',title:'A gateway without a relay',support:'guided',
      body:['The visitor desk has a fixed address, mask, DNS server and gateway. Give that gateway an interface for tag 20. Leave the helper off this network.'],
      commands:[...change('R1'),...gateway('A',false),end('R1'),brief],
      goal:'Build Gi0/0.20 and check both gateway addresses.',
      done:c=>gatewayReady(c.eng,false) && gatewayReady(c.eng,true) && gatewayRead(c),
      learned:['Routing now connects the networks. VLAN separation alone does not tell R1 which services a visitor may reach. Keep the desks disconnected.'],
    },
    {
      id:'filter',kind:'task',title:'Limit what leaves the waiting room',support:'guided',
      body:['Create VISITORS before you attach it. Permit only DNS to SRV, over both UDP and TCP. The implicit deny at the end blocks everything else.',
        'Apply it inbound on the visitor subinterface. Direction is from the router’s point of view.'],
      predict:question('What happens to the first visitor packet if a list exists but no interface uses it?','Routing proceeds without that list.','The list automatically blocks it.','An access list defines rules. The access group binds those rules to traffic on an interface.'),
      commands:[...change('R1'),...policy('A'),end('R1'),edge('show ip interface g0/0.20','Inbound','Find the name of the applied inbound list.')],
      goal:'Create the DNS permits and apply VISITORS. Read the inbound list on Gi0/0.20.',
      done:c=>policyReady(c.eng) && c.ran('R1',/^sh\w*\s+ip\s+int\w*\s+g\w*0\/0\.20\b/i),
      learned:['An ordinary browser connection to TCP 443 should now be denied at R1. A DNS query to SRV should pass. Test both.'],
    },
    {
      id:'release',kind:'task',title:'Call the installer',support:'guided',
      body:['Review the two return routes on R2. Replies to a desk behind R1 need a route back, even when requests take the correct default route out.',
        'Open Installation board. Check the local rows, then connect the two desks and return to the lesson.'],
      commands:[routes('R2')],goal:'Read R2’s table and connect the desks in Installation board.',
      done:c=>sawTable(c,'R2') && installed(c.eng),
      learned:['Both return routes point to 172.18.4.1. The installer’s local checks cannot prove the server works.'],
    },
    {
      id:'accept',kind:'task',title:'Prove the service and the refusal',support:'guided',
      body:['Renew the staff lease first. Any later network change invalidates the readings. Use the same named page from both sides.'],
      predict:question('Is a visitor timeout enough to prove the rule works?','Yes, the page did not load.','No, a missing route or a stopped service can look similar.','The successful staff page and positive visitor DNS result narrow the cause. The lab also checks where the connection was refused.',1),
      commands:tests(A),goal:'Collect five fresh results. A connection timeout on PC-B is expected.',
      proof:clinicProof,done:passed(clinicProof),
      learned:['The visitor can resolve the server and the staff can actually open it. The failed visitor connection reached the intended policy.'],
    },
    {
      id:'store',kind:'task',title:'Leave the next shift a working startup',support:'guided',
      body:['Open Installation board to see which devices have unsaved changes. Copy the current configuration to startup on both changed devices. The copy asks for a file name. Press Enter to take startup-config. R2 was supplied correctly.'],
      goal:'Save SW1 and R1. Their startup and running settings must match.',commands:[enable('SW1'),save('SW1'),enable('R1'),save('R1')],
      done:c=>stored(c.eng) && installed(c.eng),
      learned:['Saving preserves the accepted configuration. A later change will need another test and a fresh save.'],
    },
    {
      id:'switch',kind:'task',title:'Another order, different jacks',support:'supported',fresh:fresh('P','visitors'),focus:'SW1',
      body:['Use the site plan to build the switch at Bench B. The spare and uplink have traded places. Keep the desk leads with the installer.'],
      goal:'Patch the uplink, build and name both VLANs, assign desk ports and restrict the trunk. Check membership and the trunk.',
      hints:ladder('Work from physical connections to access ports, then to tags on the shared link.',
        'Look for STAFF 17 on Gi0/1 and VISITORS 31 on Gi0/2. Gi0/3 is the uplink.',switchGuide('P')),
      done:c=>allSwitch(c.eng) && vlanRead(c) && trunkRead(c),
      learned:['The switch is ready. Neither VLAN tag matches the last site.'],
    },
    {
      id:'build',kind:'task',title:'Commission the router',support:'supported',focus:'R1',
      body:['The gateways are near the top of their ranges. Read the two different masks on the plan. Attach a new visitor policy that names this site’s DNS server.'],
      goal:'Create both gateways, relay staff requests and apply the inbound list. Connect the desks in Installation board.',
      hints:ladder('Use two logical interfaces on the same cable. Only staff need DHCP. Only visitors have a restricted service list.',
        'Gi0/0.17 uses 10.20.30.126/26. Gi0/0.31 uses 10.20.30.158/27. Check both DNS transports.',routerGuide('P')+' Open Installation board and connect the desks.'),
      done:c=>installed(c.eng),
      learned:['The installer approved both networks. The crew has reported one missing return route at the branch.'],
    },
    {
      id:'return',kind:'task',title:'Find the missing route',support:'supported',focus:'R2',
      body:['Read the route table at the server end. Compare it with the two desk networks. Restore the missing prefix before acceptance.'],
      goal:'Check R2 and restore a return path to every assigned address.',
      hints:ladder('A packet returning to the visitor desk needs a separate route to its network.',
        'Find 10.20.30.128/27 in the R2 table. The next hop toward the clinic is R1’s transit address.',
        'Run show ip route. '+missingRoute('P','visitors')),
      done:c=>sawTable(c,'R2') && pathsReady(c.eng),
      learned:['10.20.30.128/27 via 172.18.7.42 covers the entire visitor network. A route just to PC-B would leave later arrivals without replies.'],
    },
    {
      id:'handover',kind:'task',title:'Sign the handover',support:'supported',
      body:['Collect new evidence. Check the startup settings for the branch router as well as the new switch and gateway.'],
      goal:order,proof:commissionProof,done:accepted,
      hints:ladder('Check one required service and one required refusal. Keep each working setting for the next startup.',
        'Renew PC-A first. A positive visitor A lookup should precede the failed request to the same named page.',finishGuide(P)),
      learned:['The static visitor, dynamic staff desk, return routes and saved equipment agree with the order.'],
    },
    finals.makeTransfer('C','name'),
  ],
  summary:['Follow the work order from the jack to the VLAN, across the trunk and into the matching router subinterface.',
    'Apply the policy before connecting a desk. Test required service and required refusal independently.',
    'Check both routing directions and save the accepted configuration on each changed device.'],
};
