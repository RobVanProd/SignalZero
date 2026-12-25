// Practicals for objective 4.2
const hex = n => n.toString(16).padStart(2, '0');
const byNumber = (a, b) => Number(a.match(/\d+$/)[0]) - Number(b.match(/\d+$/)[0]);

/** Six bytes as the device writes them. sep '-' for Windows, ':' for Linux and radios, '.' for a switch. */
const mac = (bytes, sep) => { const h = bytes.map(hex); return sep === '.' ? [0, 2, 4].map(i => h[i] + h[i + 1]).join('.') : h.join(sep); };
const card = rng => [0x02, 0x42, rng.int(16, 250), rng.int(0, 250), rng.int(0, 250), rng.int(1, 250)];
const cards = (rng, n) => { const out = []; while (out.length < n) { const c = card(rng); if (!out.some(o => mac(o, ':') === mac(c, ':'))) out.push(c); } return out; };
const net = rng => `10.${rng.int(20, 90)}.${rng.int(1, 60)}`;
const macRow = (vlan, bytes, port) => `${String(vlan).padStart(4)}    ${mac(bytes, '.')}    DYNAMIC     ${port}`;
const macTable = (cmd, rows, end) => [cmd, '          Mac Address Table', '-------------------------------------------', '', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----', ...rows, end].join('\n');

// Every report: its data, what is known, the evidence, the entry that gives it away, and the measure (the first
// one is right). `mark` and `stop` are fields of the form, so each has its own question.
const REPORTS = {
  arp: {
    name: 'ARP poisoning',
    why: e => `Two IP addresses in the table share one MAC address, and ${e.ips[e.victim]} should have a different one. A false entry in an ARP table is ARP poisoning.`,
    make(rng) {
      const n = net(rng), hosts = rng.some([24, 31, 38, 45, 52, 66, 73, 87, 104, 118], 3).sort((a, b) => a - b);
      return { ips: [`${n}.1`, `${n}.10`, ...hosts.map(h => `${n}.${h}`)], macs: cards(rng, 5), own: `${n}.${rng.int(130, 190)}`, last: `${n}.255`, victim: rng.int(0, 1), liar: rng.int(2, 4) };
    },
    body: e => [
      `A PC has been slow since Monday, but everything works. According to the inventory, router ${e.ips[0]} has the MAC address ${mac(e.macs[0], '-')}, and file server ${e.ips[1]} has ${mac(e.macs[1], '-')}.`,
      { term: ['C:\\Users\\operator>arp -a', '', `Interface: ${e.own} --- 0x7`, '  Internet Address      Physical Address      Type', ...e.ips.map((ip, i) => `  ${ip.padEnd(22)}${mac(e.macs[i === e.victim ? e.liar : i], '-').padEnd(22)}dynamic`), `  ${e.last.padEnd(22)}${'ff-ff-ff-ff-ff-ff'.padEnd(22)}static`].join('\n'), title: `PC ${e.own}` },
    ],
    mark: e => ({ label: 'Which host now receives packets that are not meant for it?', pick: e.ips, key: e.ips[e.liar], why: `The MAC address listed for ${e.ips[e.victim]} belongs to ${e.ips[e.liar]}. All packets for ${e.ips[e.victim]} go there.` }),
    stop: { label: 'Which switch feature prevents this from now on?', of: ['Dynamic ARP inspection', 'Limit of two MAC addresses per port', 'User ports without trunk negotiation', 'Spanning tree with BPDU guard'], why: 'The switch compares ARP replies with the addresses assigned by DHCP. A limit on MAC addresses notices nothing, because the attacker uses only their own NIC.' },
  },
  dhcp: {
    name: 'Rogue DHCP server',
    why: e => (e.near ? 'A second server makes offers, and it names itself as the gateway. The addresses look right, but the server is unauthorized.' : 'A second server makes offers, with addresses from a network that does not exist here.'),
    make(rng) {
      const n = net(rng), close = rng.chance(0.5), foreign = rng.pick(['192.168.0', '192.168.1', '192.168.8', '172.16.5']);
      const [a, b, c] = rng.some([101, 108, 115, 123, 137, 142, 156, 164], 3), bad = close ? `${n}.${rng.pick([61, 77, 83, 94])}` : `${foreign}.1`;
      const good = x => [`${n}.10`, `${n}.${x}`, `${n}.1`, `${n}.10`];
      return { n, near: close, bad, rows: rng.shuffle([good(a), good(b), [bad, close ? `${n}.${c}` : `${foreign}.${c}`, bad, close ? `${n}.10` : bad]]) };
    },
    body: e => [
      `${e.near ? 'Everything works, but the traffic from some PCs to the internet takes a strange detour.' : 'Some PCs have been unable to reach the internet since this morning.'} The router is ${e.n}.1, and the DHCP and DNS server is ${e.n}.10. Three PCs were restarted, and these are the offers they accepted.`,
      { table: { title: 'DHCP offers in a packet capture', cols: ['DHCP server', 'Offered address', 'Gateway', 'DNS server'], mono: [0, 1, 2, 3], rows: e.rows } },
    ],
    mark: e => ({ label: 'Which server is unauthorized?', pick: [`${e.n}.1`, `${e.n}.10`, e.bad, e.rows.find(r => r[0] !== e.bad)[1]].sort(byNumber), key: e.bad, why: `Only ${e.n}.10 may send offers. ${e.bad} is not one of our servers, and it names itself as the gateway.` }),
    stop: { label: 'Which switch feature prevents this from now on?', of: ['DHCP snooping with a trusted uplink', 'Limit of two MAC addresses per port', 'Longer DHCP lease time', 'User ports without trunk negotiation'], why: 'With DHCP snooping, offers are accepted only on the port that leads to the legitimate server. Offers from a wall jack are dropped.' },
  },
  dnsp: {
    name: 'DNS poisoning',
    why: e => `The resolver that everyone here uses returns ${e.false}. Another one returns the correct address. So the false record is in the cache of the resolver.`,
    make(rng) {
      const n = net(rng), right = `203.0.113.${rng.int(60, 120)}`;
      return { n, host: rng.pick(['bank.example.net', 'portal.example.net', 'shop.example.org', 'tickets.example.org']), right, false: `198.51.100.${rng.int(20, 200)}`, other: `203.0.113.${rng.pick([9, 25, 53])}`, first: rng.int(0, 1) };
    },
    body: e => {
      const ask = (server, answer) => [`C:\\Users\\operator>nslookup ${e.host} ${server}`, 'Server:  UnKnown', `Address:  ${server}`, '', 'Non-authoritative answer:', `Name:    ${e.host}`, `Address:  ${answer}`];
      const two = [ask(`${e.n}.10`, e.false), ask(e.other, e.right)];
      return [`Since noon everyone in the building who opens ${e.host} has been redirected to a fraudulent copy of the page. All PCs use the resolver ${e.n}.10. The owner of the page says that its address has always been ${e.right}. You queried two resolvers.`, { term: [...two[e.first], '', ...two[1 - e.first]].join('\n'), title: 'PC in the office' }];
    },
    mark: e => ({ label: 'Which server has the false record?', pick: [`${e.n}.10`, e.other, e.false, e.right].sort(), key: `${e.n}.10`, why: `${e.n}.10 returns an address that the owner has never used. ${e.other} returns the correct one. ${e.false} is only where the false record points.` }),
    stop: { label: 'What brings the legitimate page back for everyone?', of: ['Clear the cache of the resolver', 'Clear the DNS cache of every PC', 'Shut down the other resolver', 'Obtain a new certificate for the page'], why: 'The PCs would only query the same resolver again. Once its cache is empty, it queries the servers of the domain. An update and DNSSEC keep the lie from coming back.' },
  },
  flood: {
    name: 'MAC flooding',
    why: () => 'One PC normally shows one MAC address. Here one port shows thousands of invented ones, until the table is full and the switch floods frames out of all ports.',
    make(rng) {
      const [a, b, port] = rng.some([3, 4, 5, 6, 7, 8, 9, 11, 12, 14, 16, 18], 3);
      const invented = Array.from({ length: 9 }, () => [rng.int(0, 127) * 2, ...Array.from({ length: 5 }, () => rng.int(0, 255))]);
      return { a, b, port, vlan: rng.pick([10, 20, 30]), known: cards(rng, 3), invented, at: rng.some([0, 1, 2, 3, 4, 5, 6, 7, 8], 3), pages: rng.int(150, 330) };
    },
    body: e => {
      const rows = e.invented.map(m => macRow(e.vlan, m, `Gi0/${e.port}`));
      [`Gi0/1`, `Gi0/${e.a}`, `Gi0/${e.b}`].forEach((p, i) => rows.splice(e.at[i], 0, macRow(e.vlan, e.known[i], p)));
      return ['PCs receive frames that are meant for others, and the network is slow. Gi0/1 leads to the router. Each of the other ports leads to a wall jack with one PC.', { term: macTable('SW1#show mac address-table', rows, ' --More--'), title: 'SW1', note: `The list continues like this for ${e.pages} pages.` }];
    },
    mark: e => ({ label: 'Which port does the attack come from?', pick: ['Gi0/1', `Gi0/${e.a}`, `Gi0/${e.b}`, `Gi0/${e.port}`].sort(byNumber), key: `Gi0/${e.port}`, why: `The other ports have one MAC address each. Behind Gi0/${e.port} there is a new one in every line.` }),
    stop: { label: 'Which switch feature prevents this from now on?', of: ['Limit of two MAC addresses per port', 'Dynamic ARP inspection', 'Longer aging time for MAC addresses', 'DHCP snooping with a trusted uplink'], why: 'This is port security. A third address is a violation, long before the table is full. A longer aging time would only keep the invented ones.' },
  },
  hop: {
    name: 'VLAN hopping',
    why: () => 'A wall jack has become a trunk, so a laptop there has access to every VLAN without going through the router.',
    make: rng => ({ port: rng.pick([5, 6, 7, 8, 9, 11, 12, 14, 15, 17, 18]), vlans: rng.pick(['10,20,30', '10,20,40', '5,10,50', '20,30,60']) }),
    body: e => {
      const list = [['Gi0/1', 'on'], [`Gi0/${e.port}`, 'auto'], ['Gi0/23', 'on'], ['Gi0/24', 'on']];
      return ['A visitor\'s laptop in the meeting room gained access to hosts in every one of our networks. Gi0/1 leads to the router, Gi0/23 and Gi0/24 lead to the second switch. All other ports lead to wall jacks.', { term: ['SW1#show interfaces trunk', '', 'Port        Mode         Encapsulation  Status        Native vlan', ...list.map(([p, m]) => `${p.padEnd(12)}${m.padEnd(13)}${(m === 'on' ? '802.1q' : 'n-802.1q').padEnd(15)}trunking      1`), '', 'Port        Vlans allowed on trunk', ...list.map(([p, m]) => `${p.padEnd(12)}${m === 'on' ? e.vlans : '1-4094'}`)].join('\n'), title: 'SW1' }];
    },
    mark: e => ({ label: 'Which port did the visitor use?', pick: ['Gi0/1', `Gi0/${e.port}`, 'Gi0/23', 'Gi0/24'], key: `Gi0/${e.port}`, why: `It leads to a wall jack, and nobody configured it as a trunk. The mode "auto" means that the other side asked for one and the port agreed. The n in front of 802.1q stands for negotiated.` }),
    stop: { label: 'Which setting on the switch prevents this?', of: ['Static access mode on the user ports', 'Different native VLAN on the trunks', 'Limit of two MAC addresses per port', 'PortFast and BPDU guard on the user ports'], why: 'A port in static access mode never becomes a trunk. A different native VLAN helps against double tagging, which is the other form of VLAN hopping.' },
  },
  dos: {
    name: 'DoS, one source',
    why: e => `${e.bad} alone starts thousands of connections and completes none. The server has no room left for others.`,
    make(rng) {
      const [a, b, c] = rng.some([12, 45, 77, 130, 164, 201], 3), begun = rng.int(41, 89) * 100 + rng.int(1, 99), busy = rng.int(91, 128) * 100 + rng.int(1, 99);
      const bad = `198.51.100.${a}`, shop = `203.0.113.${b}`;
      return { bad, shop, line: rng.int(12, 34), rows: rng.shuffle([[bad, begun, 0], [shop, busy, busy], [`203.0.113.${c}`, rng.int(11, 40)], [`192.0.2.${c}`, rng.int(11, 40)]].map(([ip, x, y]) => [ip, x.toLocaleString('en-US'), (y ?? x).toLocaleString('en-US')])) };
    },
    body: e => [
      `The website hardly responds to anyone. The utilization of the internet link is ${e.line} percent. ${e.shop} is the branch office, which uses the same server all day.`,
      { table: { title: 'Connections to the web server, last minute', cols: ['Source address', 'Started', 'Established'], mono: [0, 1, 2], rows: e.rows } },
    ],
    mark: e => ({ label: 'Which address does the attack come from?', pick: e.rows.map(r => r[0]), key: e.bad, why: `It is not the busiest one: the branch office completes what it starts. ${e.bad} starts thousands of connections and completes none.` }),
    stop: { label: 'What is the quickest measure that is enough?', of: ['Block this address on our router', 'Order a faster internet connection', 'Block everyone except the branch office', 'Obtain a new certificate for the page'], why: 'There is one source, and the link has room. So one rule on your own router is enough. A faster connection would not help a server that has no room left.' },
  },
  ddos: {
    name: 'DDoS, many sources',
    why: e => `${e.senders} addresses take part, and even the busiest sends only ${e.share} percent. That is a distributed attack.`,
    make: rng => ({ senders: (rng.int(82, 290) * 100 + rng.int(1, 99)).toLocaleString('en-US'), share: rng.pick(['0.1', '0.2', '0.3']), line: rng.int(98, 100), wall: rng.int(14, 32), server: rng.int(4, 13), sw: rng.int(3, 9), ask: rng.int(0, 1) }),
    body: e => [
      'The booking page has been unresponsive since 10:05. No certificate has expired, and no cable is loose.',
      { table: { title: 'Measured at 10:20', cols: ['What', 'Value'], rows: [['Internet link', `${e.line} percent used`], ['Firewall', `${e.wall} percent busy`], ['Switch behind it', `${e.sw} percent busy`], ['Web server', `${e.server} percent busy`], ['Source addresses in the last minute', e.senders], ['Share of the busiest source', `${e.share} percent of the traffic`]] } },
    ],
    mark: e => (e.ask ? { label: 'You block the busiest source. How much of the attack traffic is gone?', pick: [`${e.share} percent`, '10 percent', '50 percent', 'all of it'], key: `${e.share} percent`, why: `The busiest source sends only ${e.share} percent of the traffic. The rest originates from thousands of others.` } : { label: 'Where is the bottleneck?', pick: ['The internet link', 'The firewall', 'The switch behind it', 'The web server'], key: 'The internet link', why: `The link is ${e.line} percent full, and everything behind it has little to do. The attack succeeds before it reaches your devices.` }),
    stop: { label: 'What mitigates the attack?', of: ['Filtering by the provider', 'A faster firewall', 'A rule against the busiest source', 'A second web server'], why: 'The link itself is full. Only someone at its other end can keep the attack traffic out of it: the provider or a filtering service.' },
  },
  worm: {
    name: 'Worm',
    why: () => 'One process tries address after address on port 445, the port for shared folders, and nobody is using the PC. That is how a worm looks for new victims.',
    make(rng) {
      const pids = rng.some([1180, 2264, 3344, 4712, 5120, 6112, 7036, 8420], 3);
      return { n: net(rng), own: rng.int(100, 180), from: rng.int(20, 60), pids, server: `203.0.113.${rng.int(20, 90)}` };
    },
    body: e => [
      `Nobody has used this PC since yesterday, but the activity LED of its NIC never stops blinking. The file server is ${e.n}.10.`,
      { table: { title: `PC ${e.n}.${e.own}, from netstat -ano`, cols: ['Foreign address', 'State', 'PID'], mono: [0, 1, 2], rows: [[`${e.n}.10:445`, 'ESTABLISHED', '4'], [`${e.server}:443`, 'ESTABLISHED', String(e.pids[0])], [`${e.server}:443`, 'CLOSE_WAIT', String(e.pids[1])], ...[0, 1, 2, 3, 4, 5].map(i => [`${e.n}.${e.from + i}:445`, 'SYN_SENT', String(e.pids[2])])] } },
    ],
    mark: e => ({ label: 'Which process is responsible? (PID)', pick: ['4', ...e.pids.map(String)].sort((a, b) => a - b), key: String(e.pids[2]), why: `Process ${e.pids[2]} tries to connect to one address after another. Process 4 is Windows itself, with its connection to the file server.` }),
    stop: { label: 'What should you do first?', of: ['Isolate the PC from the network', 'Restart the PC', 'Install the missing updates', 'Assign the PC a different IP address'], why: 'First keep it from reaching anyone else. Updates come afterward, and most malware survives a restart.' },
  },
  twin: {
    name: 'Evil twin',
    why: e => `The SSID ${e.ssid} comes from a radio that is not on your list. A copied SSID from an unknown radio is an evil twin.`,
    make(rng) {
      const base = cards(rng, 1)[0], own = [1, 2, 3].map(i => [...base.slice(0, 4), i, rng.int(16, 250)]), [bad, other] = cards(rng, 2);
      const ssid = rng.pick(['STAFF', 'OFFICE', 'TEAM-WIFI', 'INTERNAL']);
      return { ssid, own: own.map(m => mac(m, ':')), bad: mac(bad, ':'), other: mac(other, ':'), rows: rng.shuffle([...own.map(m => [ssid, mac(m, ':'), rng.pick(['36', '44', '149', '157']), `-${rng.int(49, 74)} dBm`]), [ssid, mac(bad, ':'), rng.pick(['1', '6', '11']), `-${rng.int(33, 58)} dBm`], [rng.pick(['Cafe Mole', 'Tram Hotspot', 'Room 12', 'Bakery']), mac(other, ':'), '6', `-${rng.int(76, 86)} dBm`]]) };
    },
    body: e => [
      `Laptops near the entrance suddenly show a different login page. The SSID of the staff Wi-Fi is ${e.ssid}. The building has three access points: ${e.own.join(', ')}. No other access point is connected to the switches.`,
      { table: { title: 'Wi-Fi scan at the entrance', cols: ['SSID', 'BSSID', 'Channel', 'Signal'], mono: [1], rows: e.rows } },
    ],
    mark: e => ({ label: 'Which BSSID belongs to the attacker?', pick: e.rows.map(r => r[1]), key: e.bad, why: `${e.bad} broadcasts your SSID but is not one of your three. ${e.other} has an SSID of its own: a neighbor, who imitates nobody.` }),
    stop: { label: 'What keeps the laptops from logging in there?', of: ['Validating the server certificate', 'Hiding the SSID of the staff Wi-Fi', 'Changing the channel of our access points', 'Shutting down a port on our switch'], why: 'The SSID can be copied. The certificate cannot. A hidden SSID is still sent with every login, and the evil twin is not connected to your switch.' },
  },
  rap: {
    name: 'Rogue access point',
    why: e => `The network "${e.ssid}" does not use your SSID, and its address is behind one of your ports. Someone has plugged it in.`,
    make(rng) {
      const [own, bad, other, pc1, pc2] = cards(rng, 5), up = m => [...m.slice(0, 5), m[5] ^ 1];
      const [a, b, c, port] = rng.some([2, 3, 4, 5, 6, 8, 9, 11, 13, 15, 16, 19], 4), ssid = rng.pick(['kitchen', 'desk 4', 'FAST-WIFI', 'home-net']), cafe = rng.pick(['Cafe Mole', 'Tram Hotspot', 'Bakery']);
      return { ssid, cafe, port, ports: [a, b, c, port], vlan: rng.pick([10, 20, 50]), rows: rng.shuffle([['TEAM-WIFI', mac(own, ':'), `-${rng.int(48, 63)} dBm`], [ssid, mac(bad, ':'), `-${rng.int(40, 70)} dBm`], [cafe, mac(other, ':'), `-${rng.int(66, 80)} dBm`]]), table: rng.shuffle([[up(own), a], [pc1, b], [pc2, c], [up(bad), port]]) };
    },
    body: e => [
      'The SSID of your own Wi-Fi is TEAM-WIFI. The scan in the hallway shows two other networks that nobody in the network office recognizes.',
      { table: { title: 'Wi-Fi scan in the hallway', cols: ['SSID', 'BSSID', 'Signal'], mono: [1], rows: e.rows } },
      { term: macTable('SW1#show mac address-table', e.table.map(([m, p]) => macRow(e.vlan, m, `Gi0/${p}`)), 'Total Mac Addresses for this criterion: 4'), title: 'SW1', note: 'On many access points, the MAC addresses of the Ethernet port and the radio differ only in the last digit.' },
    ],
    mark: e => ({ label: 'Which port is the access point connected to?', pick: e.ports.map(p => `Gi0/${p}`).sort(byNumber), key: `Gi0/${e.port}`, why: `Except for the last digit, the MAC address on Gi0/${e.port} is the BSSID of "${e.ssid}". "${e.cafe}" is behind none of your ports, so it is a neighbor.` }),
    stop: { label: 'What should you do first?', of: ['Shut down the port and remove the device', 'Change the password of TEAM-WIFI', 'Increase the transmit power of our access points', 'Block its SSID on the DNS server'], why: 'It is a door into your network, so close it. It has a password of its own, and an SSID has nothing to do with DNS.' },
  },
  tail: {
    name: 'Tailgating',
    why: () => 'One badge was read, and two people entered. The second one used the open door.',
    make(rng) {
      const b = rng.some([104, 109, 117, 122, 131, 138, 140, 153], 6), t = (h, lo, hi) => `${String(h).padStart(2, '0')}:${String(rng.int(lo, hi)).padStart(2, '0')}`;
      const rows = [[t(2, 5, 55), `${b[0]} (night watch)`, '1'], [t(6, 40, 59), String(b[1]), '1'], [t(8, 2, 28), `${b[2]}, ${b[3]}`, '2'], [t(rng.pick([10, 11]), 5, 55), String(b[4]), '2'], [t(13, 5, 55), `${b[5]} (denied)`, '0'], [t(15, 5, 55), String(b[1]), '1']];
      return { rows, at: rows[3][0], both: rows[2][0], ask: rows.map(r => r[0]) };
    },
    body: e => ['A laptop is missing from the server room. The door opens only with a badge. The camera above it counts the people who enter.', { table: { title: 'Door log of the server room', cols: ['Time', 'Badges read', 'People entering'], mono: [0], rows: e.rows } }],
    mark: e => ({ label: 'At what time did it happen?', pick: e.ask, key: e.at, why: `At ${e.at} there were two people and one badge. At ${e.both} two people came as well, but both used a badge.` }),
    stop: { label: 'What prevents this in the future?', of: ['An access control vestibule', 'A PIN in addition to the badge', 'A camera with a higher resolution', 'A new badge for this person'], why: 'PIN and badge verify the person in front. The one behind needs neither. A vestibule has two doors, one after the other, and no room for a second person.' },
  },
  phish: {
    name: 'Phishing',
    why: e => `Someone impersonates the help desk and wants people to ${{ link: 'log in on a page that is not yours', file: 'open a file', reply: 'send their details to an attacker' }[e.way]}.`,
    make(rng, who) {
      const way = rng.pick(['link', 'file', 'reply']);
      const [topic, text] = rng.pick({ link: [['Your mailbox is moving to a new server', 'Please log in once'], ['New rules for passwords', 'Please log in and confirm']], file: [['Your shift schedule for next month', 'Please look at the attached schedule.'], ['New phone list', 'Please check your entry in the attached list.']], reply: [['New badges for everyone', 'Please reply with your room and your phone number.'], ['We are updating the phone list', 'Please reply with your number and your working hours.']] }[way]);
      return { who, way, topic, text, trick: rng.int(0, 1) };
    },
    body: e => {
      const real = `${e.who}.example`, fake = e.trick ? `${e.who}-example.net` : `${e.who}.example.login-check.net`;
      const rows = {
        link: [['From', `Help desk <helpdesk@${real}>`], ['To', `office@${real}`], ['Subject', e.topic], ['Text', `${e.text}: https://mail.${real}`], ['Link leads to', `https://mail.${fake}/login`]],
        file: [['From', `Help desk <helpdesk@${fake}>`], ['To', `office@${real}`], ['Subject', e.topic], ['Text', e.text], ['Attachment', '1 file, 212 KB']],
        reply: [['From', `Help desk <helpdesk@${real}>`], ['Reply to', `helpdesk@${fake}`], ['To', `office@${real}`], ['Subject', e.topic], ['Text', e.text]],
      }[e.way];
      return [`Forty employees received this email this morning. All email addresses and web pages of the company end in ${real}.`, { table: { title: 'The email', cols: ['Line', 'Content'], rows } }];
    },
    mark: e => ({ label: 'Which line gives it away?', pick: { link: ['From', 'To', 'Subject', 'Text', 'Link leads to'], file: ['From', 'To', 'Subject', 'Text', 'Attachment'], reply: ['From', 'Reply to', 'To', 'Subject', 'Text'] }[e.way], key: { link: 'Link leads to', file: 'From', reply: 'Reply to' }[e.way], why: `${e.trick ? `${e.who}-example.net is not the same domain as ${e.who}.example. Anyone can register a similar name.` : 'Read a domain name from its end: this one belongs to login-check.net. The part in front can be anything.'}${e.way === 'file' ? '' : ' The sender in the From line can be forged.'}` }),
    stop: e => ({ label: 'What should an employee do first?', of: [{ link: 'Report it and click nothing', file: 'Report it and open nothing', reply: 'Report it and send nothing' }[e.way], 'Reply and ask whether it is legitimate', { link: 'Open the link and look at the page', file: 'Open the attachment and look at it', reply: 'Send only the phone number' }[e.way], 'Forward it to all colleagues as a warning'], why: 'The network office can warn everyone and block the sender. A reply reaches the attacker, and a forwarded email finds someone who falls for it.' }),
  },
};
const NAMES = Object.values(REPORTS).map(r => r.name).sort();
// one report from each of three groups, so that no two of them are about the same thing
const GROUPS = [['arp', 'dhcp', 'dnsp'], ['flood', 'hop'], ['dos', 'ddos', 'worm'], ['twin', 'rap'], ['tail', 'phish']];
const PLACES = [['the library', 'library'], ['the tram depot', 'depot'], ['the town hall', 'townhall'], ['the harbor office', 'harbor'], ['the waterworks', 'waterworks'], ['the school', 'school'], ['the theater', 'theater']];
const each = (d, fn) => d.map((x, i) => fn(REPORTS[x.kind], x.e, i, x));
const stopOf = (r, e) => (typeof r.stop === 'function' ? r.stop(e) : r.stop);

export default [
  {
    id: 'evidence-desk', title: 'Three reports, three attacks', on: ['arpp', 'dnsp', 'rdhcp', 'flood', 'hop', 'dos', 'rap', 'twin', 'phish', 'tail', 'malware'], minutes: 9, exam: true,
    make(rng) {
      const places = rng.some(PLACES, 3);
      return rng.some(GROUPS, 3).map((g, i) => { const kind = rng.pick(g); return { kind, place: places[i][0], e: REPORTS[kind].make(rng, places[i][1]), order: rng.shuffle([0, 1, 2, 3]) }; });
    },
    brief: () => ['Three reports came in overnight from three places in Halden. Behind each one is an attack, and each attack left evidence.', 'Identify the attack, find the entry that gives it away, and choose the measure that mitigates exactly this attack.'],
    shows: d => each(d, (r, e, i, x) => ({ title: `Report ${i + 1}: ${x.place}`, body: r.body(e) })),
    form: d => each(d, (r, e, i, x) => {
      const { label, pick } = r.mark(e), stop = stopOf(r, e);
      return [`**Report ${i + 1}: ${x.place}**`, { key: `name-${i}`, label: 'Which type of attack is this?', pick: NAMES }, { key: `mark-${i}`, label, pick }, { key: `stop-${i}`, label: stop.label, pick: x.order.map(k => stop.of[k]) }];
    }).flat(),
    key: d => Object.fromEntries(each(d, (r, e, i) => [[`name-${i}`, r.name], [`mark-${i}`, r.mark(e).key], [`stop-${i}`, stopOf(r, e).of[0]]]).flat()),
    why: d => Object.fromEntries(each(d, (r, e, i) => [[`name-${i}`, r.why(e)], [`mark-${i}`, r.mark(e).why], [`stop-${i}`, stopOf(r, e).why]]).flat()),
  },
];
