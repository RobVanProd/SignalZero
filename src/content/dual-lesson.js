import { parseIp6 as ip6 } from '../engine/ipv6.js';
import { parseIp as ip } from '../engine/ipv4.js';
import { hostAddr6 } from '../engine/net6.js';
import { BENCH } from './bench.js';
import { dualPage, hasPrefix, V6_FLOORS } from './dual-bench.js';
import { healthUrl, serviceName } from './service-bench.js';
import { change, end, fresh, ladder, line, pc, port, question, reading, rotateCase, saw } from './lesson-prompts.js';

const A = V6_FLOORS.A;
const causes = {
  forwarding: 'R1 was configured as an IPv6 host, with routing disabled',
  length: 'a /68 on the desk LAN left too few bits for SLAAC',
  silent: 'R1 suppressed all Router Advertisements on the desk LAN',
  unrouted: 'R1 lacked the planned IPv6 address on the server LAN',
};
export const repairIPv6 = (site, fault) => {
  const p = V6_FLOORS[site];
  const lan = port('R1','g0/0','The client-facing LAN.');
  const commands = {
    forwarding: [line('R1','ipv6 unicast-routing',['unicast-routing','Let R1 forward IPv6 packets. IOS can then advertise prefixes on active IPv6 interfaces.'])],
    length: [lan,
      line('R1','no ipv6 address ' + p.first + '/68',['no','Remove the old address with its exact prefix length. An interface can have several IPv6 addresses.']),
      line('R1','ipv6 address ' + p.first + '/64',['/64','Leave 64 bits for each desk to add its interface identifier.'])],
    silent: [lan,line('R1','no ipv6 nd ra suppress',['no','Resume both periodic advertisements and replies to solicitations.'])],
    unrouted: [port('R1','g0/1','The server-facing interface.'),
      line('R1','ipv6 address ' + p.gateway + '/64',[p.gateway,'This is also the next hop configured on SRV.'])],
  };
  return [...change('R1'),...commands[fault],end('R1')];
};
const ipconfig = pc('ipconfig /all',['/all','Read IPv4 and IPv6 on the same adapter. Find the global, temporary and link-local addresses.']);
const routes = pc('route print -6',['-6','Show IPv6 routes. ::/0 is the default. Its next hop can be link-local.']);
const adv = line('R1','show ipv6 interface g0/0',['g0/0','Read the prefix length and Neighbor Discovery (ND) advertisement settings on the desk LAN.']);
const route6 = line('R1','show ipv6 route',['route','Find connected /64 networks and local /128 addresses.']);
const lookup = site => pc('nslookup -type=AAAA ' + serviceName(BENCH[site]),['AAAA','Ask the configured resolver for IPv6 addresses. The resolver itself uses IPv4 here.']);
const ping = (site,id = 'PC-B') => line(id,'ping -6 -n 1 ' + V6_FLOORS[site].srv,
  ['-6','Use only IPv6.'],['-n 1','Send one ICMPv6 echo to SRV by literal address.']);
const curl = (site,n) => pc('curl -' + n + ' -i ' + healthUrl(BENCH[site]),
  ['-' + n,'Try only IPv' + n + '. A retry over the other address family could hide a fault.'],['-i','Show the HTTP status with the response.']);
const tests = site => [ipconfig,lookup(site),ping(site),curl(site,4),curl(site,6)];
const verify = site => 'On PC-A, run ipconfig /all and nslookup -type=AAAA ' + serviceName(BENCH[site]) +
  '. From PC-B ping ' + V6_FLOORS[site].srv + ' over IPv6. From PC-A use curl -4 and curl -6 on ' + healthUrl(BENCH[site]) + '.';
