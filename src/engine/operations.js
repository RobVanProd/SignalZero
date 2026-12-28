// District management traffic. Polls and clock queries need a return path.
// Syslog records and traps are datagrams. Check delivery at the receiver.
import { parseIp, fmtIp } from './ipv4.js';

export const EDGE = 'EDGE-RTR';
export const CORE = 'CORE-SRV';
export const SERVER = parseIp('10.42.10.10');
export const ROUTER = parseIp('10.42.10.1');
export const RETIRED = parseIp('10.42.10.12');
export const LEVELS = ['emergencies','alerts','critical','errors','warnings','notifications','informational','debugging'];
export const COUNTERS = ['ifOutOctets','ifHCOutOctets','ifHCInOctets'];
export const POLL = 60;
export const CIRCUIT = 900; // provisioned Mbit/s on the gigabit Ethernet port
export const FILE_GB = 30; // decimal, at the monitored layer
export const AGENT = 161, TRAPS = 162;

export function managementLines(conf) {
  if (!conf) return [];
  return [...conf.servers.map(n => 'ntp server ' + fmtIp(n)),
    ...conf.hosts.map(n => 'logging host ' + fmtIp(n)), 'logging trap ' + LEVELS[conf.level]];
}

const district={edge:EDGE,core:CORE,server:SERVER,router:ROUTER,link:'wan',port:'Gi0/0'};
export const managementSite=eng=>eng.s.ops?.site || district;
export const circuitRate = ops => ops.site?.contract ?? CIRCUIT;
export const pollThreshold = ops => circuitRate(ops) * 85 / 100;
const edge = eng => eng.s.devices[managementSite(eng).edge];
const onlyCore = (eng,list) => list.length === 1 && list[0] === managementSite(eng).server;
const udp = (eng, from, dst, sport, dport) =>
  eng.probe({from,dst,sport,dport,proto:'udp',record:false}).kind === 'udp-reply';
const delivered = (eng, port) => {
  const {edge,core,server}=managementSite(eng);
  const p = eng.send({from:edge,dst:server,sport:port === 514 ? 514 : 50321,dport:port,proto:'udp',record:false});
  return p.outcome === 'delivered' && p.at === core && p.service === 'udp-open';
};

// Convergence and loss of synchronization are accelerated. A receiver
// that cannot reach the selected upstream reverts to its free-running clock.
export function clockReport(eng, dev = edge(eng)) {
  const conf = dev.ops;
  if (!conf) return { synced:false, offset:0, ok:false };
  const {server}=managementSite(eng);
  const synced = conf.servers.includes(server) && udp(eng,dev.id,server,123,123);
  return { synced, offset:synced ? 0 : conf.skew, ok:synced && onlyCore(eng,conf.servers) };
}

export function logReport(eng) {
  const { hosts,level } = edge(eng).ops;
  const reached = hosts.includes(managementSite(eng).server) && delivered(eng,514);
  return { reached,level,ok:reached && level === 5 && onlyCore(eng,hosts) };
}

export function logEvent(eng, dev, code, msg) {
  const { synced,offset } = clockReport(eng,dev);
  const local = (synced ? '' : '*') + eng.stamp(eng.s.t + offset) + ': ' + code + ': ' + msg;
  const priority = Number(/-(\d)-/.exec(code)?.[1]);
  if (priority <= dev.ops.level && logReport(eng).reached) eng.journal(eng.s.devices[managementSite(eng).core],'rsyslog',dev.hostname + ' ' + local);
  return local;
}

