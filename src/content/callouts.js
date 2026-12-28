// Draw the original layouts in their original order even if more faults
// join the random ticket pool. Preserve every RNG draw, including repeats,
// because the voice fault uses the next draw to choose its interface.
export const CALLOUT_FAULT_IDS = [
  'port-shut', 'wrong-access-vlan', 'trunk-pruned', 'helper-missing',
  'dhcp-stopped', 'dhcp-bad-router', 'dns-stale', 'named-stopped',
  'default-route', 'nat-inside-missing', 'acl-dns', 'stp-off', 'duplex',
  'nginx-stopped', 'server-gateway', 'ra-suppressed', 'ipv6-default-route',
  'ipv6-acl-nd', 'ospf-area-mismatch', 'ospf-passive-wan', 'ospf-stale-static', 'ospf-network-gap',
];

export function calloutLayout(call, seed, rng) {
  const count = call.faults.length;
  if (!call.seeds.includes(seed) || count < 1 || count > 3) throw new Error('Invalid site for ' + call.id);
  const ids = new Set();
  while (ids.size < count) ids.add(CALLOUT_FAULT_IDS[Math.floor(rng() * CALLOUT_FAULT_IDS.length)]);
  if ([...ids].some(id => !call.faults.includes(id))) throw new Error('Layout does not match ' + call.id);
  return [...ids];
}

