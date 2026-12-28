// Interpret a transcript, never hidden state. A reading needs a matching
// command AND an observed line. Trainer notes, prompts, omitted rows and
// the incident's expected answer cannot supply evidence.
import { WORDS } from '../exam/words.js';
import { fmtIp, hostRange, inSubnet, maskToPrefix, networkOf, parseIp } from '../engine/ipv4.js';

const vocabulary=new Map(WORDS.map(w=>[w.a,w]));
function quote(lines,filter) {
  return lines.filter(x=>filter.test(x)).slice(0,14);
}

// Work a specific example only from the excerpt. The Windows gateway
// field can put an IPv6 value first and continue on the following line.
function localRange(rows) {
  const address=rows.find(x=>/IPv4 Address/.test(x))?.match(/: +([\d.]+)/)?.[1];
  const mask=rows.find(x=>/Subnet Mask/.test(x))?.match(/: +([\d.]+)/)?.[1];
  const linux=rows.find(x=>/^\s+inet (?!127\.)/.test(x))?.match(/inet ([\d.]+)\/(\d+)\b/);
  const ip=parseIp(address || linux?.[1]);
  const bits=linux ? Number(linux[2]) : maskToPrefix(mask);
  if (ip==null || bits==null || bits<0 || bits>32) return;
  const {first,last,count}=hostRange(ip,bits);
  const net=fmtIp(networkOf(ip,bits))+'/'+bits;
  const index=rows.findIndex(x=>/Default Gateway/.test(x));
  const field=index>=0 ? rows[index].match(/: +([\d.]+)\s*$/)?.[1] ||
    rows[index+1]?.match(/^\s+([\d.]+)\s*$/)?.[1] : null;
  const gateway=parseIp(field);
  const local=gateway!=null && inSubnet(gateway,ip,bits);
  const facts=[
    [net,fmtIp(ip)+(mask?' with mask '+mask:'')+' leaves '+(32-bits)+' bits for the host part.'],
    ['Host range',fmtIp(first)+' to '+fmtIp(last)+' · '+count+' address'+(count===1?'':'es')+'.'],
  ];
  if (gateway!=null) facts.push(['IPv4 gateway',field+(local?' falls inside this prefix.':' falls outside this prefix.')]);
  return facts;
}

function example(cmd,rows) {
  const text=rows.join('\n');
  if (/^ipconfig\b|^ip (?:-4 )?a/.test(cmd)) return localRange(rows);
  if (/^nslookup\b/.test(cmd)) {
    const resolver=text.match(/^Server:.*\nAddress:\s+(\S+)/m);
    const answer=text.match(/^Name: +([^\n]+)\nAddress(?:es)?: +(\S+)/m);
    if (resolver && answer) return [['Resolver',resolver[1]],['Answer',answer[1]+' → '+answer[2]]];
  }
  if (/^ping\b/.test(cmd)) {
    const linux=text.match(/(\d+) packets transmitted, (\d+) received/);
    const ios=text.match(/Success rate is \d+ percent \((\d+)\/(\d+)\)/);
    const windows=text.match(/Sent = (\d+), Received = (\d+), Lost = (\d+)/);
    if (windows && /unreachable|TTL expired|fragment/i.test(text)) return;
    const counts=linux || windows;
    if (counts || ios) {
      const sent=Number(counts?counts[1]:ios[2]),got=Number(counts?counts[2]:ios[1]);
      if (sent>0 && got<=sent) return [['Loss',(sent-got)+' missed ÷ '+sent+' sent × 100 = '+Number((100*(sent-got)/sent).toFixed(1))+'% in this sample.']];
    }
  }
  if (/^netsh wlan/.test(cmd)) {
    const ssid=text.match(/^\s*SSID\s+: (.+)$/m)?.[1],channel=text.match(/Channel\s+: (\d+)/)?.[1];
    if (ssid && channel) return [['Association',ssid+' · channel '+channel+' at the time of the reading.']];
  }
  if (/^sh\w* int\w* stat/.test(cmd)) {
    const items=[['connected','Link up'],['disabled','Disabled'],['notconnect','No link']].flatMap(([state,label])=>{
      const ports=rows.filter(row=>row.split(/\s+/).includes(state)).map(row=>row.split(/\s+/)[0]);
      return ports.length?[[label,ports.join(', ')]]:[];
    });
    if (items.length) return items;
  }
}

