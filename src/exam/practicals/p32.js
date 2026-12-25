// Practicals for objective 3.2: plan the monitoring of four devices and read two messages without the MIB; and put
// one night together from three logs, a baseline and flow data.
import { portOf } from '../facts.js';

const [POLL, TRAP] = portOf('snmp').ports.map(String);
const two = n => String(n).padStart(2, '0');
const big = n => n.toLocaleString('en-US');
const cap = s => s[0].toUpperCase() + s.slice(1);

// ------------------------------------------------------------------ snmp-plan
const SET = { none: 'v2c, read-only', auth: 'v3 authNoPriv', priv: 'v3 authPriv', no: 'not monitored' };
const DIR = { poll: 'to the device', trap: 'to the server', no: 'nowhere' };
const UDP = { poll: POLL, trap: TRAP, no: 'none' };
// what a data sheet says about SNMP: can the device check a password (SHA, MD5), can it encrypt (AES, DES)?
const CAN = {
  priv: ['v1, v2c and v3, with SHA and AES', 'v3 only, with SHA-256 and AES-128', 'v2c and v3, with MD5, SHA, DES and AES'],
  auth: ['v1, v2c and v3, with SHA. No encryption', 'v3 with MD5 or SHA, without AES or DES', 'v2c and v3. v3 checks passwords but cannot encrypt'],
  none: ['v1 and v2c', 'v2c only', 'v1, v2c. An update is not planned'],
};
const DEVICES = [
  { name: 'Core switch', can: ['priv', 'priv', 'auth'], poll: 'the utilization of every port, every five minutes', trap: 'a port that goes down, at once' },
  { name: 'Router', can: ['priv'], poll: 'the utilization of its links, every five minutes', trap: 'a link that goes down, at once' },
  { name: 'Storage server', can: ['priv', 'auth'], poll: 'the free space on its disks, every hour', trap: 'a failed disk, at once' },
  { name: 'Legacy switch', can: ['auth', 'none'], poll: 'the damaged frames on its ports, every five minutes', trap: 'a restart, at once' },
  { name: 'Printer', can: ['auth', 'none'], poll: 'the number of printed pages, once a day', trap: 'a paper jam, at once' },
  { name: 'UPS', can: ['none', 'auth'], poll: 'the charge of the battery, every ten minutes', trap: 'a change to battery power, within seconds' },
  { name: 'Door controller', can: ['none', 'priv'], poll: 'the number of connected doors, every ten minutes', trap: 'a door that stays open, at once' },
  { name: 'Temp. sensor', can: ['none'], poll: 'the temperature, every five minutes', trap: 'more than 35 °C, at once' },
];
const SITES = [
  { place: 'hospital', a: 'day clinic', b: 'blood bank' }, { place: 'harbor', a: 'customs office', b: 'ship repair hall' }, { place: 'waterworks', a: 'north pumping station', b: 'water tower' },
  { place: 'library', a: 'branch in the old town', b: 'archive' }, { place: 'tram depot', a: 'workshop', b: 'ticket office' },
];
const WAYS = [['in', 'in', 'open', 'tunnel'], ['in', 'open', 'open', 'tunnel'], ['in', 'in', 'open', 'open'], ['in', 'open', 'tunnel', 'tunnel']];

const ROLES = ['fine', 'broken', 'off', 'errors'];
const ASK = {
  broken: { label: 'Which interface should work but has no link?', why: (r, n) => `Row ${r}: column 7 says 1, configured to be up. Column 8 says 2, in fact down. Column 2 calls this row ${n}.` },
  off: { label: 'Which interface was disabled in the configuration?', why: (r, n) => `Row ${r}: column 7, what was configured, says 2, down. For the other one that is down, column 7 says 1. Column 2 calls this row ${n}.` },
  errors: { label: 'Which interface receives damaged frames?', why: (r, n) => `Column 14 counts them, and only row ${r} has a large number there. Column 2 calls this row ${n}.` },
};
const EVENTS = { 1: 'coldStart', 3: 'linkDown', 4: 'linkUp', 5: 'authenticationFailure' };
const IF = '.1.3.6.1.2.1.2.2.1';
const EV = '.1.3.6.1.6.3.1.1';

