// Facts with one home: the manual's tables, the drills and the checks all read them from here.

/**
 * The twenty services the objectives name. l4: what they run on. `name` as the exam writes it, `long` spelled out,
 * `does` in plain words, beginning with a verb so that "it ..." fits in front, `twin` the encrypted (or the plain) counterpart.
 */
export const PORTS = [
  { id: 'ftp', name: 'FTP', long: 'File Transfer Protocol', ports: [20, 21], l4: 'TCP', does: 'transfers files; 21 carries the commands, 20 the files in active mode', twin: 'sftp', group: 'Files' },
  { id: 'sftp', name: 'SFTP', long: 'Secure File Transfer Protocol', ports: [22], l4: 'TCP', does: 'transfers files inside an SSH connection', twin: 'ftp', group: 'Files' },
  { id: 'tftp', name: 'TFTP', long: 'Trivial File Transfer Protocol', ports: [69], l4: 'UDP', does: 'transfers files with no login at all: firmware, phone settings, network boot', group: 'Files' },
  { id: 'smb', name: 'SMB', long: 'Server Message Block', ports: [445], l4: 'TCP', does: 'gives access to Windows file shares and printers', group: 'Files' },
  { id: 'ssh', name: 'SSH', long: 'Secure Shell', ports: [22], l4: 'TCP', does: 'opens an encrypted command line on another machine', twin: 'telnet', group: 'Remote access' },
  { id: 'telnet', name: 'Telnet', long: 'Telnet', ports: [23], l4: 'TCP', does: 'opens a command line without encryption: anyone on the path can read the password', twin: 'ssh', group: 'Remote access' },
  { id: 'rdp', name: 'RDP', long: 'Remote Desktop Protocol', ports: [3389], l4: 'TCP', does: 'gives remote access to the desktop of a Windows computer', group: 'Remote access' },
  { id: 'smtp', name: 'SMTP', long: 'Simple Mail Transfer Protocol', ports: [25], l4: 'TCP', does: 'sends mail from one mail server to the next', twin: 'smtps', group: 'Mail and web' },
  { id: 'smtps', name: 'SMTPS', long: 'Simple Mail Transfer Protocol Secure', ports: [587], l4: 'TCP', does: 'carries mail from an email client to the mail server, encrypted', twin: 'smtp', group: 'Mail and web' },
  { id: 'http', name: 'HTTP', long: 'Hypertext Transfer Protocol', ports: [80], l4: 'TCP', does: 'delivers web pages, readable by anyone on the path', twin: 'https', group: 'Mail and web' },
  { id: 'https', name: 'HTTPS', long: 'Hypertext Transfer Protocol Secure', ports: [443], l4: 'TCP', does: 'delivers web pages, encrypted with TLS', twin: 'http', group: 'Mail and web' },
  { id: 'dns', name: 'DNS', long: 'Domain Name System', ports: [53], l4: 'UDP and TCP', does: 'resolves names to IP addresses; TCP for large responses and zone transfers', group: 'Names, addresses, time' },
  { id: 'dhcp', name: 'DHCP', long: 'Dynamic Host Configuration Protocol', ports: [67, 68], l4: 'UDP', does: 'assigns IP addresses; the server listens on 67, the client on 68', group: 'Names, addresses, time' },
  { id: 'ntp', name: 'NTP', long: 'Network Time Protocol', ports: [123], l4: 'UDP', does: 'synchronizes the clocks of all devices', group: 'Names, addresses, time' },
  { id: 'snmp', name: 'SNMP', long: 'Simple Network Management Protocol', ports: [161, 162], l4: 'UDP', does: 'lets a monitoring server query devices on 161; devices send alerts (traps) to 162', group: 'Monitoring' },
  { id: 'syslog', name: 'Syslog', long: 'Syslog', ports: [514], l4: 'UDP', does: 'sends log messages from every device to a central server', group: 'Monitoring' },
  { id: 'ldap', name: 'LDAP', long: 'Lightweight Directory Access Protocol', ports: [389], l4: 'TCP', does: 'queries a directory, the central list of users and groups', twin: 'ldaps', group: 'Directory and data' },
  { id: 'ldaps', name: 'LDAPS', long: 'Lightweight Directory Access Protocol over SSL', ports: [636], l4: 'TCP', does: 'queries a directory, encrypted with TLS', twin: 'ldap', group: 'Directory and data' },
  { id: 'sql', name: 'SQL Server', long: 'Structured Query Language Server', ports: [1433], l4: 'TCP', does: 'accepts queries for the Microsoft SQL Server database', group: 'Directory and data' },
  { id: 'sip', name: 'SIP', long: 'Session Initiation Protocol', ports: [5060, 5061], l4: 'UDP or TCP', does: 'sets up and ends phone calls over the network (VoIP); 5061 is the encrypted one', group: 'Voice' },
];
export const portOf = id => PORTS.find(p => p.id === id);
export const portText = p => p.ports.join('/');

