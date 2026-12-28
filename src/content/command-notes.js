// Short interpretations next to a command in the coached terminal. These
// describe what a line tests or changes before the learner sends it.
const notes = {
  enable: 'Move from > to # for privileged inspection and configuration.',
  'configure terminal': 'Enter configuration mode. Subsequent valid edits take effect immediately.',
  end: 'Return to the # prompt to inspect the live result.',
  exit: 'Leave this configuration section before choosing another one.',
  'ipconfig /all': 'Compare the client address, DHCP server, default gateway and DNS server with the site plan.',
  ipconfig: 'Read the address on this adapter. Look for its prefix and gateway.',
  'ipconfig /renew': 'Request a usable lease and compare the returned network settings.',
  'ipconfig /flushdns': 'Discard this client’s cached answers so the next lookup asks again.',
  'show vlan brief': 'Find the untagged access port under its assigned VLAN.',
  'show interfaces status': 'Scan the link state column. A disabled port needs a different fix from a missing cable.',
  'curl -i https://board.example.net/health': 'Request the public listener’s health page. A reply here still leaves the application pool untested.',
  'curl -4 -i https://board.example.net/departures': 'Use IPv4 and show the response status. Look for a serving zone and actual departures.',
  'curl -6 -i https://board.example.net/departures': 'Use only the IPv6 path and show the response status. Check the two lines returned by the service.',
  'show power inline': 'Read the power policy and actual allocation separately. A class 2 phone can reserve 7 W at the switch.',
  'show mac address-table dynamic vlan 30': 'Match the Ethernet MAC from the facilities record to the port where the switch learned it.',
  'curl -i https://clinic.ops.example/rota': 'Print the status and body from the rota. A 401 means this gateway needs a valid session. A 503 can mean the identity service is unavailable.',
  'curl -i https://clinic.ops.example/rounds': 'Read the status at the current desk. The ward needs a 200. Reception should receive a deliberate 403.',
  'show ntp associations': 'Find configured peers. A star beside a peer marks the selected reference. Zero reach means none of the last polls succeeded.',
  'show ntp status': 'Check the chosen clock source and stratum. A local stratum of 16 means the clock is unsynchronized.',
  'show logging': 'Compare local buffering with the remote threshold and collector. An event can be logged locally without leaving the router.',
  'no ntp server 10.42.10.12': 'Remove the retired reference from the active configuration.',
  'ntp server 10.42.10.10': 'Query the approved time server over UDP 123. This exercise speeds up synchronization.',
  'no logging host 10.42.10.12': 'Stop forwarding records to the retired collector.',
  'logging host 10.42.10.10': 'Add the approved syslog destination. This image uses UDP 514.',
  'logging trap notifications': 'Forward levels 0 through 5. Keep informational and debugging records local.',
  'journalctl -u rsyslog -n 6': 'Read six recent records at the receiver. Match the marker IDs with the ones the router sent. This collector copies them into its journal. Many others write them to /var/log/syslog.',
  'show running-config | include ntp|logging': 'Filter the active settings to compare time and logging with the approved change.',
  'show startup-config | include ntp|logging': 'Check the saved time and logging policy the router will load at restart.',
  'copy running-config startup-config': 'Save the current configuration for the next boot. Press Enter to accept the file name. Check the live settings before replacing the saved copy.',
  'power inline auto': 'Let the switch detect a compatible powered device and allocate its requested power.',
  'show interfaces trunk': 'Compare permitted VLANs with those active and forwarding on each uplink.',
  'show spanning-tree vlan 10': 'Check the elected root and which ports forward or discard frames in this VLAN.',
  'show running-config': 'Read the configured policy. Compare it with the observed forwarding state.',
  'show running-config | include ip route': 'Filter the configuration for intended routes. Some may be absent from the active table.',
  'show ip route': 'Read the installed prefixes and next hops. A default catches destinations with no more specific entry.',
  'show ip route ospf': 'Show the routes OSPF actually contributed to the forwarding table.',
  'show ip ospf neighbor': 'Check which peers reached a working adjacency and on which interfaces.',
  'show ip dhcp snooping': 'Read the protected VLANs and the ports that can deliver server replies.',
  'ip dhcp snooping': 'Enable the switch’s DHCP filtering feature. Each protected VLAN and trusted path still needs a policy.',
  'show ipv6 route': 'Check IPv6 forwarding separately. Look for a usable ::/0 entry.',
  'show ipv6 interface brief': 'Compare interface state with the link-local and global IPv6 addresses.',
  'show access-lists': 'Read the IPv4 rules in order. The first match decides the packet’s fate.',
  'show ipv6 access-list': 'Check the IPv6 rule order, including exceptions needed for local delivery.',
  'ip route': 'Read the Linux routes for local networks and the gateway used for everything else.',
  'ip -6 route': 'Look for an IPv6 default learned through a router advertisement.',
  'netplan apply': 'Apply the saved network file to the running system. Recheck the installed route.',
  'dhcpd -t -cf /etc/dhcp/dhcpd.conf': 'Check DHCP file syntax without starting the service. A valid file still needs a live server.',
  'dhcp-lease-list': 'Count assigned addresses and check which pool supplied them.',
  'named-checkzone ops.example /etc/bind/db.ops.example': 'Validate the saved zone before asking the DNS process to use it.',
  'rndc reload': 'Tell the running name server to read the corrected zone. Client caches remain separate.',
  'netsh wlan show interfaces': 'Read association, network name and channel. The client can be associated even with no internet path.',
  'test cable-diagnostics tdr interface g0/1': 'Send a test pulse on the copper pairs. Reflections can reveal an open conductor.',
  'show cable-diagnostics tdr interface g0/1': 'Read the last cable test. Compare the pair states and the distance to the fault.',
  'switchport trunk allowed vlan add 10': 'Add the clinic tag while preserving the other VLANs carried by this trunk.',
  'interface range g0/23 - 24': 'Select both redundant uplinks so the replacement path has the same policy.',
  'ip helper-address 10.42.10.10': 'Relay client broadcasts to the DHCP service. The relay address identifies the client network.',
  'ip address 10.42.40.129 255.255.255.192': 'Make the first usable address in the new /26 the router for the camera network.',
  shutdown: 'Disable the selected port. The connected equipment will lose carrier.',
  'no shutdown': 'Allow the port to establish a link. Cabling and the other end must also work.',
  'speed auto': 'Negotiate a shared link speed with the device at the far end.',
  'duplex auto': 'Negotiate whether both ends can send at once. Check the resulting mode at both ends.',
  'ip nat inside': 'Mark where private sources enter the translator. The address rule selects which are translated.',
  'ipv6 unicast-routing': 'Allow this device to route IPv6 packets between networks.',
  'no ipv6 nd ra suppress': 'Resume router advertisements so hosts can discover the IPv6 gateway.',
  'ipv6 access-list WAN6-IN': 'Edit the inbound IPv6 rule list on the provider side.',
  'sequence 45 permit icmp any any nd-na': 'Allow Neighbor Advertisements, including replies that supply a hardware address.',
  'sequence 46 permit icmp any any nd-ns': 'Allow Neighbor Solicitations asking who owns a local IPv6 address.',
  'router ospf 1': 'Open the local OSPF process. The process number is local to this router.',
  'no passive-interface g0/3': 'Allow hello packets and adjacency formation again on the intersite circuit.',
  'no ip ospf hello-interval': 'Remove the custom timer so this link can use its matching default.',
  'network 10.42.10.0 0.0.0.255 area 0': 'Include the interface on the clinic LAN in area 0 so the branch can learn the return route.',
  'no network 172.16.42.0 0.0.0.3 area 1': 'Remove the area assignment that disagrees with the other side of the circuit.',
  'network 172.16.42.0 0.0.0.3 area 0': 'Place the matching /30 link in the same OSPF area as its neighbor.',
  '20 permit udp 10.42.30.0 0.0.0.255 host 10.42.10.10 eq domain': 'Restore guest DNS to the designated resolver on UDP 53 before the wider deny.',
};

