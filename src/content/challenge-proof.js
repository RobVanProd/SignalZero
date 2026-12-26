// Pick one reproducible user check per independent outage. The ticket
// generator already tests each fault in isolation. Reuse those results so
// an unrelated successful ping cannot certify a repair.
import { fmtIp } from '../engine/ipv4.js';

const label = (device, line, match) => ({ device, line, label: device + ' · ' + line, match });

function testFor(eng, id) {
  const f = eng.s.flows.find(x => x.id === id);
  if (!f) return;
  const host = f.from;
  if (f.kind === 'http' || id === 'ipv6') {
    const portal = 'https://portal.example.net/';
    const url = f.url || portal;
    const v6 = id === 'ipv6' || (id === 'backup' && eng.s.backup6);
    return label(host, 'curl ' + (v6 ? '-6 ' : '') + url, e =>
      e.type === 'http' && !e.insecure && e.host === host && e.ok && e.status === 200 &&
      (!v6 || e.family === 6) && (e.url === url || (url === portal && e.url === portal.slice(0, -1))));
  }
  if (id === 'voice') return label(host, 'Test call', e =>
    e.type === 'voip-test' && e.host === host && e.mos >= 4);
  if (id === 'cams') return label('CCTV', 'Confirm all ' + eng.s.devices.CAMERAS.count + ' feeds', e =>
    e.type === 'view' && e.what === 'cctv' && e.live === eng.s.devices.CAMERAS.count);
  // The monitor tests TCP 445. The operator checks that the remote host
  // is reachable from dispatch after routing converges.
  if (id === 'branch-share') return label(host, 'ping ' + fmtIp(f.dst), e =>
    e.type === 'ping' && e.host === host && e.ok && e.ip === f.dst);
}

export function proofFor(eng, groups) {
  const choices = groups.map(ids => ids.map(id => testFor(eng, id)).filter(Boolean));
  if (choices.some(tests => !tests.length)) return [];
  const selected = new Map();
  // If just one service was affected by both faults one retest suffices.
  // Otherwise, give the narrower choice priority so both get a check.
  for (const tests of choices.sort((a,b) => a.length - b.length)) {
    const test = tests.find(t => !selected.has(t.label)) || tests[0];
    selected.set(test.label, test);
  }
  return [...selected.values()];
}
