// Follow-up calls for the first six lessons. They inherit each lesson's
// success conditions. Every printed address and suggested repair comes
// from the site used to build this particular network.
import { BENCH } from './bench.js';
import { parseIp as ip, fmtMask } from '../engine/ipv4.js';
import { reading } from './lesson-prompts.js';
import { healthUrl, serviceName, LEASE_FILE, ZONE_FILE, leaseReady, webReady, published } from './service-bench.js';
import { TRANSIT, FLOORS, roundTrip, floorTests } from './network-bench.js';
import { PANELS, uplinkReady } from './copper-bench.js';

const siteName=(site,v)=>site==='P'?'Bench B':v.name;
const cidr=net=>net.net+'/'+net.len;
const ping=(c,from,to)=>reading(c,'Echo from '+to,from,'ping',e=>e.ip===ip(c.v[to]),
  e=>e.ok && c.reaches(from,c.v[to]),'Test this destination again after checking both the outward route and the reply.');
const page=c=>reading(c,'Health page · HTTP 200','PC-A','http',e=>e.url===healthUrl(c.v),
  e=>e.status===200 && e.ip===ip(c.v.SRV) && webReady(c),'Check where the name resolves, the route and the HTTPS service.');
const check=(base,additional,why)=>({q:base.check.q,options:[...base.check.options,...additional].map(o=>({...o,why}))});

export const NEXT_HOP_CASES = {
  'gateway-is-host':'the next hop was a desk that does not forward traffic',
  'no-return':'SRV lacked a return route',
  'no-default':'PC-A had no route off its LAN',
  'wrong-gateway':'PC-A was asking for a next hop that did not exist',
};
export function nextHopCase(site,fault,base) {
  const v=BENCH[site], gw=v['R1-lan'], back=v['R1-far'];
  const why={
    'gateway-is-host':'ARP can resolve a real PC. It will still discard a packet addressed to a different host.',
    'no-return':'The request reached the server. Its reply needed a route to the desk network.',
    'no-default':'The client had no route to the far network, so it sent no packet.',
    'wrong-gateway':'The client had a route but nobody answered ARP for the specified next hop.',
  }[fault];
  const hint={
    'gateway-is-host':'PC-A pointed at PC-B, '+v['PC-B']+'. On PC-A use ip route replace default via '+gw+'.',
    'no-return':'On SRV use ip route add default via '+back+'.',
    'no-default':'On PC-A use ip route add default via '+gw+'.',
    'wrong-gateway':'PC-A pointed at the unused address '+v.unused+'. Use ip route replace default via '+gw+' on PC-A.',
  }[fault];
  const done=c=>c.reaches('PC-A','SRV') && c.reaches('PC-A','PC-B') && c.verified('PC-A',v.SRV);
  return {
    fresh:{variant:site,gw:{'PC-A':gw,'PC-B':gw},fault:'transfer'},bench:site,
    ticket:siteName(site,v)+'. PC-A ('+v['PC-A']+') cannot reach SRV ('+v.SRV+'). Find the cause and restore service.',
    body:['R1 connects '+cidr(v.lan)+' to '+cidr(v.far)+'. Check both ends. You can ask for an explanation if you get stuck.'],
    proof:c=>[ping(c,'PC-A','SRV')],done,
    check:check({...base,check:{...base.check,options:base.check.options.slice(0,3)}},
      [{fault:'no-default',text:'PC-A had no route to the server network'}],why),
    reveal:{[fault]:why+' '+hint+' Verify on PC-A with ping -c 1 '+v.SRV+'.'},
  };
}

export const LEASE_EXTRAS = {
  semicolon:'a missing semicolon stopped the address service from starting',
  'lease-router':'the scope issued a gateway that did not exist',
};
export function leaseCase(site,fault,base) {
  const v=BENCH[site];
  const why={
    stopped:'The lease service was stopped. A valid configuration on disk cannot answer a client by itself.',
    'no-helper':'The server never received the request. The broadcast needed a relay on the LAN interface.',
    semicolon:'The daemon rejected the scope file. The journal and syntax check distinguished this from a clean stop.',
    'lease-router':'The client got a lease, but the gateway option pointed to an unused address. The server distributed the mistake to clients.',
  }[fault];
  const file='On SRV open nano '+LEASE_FILE+'. ';
  const restart=' Save the file and check it with dhcpd -t -cf '+LEASE_FILE+'. Then run systemctl restart isc-dhcp-server.';
  const repair={
    stopped:'On SRV use systemctl start isc-dhcp-server.',
    'no-helper':'On R1 use enable, configure terminal, interface g0/0, ip helper-address '+v.SRV+' and end.',
    semicolon:file+'Add the missing semicolon to the range line.'+restart,
    'lease-router':file+'Set option routers to '+v['R1-lan']+'.'+restart+' On PC-A first release the old lease with ipconfig /release.',
  }[fault];
  const extra=site==='P'?[]:[
    {text:'The service rejected a syntax error in its scope file.',fault:'semicolon'},
    {text:'The server issued a bad gateway option.',fault:'lease-router'},
  ];
  return {
    ticket:siteName(site,v)+'. Admissions cannot reach SRV at '+v.SRV+'. PC-A should receive a usable lease from SRV through R1 Gi0/0.',
    body:['Client network '+cidr(v.lan)+'. Gateway '+v['R1-lan']+'. Use the server for DNS. Inspect the current lease before replacing it.'],
    check:check(base,extra,why),
    reveal:{[fault]:why+' '+repair+' On PC-A use ipconfig /renew and ping '+v.SRV+'.'},
    proof:c=>{
      const event=c.events.findLast(e=>e.type==='dhcp' && e.host==='PC-A');
      const ok=leaseReady(c) && event?.ok && event.addr===c.eng.s.devices['PC-A'].lease.addr && event.server===ip(c.v.SRV);
      return [{label:'Usable lease from SRV',host:'PC-A',state:ok?'pass':event?'fail':'pending',
        detail:event && !ok?'Compare the current lease, its options and the server that can issue the next lease.':null},
        ping(c,'PC-A','SRV')];
    },
  };
}

