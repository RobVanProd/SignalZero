// The exam course follows the published objectives of CompTIA Network+ N10-009. The structure (25 objectives in five
// weighted domains) is CompTIA's; every title and point below is written in our own words, one point for each thing
// the objectives name. Unofficial: not affiliated with or endorsed by CompTIA.
//
// A point is the unit of evidence: the manual teaches it, questions ask it, and the record says whether you hold it.
// Lists in the objectives are "not exhaustive"; points marked `extra` are things we added because the listed ones
// cannot be understood without them.

export const EXAM = {
  code: 'N10-009', name: 'CompTIA Network+', questions: 90, minutes: 90, pass: 720, scale: [100, 900],
  source: 'Exam objectives, document version 6.0', checked: '2026-12-25',
};

export const DOMAINS = [
  { id: 1, title: 'Networking concepts', weight: 23 },
  { id: 2, title: 'Network implementation', weight: 20 },
  { id: 3, title: 'Network operations', weight: 19 },
  { id: 4, title: 'Network security', weight: 14 },
  { id: 5, title: 'Network troubleshooting', weight: 24 },
];

// [id, title, verb, points]. verb 'do' = the objective starts with "given a scenario": it needs hands-on practice.
const T = [
  ['1.1', 'The seven OSI layers', 'explain', {
    l1: 'Physical: bits as signals on copper, fiber or radio', l2: 'Data link: frames and MAC addresses inside one network', l3: 'Network: IP addresses and routing between networks',
    l4: 'Transport: ports, segments, reliable or quick delivery', l5: 'Session: opening, keeping and closing a conversation', l6: 'Presentation: format, encryption and compression', l7: 'Application: the protocols programs speak',
    encap: 'Encapsulation: what each layer adds, and what the unit is called*' }],
  ['1.2', 'Appliances, applications and functions', 'compare', {
    router: 'Router', switch: 'Switch, layer 2 and layer 3', firewall: 'Firewall', ids: 'Intrusion detection and intrusion prevention', lb: 'Load balancer', proxy: 'Proxy, forward and reverse',
    nas: 'Network-attached storage', san: 'Storage area network', ap: 'Wireless access point', wlc: 'Wireless controller', virtual: 'Physical or virtual appliance', cdn: 'Content delivery network',
    vpn: 'Virtual private network', qos: 'Quality of service', ttl: 'Time to live' }],
  ['1.3', 'Cloud concepts and connectivity', 'summarize', {
    nfv: 'Network functions virtualization', vpc: 'Virtual private cloud', nsg: 'Network security groups', nsl: 'Network security lists', igw: 'Internet gateway', natgw: 'NAT gateway',
    vpn: 'Reaching the cloud over a VPN', direct: 'Reaching the cloud over a private line (Direct Connect)', public: 'Public cloud', private: 'Private cloud', hybrid: 'Hybrid cloud',
    saas: 'Software as a service', iaas: 'Infrastructure as a service', paas: 'Platform as a service', scale: 'Scalability', elastic: 'Elasticity', tenant: 'Multitenancy' }],
  ['1.4', 'Ports, protocols and traffic types', 'explain', {
    ftp: 'FTP, 20 and 21', sftp: 'SFTP, 22', ssh: 'SSH, 22', telnet: 'Telnet, 23', smtp: 'SMTP, 25', dns: 'DNS, 53', dhcp: 'DHCP, 67 and 68', tftp: 'TFTP, 69', http: 'HTTP, 80', ntp: 'NTP, 123',
    snmp: 'SNMP, 161 and 162', ldap: 'LDAP, 389', https: 'HTTPS, 443', smb: 'SMB, 445', syslog: 'Syslog, 514', smtps: 'SMTPS, 587', ldaps: 'LDAPS, 636', sql: 'Microsoft SQL Server, 1433',
    rdp: 'RDP, 3389', sip: 'SIP, 5060 and 5061', icmp: 'ICMP', tcp: 'TCP', udp: 'UDP', gre: 'GRE tunnels', ah: 'IPsec authentication header (AH)', esp: 'IPsec encapsulating security payload (ESP)', ike: 'IKE, the key exchange of IPsec',
    unicast: 'Unicast: one to one', multicast: 'Multicast: one to a group', anycast: 'Anycast: one to the nearest', broadcast: 'Broadcast: one to all in the network' }],
  ['1.5', 'Cables, radio, transceivers and connectors', 'compare', {
    wifi: '802.11 standards', cell: 'Cellular', sat: 'Satellite', eth: '802.3 standards', fiber: 'Single-mode and multimode fiber', dac: 'Direct attach copper and twinaxial cable', coax: 'Coaxial cable',
    speed: 'Which cable carries which speed, how far', plenum: 'Plenum and non-plenum cable', xproto: 'Transceivers for Ethernet and for Fibre Channel', sfp: 'SFP family', qsfp: 'QSFP family',
    sc: 'SC connector', lc: 'LC connector', st: 'ST connector', mpo: 'MPO connector', rj11: 'RJ11', rj45: 'RJ45', ftype: 'F-type connector', bnc: 'BNC connector' }],
  ['1.6', 'Topologies and architectures', 'compare', {
    mesh: 'Mesh, full and partial', hybrid: 'Hybrid topology', star: 'Star, hub and spoke', spine: 'Spine and leaf', p2p: 'Point to point', tier3: 'Three tiers: core, distribution, access',
    collapsed: 'Collapsed core', flows: 'North-south and east-west traffic' }],
  ['1.7', 'IPv4 addressing', 'do', {
    pubpriv: 'Public and private addresses', apipa: 'APIPA, 169.254.0.0/16', rfc1918: 'The three RFC 1918 ranges', loop: 'Loopback, 127.0.0.0/8', subnet: 'Subnetting: network, broadcast, host range',
    vlsm: 'Subnets of different sizes (VLSM)', cidr: 'CIDR notation and summaries', abc: 'Classes A, B and C', d: 'Class D, multicast', e: 'Class E, reserved' }],
  ['1.8', 'Modern networks', 'summarize', {
    sdn: 'Software-defined networking', app: 'SD-WAN: application aware', ztp: 'Zero-touch provisioning', transport: 'SD-WAN: transport agnostic, any line will do', policy: 'Central policy management',
    vxlan: 'VXLAN: layer 2 inside layer 3', dci: 'Joining data centers (DCI)', zta: 'Zero trust: policy-based authentication', authz: 'Zero trust: authorization', least: 'Zero trust: least privilege',
    sase: 'SASE and SSE', iac: 'Infrastructure as code', playbook: 'Playbooks, templates and reusable tasks', drift: 'Configuration drift and compliance', upgrade: 'Automated upgrades', inventory: 'Dynamic inventories',
    vcs: 'Version control', repo: 'A central repository', conflict: 'Finding conflicts', branch: 'Branching', v6: 'IPv6 against address exhaustion', tunnel: 'Tunneling IPv6', dual: 'Dual stack', nat64: 'NAT64' }],
  ['2.1', 'Routing', 'explain', {
    static: 'Static routes', bgp: 'BGP', eigrp: 'EIGRP', ospf: 'OSPF', ad: 'Administrative distance', prefix: 'The longest prefix wins', metric: 'Metric', nat: 'NAT', pat: 'PAT',
    fhrp: 'First hop redundancy', vip: 'Virtual IP', subif: 'Subinterfaces' }],
  ['2.2', 'Switching', 'do', {
    db: 'VLANs and the VLAN database', svi: 'Switch virtual interface', native: 'Native VLAN', voice: 'Voice VLAN', dot1q: '802.1Q tagging', lag: 'Link aggregation', speed: 'Speed', duplex: 'Duplex',
    stp: 'Spanning tree', mtu: 'MTU', jumbo: 'Jumbo frames' }],
  ['2.3', 'Wireless', 'do', {
    width: 'Channel width', overlap: 'Non-overlapping channels', reg: 'Regulation and 802.11h', g24: 'The 2.4 GHz band', g5: 'The 5 GHz band', g6: 'The 6 GHz band', steer: 'Band steering',
    bssid: 'SSID and BSSID', essid: 'ESSID', mesh: 'Mesh networks', adhoc: 'Ad hoc networks', p2p: 'Point-to-point links', infra: 'Infrastructure mode', wpa2: 'WPA2', wpa3: 'WPA3',
    guest: 'Guest networks', portal: 'Captive portals', psk: 'Pre-shared key or Enterprise', antenna: 'Omnidirectional and directional antennas', aptype: 'Autonomous and lightweight access points' }],
  ['2.4', 'Physical installation', 'explain', {
    idf: 'IDF, the closet on the floor', mdf: 'MDF, where everything meets', rack: 'Rack size', air: 'Port-side exhaust and intake', patch: 'Patch panel', fdp: 'Fiber distribution panel', lock: 'Lockable equipment',
    ups: 'UPS', pdu: 'PDU', load: 'Power load', volt: 'Voltage', humid: 'Humidity', fire: 'Fire suppression', temp: 'Temperature' }],
  ['3.1', 'Processes and procedures', 'explain', {
    physlog: 'Physical and logical diagrams', rackd: 'Rack diagrams', cablemap: 'Cable maps', layers: 'Network diagrams for layers 1, 2 and 3', hw: 'Hardware inventory', sw: 'Software inventory', lic: 'Licensing', warranty: 'Warranty and support',
    ipam: 'IP address management', sla: 'Service-level agreement', survey: 'Wireless survey and heat map', eol: 'End of life (EOL)', eos: 'End of support (EOS)', patch: 'Patches and bug fixes', os: 'Operating system updates', fw: 'Firmware',
    decom: 'Decommissioning', change: 'Change management and service requests', prod: 'Production configuration', backup: 'Backup configuration', golden: 'Baseline or golden configuration' }],
  ['3.2', 'Monitoring', 'do', {
    snmp: 'SNMP polling', trap: 'SNMP traps', mib: 'The MIB', ver: 'SNMP v2c and v3', comm: 'Community strings', auth: 'SNMP authentication', flow: 'Flow data', pcap: 'Packet capture', base: 'Baseline metrics', alert: 'Anomaly alerts',
    syslog: 'Syslog collector', siem: 'SIEM', api: 'API integration', mirror: 'Port mirroring', disc: 'Network discovery, ad hoc and scheduled', traffic: 'Traffic analysis', perf: 'Performance monitoring',
    avail: 'Availability monitoring', cfgmon: 'Configuration monitoring' }],
  ['3.3', 'Disaster recovery', 'explain', {
    rpo: 'Recovery point objective', rto: 'Recovery time objective', mttr: 'Mean time to repair', mtbf: 'Mean time between failures', cold: 'Cold site', warm: 'Warm site', hot: 'Hot site',
    aa: 'Active-active', ap: 'Active-passive', tabletop: 'Tabletop exercise', valid: 'Validation test' }],
  ['3.4', 'DHCP, DNS and time', 'do', {
    reserve: 'DHCP reservations', scope: 'DHCP scope', lease: 'Lease time', opts: 'DHCP options', relay: 'DHCP relay, IP helper', excl: 'Exclusions', slaac: 'SLAAC', dnssec: 'DNSSEC', doh: 'DNS over HTTPS and over TLS',
    a: 'A record', aaaa: 'AAAA record', cname: 'CNAME record', mx: 'MX record', txt: 'TXT record', ns: 'NS record', ptr: 'PTR record', fwd: 'Forward zone', rev: 'Reverse zone',
    auth: 'Authoritative and non-authoritative answers', prim: 'Primary and secondary servers', recur: 'Recursive lookup', hosts: 'The hosts file', ntp: 'NTP', ptp: 'PTP', nts: 'NTS' }],
  ['3.5', 'Access and management', 'compare', {
    s2s: 'Site-to-site VPN', c2s: 'Client-to-site VPN', clientless: 'Clientless VPN', split: 'Split tunnel and full tunnel', ssh: 'SSH', gui: 'Graphical interface', api: 'API', console: 'Console port',
    jump: 'Jump box, also called jump host', oob: 'In-band and out-of-band management' }],
  ['4.1', 'Security concepts', 'explain', {
    transit: 'Encryption of data in transit', rest: 'Encryption of data at rest', pki: 'Certificates and PKI', selfsig: 'Self-signed certificates', mfa: 'Multifactor authentication', sso: 'Single sign-on', radius: 'RADIUS',
    ldap: 'LDAP as a directory', saml: 'SAML', tacacs: 'TACACS+', timeauth: 'Time-based authentication', least: 'Authorization: least privilege', rbac: 'Authorization: role-based access control', geo: 'Geofencing', camera: 'Cameras', locks: 'Locks',
    pot: 'Deception: honeypot', net: 'Deception: honeynet', risk: 'Risk', vuln: 'Vulnerability', exploit: 'Exploit', threat: 'Threat', cia: 'Confidentiality, integrity, availability', local: 'Data locality', pci: 'PCI DSS', gdpr: 'GDPR',
    iot: 'Segmenting IoT and industrial IoT', ot: 'Segmenting SCADA, ICS and OT', guest: 'Segmenting guests', byod: 'Bring your own device' }],
  ['4.2', 'Attacks', 'summarize', {
    dos: 'Denial of service, one source or many', hop: 'VLAN hopping', flood: 'MAC flooding', arpp: 'ARP poisoning', arps: 'ARP spoofing', dnsp: 'DNS poisoning', dnss: 'DNS spoofing', rdhcp: 'Rogue DHCP server',
    rap: 'Rogue access point', twin: 'Evil twin', onpath: 'On-path attack', phish: 'Social engineering: phishing', dump: 'Social engineering: dumpster diving', surf: 'Social engineering: shoulder surfing', tail: 'Social engineering: tailgating', malware: 'Malware' }],
  ['4.3', 'Defenses', 'do', {
    unused: 'Hardening: switching off unused ports and services', defaults: 'Hardening: changing default passwords', portsec: 'Network access control: port security', dot1x: 'Network access control: 802.1X', macf: 'Network access control: MAC filtering', keys: 'Key management', acl: 'Access control lists', url: 'URL filtering',
    content: 'Content filtering', trust: 'Trusted and untrusted zones', screened: 'Screened subnet' }],
  ['5.1', 'The troubleshooting method', 'explain', {
    gather: 'Identify the problem: gather information', users: 'Question users', symptoms: 'Identify symptoms', changed: 'Ask what changed', dup: 'Duplicate the problem', multi: 'Take several problems one at a time',
    obvious: 'Establish a theory: question the obvious', approach: 'Top to bottom or bottom to top', divide: 'Divide and conquer', test: 'Test the theory: confirmed', retest: 'Test the theory: not confirmed',
    plan: 'Plan the action and its effects', impl: 'Implement or escalate', verify: 'Verify everything, prevent a repeat', doc: 'Document' }],
  ['5.2', 'Cable and interface problems', 'do', {
    mode: 'Single-mode where multimode belongs', cat: 'The wrong category of cable', shield: 'Shielded or unshielded', xtalk: 'Crosstalk', emi: 'Interference', atten: 'Attenuation', term: 'Bad termination', txrx: 'Transmit and receive swapped',
    crc: 'CRC errors', runt: 'Runts', giant: 'Giants', drop: 'Drops', err: 'Port error-disabled', admin: 'Port administratively down', susp: 'Port suspended', budget: 'PoE power budget exceeded', poestd: 'The wrong PoE standard',
    xmis: 'Transceiver mismatch', xsig: 'Transceiver signal strength' }],
  ['5.3', 'Service problems', 'do', {
    loop: 'Network loops', root: 'Root bridge in the wrong place', roles: 'Port roles', states: 'Port states', vlan: 'Port in the wrong VLAN', acl: 'An ACL that blocks too much', table: 'Reading a routing table', defroute: 'Missing default route',
    pool: 'Address pool exhausted', gw: 'Wrong default gateway', dupip: 'Duplicate address', wrongip: 'Wrong address', mask: 'Wrong subnet mask' }],
  ['5.4', 'Performance problems', 'do', {
    cong: 'Congestion and contention', bottle: 'Bottlenecks', thru: 'Bandwidth and throughput', lat: 'Latency', loss: 'Packet loss', jitter: 'Jitter', chan: 'Overlapping channels', wint: 'Wireless interference',
    wsig: 'Weak wireless signal', cover: 'Too little coverage', disas: 'Clients that keep dropping off', roam: 'Roaming problems' }],
  ['5.5', 'Tools and commands', 'do', {
    analyzer: 'Protocol analyzer', ping: 'ping', trace: 'traceroute, tracert', nslookup: 'nslookup', tcpdump: 'tcpdump', dig: 'dig', netstat: 'netstat', ipcfg: 'ip, ifconfig, ipconfig', arp: 'arp', nmap: 'Nmap',
    lldp: 'LLDP and CDP', speed: 'Speed tester', toner: 'Toner and probe', tester: 'Cable tester', tap: 'Tap', wifi: 'Wi-Fi analyzer', vfl: 'Visual fault locator', shmac: 'show mac address-table (exam: show mac-address-table)', shroute: 'show ip route (exam: show route)',
    shint: 'show interfaces (exam: show interface)', shrun: 'show running-config (exam: show config)', sharp: 'show arp', shvlan: 'show vlan', shpower: 'show power inline (exam: show power)' }],
];

/** @type {{id:string, domain:number, title:string, verb:string, hands:boolean, points:{id:string, text:string, extra:boolean}[]}[]} */
export const SYLLABUS = T.map(([id, title, verb, pts]) => ({
  id, domain: Number(id[0]), title, verb, hands: verb === 'do',
  points: Object.entries(pts).map(([k, t]) => ({ id: `${id}.${k}`, text: t.replace(/\*$/, ''), extra: t.endsWith('*') })),
}));

export const objective = id => SYLLABUS.find(o => o.id === id);
export const POINTS = new Map(SYLLABUS.flatMap(o => o.points.map(p => [p.id, { ...p, objective: o.id }])));
export const ofDomain = d => SYLLABUS.filter(o => o.domain === d);
/** '1.4.dns' -> '1.4' */
export const objectiveOf = pointId => pointId.split('.').slice(0, 2).join('.');