const instructions = (site,fault) => 'On R1 use ' + repairIPv6(site,fault).map(c => c.text).join(', ') + '. ' + verify(site);
const cmd = re => e => !e.unknown && re.test(e.line.trim());
const configured = cmd(/^ipconfig\s+\/all$/i);
const routerRead = c => c.ran('R1',/^sh(?:ow)?\s+ipv6\s+int(?:erface)?\s+g\w*0\/0/i);
const direct = (e,v,p) => e.name === serviceName(v) && e.qtype === 'AAAA' && e.ok &&
  e.server === ip(v.SRV) && e.addrs6?.length === 1 && e.addrs6[0] === ip6(p.srv);

export function dualProof(c) {
  const { eng, v } = c;
  const p = V6_FLOORS[eng.s.bench], page = healthUrl(v);
  const get = family => reading(c,'HTTP 200 · curl -' + family,'PC-A','http',e => e.url === page && e.requestedFamily === family,
    e => e.status === 200 && !e.insecure && (e.family || 4) === family &&
      e.ip === (family === 6 ? ip6(p.srv) : ip(v.SRV)) && dualPage(c,page,family),
    e => e.stage === 'resolve' ? 'Check the name and this family’s record.' : 'Check the IPv' + family + ' path to the service and the response from the planned server.');
  return [
    reading(c, 'ipconfig /all · SLAAC + router','PC-A','command',configured,
      () => hasPrefix(eng,'PC-A'), 'Compare the global prefix and default router to the plan. New clients need regular advertisements.'),
    reading(c, 'Direct AAAA lookup','PC-A','dns',e => e.qtype === 'AAAA' && e.name === serviceName(v),
      e => direct(e,v,p), 'The planned server must publish its IPv6 address. This query reaches DNS over IPv4.'),
    reading(c, 'IPv6 echo to SRV','PC-B','ping',e => e.ip === ip6(p.srv),
      e => e.ok && hasPrefix(eng,'PC-B') && eng.probe({from:'PC-B',dst:ip6(p.srv),proto:'icmp'}).kind === 'reply',
      'Read the client settings and R1’s table. Both LANs need the correct prefixes and a route back.'),
    get(4), get(6),
  ];
}
const signed = c => dualProof(c).every(row => row.state === 'pass');
const good = (c,n) => dualProof(c)[n].state === 'pass';
export { evidence as v6Effects };
const evidence = {
  forwarding: 'Both port addresses existed. Without IPv6 forwarding, R1 sent no advertisements and could not carry traffic between networks.',
  length: 'A default router appeared, but no usable global address. A /68 leaves 60 bits. The Windows client needs 64 bits for its interface identifier.',
  silent: 'R1 had the right /64 and could forward packets. The LAN setting suppressed periodic advertisements and answers to solicitations.',
  unrouted: 'The wired desk had an address and a router. R1 lacked the connected server prefix, so IPv6 packets stopped there.',
};
function makeTransfer(site,fault) {
  return {
    id:'transfer', kind:'task', support:'independent', title:'A hidden outage at ' + BENCH[site].name,
    fresh:fresh(site,'transfer'), diagram:'docs', focus:'PC-A', proof:dualProof,
    ticket:'The ordinary browser still opens the clinic page. The IPv6-only check fails. A change was made on R1 overnight.',
    body:['Use the plan and the console readings to locate the fault. Keep IPv4 working. Restore ordinary automatic addressing on the desk LAN.'],
    goal:verify(site), done:signed,
    learned:['Both desks have the planned IPv6 network. The page responds over each protocol independently.'],
    explain:{q:'What failed on R1? Name one observation that ruled out another cause. Explain how the website could still appear healthy.'},
    check:{ q:'Which finding explains the original outage?', options:Object.entries(causes).map(([id,text]) =>
      ({ text:text[0].toUpperCase() + text.slice(1) + '.', fault:id, why:evidence[fault] })) },
    reveal:{[fault]:evidence[fault] + ' ' + instructions(site,fault)},
  };
}