export const NAME_EXTRAS = {
  'dns-off':'the server could not answer fresh DNS queries',
  'web-off':'the name was current but HTTPS was stopped',
};
export function nameCase(site,fault,base) {
  const v=BENCH[site], url=healthUrl(v), name=serviceName(v);
  const why={
    'old-cache':'The published answer was current. PC-A kept using its own previous answer.',
    'old-zone':'Every fresh query could still return the retired address. The server needed a new publication.',
    'dns-off':'The DNS service was stopped. There was no new answer even though the machine could be reached.',
    'web-off':'A working name lookup led to the right address, but no application accepted the HTTPS connection.',
  }[fault];
  const fix={
    'old-cache':'On PC-A compare nslookup '+name+' with ipconfig /displaydns. Use ipconfig /flushdns.',
    'old-zone':'On SRV open nano '+ZONE_FILE+'. Set '+name.split('.')[0]+' to '+v.SRV+' and raise the serial to 48. Save, run named-checkzone bench.example '+ZONE_FILE+' and rndc reload. On PC-A use ipconfig /flushdns.',
    'dns-off':'On SRV run systemctl status named and systemctl start named.',
    'web-off':'On SRV run systemctl status nginx and systemctl start nginx.',
  }[fault];
  const extra=site==='P'?[]:[
    {text:'DNS was stopped on SRV.',fault:'dns-off'},{text:'The HTTPS service was stopped.',fault:'web-off'},
  ];
  return {
    ticket:siteName(site,v)+'. After a move PC-A cannot use '+name+'. SRV should publish the name and serve the clinic page at '+v.SRV+'.',
    goal:'Restore service. Verify HTTP 200 from PC-A at '+url+'.',
    explain:{q:'Which reading identified the cause and which result distinguished it from a different layer of the service?'},
    check:check({...base,check:{...base.check,q:'Which part failed?'}},extra,why),
    reveal:{[fault]:why+' '+fix+' Check from PC-A with curl -i '+url+'.'},
    proof:c=>{
      const row=page(c);
      if (row.state==='pass' && !published(c,c.fault==='old-zone')) return [
        {...row,state:'fail',detail:'The answer must be live on SRV with an updated serial after a zone edit.'}];
      return [row];
    },
  };
}

