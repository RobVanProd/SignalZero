// Independent field notes. Use abbreviated IOS commands, numeric port
// numbers and a different build order from the apprenticeship cards.
import { BENCH } from '../src/content/bench.js';
import { TRANSIT,FLOORS } from '../src/content/network-bench.js';
import { PANELS } from '../src/content/copper-bench.js';
import { fmtMask } from '../src/engine/ipv4.js';
import { healthUrl,serviceName } from '../src/content/service-bench.js';

export function build(site) {
  const p=PANELS[site],f=FLOORS[site],v=BENCH[site],t=TRANSIT[site];
  const cfg=(dev,...commands)=>[dev,'enable','conf t',...commands,'end'];
  const rack=[
    ['panel',p.router,p.switch],
    cfg('SW1','vlan '+f.guest,'name VISITORS','vlan '+f.staff,'name STAFF',
      'int '+p.uplink,'switchport trunk encapsulation dot1q','switchport mode trunk','switchport trunk allowed vlan '+f.guest+','+f.staff,
      'int g0/2','switchport access vlan '+f.guest,'int g0/1','switchport access vlan '+f.staff),
    ['SW1','show vlan brief','show interfaces trunk'],
  ];
  const gateways=[
    cfg('R1','ip access-list extended VISITORS',
      'permit tcp any host '+v.SRV+' eq 53','permit udp any host '+v.SRV+' eq 53','deny ip any any','exit',
      'int g0/0.'+f.guest,'encapsulation dot1q '+f.guest,'ip address '+f.gateway+' '+fmtMask(f.len),'ip access-group VISITORS in',
      'int g0/0.'+f.staff,'encapsulation dot1q '+f.staff,'ip address '+v['R1-lan']+' '+fmtMask(v.lan.len),'ip helper-address '+v.SRV),
    ['release'],
  ];
  const route=net=>cfg('R2','ip route '+net.net+' '+fmtMask(net.len)+' '+t.r1);
  const fix={
    exit:cfg('R1','ip route 0.0.0.0 0.0.0.0 '+t.r2),staff:route(v.lan),visitors:route(f),
    address:['SRV','systemctl start isc-dhcp-server'],name:['SRV','systemctl start named'],page:['SRV','systemctl start nginx'],
  };
  const save=['SW1','R1','R2'].map(id=>[id,'enable','write memory']);
  const verify=[
    ['PC-A','ipconfig /renew'],['SW1','show interfaces status'],['PC-B','nslookup '+serviceName(v)],
    ['PC-A','curl -i '+healthUrl(v)],['PC-B','curl -i '+healthUrl(v)],
    ['R1','show ip route static'],['R2','show ip route'],
  ];
  return {rack,gateways,fix,save,verify};
}
