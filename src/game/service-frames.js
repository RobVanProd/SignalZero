// Packet view for the service bench. DHCP shows the client's segment from
// the transaction recorded by the Windows client. A relay's far-side work is
// described in the caption. A timeout never reveals the cause by itself.
import { framesFor } from '../engine/frames.js';
import { fmtIp } from '../engine/ipv4.js';

function dhcpFrames(e) {
  const link = e.host === 'PC-A' ? 'pca' : 'pcb';
  const other = e.host === 'PC-A' ? 'PC-B' : 'PC-A';
  const rows = e.frames.map(f => {
    if (f.proto === 'ICMP') return {
      kind: 'notice', label: 'ICMP · port unreachable', from: 'R1', to: [e.host], seg: 'SW1', links: ['r1-lan',link],
      detail: 'The host answered, but the renewal found no listener on UDP 67. A reachable host can have a stopped service.',
    };
    const what = f.info.split(' ')[1], broad = f.dst === '255.255.255.255';
    const reply = ['Offer', 'ACK', 'NAK'].includes(what);
    const details = {
      Discover: 'The client has no lease. It broadcasts from 0.0.0.0 on UDP 68 to UDP 67. R1 needs a relay to reach a server on another subnet.',
      Offer: 'The server proposes an address. The relay on R1 returns the offer on this LAN. The client still needs an acknowledgement.',
      Request: broad ? 'The client broadcasts its choice. The relay forwards the request to the server for the client subnet.' :
        'The client can still use its address. It asks the issuing server directly to extend the lease. R1 forwards this like ordinary IP traffic.',
      ACK: e.mode === 'renew' ? 'The server confirms the extension. The address can stay the same as the expiry moves forward.' :
        'The server confirms the address and options. The PC can now install the mask, gateway and DNS servers.',
      NAK: 'The server rejected the previous address. The client must stop using it and start discovery again.',
    };
    return {
      kind: 'dhcp', label: 'DHCP ' + what + (broad ? ' · broadcast' : ' · unicast'), detail: details[what], bcast: broad,
      from: reply ? 'R1' : e.host, to: [reply ? e.host : 'R1', ...(broad ? [other] : [])],
      links: [link, 'r1-lan', ...(broad ? [link === 'pca' ? 'pcb' : 'pca'] : [])], seg: 'SW1',
      line: f.src + ' → ' + f.dst + '  /  ' + f.info,
    };
  });
  if (!e.ok) rows.push({ kind: 'timeout', at: e.host, note: true, label: 'No lease confirmed',
    detail: 'The PC did not receive a usable acknowledgement. Check the client state before deciding what it can still reach.' });
  return rows;
}

export function serviceFrames(eng, probes, events) {
  const lease = events.find(e => e.type === 'dhcp' && e.frames);
  if (lease) return dhcpFrames(lease);
  const frames = framesFor(eng, probes);
  for (const f of frames) {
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
    const label = req.dport === 53 ? 'DNS' : req.dport === 443 ? 'HTTPS connection' : req.proto.toUpperCase();
    if (f.kind === 'ip' && !f.label) f.label = label + ' · ' + f.from + ' → ' + f.to[0];
    if (f.kind === 'delivered') f.detail = 'The packet reached ' + f.at + '. The service still has to accept it and send a useful reply.';
    if (f.kind === 'reply-home' && !icmp) f.detail = 'A response reached ' + f.at + '. Read the console to tell a successful response from an error.';
  }
  for (const e of events) {
    if (e.type === 'dns' && e.addr != null)
      frames.push({ kind: 'answer', note: true, at: e.host, label: 'DNS answer · ' + e.name,
        detail: 'The queried server returned ' + fmtIp(e.addr) + '. This test does not replace the address in the Windows application cache.' });
    if (e.type === 'http') {
      if (e.cache && e.ip != null) frames.unshift({ kind: 'lookup', note: true, at: e.host, label: 'Cached address · ' + fmtIp(e.ip),
        detail: 'Windows reused an unexpired answer for ' + e.hostname + '. No fresh A query was needed.' });
      frames.push({ kind: 'result', note: true, at: e.host, label: e.status ? 'HTTP ' + e.status : 'No HTTP response',
        detail: e.status ? 'The application answered the request. Check the status and the body.' :
          'No HTTP status arrived. Compare name resolution and connection setup in the console.' });
    }
  }
  return frames.length ? frames : null;
}