export function routeCase(site,fault,base) {
  const v=BENCH[site], t=TRANSIT[site];
  const why={
    'bad-default':'The configured next hop was outside the transit link. The default was missing from the active table.',
    'return-route':'The request reached SRV over R1’s good default. R2 could not forward the reply toward either desk.',
    'small-return':'The route on R2 included PC-A but excluded PC-B. One reply could get home while the other could not.',
    specific:'The route for the server LAN was more specific than the default. R1 sent traffic toward a desk.',
  }[fault];
  const restore='On R2 use enable, configure terminal, ip route '+v.lan.net+' '+fmtMask(v.lan.len)+' '+t.r1+' and end.';
  const repair={
    'bad-default':'On R1 use enable, configure terminal, no ip route 0.0.0.0 0.0.0.0 '+t.wrong+', ip route 0.0.0.0 0.0.0.0 '+t.r2+' and end.',
    'return-route':restore,'small-return':restore,
    specific:'On R1 use enable, configure terminal, no ip route '+v.far.net+' '+fmtMask(v.far.len)+' '+v['PC-B']+' and end.',
  }[fault];
  return {
    ticket:siteName(site,v)+'. Records checks failed after a router change. The desks use '+cidr(v.lan)+'. SRV is '+v.SRV+' on '+cidr(v.far)+'.',
    body:['Transit '+t.cidr+'. R1 uses '+t.r1+' and R2 uses '+t.r2+'. R1 should default to R2. R2 needs a route for every desk via R1. Read both tables before changing anything.'],
    goal:'Restore the default and return paths. Remove any wrong default. After the last change, ping SRV from both desks and get HTTP 200 on PC-A at '+healthUrl(v)+'.',
    check:check(base,[],why),
    reveal:{[fault]:why+' '+repair+' Ping '+v.SRV+' from both PCs. On PC-A run curl -i '+healthUrl(v)+'.'},
    proof:c=>{
      const rows=[ping(c,'PC-A','SRV'),ping(c,'PC-B','SRV'),page(c)];
      if (rows.every(t=>t.state==='pass') && !roundTrip(c)) rows.push({
        label:'Whole LAN and default',host:'R1 + R2',state:'fail',detail:'Check for extra defaults and missing returns to addresses between the desks.',
      });
      return rows;
    },
  };
}
export function floorCase(site,fault,base) {
  const v=BENCH[site], f=FLOORS[site], url=healthUrl(v), name=serviceName(v);
  const why={
    'wrong-floor':'The visitor’s untagged frame entered the staff VLAN. The switch gave it the wrong path to the gateway.',
    pruned:'The access port was correct. The trunk did not carry the visitor tag to R1.',
    'first-match':'The broad first permit matched before any restrictions. A later rule could no longer stop the page.',
    detached:'The list was correct, but incoming visitor packets never met it.',
  }[fault];
  const repair={
    'wrong-floor':'On SW1 use enable, configure terminal, interface g0/2, switchport access vlan '+f.guest+' and end.',
    pruned:'On SW1 use enable, configure terminal, interface g0/4, switchport trunk allowed vlan add '+f.guest+' and end.',
    'first-match':'On R1 use enable, configure terminal, ip access-list extended VISITORS, no 5 and end.',
    detached:'On R1 use enable, configure terminal, interface g0/0.'+f.guest+', ip access-group VISITORS in and end.',
  }[fault];
  return {
    ticket:siteName(site,v)+'. Staff on Gi0/1 use VLAN '+f.staff+'. Visitors on Gi0/2 use VLAN '+f.guest+'. SW1 Gi0/4 carries both to R1 Gi0/0. Apply VISITORS inbound on Gi0/0.'+f.guest+'.',
    body:['SRV at '+v.SRV+' hosts '+name+'. Staff need the page. Visitors should resolve the name but be filtered when they request the page.',
      'Use '+url+' on both desktops. A failed name lookup alone cannot prove isolation.'],
    check:check(base,[],why),
    reveal:{[fault]:why+' '+repair+' On PC-A run curl -i '+url+'. On PC-B run nslookup -type=A '+name+' and curl -i '+url+'.'},
    proof:c=>{
      const tests=floorTests(c);
      return [page(c),reading(c,'Visitor DNS','PC-B','dns',e=>e.name===name,
        e=>e.ok && e.addr===ip(v.SRV) && e.server===ip(v.SRV) && tests.names,
        'Request the A record at the clinic resolver. Permit both UDP and TCP on port 53.'),
      reading(c,'Visitor blocked at R1','PC-B','http',e=>e.url===url,
        e=>e.ip===ip(v.SRV) && !e.ok && e.stage==='connect' && tests.filtered && tests.vlan && tests.staff,
        'Check membership and the actual reason the guest request stopped. R1 must filter the web connection after successful name resolution.')];
    },
  };
}

export function copperCase(site,fault,base) {
  const v=BENCH[site], p=PANELS[site];
  const why={
    serial:'The front lead ran to a serial management jack. It cannot carry an Ethernet negotiation.',
    spare:'The green light belonged to the spare. Those frames never joined the desk VLAN.',
    'missing-cord':'A cable test ran only as far as the panel because no front lead completed the link.',
    disabled:'The uplink was administratively shut down. Replacing the cord would leave it disabled.',
    forced:'Only one side was forced to 100 Mb/s full duplex. The other detected the speed but fell back to half duplex.',
  }[fault];
  const plug='Connect '+p.switch+' and '+p.router+'.';
  const repair={
    serial:'Unplug '+p.serial+'. '+plug,spare:'Unplug '+p.extra+'. '+plug,'missing-cord':plug,
    disabled:'On SW1 use enable, configure terminal, interface '+p.uplink+', no shutdown and end.',
    forced:'On R1 use enable, configure terminal, interface g0/0, speed auto, duplex auto and end.',
  }[fault];
  return {
    ticket:siteName(site,v)+'. The switch and router should negotiate gigabit service. Maintenance is complete.',
    body:['SW1 '+p.uplink+' goes to '+p.switch+', '+p.length+' m away. '+p.router+' leads to R1 Gi0/0. The desks use '+cidr(v.lan)+'.',
      'Use the panel labels and both device consoles. A light alone cannot clear this call.'],
    goal:'Restore the planned 1 Gb/s full-duplex uplink. After the last change check the switch port and ping PC-B ('+v['PC-B']+') and the gateway ('+v['R1-lan']+') from PC-A.',
    check:check(base,[],why),
    reveal:{[fault]:why+' '+repair+' Read show interfaces status on SW1. On PC-A ping '+v['PC-B']+' and '+v['R1-lan']+'.'},
    proof:c=>[reading(c,p.uplink+' · 1 Gb/s full duplex','SW1','port-reading',e=>e.port===p.uplink,
      ()=>uplinkReady(c.eng),'Inspect the intended port, cable, speed and duplex at both ends.'),
      ping(c,'PC-A','PC-B'),ping(c,'PC-A','R1-lan')],
  };
}
