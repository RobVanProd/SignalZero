// Player actions shared by the CLI and browser tests. No simulator state
// is changed directly. All addresses and interface numbers come from plans.
import { BENCH } from '../src/content/bench.js';
import { FLOORS, TRANSIT } from '../src/content/network-bench.js';
import { PANELS } from '../src/content/copper-bench.js';
import { CLINIC_CASES, REHEARSALS } from '../src/content/clinic-cases.js';
import { serviceName, healthUrl, ZONE_FILE } from '../src/content/service-bench.js';
import { fmtMask } from '../src/engine/ipv4.js';

export const faults = ticket => Object.values(CLINIC_CASES[ticket] || REHEARSALS[ticket]);
const config = (device, ...commands) => [device, 'enable', 'configure terminal', ...commands, 'end'];

export function actions(fault, site) {
  const v = BENCH[site], p = PANELS[site], t = TRANSIT[site], f = FLOORS[site];
  switch (fault) {
    case 'missing-cord': return [['panel',p.switch,p.router]];
    case 'serial': return [['panel',p.serial,p.switch,p.router]];
    case 'disabled': return [config('SW1','interface ' + p.uplink,'no shutdown')];
    case 'forced': return [config('R1','interface g0/0','speed auto','duplex auto')];
    case 'return-route': return [config('R2','ip route ' + v.lan.net + ' ' + fmtMask(v.lan.len) + ' ' + t.r1)];
    case 'guest-return': return [config('R2','ip route ' + f.net + ' ' + fmtMask(f.len) + ' ' + t.r1)];
    case 'bad-default': return [config('R1', 'no ip route 0.0.0.0 0.0.0.0 ' + t.wrong, 'ip route 0.0.0.0 0.0.0.0 ' + t.r2)];
    case 'wrong-floor': return [config('SW1','interface g0/2','switchport access vlan ' + f.guest)];
    case 'pruned': return [config('SW1','interface ' + p.uplink,'switchport trunk allowed vlan add ' + f.guest)];
    case 'first-match': return [config('R1','ip access-list extended VISITORS','no 5')];
    case 'detached': return [config('R1','interface g0/0.' + f.guest,'ip access-group VISITORS in')];
    case 'no-helper': return [config('R1','interface g0/0.' + f.staff,'ip helper-address ' + v.SRV)];
    case 'stopped': return [['SRV','systemctl start isc-dhcp-server']];
    case 'web-off': return [['SRV','systemctl start nginx']];
    case 'dns-off': return [['SRV','systemctl start named']];
    case 'old-zone': return [['SRV','nano ' + ZONE_FILE],['edit'],['SRV','rndc reload'],
      ['PC-A','ipconfig /flushdns'],['PC-B','ipconfig /flushdns']];
    default: throw Error('Unknown repair ' + fault);
  }
}

export const trials = v => [
  ['PC-A','ipconfig /renew'],
  ['SW1','show interfaces status'],
  ['PC-A','curl -i ' + healthUrl(v)],
  ['PC-B','nslookup -type=A ' + serviceName(v)],
  ['PC-B','curl -i ' + healthUrl(v)],
];
