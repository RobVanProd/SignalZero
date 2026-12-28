// What may stand behind the words of a command that the consoles only note ("is valid IOS but is not simulated here"). Without it
// "ip ssh verson 2" was called valid like "ip ssh version 2", and whoever learns the commands takes a slip for the right spelling.
// From memory and Cisco's command references, compared with lines that people typed on real devices (docs/SIMULATION_MODEL.md).
// Written like the commands themselves: (a|b) one of them, [a] or nothing, ; the next possibility, <1-15> a number in this range,
// <LINE> free text, * something that is not checked, and then the note says so. ALL is a typed asterisk.

const M = {
  PORT: '(<IF>|<SIF>|Vlan <VLAN>|Loopback <NUM>|Tunnel <NUM>|Port-channel <NUM>|Dialer <NUM>|BVI <NUM>)',
  LEVEL: '(<0-7>|alerts|critical|debugging|emergencies|errors|informational|notifications|warnings)',
  METHOD: '(group (radius|tacacs+|ldap|<WORD>)|local|local-case|enable|line|none|krb5|krb5-telnet|if-needed|if-authenticated|passwd-expiry|cache <WORD>)',
  ACCOUNT: '(start-stop|stop-only|none) [broadcast] [group (radius|tacacs+|<WORD>)]',
  RSA: '(general-keys|usage-keys|signature|encryption|exportable|redundancy|label <WORD>|modulus <360-4096>|on <WORD>|storage <WORD>)',
  CIPHER: '(esp-aes [128|192|256]|esp-3des|esp-des|esp-null|esp-seal|esp-gcm [128|192|256]|esp-gmac [128|192|256]|esp-md5-hmac|esp-sha-hmac|esp-sha256-hmac|esp-sha384-hmac|esp-sha512-hmac|ah-md5-hmac|ah-sha-hmac|ah-sha256-hmac|ah-sha384-hmac|ah-sha512-hmac|comp-lzs)',
  RADIUS: '(key [0|6|7] <LINE>|(auth-port|acct-port|timeout|retransmit) <NUM> [*]|(non-standard|test|backoff|alias|pac) [*])',
  LINES: '(lat|mop|nasi|pad|rlogin|ssh|telnet|udptn|v120|acercon|lapb-ta)',
  PINGS: '(data|df-bit|repeat|size|source|timeout|validate|verbose|tos|dscp|ingress)',
  DEBUG: '(aaa|adjacency|arp|async|atm|authentication|autoupgrade|bfd|bgp|bridge|call|call-home|callback|ccsip|cdp|cef|cellular|chat|clns|cns|condition|confmodem|crypto|dhcp|dialer|dlsw|dmvpn|dot11|dot1x|dtp|eap|eigrp|eou|ephone|errdisable|etherchannel|ethernet|ethernet-controller|'
    + 'event|fax|flow|frame-relay|glbp|h225|h245|h323|http|igmp|interface|ip|ipc|ipv6|isdn|isis|kerberos|kron|l2tp|lacp|lapb|ldap|license|link|list|lldp|mab|macsec|matm|mgcp|mls|modem|monitor|mpls|nat64|netconf|netdr|nhrp|ntp|pagp|parser|platform|pm|policy-firewall|port-security|ppp|pppoe|'
    + 'privilege|qos|radius|redundancy|rtr|sccp|serial|snmp|spanning-tree|ssl|standby|sw-vlan|tacacs|telnet|template|tftp|track|trustsec|tunnel|udld|vlan|vmps|voice|voip|vpdn|vpm|vrf|vrrp|vtemplate|wccp|webvpn|x25|zone) [*]; all',
  IPS: '<IP> [<IP> [<IP> [<IP> [<IP> [<IP> [<IP> [<IP>]]]]]]]',
  ROUTES: '[(metric|route-map|tag|subnets|match|metric-type|level-1|level-2|level-1-2) [*]]',
  STAMP: '(msec|localtime|show-timezone|year)',
  STORM: '<PCT> [<PCT>]; (bps|pps) <WORD> [<WORD>]',
  CAUSE: '(all|arp-inspection|bpduguard|channel-misconfig|dhcp-rate-limit|dtp-flap|gbic-invalid|inline-power|l2ptguard|link-flap|loopback|mac-limit|pagp-flap|port-mode-failure|pppoe-ia-rate-limit|psecure-violation|psp|security-violation|sfp-config-mismatch|small-frame|storm-control|udld|unicast-flood|vmps)',
};

