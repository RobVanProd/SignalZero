// Inside an entry of an access list: what "?" prints, and words that are shortened as everywhere in IOS. The parser of the entry
// (parseAce, parseAce6) knows which words can stand at a place; here they get the text that a device prints beside them. IPv4:
// copied from "?" screens of a Cisco 2611 and of a switch; the rarer UDP ports and IPv6: from memory (docs/SIMULATION_MODEL.md).
const NOWHERE = '\0'; // a word that fits at no place
const ONCE = new Set(['log', 'established']);

const ACTIONS = { permit: 'Specify packets to forward', deny: 'Specify packets to reject' };
const PROTOCOLS = {
  ahp: 'Authentication Header Protocol', eigrp: "Cisco's EIGRP routing protocol", esp: 'Encapsulation Security Payload', gre: "Cisco's GRE tunneling", icmp: 'Internet Control Message Protocol', igmp: 'Internet Gateway Message Protocol',
  ip: 'Any Internet Protocol', ipinip: 'IP in IP tunneling', ipv6: 'Any IPv6', ospf: 'OSPF routing protocol', pim: 'Protocol Independent Multicast', tcp: 'Transmission Control Protocol', udp: 'User Datagram Protocol',
};
const REST = {
  eq: 'Match only packets on a given port number', gt: 'Match only packets with a greater port number', lt: 'Match only packets with a lower port number', neq: 'Match only packets not on a given port number',
  range: 'Match only packets in the range of port numbers', log: 'Log matches against this entry', established: 'Match established connections',
};
export const PORT_TEXT = {
  tcp: {
    bgp: 'Border Gateway Protocol (179)', chargen: 'Character generator (19)', cmd: 'Remote commands (rcmd, 514)', daytime: 'Daytime (13)', discard: 'Discard (9)', domain: 'Domain Name Service (53)', echo: 'Echo (7)',
    exec: 'Exec (rsh, 512)', finger: 'Finger (79)', ftp: 'File Transfer Protocol (21)', 'ftp-data': 'FTP data connections (20)', gopher: 'Gopher (70)', hostname: 'NIC hostname server (101)', ident: 'Ident Protocol (113)',
    irc: 'Internet Relay Chat (194)', klogin: 'Kerberos login (543)', kshell: 'Kerberos shell (544)', login: 'Login (rlogin, 513)', lpd: 'Printer service (515)', nntp: 'Network News Transport Protocol (119)',
    'pim-auto-rp': 'PIM Auto-RP (496)', pop2: 'Post Office Protocol v2 (109)', pop3: 'Post Office Protocol v3 (110)', smtp: 'Simple Mail Transport Protocol (25)', sunrpc: 'Sun Remote Procedure Call (111)',
    tacacs: 'TAC Access Control System (49)', talk: 'Talk (517)', telnet: 'Telnet (23)', time: 'Time (37)', uucp: 'Unix-to-Unix Copy Program (540)', whois: 'Nicname (43)', www: 'World Wide Web (HTTP, 80)',
  },
  udp: {
    biff: 'Biff (mail notification, comsat, 512)', bootpc: 'Bootstrap Protocol (BOOTP) client (68)', bootps: 'Bootstrap Protocol (BOOTP) server (67)', discard: 'Discard (9)', dnsix: 'DNSIX security protocol auditing (195)',
    domain: 'Domain Name Service (DNS, 53)', echo: 'Echo (7)', isakmp: 'Internet Security Association and Key Management Protocol (500)', 'mobile-ip': 'Mobile IP registration (434)', nameserver: 'IEN116 name service (obsolete, 42)',
    'netbios-dgm': 'NetBios datagram service (138)', 'netbios-ns': 'NetBios name service (137)', 'netbios-ss': 'NetBios session service (139)',
    'non500-isakmp': 'Internet Security Association and Key Management Protocol (4500)', ntp: 'Network Time Protocol (123)', 'pim-auto-rp': 'PIM Auto-RP (496)', rip: 'Routing Information Protocol (router, in.routed, 520)',
    snmp: 'Simple Network Management Protocol (161)', snmptrap: 'SNMP Traps (162)', sunrpc: 'Sun Remote Procedure Call (111)', syslog: 'System Logger (514)', tacacs: 'TAC Access Control System (49)', talk: 'Talk (517)',
    tftp: 'Trivial File Transfer Protocol (69)', time: 'Time (37)', who: 'Who service (rwho, 513)', xdmcp: 'X Display Manager Control Protocol (177)',
  },
};
const ICMP = {
  'administratively-prohibited': 'Administratively prohibited', echo: 'Echo (ping)', 'echo-reply': 'Echo reply', 'host-unreachable': 'Host unreachable', 'net-unreachable': 'Net unreachable',
  'packet-too-big': 'Fragmentation needed and DF set', 'port-unreachable': 'Port unreachable', redirect: 'All redirects', 'time-exceeded': 'All time exceededs', traceroute: 'Traceroute', 'ttl-exceeded': 'TTL exceeded',
  unreachable: 'All unreachables',
};
const ICMP6 = {
  'beyond-scope': 'Destination beyond scope', 'destination-unreachable': 'Destination address is unreachable', 'echo-reply': 'Echo reply', 'echo-request': 'Echo query', 'hop-limit': 'Hop limit exceeded in transit',
  'nd-na': 'Neighbor discovery neighbor advertisements', 'nd-ns': 'Neighbor discovery neighbor solicitations', 'no-route': 'No route to destination', 'packet-too-big': 'Packet too big',
  'parameter-problem': 'All parameter problems', 'port-unreachable': 'Port unreachable', 'router-advertisement': 'Neighbor discovery router advertisements', 'router-solicitation': 'Neighbor discovery router solicitations',
  'time-exceeded': 'All time exceeded', unreachable: 'All unreachable',
};

