// Read a single, isolated observation with the duty engineer. The two
// interpretations describe the supplied evidence, not a diagnosis inferred
// from whatever a player typed. Use the actual variant of the installation.
import { net } from './district.js';
import { batteryReport, fiberReport } from '../engine/plant.js';
import { recovery, pool } from '../engine/station-cloud.js';
import { TRAPS, circuitRate, pollThreshold } from '../engine/operations.js';

const services = {
  'dhcp-stopped': ['DHCP', 'hand out a new lease', 'Some desks still have addresses, so this service is running.',
    'Clients can keep an earlier lease until it expires. An address on another desk says little about the server right now.'],
  'named-stopped': ['named', 'answer a fresh DNS query', 'Reaching the server by IP means its resolver is running.',
    'A reply to ping comes from the host. A new DNS query needs the resolver process as well.'],
  'nginx-stopped': ['nginx', 'accept a new web request', 'A successful ping proves nginx is accepting requests.',
    'The operating system can answer ICMP even when no process is listening for HTTPS.'],
};

function interpretation(eng,id) {
  const {s}=eng;
  const p=s.params, vlan=p.vlans.clinic;
  if(services[id]) {
    const [service,work,claim,why]=services[id];
    return [service+' cannot '+work+' in this state.',claim,'Active shows “inactive”. '+why];
  }
  switch(id) {
    case 'port-shut': return [
      'An administrative setting is holding this port down.',
      'The line protocol proves the cord has an open pair.',
      '“Administratively down” means the interface is disabled. A cable fault could coexist, but it takes another test to establish one.'];
    case 'wrong-access-vlan': return [
      'The link is up on a different access VLAN.',
      'The switch has no physical signal from this desk.',
      '“Connected” establishes carrier. Compare the VLAN column on Gi0/2 with the clinic assignment, '+vlan+'. A switch assigns an untagged frame to the access VLAN.'];
    case 'trunk-pruned': return [
      'Neither listed uplink admits the clinic VLAN.',
      'Both uplinks carry the clinic VLAN because both are trunking.',
      'Trunking describes the link mode. Check every range under “Vlans allowed on trunk”. VLAN '+vlan+' is missing from both lists, even before spanning tree chooses a path.'];
    case 'helper-missing': return [
      'This interface has no relay to the DHCP server.',
      'The NAT line forwards the client broadcast to the server.',
      'A new client broadcasts on its LAN. The gateway needs an ip helper-address pointing at '+net(p,'clinic',10)+' to relay this request. NAT marks a translation boundary.'];
    case 'dhcp-bad-router': return [
      'The laptop has a lease but the wrong default gateway.',
      'The laptop has fallen back to a self-assigned IPv4 address.',
      'The lease lists a DHCP server and a staff address. Read the separate gateway field against '+net(p,'staff',1)+'. A bad gateway can leave same-subnet devices reachable.'];
    case 'dns-stale': return [
      'The resolver replied with the wrong destination.',
      'The first address is the clinic web server.',
      'The address under Server belongs to the resolver. The address under Name is its answer. Compare that second address with '+net(p,'clinic',20)+' in the site plan.'];
    case 'default-route': return [
      'There is no usable IPv4 default in this routing table.',
      'This proves every external destination is unreachable.',
      'The query is for the default only. A more specific route may still work. Compare the configured next hop to the directly connected provider subnet before changing anything.'];
    case 'nat-inside-missing': return [
      'The clinic subinterface lacks its inside NAT designation.',
      'The VLAN tag already marks these sources for translation.',
      'The dot1Q line selects frames for the subinterface. A separate ip nat inside line identifies where local traffic enters the translation path.'];
    case 'acl-dns': return [
      'The deny for this district matches before the final permit.',
      'The permit for bootps also admits UDP queries to port 53.',
      'bootps is the DHCP server port, UDP 67. Follow a guest DNS request down the list. The internal destination matches the deny before the general permit.'];
    case 'stp-off': return [
      'This switch has no spanning tree for VLAN '+vlan+'.',
      'One redundant path is already in the blocking state.',
      'The output reports no instance. With two forwarding paths a broadcast can circulate. A protected spare would appear in an active tree with a port role and state.'];
    case 'duplex': return [
      'The automatic peer may detect 100 Mb/s and select half duplex.',
      'The peer learns full duplex from the speed of the signal.',
      'Both values are forced at this end. At 100 Mb/s the automatic peer can detect speed without learning duplex. Check both ends and watch collision counters under load.'];
    case 'server-mask': return [
      'The server will look for the staff laptop on its own link.',
      'The server will send the reply through the clinic gateway.',
      'The route says “dev eth0” with no “via”. A connected /16 covers both VLANs here. The server tries ARP on the clinic LAN for a host on the staff LAN. Check the assigned prefix before changing the gateway.'];
    case 'snmp-poll': return monitoringQuestion(s.ops);
    case 'server-gateway': return [
      'Local clients can work even when replies to staff fail.',
      'This default gateway handles replies to every local client.',
      'The connected /24 wins for local destinations. Remote staff need the default via '+net(p,'clinic',1)+'. Compare that next hop with the one on the first line.'];
    case 'ra-suppressed': return [
      'New clients cannot learn a default router from this interface.',
      'Having a /64 on the router guarantees clients receive a prefix.',
      '“ra suppress all” stops advertisements, including replies to solicitations. The router keeps its own address while clients miss the prefix and router lifetime.'];
    case 'ipv6-default-route': return [
      'An IPv6 default is installed, but the next hop needs checking.',
      'The router has no IPv6 default route installed.',
      'S ::/0 is a static default. Its next hop ends in ::9. Being on the connected /64 makes that address eligible, yet only Neighbor Discovery can establish whether a peer answers. IPAM lists ::1.'];
    case 'ipv6-acl-nd': return [
      'The explicit deny catches neighbor messages.',
      'The echo-reply permit covers all required ICMPv6 traffic.',
      'Neighbor solicitation and advertisement have their own ICMPv6 types. Each needs a match before the explicit deny. An echo reply is another type.'];
    case 'ospf-area-mismatch': return [
      'The two ends assign different areas to the private WAN.',
      'The router ID must be changed to match the other end.',
      'The wildcard 0.0.0.3 matches the WAN /30. That line puts it in area 1 while the other end uses area 0. Adjacency requires the same link area and distinct router IDs.'];
    case 'ospf-passive-wan': return [
      'The router is suppressing hellos on this WAN.',
      'The network line overrides the passive default.',
      'The network statement includes the WAN in OSPF. “passive-interface default” still prevents hellos unless the WAN has its own no passive-interface exception.'];
    case 'ospf-stale-static': return [
      'The selected branch route is static.',
      'The branch route was learned from an OSPF neighbor.',
      'S marks a static entry. An OSPF entry would start with O. For the same prefix this static route has lower administrative distance, so a healthy adjacency can still lead to the wrong forwarding choice.'];
    case 'ospf-network-gap': return [
      'The WAN can form a neighbor relationship while the clinic prefix is absent.',
      'The WAN network line also matches the clinic LAN.',
      'The 0.0.0.3 wildcard covers four WAN addresses. It misses '+net(p,'clinic',1)+'. A participating LAN can be advertised even with its client-facing interface passive.'];
    case 'management-console': return [
      'The saved line policy leaves no incoming remote transport.',
      'The saved line policy allows SSH from the management desk.',
      '“transport input none” disables incoming remote sessions on these lines. Check both startup and running configurations, then verify a new approved session.'];
    case 'wifi-profile': return s.wlan.config.ssid!=='HMN-Guest' ? [
      'The controller is advertising a different network name.',
      'The saved network is available but the channel is saturated.',
      'The kiosk expects HMN-Guest. Compare the first line with that exact name. A quiet channel cannot make a different network match the saved profile.'] : [
      'The kiosk and access point lack a shared security mode.',
      'The kiosk joined and is waiting for more airtime.',
      'A WPA2-only kiosk cannot join a WPA3-only cell. Check the association reason before interpreting the zero payload. New clients still need WPA3.'];
    case 'wifi-airtime': return [
      'The kiosk has joined, but little airtime is free.',
      'There is no security mode the two radios share.',
      '“Associated” means the radios agreed on a mode. Busy time exceeds the 35% limit. Reducing shared channel use can raise payload rate without changing the profile.'];
  }
  if(s.plant)return plantQuestion(eng,id);
  if(s.badges)return accessQuestion(s.badges.config,id);
  if(s.cloud)return cloudQuestion(s.cloud,id);
}

