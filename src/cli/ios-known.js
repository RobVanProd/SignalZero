/**
 * Sections of the configuration that open a prompt of their own and are not simulated: the prompt a device shows, the lines
 * that belong there (a * stands for arguments, >key for the section a line opens) and whether `exit` goes back to the section
 * around it instead of global configuration.
 * A correct line gets the note, a mistyped one the ^. The prompts are those of Cisco's command references for IOS 15; the
 * lines come from the same references and from memory, not from a device.
 */
const ROUTING = 'network *, passive-interface *, redistribute *, timers *, distance *, neighbor *, maximum-paths *, offset-list *, distribute-list *, default-metric *, default-information *, auto-summary, address-family *>af';
const LISTS = 'permit *, deny *, remark *, <NUM:seq> *, no <NUM:seq>';
export const SECTIONS = {
  dhcp: ['dhcp-config', 'network *, default-router *, dns-server *, domain-name *, lease *, host *, option *, hardware-address *, client-identifier *, client-name *, netbios-name-server *, netbios-node-type *, bootfile *, next-server *, import all, class *, utilization *, address *, update *, reserved-only, vrf *, accounting *'],
  dhcp6: ['config-dhcpv6', 'address *, dns-server *, domain-name *, prefix-delegation *, link-address *, vendor-specific *, information *, import *'],
  rip: ['config-router', `version *, output-delay *, validate-update-source, ${ROUTING}`],
  eigrp: ['config-router', `eigrp *, metric *, variance *, traffic-share *, shutdown, ${ROUTING}`],
  bgp: ['config-router', `bgp *, aggregate-address *, synchronization, table-map *, template *, ${ROUTING}`],
  af: ['config-router-af', `bgp *, aggregate-address *, eigrp *, metric *, variance *, version *, topology *, af-interface *, exit-address-family, ${ROUTING.replace(/, address-family.*/, '')}`, true],
  ospf6: ['config-rtr', 'router-id *, area *, passive-interface *, redistribute *, default-information *, auto-cost *, log-adjacency-changes, log-adjacency-changes detail, timers *, distance *, maximum-paths *, summary-prefix *, default-metric *, shutdown'],
  ospf3: ['config-router', 'router-id *, area *, passive-interface *, auto-cost *, log-adjacency-changes, log-adjacency-changes detail, timers *, shutdown, address-family *>af'],
  isakmp: ['config-isakmp', 'authentication *, encryption *, hash *, group *, lifetime *'],
  trans: ['cfg-crypto-trans', 'mode *'],
  cryptomap: ['config-crypto-map', 'match *, set *, description *, reverse-route, reverse-route *, qos *'],
  cmap: ['config-cmap', 'match *, description *, rename *'],
  pmap: ['config-pmap', 'class *>pmapc, description *, rename *'],
  pmapc: ['config-pmap-c', 'bandwidth *, priority, priority *, police *, shape *, set *, queue-limit *, random-detect, random-detect *, fair-queue, fair-queue *, drop, trust *, service-policy *, compression *', true],
  sla: ['config-ip-sla', 'icmp-echo *>echo, icmp-jitter *, udp-jitter *, udp-echo *, tcp-connect *, path-echo *, path-jitter *, http *, dns *, dhcp *, ftp *, ethernet *'],
  echo: ['config-ip-sla-echo', 'frequency *, timeout *, threshold *, tag *, owner *, tos *, vrf *, request-data-size *, history *, verify-data'],
  keychain: ['config-keychain', 'key <NUM:n>>key'],
  key: ['config-keychain-key', 'key-string *, accept-lifetime *, send-lifetime *, cryptographic-algorithm *', true],
  rmap: ['config-route-map', 'match *, set *, description *, continue, continue *'],
  exporter: ['config-flow-exporter', 'destination *, source *, transport *, export-protocol *, template *, option *, dscp *, ttl *, description *, output-features'],
  monitor: ['config-flow-monitor', 'record *, exporter *, cache *, statistics *, description *'],
  radius: ['config-radius-server', 'address *, key *, retransmit *, timeout *, pac *, backoff *, automate-tester *, non-standard'],
  tacacs: ['config-server-tacacs', 'address *, key *, port *, timeout *, single-connection'],
  archive: ['config-archive', 'path *, maximum *, time-period *, write-memory, log *, rollback *'],
  applet: ['config-applet', 'event *, action *, trigger, trigger *, set *, description *'],
  track: ['config-track', 'delay *, object *, threshold *, default-state *, carrier-delay'],
  zone: ['config-sec-zone', 'description *, protection *'],
  aux: ['config-line', 'password *, login, login *, exec-timeout *, session-timeout *, transport *, access-class *, privilege level *, logging synchronous, modem *, speed *, flowcontrol *, stopbits *, databits *, parity *, exec'],
  acl: ['config-ext-nacl', LISTS],
  sacl: ['config-std-nacl', LISTS],
  macl: ['config-ext-macl', 'permit *, deny *'],
  mst: ['config-mst', 'instance *, name *, revision *, private-vlan *, show *, abort'],
};

