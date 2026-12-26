import { fmtIp6, isLinkLocal6 } from '../engine/ipv6.js';

// Replay only the hops the simulator traversed. Neighbor Discovery is
// summarized at each hop, since the model resolves on demand and never
// records the actual timing of solicitation, advertisement or cache expiry.
function legFrames(eng, leg, from, seq, dir, error) {
  const frames = [], stamp = { seq, dir, v6: true };
  let links = [];
  for (const hop of leg.hops) {
    if (hop.kind === 'l2') { links.push(hop.link); continue; }
    const pkt = hop.pkt;
    const label = pkt.proto === 'icmp' ? (error ? 'ICMPv6 error' : dir === 'request' ? 'Echo request' : 'Echo reply') :
      pkt.proto === 'tcp' ? (pkt.flags?.includes('rst') ? 'TCP reset' : 'HTTPS connection') : pkt.proto.toUpperCase();
    const source = fmtIp6(pkt.src), target = fmtIp6(pkt.dst), next = fmtIp6(hop.nextHop);
    const seg = links.flatMap(link => [eng.s.links[link].a.dev, eng.s.links[link].b.dev])
      .find(id => eng.s.devices[id].kind === 'switch');
    const hopType = hop.nextHop === pkt.dst ? 'the destination' : isLinkLocal6(hop.nextHop) ? 'the link-local router' : 'the next router';
    frames.push({ ...stamp, kind:'ip', from, to:[hop.dev], seg, links, pkt, nextHop:hop.nextHop,
      label: (error ? '' : 'IPv6 ') + label + ' · ' + from + ' → ' + hop.dev,
      detail: 'Neighbor Discovery resolved ' + hopType + ' (' + next + ') on this link. ' +
        (from !== leg.hops[0]?.from?.dev ? 'Forwarding reduces the hop limit by one. The two IP addresses stay the same.' :
          'The IPv6 destination stays in the packet even when this frame goes to a gateway.'),
      line: source + ' → ' + target + '  ·  Hop limit ' + pkt.ttl });
    links = [];
    from = hop.dev;
  }
  const stopped = leg.outcome !== 'delivered';
  const local = leg.outcome === 'local-error';
  const sent = dir === 'request';
  if (stopped) {
    const why = {
      'no-route':'No matching IPv6 route. Check for a default router and a route to the destination.',
      'scope-unreachable':'A link-local source cannot cross to another LAN. Look for a usable global address and an advertised /64.',
      'nd-fail':'Neighbor Discovery could not resolve the next hop on this link.',
      'no-address':'The sending device has no usable IPv6 address.',
    };
    frames.push({ ...stamp, kind: local ? 'not-sent' : 'dropped', note:true, at:leg.at, from,
      label: 'IPv6 ' + (sent ? 'request' : 'reply') + (local ? ' not sent by ' : ' stopped at ') + leg.at,
      detail: why[leg.outcome] || why[leg.reason] || (leg.at + ' · ' + leg.reason) });
  } else {
    frames.push({ ...stamp, kind:sent ? 'delivered' : 'reply-home', note:true, at:leg.at,
      label: error ? 'ICMPv6 error reached ' + leg.at : 'IPv6 ' + (sent ? 'request' : 'reply') + ' reached ' + leg.at,
      detail: error ? 'A router returned an error. The endpoint did not answer the original request.' :
        sent ? 'This request arrived at its destination. There still has to be a return path.' :
          'A response reached the client. Read the console to check what the service returned.' });
  }
  return frames;
}

export function dualFrames(eng, {req,r}, seq) {
  const frames = legFrames(eng,r.fwd,req.from,seq,'request',false);
  if (r.rep) frames.push(...legFrames(eng,r.rep,r.fwd.at,seq,'reply',r.fwd.outcome !== 'delivered'));
  return frames;
}