function monitoringQuestion(o) {
  if (o.port === TRAPS) return [
    'The trap arrived, but the poll targeted the notification port.',
    'The trap confirms the agent answered a poll on UDP 162.',
    'Notifications go to the manager on UDP 162. The manager sends polls in the other direction to the agent on UDP 161. Test each direction independently.'];
  if (o.counter === 'ifHCInOctets') return [
    'The poll measured traffic entering the interface.',
    'The two readings measure outbound traffic.',
    'In and Out are relative to the monitored interface. The carrier wants traffic leaving Gi0/0. Use the high-capacity output counter and take a fresh sample.'];
  if (o.counter === 'ifOutOctets') return [
    'The counter can wrap during a single sample interval.',
    'The difference between these readings gives the exact traffic volume.',
    'A 32-bit octet counter wraps after about 4.29 billion octets. This link can carry more than that in 60 seconds. Choose a high-capacity counter before calculating the rate.'];
  return [
    'The monitor measures outbound traffic but uses the wrong alarm level.',
    'The alarm is correct because this is a gigabit interface.',
    'The alarm uses the contracted rate. At '+circuitRate(o)+' Mb/s, 85% is '+pollThreshold(o)+' Mb/s. The current threshold uses the physical port speed instead.'];
}

function plantQuestion(eng,id) {
  const {fiber,outlets}=eng.s.plant;
  const port=eng.s.devices['DIST-SW-B'].ports['Gi0/6'];
  switch(id) {
    case 'optic-fit': {
      const optic=[fiber.rack,fiber.carrier].includes('SX');
      return [
        optic?'The SX module is for the wrong fiber type.':'The BX module expects a single strand.',
        'Both modules suit this link because they both run at 1 Gb/s.',
        optic?'This run is OS2 single-mode fiber. The installed SX unit is for a short multimode run. Check the data sheet for both ends before measuring the loss budget.':
          'This two-strand run uses separate fibers for transmit and receive. BX uses two wavelengths on one strand. Match the connection type as well as the rate.'];
    }
    case 'optic-loss': {
      const a=fiberReport(fiber).outward;
      return fiber.crossed ? [
        'The span has a reading but misses its spare margin.',
        'Any measurable light meets the contract.',
        'This direction has '+a.margin+' dB to spare. The minimum is 3 dB. Check the loss at each connector with the trace before repeating both measurements.'] : [
        'The transmitters face one another. Check polarity first.',
        'The meter proves the spare margin is exactly zero.',
        'No reading means the receiver has no useful signal to measure. Correct the transmit and receive pairing first. You may still have to fix loss on the span.'];
    }
    case 'optic-pair': return [
      'The two ends need complementary wavelengths.',
      'A single strand needs two identical BX units.',
      'Both modules here have the same suffix. A U module sends at 1310 nm and receives at 1490 nm. A D module reverses those roles. Each transmitter must match the other receiver.'];
    case 'handset': {
      if(port.adminUp)return [
        'The port is enabled, but inline power is administratively off.',
        'The data interface is administratively shut down.',
        'The phone draws zero watts. Read the power policy first. An unpowered endpoint can leave the link down even with the data interface enabled.'];
      if(!port.poeOff)return [
        'The data port is shut even though inline power is on auto.',
        'The switch policy explicitly disables inline power.',
        'Auto allows negotiation. The separate operational field says off. Read “administratively down” on the interface before looking for a broken handset.'];
      return [
        'Both inline power and the data interface are disabled.',
        'Enabling only the data interface will power the phone.',
        '“off” in the Admin column means inline power is disabled. The interface is also administratively down. A phone without a separate supply needs both settings restored.'];
    }
    case 'reserve-load': {
      const r=batteryReport(eng,outlets);
      const missing=r.missing[0].name;
      if(!r.supported)return [
        'The UPS would trip at startup with these loads.',
        'The runtime alone shows how long these services will last.',
        'Startup draws '+r.peakW+' W and '+r.peakVA+' VA. Exceeding either 200 W or 300 VA can trip the output before the runtime matters. '+missing+' also needs a protected outlet.'];
      return [
        'A critical load would drop out on loss of mains.',
        'Passing both peak limits protects every critical load.',
        missing+' is on mains only. Its demand is missing from the battery calculation. Repeat the peak and runtime checks after moving it.'];
    }
  }
}