/** Which of the commands below open such a section. Those with free text do so only when it begins like this. */
const OPENS = {
  'ip dhcp pool <WORD:name>': 'dhcp', 'ipv6 dhcp pool <WORD:name>': 'dhcp6', 'router rip': 'rip', 'router eigrp <NUM:n>': 'eigrp', 'router bgp <NUM:n>': 'bgp', 'ipv6 router ospf <NUM:pid>': 'ospf6',
  'router ospfv3 <NUM:pid>': 'ospf3', 'crypto isakmp <LINE:rest>': ['isakmp', /^pol\w* +\d/i], 'crypto ipsec <LINE:rest>': ['trans', /^tr\w* +\S+ +\S/i], 'crypto map <LINE:rest>': ['cryptomap', /^\S+ +\d+/],
  'class-map <LINE:rest>': 'cmap', 'policy-map <WORD:name>': 'pmap', 'ip sla <NUM:n>': 'sla', 'key chain <WORD:name>': 'keychain', 'route-map <LINE:rest>': 'rmap', 'flow exporter <WORD:name>': 'exporter',
  'flow monitor <WORD:name>': 'monitor', 'radius server <WORD:name>': 'radius', 'tacacs server <WORD:name>': 'tacacs', archive: 'archive', 'event manager applet <LINE:rest>': 'applet',
  'track <LINE:rest>': ['track', /^\d+ +\S/], 'zone security <WORD:name>': 'zone', 'line aux 0': 'aux', 'ip access-list extended <WORD:name>': 'acl', 'ip access-list standard <WORD:name>': 'sacl',
  'mac access-list extended <WORD:name>': 'macl', 'spanning-tree mst <LINE:rest>': ['mst', /^conf/i],
};

/** The section a command opens, or undefined. */
export function sectionOf(template, rest = '') {
  const to = OPENS[template];
  return Array.isArray(to) ? (to[1].test(rest) ? to[0] : undefined) : to;
}

