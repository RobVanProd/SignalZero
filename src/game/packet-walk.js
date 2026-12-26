// Decode a saved console transaction. Never send another packet: a second
// ARP lookup, DHCP renewal or PAT allocation would change the observations.
// The simulator records L2 links followed by the packet AS RECEIVED on the
// next IP interface. Use that packet for every preceding link in its LAN.
import { fmtAddr } from '../engine/ipv6.js';
import { macLinux } from '../engine/model.js';

const ip = v => v == null ? 'Unassigned' : fmtAddr(v);
const field = (key,value,why,before) => ({key,value,why,before,changed:before!=null && value!==before});
const v6 = p => typeof p.dst==='string';
const limit = p => v6(p)?'Hop limit':'TTL';
const tag = hop => hop.tag==null?'Untagged':'VLAN '+hop.tag;
function protocol(p) {
  if (p.proto==='icmp' || p.proto==='icmpv6') return (v6(p)?'ICMPv6':'ICMP')+' · '+(p.icmpType || 'echo');
  const flags=p.flags?.length?' · '+p.flags.join('/').toUpperCase():'';
  return p.proto.toUpperCase()+' '+p.sport+' → '+p.dport+flags;
}

function tagNote(link,prev) {
  if(link.tag!=null) {
    if(prev && prev.tag==null) return 'The switch adds an 802.1Q tag so the next port can identify VLAN '+link.tag+' on the shared link.';
    return 'The 802.1Q tag identifies VLAN '+link.tag+' on this link. It sits in the Ethernet header, outside the IP packet.';
  }
  if(prev?.tag!=null) return 'The switch removes the VLAN '+prev.tag+' tag for this untagged exit. The receiving device can use an ordinary Ethernet frame.';
  return link.vlan?'There is no tag on the wire. The switch associates this traffic with VLAN '+link.vlan+' by port configuration.':
    'This frame crosses the link without an 802.1Q tag. That alone does not tell you which network the next device will use.';
}

function addressLesson(arp,nh,pkt) {
  const from=arp?.how==='cached'?'The ARP cache supplied the hardware address.':
    arp?.how==='stale'?'The host reused an older ARP entry while checking its neighbor.':
    arp?.how==='resolved'?'An ARP exchange supplied the hardware address.':
    v6(pkt)?'IPv6 uses Neighbor Discovery to resolve a neighbor on this link.':'ARP maps a local IPv4 next hop to a hardware address.';
  if(arp?.proxy) return 'A router answered ARP on another device’s behalf. The frame goes to that router while the packet keeps the destination IP.';
  if(nh==null) return from;
  return (nh===pkt.dst?'The next IP hop is the destination itself. ':
    'The next hop is '+ip(nh)+'. The packet is addressed to '+ip(pkt.dst)+'. ')+from;
}

function linkStep(side,link,arrival,arp,previous,routed) {
  const pkt=arrival.pkt, last=previous?.pkt, prior=previous?.link, mac=previous?.arp;
  const nh=arp?.nh ?? arrival.nextHop;
  const translated=last && (last.src!==pkt.src || last.dst!==pkt.dst);
  const ttl=limit(pkt);
  const ttlWhy=(v6(pkt)?'IPv6 calls this counter the hop limit. ':'TTL means Time to Live. ')+
    'A forwarding router reduces it by one to prevent indefinite circulation. An Ethernet switch leaves it alone.';
  const changeSrc='Source translation lets the outside host reply to the router’s public address. '+
    (pkt.proto==='icmp'?'The router keeps a mapping for the echo reply.':'A port mapping identifies the original conversation.');
  const changeDst='The router matched the returning traffic to its translation entry and restored the internal destination.';
  const tagWhy=tagNote(link,routed?null:prior);
  const fields=[
    field('Source IP',ip(pkt.src),last && last.src!==pkt.src ? changeSrc:
      'This identifies the sender as seen on this link. The address generally stays the same across routing unless a device translates it.',last && ip(last.src)),
    field('Destination IP',ip(pkt.dst),last && last.dst!==pkt.dst ? changeDst:
      'This is the packet’s destination. The hardware address on the local frame can belong to an intermediate router.',last && ip(last.dst)),
    field(ttl,String(pkt.ttl),ttlWhy,last && String(last.ttl)),
    field('Protocol',protocol(pkt),pkt.proto==='tcp'?'TCP flags describe this part of a connection. Read the two port numbers in the direction of this packet.':
      pkt.proto==='udp'?'UDP has ports but no connection handshake. Check the return traffic to see whether the application answered.':
      'Read the ICMP message type. An error can reach the sender even when its original request never reached the destination.',last && protocol(last)),
    field('802.1Q',tag(link),tagWhy,prior && tag(prior)),
  ];
  if(arp?.srcMac && arp.mac) {
    fields.push(field('Source MAC',macLinux(arp.srcMac),'The transmitting interface puts its hardware address on the frame. A switch forwards that frame. A router constructs a new one.',mac?.srcMac && macLinux(mac.srcMac)),
      field('Destination MAC',macLinux(arp.mac),addressLesson(arp,nh,pkt),mac?.mac && macLinux(mac.mac)));
  }
  const where=link.from.dev;
  let title,note;
  if(!previous){
    title=side==='Request'?'Send the first frame':'Start a separate reply';
    note=addressLesson(arp,nh,pkt);
    if(side==='Reply') note='The reply has its own route and initial '+ttl+'. '+note;
  }else if(routed){
    title=translated?'Translate and route':'Route to the next network';
    note=where+' reduced the '+ttl+' from '+last.ttl+' to '+pkt.ttl+'. '+
      (translated ? (last.src!==pkt.src ? changeSrc:changeDst) :
      'The IP endpoints stayed the same. The router built a new frame'+(nh==null?'':' for '+ip(nh))+'.');
  }else{
    title=prior.tag==null && link.tag!=null?'Add the VLAN tag':prior.tag!=null && link.tag==null?'Remove the VLAN tag':'Switch the frame';
    note=tagWhy+' The switch leaves the IP addresses and '+ttl+' unchanged.';
  }
  return {side,title,note,from:link.from,to:link.to,fields,routed,translated:!!translated,
    tag:tag(link),via:arrival.dev,nh:nh==null?null:ip(nh)};
}