/** IP protocol numbers of what travels without a port. */
export const IP_PROTOCOLS = [
  { id: 'icmp', name: 'ICMP', number: 1 }, { id: 'tcp', name: 'TCP', number: 6 }, { id: 'udp', name: 'UDP', number: 17 },
  { id: 'gre', name: 'GRE', number: 47 }, { id: 'esp', name: 'ESP', number: 50 }, { id: 'ah', name: 'AH', number: 51 },
];

// ------------------------------------------------------------------ tables several objectives need
/** 802.11 standards. rate = the highest theoretical rate, which nobody measures in a real building. */
export const WIFI = [
  { std: '802.11b', wifi: '', year: 1999, bands: '2.4 GHz', rate: '11 Mbps', width: '22 MHz', news: 'the first widely used standard' },
  { std: '802.11a', wifi: '', year: 1999, bands: '5 GHz', rate: '54 Mbps', width: '20 MHz', news: 'a second band, with room for more channels' },
  { std: '802.11g', wifi: '', year: 2003, bands: '2.4 GHz', rate: '54 Mbps', width: '20 MHz', news: 'the speed of 802.11a in the band of 802.11b' },
  { std: '802.11n', wifi: 'Wi-Fi 4', year: 2009, bands: '2.4 and 5 GHz', rate: '600 Mbps', width: 'up to 40 MHz', news: 'MIMO: several antennas send several streams' },
  { std: '802.11ac', wifi: 'Wi-Fi 5', year: 2013, bands: '5 GHz', rate: '6.9 Gbps', width: 'up to 160 MHz', news: 'MU-MIMO: streams to several clients at once' },
  { std: '802.11ax', wifi: 'Wi-Fi 6 and 6E', year: 2021, bands: '2.4 and 5 GHz; 6E adds 6 GHz', rate: '9.6 Gbps', width: 'up to 160 MHz', news: 'OFDMA: one transmission shared by many clients' },
];

/** Twisted-pair categories. */
export const COPPER = [
  { cat: 'Cat 5', mhz: 100, speed: '100 Mbps', dist: '100 m', note: 'no longer installed' },
  { cat: 'Cat 5e', mhz: 100, speed: '1 Gbps', dist: '100 m', note: 'the minimum for new installations' },
  { cat: 'Cat 6', mhz: 250, speed: '10 Gbps', dist: '55 m', note: '1 Gbps over the full 100 m' },
  { cat: 'Cat 6a', mhz: 500, speed: '10 Gbps', dist: '100 m', note: 'thicker; also for access points and high-power PoE' },
  { cat: 'Cat 7', mhz: 600, speed: '10 Gbps', dist: '100 m', note: 'always shielded, rare in North America' },
  { cat: 'Cat 8', mhz: 2000, speed: '25 or 40 Gbps', dist: '30 m', note: 'always shielded, inside data centers' },
];