// One incident per set of faults. Each seed is a verified layout of that incident.
// Keep IDs stable for existing practice records. The simulator validates every layout again on entry.
export const CALLS = [
  {
    id: "C01", title: "The empty jack",
    brief: "The nursing desk stopped answering after a cable audit. Dispatch still has its charts. Find the boundary of the outage.",
    lesson: "A disconnected cable and an administratively disabled port are different findings. Look for an explicit disabled or administratively down state before touching a cable.",
    faults: ["port-shut"], seeds: [27007,27033,27063],
  },
  {
    id: "C02", title: "A badge for the wrong floor",
    brief: "A new ward desk opens the public portal. The records screen has gone dark. The desk has a link light.",
    lesson: "The access VLAN decides which broadcast domain the desk joins. A valid guest lease can survive a move and send the client toward a gateway it can no longer reach.",
    faults: ["wrong-access-vlan"], seeds: [27014,27031,27045],
  },
  {
    id: "C03", title: "Two green risers",
    brief: "Two uplinks carry floor traffic. The contractor says both are up. A nurse has a different story.",
    lesson: "A trunk can carry one VLAN while silently excluding another. Keep the other tags and repair both paths so the spare works when it is needed.",
    faults: ["trunk-pruned"], seeds: [27013,27025,27029],
  },
  {
    id: "C04", title: "The room gets loud",
    brief: "The service board lit up all at once. A contractor promises that unplugging the spare cable will silence the room.",
    lesson: "Two active paths can circulate a broadcast indefinitely. Spanning tree chooses a forwarding path and leaves a redundant path ready. Cutting the spare gives up resilience.",
    faults: ["stp-off"], seeds: [27003,27017,27044],
  },
  {
    id: "C05", title: "Say that again",
    brief: "Dispatch hears half of each sentence. Check the call on the desk phone before changing a link.",
    lesson: "A link with mismatched duplex can pass traffic and still lose frames. Speed and duplex must agree at both ends. Verify the conversation after comparing the error counters.",
    faults: ["duplex"], seeds: [27214,27239,27247],
  },
  {
    id: "C06", title: "After the reboot",
    brief: "The nurse says restarting made it worse. A machine that stayed on is still working.",
    lesson: "A DHCP client can retain a lease during a service outage. Compare a fresh request with a running process before treating every existing lease as evidence of availability.",
    faults: ["dhcp-stopped"], seeds: [27004,27023,27024],
  },
  {
    id: "C07", title: "An offer across the hall",
    brief: "A new staff laptop cannot start its records session. The server room is on a different subnet.",
    lesson: "A DHCP discover is a local broadcast. A relay at the client gateway forwards it to the server and tells that server which subnet needs a lease.",
    faults: ["helper-missing"], seeds: [27002,27009,27010],
  },
  {
    id: "C08", title: "A full lease, an empty screen",
    brief: "A staff laptop has an address and a lease time. The first request outside its subnet stalls.",
    lesson: "The server can lease the right address and the wrong router. Compare the gateway option with the actual interface and renew the client after correcting the source.",
    faults: ["dhcp-bad-router"], seeds: [27043,27061,27097],
  },
  {
    id: "C09", title: "Names go quiet",
    brief: "The consoles are still reachable. Several people report that familiar service names have stopped working.",
    lesson: "A name query and an IP test exercise different dependencies. A resolver process can be stopped while its machine and the service destination both respond.",
    faults: ["named-stopped"], seeds: [27019,27030,27035],
  },
  {
    id: "C10", title: "Still answering",
    brief: "The records address answers. A retired server’s message appears where a chart should be.",
    lesson: "A positive DNS response can be wrong. Check the authoritative address against the inventory, publish the new version and account for answers cached by clients.",
    faults: ["dns-stale"], seeds: [27012,27039,27085],
  },
  {
    id: "C11", title: "The listener",
    brief: "The charts went away during certificate work. Staff can still reach the server host.",
    lesson: "A machine answering a network test may have no web listener. Distinguish name resolution, the TCP port and the application response.",
    faults: ["nginx-stopped"], seeds: [27071,27089,27099],
  },
  {
    id: "C12", title: "Only nearby desks",
    brief: "A person next to the records server can work. Staff across the router cannot. Both use the same address.",
    lesson: "A server sends local replies directly. Remote replies need the right gateway. Inspect the server’s own routing table before blaming an intervening router.",
    faults: ["server-gateway"], seeds: [27006,27028,27038],
  },
  {
    id: "C13", title: "The provider’s map",
    brief: "Guests report the portal is gone. The carrier says its end is still at the original address.",
    lesson: "Configured and installed routes can differ. The next hop of a default route has to be reachable through the intended link.",
    faults: ["default-route"], seeds: [27042,27053,27067],
  },
  {
    id: "C14", title: "Address at the gate",
    brief: "The offsite queue has stopped after a template change. Check how private clients are represented on the provider link.",
    lesson: "Port address translation lets many private connections share an external address. The router must know the inside and outside of that boundary.",
    faults: ["nat-inside-missing"], seeds: [27066,27068,27127],
  },
  {
    id: "C15", title: "The exception book",
    brief: "A guest can join the lobby network but cannot open the portal. Records must remain private through the repair.",
    lesson: "An ordered access list stops at the first match. Permit the needed query to the approved resolver ahead of the deny rule. Preserve the rest of the guest policy.",
    faults: ["acl-dns"], seeds: [27011,27018,27046],
  },
  {
    id: "C16", title: "After the restart",
    brief: "The clinic restarted two machines. The backup vendor accepts traffic only over IPv6. Local IPv4 service still works.",
    lesson: "A link-local address is not sufficient for off-link access. A router advertisement supplies a default router and can announce the prefix hosts use to build an address.",
    faults: ["ra-suppressed"], seeds: [27005,27069,27162],
  },
  {
    id: "C17", title: "The neighbor at the pier",
    brief: "The upload route is on paper. The vendor still gets nothing. Follow the IPv6 path past the first router.",
    lesson: "A next hop inside a connected prefix can install in the table even when nobody owns that address. Neighbor Discovery resolves the final link.",
    faults: ["ipv6-default-route"], seeds: [27065,27098,27108],
  },
  {
    id: "C18", title: "The gate stays shut",
    brief: "The backup stopped after a review of inbound connections. The review is still in force. Preserve the block on outside callers.",
    lesson: "An explicit IPv6 deny can shadow the implicit Neighbor Discovery permits. Restore solicitation and advertisement messages while preserving the inbound protection.",
    faults: ["ipv6-acl-nd"], seeds: [27016,27026,27037],
  },
  {
    id: "C19", title: "A quiet uplink",
    brief: "The private circuit still has carrier. The branch cannot open records. A hardening change preceded the outage.",
    lesson: "A passive OSPF interface can advertise its network but sends no hellos. Router-facing links need hellos. Client-facing links can remain passive.",
    faults: ["ospf-passive-wan"], seeds: [27001,27020,27027],
  },
  {
    id: "C20", title: "An office on the far bank",
    brief: "The branch router has no console in this room. Use the edge router and the private carrier link to compare both ends.",
    lesson: "The two ends of one OSPF link must agree on the area. A remote LAN can belong to a different area from the shared link.",
    faults: ["ospf-area-mismatch"], seeds: [27058,27062,27074],
  },
  {
    id: "C21", title: "The old shortcut",
    brief: "The branch circuit monitor sees a neighbor. Dispatch still cannot reach the branch PC.",
    lesson: "For the same prefix, the route with the lower administrative distance wins. A forgotten static route can displace an OSPF route while the adjacency remains healthy.",
    faults: ["ospf-stale-static"], seeds: [27015,27034,27054],
  },
  {
    id: "C22", title: "One missing street",
    brief: "The private routers are talking. The branch cannot return a request to the clinic. Check which networks they really share.",
    lesson: "A network statement selects local interfaces for OSPF. The clinic subnet must still be advertised when its client-facing interface is passive.",
    faults: ["ospf-network-gap"], seeds: [27008,27021,27113],
  },
  {
    id: "C23", title: "Two desks in Ward B",
    brief: "Two people on the same floor lost their records screens. One had just moved desks. The other came back from a break.",
    lesson: "An access port can stop traffic before a client even talks. A missing relay loses broadcasts after they reach the gateway. Fixing the floor alone cannot repair both paths.",
    faults: ["port-shut","helper-missing"], seeds: [27604,27605,27645],
  },
  {
    id: "C24", title: "The last visitor badge",
    brief: "A contractor hands back a guest badge. A nurse can open the public portal, but nobody can pull a chart.",
    lesson: "Correcting the nurse’s VLAN restores the right network. Only the web server can restore the application for everyone else. Test from another desk between repairs.",
    faults: ["wrong-access-vlan","nginx-stopped"], seeds: [28028,28030,28404],
  },
  {
    id: "C25", title: "Two lights on the riser",
    brief: "The installers saw green lights on both cables. Staff say the outage still follows them across desks.",
    lesson: "A working trunk can omit a VLAN. A valid staff lease can still advertise an unusable gateway. Each comparison needs a known reference.",
    faults: ["trunk-pruned","dhcp-bad-router"], seeds: [27469,27919,28063],
  },
  {
    id: "C26", title: "The visitor line",
    brief: "The lobby queue is growing. A reboot at the nursing station has made a second caller disappear.",
    lesson: "DHCP gives a client its settings. DNS resolves the destination. Renewing a lease cannot permit DNS through a filter. Preserve the boundary around records.",
    faults: ["dhcp-stopped","acl-dns"], seeds: [27935,28187,28373],
  },
  {
    id: "C27", title: "Records from across the hall",
    brief: "An application is missing for one team. Another says no service names work at all.",
    lesson: "When names start resolving, compare same-subnet and routed requests. A server with a bad gateway can answer local users and strand remote replies.",
    faults: ["named-stopped","server-gateway"], seeds: [27237,27436,27494],
  },
  {
    id: "C28", title: "Two stale records",
    brief: "One desk opens a retired web page. Another cannot reach the branch share after a temporary backup link was removed.",
    lesson: "A name can point at a retired server while the routing table prefers a retired next hop. Recheck both the authoritative record and the route selected for the branch.",
    faults: ["dns-stale","ospf-stale-static"], seeds: [27224,27292,27767],
  },
  {
    id: "C29", title: "The overnight copy",
    brief: "A duty manager needs a chart and the backup operator needs an upload. Neither accepts a green switch light as proof.",
    lesson: "A local listener and an announced IPv6 prefix serve different dependencies. Check the expected application response on both paths.",
    faults: ["nginx-stopped","ra-suppressed"], seeds: [27459,27658,27714],
  },
  {
    id: "C30", title: "Can you hear the branch?",
    brief: "The dispatcher keeps asking for repeats. A remote nurse has started reading records requests over the phone.",
    lesson: "A poor call and a missing branch route can coexist. Use link negotiation for the first and routing neighbors for the second. Check both after the network settles.",
    faults: ["duplex","ospf-passive-wan"], seeds: [27125,27228,30080],
  },
  {
    id: "C31", title: "The waiting room and the annex",
    brief: "Guests see a blank portal. The annex says records disappeared immediately after a change review.",
    lesson: "The guest request needs an allowed resolver path. The annex needs the clinic prefix advertised. A neighbor can be up while a prefix is missing.",
    faults: ["acl-dns","ospf-network-gap"], seeds: [27022,27500,27546],
  },
  {
    id: "C32", title: "Two roads out",
    brief: "The backup operator is worried about offsite access. Dispatch has also lost the branch share.",
    lesson: "PAT changes the source of traffic crossing the public edge. A private branch prefix uses the routing table. Follow the destination before changing either path.",
    faults: ["nat-inside-missing","ospf-stale-static"], seeds: [27358,27571,28838],
  },
  {
    id: "C33", title: "New machines, old links",
    brief: "Two teams rebooted after the overnight work. The local and remote incidents arrived within a minute of each other.",
    lesson: "A router advertisement configures hosts on one link. OSPF forms a relationship between routers. A lost advertisement means something different in each case.",
    faults: ["ra-suppressed","ospf-area-mismatch"], seeds: [27090,27570,27679],
  },
  {
    id: "C34", title: "Both sides of the address book",
    brief: "The provider reports both circuits are up. One health check uses only IPv6. The guest network still depends on IPv4.",
    lesson: "Each address family chooses its own default route and resolves its own next hop. A successful IPv4 test cannot close an IPv6 outage.",
    faults: ["ipv6-default-route","default-route"], seeds: [27996,28712,29021],
  },
  {
    id: "C35", title: "An empty desk and a full log",
    brief: "One workstation has gone completely quiet. The security review also left the offsite copy running late.",
    lesson: "The quiet desk needs its access link. The IPv6 edge needs the ICMPv6 messages that discover a neighbor. Keep the inbound review intact.",
    faults: ["ipv6-acl-nd","port-shut"], seeds: [27036,27229,28042],
  },
  {
    id: "C36", title: "The reply never arrived",
    brief: "One machine has no usable lease. Another has a valid lease but cannot complete its request across the router.",
    lesson: "A DHCP relay affects client startup. A bad server gateway affects the reply. Recheck the client after it gets a usable lease.",
    faults: ["helper-missing","server-gateway"], seeds: [27429,28300,28733],
  },
  {
    id: "C37", title: "Old address, new circuit",
    brief: "An archive operator sees a retired web page. The upload queue still stands at zero.",
    lesson: "An old address for the right name and a route pointing at the wrong next hop both look plausible. Check the destination and the family independently.",
    faults: ["dns-stale","ipv6-default-route"], seeds: [27055,28249,28413],
  },
  {
    id: "C38", title: "Two new floor plans",
    brief: "A ward remodel and a private circuit review ended before dawn. The remote clinic has started calling the main desk.",
    lesson: "Floor membership is a switching decision. A silent OSPF uplink is a routing decision. Keep client interfaces passive while restoring the router exchange.",
    faults: ["wrong-access-vlan","ospf-passive-wan"], seeds: [27914,28002,28066],
  },
  {
    id: "C39", title: "A call from the lobby",
    brief: "The lobby cannot start a visitor session. During the report, words vanish from the dispatch line.",
    lesson: "A DNS exception restores a particular exchange. It cannot fix a duplex mismatch. Compare both ends of the noisy link and place a full second call.",
    faults: ["duplex","acl-dns"], seeds: [27694,27889,28047],
  },
  {
    id: "C40", title: "The two crossings",
    brief: "Local records traffic stops on one floor, while the vendor says its IPv6 endpoint is up.",
    lesson: "A tagged VLAN must cross the building. Discovery messages must cross the edge filter. Restore only the traffic each path requires.",
    faults: ["trunk-pruned","ipv6-acl-nd"], seeds: [27072,27293,27454],
  },
  {
    id: "C41", title: "After the storm",
    brief: "The room was noisy enough to drown out the callers. They still have names that cannot be opened.",
    lesson: "Control the switching loop while keeping both risers. A quiet network cannot answer a query when the resolver process is stopped.",
    faults: ["stp-off","named-stopped"], seeds: [27811,28264,28455],
  },
  {
    id: "C42", title: "Two kinds of default",
    brief: "Staff report that remote sites vanished. Dispatch asks why the private link is visible while files remain out of reach.",
    lesson: "A client default gateway and a more specific router entry are different decisions. Compare the lease with the subnet plan and the active route with the learned route.",
    faults: ["dhcp-bad-router","ospf-stale-static"], seeds: [27556,27802,27814],
  },
  {
    id: "C43", title: "Before morning rounds",
    brief: "The nursing desk, staff laptop and overnight copy each need a signed handover. Record what each caller can and cannot reach.",
    lesson: "Treat the switch port, a lease option and a router advertisement separately. A green record screen on one desk proves only that desk’s path.",
    faults: ["port-shut","dhcp-bad-router","ra-suppressed"], seeds: [31431,32636,35682],
  },
  {
    id: "C44", title: "Three teams changed one night",
    brief: "A new laptop failed its first sign-in, a chart opened the wrong site and a backup worker cannot get out.",
    lesson: "Start with address acquisition, then resolution, then transport. A narrow discovery exception keeps the IPv6 review in force.",
    faults: ["helper-missing","dns-stale","ipv6-acl-nd"], seeds: [27648,28687,29381],
  },
  {
    id: "C45", title: "The recovery drill",
    brief: "A fresh ward login, the visitor portal and the branch desk are the three checks in the drill. The crew wants evidence from all of them.",
    lesson: "Separate local leasing from a public default route and a private routing exchange. Waiting for convergence matters after the private link changes.",
    faults: ["dhcp-stopped","default-route","ospf-passive-wan"], seeds: [28488,28518,29246],
  },
  {
    id: "C46", title: "Visitor day",
    brief: "The records desk needs both floors ready for visitors. A working kiosk must still be unable to open a patient file.",
    lesson: "An allowed trunk list, a server return route and a resolver exception must agree. A broad guest permit may make the portal work at the expense of isolation.",
    faults: ["trunk-pruned","server-gateway","acl-dns"], seeds: [27882,29760,30554],
  },
  {
    id: "C47", title: "The quiet hour",
    brief: "A dispatcher leaves a broken voice message about the annex. The familiar names on the night roster are also failing.",
    lesson: "Use call quality, resolver status and the advertised clinic network as independent observations. An established routing neighbor alone proves no application.",
    faults: ["named-stopped","duplex","ospf-network-gap"], seeds: [28825,29000,31816],
  },
  {
    id: "C48", title: "Sign the morning log",
    brief: "At handover, three owners want their own evidence. Records, the upload operator and the remote clinic are waiting on the line.",
    lesson: "Compare a local listener, an IPv6 next hop and a stale static route that wins on administrative distance against an OSPF route of equal length. Close the log with each owner’s own test after the last change.",
    faults: ["nginx-stopped","ipv6-default-route","ospf-stale-static"], seeds: [31452,33949,34519],
  },
];