// A generated ICMP error is a packet with its own trip home. Reaching
// the sender does not make the original service available.
function ending(side,leg,probe) {
  const who=leg.at;
  const isReply=side==='Reply';
  const nh=leg.nh==null?'its next hop':ip(leg.nh);
  const stop=(title,note)=>({side,title,note,at:who,stop:true});
  if(leg.acl) {
    const rule=leg.acl.implicit?'the implicit refusal at the end':leg.acl.seq!=null?'line '+leg.acl.seq:'a deny rule';
    return stop('Filtered at '+who,'The access list '+leg.acl.name+' stopped the packet at '+rule+'. A deliberate block can be the expected result. Check the source, destination and direction against policy.');
  }
  if(leg.outcome==='ttl-exceeded') return stop(limit(leg.pkt)+' expired at '+who,
    'Forwarding would exhaust the packet’s lifetime. A traceroute deliberately uses small limits to discover intermediate routers. Check the next probe before diagnosing a failed route.');
  if(leg.reason==='arp-fail' || /^ARP for next hop/.test(leg.reason)) return stop('No ARP reply at '+who,
    who+' needs a hardware address for '+nh+'. The IP packet cannot leave on this link until that address is known. Check the next hop, cable and VLAN.');
  if(leg.reason==='nd-fail' || leg.outcome==='addr-unreachable' || leg.ndBlocked || /^address resolution/.test(leg.reason))
    return stop('No neighbor reply at '+who,'IPv6 could not resolve '+nh+'. '+(leg.ndBlocked?'A filter blocked a Neighbor Discovery message.':'Check the on-link address and the path for Neighbor Discovery messages.'));
  if(leg.outcome==='scope-unreachable') return stop('Address scope ends at '+who,'IPv6 link-local addresses only have meaning on one link. A router cannot forward them onto another.');
  if(leg.outcome==='local-error') {
    const details={
      'no-address':'The sender has no usable address in this IP family. Check its adapter before troubleshooting the far end.',
      'no-route':'The sender found no usable route. Check its prefix and default gateway.',
      'media-disconnected':'The interface has no carrier. Inspect the cable and whether both ends are enabled.',
      'gateway-off-link':'The configured gateway is outside the local prefix. Verify the mask and the router address together.',
    };
    return stop(who+' could not send',details[leg.reason] || 'The sender could not start this trip. Check its interface and local forwarding settings.');
  }
  if(leg.outcome==='host-unreachable' || leg.outcome==='net-unreachable' || /^no route/.test(leg.reason))
    return stop('No matching route at '+who,'The router could not find a way toward '+ip(leg.pkt.dst)+'. Check the longest matching prefix and any default route. An unreachable message may travel back from here.');
  if(leg.outcome!=='delivered') return stop('Forwarding stopped at '+who,leg.reason || 'This packet never reached the indicated destination.');
  if(isReply) {
    const detail={
      'reply':'An echo reply proves this sampled round trip worked. Try the actual application separately.',
      'rst':'A TCP reset came back. The network delivered a refusal. Check the listener and policy for that port.',
      'syn-ack':'The server acknowledged the connection request. This trace stops before the certificate and HTTP response. Read the command output for those.',
      'udp-reply':'An answer came back to the client port. Check the content of the reply in the console.',
      'port-unreachable':'An ICMP error came back. The destination could be reached but the UDP request was refused.',
    };
    return {side,at:who,title:'Reply reached '+who,note:detail[probe.kind] || 'An error report made it back. Read the request path to find the original stopping point.'};
  }
  if(leg.service==='filtered-host') return stop('The host did not answer','The packet reached '+who+' but a local filter discarded it. The return path has no packet to carry.');
  const action={
    'tcp-refused':'No listener accepted the connection. The host generated a TCP reset.',
    'tcp-open':'A listening TCP port generated a SYN/ACK. That response still needs a path back.',
    'echo':'The host received an echo request and generated an echo reply.',
    'udp-open':'The UDP service generated a response. Check the return path next.',
    'udp-closed':'The port was closed. The host generated an ICMP port unreachable message.',
  };
  return {side,at:who,title:'Request reached '+who,note:probe.rep ? action[leg.service] || 'Inspect the reply next.':
    probe.status==='ok'?'The sender handled this address locally. No network cable was needed.':'There was no recorded return packet.'};
}

