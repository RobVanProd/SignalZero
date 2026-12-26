import { V6_FLOORS } from '../src/content/dual-bench.js';
import { BENCH } from '../src/content/bench.js';
import { healthUrl, serviceName } from '../src/content/service-bench.js';

export function commands(site,fault) {
  const p = V6_FLOORS[site];
  const conf = {
    forwarding: ['ipv6 unicast-routing'],
    length: ['interface g0/0','no ipv6 address ' + p.first + '/68','ipv6 address ' + p.first + '/64'],
    silent: ['interface g0/0','no ipv6 nd ra suppress'],
    unrouted: ['interface g0/1','ipv6 address ' + p.gateway + '/64'],
  };
  return ['enable','configure terminal',...conf[fault],'end'];
}
export function checks(site) {
  const page = healthUrl(BENCH[site]);
  return [
    ['PC-A','ipconfig /all'], ['PC-A','nslookup -type=AAAA ' + serviceName(BENCH[site])],
    ['PC-B','ping -6 -n 1 ' + V6_FLOORS[site].srv], ['PC-A','curl -4 -i ' + page], ['PC-A','curl -6 -i ' + page],
  ];
}
