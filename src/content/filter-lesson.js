import { BENCH } from './bench.js';
import { healthUrl } from './service-bench.js';
import { dualPage,V6_FLOORS } from './dual-bench.js';
import { parseIp6 } from '../engine/ipv6.js';
import { filterKit,filterRead,returnOrder } from './filter-bench.js';
import { change,end,line,question,fresh,ladder,reading } from './lesson-prompts.js';
import { assignment,current,passed,webRead,webCommand } from './workshop-case.js';

const A=BENCH.A;
const show=line('R1','show ipv6 access-list REPLIES',['ipv6 access-list','Show sequence numbers and match counters for one IPv6 policy. Read in the order shown.']);
const where=line('R1','show ipv6 interface Gi0/1',['ipv6 interface','Read the IPv6 addresses and the inbound filter on the server-facing port.']);
const edit=[...change('R1'),line('R1','ipv6 access-list REPLIES',['ipv6 access-list','Edit this named IPv6 filter. Keep the other entries intact.'])];
const addNS='sequence 10 permit icmp any any nd-ns';
const addNA='sequence 11 permit icmp any any nd-na';
const page=(v,id='PC-A')=>line(id,'curl -6 -i '+healthUrl(v),['-6','Use the IPv6 answer only.'],['-i','Show the status returned by the clinic.']);
const latest=c=>current(c,'policy-test');
const observed=(c,key)=>current(c,'filter-read',e=>e.what===key);
const v6=(c,host='PC-A')=>reading(c,'IPv6 · HTTP 200',host,'http',e=>e.url===healthUrl(c.v) && e.requestedFamily===6,
  e=>e.status===200 && !e.insecure && e.ip===parseIp6(V6_FLOORS[c.eng.s.bench].srv),
  'Compare the control messages and HTTPS reply in Policy test.');
export function filterProof(c) {
  return [
    reading(c,'Routed TCP at both limits','R1','policy-test',()=>true,e=>e.calls.every(t=>t.ok),
      'Check both ends of the client port interval.'),
    reading(c,'Permits and refusals','R1','policy-test',()=>true,e=>e.rows.every(t=>t.ok),'Compare the first matching sequence for each reply and control.'),
    reading(c,'Active list and exact scope','R1','policy-test',()=>true,e=>e.safe,'Compare the order with the whole list and its attachment.'),
    reading(c,'Installed rules read','R1','filter-read',e=>e.what==='order',()=>true,'Review REPLIES after any change.'),
    v6(c),v6(c,'PC-B'),webRead(c),
  ];
}
const done=c=>passed(filterProof)(c) && dualPage(c,healthUrl(c.v),6);
const plan=site=>{
  const p=returnOrder(site);
  return [
    ['Boundary','R1 Gi0/1 inbound from the server LAN. Attach IPv6 list REPLIES. End with the explicit deny of all other IPv6 traffic at sequence 90.'],
    ['Control','Keep entries 1–4 for ICMPv6 errors. Permit nd-ns and nd-na between any endpoints before the final deny.'],
    ['Return','Allow only replies from '+p.srv+' TCP 443 to '+p.lan+'/64 destination ports '+p.low+'–'+p.high+' with the established flag check.'],
    ['Form','permit tcp host <server> eq 443 <client prefix> range <low> <high> established'],
    ['Page',healthUrl(BENCH[site])+' · DNS uses IPv4. Keep both address families working.'],
  ];
};
const goal=site=>'Run Policy test and read the current list. Fetch '+healthUrl(BENCH[site])+' over IPv6 from both PCs and over IPv4 from PC-A.';
const failures={
  discovery:['Both discovery permits were missing.','The explicit final deny prevented both forms of Neighbor Discovery from getting to R1.'],
  ns:['Neighbor Solicitation was blocked.','The server needs to ask for the link address of its gateway before returning traffic.'],
  na:['Neighbor Advertisement was blocked.','The router needs to receive an answer when it asks for the server’s link address.'],
  reversed:['The rule expected destination port 443 on replies.','Replies come from 443 and go back to the port the client chose.'],
  flag:['New TCP connections also matched the reply rule.','The approved ACL must test the ACK or reset flag. The source and port pair alone does not meet the plan.'],
  address:['The permit named a different server.','An exact source host limits the response path to that host.'],
  narrow:['The client interval stopped too soon.','A test in the lower part of the interval can succeed even when the upper part is blocked.'],
  early:['An earlier deny shadowed the TCP permit.','The first match decides. A later permit cannot rescue a packet already denied.'],
  detached:['The list was present but detached.','A list in the configuration cannot govern an interface until it is applied in the correct direction.'],
  broad:['A general TCP permit opened unrelated traffic.','A broad permit restores the wanted replies and also admits traffic outside the order.'],
};
function repair(site,cause){
  if(cause==='detached')return 'On R1 enter enable, configure terminal, interface Gi0/1, ipv6 traffic-filter REPLIES in, end.';
  const fixes={ns:addNS,na:addNA,discovery:addNS+', '+addNA,early:'no sequence 15'};
  return 'On R1 enter enable, configure terminal, ipv6 access-list REPLIES, '+
    (fixes[cause] || 'no sequence 20, sequence 20 '+returnOrder(site).rule)+', end.';
}
const finals=assignment(failures,(site,cause)=>({
  title:'Replies at '+BENCH[site].name,focus:'R1',ticket:'Accept the new server-side IPv6 boundary. Maintain staff access and the required refusals.',
  body:['One part of the change differs from the order. The page may still be working. Keep the final deny and the four ICMPv6 error permits.'],
  goal:goal(site),proof:filterProof,done,learned:['Both ends of the range work. The required discovery and error traffic is allowed. Other connections remain restricted.'],
  explain:'Which packet was treated incorrectly, where did it first match, and which positive and negative tests verify the repair?',
  q:'What explained the original policy readings?',reveal:failures[cause][1]+' '+repair(site,cause)+' '+goal(site),
}));