export function interpret(command,output) {
  const lines=output.filter(x=>typeof x==='string').flatMap(x=>x.split('\n')).filter(x=>x.trim());
  const cmd=command.trim().replace(/\s+/g,' ').toLowerCase().replace(/^sudo /,'').replace(/^do /,'');
  if (cmd.endsWith('?')) return; // a list of words says nothing about the network
  const has=pattern=>lines.some(x=>pattern.test(x));
  const read=(title,filter,right,trap,reason,words='')=>{
    const evidence=quote(lines,filter);
    if (!evidence.length) return;
    return {title,evidence,right,trap,reason,example:example(cmd,evidence),
      terms:words.split(' ').map(key=>vocabulary.get(key)).filter(Boolean)};
  };

  // Echo errors can come from this host, a router in between or a
  // destination. Avoid inferring where a silent packet disappeared.
  if (/^(?:ip (?:-4 )?r\w* |ping\b)/.test(cmd) && has(/Network is unreachable/i))
    return read('No route here',/Network is unreachable/i,
      'This host could not select a path to the address.','A packet reached the destination and was refused.',
      'A local routing error can occur before a frame leaves the desk. Look for a connected route, a more specific route or a usable default.','IP CIDR');
  if (/^ping\b/.test(cmd)) {
    if(has(/could not find host|name or service not known|temporary failure in name/i))
      return read('A name failed first',/could not find host|name or service not known|temporary failure in name/i,
        'The host could not resolve the name for this test.','The far end ignored an echo request.',
        'The program needs a destination address before it can send the first echo. Compare a direct name lookup with a known address.','DNS IP ICMP');
    if(has(/frag(?:ment| needed)/i))
      return read('Packet size',/frag(?:ment| needed)|Pinging .*bytes/i,
        'The requested packet was too large for the path without fragmentation.','The destination rejects every packet size.',
        'Test a smaller payload over the same path. Ordinary IPv4 echo adds 20 bytes of IP header and 8 bytes of ICMP header to the chosen data size.','MTU ICMP');
    if(has(/(?:Destination .*unreachable|TTL expired|Time to live exceeded)/i))
      return read('A device reported a problem',/Destination .*unreachable|TTL expired|Time to live exceeded/i,
        'A device reported that it could not deliver a probe.','The application at the far end answered.',
        'Read the address after From or Reply from. It identifies the reporter, which could be your own desk or a router. An error can count as a received packet on Windows.','ICMP ARP');
    if(has(/bytes from |Reply from .*time[=<]|Success rate is [1-9]/i))
      return read('Echo reply',/bytes from |Reply from .*time[=<]|Success rate is |packet loss|Lost = /i,
        'At least one echo made the round trip.','The web service must be ready to accept a connection.',
        'Check the source of the reply and the loss count. An echo uses ICMP. A web page still needs the right name, a working transport connection and a responding application.','ICMP TTL TCP');
    return read('No echo observed',/100% (packet )?loss|100% lost|Request timed out|Success rate is 0 percent/i,
      'At least one probe had no echo reply in the test window.','The destination is definitely powered off.',
      'A filter, loss or a missing return route can also hide a reply. Check a nearby point on this path and try the actual application.','ICMP');
  }
  if (/^(?:tracert|traceroute|pathping)\b/.test(cmd))
    return read('A path made from replies',/^\s*\d+\s+(?:\*|[\d<]|\S+\s+\()|Request timed out|Trace complete/i,
      'Each responding hop identifies a point that could send a reply.','An asterisk proves all traffic stopped at that hop.',
      'The tool sends separate probes with increasing hop limits. A router may forward traffic without answering a probe. Check whether a later hop or the destination responds.','TTL ICMP');
  if (/^ipconfig(?: |$)/.test(cmd)) {
    if(has(/unable to contact your DHCP server/))
      return read('Address request timed out',/unable to contact your DHCP server|timed out/i,
        'The client did not confirm a lease in this exchange.','The server process is definitely stopped.',
        'Follow the client link, VLAN and relay path in both directions. A server can be running and still have no usable address to offer. A prior lease may still be valid.','DHCP VLAN');
    if(has(/Media disconnected|media disconnected/))
      return read('Start with the adapter',/Media disconnected|media disconnected|adapter .*:/i,
        'The adapter reports no connection.','The server refused to issue an address.',
        'Verify a cable or Wi-Fi association first. A disconnected adapter cannot deliver a fresh request to the server.','NIC DHCP');
    if(has(/Autoconfiguration IPv4 Address/))
      return read('An address chosen locally',/Autoconfiguration IPv4 Address|Subnet Mask|Default Gateway|DHCP Enabled/,
        'Windows chose a link-local IPv4 address.','A DHCP server confirmed this address.',
        'The 169.254 range is a fallback here. Two local devices might still communicate. Check how requests would reach an address server before assuming a service failure.','APIPA DHCP');
    if(cmd.includes('/displaydns') && has(/Could not display the DNS Resolver Cache/))
      return read('No saved answer shown',/Could not display the DNS Resolver Cache/,
        'There is no cached answer to inspect here.','The name server has lost all its records.',
        'This checks only the desk’s resolver cache. Try a named request and inspect the cache again. Use a direct lookup to check what the server publishes.','DNS TTL');
    if(cmd.includes('/displaydns'))
      return read('What this desk remembers',/Record Name|Time To Live|Host\) Record|AAAA\s+Record|Record Type/i,
        'This is the desk’s saved copy of an answer.','This must be the newest published value.',
        'Compare the record name, address and remaining lifetime with a separate query to the server. A cached answer can survive a server edit.','DNS TTL');
    if(cmd.includes('/flushdns'))
      return read('Clearing a local copy',/flushed the DNS Resolver Cache/i,
        'The desk cleared its cache.','The authoritative records changed on the server.',
        'The next lookup needs a fresh answer. Check the new value and try the service by name.','DNS TTL');
    if(cmd.includes('/release') && !has(/IPv4 Address/))
      return read('A released lease',/Default Gateway|adapter .*:/i,
        'No IPv4 address is shown for this adapter after release.','The switch port must have lost carrier.',
        'Releasing a lease removes the settings at the client. A new discovery can still use a connected link.','DHCP DORA');
    return read('Client settings',/IPv[46] Address|Subnet Mask|Default Gateway|DHCP Server|DNS Servers|DHCP Enabled|^\s{20,}(?:\d+\.\d+\.\d+\.\d+|fec0:\S+)\s*$/,
      'These are settings the client has now.','Every address shown has just passed a connectivity test.',
      'The mask helps decide what is local. The gateway carries remote traffic. The DHCP server issued the lease and can be elsewhere. A DNS server supplies names. Check each role against the plan.','IP DHCP DNS');
  }
  if (/^(?:nslookup|dig|host)\b/.test(cmd)) {
    if(has(/NXDOMAIN|Non-existent domain|can't find .*: (?:server failed|No answer)|records available for/i))
      return read('A negative answer',/NXDOMAIN|Non-existent domain|can't find |records available for|status: SERVFAIL/i,
        'A resolver reported a name or answer problem.','The application refused a connection.',
        'Read the exact name, query type and server. A DNS error and a service connection error come from different stages.','DNS FQDN');
    if(has(/timed out|no servers could be reached/i) && !has(/^Name:\s+/i))
      return read('An unanswered query',/timed out|no servers could be reached|^Server:/i,
        'At least one name request did not get a timely reply.','The name is definitely absent from the zone.',
        'A timeout can reflect the server, transport or route. A negative DNS response would be evidence that a server actually answered.','DNS UDP');
    // the server answered, and no line follows its own name and address
    if(cmd.startsWith('nslookup') && lines.filter(l=>l.trim()).every(l=>/^(?:Server|Address):/.test(l)))
      return read('No record of this type',/^(?:Server|Address):/,
        'The resolver answered and listed no record of the type asked for.','The name does not exist.',
        'Only the two lines about the resolver came back. A name can have an address and still lack an MX, TXT or CNAME record. A name that does not exist brings a Non-existent domain message.','DNS MX');
    return read('A direct lookup',/^Server:|^Name:|^Address(?:es)?:|^\S+\s+\d+\s+IN\s+|^[\da-f:.]+$/i,
      'This lookup checks the resolver separately from the application.','A web connection to the returned address succeeded.',
      'In nslookup the first address is usually the resolver. Look under the requested name for its answer. A records carry IPv4 addresses and AAAA records carry IPv6 addresses. A browser may still use an earlier answer.','DNS A FQDN');
  }
  if (/^curl\b/.test(cmd)) {
    if(has(/^curl: \(6\)/))
      return read('Name resolution',/^curl: \(6\)/,
        'The name lookup failed before a connection could start.','The web server denied this user access.',
        'Read the hostname and query the configured resolver. There is no HTTP response code in this error.','DNS URL');
    if(has(/^curl: \(60\)/))
      return read('Identity check',/^curl: \(60\)|subjectAltName|certificate verify/i,
        'The peer’s identity could not be verified for this request.','There was no network path to any server.',
        'Inspect the requested hostname, certificate names, trust and dates. A reachable listener can still fail this check.','TLS PKI');
    if(has(/^curl: \(35\)/))
      return read('TLS handshake',/^curl: \(35\)/,
        'The connection opened and the TLS handshake failed.','The certificate was checked and refused.',
        'Compare the scheme with the port. An https:// address sent to a port that speaks plain HTTP ends this way. A certificate that fails its check gives code 60.','TLS HTTPS TCP');
    if(has(/^curl: \((?:7|28)\)/))
      return read('No completed request',/^curl: \((?:7|28)\)|^\* (?:Trying|connect to)/i,
        'The connection failed or the request timed out.','The server returned an HTTP access denial.',
        'Look for the attempted address and port. A refusal suggests a closed listener or an active rejection. A timeout has several possible causes. A 403 would be an HTTP reply.','TCP HTTPS');
    const status=lines.find(l=>/^<?\s*HTTP\/[\d.]+ \d{3}/.test(l));
    if(!status) return;
    const code=Number(status.match(/ (\d{3})/)[1]);
    const meaning={
      200:['This specific resource answered successfully.','Every backend and every address family is healthy.',
        'Read the path and the body. A health endpoint can succeed while the actual application fails. Another address family or worker needs its own test.'],
      400:['The server received a request it could not read.','The server is offline.',
        'Read the body for the reason. Plain http:// sent to a port that expects TLS is a common one. Compare the scheme with the port.'],
      401:['The service requires acceptable authentication.','The request never made it past the switch.',
        'The service responded. Check the identity or session before changing network access.'],
      403:['The service refused this request.','A router dropped every packet on this path.',
        'An HTTP denial is an application response. Test an allowed operation as well. A deliberate denial may be part of the policy.'],
      404:['The server could not provide this resource.','The entire server is offline.',
        'Check the virtual host and the path. A different URL on the same server may work.'],
      503:['A web service answered but could not serve the request.','The client never established a connection.',
        'A proxy may be reachable while its workers or dependencies are unavailable. Check the service behind the listener.'],
    }[code];
    if(meaning) return read('HTTP '+code,/^<?\s*HTTP\/[\d.]+ \d{3}|^\{.{1,160}\}$/, ...meaning,'HTTP HTTPS TCP');
  }

  if (/^ip (?:-[46] )?a(?:dd?r?)?\b/.test(cmd))
    return read('An interface address',/^\s+inet6? (?!127\.|::1 )|^\d+: (?!lo:)/,
      'The output shows the interface and its own addresses.','The router has a return path to this host.',
      'Read the number after the slash as the network prefix length. Ignore the loopback device when checking the cable. Compare the connected network with the intended destination.','IP NIC CIDR');
  if (/^ip (?:-[46] )?r(?:oute)?(?: |$)/.test(cmd))
    return read('Local routing decision',/^(?:default |(?:[a-f0-9:.]+)(?:\/\d+)?\s+(?:dev|via|proto) )/i,
      'The local table describes a way to send traffic.','The return path has also been tested.',
      'A destination on a directly connected network uses that interface. The word via identifies a next hop. The longest matching prefix wins, and default covers otherwise unmatched destinations.','IP CIDR ARP');
  if (/^(?:arp(?: |$)|ip (?:-[46] )?n\w*\b|netsh interface ipv6 show neigh)/.test(cmd)) {
    if(has(/\b(?:FAILED|INCOMPLETE)\b/i))
      return read('An unresolved neighbor',/\b(?:FAILED|INCOMPLETE)\b/i,
        'At least one local neighbor mapping is missing or unresolved.','The web server sent an HTTP error.',
        'The entry might be for the destination or for a gateway. Check the next hop for this address and whether the two neighbors share a working local link.','ARP MAC');
    return read('Local neighbor cache',/\blladdr\b|(?:[0-9a-f]{2}-){5}[0-9a-f]{2}\s+/i,
      'The host remembers a local address mapping.','The Ethernet address must belong to the remote application server.',
      'A remote packet normally uses the local router’s Ethernet address. A cached entry can outlive the connection. Check the state and the route as well as the address.','ARP MAC');
  }
  if (/^systemctl\s+status\b/.test(cmd))
    return read('Process state',/\.service - |^\s+Active:/,
      'Active describes the state reported by the service manager.','Loaded means users can reach the service.',
      'Loaded means a unit definition exists. Look for active (running), inactive or failed on the Active line. Even a running service needs a listening socket and a working path.','TCP UDP');
  if (/^journalctl\b/.test(cmd)) {
    if (has(/-- No entries --/))
      return read('An empty journal',/-- No entries --/,
        'There are no matching records in this view.','No events occurred anywhere.',
        'Check the selected unit, time window and source. Generate a known event. Trace its path from the source buffer to the collector before trusting the absence of a record.','NTP UDP');
    if (has(/%SYS-\d-TEST:/))
      return read('Received events',/%SYS-\d-TEST:/,
        'These marker IDs appear in the receiving journal.','Every source event must have arrived.',
        'The collector and source can have different timestamps. Match a unique ID and its severity number on both sides. Look for missing levels as well as unexpected ones.','NTP UDP');
    if(has(/DHCP(?:DISCOVER|OFFER|REQUEST|ACK|NAK)/))
      return read('Server side of a lease',/DHCP(?:DISCOVER|OFFER|REQUEST|ACK|NAK)/,
        'The log tells us which messages the server handled.','The log proves the client installed the new settings.',
        'Compare timestamps and client MACs. A logged acknowledgement can still be dropped on the return path. Read the settings on the client too.','DHCP DORA MAC');
    return read('Events in order',/\[\d+\]: |%[A-Z_]+-\d-/,
      'These records tell us what was logged at those times.','The latest entry guarantees the service is healthy now.',
      'Match the timestamp, device or process and message. A past error can survive a repair in the log. Repeat a client test.','NTP');
  }
  if (/^(?:dhcpd\s+-t|named-checkzone)\b/.test(cmd))
    return read('Check before loading',/error|fail|line [\d]+:|expect|^OK$|^zone |configuration file|^Config file:|^Internet Systems Consortium/i,
      'This tool checks a file before it is used.','Running this command applies the settings to every client.',
      'Look for the file, line number or serial and any errors. A check does not start the service, reload the live zone or refresh a client’s cache.','DHCP DNS');
  if (/^netsh wlan show int/.test(cmd))
    return read('Association and radio link',/^\s*(?:State|SSID|BSSID|Band|Channel|Signal|Authentication|Receive rate|Transmit rate)\s*(?:\(Mbps\))?\s*:/i,
      'This reports the state of the wireless link at this client.','The displayed link speed is the application throughput.',
      'Check association first, then the network name, access point and channel. Shared airtime, interference and the return signal can limit delivered throughput.','SSID BSSID WLAN');
  if (/^route print/.test(cmd))
    return read('Windows route table',/On-link|\b0\.0\.0\.0\s+0\.0\.0\.0|::\/0/,
      'The table describes where Windows sends matching packets.','Each gateway in the table has just answered.',
      'Use the longest matching prefix. On-link means delivery through the attached network. Check the chosen interface before testing the next hop.','IP CIDR');
  if (!/^sh\w*\s+/.test(cmd)) return;
  if (has(/TDR test last run on:/))
    return read('Stored copper test',/TDR test last run on:|Local pair|Pair [A-D]/,
      'These results belong to the last test at the time shown.','Repatching automatically updates this table.',
      'Open means a pair ended without a proper termination. Read the estimated distance and its tolerance. Run the cable test again after changing a lead.','TDR');
  if(has(/DHCP_SNOOPING drop message/))
    return read('A switch rejected a reply',/DHCP_SNOOPING drop message/,
      'An untrusted switch port received a server message.','The client accepted the address in that message.',
      'Read the message type and source MAC. Match it to a port in the MAC table, then compare the trust settings and client capture. The sender might be a relay.','DHCP MAC');
  if (has(/Switch DHCP snooping is /))
    return read('Inspection and trust',/Switch DHCP snooping is |Insertion of option|following VLANs|^\s*\d+(?:[,-]\d+)*$|^Gi\S+\s+yes/i,
      'The global setting, VLAN and trusted ports have different jobs.','Switching inspection on automatically replaces every old lease.',
      'Check whether the feature is on, applies to the desk VLAN and trusts the relay uplink. A lease accepted earlier can last beyond the change. A fresh exchange tests the policy.','DHCP VLAN');
  if (has(/Mac Address Table|^\s*\d+\s+[a-f\d]{4}\.[a-f\d]{4}\.[a-f\d]{4}\s+DYNAMIC/i))
    return read('Learned location',/^\s*\d+\s+[a-f\d]{4}\.[a-f\d]{4}\.[a-f\d]{4}\s+DYNAMIC/i,
      'The switch learned this source in a VLAN on a port.','The sender must be directly plugged into this switch.',
      'Read across the row from VLAN and MAC to port. If the port is an uplink, the source can be behind another switch. Learning a source does not establish its identity.','MAC VLAN');
  if (has(/Vlans allowed on trunk/i))
    return read('What crosses a trunk',/^(?:Port\s+|Gi\S+\s+)/,
      'Different sections report permitted, active and forwarding VLANs.','Every allowed VLAN is necessarily forwarding.',
      'Find the same interface in each section and follow the VLAN number through the lists. Check the opposite end of the trunk as well.','VLAN STP');
  if (has(/VLAN Name\s+Status\s+Ports/i))
    return read('Access membership',/VLAN Name\s+Status|^\s*\d+\s+\S.*\sactive\b/i,
      'The table lists local VLANs and access ports.','This shows every VLAN allowed on a trunk.',
      'Match the access port with its VLAN. Then check the trunk separately. A VLAN can exist locally without crossing the uplink.','VLAN');
  if (has(/Port\s+Name\s+Status/) || /^sh\w* int\w* stat/.test(cmd))
    return read('Switch link state',/Port\s+Name\s+Status|^(?:Gi|Fa|Te)\S*.*\s(?:connected|notconnect|disabled|err-disabled)\s/i,
      'Status describes the local port and link.','Connected proves end-to-end service.',
      'Disabled means administratively down. Notconnect means no active link. Connected still leaves the VLAN, negotiated settings, addresses and service untested.','NIC VLAN');
  if (has(/5 minute output rate [1-9]\d{8,} bits\/sec/))
    return read('Interface load',/line protocol is |5 minute (?:input|output) rate|packets (?:input|output)/,
      'This router reports an average in bits per second.','The number is a byte counter that resets every five minutes.',
      'Check the direction. An octet counter is cumulative. To compare it with this average, measure its change over a known interval and convert octets to bits.','SNMP');
  if (has(/Clock is (?:un)?synchronized/))
    return read('Router clock',/Clock is (?:un)?synchronized|clock offset is/,
      'The clock reports its synchronization state.','Matching timestamps alone prove that both devices use the approved server.',
      'Read the reference address and stratum. A free-running clock can reverse the apparent order of events on two devices.','NTP');
  if (has(/address\s+ref clock\s+st/))
    return read('Configured time sources',/ref clock|^[ *]~|sys.peer/,
      'The star marks the selected peer.','A configured peer always answers.',
      'A tilde marks configuration. Compare reach and the selected peer with the approved address, then test a new event.','NTP');
  if (has(/Trap logging: level/) && has(/Logging to |%SYS-\d-TEST/)) // every device prints the level; only with a collector is there something to compare
    return read('Logging policy',/Trap logging: level|Logging to |%SYS-\d-TEST/,
      'The router can keep events that it does not forward.','Every event in the local buffer reached the collector.',
      'Lower severity numbers have higher priority. Check the threshold and destination here, then find the same marker in the server journal.','UDP');
  if (has(/Neighbor ID\s+Pri\s+State/))
    return read('Routing neighbors',/Neighbor ID\s+Pri|^\d+\.\d+\.\d+\.\d+\s+\d+\s+/,
      'The table reports OSPF neighbor states.','FULL proves all desired routes are installed.',
      'FULL means the two neighbors have synchronized their databases. Check the actual route table for each destination and in each direction.','OSPF');
  if (has(/Timer intervals configured|No Hellos \(Passive interface\)/))
    return read('Hello timing',/Internet Address.*Area|Timer intervals configured|No Hellos|Neighbor Count/i,
      'This output describes the local routing interface.','The router at the other end necessarily agrees.',
      'Compare area and Hello and Dead intervals on both ends. A passive interface can advertise its network without sending Hellos.','OSPF');
  if (/^sh\w* ip(?:v6)? (?:rou|ro\b|r\b)/.test(cmd)) {
    if(has(/IPv6 Routing Table|::\/\d+/))
      return read('Installed IPv6 paths',/IPv6 Routing Table|^\s*(?:[CLSO]|S\*)\s+.*:\S+\/\d+|^\s+via\s+/,
        'These are IPv6 paths on this device.','These routes prove the IPv4 path as well.',
        'Read a prefix with its next line. A link-local next hop must be tied to an interface. ::/0 is the IPv6 default. Test each address family separately.','IP SLAAC');
    return read('Installed IPv4 paths',/Gateway of last resort|^\s*(?:[CLSO]|S\*)\s+(?:IA\s+)?\d+\./,
      'The table shows routes in use on this router.','Every configured route must be here.',
      'C means connected, L local, S static and O learned by OSPF. A matching longer prefix takes precedence. Check the reverse direction on the other router.','IP CIDR OSPF');
  }
  if (has(/access list (?:\S+)/i) && /^sh\w* (?:ip(?:v6)? )?acc/.test(cmd))
    return read('Policy order',/access list |^\s*(?:\d+ )?(?:permit|deny)\s/i,
      'The list describes rules in evaluation order.','The existence of a list proves it is active on the right interface.',
      'Read from the top to the first matching rule. Check the attachment point and direction, then test both an allowed request and a restricted one.','ACL TCP UDP');
  if (has(/^line vty /) && /\| (?:section|sec) line vty/.test(cmd))
    return read('Remote terminal policy',/^line vty |^\s+(?:access-class|transport input|login)\b/,
      cmd.includes(' start')?'These are the saved remote terminal settings.':'These are the current remote terminal settings.',
      'Every device that can ping the router can manage it.',
      'Transport input controls the permitted protocols. An inbound access-class restricts sources. Compare the saved and running sections, then test both sources.','SSH ACL');
  if(has(/^\s*ip nat (inside|outside)/i))
    return read('Translation policy',/^\s*ip nat (inside|outside)/i,
      'The router has translation settings.','One particular client has a working translation.',
      'Read each interface role and the rule that selects traffic. A filtered view can hide the interface names. Send a connection from each client and check the table.','NAT PAT ACL');
  if (/^sh\w* (?:run|sta)/.test(cmd))
    return read('Configuration and operation',/^\s*(?:ip(?:v6)? route |ntp server |logging (?:host|trap) |ip helper-address |switchport (?:trunk|access)|ip access-group )/,
      'The listed statements are configuration instructions.','All of these services have passed an operational check.',
      'Running settings govern the device now. The startup copy is read at boot. Compare the intended configuration with actual forwarding or a fresh service check.','IP');
  if (has(/Interface\s+IP-Address\s+OK/))
    return read('Interface summary',/Interface\s+IP-Address|^(?:Gi|Fa|Te|Vl|Se)\S*\s+\S+\s+YES/,
      'Status and Protocol describe the local interface.','Two up columns prove the far network can reply.',
      'Administratively down means the port was shut locally. Up and up supports local delivery. Check the address and both routing tables to go farther.','IP');
  if (has(/Helper address/))
    return read('Relay destination',/Helper address|Internet address is |access list is /,
      'This shows where a relay would send selected broadcasts.','A remote server has already issued a lease.',
      'The client broadcast normally stops at the router. A helper on the client-facing interface can forward it to a server. The server and return path still need testing.','DHCP IP');
  if (has(/IPv6 is enabled|IPv6 is disabled|ND router advertisements/i))
    return read('IPv6 on a link',/IPv6 is |ND router advertisements|link-local address|subnet is /i,
      'This is the router’s view of the interface.','Every client has a usable IPv6 default route.',
      'Look for the link-local address and advertisement settings. Check the client separately for a usable address and default router.','SLAAC');
  if (has(/line protocol is /))
    return read('Link and duplex',/line protocol is |duplex,|input errors|output errors|late collision/i,
      'These settings and counters describe this end of the link.','Both ends are guaranteed to agree on duplex.',
      'Compare the two ends. A link may come up despite a duplex mismatch. An error count can come from an earlier fault, so compare two readings with traffic between them.','NIC CRC');
  if (has(/Clock is (?:un)?synchronized|stratum, reference/i))
    return read('Clock source',/Clock is |reference |stratum/i,
      'This reports the clock used by this device.','Timestamps from other devices must be aligned.',
      'Check synchronization and the selected reference on each device before correlating timestamps. Stratum 16 indicates an unsynchronized clock.','NTP');
  if (has(/Spanning tree enabled|This bridge is the root|Root ID/i))
    return read('Loop control',/Spanning tree enabled|This bridge is the root|Root ID|^\S+\s+(?:Root|Desg|Altn|Back)\s+/,
      'Spanning tree can hold a connected port out of forwarding.','Every physically connected link should forward at once.',
      'Compare the VLAN, elected root, port roles and states. A blocked alternate can be a healthy spare. Test how long traffic takes to return after a change.','STP VLAN');
  if(has(/Interface\s+Admin\s+Oper\s+Power/))
    return read('Power on a port',/Interface\s+Admin\s+Oper|^Gi\S+\s+(?:auto|off|static)|Available:/i,
      'Permission to draw power and actual allocation are separate.','A powered phone has completed a call.',
      'Read the configured mode, operating state and watts separately. Check the total budget, then test the phone service.','PoE');
  if(has(/Inside global\s+Inside local/i))
    return read('Address translation',/Inside global\s+Inside local|^(?:tcp|udp|icmp)\s+/i,
      'The router is displaying its current translation table.','The application must have returned a successful response.',
      'Compare the local inside address with the address used outside. Ports can distinguish sessions sharing one public address. An entry alone cannot confirm a reply.','NAT PAT TCP');
}

// The transcript keeps commands and output in display order. History may
// start halfway through a response, so never attach orphaned lines to it.
export function latestReadings(lines,limit=6) {
  const entries=[];
  let output=[];
  for (let i=lines.length-1;i>=0 && entries.length<limit;i--) {
    const row=lines[i];
    if(row?.t==='out') output.push(row.text);
    if(row?.t!=='cmd') continue;
    const command=String(row.text || '').trim();
    const result=interpret(command,output.reverse());
    if (result) entries.push({...result,command,prompt:row.prompt});
    output=[];
  }
  return entries;
}
