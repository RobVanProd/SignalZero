import { BENCH } from './bench.js';
import { healthUrl } from './service-bench.js';
import { PAT_CASES, desks, observeTranslation, patPlan, patScope } from './translation-bench.js';
import { change, enable, end, fresh, ladder, line, port, question, reading, rotateCase } from './lesson-prompts.js';
import { parseIp } from '../engine/ipv4.js';

const edge=(text,...words)=>line('R1',text,...words);
const config=edge('show running-config | include ip nat',['running-config','The settings in effect now.'],
  ['| include ip nat','Show just lines containing ip nat. This hides their interface headings.']);
const list=edge('show access-lists',['access-lists','Find CLINIC. Its job here is to select sources for translation.']);
const table=edge('show ip nat translations',['ip nat','Network address translation (NAT) replaces an address in transit.'],
  ['translations','Read each mapping from inside local to inside global. See which ports were assigned.']);
const route=host=>line(host,'show ip route',['show ip route','Read the installed routes on '+host+'. Look for a prefix covering the destination.']);
const outside=port('R1','Gi0/1','This link faces the provider.');
const inside=port('R1','Gi0/0','This link faces the clinic.');
const page=(host,site)=>line(host,'curl -4 -i '+healthUrl(patPlan(site)),['curl','Request the orders page by name.'],
  ['-4','Use IPv4.'],['-i','Include the response status. Look for HTTP 200.']);

const plan=site=>{
  const v=patPlan(site);
  return [
    ['Inside','R1 Gi0/0 · '+v['R1-lan']+' · Clinic '+v.lan.net+'/'+v.lan.len],
    ['Clients',desks.map(id=>id+' · '+v[id]).join('   /   ')],
    ['Outside','R1 Gi0/1 · '+v.handoff.r1+' · Default through provider R2 at '+v.handoff.r2+'. Leave R2 unchanged.'],
    ['Selector','Standard list CLINIC must cover every usable clinic source. Permit only this LAN. Overload on Gi0/1.'],
    ['Provider',v.SRV+' · SRV gateway '+v['R1-far']+' · '+healthUrl(v)],
    ['Pair','Each PC uses TCP source port '+v.sport+' to test '+v.SRV+':443. Return both responses to the right desk.'],
  ];
};
const pair=c=>c.events.findLast(e=>e.type==='socket-pair' && e.changeSeq===c.eng.s.changeSeq);
const read=(c,what)=>c.events.some(e=>e.type==='pat-read' && e.what===what && e.changeSeq===c.eng.s.changeSeq);
const printed=c=>c.events.some(e=>e.type==='socket-table' && e.displayed && e.pairSeq===pair(c)?.seq);
const pageRead=(c,host)=>reading(c,'Orders page · HTTP 200',host,'http',e=>e.url===healthUrl(c.v) && e.family!==6,
  e=>e.status===200 && e.ip===parseIp(c.v.SRV),'Check the resolver and TCP response on this desk.');
const readings=c=>desks.map(host=>pageRead(c,host));