export const FILTER_LESSON={
  id:'L22',code:'APPRENTICESHIP · LESSON 22',service:'filter',short:'IPv6 policy',title:'Let the reply through',
  subtitle:'Keep discovery and scope a return path',minutes:28,prepares:['M28','M26','M58','M69'],
  objectives:['1.4','1.8','4.1','4.3','5.3','5.5'],objectiveNotes:{
    '1.4':'Identify the returning TCP socket','1.8':'IPv6 Neighbor Discovery and dual-stack checks',
    '4.1':'Least privilege for inbound replies','4.3':'Stateless IPv6 ACLs and control traffic',
    '5.3':'Missing attachment, shadowed rules and wrong scope','5.5':'Compare protocol tests with ACL counters',
  },
  scope:'Only this simulated lab and its approved inbound list are exercised. The IOS-style filter is stateless. Established tests ACK or RST flags without tracking a connection. The eight header examples evaluate this list directly without recording hits. The two live TCP tests run through the normal routing and discovery model. The order is specific to these two networks. Real IPv6 deployments must account for all of their control traffic.',
  consoles:['R1'],plan,kit:filterKit,read:filterRead,...finals,
  steps:[
    {
      id:'intro',kind:'explain',title:'Turn the packet around',fresh:fresh('A'),
      body:['A desk opens a secure page. Its first TCP packet goes from a temporary client port to server port 443. The reply reverses both addresses and both ports.',
        'The REPLIES list on R1 filters packets coming back from the server network. A stateless list evaluates each packet on its own. Read from the first entry down and stop at the first match.',
        'IPv6 also depends on control packets. Keep Neighbor Discovery working and leave the error messages in the change order alone.'],
    },
    {
      id:'inspect',kind:'task',title:'Which way is in?',support:'guided',focus:'R1',
      body:['The router’s point of view matters. Traffic from SRV enters R1 on Gi0/1. Look for Inbound access list and read the order. The final deny catches every packet left over.'],
      commands:[where,show],goal:'Check the attachment and read the IPv6 access list.',
      done:c=>observed(c,'port') && observed(c,'order'),
      learned:['REPLIES protects traffic entering Gi0/1. An access list applied on the wrong interface could miss all the intended packets.'],
    },
    {
      id:'pair',kind:'task',title:'Read a response header',support:'guided',
      body:['The policy allows replies from the named server to the desk prefix. The established keyword checks for ACK or RST. It does not keep a history of sessions. A stateful firewall can also track the connection.',
        'The test sends real simulated requests from the two boundary ports. Other rows use sample headers to check the first rule that would match without changing its counters.'],
      predict:question('A desk connects from TCP port 49152 to 443. What is the reply’s destination port?','443','49152','A return packet goes to the sender’s original source port.',1),
      goal:'Run Check both directions in Policy test. Find the SYN ACK reply and the refused new SYN.',
      done:c=>latest(c)?.ok,learned:['The outgoing SYN starts a connection. The server responds with SYN and ACK. The filter permits the expected response and rejects a fresh SYN.'],
    },
    {
      id:'blocked',kind:'task',title:'The correct TCP rule never sees it',support:'guided',fresh:fresh('A','discovery'),
      body:['After a change, compare the two address families. IPv6 uses ICMPv6 Neighbor Solicitation (NS) to ask for a nearby link address and Neighbor Advertisement (NA) to answer.',
        'This list ends with an explicit deny before the router’s implicit discovery permits. The TCP rule can be right and still see no reply.'],
      commands:[webCommand(A),page(A),show],goal:'Try the page on IPv4 and IPv6. Read the list and run Policy test before editing.',
      done:c=>webRead(c).state==='pass' && v6(c).state==='fail' && observed(c,'order') && latest(c)?.rows.slice(0,2).every(t=>!t.ok),
      learned:['The IPv4 control passed. Both discovery message types reached sequence 90 in the policy samples. The router cannot even finish neighbor resolution.'],
    },
    {
      id:'restore',kind:'task',title:'Make room for discovery',support:'guided',focus:'R1',
      body:['Keep sequences 1–4 for error reporting. Insert two narrow ICMPv6 permits before the final deny. In this list icmp refers to ICMPv6.'],
      commands:[...edit,line('R1',addNS,['sequence 10','Insert at this position.'],['nd-ns','Permit Neighbor Solicitation.']),
        line('R1',addNA,['sequence 11','Insert before the deny.'],['nd-na','Permit Neighbor Advertisement.']),end('R1'),page(A),show],
      goal:'Insert the two control types, request the IPv6 page and read the list again. Verify with Policy test.',
      done:c=>latest(c)?.ok && v6(c).state==='pass' && observed(c,'order'),
      learned:['Neighbor Discovery works and the page opens. No general inbound permit was needed.'],
    },
    {
      id:'ports',kind:'task',title:'A tempting 443',support:'guided',fresh:fresh('A','reversed'),focus:'R1',
      body:['The new rule checks 443 at both ends. Find the point at which the two sample responses miss the list. The client can choose any temporary port in the approved interval.'],
      goal:'Run Policy test and read the list. Compare the destination on the two SYN ACK rows with sequence 20.',
      commands:[show],done:c=>observed(c,'order') && latest(c)?.rows.slice(3,5).every(t=>!t.permit),
      learned:['Both ports 49152 and 65535 were denied. The rule accepted a response to port 443 instead.'],
    },
    {
      id:'return',kind:'task',title:'Scope the return path',support:'guided',focus:'R1',
      body:['Replace sequence 20. The exact server comes before eq 443. The client prefix comes before range 49152 65535. Both endpoints of that interval are included.',
        'The final deny stays active while you edit, so a gap fails closed. Use the simulated local console for this training exercise.'],
      commands:[...edit,line('R1','no sequence 20',['no sequence','Remove the old rule by position.']),
        line('R1','sequence 20 '+returnOrder('A').rule,['host','Only this server.'],['eq 443','Source port on a reply.'],
          ['range','Allow the client ports in the order.'],['established','Require an ACK or RST flag.']),end('R1'),show,page(A)],
      goal:'Replace the destination port match, read the new rule and verify the page and policy samples.',
      done:c=>observed(c,'order') && latest(c)?.ok && v6(c).state==='pass',
      learned:['The two end ports are usable. A new connection from the server still fails the flag requirement.'],
    },
    {
      id:'excess',kind:'task',title:'The ticket says it works',support:'supported',fresh:fresh('P','broad'),focus:'R1',
      body:['At the second site both desks can open the page. Check whether an unnecessary permit explains that success before approving the change.'],
      goal:'Read the list. Try the IPv6 page on PC-A and test the policy before editing.',
      hints:ladder('Positive tests alone cannot establish a boundary.','A new SYN is outside the reply contract.','Run show ipv6 access-list REPLIES and Policy test. On PC-A run '+page(BENCH.P).text+'.'),
      done:c=>observed(c,'order') && v6(c).state==='pass' && latest(c)?.rows.some(t=>!t.want && t.permit),
      learned:['The general TCP permit allowed connections outside the plan. Replace it with a precise reply match.'],
    },
    {
      id:'reduce',kind:'task',title:'Keep the permitted traffic',support:'supported',proof:filterProof,focus:'R1',
      body:['Use the new client prefix, server and port range in the site plan. Compare both protocols again after the change.'],
      goal:goal('P'),done,hints:ladder('Place the service port at the source on a reply.','The new client interval is 51000–59999. Keep established.',repair('P','broad')+' '+goal('P')),
      learned:['The permitted responses still arrive after removing the broader access.'],
    },
    finals.makeTransfer('C','early'),
  ],
  summary:['Read the first match in the correct direction. A return packet reverses the addresses and ports.',
    'Allow required ICMPv6 control messages. Preserve the planned restrictions on the data path.',
    'Test both allowed and forbidden outcomes. Sample headers and full policy review answer different questions.'],
};