function accessQuestion(c,id) {
  switch(id) {
    case 'identity-service':
      if(c.auth===1812)return [
        'The user can sign in but accounting lacks a receipt.',
        'The missing receipt means authentication failed.',
        'The authentication request received a reply on UDP 1812. Accounting uses its own listener on UDP 1813. Port 514 is for syslog here.'];
      if(c.acct===1813)return [
        'The authentication request uses the wrong listener.',
        'A correct accounting port also handles authentication.',
        'The sign-in request went to UDP 514. This service accepts authentication on UDP 1812 and accounting on UDP 1813. The port on one row cannot substitute for the other.'];
      return [
        'The two RADIUS destinations are reversed.',
        'The two RADIUS destinations are interchangeable.',
        'This server listens for authentication on UDP 1812 and accounting on UDP 1813. Using both numbers still fails when each message goes to the wrong listener.'];
    case 'access-roles':
      if(c.staff==='front')return [
        'The ward account has more authority than it needs.',
        'Reception must also have the ward lead role.',
        'The ward needs to read rounds. A ward lead can publish too. Use a reader role there and keep reception limited to the rota.'];
      return [
        'The reception desk can read too much.',
        'The desk with access to more pages is the safer setup.',
        'Reception only needs the rota. A ward reader or lead can read rounds as well. Check the denied actions alongside the required reads at both desks.'];
    case 'lost-device':
      if(c.closed==='none')return [
        'The old badge is revoked, but an existing session can survive.',
        'Revocation already ended the old session.',
        'Revocation applies to the badge. The session line says “Neither”. Check the old session separately and preserve the replacement kit.'];
      if(c.factors==='cards')return [
        'Both replacement factors rely on possession.',
        'A badge and a hardware key prove two different factor types.',
        'Both items are things you have. Add a different factor type, such as something you know. Revoking both kits also blocks the replacement.'];
      return [
        'The password and PIN both rely on knowledge.',
        'The password and PIN count as independent factor types.',
        'Each secret is something you know. Pair one with a possession factor. Ending sessions alone also leaves the missing badge available for a new login.'];
    case 'spare-radio': return [
      'The radio needs separate checks for wired isolation and airtime.',
      'Closing this switch port will always turn off the radio.',
      'The inventory tag identifies the unapproved unit. Its power supply is independent of the switch. Check the wired port and confirm that the radio stops transmitting.'];
    case 'service-name':
      if(c.bundle==='A')return [
        'The wildcard covers one label too few for the clinic.',
        'The district issuer makes the wildcard valid for every subdomain.',
        '*.example can match one label, as in ops.example. The requested name clinic.ops.example has another label. The issuer check cannot fix that mismatch.'];
      if(c.bundle==='B')return [
        'The name matches but the validity period has ended.',
        'The exact name is sufficient for a trusted connection.',
        'The name and the issuer match. The expired certificate still fails the date check. All three tests must pass.'];
      return [
        'The name is covered, but the issuer is untrusted here.',
        'The wildcard is too short for clinic.ops.example.',
        '*.ops.example covers the single clinic label. The current bundle chains to Staging CA. The clinic requires a chain to District CA.'];
  }
}

