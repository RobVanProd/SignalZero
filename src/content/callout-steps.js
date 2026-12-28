// Call desk. Operators type each change. The coach offers chips for inspections and mode changes.
// Each finding names a real console observation. Proof predicates run on separate, fresh service events.
import { LAB_LOGIN } from '../cli/ssh.js';
import { parseIp as ipv4Number } from '../engine/ipv4.js';
import { iosIs } from './coach.js';

// Some commands have a different purpose in this exercise than in the
// campaign. For example, exit here closes a simulated remote session.
const notes = {
  exit: 'Close the branch session. The next command runs on the local router.',
  'show spanning-tree': 'Check which VLANs have an elected root and which ports can forward.',
  'dhcpd -t': 'Check the syntax of the saved DHCP configuration without starting a second server.',
  'cat /etc/dhcp/dhcpd.conf': 'Read the saved lease scopes. A running daemon can still be using an earlier copy.',
  'cat /etc/bind/db.ops.example': 'Read the saved zone file. Check the serial and compare the address with the resolver’s reply.',
  'show ip nat translations': 'Find the local and translated address for this request. Match the ports as well as the addresses.',
  'show ipv6 neighbors': 'Check whether Neighbor Discovery found a link-layer address for the next hop.',
  'show ip protocols': 'Inspect which networks the routing process selects and which interfaces are passive.',
};

function commandMatches(ev, host, text) {
  if (ev.type !== 'command' || ev.host !== host || ev.unknown || ev.unsimulated || ev.secret) return false;
  const flat = s => s.trim().replace(/\s+/g, ' ').toLowerCase();
  if (flat(ev.line) === flat(text)) return true;
  if (ev.os !== 'ios' || text.includes('|') || ev.line.includes('|')) return false;
  const numbers = s => (s.match(/\d+/g) || []).join('.');
  return numbers(ev.line) === numbers(text) && iosIs(ev.line, text);
}

