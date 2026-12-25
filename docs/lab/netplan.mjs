// Asks the real netplan (Ubuntu 24.04) about correct and damaged files and writes its answers to out/netplan.json.
// Nothing has to be installed:  apt-get download netplan-generator libnetplan1; dpkg-deb -x each into one folder; then
//   node docs/lab/netplan.mjs <that folder>
// tests/unit/netplan.test.js holds the game's reader to these answers.
import { writeFileSync, mkdirSync, rmSync, readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

export const GOOD = `# /etc/netplan/01-netcfg.yaml  (apply with: netplan apply)
network:
  version: 2
  ethernets:
    eth0:
      addresses: [10.42.10.20/24]
      routes:
        - to: default
          via: 10.42.10.1
      nameservers:
        addresses: [10.42.10.10]
`;
const ADDR = '      addresses: [10.42.10.20/24]', ROUTE = '      routes:\n        - to: default\n          via: 10.42.10.1';
/** Each slip: what is replaced in GOOD, and by what. */
const SLIPS = {
  tab: [ADDR, '\taddresses: [10.42.10.20/24]'],
  'tab in front of eth0': ['    eth0:', '\teth0:'],
  'ethernets without colon': ['  ethernets:', '  ethernets'],
  'network without colon': ['network:', 'network'],
  'eth0 without colon': ['    eth0:', '    eth0'],
  'addresses without colon': [ADDR, '      addresses [10.42.10.20/24]'],
  'addresses colon without space': [ADDR, '      addresses:[10.42.10.20/24]'],
  'via without colon': ['via: 10.42.10.1', 'via 10.42.10.1'],
  'via colon without space': ['via: 10.42.10.1', 'via:10.42.10.1'],
  'to without colon': ['- to: default', '- to default'],
  'dash without space': ['- to: default', '-to: default'],
  'no dash': ['- to: default', 'to: default'],
  'routes one level too far left': [ROUTE, '    routes:\n      - to: default\n        via: 10.42.10.1'],
  'routes one space off': ['      routes:', '       routes:'],
  'addresses one space off': [ADDR, '       addresses: [10.42.10.20/24]'],
  'via one space off left': ['          via: 10.42.10.1', '         via: 10.42.10.1'],
  'via one space off right': ['          via: 10.42.10.1', '           via: 10.42.10.1'],
  'via at the dash': ['          via: 10.42.10.1', '        via: 10.42.10.1'],
  'list at the level of routes': ['        - to: default\n          via: 10.42.10.1', '      - to: default\n        via: 10.42.10.1'],
  'bracket missing right': ['[10.42.10.20/24]', '[10.42.10.20/24'],
  'bracket missing left': ['[10.42.10.20/24]', '10.42.10.20/24]'],
  'no brackets': ['[10.42.10.20/24]', '10.42.10.20/24'],
  'no prefix length': ['10.42.10.20/24', '10.42.10.20'],
  'prefix 33': ['10.42.10.20/24', '10.42.10.20/33'],
  'mask instead of prefix': ['10.42.10.20/24', '10.42.10.20/255.255.255.0'],
  'bad address': ['10.42.10.20/24', '10.42.10.320/24'],
  'network address': ['10.42.10.20/24', '10.42.10.0/24'],
  'gateway outside subnet': ['via: 10.42.10.1', 'via: 10.42.20.1'],
  'gateway bad': ['via: 10.42.10.1', 'via: 10.42.10'],
  'gateway with prefix': ['via: 10.42.10.1', 'via: 10.42.10.1/24'],
  'gateway empty': ['via: 10.42.10.1', 'via:'],
  'no via': ['\n          via: 10.42.10.1', ''],
  'no to': ['- to: default\n          via: 10.42.10.1', '- via: 10.42.10.1'],
  'to 0.0.0.0/0': ['to: default', 'to: 0.0.0.0/0'],
  'to 0/0': ['to: default', 'to: 0/0'],
  'to 0.0.0.0': ['to: default', 'to: 0.0.0.0'],
  'to Default': ['to: default', 'to: Default'],
  'two routes': ['          via: 10.42.10.1', '          via: 10.42.10.1\n        - to: 10.99.0.0/16\n          via: 10.42.10.9'],
  'two defaults': ['          via: 10.42.10.1', '          via: 10.42.10.1\n        - to: default\n          via: 10.42.10.9'],
  'metric': ['          via: 10.42.10.1', '          via: 10.42.10.1\n          metric: 100'],
  gateway4: [ROUTE, '      gateway4: 10.42.10.1'],
  'gateway4 bad': [ROUTE, '      gateway4: 10.42.10'],
  'gateway instead of gateway4': [ROUTE, '      gateway: 10.42.10.1'],
  'unknown key': ['      addresses: [10', '      adresses: [10'],
  'unknown key dns': ['      nameservers:', '      dns:'],
  'nameservers list direct': ['      nameservers:\n        addresses: [10.42.10.10]', '      nameservers: [10.42.10.10]'],
  'nameserver bad': ['[10.42.10.10]', '[10.42.10]'],
  'block list': [ADDR, '      addresses:\n        - 10.42.10.20/24'],
  'block list same level': [ADDR, '      addresses:\n      - 10.42.10.20/24'],
  'two addresses': ['[10.42.10.20/24]', '[10.42.10.20/24, 10.42.10.21/24]'],
  'comma missing': ['[10.42.10.20/24]', '[10.42.10.20/24 10.42.10.21/24]'],
  'quotes': ['[10.42.10.20/24]', '["10.42.10.20/24"]'],
  'quote open': ['[10.42.10.20/24]', '["10.42.10.20/24]'],
  'dhcp4 yes': [ADDR, '      dhcp4: yes'],
  'dhcp4 no': [ADDR, '      dhcp4: no\n      addresses: [10.42.10.20/24]'],
  'dhcp4 maybe': [ADDR, '      dhcp4: maybe\n      addresses: [10.42.10.20/24]'],
  'version 1': ['version: 2', 'version: 1'],
  'no version': ['  version: 2\n', ''],
  'renderer': ['  version: 2', '  version: 2\n  renderer: networkd'],
  'renderer wrong': ['  version: 2', '  version: 2\n  renderer: network'],
  'other nic': ['    eth0:', '    eth1:'],
  'ethernet instead of ethernets': ['  ethernets:', '  ethernet:'],
  'comment line': ['      routes:', '      # the gateway\n      routes:'],
  'comment behind': ['via: 10.42.10.1', 'via: 10.42.10.1 # EDGE-RTR'],
  'hash without space': ['via: 10.42.10.1', 'via: 10.42.10.1#EDGE'],
  'blank lines': ['      routes:', '\n\n      routes:'],
  'text behind': ['version: 2', 'version: 2 ethernets'],
  'version empty': ['version: 2', 'version:'],
  'semicolon': ['via: 10.42.10.1', 'via: 10.42.10.1;'],
  'mtu': ['      routes:', '      mtu: 1400\n      routes:'],
  'mtu bad': ['      routes:', '      mtu: big\n      routes:'],
  'eth0 twice': ['        addresses: [10.42.10.10]\n', '        addresses: [10.42.10.10]\n    eth0:\n      mtu: 1400\n'],
  'document marker': ['# /etc', '---\n# /etc'],
  'nothing but a comment': [GOOD, '# nothing\n'],
  'empty file': [GOOD, ''],
};

/** Seeded damage: cuts, stray characters, wrong indentation, lines lost, doubled or swapped. */
export function damaged(seed, count, bases) {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), int = n => Math.floor(rnd() * n), pick = a => a[int(a.length)];
  const one = t => {
    const L = t.split('\n');
    for (let k = 1 + int(2); k > 0; k--) {
      const i = 1 + int(L.length - 2), l = L[i];
      switch (int(9)) {
        case 0: L[i] = l.slice(0, int(l.length + 1)) + l.slice(int(l.length + 1)); break;
        case 1: { const c = int(l.length + 1); L[i] = l.slice(0, c) + pick([':', ' ', '-', '[', ']', ',', '/', '#', "'", '"', '\t', '1', 'x', ';']) + l.slice(c); break; }
        case 2: { const c = int(l.length); L[i] = l.slice(0, c) + l.slice(c + 1); break; }
        case 3: L[i] = pick([' ', '  ', '   ']) + l; break;
        case 4: L[i] = l.replace(new RegExp(`^ {1,${1 + int(4)}}`), ''); break;
        case 5: L.splice(i, 1); break;
        case 6: L.splice(i, 0, pick(L)); break;
        case 7: L[i] = l.replace(/[:\-[\],]/, ''); break;
        default: { const j = 1 + int(L.length - 2); [L[i], L[j]] = [L[j], L[i]]; }
      }
    }
    return L.join('\n');
  };
  return Array.from({ length: count }, () => one(pick(bases)));
}

