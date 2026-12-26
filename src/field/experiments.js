// Optional predict → change → observe demonstrations. Both begin with a
// functioning installation. Answers and readings come from the instrument,
// never a second answer key. No scores or job evidence are written here.
import { settings } from './instruments.js';

const experiments = {
  F01: [
    [{ p0: 'Console' }, 0, 'Plug the Records lead into Console. Will the Records outlet work?',
      'The plugs fit, but this console jack carries a serial management connection. An Ethernet link needs compatible ports at both ends.'],
    [{ p0: 'Switch Gi2', p1: 'Switch Gi1' }, 2, 'Swap the Records and Paging leads. Will Visitors still have service?',
      'Visitors still has its own switch port. The other two have link lights yet reach the wrong networks. A light proves a physical link. Check the service too.'],
  ],
  F02: [
    [{ bits: 24 }, 3, 'Widen this /26 to /24. Can the desk still fetch the remote chart?',
      'A /26 puts .4 and .61 in the first 64 addresses. The server at .67 needs the router. With /24 the desk asks for .67 on this wire and nobody answers.'],
    [{ gateway: '10.60.8.2' }, 1, 'Keep /26 and point the gateway at an empty address. Will the desk still print directly?',
      'The printer at .61 shares the local /26. The desk asks for its hardware address with ARP. Only the remote chart needs the gateway.'],
  ],
  F03: [
    [{ option: '10.30.20.254' }, 2, 'Give out a bad router in DHCP option 3. Can all carts still get leases?',
      'The relay and pool still work. Clients accept the supplied addresses, including a useless default router. Test something off the floor to catch it.'],
    [{ relay: '10.30.10.99' }, 2, 'Send the relay to an empty IP address. Can all carts still get leases?',
      'The first client broadcast stays on its own VLAN. Only the relay can carry this request to the server. Check the server log before widening the pool.'],
  ],
  F04: [
    [{ flush: 'Keep cached answer' }, 2, 'The corrected zone is live. Will a desk with the old answer cached open the new page immediately?',
      'The desk can reuse its old answer until the cache expires. Both servers return HTTP 200. Read which site responded and compare it with a direct DNS query.'],
    [{ a: '10.50.10.19' }, 0, 'Publish the retired address with a newer serial. Will the zone transfer still succeed?',
      'A newer serial tells the secondary to copy the zone. It cannot tell whether the address points to the right business service.'],
  ],
  F05: [
    [{ cert: 'old.ops.example' }, 2, 'Serve a certificate for a different name. Will the TCP handshake still complete?',
      'The peers establish a transport connection before the browser checks the server identity. A certificate warning points beyond TCP.'],
    [{ listener: 8080 }, 2, 'Move only the listener to 8080. Will TCP still connect on 8443?',
      'The allowed request reaches the host, but the port is closed. The host resets the connection. A silent filter would leave the request waiting.'],
  ],
  F06: [
    [{ net0: '10.140.50.0/27' }, 0, 'Shrink the camera block to /27. Is there still room for 45 cameras?',
      'Five host bits give 32 addresses. Set aside the network and broadcast addresses and only 30 remain. A /26 has six host bits and 62 usable addresses.'],
    [{ net1: '10.140.50.64/26' }, 0, 'Enlarge the badge network to .64/26. Will the camera network itself still fit all 45 cameras?',
      'The cameras keep .0 through .63. The larger badge block now runs to .127, across the phone block at .96. Capacity and overlap are separate tests.'],
  ],
  F07: [
    [{ data: false }, 1, 'Remove the desk VLAN from the trunk. Will the phone still reach its network?',
      'A trunk carries multiple networks over one wire. The phone tag is still permitted, so a working call cannot rule out a missing desk VLAN.'],
    [{ native: 20 }, 0, 'Make VLAN 20 native at just one end. Will the desk round trip still work?',
      'The sender omits the native tag. The other end classifies that untagged frame into its own native VLAN, 800. The two ends must agree.'],
  ],
  F08: [
    [{ match: '10.100.32.0/25' }, 0, 'Give the backup a more specific /25. Will both branch clients still prefer the normal path?',
      'The /25 matches only the low half and wins there even with a worse distance. Prefix length comes first in forwarding. Compare both destination rows.'],
    [{ next: '192.0.2.250' }, 0, 'Keep the backup /24 but give it a dead next hop. Does the normal path still pass?',
      'The preferred OSPF path hides the bad backup during normal use. Remove it in a failure drill and the spare route leads nowhere.'],
  ],
  F09: [
    [{ east: 'PVST+', west: 'PVST+' }, 1, 'Switch both ends to classic PVST+. Does the steady path still work?',
      'The tree still prevents a loop after it settles. Its spare can wait through listening and learning after a cut. Check the outage duration separately.'],
    [{ east: 'Off' }, 1, 'Disable spanning tree at East. Is there still a protected path?',
      'In this drill the switches no longer maintain a safe alternate between them. Keep loop prevention on at both ends of redundant risers.'],
  ],
  F10: [
    [{ auto: false }, 0, 'Clear the autonomous address flag only. Will the host still learn a default router?',
      'The advertisement can still announce a router. The flag controls whether the host can build its own global address from this prefix.'],
    [{ nd: false }, 0, 'Block Neighbor Discovery on a new host. Will it still discover the router?',
      'Router advertisements are part of Neighbor Discovery. Blocking these ICMPv6 messages removes the way this host learns its gateway.'],
  ],
  F11: [
    [{ port0: 'Auto' }, 0, 'Let Gi1 negotiate while its encoder stays forced to 100 full. Can the stream meet its target?',
      'The automatic end detects 100 Mb/s but falls back to half duplex. Look for late collisions there and damaged frames at the full-duplex end.'],
    [{ port0: '10 full' }, 1, 'Force Gi1 to the wrong speed. Does the recorder on Gi2 still meet its target?',
      'These are separate Ethernet links. Gi1 loses carrier with no shared speed. Gi2 still negotiates with its own peer. Compare its counters.'],
  ],
  F12: [
    [{ end: 'Split pair' }, 0, 'Split a twisted pair across two circuits. Is the path length still within limits?',
      'The cable is still 68 metres long. Even a simple continuity check can pass. The certifier finds excessive near-end crosstalk because the intended pairs were split.'],
    [{ shield: 'Shield · open' }, 2, 'Leave the shield unbonded beside the lift motor. Will the full-load test pass?',
      'Correct pins and length cannot prevent noise bursts here. The work order calls for a bonded shield on this high-interference run.'],
  ],
  F13: [
    [{ pad: 10 }, 2, 'Add a 10 dB attenuator. Is receive power still within the specified range?',
      'Subtract each loss in dB from the transmitter level in dBm. This extra loss takes the receiver below its minimum even though light still arrives.'],
    [{ rx: 'B' }, 0, 'Move the receive strand to the other socket. Are the two transceivers still compatible?',
      'The wavelength and fiber match. Polarity is a separate check. If transmitter faces transmitter, the receiver sees no light at all.'],
  ],
  F14: [
    [{ displays: 'PoE' }, 1, 'Power the displays over Ethernet. Can each radio port still supply its required class?',
      'The per-port rating stays the same. Now look at cold start. The sum of simultaneous reservations is too high for the switch supply.'],
    [{ standard: 15.4 }, 1, 'Put displays back on wall power. Can a 15.4 W port supply each 30 W radio?',
      'A large remaining total cannot raise a single port’s limit. Check both the port standard and the shared power budget.'],
  ],
  F15: [
    [{ a: 3 }, 0, 'Move one switch from strip B to A. Are both strips still within limit?',
      'Three 90 W switches need 270 W on A. Its 205 W allowance is independent of the unused capacity on B.'],
    [{ intake: 'Rear' }, 1, 'Reverse the intake toward the hot aisle. Does the gateway battery still meet its runtime target in this test?',
      'The separate UPS still supplies 100 Wh × 0.8 ÷ 160 W, or half an hour. The rack now fails the inlet temperature test.'],
  ],
  F16: [
    [{ lobby: 2 }, 1, 'Tickets is on channel 1. Is channel 2 far enough away to leave the lobby clear?',
      'A channel number marks a center frequency. The transmissions spread out on both sides. Adjacent centers still overlap across much of the band.'],
    [{ lobby: 1 }, 2, 'Place the lobby on the exact same channel as Tickets. Is the platform on channel 6 still clear?',
      'Here the platform is five steps away from both. The two radios on channel 1 now share airtime. Check which survey names the conflict.'],
  ],
  F17: [
    [{ width: 20 }, 2, 'Shrink the bonded channel to its first 20 MHz slot. Is that slot still clear?',
      'Clear spectrum does not guarantee capacity. This slot carries 80 Mb/s in the drill. The cart needs 250 Mb/s, so even two slots fall short.'],
    [{ slot: 4 }, 1, 'Start an 80 MHz block at channel 52. Is it available during this radar hold?',
      'Dynamic frequency selection protects radar operation. All four slots must be available. See which ones are marked on hold.'],
  ],
  F18: [
    [{ power: 22 }, 2, 'Turn AP 2 up to 22 dBm. Will it still stay below the street limit?',
      'At this mount the street loses 90 dB. A reading of −68 dBm is stronger than the −76 dBm limit. The handset’s return transmitter stays at 14 dBm.'],
    [{ mount: 0 }, 1, 'Put both radios in bay A. Can the handset still hear both at the handover in B?',
      'The handover point is nearby, but the partition still blocks the far bays. A successful handover at one spot cannot establish coverage everywhere.'],
  ],
  F19: [
    [{ isolate: false }, 2, 'Turn off guest client isolation. Can visitors still sign in?',
      'The captive portal controls sign-in. Client isolation controls direct communication between nearby guests. Check the peer test even after a successful login.'],
    [{ guest: 20 }, 2, 'Put visitors on the staff VLAN. Will they still reach the visitor sign-in page?',
      'This site presents the portal only on the guest network. The correct name on the radio cannot compensate for a wrong VLAN behind it.'],
  ],
  F20: [
    [{ prefer: 0 }, 1, 'Put all dual-band carts on 2.4 GHz. Does the lower band still have its required reserve?',
      'Airtime is shared. The sensors and all twelve carts now demand more time than the band can give them, while there is room on 5 GHz.'],
    [{ sensors: '5 GHz' }, 2, 'Move the older sensors to 5 GHz. Is there still spare airtime in that band?',
      'The sensors cannot associate there, so the meter has no extra demand to show. Check how many clients joined before trusting a low load.'],
  ],
  F21: [
    [{ inside: 'IGW' }, 1, 'Point the private worker straight at the internet gateway. Can the vendor still receive the update request?',
      'The worker has no public mapping. It needs the NAT gateway to supply a public source and a return path. The public status page uses a different route table.'],
    [{ external: '198.51.100.13' }, 0, 'Change only the NAT gateway’s public source. Does the status page still open?',
      'The public page has its own path. The vendor now sees .13 instead of the approved .12. Inspect the source address as seen at the destination.'],
  ],
  F22: [
    [{ b: 1 }, 2, 'Take one worker out of B. Can A still serve everybody during a B outage?',
      'Zone A keeps both workers. Now compare the opposite failure. A single surviving worker in B cannot take the entire load.'],
    [{ probe: '/' }, 0, 'Ask the load balancer to check a missing page. Will its probe still pass?',
      'Even a running server can return 404. A probe asking for the wrong resource marks every worker unhealthy and removes useful capacity.'],
  ],
  F23: [
    [{ fwd: 'Shared' }, 1, 'Leave the peer up but route the archive through Shared. Will the ward still reach the archive?',
      'These peering links do not forward through a third network. An active peer needs a route pointing at that direct link.'],
    [{ rev: 'Shared' }, 1, 'Change only the route back from the archive. Does the forward route from the ward still work?',
      'The request path is intact. Its reply now has nowhere to go. Inspect both route tables before blaming the application.'],
  ],
  F24: [
    [{ low: 443, high: 443 }, 0, 'Allow only destination port 443 on the way out. Will the incoming connection requests still arrive?',
      'The incoming SYN targets 443. The SYN-ACK targets the client’s temporary port. This stateless list checks the return packet separately.'],
    [{ source: '0.0.0.0/0' }, 2, 'Open the source range to every IPv4 address. Will the least-privilege check pass?',
      'The authorized desks still connect. The negative test detects the extra access. Test a client that must be refused as well as one that should be allowed.'],
  ],
  F25: [
    [{ primary: 'Cellular' }, 0, 'Give voice the high-capacity cellular circuit. Does the call still meet its targets?',
      'Spare bandwidth cannot remove variable delay or loss. Compare the cellular jitter and loss with the limits for a conversation.'],
    [{ spare: 'Fiber' }, 0, 'Use fiber for both voice paths. Are calls still good before a cut?',
      'The primary path looks exactly the same. In the cut drill that circuit disappears. Its second entry on a form provides no physical diversity.'],
  ],
  F26: [
    [{ route: '10.160.8.0/24' }, 1, 'Carry only 10.160.8.0/24 through the VPN. Can staff still open the chart by name?',
      'The chart address fits, but its resolver is in 10.160.9.0/24. The original /23 includes both networks. A private lookup needs the tunnel too.'],
    [{ dns: '192.0.2.53' }, 0, 'Use a public resolver for the private name. Can the user still authenticate to the VPN?',
      'The gateway checks identity independently. A good session can still leave the private application unavailable if the client asks the wrong resolver.'],
  ],
  F27: [
    [{ nat: 'None' }, 1, 'Remove all source translation. Can the two private networks still transfer images?',
      'The original private addresses still match the tunnel policy. The independent public check now fails because internet traffic needs a translated source.'],
    [{ nat: 'All traffic' }, 1, 'Translate even the private traffic before the tunnel check. Will the images arrive?',
      'The translated address no longer belongs to the local network named in the tunnel policy. Exempt the private exchange and keep translation for public traffic.'],
  ],
  F28: [
    [{ udp: 1813 }, 0, 'Send authentication requests to the accounting port. Does the identity exchange still work?',
      'The authentication service listens on UDP 1812. Sending the right message to 1813 leaves an approved laptop waiting for a response.'],
    [{ fallback: 100 }, 1, 'Let unknown devices join the staff VLAN. Does an approved laptop still open the application?',
      'The authorized laptop works either way. The unknown device and the identity outage reveal that this fallback grants excessive access.'],
  ],
  F29: [
    [{ renew: false }, 2, 'Contain the unwanted DHCP server but leave the old lease in place. Is the affected desk fixed?',
      'Filtering future offers cannot rewrite the current lease. Request a new lease and check which gateway the desk actually received.'],
    [{ guard: false }, 0, 'Disconnect the unapproved server but turn off DHCP snooping. Is the original source still isolated?',
      'Unplugging it contains this incident. Another untrusted port could still offer a lease. The trusted-path test checks prevention separately.'],
  ],
  F30: [
    [{ path: 'Production' }, 0, 'Use the production circuit for management. Can the operator still get in before an outage?',
      'The usual login works. Cutting that circuit also cuts the only management path. A recovery console needs an independent route.'],
    [{ role: 'All staff' }, 1, 'Give all staff console access. Will the role restriction check pass?',
      'The second session represents someone who should be denied. Permission to manage the network should follow the operator role.'],
  ],
  F31: [
    [{ trap: 161 }, 0, 'Make the manager listen for traps on UDP 161. Will normal uplink polling still work?',
      'Polling goes to the agent on 161. The unsolicited notification travels the other way to the manager on 162. A graph can keep updating while notifications disappear.'],
    [{ index: 8 }, 1, 'Poll the spare port instead. Will the known busy interval still page the operator?',
      'A successful response can contain the wrong counter. Compare the interface index with the port inventory before changing the alarm threshold.'],
  ],
  F32: [
    [{ time: '10.12.1.99' }, 2, 'Point the switch at a missing time source. Can the collector still reconstruct the correct order?',
      'The logs arrive with an eight-second skew. Events close together can now appear to have happened in reverse. Align clocks before drawing conclusions.'],
    [{ limit: 3 }, 0, 'Collect only severity 3 and more urgent events. Does clock synchronization still pass?',
      'Time synchronization uses its own service. The switch is on time but its level 4 warning is missing. Smaller syslog numbers indicate higher urgency.'],
  ],
  F33: [
    [{ cap: 100 }, 0, 'Remove the bulk copy limit. Do the priority calls still meet their quality target?',
      'Voice has a separate reservation, so the copy first hurts chart traffic and builds a queue. A clear call does not establish that the scheduler works for every service.'],
    [{ reserve: 0 }, 0, 'Keep the voice label but remove the reserved capacity. Will calls meet their target?',
      'A label helps identify traffic. The queue must still have enough service to deliver the 12 Mb/s voice load.'],
  ],
  F34: [
    [{ save: false }, 1, 'Skip the configuration snapshot. Can the team still prove a safe rollback?',
      'A stop order prevents more deployments. It does not restore this switch’s local configuration. Save the known working state before changing it.'],
    [{ batch: 8 }, 0, 'Deploy to every switch at once. Is the software version still the approved one?',
      'The version is right. The simultaneous restart leaves too few switches available. Approval and rollout size protect different parts of the change.'],
  ],
  F35: [
    [{ record: 'Flow summary' }, 1, 'Keep both directions but save only flow summaries. Is there still evidence of a request and reply?',
      'The metadata records the exchange. It omits the address inside the DNS answer. A packet replay is necessary for this particular comparison.'],
    [{ direction: 'Receive' }, 1, 'Record only frames entering the switch from the desk. Will the recording include the complete exchange?',
      'The request enters the port and the reply leaves it. One direction is enough to see a question but cannot establish what answer reached the desk.'],
  ],
  F36: [
    [{ site: 'Hot', interval: 60 }, 0, 'Use a hot site with hourly copies. Does this meet the data loss target?',
      'A ready site can recover quickly with data almost an hour old. The recovery point objective limits the age of the data, separately from startup time.'],
    [{ interval: 5 }, 1, 'With the original facility, copy every five minutes. Does service still return within the time target?',
      'The facility still needs the same activation and validation time. More frequent copies change the data age and price. Check the budget too.'],
  ],
  F37: [
    [{ through: 1 }, 1, 'Omit the last incremental backup. Will the recovered records be recent enough?',
      'Each incremental contains changes since the previous copy. Stopping at 02:00 saves transfer time and loses the next two hours of changes.'],
    [{ test: false }, 0, 'Skip the final user test. Can the backup chain itself still be read?',
      'The full image and both increments are still readable. A successful read cannot tell us whether the restored service accepts a real transaction.'],
  ],
  F38: [
    [{ when: 'On failure', ttl: 20 }, 2, 'Set a short time to live only when failure begins. Will the last cached client switch in time?',
      'Existing caches keep the lifetime they received earlier. Lower it in advance and allow the old value to expire before the planned move.'],
    [{ misses: 1 }, 1, 'Promote after a single missed probe. Will the DNS record still point at the standby during a real outage?',
      'It points at the right site during failure. The single-miss test reveals a different risk. A brief delay can now trigger an unnecessary cutover.'],
  ],
  F39: [
    [{ preempt: false }, 1, 'Disable preemption on return. Will the backup still take over during the upstream cut in this drill?',
      'Tracking lowers East below West on the cut. The return policy determines whether East retakes the role when the original link recovers.'],
    [{ track: false }, 1, 'Stop tracking the uplink but keep the LAN connected. Will West take over after an upstream failure?',
      'East can still announce itself on the LAN. Without the tracking penalty it stays preferred even though it cannot forward upstream.'],
  ],
  F40: [
    [{ change: 'Local spare' }, 0, 'Plan to stock a local spare. Does the original mean time between failures remain accurate?',
      'The history still contains 660 operating hours across three failures. The spare reduces future repair time in the forecast. It cannot change recorded history.'],
    [{ change: 'Unchanged' }, 2, 'Keep the old repair process. Will forecast downtime stay within the allowance?',
      'Three repairs at 45 minutes each mean 135 minutes down. The allowance is 105 minutes. Divide that by three to get a maximum of 35 minutes per repair.'],
  ],
};

// Build at the time of the experiment so the screen shows the measured
// result of the very same configuration that was placed on the bench.
export const trialsFor = id => experiments[id];
export function experiment(job, trial) {
  const [delta, i, question, why] = trial;
  const config = { ...settings(job, 'ref'), ...delta };
  const report = job.read(config);
  return { config, question, why, report, observed: report.tests[i] };
}