function deskTools(ch) {
  const p = ch.params;
  const edge = 'EDGE-RTR', floor = 'DIST-SW-B', access = 'ACCESS-SW', ward = 'NURSE-STATION';
  const core = 'CORE-SRV', staff = 'STAFF-LAPTOP', kiosk = 'GUEST-KIOSK', dispatch = 'DISPATCH-01';
  const server = 'CLINIC-APP', remote = 'BRANCH-RTR', branch = 'BRANCH-PC', phone = 'VOIP-PHONE';
  const ip = (area, n) => `10.${p.site}.${p.octets[area]}.${n}`;
  const annex = n => `10.${p.branchSite ?? p.site + 1}.10.${n}`;
  const nic = area => `g0/1.${p.vlans[area]}`;
  const locate = dev => dev === remote ? edge : dev === branch ? dispatch : dev;
  const clinic = 'https://clinic.ops.example/health', portal = 'https://portal.example.net/health';
  const backup = 'https://backup6.example.net/health';
  const aim = (dev, text, title, how, learned, match, fill = true) => ({
    title, how, learned, text, host: dev, where: locate(dev),
    cmd: text && fill ? { dev: locate(dev), text } : undefined,
    lineNotes: text?.startsWith('show ipv6 interface ') ?
      { [text]: 'Check whether this gateway sends router advertisements on the selected interface.' } : notes,
    match: match || (ev => commandMatches(ev, dev, text)),
  });
  const look = (dev, text, title, how, learned, alternatives = []) =>
    aim(dev, text, title, how, learned, ev => [text, ...alternatives].some(cmd => commandMatches(ev, dev, cmd)));
  const inspect = (label, action) => ({ ...action, label });
  const enable = dev => look(dev, 'enable', 'Read privileged output',
    'Type enable at the > prompt. If you already see #, you can still use enable here. Use end first if a configuration prompt is open.',
    'The # prompt allows the full set of checks. Reading a table changes no traffic.');
  const configure = dev => look(dev, 'configure terminal', 'Open the running configuration',
    'Start from #. Check the device name before making a change. Use end to leave an old configuration prompt.',
    'The device applies a valid setting as you enter it. The service board follows the running configuration.');
  const section = (dev, text, how) => look(dev, text, 'Select the scope', how,
    'The prompt now shows where the next change applies. Check which device and section you selected.');
  const end = dev => look(dev, 'end', 'Return to inspection mode',
    'Leave configuration mode before checking the next result.', 'At the # prompt you can read the tables again.');
  const type = (dev, text, title, how, learned) => aim(dev, text, title, how + ' Type ' + text, learned, null, false);
  const file = (dev, path, title, how, learned, valid) => ({
    ...aim(dev, 'nano ' + path, title,
      how + ' Save with Ctrl+S and close with Ctrl+X. Reopen the file if the step stays here.', learned,
      ev => ev.type === 'edit' && ev.host === dev && ev.path === path && valid(ch.eng.s.devices[dev].files[path])),
    path,
  });
  const ssh = (from, target) => {
    const router = target === remote;
    const line = router ? `ssh -l ${LAB_LOGIN.user} 172.16.42.2` : `ssh ${LAB_LOGIN.user}@${annex(50)}`;
    return aim(from, line, router ? 'Reach the branch router' : 'Take the user’s seat',
      `Start the simulated SSH session here. At the password prompt, type ${LAB_LOGIN.password}. Wait for the ${target} prompt.`,
      router ? 'The carrier subnet is directly connected. This session works even without the routes to the remote LAN.' :
        'The prompt belongs to the branch PC. Its next request will use the branch network.',
      ev => ev.type === 'ssh' && ev.stage === 'login' && ev.host === from && ev.target === target && ev.ok);
  };
  const logout = aim(remote, 'exit', 'Leave the branch router', 'At BRANCH-RTR# type exit. Check that EDGE-RTR returns.',
    'The private carrier link stays up after the management session closes.',
    ev => ev.type === 'ssh-close' && ev.host === edge && ev.target === remote);
  const retry = dev => look(dev, 'ipconfig /renew', 'Request a fresh lease',
    'Read the new address and gateway. A server change takes effect on this client when it obtains a new lease.',
    'Compare the offer with the IPAM sheet. An address alone cannot show that records are working.');
  const release = dev => type(dev, 'ipconfig /release', 'Release the old lease',
    'This client needs to discover its network again. Release the lease before requesting a new one.',
    'The client has given up the old settings and can now start a fresh discovery.');
  const phoneTest = aim(phone, null, 'Listen to dispatch',
    'Open the dispatch phone and place a test call. Note the mean opinion score (MOS) and packet loss.',
    'A voice service can connect and still be unusable. The desk needs at least 4.0 on the five-point MOS scale.',
    ev => ev.type === 'voip-test' && ev.host === phone);
  const record = dev => look(dev, 'curl ' + clinic, 'Try the chart request',
    'Separate a lookup error, a connection failure and a web server response. Which stage did the request reach?',
    'A response proves how far the request got. A 503 still means a server answered. Look for healthy records in the response body.');
  const check = (dev, line, label, expected, match, how, learned) => ({
    ...aim(dev, line, label, how, learned, match), proof: true, expected,
  });
  const web = (dev, url, title, family = 0) => check(dev, `curl ${family ? '-' + family + ' ' : ''}${url}`, title,
    'HTTP 200',
    ev => ev.type === 'http' && ev.host === dev && ev.url === url && ev.ok && ev.status === 200 &&
      (!family || (family === 6 ? ev.family === 6 : typeof ev.ip === 'number')),
    `Use ${dev} to request ${url}${family ? ' over IPv' + family : ''}. Read the response body. The service must return HTTP 200.`,
    'A real request from the required machine reached the right service after the last change.');
  const proofs = {
    ward: [web(ward, clinic, 'Ward B opens a chart')],
    staff: [web(staff, clinic, 'Staff opens a chart')],
    records: [web(dispatch, clinic, 'Dispatch opens a chart')],
    guest: [web(kiosk, portal, 'Kiosk loads the portal over IPv4', 4)],
    translated: [web(core, portal, 'Core reaches the public portal over IPv4', 4)],
    upload: [web(core, backup, 'Core reaches the IPv6 backup', 6)],
    voice: [{ ...phoneTest, title: 'Dispatch call scores at least 4.0', proof: true, expected: 'MOS of at least 4.0',
      match: ev => phoneTest.match(ev) && ev.ok && ev.mos >= 4 }],
    blocked: [check(kiosk, 'curl ' + clinic, 'Kiosk remains outside records',
      'DNS resolves, then the connection times out',
      ev => ev.type === 'http' && ev.host === kiosk && ev.url === clinic && ev.ip === ipv4Number(ip('clinic', 20)) &&
        !ev.ok && ev.stage === 'connect' && ev.code === 28,
      'A guest should resolve the name and time out on the connection. A missing DNS answer is insufficient.',
      'The approved resolver works while the protected service remains unreachable from the lobby.')],
    branch: [check(dispatch, 'ping ' + annex(50), 'Dispatch reaches ' + annex(50),
      'Echo reply',
      ev => ev.type === 'ping' && ev.host === dispatch && ev.ok && ev.ip === ipv4Number(annex(50)),
      'Test the branch PC by address. Check that packets make the round trip before opening a remote session.',
      'The PC answered from the private subnet. Now test the user’s application in the opposite direction.'),
      ssh(dispatch, branch), web(branch, clinic, 'Branch PC opens a chart')],
  };
  return { p, edge, floor, access, ward, core, staff, kiosk, dispatch, server, remote, branch, phone,
    ip, annex, nic, clinic, portal, backup, look, inspect, enable, configure, section, end, type, file,
    ssh, logout, retry, release, phoneTest, record, proofs };
}

