// On this bench the player uses the same shells that the clinic uses.
// The cards explain what evidence to gather. The closing checks use service
// state plus a test by the affected client after the most recent change.
import { BENCH } from './bench.js';
import { LEASE_FILE, ZONE_FILE, ZONE, leaseReady, published, webReady, healthUrl, serviceName } from './service-bench.js';
import { parseIp } from '../engine/ipv4.js';

const { A, P } = BENCH;
const line = (dev, text, ...words) => ({ dev, text, words });
const pc = (text, ...words) => line('PC-A', text, ...words);
const router = (text, ...words) => line('R1', text, ...words);
const server = (text, ...words) => line('SRV', text, ...words);
const question = (q, a, b, why, right = 0, misconception) => ({
  q, options: [a, b].map((text, i) => ({ text, why, correct: i === right, misconception: i === right ? null : misconception })),
});
const ladder = (...parts) => parts.map((text, i) => ({ kind: ['concept','evidence','action'][i], text }));
const fresh = (variant, fault, released) => ({ variant, fault, released });
const saw = (c, type, host, test = () => true) => c.events.some(e => e.type === type && e.host === host && test(e));
const read = dev => line(dev, 'ipconfig /all', ['ipconfig', 'List this PC’s network settings.'], ['/all', 'Include the DHCP server, lease times and DNS servers.']);
const renew = pc('ipconfig /renew', ['/renew', 'Request an address if there is no lease, or extend a valid one.']);
const echo = (dev, ip) => line(dev, 'ping -n 1 ' + ip, ['ping', 'Ask for an ICMP echo reply.'], ['-n 1', 'Send one request.'], [ip, 'Target address. No name lookup needed.']);
const helper = router('show ip interface g0/0', ['show', 'Read the running state.'], ['ip interface', 'Include IP services such as relay.'], ['g0/0', 'The router port facing both PCs.']);
const log = server('journalctl -u isc-dhcp-server -n 12', ['journalctl', 'Read system log messages.'], ['-u', 'Select the DHCP service.'], ['-n 12', 'Print its last twelve lines.']);
const service = (verb, unit) => server('systemctl ' + verb + ' ' + unit, ['systemctl', 'Manage a system service on this computer.'],
  [verb, { status: 'Read the current service state.', start: 'Start a stopped service.', restart: 'Stop if running and start with the saved configuration.' }[verb]],
  [unit, { 'isc-dhcp-server': 'The address service.', named: 'The BIND DNS server.', nginx: 'The web server.' }[unit]]);
const editor = (file, action) => server('nano ' + file, ['nano', 'Edit the file on SRV. ' + action], ['Save', 'Ctrl+S writes it. Ctrl+X exits. The buttons work on touch.']);

// A later renewal is allowed. Check what the client actually received and
// what the server can offer now. A retained address alone earns no credit.
function confirmed(c, client = 'PC-A') {
  const lease = c.eng.s.devices[client].lease;
  return leaseReady(c, client) && saw(c, 'dhcp', client, e => e.ok && e.addr === lease.addr &&
    e.server === parseIp(c.v.SRV)) && c.verified(client, c.v.SRV);
}
const checked = (c, id) => saw(c, 'ipconfig', id);
const serverUp = (c, unit) => c.eng.s.devices.SRV.services[unit]?.active;
const dhcp = 'isc-dhcp-server';

export const SERVICE_REMEDIES = {
  'lease-life': {
    title: 'A lease has a lifetime',
    body: ['Discover, Offer, Request and ACK start a lease. An address in a current lease is still usable if the server goes quiet.',
      'At renewal time the client first asks the issuing server directly. If that fails it can later broadcast to any server. It must give up the address at expiry. Look at Lease Expires and the result of a renewal separately.'],
  },
  relay: {
    title: 'The request starts on the PC’s side',
    body: ['A client with no address broadcasts. That broadcast stays on the local network. The router interface facing the client needs the address of the DHCP server as its helper.',
      'The relay identifies the client subnet to the server. The server chooses an address there and supplies the router on that subnet as the gateway.'],
  },
  'name-cache': {
    title: 'Two places can hold different addresses',
    body: ['A direct lookup asks the DNS server what it publishes now. Windows applications may still be using an address saved earlier.',
      'Compare nslookup with ipconfig /displaydns. Correct the source first. Then wait for the cached answer to expire or clear it and check the application again.'],
  },
  'web-layer': {
    title: 'A reply answers one question',
    body: ['An ICMP echo shows reachability to an address. A DNS reply associates a name with an address.',
      'A secure request still needs a reachable listening TCP port, a trusted certificate for the name and a response for the requested path. Read the HTTP status and try the exact URL.'],
  },
};

