// The campaign's server consoles against the real programs (docs/lab). The transcripts are the reference: dig, nslookup,
// ping, traceroute, tracepath, curl, ip, rndc, named, named-checkzone, named-checkconf and dhcpd of Ubuntu 24.04 wrote
// them, working on the game's own files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compareTools, KNOWN_DIFFERENCES } from '../../scripts/tools-compare.mjs';
import { configCases, solvedCampaign, ZONE } from '../../docs/lab/game-files.mjs';
import { parseZone, checkzoneOutput } from '../../src/engine/parsers/zone.js';
import { parseDhcpd } from '../../src/engine/parsers/dhcpd.js';
import { createSession, execute } from '../../src/cli/index.js';

const all = compareTools();

test('transcripts are present (docs/lab/server-tools.sh as root regenerates them)', () => {
  assert.ok(all.length >= 200, `${all.length} commands`);
  for (const f of ['curl', 'dhcpd-t', 'dig', 'ip', 'named-checkzone', 'nslookup', 'ping', 'rndc', 'trace']) assert.ok(all.some(r => r.file === `${f}.txt`), f);
});

test('every command prints what the real program printed, with the same exit code', () => {
  const bad = all.filter(r => !r.match && !KNOWN_DIFFERENCES[r.cmd]);
  assert.deepEqual(bad.map(r => `${r.file}: $ ${r.cmd}\n  real [${r.exit}]: ${JSON.stringify(r.lab)}\n  game [${r.code}]: ${JSON.stringify(r.sim)}`), []);
  // a listed difference that has started to match should be removed from the list
  for (const cmd of Object.keys(KNOWN_DIFFERENCES)) assert.ok(all.some(r => r.cmd === cmd && !r.match), `known difference "${cmd}" still differs`);
});

// Shapes found by comparing damaged files with the real programs; the expected lines are theirs.
const zone = configCases().zone.good;
const check = text => checkzoneOutput(parseZone(text, 'ops.example', 'db'));
test('zone files: one slip can produce several messages, in the order of the real checker', () => {
  assert.deepEqual(check(zone.replace(/@ {8}IN SOA .*\n/, '')).slice(0, 2), ['db:5: no current owner name', 'db:6: no current owner name']);
  assert.deepEqual(check(zone.replace('$TTL 300', '$TTL 3OO')), ['zone ops.example/IN: loading from master file db failed: bad ttl', 'zone ops.example/IN: not loaded due to errors.'], 'BIND names no line for this one');
  assert.match(check(zone.replace(/\n$/, '')).join('\n'), /^db:\d+: file does not end with newline\nzone ops\.example\/IN: loaded serial \d+\nOK$/);
  assert.match(check(zone.replace('10.42.10.20', '10.42.10.20 ; "quoted\nx IN TXT "open')).join('\n'), /db:15: unbalanced quotes/);
  assert.match(check(`${zone}www 60 IN A 10.42.10.20\nwww IN A 10.42.10.30\n`).join('\n'), /: TTL set to prior TTL \(60\)/);
});

test('named refuses host names that named-checkzone only warns about', () => {
  const text = `${zone}my_host IN A 10.42.10.77\n`;
  assert.equal(parseZone(text, 'ops.example', 'db').ok, true);
  const strict = parseZone(text, 'ops.example', 'db', { strict: true });
  assert.equal(strict.ok, false);
  assert.equal(strict.why, 'bad owner name (check-names)');
});

test('dhcpd.conf: a missing semicolon has follow-on errors; the first one shows the place', () => {
  const r = parseDhcpd(configCases().dhcp['m02-start'], '/etc/dhcp/dhcpd.conf');
  assert.match(r.errors[0], /line 14: semicolon expected\./);
  assert.ok(r.errors.length > 1);
});

test('a zone that does not load leaves the previous one in service; an unchanged file is passed over', () => {
  const eng = solvedCampaign();
  const core = eng.s.devices['CORE-SRV'];
  const sess = createSession(eng, 'CORE-SRV');
  const run = line => execute(eng, sess, line).lines.filter(l => typeof l === 'string').join('\n');
  const mark = () => { const n = core.journal.length; return () => core.journal.slice(n).map(j => j.msg).filter(m => /ops\.example/.test(m)); };
  const good = core.files[ZONE];
  let said = mark();
  run('rndc reload');
  assert.deepEqual(said(), []);
  core.files[ZONE] = good.replace('10.42.10.20', '10.42.10');
  said = mark();
  assert.equal(run('rndc reload'), 'server reload successful', 'rndc does not report it');
  assert.match(said().join('\n'), /not loaded due to errors/);
  assert.equal(run('dig +short clinic.ops.example'), '10.42.10.20');
  core.files[ZONE] = good.replace('10.42.10.20', '10.42.10.21');
  said = mark();
  run('rndc reconfig');
  assert.equal(run('dig +short clinic.ops.example'), '10.42.10.20', 'reconfig reads new zones only');
  run('rndc reload');
  assert.match(said().join('\n'), /zone serial \(\d+\) unchanged\. zone may fail to transfer to secondaries/);
  assert.equal(run('dig +short clinic.ops.example'), '10.42.10.21');
});