const snmpPlan = {
  id: 'snmp-plan', title: 'Who polls whom, and how securely', on: ['ver', 'auth', 'comm', 'snmp', 'trap', 'mib'], minutes: 11, exam: true,
  make(rng) {
    for (;;) {
      const site = rng.pick(SITES), swap = rng.chance(0.5), open = swap ? site.b : site.a, tunnel = swap ? site.a : site.b;
      const ways = rng.shuffle(rng.pick(WAYS));
      const rows = rng.some(DEVICES, 4).map((d, i) => {
        const can = rng.pick(d.can), way = ways[i], need = rng.pick(['poll', 'trap']);
        const barred = way === 'open' && can !== 'priv';
        return { name: d.name, can, sheet: rng.pick(CAN[can]), way, need, wish: d[need], set: barred ? 'no' : can, move: barred ? 'no' : need };
      });
      const kinds = new Set(rows.map(r => r.set)), moves = new Set(rows.map(r => r.move));
      if (kinds.size < 3 || !moves.has('poll') || !moves.has('trap') || rows.filter(r => r.set === 'no').length > 1) continue;
      // the responses without the MIB: a router whose rows begin with Gi0/0, so that row and port never agree
      const roles = rng.shuffle(ROLES);
      const ifs = roles.map((role, i) => ({ role, row: i + 1, name: `Gi0/${i}`, admin: role === 'off' ? 2 : 1, oper: role === 'off' || role === 'broken' ? 2 : 1, err: role === 'errors' ? rng.int(1800, 9700) : rng.int(0, 3) }));
      const ask = rng.pick(['broken', 'off', 'errors']);
      // the table was read some minutes after the trap, so an interface that went down is down in it, and one that came up is up.
      // Row 4 would betray the mistake of taking the row for the port: this router has no Gi0/4.
      const event = rng.pick([1, 3, 3, 4, 4, 5]), row = rng.int(1, 3), minute = rng.int(2, 40);
      if ((event === 3 && ifs[row - 1].oper !== 2) || (event === 4 && ifs[row - 1].oper !== 1)) continue;
      return { place: site.place, open, tunnel, rows, ifs, ask, event, row, at: `03:${two(minute)}`, read: `03:${two(minute + rng.int(3, 15))}` };
    }
  },
  brief: d => [
    `The ${d.place} gets a new monitoring server. The firewall between it and the devices currently blocks everything. Decide for each device how it is monitored, and which rule the firewall needs.`,
    'At the end you read two messages from a router. The MIB is not loaded, so they contain only numbers.',
  ],
  shows: d => {
    const where = { in: 'In the building', open: `In the ${d.open}, over an unencrypted provider link`, tunnel: `In the ${d.tunnel}, through a VPN tunnel` };
    const lines = [7, 8, 14].flatMap(c => d.ifs.map(f => `${IF}.${c}.${f.row} ${c === 14 ? f.err : c === 7 ? f.admin : f.oper}`));
    const trap = [[`${EV}.4.1.0`, `OID: ${EV}.5.${d.event}`], ...(d.event === 3 || d.event === 4 ? [[`${IF}.1.${d.row}`, `INTEGER: ${d.row}`]] : [])];
    return [
      { title: 'The devices', body: [{ table: { cols: ['Device', 'SNMP, from its data sheet', 'Where it is, and what has to be monitored'], rows: d.rows.map(r => [r.name, r.sheet, `${where[r.way]}. ${cap(r.wish)}`]) } }] },
      { title: 'Monitoring policy', body: [{ ol: [
        'Every device gets the strongest setting that it supports.',
        'v2c is only for devices without v3: read access only, with a unique community string.',
        'Between two buildings all monitoring data must be encrypted, either by SNMP itself or by a tunnel. If neither is possible, the device is not monitored.',
      ] }] },
      { title: 'A router responds, but the MIB is not loaded', body: [
        { table: { title: 'Column 2 of its interface table', cols: ['Object', 'Value'], rows: d.ifs.map(f => [`${IF}.2.${f.row}`, `GigabitEthernet0/${f.row - 1}`]) } },
        { term: lines.join('\n'), title: `columns 7, 8 and 14 of the same table, read at ${d.read}` },
        { table: { title: `Trap from the same router, ${d.at}`, cols: ['Object', 'Value'], rows: trap } },
        { table: { title: 'From the MIB', cols: ['OID', 'Meaning'], rows: [
          [`${IF}.1`, 'ifIndex: the number of the row'], [`${IF}.2`, 'ifDescr: the name of the interface'], [`${IF}.7`, 'ifAdminStatus: what was configured. 1 up, 2 down'], [`${IF}.8`, 'ifOperStatus: what is true now. 1 up, 2 down'], [`${IF}.14`, 'ifInErrors: frames that arrived damaged'],
          [`${EV}.4.1`, 'snmpTrapOID: which event a trap reports'], [`${EV}.5.1`, 'coldStart: the device has restarted'], [`${EV}.5.3`, 'linkDown: an interface went down'], [`${EV}.5.4`, 'linkUp: an interface came up'], [`${EV}.5.5`, 'authenticationFailure: a query with an incorrect community string or password'],
        ] } },
      ] },
    ];
  },
  form: d => [
    { grid: { cols: ['Device', 'SNMP setting'], rows: d.rows.map((r, i) => [r.name, { key: `set${i}`, label: `Setting for ${r.name}`, pick: Object.values(SET) }]) } },
    'Now the firewall. Where does the first packet go, and to which UDP port? For a device that is not monitored: nowhere, none.',
    { grid: { cols: ['Device', 'First packet', 'UDP port'], rows: d.rows.map((r, i) => [r.name, { key: `dir${i}`, label: `First packet for ${r.name}`, pick: Object.values(DIR) }, { key: `udp${i}`, label: `UDP port for ${r.name}`, pick: Object.values(UDP) }]) } },
    'Last, the router without the MIB. The last number of an object is the row in the table.',
    { key: 'port', label: ASK[d.ask].label, pick: d.ifs.map(f => f.name) },
    { key: 'event', label: `What does the trap from ${d.at} report?`, pick: snmpPlan.reports(d) },
  ],
  /** What the trap could mean: every interface in both directions, and the two events without a row. */
  reports: d => [...d.ifs.flatMap(f => [`${f.name} went down`, `${f.name} came up`]), 'the router has restarted', 'an incorrect string or password'],
  key: d => ({
    ...Object.fromEntries(d.rows.flatMap((r, i) => [[`set${i}`, SET[r.set]], [`dir${i}`, DIR[r.move]], [`udp${i}`, UDP[r.move]]])),
    port: d.ifs.find(f => f.role === d.ask).name,
    event: { 1: 'the router has restarted', 3: `Gi0/${d.row - 1} went down`, 4: `Gi0/${d.row - 1} came up`, 5: 'an incorrect string or password' }[d.event],
  }),
  why: d => {
    const site = r => (r.way === 'open' ? d.open : d.tunnel);
    const set = r => {
      if (r.set === 'no') return `It cannot encrypt, and the link to the ${d.open} is unencrypted. By the third rule it is not monitored from here. A tunnel would change that.`;
      if (r.can === 'priv') return 'SHA or MD5 is for authentication, AES or DES for encryption. The device supports both, so it gets both.';
      const way = r.way === 'in' ? 'Inside the building that is allowed.' : `On the way to the ${site(r)}, the tunnel encrypts the data.`;
      return r.can === 'auth' ? `It can check who is asking, but it cannot encrypt. ${way}` : `It does not support version 3, so there is only the community string. ${way}`;
    };
    const out = {};
    d.rows.forEach((r, i) => {
      out[`set${i}`] = set(r);
      out[`dir${i}`] = r.move === 'no' ? 'No monitoring over this link, so the firewall needs no rule.' : r.move === 'poll' ? 'A value at regular intervals is a poll: the server sends a query, and the device responds.' : 'The server has to know at once, so the device speaks first: a trap to the server.';
      out[`udp${i}`] = r.move === 'no' ? 'Without monitoring there is no port to open.' : r.move === 'poll' ? `The agent on the device listens for queries on UDP ${POLL}.` : `The monitoring server listens for traps on UDP ${TRAP}.`;
    });
    const f = d.ifs.find(x => x.role === d.ask);
    out.port = ASK[d.ask].why(f.row, `GigabitEthernet0/${f.row - 1}`);
    out.event = `The first object names the event: ${EV}.5.${d.event} is ${EVENTS[d.event]}. ${d.event === 3 || d.event === 4 ? `The second one names the row, ${d.row}. Row ${d.row} is GigabitEthernet0/${d.row - 1}, not port ${d.row}.` : 'It concerns the whole router, so there is no row for an interface.'}`;
    return out;
  },
};