function switchingCalls(k, fault) {
  const { p, edge, floor, access, ward, look, inspect, enable, configure, section, end, type, retry, release,
    record, phoneTest } = k;
  const vlan = p.vlans.clinic;
  const jack = section(floor, 'interface g0/2', 'The ward drop terminates on Gi0/2. Check its name against the floor drawing.');
  const wardStatus = look(ward, 'ipconfig /all', 'Read the ward settings',
    'Check the adapter state, address and default gateway against the clinic row in IPAM on the map.',
    'Media disconnected puts the problem below IP. A valid address on the wrong subnet points toward VLAN membership.');
  switch (fault.id) {
    case 'port-shut':
      return {
        find: [wardStatus, enable(floor),
          inspect('Read Ward B port status', look(floor, 'show interfaces status', 'Find the disabled port',
            'Read the Gi0/2 row. Compare disabled with notconnect on an empty jack.',
            'Disabled means the port was shut down administratively. Moving a cable cannot turn it back on.', ['show interfaces g0/2']))],
        fix: [configure(floor), jack,
          type(floor, 'no shutdown', 'Restore the drop', 'Enable only the approved ward port.',
            'The port can negotiate a link again. A link light still cannot tell you whether the application is available.'), end(floor)],
        prove: ['ward'],
      };
    case 'wrong-access-vlan':
      return {
        find: [wardStatus, enable(floor),
          inspect('Check the ward access VLAN', look(floor, 'show interfaces g0/2 switchport', 'Compare the access network',
            'Read Access Mode VLAN. On the map, compare that number with the clinic VLAN and the client’s leased subnet.',
            `The ward belongs to VLAN ${vlan}. A guest lease can look healthy while records are correctly blocked by guest policy.`,
            ['show vlan brief', 'show interfaces status']))],
        fix: [configure(floor), jack,
          type(floor, 'switchport access vlan ' + vlan, 'Move the ward port',
            'Keep this an access port. Use the clinic VLAN from the address sheet.',
            'The switch now places untagged frames in the clinic network. The computer may still hold a guest lease.'),
          end(floor), release(ward), retry(ward)],
        prove: ['ward'],
      };
    case 'trunk-pruned':
      return {
        find: [record(ward), enable(floor),
          inspect('Read both riser allow lists', look(floor, 'show interfaces trunk', 'Compare the two risers',
            'Find the VLANs allowed on Gi0/23 and Gi0/24. Compare both lists with the clinic VLAN in IPAM.',
            `Both uplinks need VLAN ${vlan}. A trunk can stay up while filtering a single tagged network.`))],
        fix: [configure(floor), section(floor, 'interface range g0/23 - 24', 'Select both uplinks so the spare carries the same traffic.'),
          type(floor, 'switchport trunk allowed vlan add ' + vlan, 'Add the missing tag',
            'Use add to preserve the other allowed networks.',
            'Replacing the full list would interrupt other floors. Restoring one tag leaves their traffic intact.'), end(floor)],
        prove: ['ward'],
      };
    case 'stp-off': {
      const checkTree = dev => inspect('Read the tree on ' + dev, look(dev, 'show spanning-tree', 'Look for the elected path',
        'Two risers join the same switches. Look for the root, forwarding ports and a blocked alternate.',
        'No spanning tree instance means there is no elected backup. Repeated broadcasts can consume both links.'));
      const repairTree = dev => [configure(dev),
        type(dev, 'spanning-tree vlan 1-4094', 'Protect the full VLAN range',
          'Reinstate the switch’s loop protection and leave both cables connected.',
          'Every switch on the loop needs to participate. After convergence, one path should be available as the alternate.'),
        end(dev)];
      return {
        find: [enable(access), checkTree(access), enable(floor), checkTree(floor)],
        fix: [...repairTree(access), ...repairTree(floor)],
        prove: ['ward', 'staff'],
      };
    }
    case 'duplex': {
      const [dev, port] = fault.ctx.where;
      const opposite = dev === edge ? 'ACCESS-SW Gi0/1' : port === 'g0/23' ? 'ACCESS-SW Gi0/23' : 'the dispatch phone';
      return {
        find: [phoneTest, enable(dev),
          inspect('Inspect the voice link at ' + dev + ' ' + port, look(dev, 'show interfaces ' + port, 'Read duplex and error counters',
            `Check the negotiated speed and duplex. Compare them with ${opposite}. Watch for CRC errors or collisions.`,
            'Forcing full duplex at one end can leave an auto peer at half duplex. Old errors stay in the counters after a good repair.')),
          look(dev, 'show running-config interface ' + port, 'Find the configured end',
            'Look for explicit speed and duplex lines. Compare the intended settings with what the link achieved.',
            'This end has a forced setting. The far end is configured to negotiate. Restore negotiation at both ends.')],
        fix: [configure(dev), section(dev, 'interface ' + port, 'Select the port with the forced speed and duplex.'),
          type(dev, 'speed auto', 'Restore speed negotiation',
            'Let the partners choose the highest common rate.', 'Check duplex too. Speed alone can hide the symptom on a fast link.'),
          type(dev, 'duplex auto', 'Restore duplex negotiation',
            'Let the endpoints agree on whether they can send and receive at the same time.',
            'Both partners can now negotiate. The next call measures current loss instead of cumulative errors.'), end(dev)],
        prove: ['voice'],
      };
    }
  }
}

