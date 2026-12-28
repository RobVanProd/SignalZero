// Commands that the switch (a Catalyst 3560G with IP Services, so it routes too) or the ISR takes as well, but that this image knows only by name. They get the same labelled note as
// the lists in ios-known.js: calling a command invalid that works on the device would teach something false. "?" does not list
// them. They are from memory and Cisco's command references, and in part from lines that people typed on real devices
// (docs/SIMULATION_MODEL.md), not from a device of our own.
// Written like the sections in ios-known.js: a * stands for arguments, >key for the section that a line opens. A * may only stand behind
// a word that the lists of this image do not know at that place, nor at another prompt: behind "switchport" it would call "switchport mode
// acess" valid, and behind "ntp" at the # prompt a line of the configuration. Held by a test.

const ROUTING = 'passive-interface *, redistribute *, distance *, maximum-paths *, distribute-list *, default-metric *, default-information *, timers *';

/** More sections with a prompt of their own: [prompt, lines, whether exit goes back to the section around it]. */
export const ALSO_SECTIONS = {
  eigrp6: ['config-rtr', `eigrp *, router-id *, metric *, variance *, neighbor *, shutdown, ${ROUTING}`],
  rip6: ['config-rtr', `port *, split-horizon, poison-reverse, ${ROUTING}`],
  isis: ['config-router', `net *, is-type *, metric-style *, summary-address *, log-adjacency-changes, ${ROUTING}`],
  sgradius: ['config-sg-radius', 'server *, server-private *, ip *, deadtime *, accounting *, authorization *, attribute *, load-balance *'],
  sgtacacs: ['config-sg-tacacs+', 'server *, server-private *, ip *'],
  pubkey: ['config-pubkey-chain', 'named-key *, addressed-key *, key-string, key-string *'],
  timerange: ['config-time-range', 'absolute *, periodic *'],
  arpacl: ['config-arp-nacl', 'permit *, deny *'],
  igmpprof: ['config-igmp-profile', 'permit, deny, range *'],
  vrf: ['config-vrf', 'rd *, route-target *, description *, import *, export *, maximum *, address-family *>vrfaf'],
  vrfaf: ['config-vrf-af', 'route-target *, import *, export *, maximum *, exit-address-family', true],
  trustpoint: ['ca-trustpoint', 'enrollment *, subject-name *, revocation-check *, rsakeypair *, fqdn *, ip-address *, serial-number, usage *, crl *'],
  zonepair: ['config-sec-zone-pair', 'service-policy *, description *'],
  params: ['config-profile', 'audit-trail *, alert *, max-incomplete *, one-minute *, tcp *, udp *, icmp *, dns-timeout *, sessions *'],
  isaprof: ['conf-isa-prof', 'match *, keyring *, set *, vrf *, self-identity *, keepalive *, client *, virtual-template *, description *'],
  keyring: ['conf-keyring', 'pre-shared-key *, rsa-pubkey *, description *'],
  ipsecprof: ['ipsec-profile', 'set *, description *, redundancy *, reverse-route'],
  ikeprop: ['config-ikev2-proposal', 'encryption *, integrity *, group *'],
  ikepol: ['config-ikev2-policy', 'proposal *, match *'],
  ikeprof: ['config-ikev2-profile', 'match *, identity *, authentication *, keyring *, lifetime *, dpd *, description *, virtual-template *, aaa *'],
  ikering: ['config-ikev2-keyring', 'peer *>ikepeer'],
  ikepeer: ['config-ikev2-keyring-peer', 'address *, pre-shared-key *, hostname *, identity *, description *', true],
  dialpeer: ['config-dial-peer', 'destination-pattern *, session *, incoming *, codec *, port *, dtmf-relay *, preference *, voice-class *, no vad, shutdown, description *'],
  view: ['config-view', 'secret *, commands *, view *'],
  v6snoop: ['config-ipv6-snooping', 'security-level *, device-role *, limit *, protocol *, tracking *, trusted-port, data-glean *, destination-glean *'],
  v6insp: ['config-nd-inspection', 'device-role *, drop-unsecure, limit *, sec-level *, tracking *, trusted-port, validate *'],
  v6ra: ['config-nd-raguard', 'device-role *, hop-limit *, managed-config-flag *, other-config-flag *, match *, router-preference *, trusted-port'],
  v6guard: ['config-dhcp-guard', 'device-role *, match *, preference *, trusted-port'],
  kron: ['config-kron-occurrence', 'policy-list *'],
  kronpol: ['config-kron-policy', 'cli *'],
  objnet: ['config-network-group', 'host *, range *, any, group-object *, description *, <IP> *'],
  objsrv: ['config-service-group', 'ip, tcp, tcp *, udp, udp *, tcp-udp *, icmp, icmp *, esp, ahp, gre, eigrp, ospf, group-object *, description *, <NUM:n>'],
  flowrec: ['config-flow-record', 'match *, collect *, description *'],
  bfdt: ['config-bfd', 'interval *, authentication *, echo'],
  ddns: ['DDNS-update-method', 'HTTP *, DDNS *, interval *, internal'],
  gdoi: ['config-gkm-group', 'identity *, server *, client *'],
  mapclass: ['config-map-class', 'frame-relay *, dialer *, service-policy *, description *'],
  eigrpn: ['config-router', 'address-family *>eigrpaf, service-family *, shutdown'],
  eigrpaf: ['config-router-af', 'network *, eigrp *, neighbor *, metric *, timers *, maximum-prefix *, shutdown, af-interface *>eigrpif, topology *>eigrptop, exit-address-family', true],
  eigrpif: ['config-router-af-interface', 'authentication *, bandwidth-percent *, bfd, dampening-change *, dampening-interval *, hello-interval *, hold-time *, next-hop-self, passive-interface, shutdown, split-horizon, summary-address *, exit-af-interface', true],
  eigrptop: ['config-router-af-topology', `auto-summary, eigrp *, metric *, offset-list *, summary-metric *, traffic-share *, variance *, exit-af-topology, ${ROUTING}`, true],
  acl6: ['config-ipv6-acl', 'permit *, deny *, remark *, sequence *'],
  ospf2: ['config-router', `router-id *, network *, area *, passive-interface default, auto-cost *, log-adjacency-changes, log-adjacency-changes detail, neighbor *, summary-address *, max-metric *, shutdown, ${ROUTING}`],
  vacl: ['config-access-map', 'match *, action *'],
};