export const LEASE_LESSON = {
  id: 'L02', code: 'APPRENTICESHIP · LESSON 2', service: 'leases', title: 'The borrowed address',
  subtitle: 'DHCP, renewal and the relay', minutes: 25, prepares: ['M02','M07','M10'],
  objectives: ['1.4','3.4','5.1','5.3','5.5'],
  objectiveNotes: { '1.4': 'DHCP over UDP 67 and 68', '3.4': 'Lease, scope, gateway, DNS options and relay',
    '5.1': 'Compare two causes for one symptom', '5.3': 'Address assignment and missing relay', '5.5': 'ipconfig, ping and show ip interface' },
  faults: ['stopped','no-helper'],
  cases: { stopped: 'the address service on SRV was stopped', 'no-helper': 'the client-facing port had no relay destination' },
  steps: [
    {
      id: 'intro', kind: 'explain', title: 'One more desk for admissions', fresh: fresh('A', null, 'PC-A'),
      body: ['PC-B is working. A second Windows desk, PC-A, has a cable but no IP settings yet. Copying PC-B’s address would put two machines at the same address.',
        'Dynamic Host Configuration Protocol (DHCP) lends each client a unique address for a limited time. A scope is the set of addresses and settings the server can hand out for a network.',
        'R1 connects the desks to the server network. SRV runs the address service. Start with the working desk. Select a command to put it in the right console, then press Enter or Run.'],
    },
    {
      id: 'settings', kind: 'task', title: 'Read a working lease', support: 'guided',
      body: ['The address names the PC. Its mask sets the local range. The default gateway forwards traffic beyond that range. A DNS server answers questions about names. One lease can supply all four.'],
      predict: question('Which address should be on the same subnet as PC-B?', 'The default gateway', 'The DHCP server, in every network',
        'The PC must reach its gateway locally. A relay can bring offers from another subnet.', 0, 'relay'),
      goal: 'Find IPv4 Address, Subnet Mask, Default Gateway, DHCP Server and Lease Expires on PC-B.',
      commands: [read('PC-B')], done: c => checked(c, 'PC-B') && leaseReady(c, 'PC-B'),
      learned: ['PC-B is on 192.168.10.0/24. Its gateway is 192.168.10.1. The issuing server is 192.168.20.10, across the router. The gateway and DHCP server have different jobs.'],
    },
    {
      id: 'new-client', kind: 'task', title: 'Join the network', support: 'guided', fresh: fresh('A', null, 'PC-A'),
      body: ['PC-A has been released for this exercise. With no usable address it broadcasts a Discover. A server sends an Offer. The PC sends a Request for its choice. The server confirms it with an acknowledgement (ACK). The initials spell DORA.'],
      predict: question('Where can a PC with no lease send its first request?', 'Straight to the server it has yet to learn', 'To everyone on the local network',
        'Discover starts at 0.0.0.0 and goes to 255.255.255.255 on the client LAN. The relay can forward the request.', 1, 'relay'),
      goal: 'Acquire a lease on PC-A. Replay the exchange under Network, then inspect the address and server.',
      commands: [renew, read('PC-A')],
      done: c => leaseReady(c) && saw(c, 'dhcp','PC-A', e => e.ok && e.mode === 'discover' && saw(c, 'ipconfig','PC-A', r => r.seq > e.seq)),
      learned: ['PC-A and PC-B have different addresses in the same pool. The DHCP client listens on UDP 68. The server listens on UDP 67. Select a message in the exchange to follow it.'],
      check: question('Which reply confirms the lease?', 'The ACK', 'The Offer', 'An Offer is a proposal. The client asks for it before the server commits it.', 0, 'lease-life'),
    },
    {
      id: 'relay', kind: 'task', title: 'Find the crossing', support: 'guided',
      body: ['Routers normally keep local broadcasts on their own side. On R1, a helper address tells the receiving interface where to relay a DHCP request. The relay’s own address identifies the client subnet to SRV.'],
      goal: 'Read the helper on R1. In the server log compare the “via” address with the router port next to the clients.',
      commands: [helper, log],
      done: c => c.ran('R1', /^sh\w*\s+ip\s+i\w*\s+g\w*\s*0\/0/i) && saw(c,'journal','SRV'),
      learned: ['The helper is 192.168.20.10, where SRV listens. The log shows via 192.168.10.1, the relay on the client subnet. That is how the server picks the 192.168.10.0/24 scope.'],
    },
    {
      id: 'renew', kind: 'task', title: 'Extend the lease', support: 'guided',
      body: ['PC-A still has a valid address. By default it first tries to renew halfway through the lease (T1). At seven eighths (T2), a client still waiting can broadcast to other servers. At expiry the address must come off the interface.'],
      predict: question('What should a renewal before T2 look like on this working network?', 'Discover, Offer, Request, ACK again', 'Request to the issuing server, then ACK',
        'The PC can already route to the server. There is no need to discover one first.', 1, 'lease-life'),
      goal: 'Renew PC-A’s existing lease. Compare this exchange with the previous four messages.',
      commands: [renew], done: c => saw(c,'dhcp','PC-A', e => e.ok && e.mode === 'renew'),
      learned: ['The client asked its server directly. The same address can be extended. A different IP is unnecessary.'],
    },
    {
      id: 'outage', kind: 'task', title: 'The server falls silent', support: 'guided', fresh: fresh('A','after-lease'),
      body: ['Both PCs have current leases. On this copy of the clinic, maintenance has just stopped the DHCP process on SRV. The host is still running.'],
      predict: question('What happens immediately?', 'Renewal fails but a current client can still ping SRV', 'Both clients instantly lose their addresses',
        'An existing lease stays valid until expiry even if a renewal attempt fails.', 0, 'lease-life'),
      goal: 'Try to renew PC-A now. Then ping the server by address while DHCP remains stopped.',
      commands: [renew, echo('PC-A', A.SRV)],
      done: c => !serverUp(c, dhcp) && saw(c,'dhcp','PC-A', e => !e.ok && e.mode === 'renew' &&
        saw(c, 'ping', 'PC-A', r => r.seq > e.seq && r.ok && r.ip === parseIp(A.SRV))),
      learned: ['A ping reached the host. The request for an extension timed out. The application on UDP 67 can fail while the machine is reachable.'],
    },
    {
      id: 'restart', kind: 'task', title: 'Bring the service back', support: 'guided', fresh: fresh('A','stopped'),
      body: ['These desks booted during the outage. Windows assigned itself a link-local address in 169.254.0.0/16. This automatic fallback (APIPA) cannot reach the other subnet. It tells you the PC lacks a lease. The cause still needs checking.'],
      goal: 'Check PC-A and the service on SRV. Start the service, obtain a lease on PC-A and prove the route with a fresh ping.',
      commands: [read('PC-A'), service('status',dhcp), service('start',dhcp), renew, echo('PC-A', A.SRV)],
      done: c => confirmed(c), learned: ['The server was stopped. Its saved configuration was usable. A new request succeeded over the existing relay. A successful command on SRV alone could never prove the desk was back.'],
    },
    {
      id: 'forward', kind: 'task', title: 'Restore a missing relay', support: 'guided', fresh: fresh('A','no-helper'),
      body: ['The same fallback address can appear when SRV is healthy but receives no Discover. Inspect the interface on the client side of R1. At the > prompt, enable gives privileged access. Configuration commands apply immediately on this bench.'],
      predict: question('Which interface should have the helper?', 'Gi0/1 beside SRV', 'Gi0/0 beside the PCs',
        'The router must receive the client broadcast on the interface configured to relay it.', 1, 'relay'),
      goal: 'Inspect Gi0/0. Restore the helper for SRV. Request a lease on PC-A and ping SRV.',
      commands: [helper, router('enable', ['enable','Move from > to the privileged # prompt.']),
        router('configure terminal', ['configure','Enter configuration mode.'], ['terminal','Take instructions from this console.']),
        router('interface g0/0', ['interface','Select the client-facing Gigabit Ethernet port.']),
        router('ip helper-address ' + A.SRV, ['ip helper-address','Forward supported broadcasts to this server.']),
        router('end', ['end', 'Return to the # prompt.']), renew, echo('PC-A', A.SRV)],
      done: c => confirmed(c), learned: ['R1 can now relay a new client’s request to SRV. It did not need a new route or a DHCP pool of its own.'],
    },
    {
      id: 'file', kind: 'task', title: 'Read a failed start', support: 'guided', fresh: fresh('A','semicolon'),
      body: ['A technician changed the scope. The server refused the file. Each statement ends with a semicolon. The parser complains when it encounters the next word, so inspect the previous line as well.',
        'Here the range on line 6 is missing its final semicolon. Add just that character. A syntax test checks the saved file without starting the service. Silence after a successful restart is normal.'],
      goal: 'Inspect the log, fix the range in nano, test the file, restart the service and prove the repair from PC-A.',
      commands: [log, editor(LEASE_FILE, 'End the range line with a semicolon.'),
        server('dhcpd -t -cf ' + LEASE_FILE, ['dhcpd','The DHCP server program.'], ['-t','Test configuration syntax only.'], ['-cf','Read the file named next.']),
        service('restart', dhcp), renew, echo('PC-A', A.SRV)],
      done: c => confirmed(c),
      learned: ['The server can parse the file and issue a usable address. The last ping checks that the gateway option works across networks.'],
      check: question('What could still be wrong after a syntax test passes?', 'The file could specify the wrong gateway', 'Nothing, syntax proves connectivity',
        'A valid file can contain a valid IP address for the wrong router. A client test catches that.'),
    },
    {
      id: 'fault', kind: 'task', title: 'A cart on a smaller subnet', support: 'supported', diagram: 'docs', fresh: fresh('P', 'no-helper'),
      ticket: 'Bench B. A cart at PC-B has no working address after a router replacement. Restore its lease and reach SRV at 10.20.31.25.',
      body: ['The clients use 10.20.30.64/26. R1 faces them on Gi0/0. The lease should include their local gateway and SRV as the name server.'],
      goal: 'Recover PC-B, get a fresh lease and verify with a ping from that cart.',
      hints: ladder('An APIPA address narrows the problem to address assignment. A healthy server can still be out of reach of a new client.',
        'Check systemctl status isc-dhcp-server on SRV and show ip interface g0/0 on R1. Is there a helper?',
        'On R1 use enable, configure terminal, interface g0/0, ip helper-address 10.20.31.25, then end. On PC-B run ipconfig /renew and ping 10.20.31.25.'),
      focus: 'PC-B', done: c => confirmed(c, 'PC-B'),
      learned: ['R1 needed a relay pointing at this site’s server. Its own address on the client side is 10.20.30.126. The client should use that address to get off the /26.'],
    },
    {
      id: 'transfer', kind: 'task', title: 'The night admissions desk', support: 'independent', diagram: 'docs', fresh: fresh('P','transfer'), focus: 'PC-A',
      ticket: 'A different clinic uses the same Bench B plan. PC-A cannot obtain an address. SRV (10.20.31.25) should issue it. R1 Gi0/0 faces the desks.',
      body: ['Collect evidence before making changes. “Show me” identifies this particular failure and records that you used help.'],
      goal: 'Get a valid lease on PC-A. Verify that PC-A can ping SRV after the final change.',
      done: c => confirmed(c),
      explain: { q: 'Which part of the lease exchange was broken? Name the reading that distinguished it from another possible cause.' },
      check: { q: 'Which fault matched the evidence?', options: [
        { text: 'SRV was running but its DHCP service was stopped.', fault: 'stopped' },
        { text: 'R1 lacked a helper on the client network.', fault: 'no-helper' },
      ] },
      reveal: {
        stopped: 'SRV is reachable but the address service is stopped. On SRV run systemctl start isc-dhcp-server. On PC-A run ipconfig /renew and ping 10.20.31.25.',
        'no-helper': 'The clients’ broadcasts stay beside R1. On R1 enter enable, configure terminal, interface g0/0, ip helper-address 10.20.31.25 and end. On PC-A run ipconfig /renew and ping 10.20.31.25.',
      },
    },
  ],
  summary: ['Read the address, mask, gateway, DNS and issuing server as separate pieces of evidence.',
    'Trace a new lease through a relay. Predict how renewal with an existing lease differs.',
    'Distinguish a stopped service from a missing relay. Check the result on a client.'],
};