// Long-lived transfers crossing Gi0/0. The export at the scheduler is
// before carrier shaping. The operator can cap one conversation. All
// rates and byte counts use decimal units and include modeled overhead.
export function traffic(ops) {
  const rows = (ops.groups || [
    { id:'B', from:'10.42.20.0/24', to:'Staff cloud', dst:'TCP 443', demand:120 },
    { id:'K', from:'CORE-SRV', to:'2001:db8:203::20', dst:'TCP 443', demand:ops.archiveRate ?? (ops.phase === 3 ? 880 : 600) },
    { id:'R', from:'10.42.10.0/24', to:'Radiology', dst:'TCP 443', demand:80 },
  ]).map(r => {
    const rate = ops.shaper === r.id ? Math.min(r.demand,ops.ceiling) : r.demand;
    return { ...r, rate, bytes:r.demand * 1e6 * POLL / 8 };
  });
  const output = rows.reduce((n,r) => n + r.rate,0);
  const capacity = circuitRate(ops);
  const spare = capacity - output, excess = Math.max(-spare,0);
  const copy = rows.find(r => r.id === (ops.copyId || 'K'));
  const seconds = copy.rate ? Math.ceil((ops.fileGB || FILE_GB) * 8000 / (copy.rate * Math.min(1,capacity/output))) : null;
  const protectedFlows = rows.every(r => r === copy || r.rate === r.demand);
  return { rows,output,spare,excess,seconds,protectedFlows,
    ok:spare >= (ops.reserve || 90) && seconds!==null && seconds <= (ops.deadline || 480) && protectedFlows };
}

// The scheduler feeds one interface. Use the same byte counters for
// show interfaces, live ticks and accelerated sampling on the instrument.
export function advanceWanCounters(p,ops,dt) {
  const { output } = traffic(ops);
  const fade = 1 - Math.exp(-dt / 300);
  const inBps = 120e6, outBps = Math.min(output,circuitRate(ops)) * 1e6;
  const c = p.counters;
  c.inOctets ??= 1_200_000_000;
  c.outOctets ??= 7_800_000_000;
  if (!p.outLoad) {
    p.load = { bps:inBps,pps:inBps/8000 };
    p.outLoad = { bps:outBps,pps:outBps/8000 };
    c.inPkts = c.inOctets/1000;
    c.outPkts = c.outOctets/1000;
  }
  for (const [bps,load,key] of [[inBps,p.load,'in'],[outBps,p.outLoad,'out']]) {
    load.bps += (bps-load.bps)*fade;
    load.pps += (bps/8000-load.pps)*fade;
    c[key + 'Octets'] += bps * dt / 8;
    c[key + 'Pkts'] += bps * dt / 8000;
  }
}

export function pollReport(eng) {
  const ops = eng.s.ops;
  const site=managementSite(eng);
  const answered = udp(eng,site.core,site.router,50322,ops.port) && ops.port === AGENT;
  const traps = delivered(eng,TRAPS);
  const incoming = ops.counter === 'ifHCInOctets';
  const small = ops.counter === 'ifOutOctets';
  const p = edge(eng).ports[site.port];
  const copy = { counters:{...p.counters}, load:{...p.load}, outLoad:{...p.outLoad} };
  const key = incoming ? 'inOctets' : 'outOctets';
  const start = Math.floor(copy.counters[key]);
  // API counters are whole octets. Start the synthetic interval from
  // the number the manager could actually have observed.
  copy.counters[key] = start;
  const up = eng.linkStatus(site.link).up;
  if (up) advanceWanCounters(copy,ops,POLL);
  const end = Math.floor(copy.counters[key]);
  const rate = Math.round((end-start) * 8 / POLL / 1e6);
  const samples = answered ? [start,end].map(x => small ? x % (2 ** 32) : x) : null;
  const threshold = pollThreshold(ops);
  const profile = answered && up && !incoming && !small;
  const ok = profile && traps && ops.threshold === threshold;
  return { answered,traps,samples,rate,profile,ok,threshold };
}

export function opsFlow(eng) {
  const { phase } = eng.s.ops;
  const time = clockReport(eng);
  if (!time.ok) return { ok:false, detail:time.synced ? 'Additional clock peer in use' : 'Clock unsynchronized' };
  if (phase === 0) return { ok:true,detail:'Synchronized · stratum 3' };
  const logs = logReport(eng);
  if (!logs.ok) return { ok:false, detail:logs.reached ? 'Check severity and destinations' : 'Collector silent' };
  if (phase === 1) return { ok:true,detail:'Receiving levels 0–5' };
  const probe = pollReport(eng);
  if (!probe.ok) return { ok:false, detail:!probe.traps ? 'No trap received' : !probe.answered ? 'No poll reply' : 'Check counter and alert policy' };
  if (phase === 3) {
    const load = traffic(eng.s.ops);
    return { ok:load.ok,detail:load.output + ' Mb/s offered · ' + load.seconds + ' s to finish' };
  }
  return { ok:true,detail:phase === 2 ? 'Polling · receiver online' : 'Live monitoring online' };
}