function legSteps(side,leg,probe) {
  const steps=[];
  let links=[], previous=null, index=0;
  for(const hop of leg.hops || []) {
    if(hop.kind==='l2') { links.push(hop);continue; }
    const arp=leg.arps?.[index++];
    for(const [i,link] of links.entries()){
      const step=linkStep(side,link,hop,arp,previous,i===0 && !!previous);
      steps.push(step);
      previous={pkt:hop.pkt,link,arp};
    }
    links=[];
  }
  steps.push(ending(side,leg,probe));
  return steps;
}

function leaseSteps(frames) {
  let last,offers=0;
  const steps=frames.map(f=>{
    const broadcast=f.dst==='255.255.255.255';
    const [message,xid]=f.info.split(' - Transaction ID ');
    const sending=/^DHCP (Discover|Request)/.test(message);
    let note;
    if (message==='DHCP Discover') {
      note='The client starts with no leased address. Its broadcast can reach a server on this network or a relay that forwards it.';
    } else if (message.startsWith('DHCP Offer')) {
      offers++;
      note=(offers>1?'Another server has offered an address. Compare the source with the approved server list.':
        'This is an offer. The client must still request the address and receive an acknowledgement.')+
        (f.server?' Server '+f.server+' supplied it. A relay can deliver the offer on the client network.':'');
    } else if(message.startsWith('DHCP Request')) {
      note=!broadcast?'The client already has a lease. It first tries to renew directly with the original server. This unicast can work even when a broadcast relay is missing.':
        message.includes('rebinding')?'The original server did not renew the lease. The client now asks any available DHCP server.':
        offers?'The client broadcasts its choice. Other servers can release the addresses they offered.':
        'The client asks whether it may reuse an address it remembers. A fresh discovery can follow if that request fails.';
    } else if(message==='DHCP ACK'){
      note='The server approved the lease. Inspect the resulting address, mask, gateway and DNS settings. An answer alone cannot prove they came from the right server.';
    } else if(message==='DHCP NAK'){
      note='The server rejected the address request. Look for another discovery from the client before deciding how this exchange ended.';
    } else {
      note='An ICMP error came back. The destination was reachable but the UDP port refused this request. Check the service on that host.';
    }
    const fields=[
      field('Sender',f.src,f.src==='0.0.0.0'?'A new client can send DHCP before it owns an address.':'This is the source observed on the client network.',last?.src),
      field('Destination',f.dst,broadcast?'A limited broadcast stays on this local network. A relay can start a separate trip toward the server.':'This is the IP destination in the recorded message.',last?.dst),
    ];
    if(xid)fields.push(field('Transaction',xid,'A transaction ID links a request with its replies when multiple clients are asking at once.',last?.xid));
    last={...f,xid};
    return {side:'DHCP',title:message,note,fields,tag:f.proto,from:{dev:f.src,port:sending?'Client':'Responder'},
      to:{dev:f.dst,port:broadcast?'Broadcast':sending?'Server':'Client'}};
  });
  const ok=last.info.startsWith('DHCP ACK');
  const asked=/^DHCP (Discover|Request)/.test(last.info);
  const why=asked?'No reply followed this request in the capture. Check the server and the path used by this particular request.':
    ok?'The DHCP exchange completed. Verify the actual settings before testing a remote application.':steps.at(-1).note;
  steps.push({side:'DHCP',title:ok?'Lease acknowledged':asked?'No answer recorded':'No lease confirmed',
    at:'Client',note:why,stop:!ok});
  return steps;
}

export function packetWalk(cap) {
  if(cap?.frames?.length) return leaseSteps(cap.frames);
  const p=cap?.probe;
  if(!p?.fwd) return [];
  return [...legSteps('Request',p.fwd,p),...(p.rep?legSteps('Reply',p.rep,p):[])];
}

// Store just the previous findings for an immediate repeat. A summary
// cannot recursively retain an entire shift's packet and address history.
export function walkFindings(cap) {
  const steps=packetWalk(cap);
  const kind=cap.probe?.kind;
  const replied={reply:'Echo reply','syn-ack':'TCP SYN/ACK',rst:'TCP reset','udp-reply':'UDP response','port-unreachable':'Port unreachable'};
  const result=replied[kind] || (kind?'ICMP error':null);
  return steps.filter(s=>s.at).map(s=>[s.side,
    s.side==='Reply' && result && !s.stop?result+' at '+s.at:s.title]);
}
