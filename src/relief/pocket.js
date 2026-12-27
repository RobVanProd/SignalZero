// Independent examples for each focused system. Each row gives a term, a concept,
// a different-site problem and its worked explanation. No marks or saved answers.
export function reliefExamples(sector){
  switch(sector){
    case 0:  // R01–R05
      return [
        [
          "Patch panels and VLANs",
          "A wall jack runs to a labeled socket on the patch panel. A short patch cord connects that socket to a switch port. A virtual LAN (VLAN) separates devices on the same physical switch into different local networks.",
          "A cafe terminal needs VLAN 70. Its cable lights up on a port assigned to 18. Should you replace the cable first?",
          "Trace it to the port assigned to 70. The light confirms a physical link, while the port assignment explains the unexpected network. Check a neighboring terminal before and after the move.",
        ],
        [
          "Permanent link and channel",
          "The installed cable between terminations is the permanent link. Add the patch leads at both ends to get the whole copper channel. Category, intact pairs and length all matter.",
          "The building run is 89 m. A 6 m cord at each end connects the equipment. Does the channel fit a 100 m limit?",
          "89 + 6 + 6 = 101 m. The permanent link meets a 90 m allowance, while the channel exceeds its own limit. Shorten the patch leads and retest.",
        ],
        [
          "Voice VLAN and LLDP-MED",
          "One socket can carry an untagged computer connection and a tagged phone connection. LLDP-MED lets a switch tell a supported phone which network to use for voice.",
          "A computer connected through a phone works. The phone never sends a tagged frame. Which evidence would you collect first?",
          "Read the policy advertised to the phone, then check the outgoing frame for the advertised VLAN. The computer has only demonstrated the untagged path.",
        ],
        [
          "Link aggregation and LACP",
          "Link Aggregation Control Protocol negotiates a bundle of compatible ports into one logical link. Active members start negotiations. Passive members wait for a peer.",
          "Two compatible links show carrier. Both partners are passive. Is a working bundle guaranteed?",
          "Neither partner initiates LACP. Make one side active under the change plan. Check the same logical partner, permitted VLANs and forwarding after either member is removed.",
        ],
      ];
    case 1:  // R06–R10
      return [
        [
          "CIDR and address blocks",
          "The slash number in classless inter-domain routing counts network bits. A /28 leaves four IPv4 host bits. Sixteen total addresses leave fourteen ordinary client addresses after reserving network and broadcast.",
          "A team needs 17 usable addresses. Would a /28 work, and which block contains .151 with a /27?",
          "A /28 holds only 14 usable addresses. A /27 has 32 total. Count in steps of 32. The block runs from .128 to .159, with hosts .129 through .158.",
        ],
        [
          "DHCP leases and exclusions",
          "Dynamic Host Configuration Protocol lends an address and options such as a router. Static devices still need space, so keep their addresses outside the lease pool or exclude them.",
          "A pool runs from .40 through .59 with .45 and .46 excluded. Can 19 clients all obtain a lease?",
          "There are 59 − 40 + 1 = 20 positions. Two exclusions leave 18. Verify the client count and make sure the new pool stays inside the subnet.",
        ],
        [
          "ARP and the next hop",
          "Address Resolution Protocol finds the hardware address for a neighbor on the local link. For a remote IP destination, the sender resolves its next-hop router instead.",
          "A workstation at 10.7.1.20/24 sends to 10.7.2.30 through 10.7.1.1. Which address will it ask about locally?",
          "It asks for 10.7.1.1. The IP destination stays 10.7.2.30. The first Ethernet frame goes to the gateway’s hardware address.",
        ],
        [
          "Summarizing routes",
          "A summary route covers a contiguous block aligned to the prefix. A shorter prefix also includes more destinations. Verify neighbors outside the intended set.",
          "Can 10.8.9.0/24 and 10.8.10.0/24 alone be covered by one /23?",
          "A /23 starts at an even third octet here. The adjacent pairs are 8–9 and 10–11. A wider route would include extra space. Use separate entries if only 9 and 10 may move.",
        ],
      ];
    case 2:  // R11–R15
      return [
        [
          "Optics and light margin",
          "dBm is a power level. dB is a difference between levels. Fiber links need matching optics and enough received light in each direction. Check both sensitivity and the receiver’s maximum input.",
          "A transmitter sends −3 dBm through 5 dB of loss. The receiver needs at least −12 dBm. How much margin remains?",
          "−3 − 5 = −8 dBm at the receiver. Subtract −12 to get 4 dB of margin. Repeat the calculation for the opposite strand.",
        ],
        [
          "Shared failure points",
          "Two logical paths can share a physical duct, power supply or room. A common failure can interrupt both. Physical route diversity protects against that shared event.",
          "The primary and backup links use separate switches and cross one bridge in the same conduit. Will either survive damage to that conduit?",
          "Both depend on the conduit. Trace each route all the way across the site plan, select an independent crossing and simulate losing one path.",
        ],
        [
          "Power over Ethernet",
          "A switch supplying Power over Ethernet (PoE) must satisfy both each device’s required standard and the total power draw. A budget can be exhausted even when free ports remain.",
          "Six phones each need 9 W at the switch. Can a 60 W supply also power a new 10 W device?",
          "The six phones take 54 W. The seventh load brings the total to 64 W. Check sourcing limits, move a load or plan more budget before connecting it.",
        ],
        [
          "Cooling reserve",
          "Airflow in cubic feet per minute (CFM) measures air volume over time. A design that tolerates one fan loss must meet the requirement with the surviving fans.",
          "The model adds the airflow from three 180 CFM fans. A rack requires 400 CFM. What happens if one stops?",
          "Three supply 540 CFM. Two supply 360 CFM, leaving a 40 CFM gap. Real airflow depends on the enclosure. Check temperature under load as well.",
        ],
      ];
    case 3:  // R16–R20
      return [
        [
          "Router advertisements and SLAAC",
          "An IPv6 router advertisement (RA) can supply a default router, an on-link prefix and flags. Stateless address autoconfiguration (SLAAC) lets a host form its own address from an advertised prefix.",
          "A host has a global IPv6 address and can reach a neighbor. The RA lists a router lifetime of zero. Why might other sites fail?",
          "The prefix can remain usable while that router offers no default path. Check the route table for another valid default and compare the RA lifetime.",
        ],
        [
          "RA Guard",
          "RA Guard can restrict router advertisements on a switch to authorized paths. A client-facing port and the real router uplink need different treatment.",
          "A floor receives conflicting router advertisements. Someone proposes blocking them on every port. What service could that break?",
          "Clients may lose the legitimate router and prefix. Verify the authorized ingress, accept advertisements from it and test a client port that should never supply them.",
        ],
        [
          "DHCPv6 relay",
          "A relay passes client messages between the local link and a remote DHCPv6 server. Stateful service leases an address. Stateless DHCPv6 can supply extra information while SLAAC supplies the address.",
          "A client forms its own address and has a default route but receives no required DNS option. Is the default router necessarily wrong?",
          "Start with the advertised request flags, relay and server options. The address and router may already be correct. Test whether a reply containing the missing option reaches this link.",
        ],
        [
          "AAAA records and TTL",
          "An AAAA record maps a name to an IPv6 address. The time to live (TTL) tells caches how long they can retain an answer before refreshing it.",
          "A resolver received an answer with TTL 600 seconds. The record changed 90 seconds later. How much longer could the resolver return its copy?",
          "Up to 510 seconds remain on that copy under the exercise rules. Compare the authoritative answer with the cached one and verify the client after the cache refresh.",
        ],
      ];
    case 4:  // R21–R25
      return [
        [
          "Channel separation",
          "A Wi-Fi channel number identifies a center frequency. On this 2.4 GHz plan the centers are 5 MHz apart and each radio uses about 20 MHz. Nearby channels can overlap.",
          "Two radios use channels 3 and 5. Does the two-channel gap give 20 MHz of separation?",
          "The centers are only 10 MHz apart. Consult the survey and approved local channels. Channel width and neighboring use both affect the choice.",
        ],
        [
          "Two-way coverage",
          "A handset has its own transmitter. Turning up the access point (AP) can improve what the handset hears while leaving its weaker reply unchanged.",
          "A user sees full bars and a downlink of −56 dBm. The AP receives the return signal at −82 dBm and needs −72 dBm. Where is the shortfall?",
          "The return path is 10 dB below the receive target. Reduce the path loss or improve placement and measure both ends again.",
        ],
        [
          "802.1X and server identity",
          "A client seeking admission is the supplicant. The access point or switch is the authenticator. A backend authentication server checks credentials. Clients may also need to verify the server certificate.",
          "A device sees a certificate from a trusted issuer, but the server name differs from its approved profile. Should the client continue?",
          "Stop the connection and verify the configured server identity. A trusted issuer can sign certificates for many names. Test the authorized service and a known unrelated control.",
        ],
        [
          "Radio inventory",
          "A service set identifier (SSID) is the network name shown to a user. A BSSID identifies a particular basic service set, usually by a radio address. Multiple authorized cells can share a name.",
          "The same staff name appears on four radios. The site record lists three. Does that prove malicious activity?",
          "Treat the fourth as unresolved. Compare its BSSID, location, physical attachment and change ticket with the approved inventory before deciding.",
        ],
      ];
    case 5:  // R26–R30
      return [
        [
          "Underlay and overlay",
          "A routed underlay moves IP packets between tunnel endpoints. An overlay carries a logical network inside those packets. Test the transport underneath before changing a tenant mapping.",
          "Two local users can reach their own switches. The remote tunnel endpoints cannot reach each other. Which layer would you test first?",
          "Check reachability in both directions between the endpoints. Changing a tenant ID cannot restore a missing underlay route.",
        ],
        [
          "VXLAN and VNI",
          "Virtual Extensible LAN (VXLAN) encapsulates an Ethernet frame in a routed packet. The VXLAN network identifier (VNI) identifies the logical segment between sites.",
          "One site uses VLAN 15 and another uses VLAN 95. Can both belong to the same overlay segment?",
          "Yes, if their local mappings lead to the same authorized VNI. Confirm an approved peer can communicate and a different tenant stays separate.",
        ],
        [
          "MTU and MSS",
          "The maximum transmission unit (MTU) limits packet size on a link. TCP maximum segment size (MSS) limits TCP payload. Tunneling and headers consume part of the available space.",
          "The outer MTU is 1500 bytes. Encapsulation takes 50. Inner IPv4 and TCP headers use 40 combined. What TCP payload fits without options?",
          "1500 − 50 − 40 = 1410 bytes. A tiny test packet can succeed while full segments fail. Test the boundary in both directions.",
        ],
        [
          "Configuration drift",
          "A controller holds intended state. Switches forward using the state they actually received. Drift means the installed configuration differs from the approved version.",
          "Two active switches have revision 18. The spare reports 16. Why test the spare before a maintenance window?",
          "A failover can expose the older rules for the first time. Compare the intended and installed policy, reconcile the spare and test service through that path.",
        ],
      ];
    case 6:  // R31–R35
      return [
        [
          "Cloud address reservations",
          "A virtual private cloud (VPC) uses address ranges for its networks. Providers can reserve more addresses than an ordinary Ethernet subnet. Peering also requires a plan for overlapping ranges.",
          "A provider reserves five addresses in each subnet. Can a /28 support 12 interfaces?",
          "A /28 contains 16 addresses. Five reservations leave 11, one too few. Check the next larger aligned block against all connected ranges.",
        ],
        [
          "Private endpoints",
          "A private endpoint can expose a service through a private address. Name resolution chooses an address and the routing table chooses a path. A cloud service can have both public and private front doors.",
          "A private client can reach the service by its approved private IP, but the application name resolves to a public address. What would you compare?",
          "Compare the DNS view used by that client with the private endpoint record. Check the returned address and path again using the actual application name.",
        ],
        [
          "Stateful access groups",
          "A stateful rule tracks a permitted connection and ordinarily recognizes its return traffic. Source identity, direction and the destination port still determine what may initiate a new connection.",
          "Only a billing worker needs the ledger service. Is a rule for the entire office subnet a good fit?",
          "It grants unnecessary reach. Limit initiation to the billing worker group and the required service. Confirm the worker can connect and another group cannot.",
        ],
        [
          "Stateless rules and return ports",
          "A stateless access control list (ACL) evaluates each direction independently. A reply goes to the client’s original source port, which is often chosen temporarily.",
          "A client uses source TCP 53420 to reach a server on TCP 443. Which destination port appears on the reply?",
          "The reply targets TCP 53420. Check its direction, both addresses and the approved client port range. A second inbound rule for 443 alone will not describe that reply.",
        ],
      ];
    case 7:  // R36–R40
      return [
        [
          "VPN address pools",
          "A virtual private network (VPN) can assign each remote session a separate address. Those addresses need enough space, a unique route and a return path.",
          "Eight simultaneous clients receive addresses from .210 through .216 inclusive. Is the pool large enough?",
          "216 − 210 + 1 = 7. Add capacity from an approved nonoverlapping range and confirm the internal service knows where to send replies.",
        ],
        [
          "Split tunneling",
          "A split tunnel sends selected destinations through the VPN and leaves other traffic on the local path. Route prefixes determine which destinations enter the tunnel.",
          "Only 10.9.4.0/24 belongs in the tunnel. What happens to 10.9.8.25 if someone advertises 10.9.0.0/16 instead?",
          "The broader prefix includes both networks and can divert unrelated traffic. Test one address inside the approved range and one outside it.",
        ],
        [
          "Jump hosts and limited access",
          "A jump host is an approved intermediate point for administrative access. Restrict identity, destination, privilege and time separately. An open session may need an explicit expiration rule.",
          "The approved shift runs from 09:10 to 09:40. Should a fresh login at 09:45 work merely because the role is correct?",
          "No. The role and current time must both qualify. Verify one valid session and a denied attempt outside the window.",
        ],
        [
          "Authentication and accounting",
          "Authentication checks identity. Authorization determines permitted actions. Accounting records what happened. A successful login event alone does not identify each subsequent change.",
          "A change was made during a shared maintenance window. The log shows a login and logout only. Can you attribute the action to one operator?",
          "The evidence is incomplete. Use individual identities and authorized action records with synchronized timestamps, target device and session correlation.",
        ],
      ];
    case 8:  // R41–R45
      return [
        [
          "Out-of-band management",
          "A console connection can provide management access independently of the production network. Out-of-band access works during a failure only if its own power and transport survive.",
          "A remote console server uses the same failed uplink as the router it manages. Is the console lead enough to reach it from another office?",
          "The lead connects locally. The operator still needs an independent path to the console server. Trace that path and verify the authorized operator can use it.",
        ],
        [
          "SNMP counters",
          "Simple Network Management Protocol can report accumulating interface counters. A rate comes from the difference between two samples divided by elapsed time. A reset or wrap can invalidate ordinary subtraction.",
          "A byte counter rises from 2,000,000 to 5,000,000 in 12 seconds. What average traffic rate does that represent?",
          "3,000,000 bytes × 8 bits per byte ÷ 12 seconds = 2,000,000 bits/s, or 2 Mb/s. Confirm the unit and counter continuity before interpreting the result.",
        ],
        [
          "Flow records and rates",
          "A flow record summarizes traffic between endpoints over an interval. A capture can show individual packets. Uppercase B means bytes and lowercase b means bits. This example uses decimal units.",
          "A job needs to transfer 300 MB in 60 seconds. How much payload throughput does it need?",
          "300 × 8 ÷ 60 = 40 Mb/s. Reserve capacity for existing services and account for overhead when estimating actual link requirements.",
        ],
        [
          "Jitter and loss",
          "Latency measures delay. Jitter describes variation in packet delay. Loss measures how many packets fail to arrive. A voice call can sound broken over a reachable link.",
          "One path averages 16 ms delay with 36 ms jitter. Another averages 35 ms with 4 ms jitter. Both have zero loss. The voice policy allows 50 ms delay and 10 ms jitter. Which fits?",
          "The second path meets both limits. A policy looking only at delay could send the call down the first path. Test what happens when the preferred link stays up but quality falls.",
        ],
      ];
    case 9:  // R46–R50
      return [
        [
          "Timestamp offsets",
          "Events from different systems need a common clock before their order is meaningful. Keep original timestamps and record how each was converted.",
          "A sensor timestamp is 12:00:08. The sensor is 12 seconds fast. A trusted log shows another event at 12:00:01. Which came first?",
          "Subtract 12 seconds from the sensor time. Its event occurred at 11:59:56, five seconds before the trusted event.",
        ],
        [
          "Recovery point and journal",
          "A recovery point objective (RPO) sets the acceptable age of recovered data at disruption. An incremental restore needs a complete chain of changes after the base copy.",
          "A full copy ends at 07:00. The 07:10 increment is missing and the 07:20 increment depends on it. At 07:24 how old is the latest recoverable data?",
          "With no independent later copy, the usable chain stops at 07:00. The gap is 24 minutes. A recent file in the catalog does not guarantee a recent restore.",
        ],
        [
          "Recovery time and readiness",
          "A recovery time objective (RTO) limits time to usable service. Include detection, startup, dependencies and confirmation from the user’s path according to the agreed measurement.",
          "A server starts in 90 seconds. A client needs 45 more seconds before its first successful transaction. Does this meet a two-minute RTO?",
          "The client recovers in 135 seconds. Two minutes allow 120, so recovery misses the objective by 15 seconds.",
        ],
        [
          "Failover and failback",
          "Failover shifts service to a standby. Failback returns it to the original site. In a single-writer design, keep one authoritative writer throughout the change.",
          "The standby took new bookings overnight. The former primary is online with yesterday’s data. Can you immediately send bookings back?",
          "First synchronize from the current writer and verify the restored copy. Use the approved handoff to prevent concurrent writes, then test a new transaction and a readback.",
        ],
      ];
    case 10:  // R51–R55
      return [
        [
          "First-hop redundancy",
          "A first-hop redundancy protocol (FHRP) gives clients a shared virtual IP (VIP). Router priorities and tracking can move responsibility when a router loses upstream reachability.",
          "An active router has priority 120. Its peer has 105. A tracked failure subtracts 20 and the peer can preempt. Which should own the VIP?",
          "The tracked router falls to 100. Its peer at 105 takes over. Test the same client gateway and an off-site destination after the handoff.",
        ],
        [
          "SVI and subinterface",
          "A switch virtual interface (SVI) gives a multilayer switch an address in a VLAN. A router subinterface can terminate a particular 802.1Q tag on a shared physical link.",
          "A switch can only forward at layer 2. Two tagged networks share one link to a router. Where could their gateways live?",
          "Use a matching tagged subinterface for each network on the router. Check that each VLAN reaches the trunk and each gateway belongs to its own subnet.",
        ],
        [
          "Route selection",
          "Routers prefer the longest matching installed prefix when forwarding. On devices using administrative distance, that preference compares competing sources for the same prefix. A protocol metric chooses among its own paths.",
          "The table contains 10.0.0.0/8 and 10.4.0.0/16. Does a lower administrative distance on the /8 make it the forwarding match for 10.4.3.2?",
          "The /16 matches more destination bits and is already installed. Compare administrative distances when resolving competing sources for the same network and prefix length.",
        ],
        [
          "Spanning tree roles",
          "Spanning Tree Protocol prevents loops by selecting forwarding paths and keeping extra paths in reserve. In rapid spanning tree, an alternate port normally discards ordinary data while it waits.",
          "A switch has a root port forwarding and an alternate port discarding. Both cables show link. Must you force the alternate to forward?",
          "The alternate may be doing its job. Inspect the elected root and path costs. Simulate loss of the root path and verify the alternate transitions safely.",
        ],
      ];
    case 11:  // R56–R60
      return [
        [
          "DHCP and TFTP",
          "A new DHCP client normally uses UDP source 68 and server destination 67. A phone can then request a boot file using Trivial File Transfer Protocol (TFTP), starting at UDP 69.",
          "A phone has a lease, router and boot server address. Its first file request never receives a reply. Does repeating address assignment test the missing step?",
          "Inspect file service reachability and the transfer flow. TFTP starts at the well-known port and uses a separate transfer identifier for the exchange. The lease confirms only the earlier step.",
        ],
        [
          "Traffic scope",
          "Unicast targets one receiver. Multicast targets members of a group. Broadcast targets the local broadcast domain. A loopback address stays inside its own host.",
          "A publisher needs to reach three subscribed players on a network with 50 clients. Would a local broadcast meet the requirement to exclude everyone else?",
          "A broadcast reaches the whole domain. With group delivery configured, multicast is the fit. Count the receivers that should hear the stream and those that should remain quiet.",
        ],
        [
          "Anycast and SIP",
          "Anycast advertises one service address from multiple locations. Routing policy selects a path to an instance. Session Initiation Protocol (SIP) uses signaling to set up calls, separately from the audio stream.",
          "The nearer building by road has a less preferred network route. Which site should a new anycast request reach?",
          "The site selected by routing policy. Geographic distance is insufficient evidence. Test the actual route, signaling transport and the resulting call separately.",
        ],
        [
          "IP protocol and transport port",
          "The IP protocol field describes the payload that follows the IP header. TCP and UDP have their own port fields. GRE, native ESP and AH are distinct IP protocols.",
          "A trace says IP protocol 47. Should a traffic record describe that as UDP destination port 47?",
          "No. Protocol 47 identifies GRE. A UDP packet would have IP protocol 17 and its own source and destination ports. Read the two layers separately.",
        ],
      ];
    case 12:  // R61–R65
      return [
        [
          "Channel bonding and DFS",
          "A wider Wi-Fi channel combines smaller slices. Dynamic Frequency Selection (DFS) protects radar where required. Use the local channel plan and the current radar status before allocating bandwidth.",
          "A 40 MHz assignment uses two adjacent 20 MHz slices. One slice is clear and the other has a radar hold. Can the pair be used now?",
          "No. Every slice in the proposed block must be available under the local rules. Choose another authorized block and keep radar protection active.",
        ],
        [
          "Antenna gain and SNR",
          "Gain in dBi describes how an antenna concentrates energy compared with an ideal isotropic source. Signal-to-noise ratio (SNR) in dB is the signal level in dBm minus the noise level in dBm.",
          "At the edge of a sector the signal is −72 dBm and noise is −94 dBm. Is the SNR at least 20 dB?",
          "−72 − (−94) = 22 dB. This point meets the requirement. Test the opposite edge too. A narrower beam can improve its center while missing a receiver at the edge.",
        ],
        [
          "Roaming and band steering",
          "A group of cells can offer the same service name and authentication. Their BSSIDs distinguish them. Band steering can encourage a move to a different frequency, while the client makes the association decision.",
          "A test handset accepts 5 GHz when its level is at least −70 dBm. At −67 and −74 dBm, which samples qualify?",
          "−67 dBm is stronger and qualifies. −74 is below the threshold. Confirm the actual association and test a call during the move.",
        ],
        [
          "Controller and forwarding",
          "A lightweight access point depends on a controller for policy in this deployment. An autonomous model stores local settings. Management reachability and the path for client traffic can differ.",
          "An access point joined its controller. Staff clients associate but obtain guest addresses. Which mapping would you inspect?",
          "Check which VLAN the staff service enters and whether that VLAN is carried upstream. Successful controller enrollment establishes only the management relationship.",
        ],
      ];
    case 13:  // R66–R70
      return [
        [
          "Wireless uplinks",
          "Cellular links depend on carrier coverage. Satellite terminals need a suitable view of the sky. A point-to-point radio bridge needs its peer. Measure availability, latency and usable rate separately.",
          "A link delivers 75 Mb/s but needs 480 ms for a round trip. A second delivers 30 Mb/s at 50 ms. The call needs 10 Mb/s and less than 100 ms. Which qualifies?",
          "The second. Both have the required rate, but only the second meets the latency limit. Include the load of other services in a real capacity plan.",
        ],
        [
          "Wireless layouts",
          "Infrastructure clients join an access point. Ad hoc stations communicate directly. Mesh nodes can relay through other nodes. A point-to-point bridge has two dedicated ends.",
          "Three roof radios must continue forwarding after a direct link between two roofs fails. What would demonstrate a useful mesh?",
          "Disable that one path in the exercise and check whether the third node relays the traffic. A triangle on a drawing alone does not prove recovery.",
        ],
        [
          "EMI, CRC errors and runts",
          "Electromagnetic interference (EMI) can corrupt signals. Ethernet checks a frame using a cyclic redundancy check (CRC). A runt is shorter than the legal minimum frame size, measured here with its frame check sequence.",
          "A 60 byte frame includes its four-byte check sequence. Another is 100 bytes long but fails its checksum. Are they the same finding?",
          "The first is under the 64 byte minimum. The second is long enough but damaged. A counter trend during a controlled equipment cycle can help isolate interference.",
        ],
        [
          "Jumbo frames",
          "An Ethernet frame carries an IP packet plus link overhead. Equipment can count different parts of the frame in its limit. In this model include a 14 byte header, a 4 byte check sequence and 4 bytes for each tag.",
          "A tagged frame carries a 2000 byte IP packet. One VLAN tag is present. What full frame length must the switch accept?",
          "2000 + 14 + 4 + 4 = 2022 bytes. An IP MTU of 2000 at both ends still depends on the intervening switch carrying that frame.",
        ],
      ];
    case 14:  // R71–R75
      return [
        [
          "Cable and service maps",
          "An intermediate distribution frame (IDF) collects local runs. A main distribution frame (MDF) joins larger parts of the network. Copper and fiber panels label physical connections. VLAN and gateway records describe logical service.",
          "A room moves from jack J6 to J8. J8 maps to panel P3, but the user still needs the same department network. What changes and what stays?",
          "Follow the new physical termination P3. Preserve the authorized logical VLAN and gateway. Verify the riser connection, then test the department service.",
        ],
        [
          "Power distribution units",
          "A power distribution unit (PDU) feeds multiple devices. Its available capacity is the approved operating limit minus existing demand. A lock protects the enclosure where the equipment is actually installed.",
          "A feed has a 750 W operating limit. Current demand is 590 W and the planned device peaks at 185 W. Is there room?",
          "160 W remains. The device exceeds this allowance by 25 W. Find a suitable approved feed and verify the physical cabinet on the asset record.",
        ],
        [
          "Environmental alarms",
          "Relative humidity describes moisture relative to the air’s capacity at that temperature. Temperature and humidity use separate thresholds. Fire protection and inspection records are separate safety controls managed by facilities.",
          "An alarm triggers at or above its set point. The normal test temperature is 26 °C and the first high sample is 27 °C. Where should the alarm start?",
          "At 27 °C for this example. Replay both values. Successful sensor tests cannot clear a missing inspection by themselves.",
        ],
        [
          "Rack units and clearance",
          "One rack unit (U) is 1.75 inches of vertical equipment space. A device beginning at U5 and occupying two units covers U5 and U6. Check cable access and airflow separately.",
          "A 4U chassis starts at U9. Does it leave U12 free for ventilation?",
          "It occupies U9, U10, U11 and U12. The highest unit is the first plus the height minus one. Reserve the entire air gap when selecting another space.",
        ],
      ];
    case 15:  // R76–R80
      return [
        [
          "Physical and virtual appliances",
          "Network functions virtualization (NFV) runs functions such as firewalls as software on suitable compute hosts. A dedicated hardware appliance needs physical space and connections. Both have operating limits.",
          "One approved instance processes 180 Mb/s. Load balances equally. How many instances carry 500 Mb/s before any failure reserve?",
          "Two provide 360 Mb/s and three provide 540 Mb/s. Three is the minimum for this load. A separate resilience requirement may call for another instance.",
        ],
        [
          "Public, private and hybrid clouds",
          "A private cloud serves one organization. A public cloud provides services to customers on provider infrastructure. A hybrid arrangement integrates distinct clouds. The cloud model alone does not determine who can access an application.",
          "A public-cloud web tier uses a private-cloud database. Eight simultaneous requests each need 4 Mb/s across their interconnect. What capacity carries that payload?",
          "8 × 4 = 32 Mb/s, before overhead or extra headroom. Trace where data crosses the boundary and check return traffic as well.",
        ],
        [
          "Cloud service responsibilities",
          "SaaS provides a finished application. PaaS hosts customer application code on a managed platform. IaaS provides infrastructure where the customer usually manages the guest operating system.",
          "A team writes its own application but cannot maintain an operating system. Which model is a reasonable first fit?",
          "PaaS. The team deploys its own code and the provider maintains the underlying runtime and OS in this example. Read the actual service terms for the responsibility split.",
        ],
        [
          "Elasticity and tenants",
          "Scalability describes the ability to handle more demand. Elasticity follows demand up and down. Multitenant infrastructure serves more than one customer while preserving separation and agreed shares.",
          "A shared pool has 12 workers. Five are guaranteed to a neighbor. Each worker serves 15 requests per minute. Can your tier process 110 per minute?",
          "At most seven workers remain for your tier. Seven serve 105 requests per minute. The target needs eight. Obtain more capacity or change the agreed workload.",
        ],
      ];
    case 16:  // R81–R85
      return [
        [
          "Central policy and first boot",
          "Software-defined networking (SDN) separates central control decisions from forwarding. Zero-touch provisioning (ZTP) lets an approved device obtain its configuration when it first connects.",
          "A replacement receives a working profile for the wrong department after every reboot. Should you begin by editing each individual port again?",
          "Check the identity-to-profile mapping and the central template. A local correction can disappear on the next sync. Confirm what the device actually forwards after reconciliation.",
        ],
        [
          "Dynamic inventory",
          "A playbook runs a set of reusable tasks. Dynamic inventory selects devices from current attributes such as site, role and maintenance status. A dry run previews the result without changing equipment.",
          "The target is ready access switches in the library. The preview selects a library switch on hold and a ready switch in reception. Which filters are missing?",
          "Enforce both readiness and location in addition to role. Confirm that an intended library switch remains in the run and both excluded examples stay out.",
        ],
        [
          "Version history and rollback",
          "A repository records shared revisions. A branch isolates a proposed change for review. A golden configuration is a standard template. A production backup can include approved local differences.",
          "A site has a required exception in VLAN 210. The golden configuration uses VLAN 20. Which copy should a rollback test restore for this site?",
          "Use a verified pre-change production backup containing the exception. Compare the restored behavior against the original service and document why it differs from the template.",
        ],
        [
          "Batches and maintenance windows",
          "A patch usually fixes a release. An operating system upgrade can replace a larger platform version. Batch size limits how many devices change together. License and failover restrictions may lower it further.",
          "Seven devices need an update. Two at a time are approved, each batch takes 11 minutes including testing. How long will the run take?",
          "Three full pairs and one final single make four batches. Reserve 44 minutes for this run and plan separately for rollback.",
        ],
      ];
    case 17:  // R86–R90
      return [
        [
          "Port mirroring",
          "A switch can copy frames from a selected source to an analyzer port. On a client-facing port, requests enter the switch and replies leave it. Direction is relative to the switch.",
          "A reply appears 248 ms after recording starts. The matching request appeared at 191 ms. What interval belongs on the report?",
          "248 − 191 = 57 ms. First verify that the frames share a transaction identifier. A one-direction capture cannot show the full interval.",
        ],
        [
          "Baseline and API",
          "A baseline describes normal operation. An application programming interface (API) lets software request structured measurements. A graphical user interface (GUI) lets a person inspect the system directly.",
          "The rule needs two consecutive samples at or above 80%. The series is 82, 75, 80, 83. Which sample triggers the alert?",
          "The fourth. The second sample resets the sequence. A read-only poller can collect the measurements without permission to change the device.",
        ],
        [
          "Availability budget",
          "A service-level agreement (SLA) defines the measurement window and what counts as downtime. Two monitors can report the same lost minute. Count the overlap once.",
          "The target is 99.9% over 10,000 minutes. Probe A reports minute 10 to 16, probe B reports 14 to 19. End times are exclusive. Is there time left?",
          "The budget is 10 minutes. The union covers minutes 10 through 18, or 9 minutes. One minute remains. Check the agreement for separate maintenance rules.",
        ],
        [
          "Asset discovery",
          "A scheduled inventory review keeps a baseline current. An ad hoc review answers a particular question, such as whether a board replacement was recorded. Observation time and source identify stale entries.",
          "A replacement was logged at 14:20. A passive report lists board A at 14:16 and board B at 14:25 on the same port. Which record needs confirmation as current?",
          "Board B was observed after the change. Compare its serial with the approved replacement and keep the historical record of A.",
        ],
      ];
    case 18:  // R91–R95
      return [
        [
          "Lookup order and secondary zones",
          "A local hosts file can supply an address before an application asks DNS. A secondary DNS server normally refreshes a zone from an authorized source. The SOA serial identifies the version of a zone.",
          "An application on one desk uses an old address. Direct queries to both authoritative servers agree on a new address and serial. Where would you look next?",
          "Check the client’s hosts entry, application cache and normal resolver. The two direct queries prove only what those servers return.",
        ],
        [
          "DNSSEC validation",
          "DNS Security Extensions allow a validating resolver to verify the origin and integrity of signed records. A valid interval, an accurate clock and a chain to a trusted authority are all important.",
          "A trusted resolver says a required signed response is outside its validity period. Would changing the query transport alone restore trust?",
          "No. Check the time source and the approved zone’s publication status. Use a current validated release and verify a known invalid control still fails.",
        ],
        [
          "DoH and DoT",
          "DNS over HTTPS (DoH) carries questions in HTTPS. DNS over TLS (DoT) uses a dedicated secure DNS connection, normally on TCP 853. Both require an appropriate resolver and a permitted path.",
          "An approved resolver supports only dedicated DoT. A web gateway allows HTTPS but no dedicated DNS connection. Is there a matching path?",
          "The profiles disagree. Arrange an approved resolver and exit that support the same transport. A reachable web gateway by itself cannot provide the missing resolver service.",
        ],
        [
          "NTP, NTS and PTP",
          "Network Time Protocol (NTP) aligns ordinary clocks. Network Time Security (NTS) authenticates NTP exchanges. Precision Time Protocol (PTP) can use hardware timestamping for tight local synchronization.",
          "A confirmed common marker is 370 ms on the reference and 365 ms on a device log. What correction aligns a copy of that device log?",
          "Add 5 ms. Correct the copy used for comparison and preserve the source timestamps. Select the live synchronization method according to trust and precision requirements.",
        ],
      ];
    case 19:  // R96–R100
      return [
        [
          "Certificates and PKI",
          "Public key infrastructure (PKI) supports trusted identity certificates. A client checks the requested hostname, validity period and trust chain. A self-signed leaf needs an explicit local trust arrangement.",
          "The clinic opens one approved name, but the presented certificate only lists an unrelated name. Its issuer is trusted. Should the connection be accepted?",
          "The name check fails. Verify service configuration and obtain the approved matching certificate. Keep validation enabled and repeat the client test.",
        ],
        [
          "Single sign-on and zero trust",
          "Single sign-on (SSO) lets applications use a shared identity service. Zero trust also evaluates context and permission for a particular resource. A valid identity need not receive unrestricted access.",
          "A staff member has a valid SSO session on an unmanaged personal device. The application requires a managed device. Does the session meet both conditions?",
          "The identity check passes and the device check fails. Verify that an approved managed client receives only the required role and that the personal client is denied.",
        ],
        [
          "Data at rest and in transit",
          "Stored copies and moving data need separate protections. During managed key rotation, new writes can use the new version while older copies still depend on the previous one.",
          "A backup job reports a protected transfer. Has that also demonstrated that a restored copy is readable and the stored backup was encrypted?",
          "Those need separate checks. Review the storage policy and a successful restore for each required version. Keep dependencies available until migration is verified.",
        ],
        [
          "Minimum necessary data",
          "PCI DSS addresses payment account data. GDPR includes data minimization and storage limitation. A local handling plan should specify the permitted fields, destinations and retention period for a particular use.",
          "A reconciliation job needs a transaction reference and a short case identifier. The export contains an address and date of birth as well. What should the team review?",
          "Check whether the extra fields have any approved purpose. Use only the necessary fields under the approved plan and verify where the export and replicas are stored.",
        ],
      ];
    case 20:  // R101–R105
      return [
        [
          "Device groups",
          "Internet of Things (IoT) devices often report to a small set of services. Operational technology (OT) manages physical processes. Bring-your-own-device (BYOD) policies set rules for personal equipment. A visitor has a separate guest role.",
          "A registered personal phone needs a booking portal. Should it inherit the same permissions as the operator’s plant console?",
          "Give the phone the approved personal-device access. Test the portal and verify the control network stays isolated.",
        ],
        [
          "Device admission",
          "802.1X can check a device credential before providing normal access. A MAC address allowlist recognizes an address. By itself it does not establish the device’s identity.",
          "A legacy meter has an approved exception and sends readings to a single collector. Should the exception also grant normal office access?",
          "Keep the exception narrow. Use the designated isolated segment and verify only the required collector path. Test an unrelated device separately.",
        ],
        [
          "URL and content filtering",
          "A URL rule can match a web destination or path. A content rule evaluates the material being transferred when the authorized gateway can classify it. Test the two stages separately.",
          "An approved supplier hosts manuals and a disallowed file type. Could blocking the entire supplier meet a requirement to retain its manuals?",
          "It would remove the manuals too. Keep the approved destination reachable and apply the required content restriction. Verify each type with a controlled sample.",
        ],
        [
          "Screened subnet",
          "A screened subnet places public-facing services in a separate network bounded by access controls. A second rule can limit exactly which backend a front end may contact.",
          "A public booking page works. A visitor can also reach the internal data service directly. Is the service ready to open?",
          "No. A successful booking demonstrates availability. The direct connection violates isolation. Restrict backend access to the approved tier and verify both paths again.",
        ],
      ];
    case 21:  // R106–R110
      return [
        [
          "Unexplained ARP changes",
          "An ARP record binds a local IPv4 address to a hardware address. A changed mapping may reflect authorized replacement or redundancy. An unexplained mapping can indicate a false claim.",
          "A cached gateway mapping changed during an approved handoff, and the controller shows the exact same new owner. What should the report say?",
          "Record the matched handoff with timestamps and supporting evidence. Investigate any discrepancy or additional symptom. A single changed value cannot identify the cause.",
        ],
        [
          "DNS evidence",
          "A false answer and a bad entry that persists in a cache are related but distinct possibilities. Different answers can also result from a documented update, a short-lived old entry or different DNS views.",
          "A resolver gives yesterday’s approved address for ten more seconds after a planned change. The current authority already has the new one. What should you verify?",
          "Compare the old record with release history and remaining cache lifetime, then retest after expiry. Refer results that still lack a trusted explanation.",
        ],
        [
          "Path and identity",
          "An on-path incident can alter what a user sees between endpoints. Legitimate managed intermediaries also exist. Identity, timestamps and the approved service path help distinguish them.",
          "The site register names a managed intermediary and a certificate issuer. The saved session matches the location but shows an unknown issuer. Is the location enough?",
          "Hold the unverified session under the local response plan. Preserve the mismatch and compare independent service records before authorizing use.",
        ],
        [
          "Honeypot and honeynet",
          "A honeypot is a decoy resource. A honeynet is a network of decoys. Their records belong in the approved monitoring process, isolated from production activity.",
          "An alert came from an isolated decoy with no production users. Can it establish that the booking service is down?",
          "Check the real booking service independently. Keep the decoy alert for investigation in its own queue. Those two observations answer different questions.",
        ],
      ];
    case 22:  // R111–R115
      return [
        [
          "Risk and the CIA triad",
          "Confidentiality protects against unauthorized disclosure, integrity protects correctness and availability keeps a service usable. A threat can act on a vulnerability to cause harm. Risk accounts for likelihood and impact.",
          "A control team uses likelihood × impact. One exposure has ratings of 2 and 5. Another has 4 and 3. Which gets the higher initial score?",
          "The scores are 10 and 12, so the second ranks higher by this rule. Reassess both after any treatment. A different organization may use another scoring method.",
        ],
        [
          "Exposure and confirmed harm",
          "A vulnerability is a weakness. Exploitation means taking advantage of it. An investigation must distinguish an exposed condition, confirmed misuse and a documented exercise.",
          "A missing control is documented. The investigators have no evidence of misuse so far. Should you report confirmed exploitation?",
          "Record the exposure and the limits of the available evidence. Follow the response plan and preserve the observations. A lack of current evidence does not establish that no incident occurred.",
        ],
        [
          "Screens and paper",
          "Shoulder surfing exposes information through a visible screen. Carelessly discarded documents can expose the same information. Consider sight lines and custody over the full life of a record.",
          "A monitor faces away from the queue, but its reflection is visible in the lobby. Did the privacy check pass?",
          "The information remains visible. Change the layout and repeat the test from each public position. Secure printed copies through approved disposal as well.",
        ],
        [
          "Tabletop and validation",
          "A tabletop exercise rehearses people’s decisions and responsibilities. A validation exercise tests the recovery procedure and measures actual service. Check time and recovered data separately.",
          "A team predicts five minutes to recover. An exercise takes eight minutes and loses no records. The allowed outage is six minutes. Can the team sign off?",
          "The data check passes. The time check misses by two minutes. Identify the delay and repeat validation before approval.",
        ],
      ];
    case 23:  // R116–R120
      return [
        [
          "VLSM and reservations",
          "Variable-length subnet masking (VLSM) assigns differently sized blocks to fit different needs. A block must start on an aligned boundary. Reserve the gateway and static hosts before opening leases.",
          "A /28 starts at .160. The router takes the first usable address and one printer takes the last. What range is left for dynamic clients?",
          "The block ends at .175. The router uses .161 and the printer .174. The remaining .162 through .173 give 12 lease positions.",
        ],
        [
          "Ports and watts",
          "Count every device that takes a port. Add dedicated uplinks and spares. Calculate power separately for equipment that actually receives power from the switch.",
          "Nine workstations have local power. Two phones require 8 W each. The plan also needs two uplinks and one spare. What is the minimum port count and phone load?",
          "9 + 2 + 2 + 1 = 14 ports. Only the phones draw switch power in this example, for 16 W before any growth allowance.",
        ],
        [
          "Positive and negative service tests",
          "A name lookup supplies the address, routing supplies the path and an access rule permits the right source and service. A positive test checks intended use. A negative control checks a path that should stay closed.",
          "A kiosk and a personal phone both reach a kiosk-only ticket service. The kiosk completes a sale. Has the service met its acceptance criteria?",
          "The sale passes. The personal phone’s access violates the policy. Keep the kiosk session available while restricting the service to approved sources and retest both.",
        ],
        [
          "Canary and rollback deadline",
          "A canary tests a small part of a change before wider release. A rollback plan needs enough time to restore the prior service and verify it before the window closes.",
          "A window ends at minute 90. Rollback and its verification take 12 minutes. A canary takes 6 minutes before the decision. When must the canary start at the latest?",
          "Decide by 90 − 12 = 78. Start the canary by 78 − 6 = 72. Missing acceptance evidence calls for a hold under this exercise’s rules.",
        ],
      ];
    default:return [];
  }
}