function serviceCalls(k, fault) {
  const { core, staff, ward, edge, dispatch, server, nic, ip, look, inspect, enable, configure, section, end,
    type, file, retry, release, record } = k;
  const dhcp = '/etc/dhcp/dhcpd.conf', zone = '/etc/bind/db.ops.example', plan = '/etc/netplan/01-netcfg.yaml';
  const status = (dev, unit, name, learned) => inspect('Check ' + name + ' service status',
    look(dev, 'systemctl status ' + unit, 'Read the ' + name + ' service state',
      'Check the Active line and the last few log messages. A process installed on the machine may still be stopped.',
      learned, ['systemctl status ' + unit + '.service']));
  const start = (dev, unit) => type(dev, 'systemctl start ' + unit, 'Start only the affected service',
    'Bring the process back without rebooting other services on the host.',
    'The service manager accepted the request. Its clients still need to complete a real exchange.');
  const lease = dev => look(dev, 'ipconfig /all', 'Compare the lease with IPAM',
    'Which subnet, gateway, DNS server and lease source appear? Compare them with the signed address plan.',
    'An address in 169.254.0.0/16 is a local fallback. A normal lease can also give a client the wrong next hop.');
  const query = look(dispatch, 'nslookup clinic.ops.example', 'Ask the configured resolver',
    'Compare the answer with CLINIC-APP on the IPAM sheet. Distinguish a timeout from a definite answer.',
    `Records belong at ${ip('clinic', 20)}. A reply pointing elsewhere is still a successful DNS exchange.`);
  switch (fault.id) {
    case 'dhcp-stopped':
      return {
        find: [lease(ward), status(core, 'isc-dhcp-server', 'DHCP',
          'A stopped DHCP service cannot offer a new lease. Established clients keep using the addresses they already have.')],
        fix: [look(core, 'dhcpd -t', 'Check the configuration',
          'Test the existing file before starting the daemon. Read any syntax error before continuing.',
          'A clean syntax check makes it reasonable to restart this process. It does not prove that a lease will reach the desk.'),
          start(core, 'isc-dhcp-server'), retry(ward)],
        prove: ['ward'],
      };
    case 'helper-missing':
      return {
        find: [lease(staff), enable(edge),
          inspect('Check the staff gateway for a relay', look(edge, 'show running-config interface ' + nic('staff'),
            'Find the broadcast boundary',
            'Compare the gateway’s helper setting with the address of the DHCP server. A client cannot route a local discovery broadcast.',
            `The staff subinterface has no relay. CORE-SRV is on another subnet at ${ip('clinic', 10)}.`, ['show running-config']))],
        fix: [configure(edge), section(edge, 'interface ' + nic('staff'), 'Select the gateway where staff broadcasts arrive.'),
          type(edge, 'ip helper-address ' + ip('clinic', 10), 'Relay to the lease server',
            'Forward discoveries to CORE-SRV using its clinic address.',
            'The relay identifies the staff subnet to the server. That is how one server selects the right pool for many floors.'),
          end(edge), retry(staff)],
        prove: ['staff'],
      };
    case 'dhcp-bad-router': {
      const old = 'option routers ' + ip('staff', 254) + ';', line = 'option routers ' + ip('staff', 1) + ';';
      return {
        find: [lease(staff),
          inspect('Read the staff scope on CORE-SRV', look(core, 'cat ' + dhcp, 'Trace the gateway to its source',
            `Find the subnet for ${ip('staff', 0)}. Compare its option routers line with the live staff gateway in IPAM.`,
            `The scope advertises ${ip('staff', 254)}. Even a successful renewal will keep the bad option until the server is corrected.`,
            ['nano ' + dhcp]))],
        fix: [file(core, dhcp, 'Correct only the staff subnet', `Replace ${old} with ${line} Keep the other scopes intact.`,
          'Saving changes the file. The running daemon still uses its previous configuration.',
          s => s.includes(line) && !s.includes(old)),
          look(core, 'dhcpd -t', 'Validate the file', 'Read the syntax check before restarting a shared service.',
            'The checker verifies the file format. Compare the actual gateway value yourself.'),
          type(core, 'systemctl restart isc-dhcp-server', 'Load the new option',
            'Restart this service after a clean syntax check.', 'New leases will carry the corrected gateway. Renew the affected client.'),
          release(staff), retry(staff)],
        prove: ['staff'],
      };
    }
    case 'named-stopped':
      return {
        find: [query, status(core, 'named', 'DNS',
          'The resolver is down. Changing a record cannot help a process that is not answering queries.')],
        fix: [start(core, 'named')],
        prove: ['records', 'guest'],
      };
    case 'dns-stale': {
      const correct = ip('clinic', 20), was = ip('clinic', 99);
      const flush = dev => type(dev, 'ipconfig /flushdns', 'Discard stale answers on ' + dev,
        'Clear the local resolver cache so the next request asks again.',
        'A cache belongs to one client. A different desk can still be using its own old answer.');
      return {
        find: [inspect('Query the clinic name from dispatch', query),
          look(core, 'cat ' + zone, 'Check the authoritative copy',
            'Read the clinic A record and the serial in the SOA block. Compare the answer with the server inventory.',
            `The zone still lists ${was}. Publish ${correct} with a higher serial so the new version can be distinguished.`)],
        fix: [file(core, zone, 'Publish a new zone version',
          `Change only the clinic A record from ${was} to ${correct}. Raise the SOA serial from 2026101509 to 2026101510.`,
          'A higher serial records the revision. Test the file before asking the name server to reload it.',
          s => s.split('\n').some(l => /^clinic\s+IN\s+A\s+/i.test(l) && l.trim().endsWith(correct)) &&
            Number(s.match(/(\d+)\s*;\s*serial/i)?.[1] || 0) > 2026101509),
          look(core, 'named-checkzone ops.example ' + zone, 'Check the zone',
            'Look for the new serial and OK before reloading.', 'A zone can be syntactically valid and still have the wrong address.'),
          type(core, 'rndc reload', 'Reload the authoritative data',
            'Tell the running DNS service to load the checked zone.', 'Clients may still hold an answer until its time to live expires.'),
          ...[dispatch, ward, staff].map(flush)],
        prove: ['records'],
      };
    }
    case 'nginx-stopped':
      return {
        find: [record(dispatch), status(server, 'nginx', 'records web',
          'The operating system is up. The records web process has stopped, so it cannot accept an HTTPS connection.')],
        fix: [start(server, 'nginx')],
        prove: ['records'],
      };
    case 'server-gateway': {
      const was = 'via: ' + ip('clinic', 254), good = 'via: ' + ip('clinic', 1);
      return {
        find: [record(dispatch), record(staff),
          inspect('Read the return route on CLINIC-APP', look(server, 'ip route', 'Follow the reply',
            'Find the default via line. Compare the server’s next hop with the clinic router address.',
            `Local clients are directly connected. Traffic back to other subnets needs the real gateway at ${ip('clinic', 1)}.`,
            ['ip route show']))],
        fix: [file(server, plan, 'Restore the return path',
          `Keep the indentation. Replace ${was} with ${good} on the default route.`,
          'The saved network plan is separate from the current routing table. Activate it before testing across subnets.',
          s => s.includes(good) && !s.includes(was)),
          type(server, 'netplan apply', 'Apply the network plan',
            'Apply the corrected route at the server console.', 'Return traffic can now use the clinic router. Test from another subnet.')],
        prove: ['staff'],
      };
    }
  }
}

