// Readings for the incident briefing. Name the contract the instrument
// checks, including a required refusal, rather than coloring all replies green.
import { fmtIp, parseIp } from '../../engine/ipv4.js';
import { hostAddr } from '../../engine/routing.js';
import { neighborState } from '../../engine/ospf.js';
import { net } from '../district.js';
import { result, flow, http, lookup, socket, ping, lease, carrier, EDGE, CORE, DESK, STAFF, KIOSK, WARD, BACKUP } from '../relief/tools.js';

export const point = (name, where, why, read) => ({ name, where, why, read });
export const probe = (tool, where, why) => point(tool.name,where,why,tool.read);
export const observe = (name, key, why) => probe(flow(name,key),'Service wall',why);
export const records = (host=DESK) => probe(http('Open records from '+(host===WARD?'the ward':host===STAFF?'the staff laptop':'dispatch'),host),host + '  /  HTTPS health check',
  'A fresh request tests the path through lookup, connection and application response. It tells you whether that desk can use the service.');
export const guest = observe('Open the public portal','guest','The kiosk must reach a site beyond the router. A working local link alone cannot deliver a public page.');
export const backup = observe('Complete the backup request','backup','This service tests the backup host by name. It needs a working path in both directions and a response from the server.');
export const branch = observe('Retrieve branch records','branch','A request from the branch needs routes in both directions. The reply must cross back to the remote subnet.');
export const phone = point('Meet the voice target','Dispatch  /  Test call',
  'A mean opinion score estimates call quality from loss, delay and jitter. The district requires at least 4.0 out of 5.',e=>{
    const m=e.s.flowState.voice?.metric;
    return result(m && m.mos>=4,m?'MOS '+m.mos.toFixed(2)+' · loss '+m.loss.toFixed(1)+'%':'No call');
  });
export const gate = probe(ping('Reach the gateway',DESK,'10.42.10.1'),DESK+'  /  ping 10.42.10.1',
  'The router has a local interface on this floor. Its reply confirms a path to that interface. Forwarding past it is a separate check.');
export const cable = probe(carrier('Detect a physical link','ACCESS-SW','Gi0/1'),'ACCESS-SW  /  Gi0/1',
  'The switch and router need a continuous cable between two data ports. Both ends must be enabled for the link lights to come on.');
export const wardCable = probe(carrier('Detect a ward link','DIST-SW-B','Gi0/2'),'DIST-SW-B  /  Gi0/2',
  'This is the cable from the ward desk to its own switch. A local link can stay up even if the path between floors fails.');
export const inside = probe(ping('Reach the local server',CORE,'10.42.10.20'),CORE+'  /  ping 10.42.10.20',
  'These two servers share a subnet and a switch. The sender learns the other server’s hardware address and sends a frame directly. The router is outside that trip.');
export const dns = point('Get the current address', DESK+'  /  nslookup clinic.ops.example',
  'A direct query asks the configured resolver. Compare its answer with the records server in the address register. A retired server might still respond.',e=>{
    const r = lookup('',DESK).read(e);
    return result(r.ok && r.text===net(e.s.params,'clinic',20), r.text);
  });
export const offer = host => probe(lease('Get an approved DHCP offer',host),host+'  /  Fresh discovery',
  'A desk without settings starts by broadcasting. The authorized server offers an address. A relay must forward that request if the server is on another network.');
export const client = (host,role) => point('Hold the right lease',host+'  /  Adapter settings',
  'A lease supplies an address and a router for this subnet. A self-assigned 169.254 address alone does not give the client a route off its link.',e=>{
    const d=e.s.devices[host], a=hostAddr(e,d);
    return result(d.lease?.serverDev===CORE && a.gw===parseIp(net(e.s.params,role,1)),
      (a.addr==null?'No IPv4':fmtIp(a.addr)+'/'+a.len)+' · '+(a.gw?'via '+fmtIp(a.gw):'no gateway'));
  });
export const tcp = probe(socket('Open a TCP connection',DESK,'10.42.10.20'),DESK+'  /  10.42.10.20 · TCP 443',
  'A listening web server can acknowledge a connection request. A reset points to a refusal. Even a successful handshake leaves the page and certificate untested.');
export const neighbors = point('Finish OSPF synchronization',EDGE+'  /  show ip ospf neighbor',
  'Routers first agree on the link settings, then synchronize their databases. FULL describes the neighbor relationship. Look separately at which route was installed.',e=>{
    const s=neighborState(e,e.s.devices[EDGE],'BRANCH-RTR');
    return result(s==='FULL',s || 'No neighbor');
  });
export const b4 = probe(http('Retrieve over IPv4',CORE,BACKUP),CORE+'  /  HTTPS · IPv4',
  'This request uses the older IPv4 listener. The same host can have a completely separate IPv6 address and routing table.');
export const b6 = probe(http('Retrieve over IPv6',CORE,'https://backup6.example.net/health',6),CORE+'  /  HTTPS · IPv6',
  'The backup name has an IPv6 destination. This request needs an IPv6 address, a usable next hop and a working return path.');
export const otherFloor = records(STAFF);
export const ward = records(WARD);
export const wifiLease = client(KIOSK,'guest');