/** 802.3 names worth knowing. media: copper | mmf (multimode) | smf (single-mode) */
export const ETHERNET = [
  { name: '100BASE-TX', speed: '100 Mbps', media: 'copper', cable: 'Cat 5', dist: '100 m' },
  { name: '1000BASE-T', speed: '1 Gbps', media: 'copper', cable: 'Cat 5e', dist: '100 m' },
  { name: '1000BASE-SX', speed: '1 Gbps', media: 'mmf', cable: 'multimode fiber, 850 nm', dist: '550 m' },
  { name: '1000BASE-LX', speed: '1 Gbps', media: 'smf', cable: 'single-mode fiber, 1310 nm', dist: '5 km' },
  { name: '10GBASE-T', speed: '10 Gbps', media: 'copper', cable: 'Cat 6a (Cat 6 up to 55 m)', dist: '100 m' },
  { name: '10GBASE-SR', speed: '10 Gbps', media: 'mmf', cable: 'multimode fiber, 850 nm', dist: '300 m on OM3, 400 m on OM4' },
  { name: '10GBASE-LR', speed: '10 Gbps', media: 'smf', cable: 'single-mode fiber, 1310 nm', dist: '10 km' },
  { name: '40GBASE-T', speed: '40 Gbps', media: 'copper', cable: 'Cat 8', dist: '30 m' },
];

/** Power over Ethernet. port = what the switch port gives, device = what is left at the far end of 100 m. */
export const POE = [
  { std: '802.3af', name: 'PoE', type: 1, port: 15.4, device: 12.95, pairs: 2, for: 'desk phones, simple cameras and access points' },
  { std: '802.3at', name: 'PoE+', type: 2, port: 30, device: 25.5, pairs: 2, for: 'cameras that pan and tilt, most access points' },
  { std: '802.3bt', name: 'PoE++', type: 3, port: 60, device: 51, pairs: 4, for: 'fast access points, video phones' },
  { std: '802.3bt', name: 'PoE++', type: 4, port: 90, device: 71.3, pairs: 4, for: 'screens, laptops, lights' },
];

/** Administrative distance on Cisco routers: lower is believed first. */
export const DISTANCE = [
  { src: 'directly connected', ad: 0 }, { src: 'static route', ad: 1 }, { src: 'external BGP', ad: 20 }, { src: 'EIGRP', ad: 90 }, { src: 'OSPF', ad: 110 },
  { src: 'IS-IS', ad: 115 }, { src: 'RIP', ad: 120 }, { src: 'external EIGRP', ad: 170 }, { src: 'internal BGP', ad: 200 },
];

/** The old address classes, by the first octet of the address. */
export const CLASSES = [
  { id: 'A', from: 1, to: 126, prefix: 8, note: 'very large networks' }, { id: 'B', from: 128, to: 191, prefix: 16, note: 'large networks' }, { id: 'C', from: 192, to: 223, prefix: 24, note: 'small networks' },
  { id: 'D', from: 224, to: 239, prefix: null, note: 'multicast' }, { id: 'E', from: 240, to: 255, prefix: null, note: 'reserved for experimental use' },
];

/** Channels. In 2.4 GHz only 1, 6 and 11 do not touch each other. dfs: the access point must listen for radar first. */
export const CHANNELS = {
  g24: { all: '1 to 11 in the United States', clear: [1, 6, 11] },
  g5: [{ name: 'UNII-1', ch: [36, 40, 44, 48], dfs: false }, { name: 'UNII-2A', ch: [52, 56, 60, 64], dfs: true }, { name: 'UNII-2C', ch: [100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144], dfs: true }, { name: 'UNII-3', ch: [149, 153, 157, 161, 165], dfs: false }],
  g6: { span: '1200 MHz in the United States', n20: 59, n80: 14, n160: 7 },
};

/** What a phone call tolerates. */
export const VOICE = { latency: 150, jitter: 30, loss: 1 }; // ms one way, ms, percent