function edgeCalls(k, fault) {
  const { core, edge, kiosk, backup, ip, nic, portal, look, inspect, enable, configure, section, end, type } = k;
  const internet = dev => look(dev, 'curl -4 ' + portal, 'Try the public portal on IPv4',
    'Test a named page over IPv4. Check whether the failure came from DNS, the connection or the application.',
    'This request needs a resolver, a working default route and a usable return address. Inspect each boundary separately.');
  const upload = look(core, 'curl -6 ' + backup, 'Reproduce the IPv6 failure',
    'Test the actual upload health endpoint from the machine running the backup. A working IPv4 page cannot settle this ticket.',
    'The vendor publishes only an IPv6 address for this name. A connection error here calls for an IPv6 route and neighbor check.');
  const iface = nic('clinic');
  switch (fault.id) {
    case 'default-route':
      return {
        find: [internet(kiosk), enable(edge),
          inspect('Read the installed IPv4 routes', look(edge, 'show ip route', 'Locate the gateway of last resort',
            'Find S* or the message that the gateway of last resort is not set. Compare it with the carrier /30.',
            'A route written into the configuration can be absent from the routing table when its next hop is unreachable.')),
          look(edge, 'show running-config | include ip route', 'Compare the written default',
            'Find the line with two groups of four zeroes. Does its next hop belong to the WAN link?',
            'The edge is 198.51.100.2/30. Its provider peer is .1. The address ending .9 belongs to a different link.')],
        fix: [configure(edge),
          type(edge, 'no ip route 0.0.0.0 0.0.0.0 198.51.100.9', 'Withdraw the old default',
            'Remove the specific invalid statement.', 'The all-zero mask means a route for any destination left unmatched by a more specific route.'),
          type(edge, 'ip route 0.0.0.0 0.0.0.0 198.51.100.1', 'Use the local carrier peer',
            'Install the default through the neighbor on this /30.', 'The router can reach this peer directly. Test a destination beyond the carrier.'),
          end(edge)],
        prove: ['guest'],
      };
    case 'nat-inside-missing':
      return {
        find: [internet(core), enable(edge),
          look(edge, 'show ip nat translations', 'Read the translation table',
            'Compare inside local and inside global values after the public request. Old entries can outlive a template change.',
            'The inside-local address is the private source. Inside-global is its representation toward the provider. Check the interface role as well.'),
          inspect('Inspect translation on the clinic gateway', look(edge, 'show running-config interface ' + iface,
            'Find the inside boundary', 'Check the clinic subinterface for ip nat inside. Compare it with a working inside network.',
            'Traffic entering a subinterface with no inside role can leave without the expected translation.', ['show running-config']))],
        fix: [configure(edge), section(edge, 'interface ' + iface, 'Select the clinic side of the routing boundary.'),
          type(edge, 'ip nat inside', 'Mark the private side',
            'Restore the inside role. Keep the provider interface outside.',
            'The existing overload rule can now translate these sessions. Use a new IPv4 connection to prove it.'), end(edge)],
        prove: ['translated'],
      };
    case 'acl-dns':
      return {
        find: [look(kiosk, 'nslookup portal.example.net', 'Ask for the public name',
          'Read the resolver address and response. This test starts at the guest kiosk.',
          'A resolver timeout can mean the question or the answer was filtered. Compare the path with the guest policy.'), enable(edge),
          inspect('Read guest ACL order and counters', look(edge, 'show access-lists', 'Read the rules in sequence',
            'Locate GUEST-IN. Check the DNS exception ahead of the internal network deny. Read the match counts.',
            'The resolver lives on a private subnet. The guest deny rule also covers its address unless a narrow exception comes first.',
            ['show access-lists GUEST-IN', 'show ip access-lists']))],
        fix: [configure(edge), section(edge, 'ip access-list extended GUEST-IN', 'Edit the existing inbound guest policy. Keep the internal deny.'),
          type(edge, `${fault.ctx.seq} permit udp ${ip('guest', 0)} 0.0.0.255 host ${ip('clinic', 10)} eq domain`,
            'Allow only the specified query',
            'Restore guest UDP to the approved resolver on port 53 before the deny. This lab models that query. Real DNS also uses TCP.',
            'The wildcard covers this guest /24. One host and one service are permitted. Check both the public and protected paths.'),
          end(edge)],
        prove: ['guest', 'blocked'],
      };
    case 'ra-suppressed':
      return {
        find: [look(core, 'ip -6 route', 'Look for a learned default',
          'A link-local route alone cannot take an upload to another network. Look for a default via a link-local router.',
          'Router advertisements supply the default router and can advertise prefixes for address configuration.'), enable(edge),
          inspect('Inspect clinic router advertisements', look(edge, 'show ipv6 interface ' + iface, 'Inspect the clinic gateway',
            'Read the Neighbor Discovery and router advertisement lines for the client-facing VLAN.',
            'The router is suppressing even solicited advertisements. Rebooted hosts have no learned path to the vendor.',
            ['show running-config interface ' + iface]))],
        fix: [configure(edge), section(edge, 'interface ' + iface, 'Select the clinic VLAN, where the hosts receive advertisements.'),
          type(edge, 'no ipv6 nd ra suppress', 'Allow the gateway to announce itself',
            'Remove suppression on this trusted router interface.',
            'The authorized router can advertise again. Hosts may need a moment to learn the route.'),
          end(edge)],
        prove: ['upload'],
      };
    case 'ipv6-default-route':
      return {
        find: [upload, enable(edge),
          inspect('Read the IPv6 forwarding table', look(edge, 'show ipv6 route', 'Locate ::/0',
            'Compare its next hop with the carrier sheet. The provider owns 2001:db8:ffff:1::1.',
            'The configured hop ending in ::9 lies in the connected /64. That is enough for installation, but the neighbor must actually exist.')),
          look(edge, 'show ipv6 neighbors', 'Compare the neighbor table',
            'Look for a usable link-layer mapping to the selected next hop.',
            'A missing or incomplete entry after an attempted connection points to the local hop. Check the address before changing filters.')],
        fix: [configure(edge),
          type(edge, 'no ipv6 route ::/0 2001:db8:ffff:1::9', 'Remove the unreachable peer',
            'Withdraw only the incorrect default.', 'A stale equal-cost default could still attract some packets.'),
          type(edge, 'ipv6 route ::/0 2001:db8:ffff:1::1', 'Use the assigned IPv6 peer',
            'Route unmatched destinations through the provider’s WAN address.',
            'The edge can now resolve its next hop. Verify the application with the intended address family.'),
          end(edge)],
        prove: ['upload'],
      };
    case 'ipv6-acl-nd':
      return {
        find: [upload, enable(edge),
          inspect('Read the IPv6 filter and counters', look(edge, 'show ipv6 access-list', 'Find the explicit last deny',
            'Inspect WAN6-IN. Which Neighbor Discovery messages reach a permit before the explicit deny?',
            'The explicit deny runs before implicit Neighbor Discovery exceptions. IPv6 needs both solicitation and advertisement to resolve the link.',
            ['show ipv6 access-list WAN6-IN']))],
        fix: [configure(edge), section(edge, 'ipv6 access-list WAN6-IN',
          'Keep the policy attached. Edit the existing rules ahead of the explicit deny.'),
          type(edge, 'sequence 45 permit icmp any any nd-na', 'Allow neighbor advertisements',
            'Accept the link’s address replies before the deny.',
            'An advertisement supplies the neighbor’s link-layer address. The neighbor also needs to be able to ask.'),
          type(edge, 'sequence 46 permit icmp any any nd-ns', 'Allow neighbor solicitations',
            'Permit the matching request. Leave unsolicited inbound sessions blocked.',
            'The pair restores discovery. The monitor also tests that outside callers still cannot open connections to the protected servers.'),
          end(edge)],
        prove: ['upload'],
      };
  }
}

