// The exam course follows the published objectives of CompTIA Network+ N10-009. The structure (25 objectives in five
// weighted domains) is CompTIA's; every title below is in our own words, and there is one point for each thing the
// objectives name, called by the term the exam uses for it. Unofficial: not affiliated with or endorsed by CompTIA.
//
// A point is the unit of evidence: the manual teaches it, questions ask it, and the record says whether you hold it.
// Lists in the objectives are "not exhaustive"; points marked `extra` are things we added because the listed ones
// cannot be understood without them.

export const EXAM = {
  code: 'N10-009', name: 'CompTIA Network+', questions: 90, minutes: 90, pass: 720, scale: [100, 900],
  source: 'Exam objectives, document version 6.0', checked: '2026-12-25',
  retires: '2027', next: 'N10-010', // CompTIA's own estimate, and its published draft: docs/EXAM_COURSE.md, "When the exam changes"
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
    l4: 'Transport: ports, segments, reliable or fast delivery', l5: 'Session: opening, maintaining and closing a conversation', l6: 'Presentation: format, encryption and compression', l7: 'Application: the protocols that programs speak',
    encap: 'Encapsulation: what each layer adds, and what the unit is called*' }],
  ['1.2', 'Appliances, applications and functions', 'compare', {
    router: 'Router', switch: 'Switch, layer 2 and layer 3', firewall: 'Firewall', ids: 'Intrusion detection and prevention (IDS/IPS)', lb: 'Load balancer', proxy: 'Proxy, forward and reverse',
    nas: 'Network-attached storage (NAS)', san: 'Storage area network (SAN)', ap: 'Wireless access point (AP)', wlc: 'Wireless controller', virtual: 'Physical and virtual appliances', cdn: 'Content delivery network (CDN)',
    vpn: 'Virtual private network (VPN)', qos: 'Quality of service (QoS)', ttl: 'Time to live (TTL)' }],
  ['1.3', 'Cloud concepts and connectivity', 'summarize', {
    nfv: 'Network functions virtualization (NFV)', vpc: 'Virtual private cloud (VPC)', nsg: 'Network security groups', nsl: 'Network security lists', igw: 'Internet gateway', natgw: 'NAT gateway',
    vpn: 'Connecting to the cloud: VPN', direct: 'Connecting to the cloud: dedicated line (Direct Connect)', public: 'Public cloud', private: 'Private cloud', hybrid: 'Hybrid cloud',
    saas: 'Software as a service (SaaS)', iaas: 'Infrastructure as a service (IaaS)', paas: 'Platform as a service (PaaS)', scale: 'Scalability', elastic: 'Elasticity', tenant: 'Multitenancy' }],
  ['1.4', 'Ports, protocols and traffic types', 'explain', {
    ftp: 'FTP, 20 and 21', sftp: 'SFTP, 22', ssh: 'SSH, 22', telnet: 'Telnet, 23', smtp: 'SMTP, 25', dns: 'DNS, 53', dhcp: 'DHCP, 67 and 68', tftp: 'TFTP, 69', http: 'HTTP, 80', ntp: 'NTP, 123',
    snmp: 'SNMP, 161 and 162', ldap: 'LDAP, 389', https: 'HTTPS, 443', smb: 'SMB, 445', syslog: 'Syslog, 514', smtps: 'SMTPS, 587', ldaps: 'LDAPS, 636', sql: 'Microsoft SQL Server, 1433',
    rdp: 'RDP, 3389', sip: 'SIP, 5060 and 5061', icmp: 'ICMP', tcp: 'TCP', udp: 'UDP', gre: 'GRE tunnels', ah: 'IPsec: Authentication Header (AH)', esp: 'IPsec: Encapsulating Security Payload (ESP)', ike: 'IPsec: Internet Key Exchange (IKE)',
    unicast: 'Unicast: one to one', multicast: 'Multicast: one to a group', anycast: 'Anycast: one to the nearest', broadcast: 'Broadcast: one to all on the network' }],
  ['1.5', 'Cables, wireless, transceivers and connectors', 'compare', {
    wifi: '802.11 standards', cell: 'Cellular', sat: 'Satellite', eth: '802.3 standards', fiber: 'Single-mode and multimode fiber', dac: 'Direct attach copper (DAC) and twinaxial cable', coax: 'Coaxial cable',
    speed: 'Cable speeds and distances', plenum: 'Plenum and non-plenum cable', xproto: 'Transceiver protocols: Ethernet and Fibre Channel', sfp: 'SFP form factors', qsfp: 'QSFP form factors',
    sc: 'SC connector', lc: 'LC connector', st: 'ST connector', mpo: 'MPO connector', rj11: 'RJ11', rj45: 'RJ45', ftype: 'F-type connector', bnc: 'BNC connector' }],
  ['1.6', 'Topologies and architectures', 'compare', {
    mesh: 'Mesh, full and partial', hybrid: 'Hybrid topology', star: 'Star, hub and spoke', spine: 'Spine and leaf', p2p: 'Point to point', tier3: 'Three-tier: core, distribution and access',
    collapsed: 'Collapsed core', flows: 'North-south and east-west traffic' }],
  ['1.7', 'IPv4 addressing', 'do', {
    pubpriv: 'Public and private addresses', apipa: 'APIPA, 169.254.0.0/16', rfc1918: 'The three RFC 1918 ranges', loop: 'Loopback, 127.0.0.0/8', subnet: 'Subnetting: network, broadcast, host range',
    vlsm: 'Variable-length subnet masks (VLSM)', cidr: 'CIDR notation and route summarization', abc: 'Classes A, B and C', d: 'Class D, multicast', e: 'Class E, reserved' }],
  ['1.8', 'Modern networks', 'summarize', {
    sdn: 'Software-defined networking (SDN)', app: 'SD-WAN: application-aware', ztp: 'Zero-touch provisioning (ZTP)', transport: 'SD-WAN: transport-agnostic, any link will do', policy: 'Central policy management',
    vxlan: 'VXLAN: layer 2 encapsulated in layer 3', dci: 'Data center interconnect (DCI)', zta: 'Zero trust: policy-based authentication', authz: 'Zero trust: authorization', least: 'Zero trust: least privilege',
    sase: 'SASE and SSE', iac: 'Infrastructure as code (IaC)', playbook: 'Playbooks, templates and reusable tasks', drift: 'Configuration drift and compliance', upgrade: 'Automated upgrades', inventory: 'Dynamic inventories',
    vcs: 'Version control', repo: 'Central repository', conflict: 'Identifying conflicts', branch: 'Branching', v6: 'IPv6 and address exhaustion', tunnel: 'IPv6 tunneling', dual: 'Dual stack', nat64: 'NAT64' }],
  ['2.1', 'Routing', 'explain', {
    static: 'Static routes', bgp: 'BGP', eigrp: 'EIGRP', ospf: 'OSPF', ad: 'Administrative distance', prefix: 'Prefix length: the longest match wins', metric: 'Metric', nat: 'Network address translation (NAT)', pat: 'Port address translation (PAT)',
    fhrp: 'First hop redundancy protocol (FHRP)', vip: 'Virtual IP (VIP)', subif: 'Subinterfaces' }],
  ['2.2', 'Switching', 'do', {
    db: 'VLANs and the VLAN database', svi: 'Switch virtual interface (SVI)', native: 'Native VLAN', voice: 'Voice VLAN', dot1q: '802.1Q tagging', lag: 'Link aggregation', speed: 'Speed', duplex: 'Duplex',
    stp: 'Spanning tree (STP)', mtu: 'Maximum transmission unit (MTU)', jumbo: 'Jumbo frames' }],
  ['2.3', 'Wireless', 'do', {
    width: 'Channel width', overlap: 'Non-overlapping channels', reg: 'Regulatory limits and 802.11h', g24: 'The 2.4 GHz band', g5: 'The 5 GHz band', g6: 'The 6 GHz band', steer: 'Band steering',
    bssid: 'SSID and BSSID', essid: 'ESSID', mesh: 'Mesh networks', adhoc: 'Ad hoc networks', p2p: 'Point-to-point links', infra: 'Infrastructure mode', wpa2: 'WPA2', wpa3: 'WPA3',
    guest: 'Guest networks', portal: 'Captive portals', psk: 'Pre-shared key (PSK) or Enterprise', antenna: 'Omnidirectional and directional antennas', aptype: 'Autonomous and lightweight access points' }],
  ['2.4', 'Physical installation', 'explain', {
    idf: 'Intermediate distribution frame (IDF)', mdf: 'Main distribution frame (MDF)', rack: 'Rack size', air: 'Port-side exhaust and intake', patch: 'Patch panel', fdp: 'Fiber distribution panel', lock: 'Lockable equipment',
    ups: 'Uninterruptible power supply (UPS)', pdu: 'Power distribution unit (PDU)', load: 'Power load', volt: 'Voltage', humid: 'Humidity', fire: 'Fire suppression', temp: 'Temperature' }],
  ['3.1', 'Processes and procedures', 'explain', {
    physlog: 'Physical and logical diagrams', rackd: 'Rack diagrams', cablemap: 'Cable maps', layers: 'Network diagrams for layers 1, 2 and 3', hw: 'Hardware inventory', sw: 'Software inventory', lic: 'Licensing', warranty: 'Warranty and support',
    ipam: 'IP address management (IPAM)', sla: 'Service-level agreement (SLA)', survey: 'Wireless survey and heat map', eol: 'End-of-life (EOL)', eos: 'End-of-support (EOS)', patch: 'Patches and bug fixes', os: 'Operating system updates', fw: 'Firmware',
    decom: 'Decommissioning', change: 'Change management and service requests', prod: 'Production configuration', backup: 'Backup configuration', golden: 'Baseline or golden configuration' }],
  ['3.2', 'Monitoring', 'do', {
    snmp: 'SNMP polling', trap: 'SNMP traps', mib: 'Management information base (MIB)', ver: 'SNMP v2c and v3', comm: 'Community strings', auth: 'SNMP authentication', flow: 'Flow data', pcap: 'Packet capture', base: 'Baseline metrics', alert: 'Anomaly alerting and notification',
    syslog: 'Syslog collector', siem: 'Security information and event management (SIEM)', api: 'API integration', mirror: 'Port mirroring', disc: 'Network discovery, ad hoc and scheduled', traffic: 'Traffic analysis', perf: 'Performance monitoring',
    avail: 'Availability monitoring', cfgmon: 'Configuration monitoring' }],
  ['3.3', 'Disaster recovery', 'explain', {
    rpo: 'Recovery point objective (RPO)', rto: 'Recovery time objective (RTO)', mttr: 'Mean time to repair (MTTR)', mtbf: 'Mean time between failures (MTBF)', cold: 'Cold site', warm: 'Warm site', hot: 'Hot site',
    aa: 'Active-active', ap: 'Active-passive', tabletop: 'Tabletop exercise', valid: 'Validation test' }],
  ['3.4', 'Network services: DHCP, DNS and time', 'do', {
    reserve: 'DHCP reservations', scope: 'DHCP scope', lease: 'Lease time', opts: 'DHCP options', relay: 'DHCP relay and IP helper', excl: 'Exclusion ranges', slaac: 'SLAAC', dnssec: 'DNSSEC', doh: 'DNS over HTTPS (DoH) and over TLS (DoT)',
    a: 'A record', aaaa: 'AAAA record', cname: 'CNAME record', mx: 'MX record', txt: 'TXT record', ns: 'NS record', ptr: 'PTR record', fwd: 'Forward zone', rev: 'Reverse zone',
    auth: 'Authoritative and non-authoritative answers', prim: 'Primary and secondary servers', recur: 'Recursive lookup', hosts: 'The hosts file', ntp: 'Network Time Protocol (NTP)', ptp: 'Precision Time Protocol (PTP)', nts: 'Network Time Security (NTS)' }],
  ['3.5', 'Network access and management', 'compare', {
    s2s: 'Site-to-site VPN', c2s: 'Client-to-site VPN', clientless: 'Clientless VPN', split: 'Split tunnel and full tunnel', ssh: 'SSH', gui: 'Graphical user interface (GUI)', api: 'API', console: 'Console port',
    jump: 'Jump box, also called jump host', oob: 'In-band and out-of-band management' }],
  ['4.1', 'Security concepts', 'explain', {
    transit: 'Encryption of data in transit', rest: 'Encryption of data at rest', pki: 'Certificates and PKI', selfsig: 'Self-signed certificates', mfa: 'Multifactor authentication (MFA)', sso: 'Single sign-on (SSO)', radius: 'RADIUS',
    ldap: 'LDAP as a directory', saml: 'SAML', tacacs: 'TACACS+', timeauth: 'Time-based authentication', least: 'Authorization: least privilege', rbac: 'Authorization: role-based access control', geo: 'Geofencing', camera: 'Cameras', locks: 'Locks',
    pot: 'Deception: honeypot', net: 'Deception: honeynet', risk: 'Risk', vuln: 'Vulnerability', exploit: 'Exploit', threat: 'Threat', cia: 'Confidentiality, integrity and availability (CIA)', local: 'Data locality', pci: 'PCI DSS', gdpr: 'GDPR',
    iot: 'Segmentation: IoT and industrial IoT', ot: 'Segmentation: SCADA, ICS and OT', guest: 'Segmentation: guest networks', byod: 'Segmentation: bring your own device (BYOD)' }],
  ['4.2', 'Attacks', 'summarize', {
    dos: 'Denial of service: DoS and DDoS', hop: 'VLAN hopping', flood: 'MAC flooding', arpp: 'ARP poisoning', arps: 'ARP spoofing', dnsp: 'DNS poisoning', dnss: 'DNS spoofing', rdhcp: 'Rogue DHCP server',
    rap: 'Rogue access point', twin: 'Evil twin', onpath: 'On-path attack', phish: 'Social engineering: phishing', dump: 'Social engineering: dumpster diving', surf: 'Social engineering: shoulder surfing', tail: 'Social engineering: tailgating', malware: 'Malware' }],
  ['4.3', 'Defenses', 'do', {
    unused: 'Hardening: disabling unused ports and services', defaults: 'Hardening: changing default passwords', portsec: 'Network access control: port security', dot1x: 'Network access control: 802.1X', macf: 'Network access control: MAC filtering', keys: 'Key management', acl: 'Access control lists (ACLs)', url: 'URL filtering',
    content: 'Content filtering', trust: 'Trusted and untrusted zones', screened: 'Screened subnet' }],
  ['5.1', 'The troubleshooting methodology', 'explain', {
    gather: 'Identify the problem: gather information', users: 'Question users', symptoms: 'Identify symptoms', changed: 'Determine what has changed', dup: 'Duplicate the problem', multi: 'Approach several problems individually',
    obvious: 'Establish a theory: question the obvious', approach: 'Top to bottom or bottom to top', divide: 'Divide and conquer', test: 'Test the theory: confirmed', retest: 'Test the theory: not confirmed',
    plan: 'Plan of action and its possible effects', impl: 'Implement or escalate', verify: 'Verify full functionality, prevent a recurrence', doc: 'Document the findings' }],
  ['5.2', 'Cabling and interface issues', 'do', {
    mode: 'Incorrect cable: single-mode or multimode', cat: 'Incorrect cable: category', shield: 'Incorrect cable: shielded or unshielded', xtalk: 'Crosstalk', emi: 'Interference (EMI)', atten: 'Attenuation', term: 'Improper termination', txrx: 'TX and RX transposed',
    crc: 'CRC errors', runt: 'Runts', giant: 'Giants', drop: 'Drops', err: 'Port status: error-disabled', admin: 'Port status: administratively down', susp: 'Port status: suspended', budget: 'PoE power budget exceeded', poestd: 'Incorrect PoE standard',
    xmis: 'Transceiver mismatch', xsig: 'Transceiver signal strength' }],
  ['5.3', 'Network service issues', 'do', {
    loop: 'Network loops', root: 'Root bridge selection', roles: 'Spanning tree port roles', states: 'Spanning tree port states', vlan: 'Incorrect VLAN assignment', acl: 'ACLs that block too much', table: 'Reading a routing table', defroute: 'Missing default route',
    pool: 'Address pool exhaustion', gw: 'Incorrect default gateway', dupip: 'Duplicate IP address', wrongip: 'Incorrect IP address', mask: 'Incorrect subnet mask' }],
  ['5.4', 'Performance issues', 'do', {
    cong: 'Congestion and contention', bottle: 'Bottlenecks', thru: 'Bandwidth and throughput', lat: 'Latency', loss: 'Packet loss', jitter: 'Jitter', chan: 'Channel overlap', wint: 'Wireless interference',
    wsig: 'Signal degradation or loss', cover: 'Insufficient wireless coverage', disas: 'Client disassociation', roam: 'Roaming misconfiguration' }],
  ['5.5', 'Tools and commands', 'do', {
    analyzer: 'Protocol analyzer', ping: 'ping', trace: 'traceroute, tracert', nslookup: 'nslookup', tcpdump: 'tcpdump', dig: 'dig', netstat: 'netstat', ipcfg: 'ip, ifconfig, ipconfig', arp: 'arp', nmap: 'Nmap',
    lldp: 'LLDP and CDP', speed: 'Speed tester', toner: 'Toner and probe', tester: 'Cable tester', tap: 'Network tap', wifi: 'Wi-Fi analyzer', vfl: 'Visual fault locator', shmac: 'show mac address-table (exam: show mac-address-table)', shroute: 'show ip route (exam: show route)',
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