const query = v => pc('nslookup -type=A ' + serviceName(v), ['nslookup','Ask the DNS server directly.'],
  ['-type=A','Request the IPv4 address for this name.']);
const fetchPage = v => pc('curl -i ' + healthUrl(v), ['curl','Make a web request using the PC’s normal resolver.'],
  ['-i','Include the HTTP status and headers.'], ['/health','The path the clinic actually needs.']);
const cache = pc('ipconfig /displaydns', ['/displaydns','Read this PC’s cached names, addresses and remaining lifetimes.']);
const flush = pc('ipconfig /flushdns', ['/flushdns','Remove stored replies on this PC. The next request will have to look up the name again.']);
const inspect = (c, ip) => saw(c, 'dns', 'PC-A', e => e.ok && e.addr === parseIp(ip) && e.name === serviceName(c.v));
const changedZone = c => published(c, true) && saw(c,'dns','PC-A', e => e.changeSeq === c.eng.s.changeSeq && e.ok &&
  e.name === serviceName(c.v) && e.addr === parseIp(c.v.SRV));
const zoneTest = server('named-checkzone ' + ZONE + ' ' + ZONE_FILE, ['named-checkzone', 'Validate this zone file and report the serial.'],
  [ZONE, 'The part of the name tree managed here.']);
