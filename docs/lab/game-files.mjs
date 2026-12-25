// Writes the game's own server configuration files, good and broken, for server-tools.sh to feed to the real programs.
// Usage: node docs/lab/game-files.mjs <directory>
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict } from '../../src/content/district.js';
import { MISSIONS, buildMissionStart } from '../../src/content/missions.js';

/** The campaign after M10: the state in which the transcripts are replayed. */
export function solvedCampaign() {
  const eng = buildMissionStart(buildDistrict, Engine, 9);
  MISSIONS[9].reference(eng);
  eng.advance(40);
  return eng;
}
const filesAt = i => buildMissionStart(buildDistrict, Engine, i).s.devices['CORE-SRV'].files;

export const ZONE = '/etc/bind/db.ops.example';
export const DHCP = '/etc/dhcp/dhcpd.conf';

/** name -> text. The first ones are what the missions hand to the player, the others are common slips. */
export function configCases() {
  const good = solvedCampaign().s.devices['CORE-SRV'].files;
  const z = good[ZONE];
  const d = good[DHCP];
  const swap = (text, a, b) => { if (!text.includes(a)) throw new Error(`not in file: ${a}`); return text.replace(a, b); };
  return {
    zone: {
      good: z,
      'm03-start': filesAt(2)[ZONE],
      'no-final-dot': swap(z, 'IN NS   core-srv.ops.example.', 'IN NS   core-srv.ops.example'),
      'bad-address': swap(z, '10.42.10.20', '10.42.10.320'),
      'short-address': swap(z, '10.42.10.20', '10.42.10'),
      'unknown-type': swap(z, 'clinic   IN A ', 'clinic   IN AX'),
      'open-parenthesis': swap(z, '300 )', '300'),
      'no-soa': z.replace(/@ {8}IN SOA[\s\S]*?\)[^\n]*\n {9}IN NS/, '@        IN NS'),
      'no-ns': swap(z, '         IN NS   core-srv.ops.example.\n', ''),
      'cname-and-a': swap(z, 'nvr ', 'clinic   IN CNAME core-srv.ops.example.\nnvr '),
      'missing-type': swap(z, 'clinic   IN A    10.42.10.20', 'clinic   10.42.10.20'),
      'hash-comment': swap(z, 'nvr ', '# the recorder\nnvr '),
      'missing-value': swap(z, 'clinic   IN A    10.42.10.20', 'clinic   IN A'),
      'outside-name': swap(z, 'nvr ', 'www.example.net. IN A 10.42.10.20\nnvr '),
      'same-serial': swap(z, '10.42.10.30', '10.42.10.31'),
      'underscore-name': swap(z, 'nvr ', 'my_host  IN A    10.42.10.77\nnvr ').replace(/\d{10} ; serial/, '2027010101 ; serial'),
    },
    dhcp: {
      good: d,
      'm02-start': filesAt(1)[DHCP],
      'missing-semicolon': swap(d, 'option routers 10.42.10.1;', 'option routers 10.42.10.1'),
      'missing-semicolon-range': swap(d, 'range 10.42.10.100 10.42.10.199;', 'range 10.42.10.100 10.42.10.199'),
      'missing-brace': swap(d, '  option routers 10.42.10.1;\n}', '  option routers 10.42.10.1;\n'),
      'extra-brace': swap(d, '  option routers 10.42.10.1;\n}', '  option routers 10.42.10.1;\n}\n}'),
      'misspelled-option': swap(d, 'option routers 10.42.10.1;', 'option router 10.42.10.1;'),
      'misspelled-keyword': swap(d, 'range 10.42.10.100', 'rnage 10.42.10.100'),
      'range-outside': swap(d, 'range 10.42.10.100 10.42.10.199;', 'range 10.42.11.100 10.42.11.199;'),
      'bad-address': swap(d, 'option routers 10.42.10.1;', 'option routers 10.42.10.;'),
      'net-not-on-mask': swap(d, 'subnet 10.42.10.0 netmask', 'subnet 10.42.10.5 netmask'),
      'range-backwards': swap(d, 'range 10.42.10.100 10.42.10.199;', 'range 10.42.10.199 10.42.10.100;'),
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  fs.mkdirSync(path.join(dir, 'zone'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'dhcp'), { recursive: true });
  const files = solvedCampaign().s.devices['CORE-SRV'].files;
  for (const f of ['named.conf.options', 'named.conf.local', 'db.ops.example']) fs.writeFileSync(path.join(dir, f), files[`/etc/bind/${f}`]);
  const cases = configCases();
  for (const kind of ['zone', 'dhcp']) for (const [name, text] of Object.entries(cases[kind])) fs.writeFileSync(path.join(dir, kind, name), text);
}
