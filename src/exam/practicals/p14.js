// Practicals for objective 1.4. The model for practicals that are a form: evidence on the right, a plan to fill in.
import { portOf, portText } from '../facts.js';

// what a rule is for, in the words of the people who asked for it
const NEED = {
  ssh: ['command-line access to the switches', 'IT'], sftp: ['nightly transfer of the lab results', 'Laboratory'], https: ['patient records in the browser', 'Everyone'], ldaps: ['directory queries for users and groups', 'Everyone'],
  smtps: ['sending email from laptops', 'Everyone'], dns: ['name resolution', 'Everyone'], ntp: ['clock synchronization', 'All devices'], rdp: ['desktop of the Windows servers', 'IT'],
  smb: ['Windows file shares', 'Offices'], sql: ['reports from Microsoft SQL Server', 'Accounting'], syslog: ['log messages to the collector', 'All devices'], snmp: ['alerts to the monitoring server', 'All devices'],
};
const OLD = { telnet: 'ssh', ftp: 'sftp', http: 'https', ldap: 'ldaps', smtp: 'smtps' };
const l4 = p => (p.l4.startsWith('UDP') ? 'UDP' : 'TCP');
const WHY = { snmp: 'Alerts (traps) go to the monitoring server on UDP 162. Port 161 is for its queries to the devices.', dns: 'Ordinary queries use UDP 53. TCP 53 is needed as well for large responses.' };

export default [
  {
    id: 'firewall-request', title: 'New firewall rules for the branch', on: ['ssh', 'sftp', 'https', 'ldaps', 'smtps', 'dns', 'ntp', 'rdp', 'smb', 'sql', 'syslog', 'snmp', 'telnet', 'ftp', 'http', 'ldap', 'smtp', 'tcp', 'udp'], minutes: 6, exam: true,
    make(rng) {
      const old = rng.some(Object.keys(OLD), 2);
      const rest = rng.some(['dns', 'ntp', 'rdp', 'smb', 'sql', 'syslog', 'snmp'], 4);
      return { old, wants: rng.shuffle([...old.map(k => OLD[k]), ...rest]), keep: rest.slice(0, 2), srv: `10.${rng.int(20, 90)}.${rng.int(1, 30)}.${rng.int(10, 60)}` };
    },
    brief: d => ['The branch office is getting a new firewall. The old rule set grew over ten years, and an audit found two rules that let credentials cross the link in cleartext.', 'Fill in the destination port and the transport protocol for everything the branch requested. Instead of the two insecure services, use their **secure alternatives**. Then identify the two old rules that must not be carried over.'],
    shows: d => ({
      title: 'Old firewall, exported last night',
      body: [{ term: ['rule  action  to              proto  port', ...[...d.old, ...d.keep].map((k, i) => `${String((i + 1) * 10).padEnd(5)} permit  ${d.srv.padEnd(14)}  ${l4(portOf(k)).toLowerCase().padEnd(5)}  ${k === 'snmp' ? 162 : portOf(k).ports[k === 'ftp' ? 1 : 0]}`), `${String((d.old.length + d.keep.length + 1) * 10).padEnd(5)} deny    any             any    any`].join('\n'), note: 'The export has no service names, only port numbers. That is how it usually comes.' }],
    }),
    form: d => [
      { grid: { cols: ['Needed for', 'Requester', 'Port', 'Protocol'], rows: d.wants.map(k => [NEED[k][0], NEED[k][1], { key: `port-${k}`, type: 'number', hint: 'port' }, { key: `l4-${k}`, pick: ['TCP', 'UDP'] }]) } },
      { key: 'drop', label: 'Which two old rules must not be carried over?', many: [...d.old, ...d.keep].map(k => `${portOf(k).name} (${l4(portOf(k)).toLowerCase()} ${k === 'snmp' ? 162 : portOf(k).ports[k === 'ftp' ? 1 : 0]})`) },
    ],
    key: d => ({
      ...Object.fromEntries(d.wants.flatMap(k => [[`port-${k}`, k === 'snmp' ? '162' : portText(portOf(k))], [`l4-${k}`, l4(portOf(k))]])),
      drop: d.old.map(k => `${portOf(k).name} (tcp ${portOf(k).ports[k === 'ftp' ? 1 : 0]})`),
    }),
    why: d => ({
      ...Object.fromEntries(d.wants.flatMap(k => { const p = portOf(k); const from = d.old.find(o => OLD[o] === k); return [[`port-${k}`, WHY[k] || `${p.name}, ${portText(p)}: ${p.does}.${from ? ` It replaces ${portOf(from).name}.` : ''}`], [`l4-${k}`, l4(p) === 'TCP' ? 'Every byte has to arrive, so TCP.' : 'Short messages without a connection, so UDP.']]; })),
      drop: `${d.old.map(k => `${portOf(k).name} sends ${{ telnet: 'the login and every command', ftp: 'the login and the files', http: 'forms and cookies', ldap: 'directory logins', smtp: 'the login and the mail' }[k]} in cleartext`).join('. ')}.`,
    }),
  },
];
