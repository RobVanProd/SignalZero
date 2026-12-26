// Short bench notes use the same terminology as the course. They are
// available before going to work and on assisted jobs only.
import { WORDS } from '../exam/words.js';

const notes = {
  F01: ['LAN VLAN NIC', 'Trace one label at a time. A panel joins wires. A switch forwards frames to the right port. A router passes packets between networks. Gi1 is the first Gigabit Ethernet port.'],
  F02: ['IP CIDR ARP MAC', 'Compare the network part of both addresses. If it matches, ask for the destination’s MAC address. If it differs, ask for the gateway’s MAC address. The gateway must be on your own network.'],
  F03: ['DHCP DORA VLAN', 'The relay carries the broadcast request to the server. Option 3 supplies a default router to clients. Count both ends of a pool. For example, .20 to .35 offers 35 − 20 + 1 = 16 addresses. Keep static addresses out.'],
  F04: ['DNS A SOA TTL', 'A zone is the set of records the server is responsible for. A newer serial number signals a revision. Check the copy on the server, then the cached copy at the desk.'],
  F05: ['TCP UDP TLS HTTPS ACL', 'Read the request from left to right. A silent drop can time out. A reset means a peer refused the connection. A certificate warning means the client got far enough to check identity.'],
  F06: ['CIDR VLSM IPAM', 'Add two to each ordinary LAN host count. Round up to a power of two. For 20 hosts that is 32 addresses, or five host bits. The prefix is 32 − 5 = 27. Within a /24, a /27 can start at .0, .32, .64 and so on.'],
  F07: ['VLAN LAN', '802.1Q inserts a VLAN ID into an Ethernet frame. Follow one service through three places. Check its access port, the allowed list on the trunk and how the far end classifies untagged traffic.'],
  F08: ['OSPF CIDR WAN', 'A floating static route waits behind a preferred route for the same network. Its higher administrative distance makes it less trusted. Test a low and high address in the block before and after removing the preferred path.'],
  F09: ['STP RSTP BPDU', 'Bridges exchange control messages to agree on a root. The lowest bridge ID wins. A spare port can discard user frames yet keep listening. Classic and rapid spanning tree differ in how quickly it can start forwarding.'],
  F10: ['SLAAC ICMP DHCP', 'An IPv6 router advertisement can announce a router and a prefix. The A flag allows automatic address creation. M points hosts to managed address assignment by DHCPv6. Hosts still learn the default router from advertisements.'],
  F11: ['CRC NIC', 'A full-duplex port sends and receives simultaneously. A half-duplex port takes turns. With one side of a 10/100 link forced, an automatic peer can detect speed yet assume half duplex. A CRC error means the received frame failed its integrity check.'],
  F12: ['UTP TDR', 'NEXT measures unwanted coupling into another pair near the transmitter. A split pair can carry a continuity tone and still fail at speed. Add the patch leads to the permanent run before checking total channel length.'],
  F13: ['SFP LC RX TX', 'dBm gives an absolute power level. dB gives a gain or loss. A transmitter at −3 dBm with 4 dB total loss reaches the receiver at −7 dBm. Check both the minimum and maximum. Match short-range SR and long-range LR optics to the fiber.'],
  F14: ['PoE AP', 'Start with the highest power each port must provide. Multiply the number of devices by the reservation for each type, then add the groups. A device on wall power draws nothing from the switch.'],
  F15: ['PDU UPS', 'For each strip, multiply device count by watts. For a battery, usable watt-hours divided by load in watts gives hours. A 100 Wh pack at 80% efficiency delivers 80 Wh, enough for a 240 W load for 20 minutes.'],
  F16: ['AP WLAN', 'Nearby channel centers are 5 MHz apart in this plan. A 20 MHz signal occupies space on both sides of its center. Check the separation rule on the order. Distant cells can reuse a channel if they cannot hear one another.'],
  F17: ['DFS AP', 'For a 40 MHz channel, group two neighboring 20 MHz slots. For 80 MHz, group four. Start on an allowed boundary. A supported band, regulatory permission and a clear channel are three different checks.'],
  F18: ['AP RSSI', 'Subtract path loss from transmit power separately in each direction. A 14 dBm phone behind 80 dB of loss reaches the AP at −66 dBm. The weaker direction limits the call. Less negative readings are stronger.'],
  F19: ['SSID BSSID WPA PSK VLAN', 'A wireless LAN controller (WLC) distributes network profiles. Enterprise authentication checks each user or device. A captive portal is a sign-in screen after association. Check visitor access, staff access and separation independently.'],
  F20: ['AP WLAN', 'Clients share time on the channel. Multiply the client count in each group by its share of airtime. Subtract the total from 100%. A low load can also indicate clients failed to join.'],
  F21: ['VPC NAT PAT', 'An internet gateway (IGW) connects a virtual network to the internet. A public NAT gateway translates a private source and needs its own way out. Follow the worker, translator and public route in turn.'],
  F22: ['VM SLA', 'A health probe is a small test request. The load balancer sends users only to healthy workers. To survive one zone failing, the remaining workers in the other zone must carry the whole load. Round partial workers up.'],
  F23: ['VPC CIDR', 'Peering connects two private networks directly. It does not automatically connect their other peers. Check both ends of each destination block, then follow replies with the route table at the other end.'],
  F24: ['ACL TCP HTTPS VPC', 'SYN opens a TCP connection. The reply, SYN-ACK, swaps the source and destination ports. A stateful group remembers an accepted session. A stateless list must match each packet on its own.'],
  F25: ['SD-WAN WAN QoS', 'Latency measures travel time. Jitter measures variation in that time. Loss counts what never arrives. Check all three and then add the traffic on each circuit again after a failure.'],
  F26: ['VPN MFA DNS', 'A split tunnel sends selected private destinations through the VPN. A full tunnel also carries public traffic. Check the routes to both the private resolver and the application, then confirm where public traffic leaves.'],
  F27: ['VPN NAT IPsec', 'A traffic selector describes the local and distant networks that belong in the tunnel. One side’s local network is the other side’s remote network. In this drill translation happens before the selector check.'],
  F28: ['NAC RADIUS EAP VLAN', 'The switch controls the jack. An identity server decides whether the device is admitted. Test a known device, a stranger and what happens when the server is unreachable. A fallback network should grant only its intended limited service.'],
  F29: ['DHCP MAC VLAN', 'Check the address that sent the unwanted offer and follow its hardware address to the access port. An allowed uplink must still carry the genuine server reply. Renew the affected client only after containment.'],
  F30: ['OOB LTE MFA', 'A jump host is the approved intermediate system for operators. A separate management circuit can still reach a console after the production path fails. Test both an operator and a user without that role.'],
  F31: ['SNMP MIB', 'For an octet counter, multiply the change by eight to get bits. Divide by elapsed seconds to get bits per second and compare that with the link capacity. Pick an alarm threshold above normal traffic that catches the known incident.'],
  F32: ['NTP SIEM UDP', 'Clock offset is the difference between two clocks. A syslog threshold of 4 includes messages numbered 0 to 4. Compare what arrives with what the switch originally recorded.'],
  F33: ['QoS DSCP VoIP', 'A priority reservation protects traffic only if the classifier recognizes it. Subtract the voice and chart requirements from total capacity to find the maximum sustainable rate for the copy.'],
  F34: ['IaC SLA', 'A staged rollout changes one group at a time. Round the number of batches up. Multiply by the duration of a batch and include validation time. Then check how many devices would be unavailable together.'],
  F35: ['SPAN DNS', 'A mirror port receives copies of selected frames. Receive and transmit are named from the switch’s perspective. Capture just the authorized exchange in both directions and compare the reply with the documented answer.'],
  F36: ['RPO RTO DR', 'Write two separate time limits. Compare the copy interval to permitted data loss. Add activation and validation times for service downtime. Check the price of the two choices together.'],
  F37: ['RPO RTO', 'An incremental stores changes since the previous backup. A differential stores everything changed since the last full one. Sum the files you actually need, divide by restore speed, then add the time needed to verify service.'],
  F38: ['DNS TTL SLA', 'Caches can retain a previous answer for its original lifetime. A client might refresh just before the standby is published. Budget for detection, promotion and the complete old cache lifetime.'],
  F39: ['FHRP VIP VRRP', 'Hosts keep a single virtual gateway. The router with higher effective priority is preferred. Tracking subtracts points on a failure. Preemption lets a more preferred router reclaim the role.'],
  F40: ['MTBF MTTR SLA', 'Use operating time for the mean time between failures in this report. Divide total repair minutes by the number of repairs for the mean repair time. Keep hours and minutes separate and compare projected downtime with the agreement.'],
};

const glossary = new Map(WORDS.map(w => [w.a, w]));
export function notesFor(id) {
  const [short, text] = notes[id];
  return { text, terms: short.split(' ').map(a => glossary.get(a)) };
}
