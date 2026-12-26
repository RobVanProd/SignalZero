import { fmtMask } from '../src/engine/ipv4.js';
import { healthUrl } from '../src/content/service-bench.js';

export function ospfRepair(v,fault) {
  const action = {
    timers:['R2','interface g0/0','no ip ospf hello-interval'],
    passive:['R1','router ospf 11','no passive-interface g0/1'],
    missing:['R2','interface g0/1','ip ospf 27 area 0'],
    static:['R1','no ip route ' + v.far.net + ' ' + fmtMask(v.far.len) + ' ' + v['PC-B']],
  };
  const [id,...cmds] = action[fault];
  return [id,'enable','configure terminal',...cmds,'end'];
}
export const ospfTests = v => [['R1','show ip ospf neighbor','show ip route'],['R2','show ip ospf neighbor','show ip route'],
  ['PC-B','ping -n 1 ' + v.SRV],['PC-A','curl -i ' + healthUrl(v)]];