// Cisco IOS commands around the topics of the exam that are real but not simulated in this image, by the mode they are typed
// in. They get a labelled note: calling a command a syntax error that works on every switch would teach something false.
// The list is from memory and Cisco's command references, not from a device. `help` holds the words "?" prints beside them.
export const NOT_SIMULATED = {
  help: {
    'configure memory': 'Configure from NV memory', 'configure network': 'Configure from a TFTP network host', 'configure replace': 'Replace the running-config with a new config file',
    password: 'Assign a password', privilege: 'Show current privilege level', erase: 'Erase a filesystem', dir: 'List files on a filesystem', delete: 'Delete a file',
    more: 'Display the contents of a file', verify: 'Verify a file', undebug: 'Disable debugging functions', setup: 'Run the SETUP command facility', send: 'Send a message to other tty lines',
    default: 'Set a command to its defaults', alias: 'Create command alias', track: 'Object tracking configuration commands', 'default-gateway': 'Specify default gateway (if not routing IP)',
    host: 'Add an entry to the ip hostname table', event: 'Event related configuration commands', console: 'Set console logging parameters', monitor: 'SPAN information and configuration',
    timeout: 'Set ARP cache timeout', 'media-type': 'Interface media type', flowcontrol: 'Configure flow operation.', 'carrier-delay': 'Specify delay for interface transitions',
    stub: 'Specify a stub area', nssa: 'Specify a NSSA area', distance: 'Define an administrative distance', timers: 'Adjust routing timers', neighbor: 'Specify a neighbor router',
    'summary-address': 'Configure IP address summaries', 'max-metric': 'Set maximum metric', redistribute: 'Redistribute information from another routing protocol',
    secondary: 'Make this IP address a secondary address', redirects: 'Enable sending ICMP Redirect messages', unnumbered: 'Enable IP processing without an explicit address',
    autoconfig: 'Obtain address using autoconfiguration', null0: 'Null interface', permanent: 'permanent route', sdm: 'Switch database management', dtp: 'DTP information',
    root: "Status and configuration of this bridge's root", bridge: 'Status and configuration of this bridge', inconsistentports: 'Show inconsistent ports', mst: 'Multiple spanning trees',
    blockedports: 'Show blocked ports', uplinkfast: 'Enable UplinkFast Feature', 'hello-time': 'Set the hello interval for the spanning tree',
    'forward-time': 'Set the forward delay for the spanning tree', 'max-age': 'Set the max age interval for the spanning tree', bpdufilter: "Don't send or receive BPDUs on this interface",
    guard: "Change an interface's spanning tree guard mode", 'link-type': 'Specify a link type for spanning tree protocol use', cost: "Change an interface's spanning tree path cost",
    platform: 'Show platform information', sockets: 'Open IP sockets', redundancy: 'Redundancy facility information', aliases: 'Display alias commands', vlans: 'Virtual LANs Information',
    stats: 'Show interface packets & octets, in & out, by switching path', dynamic: 'dynamic entry type', policy: 'Policy routing', 'prefix-list': 'List IP prefix lists', aux: 'Auxiliary line',
    cef: 'Cisco Express Forwarding', zone: 'FW with zoning', tunnel: 'protocol-over-protocol tunneling', negotiation: 'Select Autonegotiation mode', width: 'Set width of the display terminal',
    length: 'Set number of lines on a screen', login: 'Enable password checking', transport: 'Define transport protocols for line', 'history size': 'Set history buffer size',
    'exec-timeout': 'Set the EXEC timeout', 'session-timeout': 'Set interval for closing connection when there is no input traffic', stopbits: 'Set async line stop bits',
    'access-class': 'Filter connections based on an IP access list', snmp: 'snmp statistics', ntp: 'Network time protocol', lldp: 'LLDP information', 'lldp neighbors': 'LLDP neighbor entries',
    'lldp interface': 'LLDP interface status and configuration', 'lldp run': '', controllers: 'Interface controller status', environment: 'Environmental monitor statistics',
    'flash:': 'display information about flash: file system', file: 'Show filesystem information', boot: 'show boot attributes', aaa: 'Authentication, Authorization and Accounting',
    ssh: 'Status of SSH server connections', sessions: 'Information about Telnet connections', hosts: 'IP domain-name, lookup style, nameservers, and host table',
    'tech-support': 'Show system information for Tech-Support', license: 'Show license information', 'policy-map': 'Show QoS Policy Map', vrrp: 'VRRP information', crypto: 'Encryption module',
    calendar: 'Display the hardware calendar', archive: 'Archive functions', radius: 'Shows radius information', tacacs: 'Shows tacacs+ server statistics', flow: 'Flow information',
    debugging: 'State of each debugging option', power: 'Switch Power', 'port-security': 'Show secure port information', dot1x: 'Dot1x information',
    authentication: 'Shows Auth Manager registrations or sessions', etherchannel: 'EtherChannel information', lacp: 'Port channel information', mls: 'Show MultiLayer Switching information',
    udld: 'UDLD information', tcp: 'Status of TCP connections', glbp: 'GLBP information', standby: 'Hot Standby Router Protocol (HSRP) information', users: 'Display information about terminal lines',
    history: 'Display the session command history', inventory: 'Show the physical inventory', line: 'TTY line information', memory: 'Memory statistics',
    'storm-control': 'Show storm control configuration', errdisable: 'Error disable', mtu: 'Set the interface Maximum Transmission Unit (MTU)', bandwidth: 'Set bandwidth informational parameter',
    delay: 'Specify interface throughput delay', 'load-interval': 'Specify interval for load calculation for an interface', 'service-policy': 'Configure CPL Service Policy',
    mab: 'MAC Authentication Bypass Interface Config Commands', mdix: 'Set Media Dependent Interface with Crossover', 'channel-group': 'Etherchannel/port bundling configuration',
    keepalive: 'Enable keepalive', username: 'Establish User Name Authentication', banner: 'Define a login banner', service: 'Modify use of network based services',
    'snmp-server': 'Modify SNMP engine parameters', 'radius-server': 'Modify RADIUS query parameters', 'tacacs-server': 'Modify TACACS query parameters', key: 'Key management',
    'class-map': 'Configure CPL Class Map', system: 'Set the system configuration', 'port-channel': 'EtherChannel configuration', 'route-map': 'Create route-map or enter route-map command mode',
    'running-config all': 'Configuration with defaults', reload: 'Halt and perform a cold restart', telnet: 'Open a telnet connection', debug: 'Debugging functions', logout: 'Exit from the EXEC', 'startup-config': 'Contents of startup configuration',
    protocols: 'Active network routing protocols', router: 'Enable a routing process', version: 'System hardware and software status',
  },
  both: {
    show: [
      'snmp', 'snmp <LINE:rest>', 'lldp neighbors detail', 'lldp interface <IF>', 'controllers', 'environment', 'flash:', 'file systems', 'boot', 'aaa servers', 'ssh', 'sessions',
      'hosts', 'tech-support', 'license', 'policy-map', 'policy-map interface <IF>', 'vrrp', 'vrrp brief', 'ip traffic', 'crypto key mypubkey rsa', 'calendar', 'archive', 'radius statistics', 'tacacs',
      'flow monitor', 'ip sla statistics', 'interfaces counters', 'interfaces summary', 'running-config all', 'clock detail', 'cdp', 'cdp interface', 'cdp interface <IF>', 'cdp traffic',
      'lldp traffic', 'processes', 'processes memory', 'platform', 'ip sockets', 'redundancy', 'interfaces <IF> stats', 'interfaces <IF> description', 'interfaces vlan <VLAN>',
      'ip interface vlan <VLAN>', 'aliases', 'reload', 'terminal', 'track',
    ],
    config: [
      'no line con 0', 'no line vty <NUM:a>', 'no line vty <NUM:a> <NUM:b>',
      'ntp master', 'ntp master <NUM:n>', 'logging on', 'aaa new-model', 'aaa authentication <LINE:rest>',
      'aaa authorization <LINE:rest>', 'aaa accounting <LINE:rest>', 'radius server <WORD:name>', 'radius-server <LINE:rest>', 'tacacs server <WORD:name>', 'tacacs-server <LINE:rest>',
      'crypto key generate rsa', 'crypto key generate rsa <LINE:rest>', 'cdp run', 'ip http server', 'ip http secure-server', 'clock timezone <LINE:rest>', 'archive', 'policy-map <WORD:name>',
      'class-map <LINE:rest>', 'ip sla <NUM:n>', 'flow exporter <WORD:name>', 'flow monitor <WORD:name>', 'key chain <WORD:name>', 'boot system <LINE:rest>', 'enable password <LINE:rest>',
      'line aux 0', 'logging console', 'logging console <LINE:rest>', 'logging monitor <LINE:rest>', 'logging source-interface <LINE:rest>', 'ip host <LINE:rest>', 'default interface <IF>',
      'default interface range <LINE:rest>', 'alias <LINE:rest>', 'ip default-gateway <IP>', 'track <LINE:rest>', 'ip scp server enable', 'ip tcp <LINE:rest>', 'ip ftp <LINE:rest>',
      'ip tftp <LINE:rest>', 'event manager applet <LINE:rest>', 'service <LINE:rest>', 'ip ssh <LINE:rest>', 'login block-for <LINE:rest>', 'security passwords min-length <NUM:n>',
    ],
    if: [
      'mtu <NUM:n>', 'no mtu', 'delay <NUM:n>', 'no delay', 'load-interval <NUM:n>', 'no load-interval', 'cdp enable', 'lldp transmit', 'lldp receive', 'service-policy <LINE:rest>',
      'arp timeout <NUM:n>', 'media-type <WORD:what>', 'flowcontrol receive <WORD:how>', 'carrier-delay <LINE:rest>', 'snmp trap link-status', 'ntp disable',
    ],
    exec: [
      'copy startup-config running-config', 'copy running-config <WORD:to>', 'copy <WORD:from> <WORD:to>', 'write erase', 'write terminal', 'configure memory', 'configure network', 'configure replace <LINE:url>', 'erase startup-config', 'erase nvram:', 'dir',
      'dir <WORD:where>', 'delete <LINE:rest>', 'more <WORD:file>', 'verify <LINE:rest>', 'clock set <LINE:rest>', 'terminal no monitor', 'terminal width <NUM:n>', 'terminal history size <NUM:n>',
      'debug <LINE:rest>', 'undebug <LINE:rest>', 'reload in <LINE:rest>', 'reload at <LINE:rest>', 'reload cancel', 'ping', 'traceroute', 'clear cdp table', 'clear cdp counters', 'clear lldp table',
      'clear line <LINE:rest>', 'clear ip arp <IP>', 'send <LINE:rest>', 'setup', 'archive <LINE:rest>', 'license <LINE:rest>', 'crypto <LINE:rest>', 'monitor capture <LINE:rest>',
    ],
    line: [
      'password <LINE:rest>', 'no password', 'no login', 'no login local', 'no exec-timeout', 'no transport input', 'no transport input <LINE:rest>',
      'transport output <LINE:rest>', 'privilege level <NUM:n>', 'length <NUM:n>', 'width <NUM:n>', 'history size <NUM:n>', 'access-class <WORD:acl> out', 'session-timeout <NUM:m>', 'stopbits <NUM:n>',
      'speed <NUM:n>', 'no exec', 'login authentication <WORD:list>',
    ],
  },
  switch: {
    show: [
      'debugging', 'interfaces transceiver', 'interfaces <IF> transceiver', 'interfaces counters errors', 'interfaces <IF> counters errors', 'interfaces <IF> capabilities', 'power inline <IF>',
      'port-security interface <IF>', 'port-security address', 'monitor', 'monitor session <WORD:n>', 'dot1x', 'dot1x all', 'authentication sessions', 'ip arp inspection', 'etherchannel',
      'etherchannel port-channel', 'lacp neighbor', 'spanning-tree detail', 'spanning-tree active', 'mac address-table static', 'mls qos', 'udld', 'vtp password', 'interfaces port-channel <NUM:n>',
      'spanning-tree vlan <VLAN> root', 'spanning-tree vlan <VLAN> bridge', 'spanning-tree vlan <VLAN> detail', 'spanning-tree vlan <VLAN> summary', 'spanning-tree root', 'spanning-tree bridge',
      'spanning-tree blockedports', 'spanning-tree inconsistentports', 'spanning-tree mst', 'spanning-tree mst configuration', 'vlan name <WORD:name>', 'vlan summary', 'dtp', 'dtp interface <IF>',
      'power inline consumption', 'interfaces <IF> counters', 'interfaces <IF> etherchannel', 'ip dhcp snooping statistics', 'switch', 'storm-control <WORD:what>', 'sdm prefer', 'env all',
      'running-config vlan <VLAN>', 'ip access-lists', 'access-lists', 'ip route', 'controllers ethernet-controller <IF>',
    ],
    config: [
      'monitor session <LINE:rest>', 'dot1x system-auth-control', 'vtp domain <WORD:name>', 'vtp mode server', 'vtp mode client', 'vtp password <WORD:name>', 'ip arp inspection vlan <VLIST>',
      'port-channel load-balance <WORD:how>', 'mls qos', 'errdisable recovery interval <NUM:s>', 'spanning-tree portfast bpduguard default',
      'spanning-tree loopguard default', 'system mtu <NUM:n>', 'system mtu jumbo <NUM:n>', 'spanning-tree mode mst', 'spanning-tree mst <LINE:rest>', 'spanning-tree uplinkfast',
      'spanning-tree backbonefast', 'spanning-tree portfast default', 'spanning-tree vlan <VLIST> hello-time <NUM:s>', 'spanning-tree vlan <VLIST> forward-time <NUM:s>',
      'spanning-tree vlan <VLIST> max-age <NUM:s>', 'ip access-list extended <WORD:name>', 'ip access-list standard <WORD:name>', 'access-list <NUM:n> <LINE:rest>',
      'mac access-list extended <WORD:name>', 'mac address-table aging-time <NUM:s>', 'mac address-table static <LINE:rest>', 'sdm prefer <LINE:rest>', 'ip dhcp snooping database <LINE:rest>',
      'ip dhcp snooping verify mac-address', 'ip arp inspection validate <LINE:rest>', 'errdisable recovery cause <WORD:what>', 'errdisable detect cause <WORD:what>', 'udld enable', 'udld aggressive',
      'lacp system-priority <NUM:n>', 'ip route <LINE:rest>', 'define interface-range <LINE:rest>', 'no vtp mode', 'no vtp mode transparent', 'no spanning-tree extend system-id',
    ],
    if: [
      'bandwidth <NUM:n>', 'no bandwidth', 'power inline <LINE:rest>', 'dot1x <LINE:rest>', 'authentication <LINE:rest>', 'mab', 'ip arp inspection trust', 'ip verify source', 'mdix auto',
      'spanning-tree guard root', 'spanning-tree cost <NUM:n>', 'spanning-tree port-priority <NUM:n>', 'switchport mode dynamic auto', 'switchport mode dynamic desirable', 'switchport protected',
      'switchport block unicast', 'mls qos trust <WORD:what>', 'udld port', 'switchport', 'speed nonegotiate',
      'switchport access vlan dynamic', 'switchport trunk pruning vlan <LINE:rest>', 'spanning-tree vlan <VLIST> cost <NUM:n>', 'spanning-tree vlan <VLIST> port-priority <NUM:n>',
      'spanning-tree link-type point-to-point', 'spanning-tree link-type shared', 'spanning-tree bpdufilter enable', 'spanning-tree bpdufilter disable', 'spanning-tree guard loop',
      'spanning-tree guard none', 'ip access-group <WORD:acl> in', 'mac access-group <WORD:acl> in', 'ip dhcp snooping limit rate <NUM:n>', 'lldp med-tlv-select <LINE:rest>', 'lacp <LINE:rest>',
      'channel-protocol lacp', 'srr-queue <LINE:rest>',
    ],
    exec: [
      'clear mac address-table dynamic', 'clear mac address-table dynamic <LINE:rest>', 'clear port-security <LINE:rest>', 'clear errdisable interface <LINE:rest>', 'clear spanning-tree <LINE:rest>',
      'clear ip dhcp snooping <LINE:rest>',
    ],
  },
  router: {
    show: [
      'ip eigrp neighbors', 'ip bgp', 'ip bgp summary', 'crypto ipsec sa', 'crypto isakmp sa', 'ip dhcp pool', 'ip dhcp conflict', 'glbp brief', 'interfaces tunnel <NUM:n>', 'ip route eigrp',
      'ip route bgp', 'ip nat statistics detail', 'ip nat translations verbose', 'ip access-lists interface <IF>', 'ip route <IP> <MASK>', 'ip policy', 'vlans',
      'ip dhcp server statistics', 'ip eigrp topology', 'ip prefix-list',
    ],
    config: [
      'router rip', 'router eigrp <NUM:n>', 'router bgp <NUM:n>', 'ip dhcp pool <WORD:name>', 'ip dhcp excluded-address <LINE:rest>',
      'ip nat inside source static <LINE:rest>', 'ip nat pool <LINE:rest>', 'ip prefix-list <LINE:rest>', 'route-map <LINE:rest>', 'crypto isakmp <LINE:rest>', 'crypto ipsec <LINE:rest>',
      'crypto map <LINE:rest>', 'ip route <IP:net> <MASK> null0', 'ip route <IP:net> <MASK> null0 <NUM:ad>', 'ip route <IP:net> <MASK> <NH> permanent', 'ip route <IP:net> <MASK> <NH> track <NUM:n>',
      'ip route <IP:net> <MASK> <NH> tag <NUM:n>', 'no ip routing', 'ip cef', 'ipv6 router ospf <NUM:pid>', 'router ospfv3 <NUM:pid>', 'ip nat inside source list <WORD:acl> pool <LINE:rest>',
      'ip nat outside source <LINE:rest>', 'ip nat translation <LINE:rest>', 'ip local pool <LINE:rest>', 'zone security <WORD:name>',
    ],
    if: [
      'standby <LINE:rest>', 'vrrp <LINE:rest>', 'glbp <LINE:rest>', 'ip tcp adjust-mss <NUM:n>', 'ip address dhcp', 'ip flow ingress', 'crypto map <WORD:name>', 'keepalive <NUM:n>', 'no keepalive',
      'ip address <IP> <MASK> secondary', 'ip redirects', 'ip directed-broadcast', 'ip unnumbered <IF>', 'ip verify unicast <LINE:rest>', 'ip policy route-map <WORD:name>',
      'ip summary-address <LINE:rest>', 'ip nat enable', 'ip pim <LINE:rest>', 'ip igmp <LINE:rest>', 'negotiation auto', 'tunnel <LINE:rest>', 'ipv6 address autoconfig', 'ipv6 address dhcp',
      'ipv6 ospf <LINE:rest>', 'zone-member security <WORD:name>',
    ],
    exec: [
      'clear ip route *', 'clear ip route <LINE:rest>', 'clear crypto <LINE:rest>', 'clear ip dhcp <LINE:rest>',
    ],
    ospf: [
      'area <AREA:area> stub', 'area <AREA:area> stub no-summary', 'area <AREA:area> nssa', 'area <AREA:area> range <IP> <MASK>', 'area <AREA:area> default-cost <NUM:n>',
      'area <AREA:area> virtual-link <IP>', 'distance <NUM:n>', 'distance ospf <LINE:rest>', 'timers <LINE:rest>', 'shutdown', 'neighbor <LINE:rest>', 'summary-address <LINE:rest>',
      'max-metric router-lsa', 'redistribute <LINE:rest>', 'bfd all-interfaces', 'ispf', 'nsf',
    ],
  },
};