export const DUAL_REMEDIES = {
  'v6-family':{ title:'One name can have two paths', body:[
    'The resolver gives a client IPv4 addresses in A records and IPv6 addresses in AAAA records. An IPv4 query can ask for either.',
    'An application can try the other family when one connection fails. Test the same page twice, selecting one family each time.',
  ] },
  'v6-router':{ title:'Two things come from an advertisement', body:[
    'The sender’s link-local address and a nonzero router lifetime let the PC learn a default router. An advertised /64 with the autonomous flag lets the PC form an address.',
    'These can fail separately. A default route can exist when the PC has only a link-local source. No router can forward that source to a different link.',
  ] },
};

export const DUAL_LESSON = {
  id:'L09', code:'APPRENTICESHIP · LESSON 9', service:'dual', title:'One name, two paths',
  short:'Dual stack', subtitle:'Watch a desk learn IPv6 and test each address family', minutes:27,
  prepares:['M11','M19','M60'], objectives:['1.8','3.4','5.3','5.5'],
  objectiveNotes:{'1.8':'Dual stack, link-local scope and Neighbor Discovery', '3.4':'SLAAC, Router Advertisements, A and AAAA',
    '5.3':'Separate address, prefix and route failures','5.5':'Family-specific tests and console evidence'},
  faults:Object.keys(causes), cases:causes, draw:rotateCase(['C','D'],causes), makeTransfer,
  plan:site => {
    const p = V6_FLOORS[site], v = BENCH[site];
    return [['Desks','R1 Gi0/0 ' + p.first + '/64 and fe80::1. Advertise the /64 and a default router. Both Windows desks use SLAAC.'],
      ['Server','R1 Gi0/1 ' + p.gateway + '/64 and fe80::2. SRV uses ' + p.srv + '/64 with the global gateway manually configured.'],
      ['Name', serviceName(v) + ' has A ' + v.SRV + ' and AAAA ' + p.srv + '. Resolver ' + v.SRV + '.'],
      ['Page',healthUrl(v)]];
  },
  steps:[
    {
      id:'intro', kind:'explain', title:'One cable, two networks', fresh:fresh('A'),
      body:['A dual-stack PC uses IPv4 and IPv6 on the same link. Each protocol has its own addresses and routing table. A working website can use either path.',
        'An IPv6 address has eight groups of four hexadecimal digits (0–9 and a–f). Drop leading zeros and use :: once for a run of zero groups. Here, 2001:db8:84:10::1 ends in 0000:0000:0000:0001.',
        'Each group is 16 bits. A /64 fixes the first four groups. A client can fill in the remaining 64 bits. Switch between the IPv4 and IPv6 diagrams as you work.'],
    },
    {
      id:'addresses', kind:'task', title:'Read one adapter', support:'guided', commands:[ipconfig,routes],
      body:['A link-local address beginning fe80: stays on its link. A router can use one to identify itself to its neighbors. A percent sign and number identify the local interface.',
        'R1 sends Router Advertisements (RAs). A PC can learn a default router from the sender and use an advertised /64 to create its own address. That is stateless address autoconfiguration (SLAAC). Windows also makes a temporary address for outgoing traffic.'],
      predict:question('Can the default gateway be link-local when the server is on another network?', 'Yes, the gateway itself is on this link','No, the gateway must use a global address',
        'Only the first hop needs to reach the gateway. The destination in the packet is still the remote server.',0,'v6-router'),
      goal:'Read PC-A’s addresses and its IPv6 routing table. Find ::/0 via fe80::1.',
      done:c => good(c,0) && c.ran('PC-A',/^route\s+print\s+-6/i),
      learned:['PC-A sees IPv4, a link-local IPv6 address and two addresses in the global /64. The IPv6 default route came from the router.'],
    },
    {
      id:'records', kind:'task', title:'Ask for the other address', support:'guided',
      body:['An A record holds an IPv4 address. An AAAA record holds an IPv6 address. The resolver is reached at ' + BENCH.A.SRV + ' over IPv4.'],
      predict:question('Does an AAAA answer prove the IPv6 website is reachable?', 'Yes', 'No',
        'A DNS answer tells the application an address to try. This query never needed IPv6 connectivity.',1,'v6-family'),
      goal:'Ask explicitly for both types. Select the last exchange and check which protocol carried the query.',
      commands:[pc('nslookup -type=A ' + serviceName(BENCH.A),['A','IPv4 address record.']), lookup('A')],
      done:c => good(c,1) && saw(c,'dns','PC-A',e => e.qtype === 'A' && e.addr === ip(BENCH.A.SRV) && e.name === serviceName(BENCH.A)),
      learned:['The server supplied ' + A.srv + '. The desk can now attempt an IPv6 connection.'],
    },
    {
      id:'neighbor', kind:'task', support:'guided', title:'Follow the IPv6 next hop',
      body:['IPv6 uses ICMPv6 Neighbor Discovery to resolve a local next hop to its link address. A Neighbor Solicitation asks who owns it. A Neighbor Advertisement supplies the answer.',
        'Read the local neighbors and send one echo. Follow the first two frames. The destination stays the same while the hop limit drops by one at R1.'],
      predict:question('Whose link address does PC-A need to send the first frame?', 'SRV on the other floor', 'R1 on this floor',
        'The server is off-link. The desk resolves the local router, which then resolves the server on the next link.',1,'v6-router'),
      goal:'Read the IPv6 neighbors on PC-A and ping the server by its IPv6 address.',
      commands:[pc('netsh interface ipv6 show neighbors',['neighbors','Look for fe80::1 and its physical address.']),ping('A','PC-A')],
      done:c => c.ran('PC-A',/^netsh\s+interface\s+ipv6\s+show\s+neighbors/i) && c.verified('PC-A',A.srv),
      learned:['The Windows client can use its temporary address as the source. R1 forwards that packet without translating the two IPv6 addresses.'],
    },
    {
      id:'baseline', kind:'task', title:'Make fallback impossible', support:'guided', proof:dualProof,
      body:['A client may automatically use IPv4 when IPv6 fails. Use curl -4 for IPv4 alone and curl -6 for IPv6 alone. These are two distinct service tests.',
        'Keep the client configuration, the name lookup and an echo from the other desk beside those results.'],
      commands:tests('A'),goal:verify('A'),done:signed,
      learned:['Both families work. A direct lookup, an echo and a request to the named service test different parts of the path.'],
    },
    {
      id:'no-ads', kind:'task', title:'The addresses are still on R1', support:'guided', fresh:fresh('A','forwarding'),
      ticket:'A copy of Bench A has restarted. R1 still has addresses but IPv6 forwarding was turned off.',
      body:['Use a newly started client. There is no previously learned address or router to conceal the change. Look for a Router Advertisement interval on R1.'],
      predict:question('Can DNS return the right AAAA value while curl -6 fails?', 'Yes', 'No',
        'DNS still works over IPv4. The client lacks an IPv6 route to the server.',0,'v6-family'),
      goal:'Inspect PC-A and R1, look up AAAA and compare both page requests.',
      commands:[ipconfig,adv,lookup('A'),curl('A',4),curl('A',6)],
      done:c => !c.eng.s.devices.R1.ipv6Routing && saw(c,'command','PC-A',configured) && routerRead(c) &&
        good(c,1) && good(c,3) && saw(c,'http','PC-A',e => e.requestedFamily === 6 && !e.ok && e.stage === 'connect' && e.url === healthUrl(BENCH.A)),
      learned:['IPv4 still reaches the page. The desk has only link-local IPv6 and no IPv6 default route. No IPv6 frame leaves PC-A for SRV.'],
    },
    {
      id:'restore-v6', kind:'task', title:'Start forwarding and advertising', support:'guided', proof:dualProof,
      body:['Enable IPv6 routing globally on R1. Read the desk-facing interface again. The first advertisement arrives immediately in this simulator. Recheck both families.'],
      commands:[...repairIPv6('A','forwarding'),adv,...tests('A')], goal:verify('A'), done:signed,
      learned:['The prefix and router reached the desk without a DHCPv6 exchange. Existing IPv4 services stayed available.'],
    },
    {
      id:'scope', kind:'task', support:'guided', title:'The default exists, but the source cannot travel',
      fresh:fresh('A','length'),
      body:['Another installer entered /68 on the desk interface. With 68 network bits only 60 remain for hosts. The Windows SLAAC identifier needs 64.',
        'A router can advertise a default even if the prefix cannot form a usable SLAAC address. Check the route, the source and the response at R1.'],
      predict:question('Will a default router by itself let the desk reach SRV?', 'Yes', 'No',
        'R1 will not forward a packet with a link-local source onto the server LAN.',1,'v6-router'),
      goal:'Inspect PC-A’s address and route, check the prefix on R1, then send an IPv6 echo from PC-A.',
      commands:[ipconfig,routes,adv,ping('A','PC-A')],
      done:c => {
        const a = hostAddr6(c.eng,c.eng.s.devices['PC-A']);
        return a.routers.length > 0 && !a.addrs.length && saw(c,'command','PC-A',configured) && routerRead(c) &&
          c.ran('PC-A',/^route\s+print\s+-6/i) && c.pingFailed('PC-A',A.srv);
      },
      learned:['Follow the first request. The frame reaches R1, which returns an ICMPv6 error. The link worked. The source had the wrong scope.'],
    },
    {
      id:'correct', kind:'task', support:'guided', title:'Give the desks a /64', proof:dualProof,
      body:['Remove the incorrect prefix, then set the intended /64 on Gi0/0. Check the connected routes and verify both families.'],
      commands:[...repairIPv6('A','length'),route6,...tests('A')], goal:verify('A'),done:signed,
      learned:['The same router can now provide both the prefix and a usable default. The two distinct /64s are directly connected.'],
      check:question('Which observation rules out complete silence from the router on a freshly started PC?', 'A default router learned through an RA','A link-local address',
        'A PC can create a link-local address by itself. An RA-learned default is evidence of an advertisement.',0,'v6-router'),
    },
    {
      id:'quiet', kind:'task', title:'A silent interface', support:'supported', fresh:fresh('P','silent'), diagram:'docs', proof:dualProof,
      ticket:'Bench B has new desks. Both LAN prefixes are correct. The installer disabled advertisements on one interface.',
      body:['Inspect the suppression setting. The all option stops even solicited replies. Restore regular advertisements.'],
      hints:ladder('Check IPv6 forwarding first, then inspect the desk-facing port.',
        'On R1 read show ipv6 interface g0/0. Compare the suppression line with the desk’s route print -6.',
        instructions('P','silent')),
      goal:verify('P'),done:signed,learned:[evidence.silent],
    },
    {
      id:'other-floor', kind:'task', title:'The desks look right', support:'supported', fresh:fresh('P','unrouted'), diagram:'docs', proof:dualProof,
      ticket:'Another Bench B was recabled. The new desks have learned a default but the server LAN is missing from R1’s IPv6 table.',
      body:['Compare the two interface prefixes with the plan. SRV already has a fixed address and next hop.'],
      hints:ladder('The router must have a route for each LAN. The client’s own default route only takes traffic as far as R1.',
        'On R1 compare show ipv6 interface brief and show ipv6 route. Locate the server’s planned gateway.',
        instructions('P','unrouted')),
      goal:verify('P'),done:signed,learned:[evidence.unrouted],
    },
    makeTransfer('C','forwarding'),
  ],
  summary:['Read a global, temporary and link-local address. Explain the difference between a prefix and a default router.',
    'Follow the local IPv6 next hop. Check the advertised prefix and connected routes on R1.',
    'Compare DNS records and prove the same named page works over IPv4 and IPv6 separately.'],
};
