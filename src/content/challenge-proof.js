// Pick one reproducible user check per independent outage. The ticket
// generator already tests each fault in isolation. Reuse those results so
// an unrelated successful ping cannot certify a repair.
import { fmtIp } from '../engine/ipv4.js';

const label = (device, line, match) => ({ device, line, label: device + ' · ' + line, match });

function testFor(eng, id, cause) {
  const f = eng.s.flows.find(x => x.id === id);
  if (!f) return;
  const host = f.from;
  if (f.kind === 'http' || id === 'ipv6') {
    const portal = 'https://portal.example.net/';
    const url = f.url || portal;
    const v6 = id === 'ipv6' || (id === 'backup' && eng.s.backup6);
    const v4 = cause === 'default-route' && id === 'guest';
    return label(host, 'curl ' + (v6 ? '-6 ' : v4 ? '-4 ' : '') + url, e =>
      e.type === 'http' && !e.insecure && e.host === host && e.ok && e.status === 200 &&
      (!v6 || e.family === 6) && (!v4 || e.family !== 6) &&
      (e.url === url || (url === portal && e.url === portal.slice(0, -1))));
  }
  if (id === 'voice') return label(host, 'Place a test call', e =>
    e.type === 'voip-test' && e.host === host && e.mos >= 4);
  if (id === 'cams') return label('CCTV', 'Confirm all ' + eng.s.devices.CAMERAS.count + ' feeds', e =>
    e.type === 'view' && e.what === 'cctv' && e.live === eng.s.devices.CAMERAS.count);
  // The monitor tests TCP 445. The operator checks that the remote host
  // is reachable from dispatch after routing converges.
  if (id === 'branch-share') return label(host, 'ping ' + fmtIp(f.dst), e =>
    e.type === 'ping' && e.host === host && e.ok && e.ip === f.dst);
}

// An IPv4 routing or translation fault can also break the IPv6 backup
// by stranding its DNS forwarder. Prefer a path that exercises IPv4
// directly. The phone uses the clinic VLAN and crosses the NAT boundary.
// A call also tests voice quality after a duplex repair.
const preferred = { 'default-route':['guest','voice'], 'nat-inside-missing':['voice'], duplex:['voice'] };

export function proofFor(eng, groups, faults = []) {
  const choices = groups.map((ids,i) => {
    const cause = faults[i]?.id;
    const first = preferred[cause] || [];
    const order = [...first.filter(id=>ids.includes(id)),...ids.filter(id=>!first.includes(id))];
    return order.map(id => ({id,check:testFor(eng, id, cause)})).filter(t=>t.check);
  });
  if (choices.some(tests => !tests.length)) return [];
  const selected = new Map();
  // If just one service was affected by both faults one retest suffices.
  // Otherwise, give the narrower choice priority so both get a check.
  for (const tests of choices.sort((a,b) => a.length - b.length)) {
    // curl and curl -4 may produce the very same observation at the
    // kiosk. Count by service, not by the spelling of the suggested line.
    const test = tests.find(t => !selected.has(t.id)) || tests[0];
    selected.set(test.id, test.check);
  }
  const checks = [...selected.values()];
  if (eng.s.clinicPlan && faults.some(f => f.id === 'server-mask')) {
    const {staff,gw} = eng.s.clinicPlan;
    checks.unshift(label('CLINIC-APP', 'ip route get ' + fmtIp(staff), e =>
      e.type === 'route-get' && e.host === 'CLINIC-APP' && e.dst === staff && !e.onLink && e.nh === gw));
  }
  return checks;
}
