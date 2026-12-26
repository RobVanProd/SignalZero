// Packet view for the service bench. DHCP shows the client's segment from
// the transaction recorded by the Windows client. A relay's far-side work is
// described in the caption. A timeout never reveals the cause by itself.
import { framesFor } from '../engine/frames.js';
import { fmtIp } from '../engine/ipv4.js';
import { fmtIp6 } from '../engine/ipv6.js';
import { dualFrames } from './dual-frames.js';

function dhcpFrames(eng, e) {
  const link = e.host === 'PC-A' ? 'pca' : 'pcb';
  const other = e.host === 'PC-A' ? 'PC-B' : 'PC-A';
  const d = eng.s.devices[e.host];
  const endpoints = eng.flood(e.host,d.nic,null).endpoints;
  const router = endpoints.find(ep => ep.dev === 'R1');
  const path = router?.path.map(h => h.link) || [link];
  const otherInVlan = endpoints.some(ep => ep.dev === other);
  const tag = router?.tag;
  const rows = e.frames.map(f => {
    if (f.proto === 'ICMP') return {
      kind: 'notice', label: 'ICMP · port unreachable', from: 'R1', to: [e.host], seg: 'SW1', links: path,
      detail: 'The host answered, but the renewal found no listener on UDP 67. A reachable host can have a stopped service.',
    };
    const what = f.info.split(' ')[1], broad = f.dst === '255.255.255.255';
    const reply = ['Offer', 'ACK', 'NAK'].includes(what);
    const local = eng.s.mirror && (f.source === other || (!broad && !f.source && e.rogue));
    const details = {
      Discover: 'The client has no lease. It broadcasts from 0.0.0.0 on UDP 68 to UDP 67. R1 needs a relay to reach a server on another subnet.',
      Offer: local ? 'A device on this LAN proposed an address directly. Compare the server identifier with the site plan.' :
        'The server proposes an address. The relay on R1 returns the offer on this LAN. The client still needs an acknowledgement.',
      Request: broad ? 'The client broadcasts its choice. The relay forwards the request to the server for the client subnet.' :
        local ? 'PC-A asks the local issuer directly to extend its lease. No relay is needed on the same subnet.' :
        'The client can still use its address. It asks the issuing server directly to extend the lease. R1 forwards this like ordinary IP traffic.',
      ACK: e.mode === 'renew' ? 'The server confirms the extension. The address can stay the same as the expiry moves forward.' :
        'The server confirms the address and options. The PC can now install the mask, gateway and DNS servers.',
      NAK: 'The server rejected the previous address. The client must stop using it and start discovery again.',
    };
    return {
      kind: 'dhcp', label: 'DHCP ' + what + (broad ? ' · broadcast' : ' · unicast'), bcast: broad,
      detail: details[what] + (tag ? ' The trunk carries VLAN ' + tag + '.' : ''),
      from: reply ? local ? other : 'R1' : e.host, to: [...(reply ? [e.host] : local ? [other] : router ? ['R1'] : []), ...(broad && otherInVlan ? [other] : [])],
      links: local ? ['pca','pcb'] : [...path, ...(broad && otherInVlan ? [link === 'pca' ? 'pcb' : 'pca'] : [])], seg: 'SW1',
      line: f.src + ' → ' + f.dst + '  /  ' + f.info,
    };
  });
  if (!e.ok) rows.push({ kind: 'timeout', at: e.host, note: true, label: 'No lease confirmed',
    detail: 'The PC did not receive a usable acknowledgement. Check the client state before deciding what it can still reach.' });
  return rows;
}