function cloudQuestion(site,id) {
  const c=site.config;
  switch(id) {
    case 'target-check':
      if(c.path==='/live')return [
        'A warming process can enter the pool too early.',
        'Every admitted worker is ready to take requests.',
        'The liveness check only establishes that the process is running. The serving count is smaller than the admitted count. Route requests after the readiness check succeeds.'];
      if(c.target===443)return [
        'The probe admits workers, but requests use the wrong port.',
        'The probe is refusing every worker.',
        'Compare the two counts. The pool admitted workers on the readiness listener. Real requests need the separate application port 8443 on these workers.'];
      return [
        'No workers have passed the admission test.',
        'The listener for real requests is the only problem.',
        'Zero of zero means the pool admits nobody. The readiness listener on these workers is 8080. Port 443 belongs to the public endpoint.'];
    case 'feed-source':
      if(c.mapWorker==='Public')return [
        'A request arrives at the vendor from a different source.',
        'The vendor receives no requests from the installation.',
        'The recorded source ends in .43. The vendor has approved .42. A public mapping on a worker also violates the requirement to keep those hosts private.'];
      return [
        'One missing route prevents a request from reaching the vendor.',
        'The vendor saw a request from an unapproved address.',
        '“No request” gives no source address to compare. The '+(c.privateRoute==='Drop'?'private':'public')+
        ' routing table drops the traffic. Follow the private worker to the translator and then the internet gateway.'];
    case 'catalog-peer':
      if(c.grant.endsWith('/24'))return [
        'Only one of the two worker networks is covered.',
        'This /24 covers both worker networks.',
        'A /24 fixes the third octet. Here it contains 16 and misses 17. A /23 beginning at 16 covers both without including 18.'];
      if(c.grant.endsWith('/22'))return [
        'The grant includes an adjacent network.',
        'The reply rule covers the client’s temporary port.',
        'This /22 spans third octets 16 to 19. Only 16 and 17 belong. The client used a temporary source port. It becomes the destination on the reply.'];
      return [
        'The address range fits, but the forward path drops traffic.',
        'A wider return route is all that is missing.',
        'The /23 covers the two approved /24 networks. The forward route still says Drop. Check the client port range on replies after restoring that direction.'];
    case 'zone-reserve': {
      const total=c.east+c.west;
      const weakest=Math.min(pool(site,'east').capacity,pool(site,'west').capacity);
      if(weakest>=250)return [
        'Either hall can serve the peak, but the worker count is too high.',
        'The surviving hall would fall below 250 requests per second.',
        'The smaller capacity is '+weakest+' requests per second, enough for the peak. Count the '+total+' workers against the budget of seven.'];
      return [
        'At least one hall cannot carry the peak on its own.',
        'The combined worker count proves a single hall can take over.',
        'The smaller surviving capacity is '+weakest+' requests per second. Compare each hall separately with 250, then check the combined budget.'];
    }
    case 'region-move': {
      const r=recovery(c);
      if(r.seconds<=120)return [
        'The time to resume fits, but too much recent work could be missing.',
        'Resuming within 120 seconds also limits data loss to five minutes.',
        'Promotion plus cache time gives '+r.seconds+' seconds to recover. Copies are '+c.interval+' minutes apart. That interval sets a separate limit on potential lost work.'];
      return [
        'Some clients could still be waiting after 120 seconds.',
        'The copy interval tells you how quickly clients can reconnect.',
        'Allow '+r.promotion+' seconds for detection and promotion plus '+c.ttl+' seconds for a cached address. That is '+r.seconds+' seconds for updated records. '+
          (r.both?'Check copy frequency separately for data loss.':'An AAAA update alone also leaves IPv4 clients on the old address.')];
    }
  }
}

// Preserve ordering while switching faults or reopening a reading. This
// never advances the simulator's random state or writes a course answer.
export function readingQuestion(eng,fault,seed) {
  const [supported,misread,why]=interpretation(eng,fault.id);
  const answer=(seed ^ (seed>>>5) ^ fault.id.length ^ fault.id.charCodeAt(0)) & 1;
  return { choices:answer?[misread,supported]:[supported,misread], answer, why };
}