export const BEHIND = {
  both: {
    config: {
      username: '<WORD>; <WORD> [privilege <0-15>] (secret|password) [0|5|7] <LINE>; <WORD> privilege <0-15>; <WORD> view <WORD> [(secret|password) [0|5|7] <LINE>]; <WORD> (nopassword|noescape|nohangup|nocallback-verify|dnis);'
        + '<WORD> (access-class|autocommand|user-maxlinks|one-time|algorithm-type|aaa|callback-dialstring|callback-line|callback-rotary|ftp-directory|mac|serial-number) *; <WORD> privilege <0-15> (nopassword|view <WORD>)',
      'enable secret': '[level <1-15>] [0|5] <LINE>',
      'enable password': '[level <1-15>] [0|7] <LINE>',
      'logging buffered': '<4096-2147483647>; [<4096-2147483647>] {LEVEL}; (discriminator|filtered|xml) *',
      'logging console': '{LEVEL}; guaranteed; filtered; xml; (discriminator|filtered|xml) *',
      'logging monitor': '{LEVEL}; filtered; xml; (discriminator|filtered|xml) *',
      'logging source-interface': '{PORT} [vrf <WORD>]',
      'snmp-server': 'community <WORD> [view <WORD>] [ro|rw] [ipv6 <WORD>] [<WORD>]; host <WORD> [vrf <WORD>] [traps|informs] [version (1|2c|3 (auth|noauth|priv))] <WORD> [udp-port <NUM>] [*]; enable (traps|informs) [*]; (contact|location|chassis-id) <LINE>;'
        + 'packetsize <484-17940>; queue-length <1-5000>; trap-source {PORT}; source-interface (traps|informs) {PORT}; trap-timeout <1-1000>; ifindex persist; view <WORD> <WORD> (included|excluded);'
        + 'group <WORD> (v1|v2c|v3 (auth|noauth|priv)) [context <WORD>] [match (exact|prefix)] [read <WORD>] [write <WORD>] [notify <WORD>] [access [ipv6] <WORD>];'
        + 'user <WORD> <WORD> [remote <WORD> [udp-port <NUM>]] (v1|v2c|v3) [access <WORD>]; user <WORD> <WORD> [remote <WORD> [udp-port <NUM>]] v3 [encrypted] auth (md5|sha) <WORD> [priv (des|3des|aes (128|192|256)) <WORD>] [access <WORD>];'
        + 'engineID (local <WORD>|remote *); trap (link|authentication|timeout) *; system-shutdown; (context|tftp-server-list|manager|inform|file-transfer|drop|ip|usm|password-policy|cache|sparse-tables) *',
      'ip name-server': '<IP> [<IP> [<IP> [<IP> [<IP> [<IP>]]]]]; <IP6> [*]; vrf <WORD> (<IP>|<IP6>) [*]',
      'aaa authentication': '(login|ppp|arap|nasi|sgbp) (default|<WORD>) {METHOD} [{METHOD} [*]]; (enable|dot1x) default {METHOD} [{METHOD} [*]]; attempts login <1-25>; (banner|fail-message|password-prompt|username-prompt) <LINE>; suppress null-username; (eou|onep|token|rejected) *',
      'aaa authorization': '(exec|network|reverse-access|auth-proxy|configuration) (default|<WORD>) {METHOD} [{METHOD} [*]]; commands <0-15> (default|<WORD>) {METHOD} [{METHOD} [*]]; config-commands; console; (cache|credential-download|multicast|prepaid|subscriber-service|template) *',
      'aaa accounting': '(exec|network|connection|system|resource|dot1x|auth-proxy) (default|<WORD>) [{ACCOUNT}]; commands <0-15> (default|<WORD>) [{ACCOUNT}]; (nested|gigawords); (update|suppress|send|delay-start|session-duration|include|jitter|redundancy|identity|multicast) *',
      'radius-server': 'host <WORD> [{RADIUS}]; host <WORD> (auth-port|acct-port|timeout|retransmit) <NUM> {RADIUS}; key [0|6|7] <LINE>; timeout <1-1000>; retransmit <0-100>; deadtime <1-1440>; (challenge-noecho|configure-nas|optional-passwords);'
        + '(attribute|vsa|dead-criteria|source-ports|load-balance|directed-request|domain-stripping|accounting|authorization|authentication|backoff|cache|retry|transaction|unique-ident|local) [*]',
      'tacacs-server': 'host <WORD>; host <WORD> (key [0|6|7] <LINE>|(port|timeout) <NUM> [*]|(single-connection|nat) [*]); key [0|6|7] <LINE>; timeout <1-1000>; (administration|attribute|cache|directed-request|dns-alias-lookup|domain-stripping|packet) [*]',
      'crypto key generate rsa': '{RSA} [{RSA} [{RSA} [*]]]',
      'clock timezone': '<WORD> <-23-23> [<0-59>]',
      'class-map': '[match-all|match-any] <WORD>; type *',
      'boot system': '(rom|flash); (flash|tftp|ftp|rcp|mop|switch) *; <WORD> [<WORD>]',
      'ip host': '<WORD> [<0-65535>] <IP> [<IP> [<IP> [*]]]; <WORD> <IP6> [*]; <WORD> (mx|ns|srv|additional) *; (vrf|view) *',
      alias: '(exec|configure|interface|subinterface|line|router|controller|hub|route-map|map-class|map-list|ipenacl|ipsnacl|crypto-map|dhcp|vlan|address-family|null-interface|cascustom) <WORD> <LINE>',
      track: '<1-1000>; <1-1000> interface {PORT} (line-protocol|ip routing|ipv6 routing); <1-1000> ip route (<IP> <MASK>|<PFX>) (reachability|metric threshold); <1-1000> (ip sla|rtr) <NUM> [reachability|state];'
        + '<1-1000> list (boolean (and|or)|threshold (weight|percentage)); <1-1000> (stub-object|application) [*]; (resolution|timer) *',
      'ip tcp': 'synwait-time <5-300>; window-size <0-1073741823>; (selective-ack|timestamp|ecn); path-mtu-discovery [*]; mss <68-10000>; (chunk-size|queuemax|intercept|keepalive|async-mobility) *',
      'ip ftp': 'username <WORD>; password [0|7] <LINE>; passive; source-interface {PORT}',
      'ip tftp': 'source-interface {PORT}; blocksize <NUM>; boot-interface *',
      service: '(compress-config|config|dhcp|disable-ip-fast-frag|exec-callback|exec-wait|finger|hide-telnet-addresses|internal|linenumber|nagle|old-slip-prompts|pad|password-encryption|password-recovery|pt-vty-logging|sequence-numbers|slave-log|'
        + 'tcp-keepalives-in|tcp-keepalives-out|tcp-small-servers|telnet-zeroidle|udp-small-servers|unsupported-transceiver|call-home); prompt config; counters max age <0-60>; (pad|tcp-small-servers|udp-small-servers|alignment) *',
      'service timestamps': '(debug|log) [uptime|datetime [{STAMP} [{STAMP} [{STAMP} [{STAMP}]]]]]',
      'ip ssh': 'version (1|2); time-out <1-120>; authentication-retries <0-5>; source-interface {PORT}; logging events; port <2000-10000> rotary <1-127> [<1-127>]; rsa keypair-name <WORD>; dh min size <NUM>; break-string <LINE>;'
        + '(dscp|precedence|maxstartups) <NUM>; pubkey-chain; stricthostkeycheck; (server|client) *',
      'login block-for': '<1-65535> attempts <1-65535> within <1-65535>',
      'login on-failure': '(log|trap) [every <1-65535>|log|trap]; every <1-65535>; log every <1-65535> trap; trap log every <1-65535>',
      'login on-success': '(log|trap) [every <1-65535>|log|trap]; every <1-65535>; log every <1-65535> trap; trap log every <1-65535>',
      'login delay': '<1-10>',
      'login quiet-mode': 'access-class <WORD>',
      'banner motd': '<LINE>',
      'banner login': '<LINE>',
      'banner exec': '<LINE>',
      'banner incoming': '<LINE>',
      'logging facility': '(auth|cron|daemon|kern|local0|local1|local2|local3|local4|local5|local6|local7|lpr|mail|news|sys9|sys10|sys11|sys12|sys13|sys14|syslog|user|uucp)',
      'logging history': '{LEVEL}; size <1-500>',
      'aaa group server radius': '<WORD>',
      'aaa group server tacacs+': '<WORD>',
      'aaa session-id': '(common|unique)',
      'time-range': '<WORD>',
      'parser view': '<WORD> [superview]',
      'clock summer-time': '<WORD>; <WORD> (recurring|date) [*]',
      'ntp authentication-key': '<1-4294967295> md5 <WORD> [<NUM>]',
      'ntp trusted-key': '<1-4294967295>',
      'ntp source': '{PORT}',
      'ntp access-group': '[ipv4|ipv6] (peer|query-only|serve|serve-only) <WORD> [kod]',
      'ntp server <IP> key': '<1-4294967295> [*]',
      'ntp server <IP> version': '<1-4> [*]',
      'ntp server <IP> source': '{PORT} [*]',
      'cdp timer': '<5-254>',
      'cdp holdtime': '<10-255>',
      'lldp timer': '<5-65534>',
      'lldp holdtime': '<0-65535>',
      'lldp reinit': '<2-5>',
      'lldp tlv-select': '(mac-phy-cfg|management-address|port-description|port-vlan|system-capabilities|system-description|system-name|4-wire-power-management)',
      'ip http authentication': '(aaa|enable|local|tacacs); aaa *',
      'ip http access-class': '<WORD>; (ipv4|ipv6) <WORD>',
      'ip http port': '<0-65535>',
      'ip http secure-port': '<0-65535>',
      'ip http max-connections': '<1-16>',
      'ip dhcp ping': 'packets <0-10>; timeout <100-10000>',
      'ip domain timeout': '<1-3600>',
      'ip domain retry': '<0-100>',
      'crypto pki trustpoint': '<WORD>',
      'crypto key zeroize': '(rsa|dsa|ec|pubkey-chain) [*]',
      'errdisable recovery cause': '{CAUSE}',
      'errdisable detect cause': '{CAUSE} [*]',
      'port-channel load-balance': '(dst-ip|dst-mac|src-dst-ip|src-dst-mac|src-ip|src-mac)',
      'ip prefix-list': '<WORD> [seq <1-4294967294>] (permit|deny) <PFX> [ge <1-32>] [le <1-32>]; <WORD> description <LINE>; sequence-number',
      'route-map': '<WORD> [permit|deny] [<0-65535>]',
      'ip dhcp excluded-address': '[vrf <WORD>] <IP> [<IP>]',
      'ip pim': '(rp-address|rp-candidate|bsr-candidate|send-rp-announce|send-rp-discovery|rp-announce-filter|autorp|spt-threshold|register-source|register-rate-limit|accept-register|accept-rp|ssm|bidir-enable|dm-fallback|log-neighbor-changes|vrf) [*]',
      'ip forward-protocol': 'udp [<WORD>]; nd; sdns; spanning-tree [*]; turbo-flood [*]',
    },
    if: {
      'service-policy': '(input|output) <WORD>; (history|type) *',
      'carrier-delay': '<0-60>; msec <0-1000>; (up|down) *',
      'media-type': '(auto-select|rj45|sfp|100BaseX|10BaseT|mii)',
      'flowcontrol receive': '(desired|off|on)',
      'hold-queue': '<0-65535> (in|out)',
      'mls qos trust': '(cos|dscp|ip-precedence|device cisco-phone)',
      standby: '[<0-4095>] (ip [<IP> [secondary]]|priority <0-255>|preempt [delay (minimum|reload|sync) <NUM> [*]]|timers [msec] <NUM> [msec] <NUM>|authentication (md5 *|text <WORD>|<WORD>)|(name|mac-address|follow) <WORD>|(ipv6|arp) *);'
        + '[<0-4095>] track (<1-1000> [decrement <1-255>|shutdown]|{PORT} [<1-255>]); version (1|2); delay (minimum|reload) <NUM> [*]; (bfd|sso|use-bia) [*]; (mac-refresh|redirect|redirects) *',
      vrrp: '<1-255> (ip <IP> [secondary]|priority <1-254>|preempt [delay minimum <NUM>]|timers (advertise [msec] <NUM>|learn)|track <1-1000> [decrement <1-255>|shutdown]|authentication (md5 *|text <WORD>|<WORD>)|description <LINE>|shutdown|sso|(name|ipv6) *);'
        + 'delay (minimum|reload) <NUM> [*]',
      'ip pim': '(passive|bsr-border|border|nbma-mode|bidir-enable); (sparse-mode|dense-mode|sparse-dense-mode) [*]; dr-priority <0-4294967294>; query-interval <0-65535> [msec]; neighbor-filter <WORD>; version <1-2>; (state-refresh|redundancy|bidir-neighbor-filter|bfd) [*]',
      'ip igmp': 'version (1|2|3); filter <1-4294967295>; max-groups (<0-4294967294>|action (deny|replace)); (join-group|static-group) (<IP>|ALL|class-map) [*]; helper-address <IP>; (query-interval|querier-timeout|query-max-response-time|last-member-query-interval|last-member-query-count) <NUM>;'
        + '(proxy-service|unidirectional-link|explicit-tracking|v3lite); (access-group|immediate-leave|limit|mroute-proxy|tcn) *',
      'ip summary-address': 'rip <IP> <MASK>; eigrp <1-65535> (<IP> <MASK>|<PFX>) [*]; isis *',
      'ip rip': 'authentication (key-chain <WORD>|mode (md5|text)); (send|receive) version (1 [2]|2 [1]); triggered; v2-broadcast; (advertise|initial-delay) <NUM>',
      'ip authentication': 'mode eigrp <1-65535> md5; key-chain eigrp <1-65535> <WORD>',
      'ip hello-interval': 'eigrp <1-65535> <1-65535>',
      'ip hold-time': 'eigrp <1-65535> <1-65535>',
      'ip bandwidth-percent': 'eigrp <1-65535> <1-999999>',
      'ip split-horizon': 'eigrp <1-65535>',
    },
    exec: {
      'configure replace': '<WORD> [(force|list|time|nolock|revert) [*]]',
      delete: '[/force|/recursive] [/force|/recursive] <WORD>',
      verify: '[/md5] <WORD> [<WORD>]',
      'clock set': '<HMS> (<1-31> <MONTH>|<MONTH> <1-31>) <1993-2035>',
      debug: '{DEBUG}',
      'debug ip': 'icmp; udp; (packet|ospf|rip|eigrp|bgp|nat|dhcp|routing|http|ssh|tcp|policy|igmp|pim|mroute|mrouting|nhrp|inspect|sla|dns|domain|error|cef|cache|flow|ips|rsvp|rtp|security|socket|wccp|verify|scp|admission|auth-proxy|arp|device|multicast|peer|virtual-reassembly|ddns|mhbeat|mobile|mpacket|mrm|msdp|mbgp|mcache|dvmrp|snat|drp|ftp|irdp|rgmp|sd|tacacs|trigger-authentication|urd|subnet|traffic-export) [*]',
      undebug: '{DEBUG}',
      'reload in': '<WORD> [<LINE>]',
      'reload at': '<WORD> [<LINE>]',
      'clear line': '<NUM>; console 0; vty <0-15>; aux 0; tty <NUM>',
      archive: 'config; (config|copy-sw|download-sw|upload-sw|log|tar) *',
      license: '(boot|call-home|clear|comment|install|modify|revoke|right-to-use|save) *',
      crypto: '(ca|call|engine|gdoi|ipsec|isakmp|key|mib|pki|session) *',
      'monitor capture': 'buffer <WORD> [*]; point *; <WORD> *',
      'show snmp': '(chassis|community|contact|context|engineID|group|host|location|mib|pending|sessions|sysobjectid|user|view|stats) [*]',
      telnet: '<WORD>; <WORD> (<0-65535>|bgp|chargen|cmd|daytime|discard|domain|echo|exec|finger|ftp|ftp-data|gopher|hostname|ident|irc|klogin|kshell|login|lpd|nntp|pop2|pop3|smtp|sunrpc|tacacs|talk|telnet|time|uucp|whois|www) [*];'
        + '<WORD> (/debug|/encrypt|/ipv4|/ipv6|/line|/noecho|/route:|/source-interface|/stream|/vrf) [*]',
      'clear mac address-table dynamic': 'address <WORD>; interface {PORT}; vlan <VLAN>',
      'clear port-security': '(all|configured|dynamic|sticky) [*]',
      'clear errdisable interface': '<IF> vlan [*]',
      'clear spanning-tree': '(counters|detected-protocols) [interface {PORT}]',
      'clear ip dhcp snooping': 'binding [*]; (database statistics|statistics)',
    },
    line: {
      password: '[0|7] <LINE>',
      'logging synchronous': 'level (<0-7>|all) [limit <0-2147483647>]; limit <0-2147483647>',
      'transport preferred': '(all|none|{LINES})',
      autocommand: '<LINE>',
      location: '<LINE>',
      databits: '<5-8>',
      parity: '(even|mark|none|odd|space)',
      'flowcontrol software': '(in|out)',
      'flowcontrol hardware': '(in|out)',
      'absolute-timeout': '<0-10000>',
      'session-limit': '<0-4294967295>',
      rotary: '<0-100>',
      authorization: '(exec|arap|reverse-access|commands <0-15>) (default|<WORD>)',
      accounting: '(exec|arap|connection|resource|commands <0-15>) (default|<WORD>)',
      'transport output': '(all|none); {LINES} [{LINES} [*]]',
    },
    dhcp: {
      network: '<IP> [(<MASK>|<LEN>) [secondary]]',
      'default-router': '{IPS}',
      'dns-server': '{IPS}',
      'domain-name': '<WORD>',
      lease: 'infinite; <0-365> [<0-23> [<0-59>]]',
      host: '<IP> [<MASK>|<LEN>]',
      option: '<0-254> [instance <0-255>] (ascii <LINE>|hex <LINE>|ip {IPS})',
      'hardware-address': '<WORD> [<WORD>]',
      'client-identifier': '<WORD>',
      'client-name': '<WORD>',
      'netbios-name-server': '{IPS}',
      'netbios-node-type': '(b-node|h-node|m-node|p-node|<WORD>)',
      bootfile: '<WORD>',
      'next-server': '{IPS}',
    },
    isakmp: {
      authentication: '(pre-share|rsa-encr|rsa-sig|ecdsa-sig)',
      encryption: '(3des|des|aes [128|192|256])',
      hash: '(md5|sha|sha256|sha384|sha512)',
      group: '(1|2|5|14|15|16|19|20|21|24)',
      lifetime: '<60-86400>',
    },
    trans: { mode: '(transport [require]|tunnel)' },
    mst: { instance: '<1-4094> vlan <LIST>', name: '<WORD>', revision: '<0-65535>' },
    radius: { address: '(ipv4|ipv6) <WORD> [(auth-port|acct-port|alias) <WORD> [*]]', key: '[0|6|7] <LINE>', retransmit: '<0-100>', timeout: '<1-1000>' },
    tacacs: { address: '(ipv4|ipv6) <WORD>', key: '[0|6|7] <LINE>', port: '<1-65535>', timeout: '<1-1000>' },
    rip: { network: '<IP>', version: '(1|2)', 'passive-interface': '(default|{PORT})', redistribute: '(connected|static|rip|eigrp <1-65535>|bgp <NUM>|ospf <1-65535>) {ROUTES}', 'default-information': 'originate [*]', 'maximum-paths': '<1-32>', distance: '<1-255> [<IP> <WILD> [<WORD>]]' },
    eigrp: { network: '<IP> [<WILD>]', 'passive-interface': '(default|{PORT})', redistribute: '(connected|static|rip|eigrp <1-65535>|bgp <NUM>|ospf <1-65535>) {ROUTES}', variance: '<1-128>', 'maximum-paths': '<1-32>', distance: 'eigrp <1-255> <1-255>; <1-255> <IP> <WILD> [<WORD>]' },
  },
  switch: {
    exec: {
      'show monitor session': '(<1-66>|all|local|remote) [detail]; range <LIST> [detail]',
      'show storm-control': '(broadcast|multicast|unicast); <IF> [broadcast|multicast|unicast]',
    },
    config: {
      'monitor session': '<1-66> source (interface {PORT} [*]|vlan <LIST> [*]|remote vlan <VLAN>); <1-66> destination (interface {PORT} [*]|remote vlan <VLAN>); <1-66> filter (vlan <LIST> [*]|ip *)',
      'spanning-tree mst': 'configuration; <LIST> (priority <0-61440>|root (primary|secondary) [*]); forward-time <4-30>; hello-time <1-10>; max-age <6-40>; max-hops <1-255>; simulate pvst global',
      'access-list <NUM>': '(permit|deny|dynamic) *; remark <LINE>',
      'mac address-table static': '<WORD> vlan <VLAN> (interface {PORT}|drop)',
      'sdm prefer': '(access|default|routing|vlan|lanbase-routing|qos); dual-ipv4-and-ipv6 (default|routing|vlan)',
      'ip dhcp snooping database': '<WORD>; timeout <0-86400>; write-delay <15-86400>',
      'ip arp inspection validate': '(src-mac|dst-mac|ip) [allow zeros] [src-mac|dst-mac|ip] [src-mac|dst-mac|ip]',
      'ip route': '<IP> <MASK> (<IP>|{PORT} [<IP>]|Null0) [<1-255>] [*]; (vrf|static) *; profile',
      'define interface-range': '<WORD> {PORT} [*]',
    },
    if: {
      'ip ospf': '<1-65535> area <AREA>; cost <1-65535>; priority <0-255>; (hello-interval|dead-interval|retransmit-interval|transmit-delay) <1-65535>; dead-interval minimal hello-multiplier <3-20>; network (broadcast|non-broadcast|point-to-point|point-to-multipoint [non-broadcast]);'
        + 'message-digest-key <1-255> md5 [0|7] <WORD>; authentication [message-digest|null]; authentication-key [0|7] <WORD>; (mtu-ignore|demand-circuit|flood-reduction|bfd|ttl-security|lls|shutdown|resync-timeout) [*]; database-filter all out',
      'ip tcp adjust-mss': '<500-1460>',
      'storm-control broadcast level': '{STORM}',
      'storm-control multicast level': '{STORM}',
      'storm-control unicast level': '{STORM}',
      'mls qos cos': '(<0-7>|override)',
      'switchport priority': 'default <0-7>; extend (cos <0-7>|trust|none)',
      'auto qos': 'voip (cisco-phone|cisco-softphone|trust); trust [cos|dscp]; (video|classify) *',
      'ip arp inspection limit': 'none; rate <0-2048> [burst interval <1-15>]',
      'spanning-tree mst <NUM> cost': '<1-200000000>',
      'spanning-tree mst <NUM> port-priority': '<0-240>',
      'switchport port-security': 'maximum <1-6144> [vlan [*]]; violation (protect|restrict|shutdown [vlan]); mac-address sticky [<WORD> [*]]; mac-address (forbidden <WORD>|<WORD>) [vlan *]; aging (time <0-1440>|static|type (absolute|inactivity))',
      'power inline': '(static|auto) [max <4000-15400>]; never; consumption <4000-15400>; (police|port) [*]',
      dot1x: '(authenticator|both|supplicant|initialize|re-authenticate|reauthentication|default|mac-auth-bypass|critical|webauth) [*]; pae (authenticator|supplicant|both); port-control (auto|force-authorized|force-unauthorized);'
        + 'timeout (quiet-period|tx-period|supp-timeout|server-timeout|reauth-period|auth-period|held-period|ratelimit-period|start-period) (<NUM>|server); (max-req|max-reauth-req) <1-10>; max-start <NUM>;'
        + 'host-mode (single-host|multi-host|multi-domain); guest-vlan [<VLAN>]; auth-fail (vlan <VLAN>|max-attempts <1-10>); control-direction (both|in); violation-mode (protect|restrict|shutdown); (credentials|fallback) <WORD>',
      authentication: 'port-control (auto|force-authorized|force-unauthorized); host-mode (single-host|multi-host|multi-auth|multi-domain); (order|priority) (dot1x|mab|webauth) [dot1x|mab|webauth] [dot1x|mab|webauth];'
        + 'event (fail|no-response|server|linksec) *; periodic; open; timer (reauthenticate|restart|inactivity|unauthorized) *; violation (protect|replace|restrict|shutdown); control-direction (both|in); fallback <WORD>; (linksec|display|command) *',
      'switchport trunk pruning vlan': '<LIST>; none; (add|except|remove) <LIST>',
      'lldp med-tlv-select': '(inventory-management|location|network-policy|power-management)',
      lacp: 'port-priority <0-65535>; rate (fast|normal); max-bundle <1-16>; fast-switchover',
      'srr-queue': 'bandwidth (limit <10-90>|(shape|share) <NUM> <NUM> <NUM> <NUM>)',
    },
  },
  router: {
    config: {
      'ip nat inside source static': '<IP> (<IP>|interface {PORT}) [*]; (tcp|udp) <IP> <NUM> (<IP>|interface {PORT}) <NUM> [*]; network <IP> <IP> (<MASK>|<WORD>) [*]; esp *',
      'ip nat inside source list <WORD> pool': '<WORD> [overload]; <WORD> (vrf|reversible|extendable|oer|mapping-id|match-in-vrf|no-payload) [*]',
      'ip nat outside source': 'static <IP> <IP> [*]; static (tcp|udp) <IP> <NUM> <IP> <NUM> [*]; static network *; (list|route-map) <WORD> pool <WORD> [*]',
      'ip nat pool': '<WORD> [<IP> <IP>] (netmask <MASK>|prefix-length <1-32>) [*]',
      'ip nat translation': '(timeout|tcp-timeout|udp-timeout|dns-timeout|icmp-timeout|finrst-timeout|syn-timeout|pptp-timeout|routemap-entry-timeout|arp-ping-timeout) (<0-2147483647>|never); port-timeout (tcp|udp) <NUM> (<NUM>|never); max-entries *',
      'crypto isakmp': 'policy <1-10000>; key [0|6] <WORD> (address <IP> [<SUBNET>]|hostname <WORD>) [no-xauth]; key [0|6] <WORD> address ipv6 *; enable [*]; identity (address|dn|hostname); keepalive <10-3600> [<2-60>] [on-demand|periodic];'
        + 'nat keepalive <5-3600>; profile <WORD> [*]; invalid-spi-recovery; aggressive-mode disable; fragmentation; (client|peer|xauth|diagnose|call|default) *',
      'crypto ipsec': 'transform-set <WORD> {CIPHER} [{CIPHER} [*]]; security-association (lifetime (seconds <120-86400>|kilobytes (<NUM>|disable))|idle-time <NUM>|(replay|dummy|multi-sn) *); profile <WORD>; df-bit (clear|copy|set);'
        + 'fragmentation (before-encryption|after-encryption); nat-transparency (udp-encapsulation|spi-matching); optional [*]; (client|ipv4-deny|server) *',
      'crypto map': '<WORD> <1-65535> [ipsec-isakmp|ipsec-manual|gdoi]; <WORD> <1-65535> ipsec-isakmp (dynamic <WORD> [discover]|profile <WORD>|discover); <WORD> local-address {PORT}; <WORD> (client|isakmp|redundancy|gdoi) *; ipv6 *',
      'ip local pool': '(default|<WORD>) <IP> [<IP> [*]]',
      'config-register': '<HEX>',
      'ip flow-export': 'destination (<IP>|<WORD>) <1-65535> [*]; source {PORT}; version (1|5 [origin-as|peer-as] [bgp-nexthop]|9 [origin-as|peer-as] [bgp-nexthop]); interface-names; template *',
      'ip flow-cache': 'entries <1024-524288>; timeout (active <1-60>|inactive <10-600>); mpls *',
      'object-group network': '<WORD>',
      'object-group service': '<WORD>',
      'zone-pair security': '<WORD> source (<WORD>|self|default) destination (<WORD>|self|default)',
    },
    if: {
      glbp: '<0-1023> (ip [<IP> [secondary]]|priority <1-255>|preempt [delay minimum <NUM>]|weighting (<1-254> [*]|track *)|load-balancing [host-dependent|round-robin|weighted]|timers ([msec] <NUM> [msec] <NUM>|redirect *)|authentication (md5 *|text <WORD>)|name <WORD>|(ipv6|forwarder|client-cache) *)',
      'auto qos': 'voip [trust] [fr-atm]; trust [*]',
      'ip verify unicast': 'source reachable-via (rx|any) [*]; reverse-path [*]; (notification|vrf) *',
      tunnel: 'source (<IP>|<IP6>|{PORT}|dynamic); destination (<IP>|<IP6>|<WORD>); mode gre (ip|ipv6|multipoint); mode (ipip [decapsulate-any]|ipsec (ipv4|ipv6)|ipv6ip [6to4|isatap|auto-tunnel|6rd]|ipv6|aurp|cayman|dvmrp|eon|iptalk|mpls *|nos|rbscp|udlr|sixrd|auto); key <0-4294967295>; (checksum|sequence-datagrams);'
        + 'path-mtu-discovery [*]; protection ipsec profile <WORD> [*]; (bandwidth|tos|ttl|vrf|route-via|rbscp|6rd|udlr|dscp|entropy|mpls|flow) *',
      'ipv6 ospf': '<1-65535> area <AREA> [instance <0-255>]; cost <1-65535>; priority <0-255>; (hello-interval|dead-interval|retransmit-interval|transmit-delay) <1-65535>; network (broadcast|non-broadcast|point-to-point|point-to-multipoint [non-broadcast]);'
        + '(mtu-ignore|flood-reduction|demand-circuit|shutdown|bfd) [*]; (authentication|encryption|neighbor|database-filter) *',
      'ipv6 dhcp server': '<WORD> [rapid-commit] [preference <0-255>] [allow-hint]; automatic [*]',
      'pppoe enable': 'group <WORD>',
      'pppoe-client': 'dial-pool-number <1-255> [*]; (control-packets|ppp-max-payload) *',
      'ip tcp header-compression': '(ietf-format|iphc-format|passive)',
      ppp: '(authentication|authorization|accounting|chap|pap|eap|ms-chap|ms-chap-v2|ipcp|ipv6cp|lcp|link|loopback|max-bad-auth|max-configure|max-failure|max-terminate|microcode|mru|mtu|multilink|ncp|pfc|acfc|quality|reliable-link|timeout|bridge|direction|dnis|encrypt|bap|bcp|caller|callback|compression|iphc|mppe|predictor) [*]',
    },
    exec: {
      'clear ip route': '<IP> [<MASK>]; ALL; (vrf|dhcp|topology) *',
      'clear crypto': '(sa|session|isakmp|gdoi|ikev2) [*]; (call|engine|ipsec|pki|key) *',
      'clear ip dhcp': '(binding|conflict) (ALL|<IP>); server statistics; (pool|relay|remember|subnet) *',
      'ping <IP> repeat': '<1-2147483647> [{PINGS} [*]]',
      'ping <IP> size': '<36-18024> [{PINGS} [*]]',
    },
    ospf: {
      'default-metric': '<1-16777214>',
      'ttl-security': 'all-interfaces [hops <1-254>]',
      'area <AREA> filter-list': 'prefix <WORD> (in|out)',
      'area <AREA> nssa': '(default-information-originate|no-redistribution|no-summary|translate) [*]',
      'distance ospf': '(external|inter-area|intra-area) <1-255> [(external|inter-area|intra-area) <1-255> [(external|inter-area|intra-area) <1-255>]]',
      timers: 'throttle (spf|lsa [all]) <NUM> <NUM> <NUM>; (lsa arrival|pacing (flood|lsa-group|retransmission)) <NUM>; spf <NUM> <NUM>; (nsf|lsa-group-pacing) *',
      neighbor: '<IP> [(cost|database-filter|poll-interval|priority) *]',
      'summary-address': '<IP> <MASK> [not-advertise|nssa-only|tag <NUM>]',
      redistribute: '(connected|static|rip|odr|mobile) [(subnets|metric|metric-type|route-map|tag|nssa-only) [*]]; (bgp|eigrp|ospf) <1-65535> [(subnets|metric|metric-type|route-map|tag|match|nssa-only) [*]]; (isis|maximum-prefix|vrf) *',
    },
  },
};

/** All lines that a text with brackets stands for: "a (b|c) [d]" is a b, a b d, a c and a c d. */
export function variants(text) {
  const toks = text.replace(/\{(\w+)\}/g, (_, k) => M[k]).match(/[()[\]|;]|[^\s()[\]|;]+/g) || [];
  let i = 0;
  const either = () => { // possibilities up to the closing bracket, or to the end
    const all = [];
    for (;;) {
      let line = [''];
      while (i < toks.length && !/^[)\]|;]$/.test(toks[i])) {
        const t = toks[i++], next = t === '(' ? either() : t === '[' ? ['', ...either()] : [t === '*' ? '<LINE:rest>' : t === 'ALL' ? '*' : t === '<LINE>' ? '<LINE:text>' : t];
        line = line.flatMap(a => next.map(b => `${a} ${b}`.trim()));
      }
      all.push(...line);
      const end = toks[i++];
      if (end !== '|' && end !== ';') return all;
    }
  };
  return [...new Set(either())];
}