export function serviceFrames(eng, probes, events) {
  const lease = events.find(e => e.type === 'dhcp' && e.frames);
  if (lease) return dhcpFrames(eng, lease);
  const frames = probes.some(p => p.r.fwd?.pkt?.v6) ? probes.flatMap((p,i) =>
    p.r.fwd?.pkt?.v6 ? dualFrames(eng,p,i+1) : framesFor(eng,[p]).map(f => ({...f,seq:i+1}))) : framesFor(eng, probes);
  for (const f of frames) {
    if (f.v6) continue;
    const { req, r } = probes[f.seq - 1] || {};
    const icmp = { 'ttl-exceeded': 'Time Exceeded', 'net-unreachable': 'Network Unreachable',
      'host-unreachable': 'Host Unreachable', 'port-unreachable': 'Port Unreachable' }[r?.kind];
    if (f.kind === 'ip' && f.dir === 'reply' && icmp) f.label = 'ICMP ' + icmp + ' · ' + f.from + ' → ' + f.to[0];
    if (f.kind === 'reply-home' && icmp) {
      f.label = 'ICMP ' + icmp + ' reached ' + f.at;
      f.detail = icmp === 'Time Exceeded' ?
        'The probe ran out of TTL at a router. Its ICMP message identifies one hop. A trace can now try a larger TTL.' :
        'An ICMP error came back from ' + r.fwd.at + '. The original request did not reach its destination.';
    }
    if (f.kind === 'dropped' && /no route to/.test(f.reason)) {
      f.label = (f.dir === 'reply' ? 'Reply' : 'Request') + ' stopped at ' + f.at;
      f.detail = f.at + ' has ' + f.reason + '. Read its active table for a matching route in this direction.';
    }
    if (f.kind === 'dropped' && /denied .* by ACL/.test(f.reason)) {
      f.label = 'Filtered at ' + f.at;
      f.detail = 'Packet ' + f.reason + '. Compare the protocol and port to the rules, starting at the top.';
    }
    if (f.kind === 'arp-failed') f.detail = 'No ARP reply for ' + fmtIp(f.nh) +
      ' reached ' + f.from + '. Check the address and which devices share that broadcast domain.';
    if (!req || req.proto === 'icmp') continue;
    const translation=r?.fwd?.nat?.find(n=>n.router===f.from);
    if (translation && f.kind==='ip') {
      const n=translation,inside=fmtIp(n.inside)+':'+n.insidePort,external=fmtIp(n.outside)+':'+n.port;
      f.detail=f.dir==='reply'?
        'PAT at '+n.router+' restores the destination socket. The reply came to '+external+' and now goes to '+inside+'.':
        'PAT at '+n.router+' changes the source socket from '+inside+' to '+external+'. The destination is still '+fmtIp(f.pkt.dst)+':'+f.pkt.dport+'.';
    }
    const label = req.dport === 53 ? 'DNS' : req.dport === 443 ? 'HTTPS connection' : req.proto.toUpperCase();
    if (f.kind === 'ip' && !f.label) f.label = label + ' · ' + f.from + ' → ' + f.to[0];
    if (f.kind === 'delivered') f.detail = 'The packet reached ' + f.at + '. The service still has to accept it and send a useful reply.';
    if (f.kind === 'reply-home' && !icmp) f.detail = 'A response reached ' + f.at + '. Read the console to tell a successful response from an error.';
  }
  for (const e of events) {
    if (e.type === 'tdr') frames.push({
      kind: 'cable', note: true, at: e.host, cable: e,
      label: 'Cable test · ' + e.host + ' ' + e.port + ' · ' + e.status,
      detail: (e.sampled !== e.changeSeq ? 'This reading predates a change. Run the test again to measure the current path. ' : '') +
        (e.status === 'Open' ? 'The reflection indicates an open end. Compare the distance with the length to the patch panel.' :
          'The pairs have a termination. Check speed, duplex and whether the right ports are connected.'),
    });
    if (e.type === 'port-reading') frames.push({
      kind: 'port', note: true, at: e.host, status: e.status,
      label: e.host + ' ' + e.port + ' · ' + e.status + (e.speed ? ' · ' + e.speed + ' Mb/s ' + e.duplex : ''),
      detail: ({
        connected: 'There is carrier. Compare speed and duplex at the other end. A working link can still go to the wrong network.',
        notconnect: 'The port is enabled but has no link. Check both ends and the cable path.',
        disabled: 'An administrator has shut this port down. Check the work order before enabling it.',
        inactive: 'The assigned access VLAN is missing or inactive.',
      })[e.status] || 'Compare this port with the switch plan and its peer.',
    });
    if (e.type === 'dns' && e.addrs6?.length)
      frames.push({ kind: 'answer', note: true, at: e.host, label: 'AAAA answer · ' + e.name,
        detail: 'The resolver returned ' + e.addrs6.map(fmtIp6).join(', ') + ' over IPv4. The IPv6 path still needs its own test.' });
    if (e.type === 'dns' && e.qtype !== 'AAAA' && e.addr != null)
      frames.push({ kind: 'answer', note: true, at: e.host, label: 'DNS answer · ' + e.name,
        detail: 'The queried server returned ' + fmtIp(e.addr) + '. This test does not replace the address in the Windows application cache.' });
    if (e.type === 'http') {
      if (e.cache && e.ip != null) frames.unshift({ kind: 'lookup', note: true, at: e.host, label: 'Cached address · ' + (e.family === 6 ? fmtIp6(e.ip) : fmtIp(e.ip)),
        detail: 'Windows reused an unexpired ' + (e.family === 6 ? 'AAAA' : 'A') + ' answer for ' + e.hostname + '.' });
      frames.push({ kind: 'result', note: true, at: e.host, label: e.status ? 'HTTP ' + e.status : 'No HTTP response',
        detail: e.status ? 'The application answered over IPv' + (e.family || 4) + '. Check the status and the body.' :
          'No HTTP status arrived. Compare name resolution and connection setup in the console.' });
    }
  }
  return frames.length ? frames : null;
}