export function patProof(c) {
  const r=pair(c);
  const verified=reading(c,'Two return paths','R1','socket-pair',()=>true,e=>e.ok,
    'Compare both sources at the provider with the inside sockets.');
  const entries=reading(c,'Translation rows for the pair','R1','socket-table',()=>true,e=>e.displayed && !!r && e.pairSeq===r.seq,
    'Check both test connections in the same table after the pair. Repeat the pair if the rows have expired.');
  const scope=reading(c,'Full clinic range only','R1','socket-pair',()=>true,()=>patScope(c.eng),
    'Compare the R1 handoff, the default route and list CLINIC with the order. Leave the provider unchanged.');
  return [verified,entries,scope,...readings(c)];
}
const done=c=>patProof(c).every(x=>x.state==='pass');
const goal=site=>'In Port ledger, send the pair. On R1 read the translation table within 60 seconds. Check '+healthUrl(patPlan(site))+' from both desks. Repeat any stale tests.';
const why={
  inside:'A packet must arrive through an inside interface for this rule to translate it. Check the client-facing interface.',
  outside:'The right route can forward traffic through a port that has no outside role. Check the provider-facing interface.',
  rule:'Marking the interfaces alone does not choose the addresses or enable overload. Check the global rule.',
  narrow:'The wildcard covers only the lower half of the clinic. The second PC falls outside that set and its private source survives.',
  gateway:'Both requests reached SRV with public sources. The last local decision was the server’s route back to that public subnet.',
  route:'Translation needs a route first. A carrier link can be up while R1 has no route for the vendor network.',
};
function reveal(site,fault) {
  const v=patPlan(site);
  const change={
    inside:'interface Gi0/0, then ip nat inside',
    outside:'interface Gi0/1, then ip nat outside',
    rule:'ip nat inside source list CLINIC interface Gi0/1 overload',
    narrow:'ip access-list standard CLINIC, then no 10, then 10 permit '+v.lan.net+' '+v.wildcard,
    route:'ip route 0.0.0.0 0.0.0.0 '+v.handoff.r2,
  };
  return why[fault]+' '+(fault==='gateway'?'On SRV compare ip route with the site plan. Use ip route replace default via '+v['R1-far']+'.':
    'On R1 enter enable, configure terminal, '+change[fault]+', then end.')+' '+goal(site);
}
function makeTransfer(site,fault){
  return {
    id:'transfer',kind:'task',title:'Orders at '+BENCH[site].name,diagram:'docs',support:'independent',fresh:fresh(site,'transfer'),
    ticket:'Supplier orders stopped after a cutover. The provider has no routes to your private network. Keep that boundary intact.',
    body:['One setting differs from the plan. Compare both desks, the router and the way back from the supplier.'],
    goal:goal(site),proof:patProof,done,learned:['Both clients share one address. The router can direct each response to its own socket and each desk verified the page.'],
    explain:{q:'Which part of the trip failed? Name a reading that ruled out a different cause. Why did your correction restore both return paths?'},
    check:{q:'Which finding explained this site?',options:Object.entries(PAT_CASES).map(([id,text])=>({text,fault:id,why:why[fault]}))},
    reveal:{[fault]:reveal(site,fault)},
  };
}