const reload = server('rndc reload', ['rndc', 'Send a control request to the local DNS process.'], ['reload', 'Read the saved zone from disk.']);
const direct = name => server('dig @' + A.SRV + ' ' + name + ' A +short',
  ['dig', 'Send a DNS question.'], ['@server', 'Choose the server explicitly.'], ['A +short', 'Print just the IPv4 answer.']);

export const NAME_LESSON = {
  id: 'L03', code: 'APPRENTICESHIP · LESSON 3', service: 'names', title: 'A name on the move',
  subtitle: 'DNS publication, caching and HTTPS', minutes: 25, prepares: ['M03','M15','M16'],
  objectives: ['1.4','3.4','5.1','5.3','5.5'],
  objectiveNotes: { '1.4': 'DNS and HTTPS', '3.4': 'Authoritative DNS, A records, serials and caching',
    '5.1': 'Separate possible causes before changing a service', '5.3': 'DNS service and stale records', '5.5': 'nslookup, dig, ping and curl' },
  faults: ['old-cache','old-zone'],
  cases: { 'old-cache': 'PC-A still used a cached address', 'old-zone': 'the authoritative zone still published the retired address' },
  steps: [
    {
      id: 'intro', kind: 'explain', title: 'The records desk has moved', fresh: fresh('A'),
      body: ['Admissions uses a name so the server can move without changing every bookmark. The Domain Name System (DNS) answers questions about that name. An A record maps a name to an IPv4 address.',
        'Start with a working copy. SRV hosts both DNS and the records application at 192.168.20.10. The two services listen on different ports. PC-B owns the old address 192.168.10.12.',
        'The desks have fixed IP settings for this lesson. Use the Windows clients and the Ubuntu server to compare published records, cached answers and the actual web response.'],
    },
    {
      id: 'ask', kind: 'task', title: 'Which address is the answer?', support: 'guided',
      body: ['The first address in nslookup identifies the DNS server you asked. The answer identifies the machine serving the name. Today they are the same device. A server marked UnKnown may simply have no reverse name for its address.'],
      predict: question('What does a successful A lookup establish?', 'The website answered', 'The DNS server supplied an IPv4 address',
        'A lookup usually starts over UDP 53. Loading this site then needs a separate TCP connection to port 443.', 1, 'web-layer'),
      goal: 'Ask for the records address from PC-A. Ask SRV directly from its own console and compare.',
      commands: [query(A), direct(serviceName(A))],
      done: c => inspect(c, A.SRV) && saw(c, 'dns','SRV', e => e.ok && e.addr === parseIp(A.SRV) && e.name === serviceName(A)),
      learned: ['Both clients of DNS see 192.168.20.10. A direct answer tells you what the server publishes now. Test the actual application next.'],
    },
    {
      id: 'application', kind: 'task', title: 'Check the right service', support: 'guided',
      body: ['Ping asks a host for an ICMP echo. An HTTPS request asks for a particular path after a TCP connection and server identity check. HTTP 200 means the server reports success. Read what came back too.'],
      predict: question('The old address at PC-B still answers a ping. What else does that prove?', 'Only that the address answers an echo', 'The records application must still be there',
        'An address can remain reachable after the web service moves.', 0, 'web-layer'),
      goal: 'Ping the retired address. Request the named health page on PC-A. Compare the reply with the expected body, {"clinic":"ready"}.',
      commands: [echo('PC-A', A['PC-B']), fetchPage(A)],
      done: c => c.pinged('PC-A', A['PC-B'], true) && webReady(c),
      learned: ['The former address answered. The named request used the new address and received the clinic response. A ping by itself would have left the move unverified.'],
    },
    {
      id: 'memory', kind: 'task', title: 'Why the second visit is shorter', support: 'guided',
      body: ['Windows can store a DNS answer for its time to live (TTL). A cached answer saves work. Its remaining lifetime falls even if no one visits the site. The TTL on a DNS record is measured in seconds. The TTL in an IP header is a hop limit.'],
      predict: question('Before this answer expires, what can the next request skip?', 'Opening the app', 'Asking DNS for the A record again',
        'A saved address can replace a new lookup. The web server must still answer.', 1, 'name-cache'),
      goal: 'Inspect the cache on PC-A. Request the health page again and look for the cached address in the network view.',
      commands: [cache, fetchPage(A)],
      done: c => c.ran('PC-A', /^ipconfig\s+\/displaydns/i) && saw(c,'http','PC-A', e => e.cache && e.status === 200 && e.url === healthUrl(A)),
      learned: ['The resolver reused the saved answer. A move can therefore reach one desk immediately and take longer to reach another.'],
    },
    {
      id: 'compare', kind: 'task', title: 'Two answers at the same desk', support: 'guided', fresh: fresh('A','old-cache'),
      body: ['This PC visited the old server shortly before the move. The DNS server has already been updated. A direct lookup bypasses the Windows resolver cache. Applications normally use that cache.'],
      predict: question('Will a successful nslookup force the next application to use the new answer?', 'No, the old answer may remain in the cache', 'Yes, every DNS tool replaces the cache',
        'The test tool can read a new answer without replacing an earlier application answer.', 0, 'name-cache'),
      goal: 'Compare the direct answer with the cached A record. Try the actual page before changing either.',
      commands: [query(A), cache, fetchPage(A)],
      done: c => inspect(c, A.SRV) && c.ran('PC-A', /^ipconfig\s+\/displaydns/i) &&
        saw(c, 'http','PC-A', e => e.cache && e.ip === parseIp(A['PC-B']) && !e.ok),
      learned: ['The server published .20.10. PC-A tried .10.12 from its own cache. Editing a correct server record would change the answer for everyone.'],
    },
    {
      id: 'clear', kind: 'task', title: 'Retire the old answer', support: 'guided', fresh: fresh('A','old-cache'),
      body: ['You can wait for expiry. For this desk the change window is open now, so clear its local cache. This removes other cached names on this PC as well.'],
      goal: 'Clear PC-A’s cache and request the health page again.',
      commands: [flush, fetchPage(A)], done: c => webReady(c),
      learned: ['A new lookup obtained 192.168.20.10. The application returned 200. Clearing a cache helps only if the next answer is good.'],
      check: question('What would clearing the cache do if SRV still published the old address?', 'Fix the server record', 'Fetch the same stale address again',
        'The DNS server controls the published address. The PC controls only its saved copy.', 1, 'name-cache'),
    },
    {
      id: 'publication', kind: 'task', title: 'Correct the source', support: 'guided', fresh: fresh('A','old-zone'),
      body: ['On this copy the authoritative server itself gives the old answer. An authoritative server manages the original records in a zone. The zone’s SOA record carries a serial number so secondary servers can recognize a newer copy.',
        'On SRV, change the records A entry to 192.168.20.10 and increase the serial from 21 to 22. The ns record gives the name server’s own address. Leave it in place.'],
      goal: 'Check the old address, edit the zone, validate and reload it. Ask again from PC-A. The new answer must be live and the serial higher.',
      commands: [query(A), editor(ZONE_FILE, 'Edit records and the serial.'), zoneTest, reload, query(A)],
      done: changedZone,
      learned: ['Checking syntax, publishing to the running service and testing from a client are three separate jobs. The serial signals a revision to secondaries. It cannot invalidate a client’s saved answer.'],
    },
    {
      id: 'proof', kind: 'task', title: 'Check the desk after publication', support: 'guided',
      body: ['Someone might have requested the page while the old address was still published. Compare the cache with your new result and replace it if necessary.'],
      goal: 'Use PC-A to open the exact health page. If a wrong cached address is still there, clear it and try again.',
      commands: [cache, fetchPage(A), flush, fetchPage(A)], done: webReady,
      learned: ['The first independent DNS test and a successful application response agree. You have evidence for both the publication and this client.'],
    },
    {
      id: 'service', kind: 'task', title: 'Names work, pages do not', support: 'guided', fresh: fresh('A','web-off'),
      body: ['The name is current but the website has stopped. Compare the two services. BIND’s DNS process is named. The web service is nginx. A connection refusal can mean a host answered with no listener on that port.'],
      predict: question('Which repair could help if the name is correct and the web service is stopped?', 'Start nginx', 'Clear every workstation’s DNS cache',
        'Changing how a PC finds an address cannot start a listener on the destination.', 0, 'web-layer'),
      goal: 'Read the DNS answer and try the page. Inspect nginx, start it and prove the repair from PC-A.',
      commands: [query(A), fetchPage(A), service('status','nginx'), service('start','nginx'), fetchPage(A)],
      done: webReady,
      learned: ['The name and the path to the host were sound. The successful test after startup confirms the application was available at that address.'],
    },
    {
      id: 'fault', kind: 'task', title: 'The roster service', support: 'supported', diagram: 'docs', fresh: fresh('P','dns-off'), focus: 'PC-A',
      ticket: 'Bench B. The roster won’t open. SRV should host DNS and HTTPS on 10.20.31.25. Check both services before changing either.',
      body: ['The approved address for roster.bench.example is 10.20.31.25. Test the site at ' + healthUrl(P) + '.'],
      goal: 'Restore service, then open the health page by name from PC-A and obtain HTTP 200.',
      hints: ladder('A successful echo followed by a failed name query puts DNS ahead of HTTPS in the investigation.',
        'Try nslookup roster.bench.example. On SRV inspect systemctl status named and systemctl status nginx.',
        'Start DNS on SRV with systemctl start named. From PC-A run curl -i ' + healthUrl(P) + '.'),
      done: webReady, learned: ['SRV was up. The stopped DNS service kept a new client from reaching the listening web application by name.'],
    },
    {
      id: 'transfer', kind: 'task', title: 'Roster handover', support: 'independent', diagram: 'docs', fresh: fresh('P','transfer'), focus: 'PC-A',
      ticket: 'A second copy of Bench B. After the move PC-A still tries the retired address. SRV should publish and serve roster.bench.example at 10.20.31.25.',
      body: ['The approved zone is bench.example on SRV in ' + ZONE_FILE + '. Its serial is 47. Raise it if you change the publication. Leave a correct record alone.'],
      goal: 'Find which copy is stale. Restore the current address. Verify HTTP 200 from PC-A at ' + healthUrl(P) + '.',
      done: c => webReady(c) && published(c, c.fault === 'old-zone'),
      explain: { q: 'Which source gave the retired address, how did you know, and which result confirmed the fix?' },
      check: { q: 'What did your evidence point to?', options: [
        { text: 'The stored answer on the client was stale.', fault: 'old-cache' },
        { text: 'The authoritative server was publishing the retired address.', fault: 'old-zone' },
      ] },
      reveal: {
        'old-cache': 'Compare nslookup roster.bench.example and ipconfig /displaydns. The server is current. On PC-A run ipconfig /flushdns and curl -i ' + healthUrl(P) + '.',
        'old-zone': 'On SRV open nano ' + ZONE_FILE + '. Set roster to 10.20.31.25 and the serial to 48. Save and exit. Run named-checkzone bench.example ' + ZONE_FILE + ', then rndc reload. On PC-A run ipconfig /flushdns and curl -i ' + healthUrl(P) + '.',
      },
    },
  ],
  summary: ['Compare a direct DNS answer with the address a Windows application may use.',
    'Change a zone, advance the serial and validate the live answer.',
    'Separate an address problem from a service outage. Verify the named application from the affected desk.'],
};