function branchCalls(k, fault) {
  const { edge, remote, annex, ip, look, inspect, enable, configure, section, end, type, ssh, logout } = k;
  const neighbors = look(edge, 'show ip ospf neighbor', 'Read the neighbor table',
    'Look for a FULL adjacency on Gi0/3. A physical link and a routing relationship are separate findings.',
    'FULL means the routers have synchronized their databases. It cannot guarantee that every needed prefix is present or selected.');
  const area = dev => section(dev, 'router ospf 1', 'Select the existing OSPF process. Its number is local to this router.');
  const link = look(edge, 'show ip ospf interface g0/3', 'Check the private uplink',
    'Read the area, hello timer and passive state. The shared carrier subnet is 172.16.42.0/30 in area 0.',
    'The uplink must exchange hellos with the other router. Both ends need compatible areas and timers.');
  switch (fault.id) {
    case 'ospf-passive-wan':
      return {
        find: [enable(edge), neighbors, inspect('Read OSPF participation on the private link', link)],
        fix: [configure(edge), area(edge),
          type(edge, 'no passive-interface g0/3', 'Permit hellos on the carrier link',
            'Restore the router exchange on this one interface. Keep the client ports passive.',
            'OSPF needs time to discover its neighbor and exchange routes. Wait for FULL before expecting branch traffic.'),
          end(edge)],
        prove: ['branch'],
      };
    case 'ospf-area-mismatch':
      return {
        find: [enable(edge), link, ssh(edge, remote),
          inspect(`Compare the far end at BRANCH-RTR · SSH from EDGE-RTR to 172.16.42.2 (${LAB_LOGIN.user} / ${LAB_LOGIN.password})`, look(remote, 'show ip ospf interface g0/0', 'Read the branch end',
            'At BRANCH-RTR, compare the area on Gi0/0 with area 0 on the far end. Check the hello timers too.',
            'The carrier ends disagree. Keep the remote LAN in area 1. Change only the shared /30.')),
          logout],
        fix: [ssh(edge, remote), configure(remote), area(remote),
          type(remote, 'no network 172.16.42.0 0.0.0.3 area 1', 'Withdraw the wrong assignment',
            'Remove the rule for the shared /30. Check that the prompt belongs to BRANCH-RTR.',
            'The wildcard 0.0.0.3 ignores the last two address bits, so it covers this /30. The LAN statement is untouched.'),
          type(remote, 'network 172.16.42.0 0.0.0.3 area 0', 'Join the backbone area',
            'Put the carrier interface in the same area as the other end.',
            'The WAN can now form a neighbor relationship in area 0. Wait for route exchange.'),
          end(remote), logout],
        prove: ['branch'],
      };
    case 'ospf-stale-static':
      return {
        find: [enable(edge), neighbors,
          inspect('Check the route selected for the branch PC', look(edge, 'show ip route ' + annex(50), 'Read the winning source',
            'Find Known via and the selected next hop. Compare a static route’s distance with OSPF for the same prefix.',
            'A static route normally has distance 1 versus 110 for OSPF. The obsolete route wins even with a healthy neighbor.',
            ['show ip route', 'show ip route ' + annex(0)]))],
        fix: [configure(edge),
          type(edge, `no ip route ${annex(0)} 255.255.255.0 ${ip('clinic', 254)}`, 'Retire the temporary route',
            'Remove the stale /24 through the old backup device.',
            'The learned inter-area route can now take over. Verify both directions before closing.'), end(edge)],
        prove: ['branch'],
      };
    case 'ospf-network-gap':
      return {
        find: [enable(edge), neighbors,
          inspect('Read the advertised IPv4 networks', look(edge, 'show ip protocols', 'Find the missing network',
            `Compare Routing for Networks with the clinic subnet ${ip('clinic', 0)}/24. Does a network statement select the clinic interface?`,
            'A passive client network can still be advertised. Here the clinic interface is missing from the process altogether.',
            ['show running-config | section ospf', 'show running-config']))],
        fix: [configure(edge), area(edge),
          type(edge, `network ${ip('clinic', 0)} 0.0.0.255 area 0`, 'Include the clinic interface',
            'Select the local /24 for OSPF in area 0. Keep its passive policy.',
            'The remote site can learn the return path without exchanging hellos with client computers. Allow time for convergence.'),
          end(edge)],
        prove: ['branch'],
      };
  }
}

