import { parseIp } from '../engine/ipv4.js';
import { BENCH } from './bench.js';
import { profile,tunnelKit } from './tunnel-bench.js';
import { fresh,line,ladder,question,reading } from './lesson-prompts.js';
import { assignment,current,passed,webRead,webCommand,webTarget } from './workshop-case.js';

const A=BENCH.A;
const table=line('R1','show ip route',['show ip route','Find the private prefix, the default and the exact public peer route. The most specific match wins.']);
const show=line('PC-A','ipconfig /all',['/all','Check the assigned DNS server separately from the gateway.']);
const size=n=>line('PC-A','ping -4 -n 1 -f -l '+n+' '+A.SRV,['-4 -n 1','Send a single IPv4 echo by address.'],
  ['-f','Set Do Not Fragment (DF). Report when the packet cannot fit.'],['-l '+n,'Set only the ICMP data size in bytes. The two headers add 28 more bytes.']);
const trial=c=>current(c,'profile-test');
const routes=c=>current(c,'show',e=>e.host==='R1' && e.what==='route');
const echo=(c,n)=>current(c,'ping',e=>e.host==='PC-A' && e.ip===parseIp(c.v.SRV) && e.df && e.size===n);
const edge=(c,n)=>echo(c,n)?.ok && echo(c,n+1)?.tooBig;
const plan=site=>{
  const p=profile(site);
  return [
    ['Transport','ISP between R1 '+p.home+' and the office R2 '+p.office+'. R1 must reach that exact peer through '+p.near+' outside the VPN.'],
    ['Private',p.split+' via the tunnel. DNS '+p.dns+' and SRV '+BENCH[site].SRV+' share this LAN.'],
    ['Video','PUB '+p.portal+' must see source '+(p.exit==='local'?p.home+' from the local breakout. Use a split profile.':p.office+' from the office. Use a full default profile.')],
    ['Size','Carrier MTU 1,500 B. Service envelope '+p.envelope+' B. Allow 28 B for IPv4 + ICMP or 40 B for IPv4 + TCP. Use an MSS within 16 B of the largest that fits.'],
    ['Service',webTarget(BENCH[site])],
  ];
};
export function tunnelProof(c){
  const p=profile(c.eng.s.bench);
  const part=(text,ok,tip)=>reading(c,text,'R1','profile-test',()=>true,ok,tip);
  const test=(n,pass)=>reading(c,pass?'Largest fitting echo':'One byte too large','PC-A','ping',
    e=>e.ip===parseIp(c.v.SRV) && e.df && e.size===n,e=>e.limit===p.mtu && (pass?e.ok:e.tooBig),
    'Check the active route and the IPv4 plus ICMP allowance.');
  return [
    part('Tunnel and private name',e=>e.up && e.dns && e.page,'Check the public peer, private route and resolver.'),
    part('Approved video exit',e=>e.exit && e.routeOK,'Compare the public source with the order.'),
    part('Upload under load',e=>e.page && e.copy.ok,'Check the service and the maximum TCP data that can fit.'),
    reading(c,'Forwarding table','R1','show',e=>e.what==='route',()=>true,'Check the installed private and public paths.'),
    test(p.payload,true),test(p.payload+1,false),webRead(c),
  ];
}
const done=passed(tunnelProof);
const goal=site=>'Use Run path tests in Remote gateway and read the R1 routes. On PC-A send DF echoes to '+BENCH[site].SRV+
  ' at the largest fitting size and one byte above. '+webTarget(BENCH[site]);
const failures={
  peer:['The configured public peer was wrong.','A successful provider heartbeat does not guarantee the logical handoff points to that peer.'],
  partial:['The private prefix omitted the resolver.','The smaller prefix contains the service but excludes DNS. A direct test can succeed before name resolution is possible.'],
  resolver:['The client was assigned a retired resolver.','A route to the right LAN cannot make an absent server answer.'],
  exit:['The public call used the wrong exit.','A private service can work in either profile. The public source distinguishes them.'],
  large:['The TCP data allowance exceeded the inner limit.','Headers and the provider envelope leave less room for the application. The small page still fits.'],
  tiny:['The TCP data allowance was below the agreed target.','A small segment can fit but leave too much of each packet unused for this service contract.'],
  coupled:['The resolver was outside the route and the upload was too large.','Fixing the prefix restores the name. A separate payload limit can then stop the larger transfer.'],
  moved:['The remote peer and resolver had both moved.','An incorrect peer prevents the private path. Once it comes up, DNS still needs a valid destination.'],
};
function method(site){
  const p=profile(site),v=BENCH[site];
  return 'In Remote gateway set peer '+p.office+', route '+p.expected+', DNS '+p.dns+' and MSS '+p.max+'. Apply and run the tests. On R1 use show ip route. On PC-A use ping -4 -n 1 -f -l '+p.payload+' '+v.SRV+
    ', then repeat with '+(p.payload+1)+' data bytes. Run '+webCommand(v).text+'.';
}
const finals=assignment(failures,(site,cause)=>({
  title:'Remote cover at '+BENCH[site].name,focus:'R1',ticket:'The remote team needs records, public video and a full image upload. Work from the new handoff order.',
  body:['One or two profile settings have drifted. Keep the managed transport intact. The previous site’s payload size may no longer fit.'],
  goal:goal(site),proof:tunnelProof,done,learned:['The provider still carries the peer traffic. Private DNS and the page work, video leaves by the approved exit and the new segment size fits.'],
  explain:'Which traffic took the wrong path or failed the size test? Show your payload calculation and the readings that prove the repair.',
  q:'Which problem explained the original results?',reveal:failures[cause][1]+' '+method(site),
}));