function ask(root, text) {
  const T = mkdtempSync(`${tmpdir()}/netplan-`);
  mkdirSync(`${T}/etc/netplan`, { recursive: true });
  writeFileSync(`${T}/etc/netplan/01-netcfg.yaml`, text, { mode: 0o600 });
  const p = spawnSync(`${root}/usr/libexec/netplan/generate`, ['--root-dir', T], { env: { ...process.env, LD_LIBRARY_PATH: `${root}/usr/lib/x86_64-linux-gnu` }, encoding: 'utf8' });
  const f = `${T}/run/systemd/network/10-netplan-eth0.network`;
  const net = existsSync(f) ? readFileSync(f, 'utf8') : '';
  rmSync(T, { recursive: true, force: true });
  if (p.status === 0) return { ok: true, address: /^Address=([\d.]+\/\d+)$/m.exec(net)?.[1] ?? null, gateway: /^Gateway=([\d.]+)/m.exec(net)?.[1] ?? null };
  if (p.status !== 1) return { crash: true };
  return { ok: false, say: (p.stdout + p.stderr).replaceAll(T, '').replace(/^\n\*\* \(generate:\d+\): WARNING \*\*: [\d:.]+: .*\n.*\n/, '').trimEnd() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2];
  if (!root || !existsSync(`${root}/usr/libexec/netplan/generate`)) { console.error('usage: node docs/lab/netplan.mjs <folder with the unpacked packages>'); process.exit(2); }
  const named = Object.entries(SLIPS).map(([name, [from, to]]) => {
    if (!GOOD.includes(from)) throw new Error(name);
    return { name, text: GOOD.replace(from, () => to) };
  });
  const text = n => named.find(c => c.name === n).text;
  const files = [{ name: 'good', text: GOOD }, ...named, ...damaged(1, 160, [GOOD, text('block list'), text('list at the level of routes'), text('two routes'), text('dhcp4 no')]).map((t, i) => ({ name: `damaged ${i + 1}`, text: t }))];
  const out = files.map(c => ({ ...c, real: ask(root, c.text) }));
  writeFileSync(new URL('./out/netplan.json', import.meta.url), `[\n${out.map(c => JSON.stringify(c)).join(',\n')}\n]\n`);
  console.log(`${out.length} files: ${out.filter(c => c.real.ok).length} accepted, ${out.filter(c => c.real.ok === false).length} refused, ${out.filter(c => c.real.crash).length} crashed the program`);
}
