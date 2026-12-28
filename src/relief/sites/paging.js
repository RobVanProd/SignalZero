// R56–R60. Phone boot, Audience, Server selection, Carrier policy.
import { siteLab } from '../field.js';

export function paging(n) {
  const { pick, rotated, read, plan } = siteLab(n);
  const colors = rotated(['Blue','Amber','Pump'],n), voice=120+n;
  const steps = [['DHCP discover','UDP 68 → 67'],['DHCP offer','UDP 67 → 68'],['TFTP first read','UDP high → 69']];
  const trace = pick(steps), wires=steps.map(a=>a[1]);
  const legacy = pick([['10.6.4.21','A',8],['172.18.4.21','B',16],['192.168.4.21','C',24]]);
  const group=`239.44.${n+1}.9`, unicast=legacy[0], reserved=`245.10.${n+1}.8`;
  const dest=[group,unicast,reserved,'255.255.255.255'];
  const routes = rotated(['Pier','Museum','Gate'],n), weights=[80,120,95], secure=n%2===0;
  const signal=secure?'TLS over TCP 5061':'UDP 5060';
  const screens=['IP 47','IP 50','IP 51','UDP 500'];
  const kind=pick(['GRE carriage','ESP encrypted payload','AH integrity only','IKE initial exchange']);
  const required=screens[['GRE carriage','ESP encrypted payload','AH integrity only','IKE initial exchange'].indexOf(kind)];
  const source=180+n, ceiling=1380+n*8;
  return plan('Dispatch','Move the right conversation',`Paging console ${n+2}`,
    'All stations stand by','The shift needs desk phones, a group announcement and a routed site feed. Repair the delivery channels without sending each page to every desk.',
    ['Handset','Provisioning','Paging server','Carrier edge'],[
      {
        title:'The boot trace',points:'1.4.dhcp 1.4.tftp 1.4.udp 1.4.broadcast 1.7.apipa',
        caller:'A desk phone cannot finish its boot. Replay the address and provisioning exchange, then attach the correct voice network.',
        contract:`The boot relay carries voice VLAN ${voice}. Test the missing ${trace[0]} exchange. Approved services are DHCP and a local read-only TFTP provisioning service. The DHCP server supplies the boot server address.`,
        idea:'A fresh DHCP client broadcasts from UDP 68 to server port 67. An offer goes back to client port 68. A TFTP client begins at UDP 69, then the server uses its chosen transfer port. This desk allows that return flow separately.',
        walk:'Read the stopped packet and its direction. Restore only that exchange. A 169.254 address on the Windows test set means the normal lease was missing. Recheck the relay VLAN separately.',
        fields:[['boot','Exchange allowed at the failed stage',trace[1],pick(wires,1),wires],['vid','Relay input VLAN',voice,voice+30,1,4094]],
        tests:[
          read('Boot capture','Replay at the policy boundary','Required packet crosses the filter',c=>[c.boot===trace[1],
            `${trace[0]} · ${c.boot} allowed\n${c.boot===trace[1]?'Packet forwarded':trace===steps[2]?'Lease present, image request dropped':'Lease incomplete · test set falls back to 169.254.1.76'}`,
            'A lease and an image transfer are separate steps. Inspect source and destination ports from the sender’s position.']),
          read('Discovery reach','Broadcast from handset port','Relay sees the initial request',c=>[c.vid===voice,
            `Destination 255.255.255.255 · VLAN ${voice}\nRelay listens on VLAN ${c.vid} · ${c.vid===voice?'one discovery':'no discovery'}`,
            'The first broadcast stays in a single VLAN until a relay forwards it.']),
        ],
      },
      {
        title:'Only the subscribed desks',points:'1.4.unicast 1.4.multicast 1.4.broadcast 1.7.abc 1.7.d 1.7.e 1.7.loop',
        caller:'One stream goes to a subscribed group. An older address register still needs a historical network boundary for one desk.',
        contract:`Subscribers joined ${group}. ${unicast} is one operator, configured /24. Use the old class default only in the historical register. Class D is multicast, Class E is reserved. A diagnostic check to 127.0.0.1 stays on one host.`,
        idea:'One unicast address reaches one host. A multicast group reaches its members. A local broadcast reaches the whole broadcast domain. Networks use explicit prefixes now. Class A, B and C default masks are historical.',
        walk:'Use the registered 239 group. Compare the observed recipients with the list. For the old log only, use first octet 1–126 for /8, 128–191 for /16 or 192–223 for /24. Keep the live /24 unchanged.',
        fields:[['page','Announcement destination',group,unicast,[...dest,'127.0.0.1']],['oldMask','Archive prefix length',legacy[2],legacy[2]===8?16:8,1,32]],
        tests:[
          read('Who heard it?','Four listeners and two bystanders','Exactly four group members',c=>[c.page===group,
            `${c.page}\n`+(c.page===group?'4 members · 0 bystanders':c.page===unicast?'1 operator only':c.page===reserved?'Reserved · no delivery':c.page==='127.0.0.1'?'Local loopback only':'All 6 desks including two bystanders'),
            '224.0.0.0/4 is the multicast block. 240.0.0.0/4 is the traditional Class E range with special exceptions including the limited broadcast.']),
          read('Old register','Historical grouping, separate from live routes','Historical boundary reproduced',c=>[c.oldMask===legacy[2],
            `${unicast} · archive /${c.oldMask} · ${2**(32-c.oldMask)} total addresses\nLive prefix stays /24`,
            `The historical register uses Class ${legacy[1]}. Never infer a current interface mask from its first octet.`]),
        ],
      },
      {
        title:'Nearest by policy',points:'1.4.anycast 1.4.sip 1.4.tcp 1.4.udp 2.1.bgp',
        caller:'A registration service shares an IP among three sites. Direct each new session to the contracted site, and use the carrier’s negotiated signaling transport.',
        contract:`All three announce the same prefix. For this table the highest local preference wins. Raise ${routes[0]} to 150. The handset requires ${secure?'SIP over TLS':'legacy SIP over UDP'} on its standard port.`,
        idea:'Anycast uses the same destination at multiple sites. Routing chooses one site for a given path. SIP sets up the call. Its signaling port is separate from the media stream.',
        walk:'Compare the three local preferences and the destination of the registration. Select the site for new sessions. Use TCP 5061 with TLS, or UDP 5060 for this legacy profile.',
        fields:[['target','Site to prefer',routes[0],routes[2],['Pier','Museum','Gate']],['sip','SIP registration',signal,secure?'UDP 5060':'TLS over TCP 5061',['UDP 5060','TLS over TCP 5061','UDP 5061']]],
        tests:[
          read('Route to one','Anycast registration address','Approved node selected',c=>[c.target===routes[0],
            routes.map((site,j)=>`${site} · ${site===c.target?150:weights[j]}`).join('\n')+`\nOne registration arrives at ${c.target}`,
            'Nearness here follows routing policy. It need not be the shortest physical distance.']),
          read('Register','Signaling exchange only','Registrar accepts the stated profile',c=>[c.sip===signal,
            `Client ${c.sip}\nRegistrar ${secure?'requires TLS':'expects a UDP datagram'} · ${c.sip===signal?'200 OK':'no compatible listener'}`,
            'A successful registration shows that signaling worked. A separate test call is needed for audio quality.']),
        ],
      },
      {
        title:'Not every number is a port',points:'1.4.gre 1.4.ah 1.4.esp 1.4.ike 1.4.icmp',
        caller:'The carrier is carrying several approved flows. A change copied a protocol number into the wrong part of the service sheet.',
        contract:`Service ${source} on the ${colors[0]} feed uses ${kind}. Read the IP protocol field independently of UDP ports. No NAT traversal here. The carrier sent an ICMP fragmentation-needed message with next-hop MTU ${ceiling}. Use the largest unfragmented IPv4 echo data field. No IP options.`,
        idea:'GRE is IP protocol 47. Native ESP uses 50 and can provide confidentiality. AH uses 51 for integrity and authentication. Initial IKE normally uses UDP 500. ICMP is its own protocol and can return delivery errors.',
        walk:'Read the protocol or the UDP destination, then subtract 20 IPv4 and eight ICMP header bytes from the reported MTU. The replay uses pre-recorded headers only.',
        fields:[['header','Data stream selector',required,pick(screens,1),screens],['feedback','IPv4 echo payload',ceiling-28,ceiling,32,1500,'bytes']],
        tests:[
          read('Header replay','Provider demultiplexer','Correct protocol or UDP exchange',c=>[c.header===required,
            `${kind} · selected ${c.header}\n${c.header===required?'Handed to the intended handler':'No matching handler'}`,
            'IP protocol numbers and transport ports have different meanings. GRE does not provide encryption by itself.']),
          read('Error return','ICMP destination unreachable · DF set','Largest echo that fits',c=>[c.feedback+28===ceiling,
            `Sent ${c.feedback} + 28 headers = ${c.feedback+28} bytes\n${c.feedback+28>ceiling?'ICMP type 3 code 4 · next MTU '+ceiling:'Reply · '+(ceiling-28-c.feedback)+' bytes unused'}`,
            'DF forbids fragmentation. ICMP feedback identifies the limiting IP packet size, including the IP and ICMP headers.']),
        ],
      },
    ]);
}
