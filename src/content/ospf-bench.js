import { fmtIp, parseIp as ip, fmtMask } from '../engine/ipv4.js';
import { lookup } from '../engine/routing.js';
import { newOspfProcess, ospfIfaces, neighborState, sortNetworks } from '../engine/ospf.js';
import { transitKit, TRANSIT } from './network-bench.js';
import { BENCH } from './bench.js';

export const OSPF_CALLS = {
  timers:'R2 used shorter hello and dead intervals on the transit link',
  passive:'R1 treated the transit port as passive',
  missing:'R2 left its server LAN out of OSPF',
  static:'R1 preferred a stale static route to the server LAN',
};
export const staleRoute = v => 'ip route ' + v.far.net + ' ' + fmtMask(v.far.len) + ' ' + v['PC-B'];
const stmt = (addr, wild = '0.0.0.0') => ({addr:ip(addr),wild:ip(wild),area:0,text:'0'});

export function ospfKit(eng,v,fault) {
  transitKit(eng,v);
  const { R1, R2 } = eng.s.devices;
  const t = TRANSIT[eng.s.bench];
  const backbone = () => stmt(t.cidr.split('/')[0],'0.0.0.3');
  // A separate process ID on each end. It is the area that has to agree.
  R1.routes = fault === 'static' ? [{net:ip(v.far.net),len:v.far.len,nh:ip(v['PC-B'])}] : [];
  R2.routes = [];
  R1.ospf = { ...newOspfProcess(11),rid:ip('10.255.0.1'),
    passive:fault === 'passive' ? ['Gi0/0','Gi0/1'] : ['Gi0/0'],
    nets:sortNetworks([backbone(),stmt(v['R1-lan'])]) };
  R2.ospf = { ...newOspfProcess(27),rid:ip('10.255.0.2'),passive:['Gi0/1'],
    nets:sortNetworks(fault === 'missing' ? [backbone()] : [backbone(),stmt(v['R1-far'])]) };
  if (fault === 'timers') R2.ports['Gi0/0'].ospf = { hello:5 };
  eng.converge();
  if (fault !== 'cold') eng.advance(90);
}

// A row records what was installed at that instant, separate from what
// the OSPF process could offer. This history is a teaching aid only.
export function ospfSample(eng) {
  const v = BENCH[eng.s.bench];
  const data = {time:eng.s.t};
  for (const id of ['R1','R2']) {
    const d = eng.s.devices[id], near = id === 'R1';
    const target = ip(near ? v.SRV : v['PC-A']);
    const active = lookup(eng.routes(id).table,target);
    const offered = lookup(eng.ospfRib(d),target);
    data[id] = {
      neighbor:neighborState(eng,d,near ? 'R2' : 'R1') || '—',
      route:active?.type || '—', next:active?.nh == null ? null : fmtIp(active.nh),
      learned:offered ? fmtIp(offered.nh) : null,
    };
  }
  return data;
}
export function ospfRecord(history,eng) {
  const row = ospfSample(eng), last = history.at(-1);
  if (last && ['R1','R2'].every(k => JSON.stringify(last[k]) === JSON.stringify(row[k]))) return;
  history.push(row);
  if (history.length > 40) history.shift();
}

export function policyHeld(eng,id) {
  const interfaces = ospfIfaces(eng,eng.s.devices[id]);
  const view = name => interfaces.find(i => i.name === name);
  const lan = view(id === 'R1' ? 'Gi0/0' : 'Gi0/1'), link = view(id === 'R1' ? 'Gi0/1' : 'Gi0/0');
  return lan?.passive && lan.area === 0 && link && !link.passive && link.area === 0 &&
    link.hello === 10 && link.dead === 40;
}
export function serves(eng,id) {
  const near = id === 'R1', v = BENCH[eng.s.bench], t = TRANSIT[eng.s.bench];
  const to = near ? v.far : v.lan;
  const target = ip(to.net);
  const rows = eng.routes(id).table;
  // The entire LAN must use the learned route, even when a more specific
  // static route for one client would otherwise let the test traffic pass.
  for (let a = target + 1, last = target + 2 ** (32-to.len) - 1; a < last; a++) {
    const route = lookup(rows,a);
    if (route?.type !== 'O' || route.nh !== ip(near ? t.r2 : t.r1) || route.net !== target || route.len !== to.len) return false;
  }
  return true;
}

// Keep the reading as it appeared on the learner's console. A pending
// neighbor cannot become an observed FULL adjacency just by moving time.
export function ospfReading(eng,id,line,out) {
  if (id !== 'R1' && id !== 'R2') return;
  const cmd = line.trim().replace(/\s+/g,' ').replace(/^do /i,'');
  const v = BENCH[eng.s.bench], near = id === 'R1';
  const t = TRANSIT[eng.s.bench], peer = near ? t.r2 : t.r1;
  const net = near ? v.far.net : v.lan.net;
  const read = (what, ok) => eng.event({ type:'ospf-read',host:id,what,ok });
  if (/^sh(?:o|ow)? ip ospf n(?:e|ei|eig|eigh|eighb|eighbo|eighbor)?$/i.test(cmd))
    read('peer',out.split('\n').some(s => /\bFULL\//.test(s) && s.split(/\s+/).includes(peer)));
  if (/^sh(?:o|ow)? ip r(?:o|ou|out|oute)?( ospf)?$/i.test(cmd))
    read('route',out.split('\n').some(s => /^O\s/.test(s) && s.trim().split(/\s+/).some(token => token.split('/')[0] === net) &&
      s.includes('via ' + peer + ',')));
}

export const ospfClock = { record:ospfRecord, read:ospfReading };