// ------------------------------------------------------------------ log-desk
const SEVERITY = ['Emergency', 'Alert', 'Critical', 'Error', 'Warning', 'Notice', 'Informational', 'Debug'];
// the same address ranges as in the practicals of 3.1
const HOUSES = [{ place: 'harbor', pre: 'HARBOR', net: '10.61' }, { place: 'tram depot', pre: 'DEPOT', net: '10.60' }, { place: 'library', pre: 'LIB', net: '10.64' }, { place: 'waterworks', pre: 'WATER', net: '10.66' }, { place: 'hospital', pre: 'HOSP', net: '10.50' }];
const ENDS = {
  // at most 39 characters: more does not fit into the list on a phone
  guess: 'A password was guessed, data was copied', loop: 'A new cable closed a loop', line: 'The primary link failed before a backup',
  duplex: 'The two ends of a link do not match', power: 'A switch lost power for several minutes',
};
const NONE = 'none of them';
const link = (port, state) => `%LINK-3-UPDOWN: Interface GigabitEthernet0/${port}, changed state to ${state}`;
const proto = (port, state) => `%LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/${port}, changed state to ${state}`;

// ordinary values of an ordinary night: name, unit, usual range; and those that look high every night
const QUIET = { temp: ['Temperature in the server room', ' °C', 19, 24], space: ['Free space on the log server', '%', 55, 70], wifi: ['Users on the Wi-Fi', '', 3, 12], delay: ['Latency to the provider', ' ms', 8, 14], load: ['Utilization of the internet link', '%', 2, 7], bc: ['Broadcasts per second', '', 20, 60], err: ['Damaged frames per hour', '', 0, 4], cpu: ['CPU utilization of the router', '%', 9, 18] };
const LOUD = { mem: ['Memory in use on the router', '%', 78, 88], copy: ['Utilization of the backup site link', '%', 70, 90] };