export const ALSO_VALID = {
  both: {
    show: 'history all, hardware, line *, buffers, stacks, memory *, processes cpu history, processes memory sorted, tcp, tcp statistics, ip aliases, time-range, time-range *, key chain, key chain *, class-map, class-map *,'
      + ' ip sla configuration, ip sla configuration *, ip sla statistics *, ip sla summary, event manager policy *, aaa sessions, aaa method-lists *, aaa user *, ip http server *, crypto pki *, parser view, lldp entry *, lldp errors,'
      + ' lldp neighbors <IF>, lldp neighbors <IF> detail, ntp information, ntp associations detail, interfaces accounting, flash: *, file information *, logging *, archive *, dhcp lease, rmon *, users *, debugging condition,'
      + ' interfaces stats, interfaces switching, interfaces <IF> switching, interfaces <IF> accounting, login, login failures, tcp brief all, tcp brief numeric, cdp entry <WORD:name> version,'
      + ' cdp entry <WORD:name> protocol, derived-config, derived-config *, configuration id, configuration lock, configuration sessions, kron schedule, parser macro, parser macro *',
    config: 'aaa group server radius *>sgradius, aaa group server tacacs+ *>sgtacacs, aaa session-id *, aaa local *, ip access-list resequence *, ip sla schedule *, ip sla responder, ip sla enable *, ip sla reaction-configuration *,'
      + ' time-range *>timerange, privilege exec *, privilege configure *, privilege interface *, parser view *>view, banner login *, banner exec *, banner incoming *, banner prompt-timeout *, login on-failure *, login on-success *, login delay *, login quiet-mode *,'
      + ' security authentication *, logging facility *, logging userinfo, logging count, logging rate-limit *, logging origin-id *, logging history *, logging file *, logging message-counter *, logging exception *,'
      + ' ip source-route, ip icmp *, ip radius source-interface *, ip tacacs source-interface *, ip domain-list *, ip domain list *, ip domain timeout *, ip domain retry *, ip http authentication *, ip http access-class *, ip http port *,'
      + ' ip http secure-port *, ip http max-connections *, ip http timeout-policy *, ip http path *, ip http client *, ip dhcp ping *, ip dhcp database *, ip dhcp class *, ip dhcp use *, ip dhcp bootp *, ip dhcp conflict *, ip options *,'
      + ' crypto key pubkey-chain rsa>pubkey, ip finger, crypto pki trustpoint *>trustpoint, crypto pki *, crypto ca *, crypto key zeroize *, crypto key export *, crypto key import *, crypto key generate ec *, clock summer-time *, clock calendar-valid, ntp authenticate,'
      + ' ntp authentication-key *, ntp trusted-key *, ntp source *, ntp peer *, ntp broadcastdelay *, ntp access-group *, ntp update-calendar, cdp timer *, cdp holdtime *, cdp advertise-v2, lldp timer *, lldp holdtime *, lldp reinit *,'
      + ' lldp tlv-select *, scheduler *, process *, memory *, exception *, buffers *, rmon *, menu *, prompt *, boot config-file *, tftp-server *, file *,'
      + ' service timestamps, service timestamps *,'
      + ' ntp server <IP> prefer, ntp server <IP> key *, ntp server <IP> version *, ntp server <IP> source *, ntp server <IP> minpoll *, ntp server <IP> maxpoll *, ntp server <IP> burst *, ntp server <IP> iburst *,'
      + ' ntp server <IP6:a>, ntp server <IP6:a> prefer, ntp server <IP6:a> key *, ntp server <IP6:a> version *, ntp server <IP6:a> source *, ntp server ip *, ntp server ipv6 *, ntp server vrf *, ntp logging,'
      + ' ntp passive, ntp orphan *, ntp maxdistance *, ntp panic update, logging host <IP> transport *, logging host <IP> vrf *, logging host <IP> discriminator *, logging host <IP> session-id *,'
      + ' logging host <IP> sequence-num-session, logging host <IP> xml, logging host <IP> filtered *, logging discriminator *, ip dhcp relay information option, ip dhcp relay information option *, ip dhcp relay information policy *, ip dhcp relay information check, ip dhcp relay bootp ignore, ip domain lookup source-interface *, ip access-list logging *,'
      + ' ip access-list log-update *, ip http secure-trustpoint *, ip http secure-client-auth, ip rcmd *, ip alias *, ip telnet *, kron occurrence *>kron, kron policy-list *>kronpol, configuration mode *,'
      + ' ipv6 snooping policy *>v6snoop, ipv6 nd inspection policy *>v6insp, ipv6 neighbor binding *, ipv6 neighbor tracking, ipv6 neighbor tracking *',
    if: 'logging event *, cdp log *, cdp tlv *, keepalive, hold-queue *, rmon *, ntp broadcast, ntp broadcast *, ntp multicast, ntp multicast *, snmp ifindex *, arp arpa',
    line: 'logging synchronous *, exec, exec-banner, motd-banner, autocommand *, autohangup, escape-character *, transport preferred *, terminal-type *, databits *, parity *, flowcontrol none, flowcontrol software, flowcontrol software *, flowcontrol hardware, flowcontrol hardware *, notify, location *, history,'
      + ' history size, vacant-message, vacant-message *, lockable, absolute-timeout *, logout-warning, logout-warning *, session-limit *, rotary *, accounting *, authorization *, monitor, ipv6 access-class *, stopbits 1.5,'
      + ' exec-character-bits *, special-character-bits *, padding *, timeout login *',
    exec: 'terminal no history, terminal no history size, terminal no length, terminal no width, terminal history, terminal type *, terminal escape-character *, terminal editing, terminal no editing, terminal exec *, terminal default *,'
      + ' write network, test aaa *, lock, where, resume, resume *, disconnect, disconnect *, connect *, pwd, cd, cd *, mkdir *, rmdir *, rename *, format *, fsck *, dir /all *, dir /recursive *, erase flash:, clear host *, clear aaa *,'
      + ' clear ip sla *, clear snmp *, clear logging *, clear tcp *, clear ntp *, clear lldp counters, access-enable *, ping ip <IP>, ping <IP> timeout *, ping <IP> df-bit, ping <IP> df-bit *, ping <IP> data *,'
      + ' traceroute ip <IP>, traceroute <IP> numeric, traceroute <IP> probe *, traceroute <IP> timeout *, traceroute <IP> ttl *, traceroute <IP> port *, show running-config brief, show running-config full, show running-config linenum,'
      + ' show running-config class-map, show running-config policy-map,'
      + ' who, terminal full-help, terminal no full-help, enable view, enable view *, disable <NUM:level>, configure terminal lock, configure terminal revert *, configure confirm,'
      + ' configure revert *, auto secure, auto secure *, clear interface <IF>, name-connection, systat,'
      + ' systat all, rsh *, reload warm, reload warm *, reload /noverify *, reload /verify *',
  },
  switch: {
    show: 'system mtu, etherchannel load-balance, etherchannel detail, etherchannel protocol, etherchannel <NUM:n> summary, etherchannel <NUM:n> detail, etherchannel <NUM:n> port, etherchannel <NUM:n> port-channel,'
      + ' udld *, mac address-table learning, mac address-table learning *, mac address-table notification *, mac address-table move update, mac access-group, mac access-group *, lacp internal, lacp counters, lacp sys-id, lacp <NUM:n> *,'
      + ' pagp *, interfaces pruning, interfaces counters trunk, interfaces <IF> pruning, interfaces <IF> counters trunk, ip igmp snooping, ip igmp snooping *, ip igmp profile, mls qos *, auto qos, auto qos *, errdisable detect,'
      + ' errdisable flap-values, ip source binding, ip source binding *, ip verify source, ip verify source *, ip arp inspection *, ip dhcp snooping database, ip dhcp snooping database *, ip dhcp snooping statistics *, ip device tracking *,'
      + ' arp access-list, dot1x interface *, dot1x statistics, dot1x all *, authentication sessions *, authentication interface *, authentication registrations, authentication statistics, mab *, env fan, env power, env power *, env rps,'
      + ' env stack, env temperature, env temperature *, controllers cpu-interface, controllers power inline *, controllers tcam, controllers utilization, vtp counters, vtp devices, vtp interface, vtp interface *, platform *,'
      + ' link state group, link state group *, spanning-tree interface <IF> detail, spanning-tree interface <IF> cost, spanning-tree interface <IF> state, spanning-tree interface <IF> priority, spanning-tree interface <IF> rootcost,'
      + ' spanning-tree interface <IF> active, spanning-tree interface <IF> inconsistency, spanning-tree active *, spanning-tree pathcost method, spanning-tree backbonefast, spanning-tree uplinkfast, spanning-tree summary totals,'
      + ' spanning-tree mst <NUM:n>, spanning-tree mst <NUM:n> *, spanning-tree mst interface *, spanning-tree mst detail, switch *, monitor session *, storm-control *, port-security interface <IF> address, port-security vlan, flowcontrol, flowcontrol *, power inline police,'
      + ' idprom *, psp *, setup express, ipv6 interface, ipv6 interface *, ipv6 neighbors, ipv6 neighbors *, ipv6 route, ipv6 route *, ipv6 access-list, ipv6 access-list *, ipv6 mld snooping, ipv6 mld snooping *, ipv6 traffic, ipv6 dhcp *,'
      + ' macro auto *,'
      + ' interfaces transceiver properties, interfaces <IF> transceiver properties, interfaces <IF> counters etherchannel, interfaces counters etherchannel, vlan internal usage,'
      + ' vlan remote-span, vlan mtu, vlan ifindex, vlan group, vlan group *, vlan dot1q tag native, vmps, vmps statistics, sdm prefer default, sdm prefer lanbase-routing, sdm prefer qos,'
      + ' sdm prefer dual-ipv4-and-ipv6 *, ipv6 snooping *, ipv6 nd *, ipv6 dhcp guard *,'
      + ' vlan access-map, vlan access-map *, vlan filter, vlan filter *, vlan private-vlan, vlan private-vlan type, l2protocol-tunnel, l2protocol-tunnel *, ip protocols, ip route *, ip cef, ip cef *, ip ospf, ip ospf *, ip eigrp *, ip rip *,'
      + ' ip bgp, ip bgp *, ip pim *, ip mroute, ip mroute *, ip igmp groups, ip igmp groups *, ip igmp interface, ip igmp interface *, ip vrf, ip vrf *, ip prefix-list, ip prefix-list *, ip policy, ip local policy, route-map, route-map *,'
      + ' standby, standby brief, standby *, ip dhcp binding, ip dhcp binding *, ip dhcp pool, ip dhcp pool *, ip dhcp conflict, ip dhcp server statistics, adjacency, adjacency *, ip redirects, ip irdp',
    config: 'mac address-table learning vlan *, mac address-table notification *, mac address-table move update, spanning-tree pathcost method *, spanning-tree etherchannel guard misconfig, spanning-tree transmit *,'
      + ' spanning-tree portfast bpdufilter default, ip igmp snooping, ip igmp snooping *, ip igmp profile *>igmpprof, mls qos map *, mls qos srr-queue *, mls qos queue-set *, mls qos aggregate-policer *, mls qos rewrite *, ip source binding *, arp access-list *>arpacl, ip arp inspection filter *, ip arp inspection log-buffer *,'
      + ' ip device tracking, ip device tracking *, ip dhcp pool <WORD:name>>dhcp, ip dhcp excluded-address *, vtp pruning, vtp mode off, vtp file *, vtp interface *, udld message *, link state *, power inline consumption *,'
      + ' errdisable flap-setting *, authentication mac-move permit, authentication critical *, authentication command *, dot1x critical *, dot1x guest-vlan *, dot1x credentials *, dot1x supplicant *, ipv6 mld snooping, ipv6 mld snooping *, ipv6 access-list *>acl6, mvr, mvr *, queue-set *, small-frame *,'
      + ' network-policy profile *, macro name *, macro global *, macro auto *,'
      + ' vtp password <WORD:p> hidden, vtp password <WORD:p> secret, vtp mode server vlan, vtp mode server mst, vtp mode server unknown, vtp mode client vlan, vtp mode client mst, vtp mode client unknown,'
      + ' vtp mode transparent vlan, vtp mode transparent mst, vtp mode transparent unknown, vtp mode off vlan, vtp mode off mst, vtp mode off unknown, spanning-tree vlan <VLIST> root primary diameter *,'
      + ' spanning-tree vlan <VLIST> root secondary diameter *, ip dhcp snooping information option allow-untrusted, ip dhcp snooping information option format *, mac address-table aging-time <NUM:s> vlan *, vmps *,'
      + ' ipv6 nd raguard policy *>v6ra, ipv6 dhcp guard policy *>v6guard,'
      + ' router ospf <NUM:pid>>ospf2, router ospf <NUM:pid> vrf *>ospf2, router eigrp <NUM:n>>eigrp, router eigrp <WORD:name>>eigrpn, router rip>rip, router bgp <NUM:n>>bgp, ip multicast-routing, ip multicast-routing distributed, ip prefix-list *,'
      + ' route-map *>rmap, ip vrf *>vrf, ip local policy *, ip classless, ip subnet-zero, ip default-network *, ip forward-protocol *, ip as-path *, ip community-list *, ip pim *, ip cef distributed, ipv6 unicast-routing, ipv6 route *,'
      + ' ipv6 router ospf <NUM:pid>>ospf6, ipv6 router rip *>rip6, ipv6 router eigrp *>eigrp6, vlan access-map *>vacl, vlan filter *, vlan dot1q tag native, vlan internal allocation policy descending, l2protocol-tunnel cos *',
    if: 'lldp tlv-select *, spanning-tree mst <NUM:n> cost *, spanning-tree mst <NUM:n> port-priority *, switchport priority *, switchport backup *, switchport host, switchport autostate *, switchport block multicast, mls qos cos *, mls qos dscp-mutation *, mls qos vlan-based, auto qos *,'
      + ' priority-queue out, ip arp inspection limit *, ip verify source *, ip igmp *, snmp trap mac-notification *, udld port aggressive, udld port disable, link state *, speed auto *, queue-set *, pagp *, vtp, mvr *, small-frame *, location *,'
      + ' mab eap, ip device tracking *, ip admission *, macro *, network-policy *,'
      + ' channel-protocol pagp, power inline *, mls qos trust device *, mls qos trust cos pass-through dscp, ipv6 snooping, ipv6 snooping *, ipv6 nd raguard, ipv6 nd raguard *, ipv6 nd inspection, ipv6 nd inspection *, ipv6 dhcp guard,'
      + ' ipv6 dhcp guard *,'
      + ' switchport mode private-vlan host, switchport mode private-vlan promiscuous, switchport private-vlan host-association *, switchport private-vlan mapping *, switchport mode dot1q-tunnel, l2protocol-tunnel, l2protocol-tunnel *,'
      + ' ip address <IP> <MASK>, ip address <IP> <MASK> secondary, ip address dhcp, ip helper-address <IP>, ip proxy-arp, ip local-proxy-arp, ip redirects, ip unreachables, ip directed-broadcast, ip route-cache, ip route-cache *, ip ospf *,'
      + ' ip pim *, ip rip *, ip split-horizon, ip split-horizon *, ip summary-address *, ip authentication *, ip hello-interval *, ip hold-time *, ip bandwidth-percent *, ip vrf forwarding *, ip policy route-map *,'
      + ' ip access-group <WORD:acl> out, ip irdp, ip irdp *, ip tcp adjust-mss *, ip dhcp relay information trusted, standby *, vrrp *, private-vlan mapping *',
    vlan: 'private-vlan primary, private-vlan community, private-vlan isolated, private-vlan association *, state active, state suspend, shutdown, remote-span, mtu <NUM:n>, media *, said *, bridge *, parent *',
    exec: 'traceroute mac *, udld reset, no debug *, clear lacp *, clear pagp *, clear vtp counters, clear dot1x *, clear authentication *, clear mac address-table notification *, clear mac address-table move *, clear ip arp inspection *,'
      + ' clear ip igmp snooping *, renew ip dhcp snooping database, renew ip dhcp snooping database *, dot1x initialize *, dot1x re-authenticate *, dot1x test *, ping <IP> repeat *, ping <IP> size *, ping <IP> source *, traceroute <IP> source *,'
      + ' clear ip route *, clear ip ospf *, clear ip eigrp *, clear ip bgp *, clear ip mroute *, clear ip igmp group, clear ip igmp group *, clear ip dhcp binding *, clear ip dhcp conflict *, clear ip dhcp server statistics, clear l2protocol-tunnel counters,'
      + ' vtp primary, vtp primary force, vtp primary vlan, vtp primary vlan force, vtp primary mst, vtp primary mst force',
  },
  router: {
    show: 'ip rip database, ip rip database *, ip ospf border-routers, ip ospf virtual-links, ip ospf statistics, ip ospf statistics *, ip ospf events, ip ospf events *, ip ospf rib, ip ospf max-metric, ip ospf traffic, ip ospf traffic *,'
      + ' ip ospf summary-address, ip ospf request-list, ip ospf retransmission-list, ip eigrp interfaces, ip eigrp interfaces *, ip eigrp traffic, ip eigrp accounting, ip eigrp events, ip eigrp timers, ip eigrp topology *, ip eigrp neighbors *,'
      + ' ip arp <IF>, arp <IF>, ipv6 route summary, ipv6 route ospf, ipv6 route eigrp, ipv6 route rip, ipv6 route bgp, ipv6 route isis, ipv6 route interface *, ipv6 ospf, ipv6 ospf *, ipv6 eigrp *, ipv6 rip, ipv6 rip *, ipv6 cef, ipv6 cef *,'
      + ' ipv6 dhcp, ipv6 dhcp binding, ipv6 dhcp interface, ipv6 dhcp interface *, ipv6 dhcp relay *, ipv6 dhcp conflict, ipv6 prefix-list, ospfv3 *, eigrp *, crypto map, crypto map *, crypto session, crypto session *, crypto isakmp policy,'
      + ' crypto isakmp key, crypto isakmp peers, crypto isakmp profile, crypto isakmp sa *, crypto ipsec transform-set, crypto ipsec security-association *, crypto ipsec profile, crypto ipsec policy, crypto ipsec sa *, crypto ikev2 *,'
      + ' crypto engine *, ip flow top-talkers, ip flow *, ip cache, ip cache flow, ip cache *, flow exporter, flow exporter *, flow interface, flow interface *, flow record, flow record *, flow monitor *, zone security, zone security *,'
      + ' zone-pair security, zone-pair security *, policy-map type *, policy-firewall *, ip inspect *, ip port-map, ip port-map *, bootvar, diag, module, pppoe session, pppoe *, controllers *, cellular *, ip local pool, ip local pool *, bgp *,'
      + ' ip bgp neighbors, ip bgp neighbors *, ip bgp paths, ip bgp rib-failure, ip bgp regexp *, ip bgp vpnv4 *, ip bgp <IP>, route-map, route-map *, vrf, vrf *, ip vrf, ip vrf *, bfd *, ip igmp *, ip mroute, ip mroute *, ip pim *, ip nhrp,'
      + ' ip nhrp *, dmvpn, dmvpn *, mpls *, ip nat translations total, ip nat translations tcp, ip nat translations udp, ip nat translations icmp, ip nat translations inside *, ip nat translations outside *, ip nat translations vrf *,'
      + ' ip dhcp database, ip dhcp import, ip dhcp relay *, ip dhcp binding <IP>, ip dhcp pool <WORD:name>, standby all, standby neighbors, standby <IF>, standby <IF> brief, vrrp all, vrrp interface *, glbp, glbp <IF>, frame-relay *, ppp *,'
      + ' dialer, dialer *, isdn *, control-plane *, ip admission *, webvpn *, udp, ip protocols summary, ip protocols vrf *, ip route rip, ip route isis, ip route odr, ip route ospf *, ip route eigrp *, ip route bgp *, ip route vrf *,'
      + ' ip route supernets-only, ip route track-table, ip route list *, ip route repair-paths, ip route <IP> longer-prefixes, ip route <IP> <MASK> longer-prefixes, ip cef *, track *, voice *, dial-peer *, call *, ip virtual-reassembly,'
      + ' ip virtual-reassembly *, hosts *, monitor *, isis *, ip prefix-list *, ip policy *, ip name-server,'
      + ' ip bgp cidr-only, ip bgp community *, ip bgp dampening *, ip bgp filter-list *, ip bgp inconsistent-as, ip bgp peer-group *, ip bgp quote-regexp *, ip bgp route-map *, ip bgp all *, ip bgp ipv4 *,'
      + ' ip bgp ipv6 *, ip bgp update-group, ip bgp replication, ip bgp <IP> *, ip bgp <IP> <MASK>, ip route mobile, ip route dhcp, ip route profile, ip route tag *, ip ospf database database-summary,'
      + ' ip ospf database asbr-summary *, ip ospf database nssa-external, ip ospf database nssa-external *, ip ospf database opaque-area, ip ospf database opaque-area *,'
      + ' ip ospf database external *, ip ospf database summary *, ip ospf database router *, ip ospf database network *, ip ospf database self-originate, ip ospf database adv-router *, ip ospf sham-links,'
      + ' ip ospf flood-list, ip ospf flood-list *, ip ospf timers *, ip ospf mpls *, ip nbar *, ip accounting, ip accounting *, ip dns *, ip local policy, ip rpf *, ip msdp *, ip rsvp *, ip as-path-access-list,'
      + ' ip as-path-access-list *, ip community-list, ip community-list *, ip extcommunity-list, ip extcommunity-list *, ip nat nvi *, ip tcp *, ip rtp *, ip ips *, ip sla application, ip sla group *,'
      + ' ip sla enhanced-history *, ip arp vrf *, arp vrf *, ipv6 general-prefix, ipv6 routers, ipv6 routers *, ipv6 static, ipv6 static *, ipv6 nat *, ipv6 pim *, ipv6 mroute, ipv6 mroute *, ipv6 mld *,'
      + ' ipv6 prefix-list *, ipv6 tunnel, ipv6 inspect *, ipv6 virtual-reassembly *, ipv6 policy, ipv6 nd *, ipv6 snooping *, adjacency, adjacency *, cef, cef *, disk0:, disk1:, slot0:, usbflash0:,'
      + ' redundancy *, secure bootset, queueing, queueing *, queue *, traffic-shape, traffic-shape *, compress, compress *, policy-map <WORD:name>, policy-map interface <IF> *, policy-map session *, backup, bridge,'
      + ' bridge *, gateway, sip-ua *, telephony-service, telephony-service *, ephone, ephone *, vpdn, vpdn *, l2tun, l2tun *, crypto gdoi, crypto gdoi *, crypto ipsec client *, crypto call *, crypto eli,'
      + ' crypto mib *, standby redirect, standby redirect *, standby delay, standby delay *, standby capability, vrrp <IF>, glbp all, glbp <IF> *, warm-reboot, waas *, environment *, facility-alarm *,'
      + ' hw-module *, license udi, license all, license feature, license detail, license detail *, license file, license status, license statistics, license evidence, license agent *, oer *, pfr *, call-home,'
      + ' call-home *, auto *, dot11 *, appfw *, rtr *, ntp packets, monitor capture *, monitor event-trace *, performance *, object-group, object-group *, interfaces <IF> precedence, interfaces <IF> rate-limit,'
      + ' interfaces rate-limit, interfaces <IF> crb, interfaces crb, interfaces irb',
    config: 'config-register *, ipv6 router eigrp *>eigrp6, ipv6 router rip *>rip6, ipv6 prefix-list *, ipv6 route vrf *, ipv6 route static *, ipv6 multicast-routing, ipv6 source-route, ipv6 host *, ipv6 hop-limit *, ipv6 icmp *,'
      + ' ipv6 neighbor *, ipv6 general-prefix *, ipv6 inspect *, ipv6 local *, ipv6 nat *, ipv6 dhcp database *, ip multicast-routing, ip multicast-routing *, ip vrf *>vrf, vrf definition *>vrf, mpls *, ip inspect *,'
      + ' zone-pair security *>zonepair, policy-map type inspect *>pmap, parameter-map type *>params, crypto ikev2 proposal *>ikeprop, crypto ikev2 policy *>ikepol, crypto ikev2 profile *>ikeprof, crypto ikev2 keyring *>ikering,'
      + ' crypto ikev2 *, crypto keyring *>keyring, crypto dynamic-map *>cryptomap, crypto engine *, crypto logging *, crypto identity *, ip dns *, ip flow-export *, ip flow-cache *, ip flow-top-talkers, ip as-path *, ip community-list *,'
      + ' ip default-network *, ip classless, ip subnet-zero, ip forward-protocol *, ip bootp server, ip route vrf *, ip route static *, ip route <IP> <MASK> dhcp, ip route <IP> <MASK> dhcp *, ip route <IP> <MASK> <IF> dhcp, ip local policy *,'
      + ' ip nat service *, ip nat log *, ip nat create *, ip nat portmap *, ip wccp *, ip gratuitous-arps, ip reflexive-list *, router isis>isis, router isis *>isis, router odr, router ospf <NUM:pid> vrf *, interface Port-channel <NUM:n>,'
      + ' interface Dialer <NUM:n>, interface Multilink <NUM:n>, interface Virtual-Template <NUM:n>, interface BVI <NUM:n>, interface <SIF:soft>, interface Null <NUM:n>, ipv6 route <PFX6:p> Null0, ipv6 route <PFX6:p> Null0 <NUM:ad>, ipv6 route <PFX6:p> Null <NUM:n>, bridge *, dialer-list *, dialer *, voice *, dial-peer voice *>dialpeer, isdn *, control-plane, redundancy,'
      + ' warm-reboot, access-list compiled, access-list rate-limit *, arp <IP> *, frame-relay *, vpdn enable, vpdn-group *, webvpn *, multilink *, hw-module *, sip-ua, license boot *, license accept *, license udi *,'
      + ' object-group network *>objnet, object-group service *>objsrv, flow record *>flowrec, router eigrp <WORD:name>>eigrpn, secure boot-image, secure boot-config, secure boot-config *,'
      + ' ip nat inside source route-map *, ip nat source *, ip nat inside destination *, ip nat settings *, ip cef load-sharing *, ip cef accounting *, ip cef distributed, ip mroute *,'
      + ' ip msdp *, ip pim *,'
      + ' ip bgp-community new-format, ip accounting-list *, ip accounting-threshold *, ip accounting-transits *, ip rsvp *, ip ips *, ip extcommunity-list *, ip flow-capture *, ip flow-egress *,'
      + ' ipv6 flow-export *, ipv6 cef accounting *, monitor session *, bfd slow-timers *, bfd-template single-hop *>bfdt, bfd-template multi-hop *>bfdt, bfd map *, warm-reboot *, ip ddns update method *>ddns,'
      + ' call-home, ip sla group schedule *, ip sla logging traps, ip sla reset, ip sla low-memory *, appfw *, busy-message *, crypto gdoi group *>gdoi, map-class frame-relay *>mapclass, map-class dialer *>mapclass',
    if: 'ipv6 eigrp *, ipv6 rip *, ospfv3 *, ip rip *, ip authentication *, ip hello-interval *, ip hold-time *, ip bandwidth-percent *, ip split-horizon, ip split-horizon *, ip nhrp *, ip inspect *, ip vrf *, vrf forwarding *, bfd interval *, bfd echo,'
      + ' ipv6 mtu *, ipv6 nd prefix *, ipv6 nd ra interval *, ipv6 nd ra lifetime *, ipv6 nd router-preference *, ipv6 nd dad *, ipv6 nd ns-interval *, ipv6 nd reachable-time *, ipv6 redirects, ipv6 unreachables, ipv6 policy *,'
      + ' ipv6 verify *, ipv6 inspect *, ipv6 nat, ipv6 nat *, ipv6 dhcp relay *, ipv6 dhcp client *, ipv6 flow *, ipv6 mld *, ipv6 pim *, ipv6 virtual-reassembly, ipv6 virtual-reassembly *, ipv6 tcp *, ipv6 summary-address *,'
      + ' ipv6 hello-interval *, ipv6 hold-time *, ipv6 authentication *, ipv6 bandwidth-percent *, pppoe enable, pppoe enable *, pppoe-client *, ip virtual-reassembly, ip virtual-reassembly *, ip route-cache, ip route-cache *, ip flow egress,'
      + ' ip flow monitor *, ip accounting *, mpls *, bridge-group *, channel-group *, backup *, random-detect, random-detect *, fair-queue, fair-queue *, tx-ring-limit *, ip dhcp client *, ip dhcp relay source-interface *,'
      + ' auto qos, auto qos *, ip ospf retransmit-interval *, ip ospf transmit-delay *, ip ospf demand-circuit, ip ospf database-filter *, ip ospf flood-reduction, ip ospf bfd, ip ospf ttl-security *, ip ospf prefix-suppression, ip ospf shutdown, ip multicast *,'
      + ' ip mask-reply, ip broadcast-address *, ip load-sharing *, ip address negotiated, ip address pool *, ip address dhcp *, ip wccp *, ip nbar *, ip admission *, ip tcp header-compression, ip tcp header-compression *, ip tcp compression-connections *, dialer *, ppp *,'
      + ' peer *, isis *, ip router isis, ip router isis *, rate-limit *, traffic-shape *, dampening, mac-address *, max-reserved-bandwidth *, bandwidth receive *, bandwidth inherit,'
      + ' ip helper-address <IP> redundancy *, ip helper-address global *, ip helper-address vrf *, ip ospf network non-broadcast, ip ospf network point-to-multipoint,'
      + ' ip ospf network point-to-multipoint non-broadcast, ip ospf authentication null, ip ospf bfd disable, ip ospf dead-interval minimal *, ip ospf demand-circuit *, ip ospf lls *, ip ospf resync-timeout *,'
      + ' ip ospf multi-area *, ip ospf fast-reroute *, ip ospf ttl-security, ipv6 address autoconfig default, ipv6 address dhcp *, ipv6 address <WORD:name> <PFX6:p>, ipv6 address <WORD:name> <PFX6:p> eui-64,'
      + ' ip ips *, ip cgmp, ip cgmp *, ip ddns update *, ip mobile *, ip rsvp *, ip dampening-change *, ip next-hop-self *, ip bgp *, ip rtp *, ip auth-proxy *, ip dhcp smart-relay, flow-sampler *, xconnect *,'
      + ' ip nat allow-static-host, ipv6 snooping, ipv6 snooping *, ipv6 nd inspection, ipv6 nd inspection *, dialer-group *',
    exec: 'tclsh, tclsh *, clear ipv6 ospf *, clear ipv6 rip *, clear ipv6 eigrp *, clear ipv6 route *, clear ipv6 dhcp *, clear ipv6 traffic, clear zone-pair *, clear ip bgp *, clear ip eigrp *, clear ip cache, clear ip flow *,'
      + ' clear ip igmp *, clear ip inspect *, clear ip mroute *, clear ip nhrp, clear ip nhrp *, clear ip pim *, clear ip traffic, clear ip admission *, clear ip prefix-list *, clear pppoe *, clear frame-relay *, clear vrrp *, clear bgp *,'
      + ' clear isis *, no debug ip rip, no debug ip rip *, no debug ip eigrp, no debug ip eigrp *, no debug ip nat, no debug ip nat *, no debug ip packet, no debug ip packet *, no debug ip icmp, no debug ip routing, no debug ip dhcp *,'
      + ' no debug ip bgp, no debug ip bgp *, no debug ipv6 *, no debug arp, no debug interface *, no debug crypto *, no debug ppp *, no debug standby, no debug standby *, no debug dhcp, no debug dhcp *, no debug aaa *, no debug radius,'
      + ' no debug radius *, no debug tacacs, no debug tacacs *, no debug eigrp *, no debug ip ospf events, no debug ip ospf packet,'
      + ' ping vrf *, ping mpls *, ping ipv6 <IP6:a> repeat *, ping ipv6 <IP6:a> size *, ping ipv6 <IP6:a> timeout *, ping ipv6 <IP6:a> source <NH6:src> repeat *, ping ipv6 <IP6:a> source <NH6:src> size *, ping <IP6:a> repeat *, ping <IP6:a> size *, ping <IP6:a> source <NH6:src> repeat *, ping <IP6:a> source <NH6:src> size *, ping <IP6:a> timeout *, ping <IP6:a> data *, traceroute vrf *, traceroute mpls *,'
      + ' clear ip nat statistics, clear ip accounting, clear ip accounting *, clear ip nbar *, clear ip msdp *, clear ip rtp *, clear adjacency, clear cef *, no monitor capture *,'
      + ' monitor event-trace *, ttcp, ttcp *, mrinfo *, mstat *, mtrace *',
    ospf: 'redistribute *, area <AREA:area> nssa *, area <AREA:area> filter-list *, distribute-list *, compatible *, capability *, default-metric *, prefix-suppression, ttl-security *, discard-route *, domain-tag *, limit *, max-lsa *,'
      + ' max-metric router-lsa *, nsf *, mpls *',
    'if-ghost': 'encapsulation ppp, encapsulation hdlc, encapsulation frame-relay, encapsulation frame-relay *, ip unnumbered Loopback <NUM:n>, ip unnumbered Vlan <NUM:n>, ip unnumbered Dialer <NUM:n>, clock rate *, tunnel bandwidth *, tunnel tos *, tunnel ttl *',
  },
};

/** What the note adds for some of them: [a beginning of the command, the sentence], by device and prompt. */
export const ALSO_WHY = {
  switch: {
    vlan: [[/^(shutdown|mtu)/, 'At this prompt it acts on the VLAN, not on a port.']],
    config: [[/^ipv6 (unicast-routing|route)/, 'On this switch IPv6 routing needs another memory template first: sdm prefer dual-ipv4-and-ipv6 default, and a restart.']],
    if: [[/^(ip (address|helper|proxy|local-proxy|redirects|unreachables|directed|route-cache|ospf|pim|rip|split|summary|authentication|hello|hold|bandwidth|vrf|policy|access-group|irdp|tcp|dhcp relay)|standby|vrrp|private-vlan mapping)/,
      'It belongs on an interface with an IP address: a VLAN interface, or a port after "no switchport".']],
  },
};