export const TRANSLATION_LESSON={
  id:'L16',code:'APPRENTICESHIP · LESSON 16',service:'translation',short:'PAT',title:'Two desks, one address',
  subtitle:'Trace a private socket across a public handoff',minutes:26,prepares:['M17','M18','M26','M37','M57'],
  objectives:['1.4','1.7','2.1','5.3','5.5'],objectiveNotes:{
    '1.4':'TCP source and destination ports','1.7':'Private sources and public addresses','2.1':'PAT, source selectors and return paths',
    '5.3':'Wrong gateway and missing translation','5.5':'Read a translation table alongside service tests',
  },
  scope:'The two provider blocks stand in for public addresses. R2 has no private routes. The router can preserve a free source port and reassign a port that is already in use. The two TCP exchanges run in sequence with overlapping mappings. Closed TCP rows expire after 60 simulated seconds. A mapping alone never proves that a response arrived.',
  consoles:['R1','R2'],plan,read:observeTranslation,faults:Object.keys(PAT_CASES),cases:PAT_CASES,
  draw:rotateCase(['C','D'],PAT_CASES),makeTransfer,
  steps:[
    {
      id:'intro',kind:'explain',title:'Where should the reply go?',fresh:fresh('A'),
      body:['Two clinic desks need a supplier’s order page on SRV. Both PCs have private IPv4 addresses. The provider, R2, has no routes to those addresses. It does know the outside link to your router, R1.',
        'R1 can substitute its own outside address as each packet leaves. This is source network address translation (NAT). To share that address, R1 also tracks transport ports. That is port address translation (PAT), called overload on this router.',
        'A socket here means an IP address and a port for one protocol. Follow the source socket out and the destination socket back. The example uses documentation ranges in place of public internet addresses.'],
    },
    {
      id:'baseline',kind:'task',title:'See the source change',support:'guided',
      body:['A PC uses a temporary source port to reach the service at TCP port 443. In the exchange, find the HTTPS request leaving PC-A. Select the same request on the link from R1 to R2.'],
      predict:question('Which IP changes as the request leaves the clinic?','The supplier’s destination','PC-A’s source',
        'The chosen server stays the destination. R1 gives the supplier a source it can reply to.',1),
      commands:[page('PC-A','A')],goal:'Fetch the orders page from PC-A. Compare the source address on either side of R1.',
      done:c=>pageRead(c,'PC-A').state==='pass',
      learned:['Inside the clinic the source is 192.168.10.11. Outside, the supplier sees 198.51.100.2. The reply takes the reverse path through the mapping.'],
    },
    {
      id:'collision',kind:'task',title:'One port, two requests',support:'guided',
      body:['Inside local means the address of a client on its own network. Inside global means the address representing it outside. Two clients can pick the same source port because they have different private addresses.',
        'In Port ledger, compare the two source sockets seen at SRV. Each row represents a new TCP connection.'],
      predict:question('Both PCs use port 51020. Can both keep it on the same public address when calling the same server?','No. R1 must choose another port for one of them.','Yes. The server can look inside R1.',
        'The reply must identify one conversation. Protocol, service and destination port match, so the outside source ports need to differ.'),
      goal:'Open Port ledger. Send the pair and compare the addresses and ports on each side of R1.',
      done:c=>pair(c)?.ok,learned:['One outside address, two outside ports. R1 uses the mapping to restore the right destination on each response.'],
    },
    {
      id:'ledger',kind:'task',title:'Read the router’s copy',support:'guided',focus:'R1',
      body:['Open Port ledger and send another pair. Read the TCP rows on R1 within 60 seconds. A closed connection eventually leaves the table. If a row expires, send both again.',
        'Inside global appears first. Match it to inside local in the same row. Here the outside local and outside global columns both name the same supplier socket.'],
      commands:[enable('R1'),table],goal:'Send a fresh pair in Port ledger, then find both rows with show ip nat translations.',
      done:c=>pair(c)?.ok && printed(c),learned:['The table can contain other requests, including DNS. Match the protocol, inside address and source port as well as the server.'],
    },
    {
      id:'policy',kind:'task',title:'Which sources qualify?',support:'guided',focus:'R1',
      body:['The two interfaces mark inside and outside. The overload rule names the outside port and an access control list (ACL). This use of an ACL selects traffic to translate. A source that misses the list can still be forwarded unchanged.',
        'On a wildcard mask, zero bits must match the address and one bits can vary. The clinic is a /24. Its final eight bits may vary, so the wildcard is 0.0.0.255.'],
      commands:[config,list,route('R2')],goal:'Read the NAT lines, CLINIC list and provider routing table.',
      done:c=>read(c,'boundary') && read(c,'selector') && read(c,'carrier'),
      learned:['R2 knows the handoff and supplier networks. It has no way to deliver replies to 192.168.10.0/24.'],
    },
    {
      id:'edge',kind:'task',title:'Take away one role',support:'guided',focus:'R1',
      body:['Temporarily remove the inside role on the clinic interface. The forwarding table stays intact. Send the pair again and compare the return path. An old table row can outlive a change.'],
      predict:question('What will reach SRV?','Nothing. The request must stop at R1.','A request with the original private source.',
        'The route is still present. It is the return at R2 that fails when the private source leaves unchanged.',1),
      commands:[...change('R1'),inside,edge('no ip nat inside',['no','Remove only this interface role.']),end('R1')],
      goal:'Remove the inside role on Gi0/0 and send a fresh pair. Check where the replies stop.',
      done:c=>!c.eng.s.devices.R1.ports['Gi0/0'].nat && pair(c)?.calls.every(t=>!t.translated && !t.ok && t.at==='R2'),
      learned:['The server received the connection request, yet the clients saw no response. A destination route on R1 alone cannot guarantee delivery back to the sender.'],
    },
    {
      id:'restore',kind:'task',title:'Restore the boundary',support:'guided',focus:'R1',proof:patProof,
      body:['Restore the inside role. Check Gi0/1 faces the provider, then send a new pair and display both rows. Prove the application on both desks.'],
      commands:[...change('R1'),inside,edge('ip nat inside',['ip nat inside','Accept private sources for the overload rule.']),
        outside,edge('ip nat outside',['ip nat outside','Identify the carrier-facing side.']),end('R1'),table,...desks.map(d=>page(d,'A'))],
      goal:goal('A'),done,learned:['The pair proved two return paths. The named requests also tested DNS and the application.'],
    },
    {
      id:'return',kind:'task',title:'An entry without a reply',support:'guided',fresh:fresh('A','gateway'),focus:'SRV',
      body:['The supplier has changed its default gateway. Send the pair and look at R1’s table, then run ip route on SRV. Its public clients are beyond its own subnet.'],
      predict:question('Does seeing both mappings guarantee both clients got a reply?','No. The server still needs a route back.','Yes. A row appears only on success.',
        'The outbound requests create the mappings before either response can arrive.'),
      commands:[enable('R1'),table,line('SRV','ip route',['default via','Which router handles a remote response? Compare its address with the site plan.'])],
      goal:'Send a pair, read both rows on R1 and check the server route. Leave the fault in place.',
      done:c=>printed(c)&&pair(c)?.calls.every(t=>t.translated && !t.ok) && read(c,'gateway'),
      learned:['SRV points to 203.0.113.3. It needs 203.0.113.1. A public source is usable only if the response reaches the provider router.'],
    },
    {
      id:'gateway',kind:'task',title:'Repair the supplier’s reply',support:'guided',focus:'SRV',
      body:['Replace the server’s default route for this live practice session. A production change would also need the persistent configuration. Retry the request from PC-B.'],
      commands:[line('SRV','ip route replace default via 203.0.113.1',['replace default','Replace the route for destinations outside the server LAN.'],['via','Use this neighboring router.']),page('PC-B','A')],
      goal:'Use the supplier gateway from the plan and fetch the orders page from PC-B.',
      done:c=>pageRead(c,'PC-B').state==='pass', learned:['Traffic now crosses R2 in both directions. A correct PAT configuration could not repair the wrong server gateway.'],
    },
    {
      id:'scope',kind:'task',title:'The second desk',support:'supported',fresh:fresh('P','narrow'),focus:'R1',
      body:['The next clinic has a /26. One desk works and the other does not. Send a pair and compare the actual sources to the wildcard in CLINIC.'],
      goal:'Read the list and capture both connections before editing.',
      hints:ladder('Compare how many bits can vary.','PC-B is in the upper half of this /26.','Run show access-lists on R1 and send a pair in Port ledger.'),
      done:c=>read(c,'selector') && pair(c)?.calls[0].ok && !pair(c)?.calls[1].translated,
      learned:['0.0.0.31 permits five bits to vary. This selects .64–.95 and misses PC-B at .100. All six host bits need to vary for this clinic.'],
    },
    {
      id:'cover',kind:'task',title:'Cover the approved range',support:'supported',focus:'R1',proof:patProof,
      body:['Keep the single standard selector named CLINIC. Replace entry 10 to cover this LAN only. Confirm the full path and both application requests.'],
      goal:goal('P'),done,
      hints:ladder('Six variable bits give 2⁶ − 1 = 63.','In standard list CLINIC remove entry 10 and enter a permit for 10.20.30.64 with wildcard 0.0.0.63.',reveal('P','narrow')),
      learned:['The address range in the selector now matches the entire /26. Both clients use the approved outside address.'],
    },
    makeTransfer('C','inside'),
  ],
  summary:['A route chooses the path out. The translation rule chooses a source for the reply.',
    'Inspect the same connection on both sides. A visible translation can coexist with a lost response.',
    'Compare more than one client, and prove the application after the final edit.'],
};