/** The five nights. lines: [device, seconds after the first event, text, event]; the first line is the cause. */
const NIGHTS = {
  guess: (p, rng) => {
    const rtr = `${p.pre}-RTR`, sw = `${p.pre}-SW1`, nas = `${p.pre}-NAS`, gb = rng.int(24, 58);
    return {
      devs: [rtr, sw, nas],
      lines: [
        [rtr, 0, '%SEC_LOGIN-4-LOGIN_FAILED: Login failed [user: admin] [Source: 203.0.113.66] …', `a login fails on ${rtr}`], [rtr, 5, '%SEC_LOGIN-4-LOGIN_FAILED: Login failed [user: admin] [Source: 203.0.113.66] …', null],
        [rtr, rng.int(250, 380), '%SEC_LOGIN-5-LOGIN_SUCCESS: Login Success [user: admin] [Source: 203.0.113.66] …', `a login succeeds on ${rtr}`],
        [rtr, rng.int(420, 520), '%SYS-5-CONFIG_I: Configured from console by admin on vty0 (203.0.113.66)', `${rtr} is configured`],
        [nas, rng.int(560, 700), 'sshd[2211]: Accepted password for admin from 203.0.113.66 port 51514 ssh2', `a login succeeds on ${nas}`], [sw, rng.int(1500, 2400), link(14, 'up'), `port 14 of ${sw} comes up`],
      ],
      odd: ['Utilization of the internet link', '%', rng.int(2, 3), rng.int(6, 9), rng.int(58, 86)], quiet: ['temp', 'space', 'wifi', 'bc', 'err'], loud: ['copy', 'mem'],
      flows: [[`${nas} to 203.0.113.66`, 'internet link', `${gb} GB`, 'never seen before'], [`${nas} to the backup site`, 'backup site link', '310 GB', '290 to 320 GB'], ['Office PCs to many websites', 'internet link', '2 GB', '1 to 3 GB'], [`${rtr} to 203.0.113.53, DNS`, 'internet link', '4 MB', '3 to 5 MB']],
      talk: `${nas} to 203.0.113.66`, talkWhy: `${nas} sent ${gb} GB over the internet link, to an address that was never seen before. The transfer to the backup site is much bigger, but it is like that every night and uses another link.`,
      endWhy: `Failed logins from one external address, then one that succeeds, a changed configuration, a login on the storage server and a large transfer to the same address. Each log entry alone looks harmless. (Port 14 of ${sw} has nothing to do with it.)`,
    };
  },
  loop: (p, rng) => {
    const rtr = `${p.pre}-RTR`, sw1 = `${p.pre}-SW1`, sw2 = `${p.pre}-SW2`, a = rng.pick([5, 9, 13, 17]);
    return {
      devs: [sw1, sw2, rtr],
      lines: [
        [sw2, 0, link(a, 'up'), `ports ${a} and ${a + 1} of ${sw2} come up`], [sw2, 0, link(a + 1, 'up'), null],
        [sw1, rng.int(4, 12), `%SW_MATM-4-MACFLAP_NOTIF: Host 0242.1a00.1e05 in vlan 20 is flapping between port Gi0/3 and port Gi0/24`, `a MAC address flaps on ${sw1}`],
        [sw1, rng.int(110, 160), '%SYS-1-CPURISINGTHRESHOLD: Threshold: Total CPU Utilization(Total/Intr): 97%/61%, …', `${sw1} reports high CPU utilization`],
        [rtr, rng.int(180, 230), `%OSPF-5-ADJCHG: Process 1, Nbr ${p.net}.0.2 on GigabitEthernet0/1 from FULL to DOWN, …`, `${rtr} loses a neighbor`],
      ],
      odd: ['Broadcasts per second', '', 20, 60, rng.int(70, 120) * 100], quiet: ['temp', 'space', 'load', 'err'], loud: ['mem'],
      flows: [[`Cameras to the recorder`, 'in the building', '61 GB', '90 to 100 GB'], ['Office PCs to many websites', 'internet link', '1 GB', '1 to 3 GB'], [`${rtr} to 203.0.113.53, DNS`, 'internet link', '3 MB', '3 to 5 MB'], [`${p.pre}-NAS to the backup site`, 'backup site link', '180 GB', '290 to 320 GB']],
      talk: NONE, talkWhy: 'No row is bigger than usual. Broadcasts go to every device and circle inside the network. They are not a conversation between two addresses, so flow data does not show them.',
      endWhy: `Two ports of ${sw2} come up in the same second, then a MAC address flaps between two ports of ${sw1}, and the broadcasts multiply. The busy CPU and the lost neighbor are consequences. With spanning tree one of the two ports would have been blocked.`,
    };
  },
  line: (p, rng) => {
    const rtr = `${p.pre}-RTR`, sw = `${p.pre}-SW1`, nas = `${p.pre}-NAS`;
    return {
      devs: [rtr, sw, nas],
      lines: [
        [rtr, 0, link(0, 'down'), `the primary link of ${rtr} fails`], [rtr, 1, proto(0, 'down'), null], [nas, rng.int(300, 640), 'CRON[4120]: (root) CMD (/usr/local/bin/nightly-copy.sh)', `the nightly backup starts on ${nas}`],
        [sw, rng.int(1100, 1500), `%SNMP-3-AUTHFAIL: Authentication failure for SNMP req from host ${p.net}.1.77`, `${sw} rejects an SNMP query`], [rtr, rng.int(4200, 6000), link(0, 'up'), `the primary link of ${rtr} comes up`],
      ],
      odd: ['Utilization of the standby link, Gi0/1', '%', 0, rng.int(2, 4), rng.int(91, 99)], quiet: ['temp', 'space', 'wifi', 'bc', 'err'], loud: ['mem'],
      flows: [[`${nas} to 203.0.113.20, backup`, 'Gi0/1, standby link', '52 GB', '48 to 55 GB'], ['Cameras to the recorder', 'in the building', '94 GB', '90 to 100 GB'], ['Office PCs to many websites', 'Gi0/1, standby link', '1 GB', '1 to 3 GB'], [`${rtr} to 203.0.113.53, DNS`, 'Gi0/1, standby link', '4 MB', '3 to 5 MB']],
      talk: `${nas} to 203.0.113.20, backup`, talkWhy: 'The nightly backup is no bigger than usual. But last night it left through Gi0/1, the slow standby link, because the primary link was down.',
      endWhy: `The primary link on Gi0/0 goes down, minutes later the nightly backup starts as always, and the slow standby link has to carry it. Nobody did anything wrong, but nobody was notified either. (The SNMP query that ${sw} rejected is another matter.)`,
    };
  },
  duplex: (p, rng) => {
    const sw1 = `${p.pre}-SW1`, sw2 = `${p.pre}-SW2`, nas = `${p.pre}-NAS`, who = rng.pick(['k.virtanen', 'j.okafor', 's.haddad']), t = rng.int(70, 130);
    return {
      devs: [sw1, sw2, nas],
      lines: [
        [sw1, 0, `%SEC_LOGIN-5-LOGIN_SUCCESS: Login Success [user: ${who}] [Source: ${p.net}.1.15] …`, `${who} logs in to ${sw1}`], [sw1, t, link(24, 'down'), null], [sw1, t + 3, link(24, 'up'), null],
        [sw1, t + 20, `%SYS-5-CONFIG_I: Configured from console by ${who} on vty0 (${p.net}.1.15)`, `${sw1} is configured`],
        [sw2, t, link(24, 'down'), `port 24 of ${sw2} goes down`], [sw2, t + 3, link(24, 'up'), null], [sw2, t + 41, `%CDP-4-DUPLEX_MISMATCH: duplex mismatch discovered on GigabitEthernet0/24 (not full duplex), with ${sw1} …`, `${sw2} reports a duplex mismatch`],
        [nas, rng.int(900, 1500), 'CRON[4120]: (root) CMD (/usr/local/bin/nightly-copy.sh)', `the nightly backup starts on ${nas}`],
      ],
      odd: [`Damaged frames per hour, ${sw1}`, '', 0, 4, rng.int(31, 79) * 100], quiet: ['temp', 'space', 'wifi', 'bc', 'load', 'delay'], loud: ['mem'],
      flows: [[`Cameras to the recorder`, 'in the building', '93 GB', '90 to 100 GB'], ['Office PCs to many websites', 'internet link', '2 GB', '1 to 3 GB'], [`${nas} to the backup site`, 'backup site link', '298 GB', '290 to 320 GB'], [`${p.pre}-RTR to 203.0.113.53, DNS`, 'internet link', '4 MB', '3 to 5 MB']],
      talk: NONE, talkWhy: 'All rows are as usual. Damaged frames come from one link, no matter who uses it. The logs of the two switches explain them, not the flow data.',
      endWhy: `${who} logs in to ${sw1}, port 24 goes down and up again, the configuration is changed, and ${sw2} reports different duplex modes. Since then frames have been damaged on this link. (The nightly backup has nothing to do with it.)`,
    };
  },
  power: (p, rng) => {
    const sw1 = `${p.pre}-SW1`, sw2 = `${p.pre}-SW2`, dhcp = `${p.pre}-DHCP`, back = rng.int(420, 800), lo = rng.int(205, 215);
    return {
      devs: [sw1, sw2, dhcp],
      lines: [
        [sw1, 0, proto(23, 'down'), `port 23 of ${sw1} goes down`], [sw1, 1, link(23, 'down'), null], /* a switch reports the protocol first, a router the link */ [sw2, back, '%SYS-5-RESTART: System restarted --', `${sw2} restarts`], [sw1, back + 34, link(23, 'up'), `port 23 of ${sw1} comes up`],
        [dhcp, back + rng.int(70, 100), `dhcpd[812]: DHCPREQUEST for ${p.net}.20.31 from 02:42:1a:00:1f:11 via eth0`, 'a device requests its IP address'],
      ],
      odd: ['Devices that respond to a ping', '', lo, lo + 6, rng.int(140, 171)], low: true, quiet: ['temp', 'space', 'delay', 'load', 'err'], loud: ['mem', 'copy'],
      flows: [[`Cameras to the recorder`, 'in the building', '92 GB', '90 to 100 GB'], ['Office PCs to many websites', 'internet link', '2 GB', '1 to 3 GB'], [`${p.pre}-NAS to the backup site`, 'backup site link', '305 GB', '290 to 320 GB'], [`${p.pre}-RTR to 203.0.113.53, DNS`, 'internet link', '4 MB', '3 to 5 MB']],
      talk: NONE, talkWhy: 'All rows are as usual. Devices that are silent do not show up as a conversation.',
      endWhy: `Port 23 of ${sw1} loses its link partner. Minutes later ${sw2} boots, the port comes up again, and the devices behind it request their addresses. A switch that crashes would leave the same traces, but of these five stories only this one fits. (Many Cisco switches have no battery for their clock. After a power outage their log entries carry a date from 1993 until a time server responds.)`,
    };
  },
};