export function calloutPlan(ch, call) {
  const k = deskTools(ch);
  // Gather every finding before changing the first service. Work through a dependency in a consistent order
  // even if the challenge generator had to inject the faults in a different order.
  const recipes = call.faults.map(id => {
    const fault = ch.faults.find(f => f.id === id);
    const recipe = fault && (switchingCalls(k, fault) || serviceCalls(k, fault) || edgeCalls(k, fault) || branchCalls(k, fault));
    if (!recipe) throw new Error('No matching case for ' + call.id + ' and ' + id);
    return recipe;
  });
  const find = recipes.flatMap(r => r.find);
  const fix = recipes.flatMap(r => r.fix);
  // When a mixed call has two causes on one path a single fresh proof covers both.
  // Open the remote console last so the local console stays available for the earlier tests.
  const paths = [...new Set(recipes.flatMap(r => r.prove))].sort((a, b) => Number(a === 'branch') - Number(b === 'branch'));
  const tests = paths.flatMap(name => k.proofs[name]);
  const steps = [...find, ...fix, ...tests].map((step, n) => ({
    ...step, id: call.id + '-' + (n + 1), must: true, done: () => false,
  }));
  return {
    steps, repairsAt: find.length, testsAt: find.length + fix.length,
    findings: steps.filter(s => s.label), proofs: steps.filter(s => s.proof),
  };
}
