// Practicals for objective 1.4. The model for practicals that are a form: evidence on the right, a plan to fill in.
import { portOf, portText } from '../facts.js';

// what a rule is for, in the words of the people who asked for it
const NEED = {
  ssh: ['remote command line on the switches', 'IT'], sftp: ['nightly copy of the lab results', 'Laboratory'], https: ['patient records in the browser', 'Everyone'], ldaps: ['checking user names and groups', 'Everyone'],
  smtps: ['sending mail from laptops', 'Everyone'], dns: ['looking up names', 'Everyone'], ntp: ['keeping the clocks right', 'All devices'], rdp: ['screen of the Windows servers', 'IT'],
  smb: ['shared folders', 'Offices'], sql: ['report program to Microsoft SQL Server', 'Accounting'], syslog: ['log lines to the collector', 'All devices'], snmp: ['alarms from switches to the monitoring', 'All devices'],
};
const OLD = { telnet: 'ssh', ftp: 'sftp', http: 'https', ldap: 'ldaps', smtp: 'smtps' };
const l4 = p => (p.l4.startsWith('UDP') ? 'UDP' : 'TCP');
const WHY = { snmp: 'Alarms (traps) go to the monitoring server on UDP 162. Port 161 is for its questions to the devices.', dns: 'Ordinary lookups use UDP 53. TCP 53 is needed as well for large answers.' };

export default [
  {
    id: 'firewall-request', title: 'New rules for the branch', on: ['ssh', 'sftp', 'https', 'ldaps', 'smtps', 'dns', 'ntp', 'rdp', 'smb', 'sql', 'syslog', 'snmp', 'telnet', 'ftp', 'http', 'ldap', 'smtp', 'tcp', 'udp'], minutes: 6, exam: true,
    make(rng) {
      const old = rng.some(Object.keys(OLD), 2);
      const rest = rng.some(['dns', 'ntp', 'rdp', 'smb', 'sql', 'syslog', 'snmp'], 4);
      return { old, wants: rng.shuffle([...old.map(k => OLD[k]), ...rest]), keep: rest.slice(0, 2), srv: `10.${rng.int(20, 90)}.${rng.int(1, 30)}.${rng.int(10, 60)}` };
    },
    brief: d => ['The branch gets a new firewall. The old rule list grew over ten years, and an audit found two rules that let passwords cross the line in readable form.', 'Fill in the port and the protocol for everything the branch asked for. Where the old list has an unencrypted service, use the **encrypted one that does the same job**. Then name the two old rules that must not be copied.'],
    shows: d => ({
      title: 'Old firewall, exported last night',
      body: [{ term: ['rule  action  to              proto  port', ...[...d.old, ...d.keep].map((k, i) => `${String((i + 1) * 10).padEnd(5)} permit  ${d.srv.padEnd(14)}  ${l4(portOf(k)).toLowerCase().padEnd(5)}  ${k === 'snmp' ? 162 : portOf(k).ports[k === 'ftp' ? 1 : 0]}`), `${String((d.old.length + d.keep.length + 1) * 10).padEnd(5)} deny    any             any    any`].join('\n'), note: 'The export has no names, only numbers. That is how it usually comes.' }],
    }),
    form: d => [
      { grid: { cols: ['Needed for', 'Asked by', 'Port', 'Over'], rows: d.wants.map(k => [NEED[k][0], NEED[k][1], { key: `port-${k}`, type: 'number', hint: 'port' }, { key: `l4-${k}`, pick: ['TCP', 'UDP'] }]) } },
      { key: 'drop', label: 'Which two old rules must not be copied?', many: [...d.old, ...d.keep].map(k => `${portOf(k).name} (${l4(portOf(k)).toLowerCase()} ${k === 'snmp' ? 162 : portOf(k).ports[k === 'ftp' ? 1 : 0]})`) },
    ],
    key: d => ({
      ...Object.fromEntries(d.wants.flatMap(k => [[`port-${k}`, k === 'snmp' ? '162' : portText(portOf(k))], [`l4-${k}`, l4(portOf(k))]])),
      drop: d.old.map(k => `${portOf(k).name} (tcp ${portOf(k).ports[k === 'ftp' ? 1 : 0]})`),
    }),
    why: d => ({
      ...Object.fromEntries(d.wants.flatMap(k => { const p = portOf(k); const from = d.old.find(o => OLD[o] === k); return [[`port-${k}`, WHY[k] || `${p.name}, ${portText(p)}: ${p.does}.${from ? ` It replaces ${portOf(from).name}.` : ''}`], [`l4-${k}`, l4(p) === 'TCP' ? 'Every byte has to arrive, so TCP.' : 'Short messages without a connection, so UDP.']]; })),
      drop: `${d.old.map(k => `${portOf(k).name} shows ${{ telnet: 'the login and every command', ftp: 'the login and the files', http: 'forms and cookies', ldap: 'directory logins', smtp: 'the login and the mail' }[k]} to anyone on the path`).join('. ')}.`,
    }),
  },
];
