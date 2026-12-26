import { parseIp6 as ip6, inPrefix6, fmtIp6 } from '../engine/ipv6.js';
import { hostAddr6, l3Ifaces6, raInfo, v6AfterChange } from '../engine/net6.js';
import { parseIp } from '../engine/ipv4.js';
import { serverAnswer, httpRequest } from '../engine/services.js';

function floor(code, desk, room, end) {
  const lan = '2001:db8:' + code + ':' + desk + '::';
  const far = '2001:db8:' + code + ':' + room + '::';
  return { lan, far, first: lan + '1', gateway: far + '1', srv: far + end };
}
export const V6_FLOORS = {
  A: floor('84','10','20','10'), P: floor('ef','b','c','25'),
  C: floor('57','90','92','19'), D: floor('31','88','14','34'),
};

// DNS still crosses the IPv4 network. SRV uses a documented static address
// and next hop. Both Windows clients must learn their own prefix and router.
export function dualKit(eng, fault) {
  const v = V6_FLOORS[eng.s.bench], d = eng.s.devices;
  const iface = (addr,ll,len) => ({
    enable: true, addrs: [{ addr: ip6(addr), len }], ll: ip6(ll),
    raSuppress: null, filterIn: null, filterOut: null,
  });
  d.R1.ipv6Routing = fault !== 'forwarding';
  const lan = d.R1.ports['Gi0/0'], far = d.R1.ports['Gi0/1'];
  lan.ipv6 = iface(v.first, 'fe80::1', fault === 'length' ? 68 : 64);
  if (fault === 'silent') lan.ipv6.raSuppress = 'all';
  far.ipv6 = iface(v.gateway, 'fe80::2',64);
  if (fault === 'unrouted') far.ipv6.addrs = [];
  for (const id of ['PC-A','PC-B','SRV']) d[id].ipcfg.v6Disabled = false;
  d.SRV.ipcfg.acceptRa = false;
  d.SRV.ipcfg.static6 = { addrs: [{ addr: ip6(v.srv), len: 64 }], gw: ip6(v.gateway) };
  eng.changed();
  eng.ensure();
  v6AfterChange(eng);
}

export function hasPrefix(eng, id) {
  const v = V6_FLOORS[eng.s.bench];
  const a = hostAddr6(eng, eng.s.devices[id]);
  const rack = eng.s.devices.R1, router = l3Ifaces6(eng,rack).find(i => i.name === 'Gi0/0');
  const ra = router && raInfo(rack,router);
  return !!(ra?.advertising && !ra.suppress && ra.ll === ip6('fe80::1') &&
    router.addrs.some(x => x.addr === ip6(v.first) && x.len === 64) &&
    a.addrs.some(x => x.kind === 'slaac' && !x.deprecated && inPrefix6(x.addr,ip6(v.lan),64)) &&
    a.routers.some(x => x.kind === 'ra' && x.dev === 'R1' && x.addr === ra.ll));
}

export function dualPage(c, page, family) {
  const { eng,v } = c;
  const ipv6 = V6_FLOORS[eng.s.bench];
  const address = family === 6 ? ip6(ipv6.srv) : parseIp(v.SRV);
  const expected = page.split('/')[2], type = family === 6 ? 'AAAA' : 'A';
  const ans = serverAnswer(eng,eng.s.devices.SRV,expected,type);
  const records = ans.answers.filter(x => x.type === type);
  if (!ans.aa || records.length !== 1 || (family === 6 ? records[0].addr6 : records[0].addr) !== address) return false;
  const seed = eng.s.rngState;
  try {
    const result = httpRequest(eng,eng.s.devices['PC-A'],page,{ family, noCache:true, record:false });
    return result.status === 200 && result.family === family && result.ip === address;
  } finally { eng.s.rngState = seed; }
}

export function v6Summary(eng,id) {
  const a = hostAddr6(eng,eng.s.devices[id]);
  const global = a.addrs.find(x => !x.deprecated && x.kind !== 'temp');
  const router = a.routers[0];
  return { global: global && fmtIp6(global.addr), router: router && fmtIp6(router.addr), ll: a.ll && fmtIp6(a.ll),
    temporary: a.addrs.find(x => x.kind === 'temp' && !x.deprecated)?.addr };
}
