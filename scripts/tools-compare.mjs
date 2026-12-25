// Differential check of the campaign's server consoles: replay every command of the real-tools lab
// (docs/lab/out/*.txt, produced by docs/lab/server-tools.sh) on CORE-SRV after M10 and compare line by line.
//
// Normalisation removes only what cannot be equal: measured times, random ids, cookies and source ports, the wall
// clock, the exact BIND package version, and MAC addresses and interface numbers of the lab's veth pairs.
// Usage: node scripts/tools-compare.mjs [file|-v]      (prints the differences, -v also the matches)
//        import { compareTools } from it               (used by tests/unit/tools-conformance.test.js)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createSession, execute } from '../src/cli/index.js';
import { solvedCampaign, configCases, ZONE, DHCP } from '../docs/lab/game-files.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TOOLS_OUT = path.join(ROOT, 'docs/lab/out');

/** Differences that are deliberate, with the reason. Anything else that differs is a defect. */
export const KNOWN_DIFFERENCES = {
};

export function parseTools(text) {
  const blocks = [];
  let cur = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('$ ') && !cur) { cur = { cmd: line.slice(2), out: [], exit: null }; blocks.push(cur); continue; }
    const e = /^\[exit (\d+)\]$/.exec(line);
    if (e && cur) { cur.exit = Number(e[1]); cur = null; continue; }
    if (cur) cur.out.push(line);
  }
  return blocks;
}

export function normalise(lines) {
  const L = lines.map(l => l
    .replace(/, id: \d+$/, ', id: N')
    .replace(/; COOKIE: \w+/, '; COOKIE: C')
    .replace(/^;; WHEN: .*/, ';; WHEN: W')
    .replace(/^;; Query time: \d+/, ';; Query time: N')
    .replace(/DiG 9\.18\.\d+\S*/, 'DiG 9.18')
    .replace(/time=[\d.]+ ms/, 'time=T ms')
    .replace(/, time \d+ms/, ', time Tms')
    .replace(/^rtt min\/avg\/max\/mdev = .*$/, 'rtt min/avg/max/mdev = T')
    .replace(/(\s)\d+\.\d+ ms/g, '$1T ms')
    .replace(/ +\d+\.\d+ms/g, ' Tms')
    .replace(/^(< )?Date: .*/, '$1Date: D')
    .replace(/ from (\S+) port \d+ failed/, ' from $1 port P failed')
    .replace(/ after \d+ (ms|milliseconds)/, ' after N $1')
    .replace(/^\d+: (\w+)(@if\d+)?:/, 'N: $1:')
    .replace(/^(\w+)(?:@if\d+)?( +(?:UP|DOWN|UNKNOWN) )/, (m, n, rest) => `${n}${rest.replace(/ +/, ' ')}`)
    .replace(/ link-netnsid \d+/, '')
    .replace(/qdisc \w+/, 'qdisc Q')
    .replace(/(?:[0-9a-f]{2}:){5}[0-9a-f]{2} (?!brd)/, 'MAC ')
    .replace(/link\/ether \S+/, 'link/ether MAC')
    .replace(/^Database file: .*/, 'Database file: F')
    .trimEnd());
  while (L.length && L[L.length - 1] === '') L.pop();
  return L;
}

/** Replay everything. Returns [{ file, cmd, lab, sim, exit, code, match }]. */
export function compareTools() {
  const results = [];
  for (const file of fs.readdirSync(TOOLS_OUT).filter(f => !f.startsWith('00-')).sort()) {
    const eng = solvedCampaign();
    const core = eng.s.devices['CORE-SRV'];
    const sess = createSession(eng, 'CORE-SRV');
    const kind = { 'named-checkzone.txt': ['zone', ZONE], 'dhcpd-t.txt': ['dhcp', DHCP] }[file];
    if (kind) {
      const dir = path.posix.dirname(kind[1]);
      for (const [name, text] of Object.entries(configCases()[kind[0]])) core.files[`${dir}/${name}`] = text;
      execute(eng, sess, `cd ${dir}`);
    }
    for (const b of parseTools(fs.readFileSync(path.join(TOOLS_OUT, file), 'utf8'))) {
      const r = execute(eng, sess, b.cmd);
      const lab = normalise(b.out);
      const sim = normalise((r.lines || []).filter(l => typeof l === 'string').flatMap(l => l.split('\n')));
      results.push({ file, cmd: b.cmd, lab, sim, exit: b.exit, code: r.code ?? 0, match: JSON.stringify(lab) === JSON.stringify(sim) && b.exit === (r.code ?? 0) });
    }
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const only = process.argv.slice(2).find(a => !a.startsWith('-'));
  const all = compareTools().filter(r => !only || r.file.startsWith(only));
  for (const r of all.filter(x => !x.match)) {
    console.log(`\n### ${r.file}  $ ${r.cmd}${r.exit === r.code ? '' : `   exit: lab ${r.exit}, sim ${r.code}`}${KNOWN_DIFFERENCES[r.cmd] ? `   (known: ${KNOWN_DIFFERENCES[r.cmd]})` : ''}`);
    const n = Math.max(r.lab.length, r.sim.length);
    for (let i = 0; i < n; i++) if (r.lab[i] !== r.sim[i]) console.log(`  lab ${i + 1}| ${r.lab[i] ?? '(nothing)'}\n  sim ${i + 1}| ${r.sim[i] ?? '(nothing)'}`);
  }
  console.log(`\n${all.filter(r => r.match).length} of ${all.length} commands print exactly what the real tools print.`);
}