/** The words that can follow after these, or null if the entry went wrong before its end. */
const following = (parse, toks) => {
  const r = parse([...toks, NOWHERE]), typed = toks.map(t => t.toLowerCase());
  return r.errTok === toks.length ? [...new Set(r.want)].filter(w => !(ONCE.has(w) && typed.includes(w))) : null;
};

/** "per tcp an h 10.0.0.5 eq dom": every word that only one of the possible words begins with is spelled out. */
export function spellOut(parse, toks) {
  const out = [];
  for (const t of toks) {
    const low = t.toLowerCase(), can = following(parse, out) || [], hits = can.filter(w => /^[a-z]/.test(w) && w.startsWith(low));
    out.push(!can.includes(low) && hits.length === 1 ? hits[0] : t);
  }
  return out;
}

/**
 * What "?" prints after these words of an entry: { rows: [[word, text], ...], cr }, or null if no entry begins like this.
 * kind: standard, extended or v6. cr: the entry is complete as it stands.
 */
export function aceHelp(parse, kind, toks) {
  const said = spellOut(parse, toks), can = following(parse, said);
  if (!can) return null;
  const proto = said[1]?.toLowerCase(), last = said.at(-1)?.toLowerCase(), v6 = kind === 'v6';
  const first = said[2]?.toLowerCase(), end = first === 'any' ? 3 : v6 && first !== 'host' ? 3 : 4; // where the source ends
  const side = said.length >= end ? 'destination' : 'source', Side = side === 'source' ? 'Source' : 'Destination';
  const address = () => {
    if (kind === 'standard') return last === 'host' ? ['Hostname or A.B.C.D', 'Host address'] : /^\d/.test(last) ? ['A.B.C.D', 'Wildcard bits'] : ['Hostname or A.B.C.D', 'Address to match'];
    if (last === 'host') return v6 ? ['X:X:X:X::X', `IPv6 ${side} address x:x::y`] : ['Hostname or A.B.C.D', `${Side} address`];
    if (v6) return ['X:X:X:X::X/<0-128>', `IPv6 ${side} prefix x:x::y/<z>`];
    return can.length === 1 ? ['A.B.C.D', `${Side} wildcard bits`] : ['A.B.C.D', `${Side} address`];
  };
  const text = w => {
    if (w === 'any') return `Any ${side} ${v6 ? 'prefix' : 'host'}`;
    if (w === 'host') return kind === 'standard' ? 'A single host address' : `A single ${side} host`;
    if (can.includes('NUM')) return PORT_TEXT[proto]?.[w];
    return ACTIONS[w] ?? REST[w] ?? (said.length > 1 && proto === 'icmp' ? (v6 ? ICMP6 : ICMP)[w] : PROTOCOLS[w]);
  };
  return { rows: can.map(w => (w === 'NUM' ? ['<0-65535>', 'Port number'] : w === 'PROTO' ? ['<0-255>', v6 ? 'An IPv6 protocol number' : 'An IP protocol number'] : w === 'IP' || w === 'IP6' ? address() : [w, text(w)])), cr: !!parse(said).ace };
}
