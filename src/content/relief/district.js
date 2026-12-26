import { parseIp } from '../../engine/ipv4.js';
import { scenario,test,result,device,fault,ios,lease,flow,carrier,ping,socket,http,lookup,
  CORE,APP,EDGE,KIOSK,DESK,STAFF,WARD,CLINIC,BACKUP } from './tools.js';
import { patchDisconnect } from '../district.js';
import { cli } from '../faults.js';
import { httpRequest } from '../../engine/services.js';
import { neighborState } from '../../engine/ospf.js';

const local = http('Dispatch → records',DESK);
const ward = http('Ward B → records',WARD);
const staff = http('Staff → records',STAFF);
const gateway = ping('Dispatch → gateway',DESK,'10.42.10.1');
const v4 = http('Offsite backup over IPv4',CORE,BACKUP);
const v6 = http('Offsite backup over IPv6',CORE,'https://backup6.example.net/health',6);
const stopDns = e => { device(e,CORE).services.named.active=false; };
const pair = test('OSPF neighbors fully adjacent',e=>{
  const state = neighborState(e,device(e,EDGE),'BRANCH-RTR');
  return result(state==='FULL',state);
});

export const DISTRICT_TESTS = {
  M01:scenario('Suppose the router cord comes out again. Try two pings from CORE-SRV.',
    e=>patchDisconnect(e,'P01'),
    ping('Records · 10.42.10.20',CORE,'10.42.10.20'),
    ping('Gateway · 10.42.10.1',CORE,'10.42.10.1'),
    'The server and records host share a switch and subnet. Their frames stay on that switch. A frame for the gateway needs the missing cable.'),

  M02:scenario('Stop DHCP while dispatch still has time left on its lease. Compare a new discovery with the current connection.',
    fault('dhcp-stopped'),lease('New DHCP lease',DESK),gateway,
    'A lease is valid until it expires. A client can use its existing settings while a new arrival gets no offer. Check both before declaring a whole floor offline.'),

  M03:scenario('Cache the corrected clinic address on dispatch, then stop the DNS service. Test immediately.',
    stopDns,lookup('Direct DNS query',DESK),local,
    'A direct query needs the server. The application can reuse the address already in the PC’s cache until its time to live expires.',
    e=>httpRequest(e,device(e,DESK),CLINIC,{record:true,family:4})),

  M04:scenario('Keep the working default route. Remove the clinic’s inside NAT designation.',
    fault('nat-inside-missing'),gateway,socket('Offsite TCP 443',CORE,'203.0.113.20'),
    'The local gateway still answers. Forwarding a packet toward the provider does not give its private source a working return path. Translation supplies that public source here.'),

  M05:scenario('Stop the clinic DNS service and empty the visitor’s name cache. Leave the guest filter in place.',
    e=>{ stopDns(e); device(e,KIOSK).dnsCache={}; },
    flow('Portal by name','guest'),socket('Portal by address · TCP 443',KIOSK,'203.0.113.80'),
    'A lookup needs DNS. A TCP connection to a known address can still open. That handshake alone cannot validate the HTTPS name or page.'),

  M06:scenario('The crew loses both risers to Ward B. Check the same page from opposite sides of the shaft.',
    e=>{for (const id of ['patch:P07-P09','patch:P08-P10']) if(e.s.links[id]) e.s.links[id].cut=true;},
    local,ward,
    'Spanning tree can switch to a surviving path. Two cables in one shaft can fail together. Dispatch has a local path to the same service.'),

  M07:scenario('Remove the staff VLAN helper. Compare a normal unicast renewal before T2 with a fresh discovery.',
    ios(EDGE,'interface g0/1.20','no ip helper-address'),
    lease('Renew the staff lease',STAFF,true),lease('Discover from scratch',STAFF),
    'A bound client can address its DHCP server directly at renewal. A new broadcast needs the relay to reach that server across the router.'),

  M08:scenario('Stop the recorder’s TCP 554 listener. Keep the address pool in service.',
    e=>{device(e,'CCTV-NVR').services.rtsp.active=false;},
    flow('All 50 video feeds','cams'),test('50 camera leases',e=>{
      const n=device(e,'CAMERAS').leases.length;
      return result(n===50,n+' / 50');
    }),
    'A camera can have a lease without a recorder accepting its stream. Count leases to check the pool and live feeds to test the whole service.'),

  M09:scenario('Force the router uplink to 100/full and let the switch auto-negotiate. Test under load.',
    e=>{ios('ACCESS-SW','int g0/1','speed auto','duplex auto')(e);fault('duplex')(e);},
    carrier('Uplink carrier',EDGE,'Gi0/1'),flow('Call meets quality target','voice'),
    'The switch can detect speed while falling back to half duplex. Both ports may show link while collisions and damaged frames spoil conversation.'),

  M10:scenario('Release the guest lease and stop the approved DHCP service. Leave the lobby protections in place.',
    e=>{cli(e)(KIOSK,'ipconfig /release');fault('dhcp-stopped')(e);},
    lease('Approved offer',KIOSK),flow('Guest can open portal','guest'),
    'Filtering unauthorized offers protects the gateway choice. It cannot replace an approved server. A guest with no lease still needs a legitimate offer.'),

  M11:scenario('Remove only the IPv6 default route from the edge. Try both backup listeners from CORE-SRV.',
    e=>{ const d=device(e,EDGE); d.routes6=d.routes6.filter(r=>r.len!==0); },
    v6,v4,
    'IPv4 and IPv6 use different routing tables. Keeping one default route cannot carry a packet from the other family.'),

  M12:scenario('Add the retired branch static route beside the working OSPF route. Keep the hello timers unchanged.',
    fault('ospf-stale-static'),pair,flow('Branch file share','branch-share'),
    'For equal prefixes the lower administrative distance wins here. A static route can displace a learned path while the neighbor relationship stays FULL.'),

  M13:scenario('Move the ward jack to the guest VLAN and restart the ward PC. Keep the original cord.',
    fault('wrong-access-vlan'),ward,carrier('Ward link light','DIST-SW-B','Gi0/2'),
    'VLAN membership changes the broadcast domain and the lease the PC can obtain. The electrical connection is independent of that decision.'),

  M14:scenario('Remove only the staff tag, VLAN 20, from both Ward B riser trunks.',
    ios('DIST-SW-B','interface range g0/23 - 24','switchport trunk allowed vlan remove 20'),
    ward,staff,
    'The ward port belongs to VLAN 10. Staff uses VLAN 20. Two clients can share the same physical uplinks while only one tag is missing.'),

  M15:scenario('Publish the old clinic address again and empty the client cache. The old server still answers echoes.',
    fault('dns-stale'),test('Echo to the published address',e=>{
      cli(e)(DESK,'ping clinic.ops.example');
      const p=e.s.events.findLast(x=>x.type==='ping' && x.host===DESK);
      return result(p?.ok,'Echo reply','No echo reply');
    }),local,
    'An echo can prove a machine is there without identifying it as the right machine. The old endpoint can answer ping while its health page reports maintenance.'),

  M16:scenario('Keep the web server listening but make the health endpoint return “Service unavailable”.',
    e=>{ device(e,APP).services.nginx.sites[0].routes['/health'].status=503; },
    local,socket('TCP 443 on the server',DESK,'10.42.10.20'),
    'HTTP 503 is an application response. A TCP refusal would prevent the client from getting any HTTP status at all.'),

  M17:scenario('Remove inside translation from the guest VLAN alone. Use fresh public connections.',
    ios(EDGE,'interface g0/1.30','no ip nat inside'),
    flow('Guest portal','guest'),v4,
    'The translator treats ingress interfaces separately. Removing one inside designation need not disturb other clients using the same public address.'),

  M18:scenario('Give CORE-SRV an unused gateway, 10.42.10.254. Compare fresh DNS queries from the two floors.',
    e=>{device(e,CORE).ipcfg.static.gw=parseIp('10.42.10.254');},
    lookup('Dispatch DNS lookup',DESK),lookup('Staff DNS lookup',STAFF),
    'Dispatch and the resolver share VLAN 10. The resolver needs its gateway to reply to a query originating on the staff subnet.'),

  M19:scenario('Suppress router advertisements on the clinic VLAN and restart the clients with no learned IPv6 state.',
    fault('ra-suppressed'),v4,v6,
    'The edge can retain a valid IPv6 route while the hosts stop learning a local default router. IPv4 settings survive this change.'),

  M20:scenario('A maintenance stop takes down the clinic resolver. Empty both desks’ DNS caches and try the same name.',
    fault('named-stopped'),local,ward,
    'Both calls now share one failure. Working desk links cannot supply a missing name lookup. Compare a direct address test before changing either port.'),
};