const hms = s => `${two(Math.floor(s / 3600) % 24)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
/** The first number in what was typed: "1,000", "40 percent" and "40%" are all fine. */
const number = s => Number(String(s).replace(/,(?=\d{3})/g, '').match(/\d+(\.\d+)?/)?.[0] ?? NaN);
const codeOf = text => (/^%/.test(text) ? text.split(':')[0] : null);
const degree = code => +code.match(/-(\d)-/)[1];

const logDesk = {
  id: 'log-desk', title: 'Three event logs of one night', on: ['syslog', 'siem', 'base', 'alert', 'flow', 'perf'], minutes: 10, exam: true,
  make(rng) {
    for (;;) {
      const p = rng.pick(HOUSES), night = rng.pick(Object.keys(NIGHTS)), n = NIGHTS[night](p, rng), start = rng.int(65, 200) * 60 + rng.int(3, 55);
      // one clock is wrong, so that by the times as written another event seems to be the first
      const [first] = n.lines, others = n.devs.filter(d => d !== first[0]);
      const lead = d => Math.min(...n.lines.filter(l => l[0] === d).map(l => l[1]));
      const bad = rng.pick(n.devs), gap = bad === first[0] ? Math.min(...others.map(lead)) : lead(bad);
      const off = (Math.floor(gap / 60) + rng.int(2, 6)) * (bad === first[0] ? 1 : -1);
      if (Math.abs(off) > 19) continue;
      const lines = n.lines.map(([dev, at, text, event]) => ({ dev, at: start + at, own: start + at + (dev === bad ? off * 60 : 0), text, event }));
      const naive = [...lines].sort((a, b) => a.own - b.own)[0];
      if (naive.dev === first[0]) continue;
      const pick = ([name, unit, lo, hi]) => ({ name, unit, lo, hi, now: rng.int(lo + 1, hi - 1) });
      const loud = pick(LOUD[rng.pick(n.loud)]), odd = { name: n.odd[0], unit: n.odd[1], lo: n.odd[2], hi: n.odd[3], now: n.odd[4] };
      const values = rng.shuffle([odd, loud, ...rng.some(n.quiet, 3).map(k => pick(QUIET[k]))]);
      const codes = [...new Set(lines.map(l => codeOf(l.text)).filter(Boolean))];
      const limit = rng.pick([3, 4]), asked = rng.pick(codes.filter(c => degree(c) > 0));
      const events = rng.shuffle(lines.filter(l => l.event).map(l => l.event));
      return {
        place: p.place, night, devs: n.devs, lines, bad, off, first: { event: first[3], dev: first[0], at: start }, naive: { dev: naive.dev, own: naive.own },
        values, odd, loud: loud.name, low: !!n.low, codes, limit, asked, events, flows: rng.shuffle(n.flows), talk: n.talk, talkWhy: n.talkWhy, endWhy: n.endWhy, jitter: rng.int(0, 1),
      };
    }
  },
  brief: d => [
    `06:00 at the ${d.place}. Something went wrong last night, and nobody was notified. You have the event logs of three devices, the values from the monitoring server and the flow data.`,
    'Determine what happened, in which order, and which alert should have woken someone.',
  ],
  shows: d => {
    const of = dev => d.lines.filter(l => l.dev === dev).sort((a, b) => a.own - b.own);
    const v = (x, n) => `${big(n)}${x.unit}`;
    return [
      { title: 'The event logs. Every device uses its own clock', body: d.devs.map(dev => ({ table: { title: dev, cols: ['Its clock', 'Log entry'], rows: of(dev).map(l => [hms(l.own), l.text]) } })) },
      { title: 'Clock check', body: [{ table: { cols: ['Device', 'What its clock showed at 06:00:00'], rows: d.devs.map((dev, i) => [dev, hms(6 * 3600 + (dev === d.bad ? d.off * 60 : i === 1 ? d.jitter : 0))]) } }] },
      { title: 'Metrics, 01:00 to 05:00', body: [{ table: { cols: ['', 'Metric', 'Usual at night', 'Worst value last night'], rows: d.values.map((x, i) => [String(i + 1), x.name, `${big(x.lo)} to ${v(x, x.hi)}`, v(x, x.now)]) } }] },
      { title: 'Flow data, 01:00 to 05:00', body: [{ table: { cols: ['', 'From and to', 'Through', 'Last night'], rows: d.flows.map((f, i) => ['ABCD'[i], f[0], f[1], `${f[2]} (usual: ${f[3]})`]) } }] },
    ];
  },
  form: d => [
    { key: 'clock', label: 'Which device has an incorrect clock?', pick: d.devs },
    { key: 'first', label: 'What happened first, after you correct the clock?', pick: d.events },
    { key: 'when', label: 'What was the correct time of that event?', type: 'text', hint: 'hh:mm' },
    { key: 'sev', label: `Which severity does \`${d.asked}\` have?`, pick: SEVERITY },
    { key: 'lost', label: `Starting tomorrow, the devices send only messages of severity ${d.limit} (${SEVERITY[d.limit]}) and more severe ones. Which of these messages would be missing?`, many: d.codes },
    { key: 'odd', label: 'Which metric shows unusual activity?', pick: d.values.map(x => x.name) },
    { key: 'talk', label: 'Which conversation in the flow data explains it?', pick: [...d.flows.map(f => f[0]), NONE] },
    { key: 'limit', label: `Set a threshold that raises an alert on a night like the last, but not on an ordinary one: ${d.low ? 'fewer' : 'more'} than …`, type: 'number', hint: 'a number' },
    { key: 'end', label: 'What happened?', pick: Object.values(ENDS) },
  ],
  key: d => {
    const at = hms(d.first.at), short = at.slice(0, 5), o = d.odd;
    const mid = d.low ? Math.round((o.now + o.lo) / 2) : o.now > 1000 ? 1000 : Math.round((o.hi + o.now) / 2);
    return {
      clock: d.bad, first: d.first.event, when: [short, at, short.replace(/^0/, ''), at.replace(/^0/, ''), short.replace(':', ''), short.replace(':', '.')],
      sev: SEVERITY[degree(d.asked)], lost: d.codes.filter(c => degree(c) > d.limit), odd: o.name, talk: d.talk,
      limit: { test: s => { const x = number(s); return d.low ? x > o.now && x <= o.lo : x >= o.hi && x < o.now; }, show: `for example ${big(mid)}` }, end: ENDS[d.night],
    };
  },
  why: d => {
    const mins = Math.abs(d.off), fast = d.off > 0, o = d.odd, own = d.lines[0].own, lost = d.codes.filter(c => degree(c) > d.limit);
    const loud = d.values.find(x => x.name === d.loud), u = n => `${big(n)}${o.unit}`;
    return {
      clock: `At 06:00 ${d.bad} showed ${hms(6 * 3600 + d.off * 60)}. It is ${mins} minutes ${fast ? 'fast' : 'slow'}, so ${mins} minutes have to be ${fast ? 'subtracted from' : 'added to'} each of its timestamps.`,
      first: `As written, the first log entry is ${hms(d.naive.own)} on ${d.naive.dev}. ${d.naive.dev === d.bad ? `But that clock is ${mins} minutes slow: the correct time is ${hms(d.naive.own + mins * 60)}.` : `But ${d.bad} is ${mins} minutes fast. Subtract that, and its first log entry comes before all others.`}`,
      when: d.bad === d.first.dev ? `${d.first.dev} wrote ${hms(own)}, and its clock is ${mins} minutes fast: ${hms(d.first.at)}.` : `${d.first.dev} wrote ${hms(own)}, and its clock is correct.`,
      sev: `The digit between the hyphens is ${degree(d.asked)}: ${SEVERITY[degree(d.asked)]}.`,
      lost: `Severity ${d.limit} and everything more severe means 0 to ${d.limit}. ${lost.length > 1 ? 'These messages have' : 'This message has'} a higher number. That counts as less severe, but often such a message explains the rest.`,
      odd: `The usual range is ${big(o.lo)} to ${u(o.hi)}, and last night it was ${u(o.now)} at worst. "${loud.name}" looks high at ${big(loud.now)}${loud.unit}, but it is like that every night.`,
      talk: d.talkWhy,
      limit: d.low ? `Every number above ${u(o.now)} and up to ${u(o.lo)} works: last night would have triggered the alert, an ordinary night would not. The middle leaves room on both sides.` : `Every number from ${u(o.hi)} to just below ${u(o.now)} works: last night would have triggered the alert, an ordinary night would not. Stay well above what is usual.`,
      end: d.endWhy,
    };
  },
};

export default [snmpPlan, logDesk];