const services = { named: 'DNS', nginx: 'web', 'isc-dhcp-server': 'DHCP' };

export function commandNote(step, line) {
  if (step.lineNotes?.[line]) return step.lineNotes[line];
  if (notes[line]) return notes[line];
  const fields = line.split(' ');
  const rest = fields.at(-1);
  if (line.startsWith('interface ')) return 'Select ' + rest + (rest.includes('.') ?
    ' for changes to this VLAN subinterface.' : ' so the following changes affect this port.');
  if (line.startsWith('switchport access vlan ')) return 'Place untagged traffic on the selected port in VLAN ' + rest + '.';
  if (line.startsWith('ip access-list extended ')) return 'Edit ' + rest + ', where rules can match the source, destination and service.';
  if (line.startsWith('show running-config interface ')) return 'Inspect the settings applied to ' + rest + '. Compare them with the intended role of that interface.';
  if (line.startsWith('show interfaces ')) return line.endsWith('switchport') ?
    'Check how the switch assigns untagged frames at this jack.' :
    'Read link state and negotiated mode first. Compare errors before and after sending traffic.';
  if (line.startsWith('show ip ospf interface ')) return 'Compare the area and hello and dead intervals with the peer on this link.';
  if (line.startsWith('show ip route ')) return 'Look up the longest matching prefix for ' + rest + '. The selected gateway carries this traffic.';
  if (line.startsWith('ipv6 address ')) return 'Assign this IPv6 address and its connected /64 to the selected interface.';
  if (/^no (ip|ipv6) route /.test(line)) return 'Withdraw the static entry via ' + rest + '. Check which matching route remains.';
  if (/^(ip|ipv6) route /.test(line)) return line.endsWith(' 200') ?
    'Set distance 200 so an OSPF route with distance 110 wins for the same prefix.' :
    'Provide a default next hop for destinations with no more specific route.';
  if (line.startsWith('journalctl ')) return line.includes('grep') ?
    'Search the DHCP log for messages about free addresses in the pool.' :
    'Read the service log for the event that explains why startup failed.';
  if (line.startsWith('systemctl ')) {
    const what = services[rest];
    if (fields[1] === 'status') return 'Check whether the ' + what + ' service is running and look for recent failures.';
    return (fields[1] === 'restart' ? 'Restart' : 'Start') + ' the ' + what + ' service, then test it from a client.';
  }
  if (line.startsWith('nano ')) return 'Edit the saved ' + (line.includes('bind') ? 'DNS zone' : line.includes('netplan') ?
    'network settings' : 'DHCP configuration') + '. Saving the file alone does not activate it.';
  if (line.startsWith('tracert ')) return 'Trace successive hops to a numeric destination. The last reply narrows the search.';
  if (line.startsWith('nslookup ')) return 'Ask the resolver directly. Compare the returned address with the client cache and the register.';
  if (line.startsWith('pathping ')) return 'Measure loss along the route. Check whether loss at an intermediate hop also reaches the destination.';
  if (line.startsWith('ssh ')) return 'Open a remote console session. Check the device name in the prompt before making changes.';
  if (line.startsWith('ping -f -l ')) return 'Forbid fragmentation. Add 28 header bytes to the ' + fields[3] + ' bytes of echo data.';
  if (line.startsWith('ping ')) return 'Test a round trip by IP. A reply alone cannot verify the application.';
  if (line.startsWith('curl -v ')) return 'Show which address answers and where the connection or request stops.';
  if (line.startsWith('curl -6 ')) return 'Require IPv6 for this request so IPv4 cannot hide a failure.';
  if (line.startsWith('curl ')) return 'Make an HTTPS request from this device. Compare the response with its access policy.';
  return '';
}
