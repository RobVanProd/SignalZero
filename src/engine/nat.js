// The PAT table behind `show ip nat translations`. Rows come from traffic that is really sent in the scenario (the
// player's commands and the monitored applications, never the game's own goal checks), one per conversation, and they
// disappear with age.
// Ages are the IOS defaults of `ip nat translation {icmp|dns|udp|finrst}-timeout`: ICMP and DNS 60 s, other UDP 300 s,
// and 60 s for a TCP connection after its FIN or RST. The 24 h TCP default is for connections that stay open; every TCP
// connection simulated here ends at once.
const AGE = { icmp: 60, tcp: 60, udp: 300 };
const maxAge = r => (r.proto === 'udp' && r.remotePort === 53 ? 60 : AGE[r.proto] ?? 60);

/** Rows of one router's table that have not aged out. */
export function natRows(eng, routerId) {
  return (eng.s.natLog || []).filter(r => r.router === routerId && eng.s.t - r.t < maxAge(r));
}

/**
 * The outside port (for ICMP: the query identifier) PAT gives a new conversation. It keeps the inside one when it is
 * free; if another inside host already holds it, IOS takes the next free one of the group from 1024 up.
 */
export function patPort(eng, routerId, pkt, outside) {
  const rows = natRows(eng, routerId).filter(r => r.proto === pkt.proto && r.outside === outside);
  const own = rows.find(r => r.inside === pkt.src && r.insidePort === pkt.sport);
  if (own) return own.port;
  const used = new Set(rows.map(r => r.port));
  if (!used.has(pkt.sport)) return pkt.sport;
  let port = 1024;
  while (used.has(port)) port++;
  return port;
}

/** Enter the translations of one sent packet: a known conversation only gets a new time. */
export function natRemember(eng, nat, req) {
  const now = eng.s.t;
  const log = (eng.s.natLog = (eng.s.natLog || []).filter(r => now - r.t < maxAge(r)));
  for (const n of nat) {
    const row = { ...n, remote: req.dst, remotePort: req.dport ?? n.port, t: now };
    const same = log.find(r => ['router', 'proto', 'inside', 'insidePort', 'outside', 'port', 'remote', 'remotePort'].every(k => r[k] === row[k]));
    if (same) same.t = now;
    else log.push(row);
  }
}