export const TUNNEL_LESSON={
  id:'L23',code:'APPRENTICESHIP · LESSON 23',short:'VPN & MTU',service:'tunnel',title:'The last few bytes',
  subtitle:'Trace private names, public exits and packet size',minutes:32,prepares:['M36','M37','M38','M39','M40'],
  objectives:['1.1','1.4','2.1','2.2','3.4','3.5','5.3','5.4','5.5'],
  objectiveNotes:{
    '1.1':'Account for layered headers','1.4':'TCP data versus ICMP payload','2.1':'Default, split route and host exception',
    '2.2':'MTU and payload budget','3.4':'Private DNS inside a tunnel','3.5':'Full and split VPN access',
    '5.3':'Resolver outside the protected route','5.4':'Large transfer stalls','5.5':'DF echo tests and route selection',
  },
  scope:'The provider supplies a managed VPN between two gateways. The two public interfaces exchange heartbeats. Client routing, private DNS and public egress use the packet engine. The visible link is a logical handoff. The model uses fixed encapsulation overhead, ordinary IPv4 headers, TCP without options and a payload budget for a large upload. The 16-byte allowance is a local target. The exercise omits cryptographic operations and adaptation by real TCP stacks.',
  consoles:['R1','R2'],kit:tunnelKit,plan,...finals,
  steps:[
    {
      id:'intro',kind:'explain',title:'Two ways out of one room',fresh:fresh('A'),
      body:['A remote team works behind R1. The clinic sits behind R2. The internet provider (ISP) carries a protected logical link between the gateways. A virtual private network (VPN) gives the team a private path across that public network.',
        'The clinic’s DNS and records are private. The video service PUB is public. A split profile directs only selected destinations through the tunnel. A full profile sends other remote traffic through the clinic too.',
        'The gateways still need the public path that carries the tunnel itself. Look for an exact route to the peer.'],
    },
    {
      id:'base',kind:'task',title:'Where do the two requests go?',support:'guided',focus:'R1',
      body:['Read the R1 routes. The /32 names the exact carrier address of R2. The /24 points at the clinic through Gi0/1. Other traffic uses the local ISP.',
        'Find the DNS address on PC-A. Run the path tests and note which public source reaches the video service.'],
      commands:[table,show,webCommand(A)],goal:'Inspect the routes and PC-A settings. Run path tests in Remote gateway and open the clinic page.',
      done:c=>routes(c) && c.ran('PC-A',/ipconfig\s+\/all/i) && trial(c)?.ok && webRead(c).state==='pass',
      learned:['The private query and page share the tunnel. The public video connection uses R1’s own address, 198.51.100.2.'],
    },
    {
      id:'full',kind:'task',title:'Send the default through the office',support:'guided',focus:'R1',
      body:['In Remote gateway change the VPN destination to 0.0.0.0/0. Leave the exact peer route in place. Run the tests. This deliberately departs from today’s split profile.'],
      predict:question('Which address should the public service see now?','198.51.100.6 at the office','198.51.100.2 locally','R2 now translates and forwards the public connection. The peer /32 remains more specific than the full default.'),
      commands:[table],goal:'Apply 0.0.0.0/0. Run path tests and inspect R1’s new routes.',
      done:c=>trial(c)?.source===profile('A').office && trial(c).page && routes(c),
      learned:['The video connection still succeeds, but it uses the office exit. The /32 keeps the outer peer reachable without depending on the tunnel.'],
    },
    {
      id:'name',kind:'task',title:'When half a network is not enough',support:'guided',fresh:fresh('A','partial'),
      body:['A new route includes only the lower half of the clinic network. Try the server IP directly. Then ask for the page by name. Locate the DNS server in the site plan.'],
      commands:[size(32),webCommand(A),table],
      goal:'Run both client tests. Compare the selected route and the path tests for the resolver and server.',
      done:c=>echo(c,32)?.ok && webRead(c).state==='fail' && routes(c) && trial(c)?.viaDNS==='Local' && trial(c)?.viaPage==='Tunnel',
      learned:['192.168.20.0/25 covers .0–.127. The server at .10 works by address. The private resolver at .153 is outside that interval.'],
    },
    {
      id:'split',kind:'task',title:'Cover the whole clinic',support:'guided',
      body:['Select 192.168.20.0/24. Keep DNS on the private resolver. Repeat the paths and check a named request.'],
      commands:[webCommand(A)],goal:'Apply the /24 split profile. Run path tests and try the page again.',
      done:c=>trial(c)?.ok && webRead(c).state==='pass',learned:['The name and the page now travel privately while public video exits locally.'],
    },
    {
      id:'small',kind:'task',title:'Small charts work, images stall',support:'guided',fresh:fresh('A','large'),
      body:['The maximum transmission unit (MTU) limits the size of an IP packet on this path. The service wraps each private packet in an 80-byte envelope. A 1,500-byte public path leaves 1,420 bytes inside.',
        'A small echo and the health page may pass even if the upload cannot. Run all three checks.'],
      commands:[size(32),webCommand(A)],goal:'Compare a small echo, the page and the upload in Run path tests.',
      done:c=>echo(c,32)?.ok && webRead(c).state==='pass' && trial(c)?.page && !trial(c).copy.ok,
      learned:['The profile allows 1,460 bytes of TCP data. Add 40 bytes of IPv4 and TCP headers, then 80 more outside. That makes 1,580 bytes.'],
    },
    {
      id:'boundary',kind:'task',title:'Find the exact edge',support:'guided',
      body:['An ordinary IPv4 echo uses 20 bytes of IP header and 8 bytes of ICMP. Subtract 28 from the 1,420-byte inner MTU. The Windows -l option counts only echo data.',
        'Set Do Not Fragment with -f. Try the largest calculated data size and one more byte over the same path.'],
      predict:question('Which echo payload should just fit?','1,420 bytes','1,392 bytes','The inner limit already has to include 28 bytes of headers.',1),
      commands:[size(1392),size(1393)],goal:'Try both sizes. Look for an echo reply and then a fragmentation message.',
      done:c=>edge(c,1392),learned:['1,392 bytes made the trip. With just one extra byte, this path cannot carry the packet intact.'],
    },
    {
      id:'segment',kind:'task',title:'A different header for TCP',support:'guided',
      body:['Maximum segment size (MSS) describes TCP data. With no options, allow 20 bytes for IPv4 and 20 for TCP. 1,420 − 40 leaves 1,380 bytes. That is 12 fewer than the largest echo payload.'],
      goal:'In Remote gateway set Client TCP MSS to 1380. Apply and repeat the path tests.',
      done:c=>trial(c)?.ok && c.eng.s.vpn.config.mss===1380,
      learned:['The bulk transfer now meets the profile. Observing both sides of the size boundary was stronger evidence than relying on a small ping.'],
    },
    {
      id:'compare',kind:'task',title:'A new handoff',support:'supported',fresh:fresh('P','practice'),
      body:['The on-call room now uses an office exit for public traffic. The envelope is 100 bytes. Compare all the current readings before editing.'],
      goal:'Read the R1 routes, PC-A DNS settings and Remote gateway path tests.',
      hints:ladder('Separate reachability of the public peer, private names and traffic exit.','Compare the client DNS server and the public source with the order.','Run show ip route on R1, ipconfig /all on PC-A and Run path tests.'),
      done:c=>routes(c) && c.ran('PC-A',/ipconfig\s+\/all/i) && trial(c)?.up && !trial(c).dns && !trial(c).exit,
      learned:['The peer is reachable. The private resolver has moved and public video still exits locally. Recalculate the headers for this handoff too.'],
    },
    {
      id:'correct',kind:'task',title:'Recalculate the payload',support:'supported',proof:tunnelProof,
      body:['Apply the correct resolver, full profile and MSS. Check the packet size with a pair of DF probes and confirm both services.'],
      goal:goal('P'),done,hints:ladder('Keep the exact peer route. An office exit needs the full VPN default.','The inside packet can be 1,400 bytes. Subtract 28 for echo data and 40 for TCP data.',method('P')),
      learned:['The two echoes differ by just one byte. The TCP maximum is 1,360. Video now reaches the public service through the office.'],
    },
    finals.makeTransfer('C','coupled'),
  ],
  summary:['Keep the public transport reachable. A VPN can be up with a missing route or an incorrect DNS setting.',
    'Check the public source and private service separately.','Subtract the tunnel envelope once. Subtract the headers for the protocol you are actually testing.'],
};
