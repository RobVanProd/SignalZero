// Build from observations players can repeat at the named station.
// Each set includes a control, a narrower measurement and a consequence.
import { fmtIp, parseIp } from '../../engine/ipv4.js';
import { hostAddr } from '../../engine/routing.js';
import { hostAddr6 } from '../../engine/net6.js';
import { result, ping, socket, CORE, DESK, EDGE, APP, STAFF, KIOSK } from '../relief/tools.js';
import { point, probe, observe, inside, cable, wardCable, dns, records, tcp, backup, guest, phone, gate, offer,
  client, neighbors, b4, b6, otherFloor, ward, wifiLease, branch } from './probes.js';

const recordsUp = records();
const cameras = observe('Stream all fifty feeds','cams',
  'A lease is only the first step. The recorder needs to receive video from every camera across the routed link.');
const cameraAddresses = point('Address the entire fleet','CAMERAS  /  Lease count',
  'Count actual addresses. Reserve the network, broadcast and gateway before comparing the pool with the number of cameras.',e=>{
    const n=e.s.devices.CAMERAS.leases.length;
    return result(n===50,n+' of 50 cameras leased');
  });
const slaac = point('Learn a global address and router', DESK+'  /  IPv6 settings',
  'A router advertisement can supply both a prefix for address formation and a default router. An fe80 address by itself only works on this link.',e=>{
    const a=hostAddr6(e,e.s.devices[DESK]), address=a.addrs.some(row=>row.kind==='slaac' && !row.deprecated);
    return result(address && a.routers.length,(address?'Global address':'No SLAAC address')+' · '+(a.routers.length?'router learned':'no router'));
  });
const isolation = observe('Keep guests out of private systems','isolation',
  'This test passes when the guest cannot reach protected systems. Pair it with the public portal check so disconnecting a client cannot look like a good filter.');

export const DISTRICT = {
  M01:[inside, cable, probe(ping('Reach the router',CORE,'10.42.10.1'),CORE+'  /  ping 10.42.10.1',
    'This server already has a fixed address. The echo request must cross the uplink to the router. Compare it with the shorter trip to the local server.')],
  M02:[cable,offer(DESK),client(DESK,'clinic')],
  M03:[probe(ping('Reach the listed server',DESK,'10.42.10.20'),DESK+'  /  ping 10.42.10.20',
    'Use the number from the address register. This bypasses name lookup and asks only whether that host answers an echo request.'),dns,recordsUp],
  M04:[gate,probe(socket('Reach the provider by address',DESK,'203.0.113.20'),DESK+'  /  203.0.113.20 · TCP 443',
    'A handshake with a host beyond the local network requires the router to forward packets. Using its number bypasses DNS.'),backup],
  M05:[wifiLease,guest,isolation],
  M06:[wardCable,point('Keep one forwarding path per VLAN','Switch pair  /  Spanning tree',
    'A pair of active parallel links can circulate copies of the same broadcast forever. Spanning tree places redundant paths on standby.',e=>{
      const count=e.storms().size;
      return result(!count,count+' VLANs with loops');
    }),ward],
  M07:[recordsUp,offer(STAFF),otherFloor],
  M08:[inside,cameraAddresses,cameras],
  M09:[cable,point('Agree on duplex','Switches  /  Link negotiation',
    'Both ends should agree whether they can transmit and receive at once. A disagreement leaves link lights on but can cause collisions under load.',e=>{
      const n=Object.values(e.s.links).filter(l=>e.linkStatus(l.id).up && e.linkStatus(l.id).mismatch).length;
      return result(!n,n+' mismatched links');
    }),phone],
  M10:[cable,offer(KIOSK),wifiLease],
  M11:[b4,slaac,b6],
  M12:[gate,neighbors,branch],
  M13:[recordsUp,wardCable,ward],
  M14:[wardCable,point('Carry the clinic tag upstairs','DIST-SW-B  /  Gi0/23 and Gi0/24',
    'Trunk links carry tagged traffic for several networks. A removed tag can isolate one group while the fiber or copper still carries other groups.',e=>{
      const ports=e.s.devices['DIST-SW-B'].ports, vlan=e.s.params.vlans.clinic;
      const allowed=['Gi0/23','Gi0/24'].filter(k=>!ports[k].allowed || ports[k].allowed.includes(vlan)).length;
      return result(allowed===2,'VLAN '+vlan+' allowed on '+allowed+' of 2 trunks');
    }),ward],
  M15:[inside,dns,recordsUp],
  M16:[dns,tcp,recordsUp],
  M17:[gate,recordsUp,b4],
  M18:[recordsUp,point('Return traffic through the clinic router',APP+'  /  ip route',
    'A server sends local replies directly. It needs a route back to a different subnet. Compare the default next hop with the clinic router.',e=>{
      const gw=hostAddr(e,e.s.devices[APP]).gw;
      return result(gw===parseIp('10.42.10.1'),gw?'via '+fmtIp(gw):'No default route');
    }),otherFloor],
  M19:[slaac,point('Find an IPv6 default route',EDGE+'  /  show ipv6 route',
    'A default matches destinations outside known prefixes. Even with a route installed, delivery still depends on reaching the configured neighbor.',e=>{
      const route=e.routes6(EDGE).table.some(r=>r.len===0);
      return result(route,'::/0 installed','No ::/0');
    }),b6],
  M20:[dns,tcp,wardCable],
};
