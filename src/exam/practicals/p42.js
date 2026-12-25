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
    why: e => `Two addresses in the table share one MAC address, and ${e.ips[e.victim]} should have another one. A false entry in an ARP table is ARP poisoning.`,
    make(rng) {
      const n = net(rng), hosts = rng.some([24, 31, 38, 45, 52, 66, 73, 87, 104, 118], 3).sort((a, b) => a - b);
      return { ips: [`${n}.1`, `${n}.10`, ...hosts.map(h => `${n}.${h}`)], macs: cards(rng, 5), own: `${n}.${rng.int(130, 190)}`, last: `${n}.255`, victim: rng.int(0, 1), liar: rng.int(2, 4) };
    },
    body: e => [
      `A PC has been slow since Monday, but everything works. The inventory says: router ${e.ips[0]} has the MAC address ${mac(e.macs[0], '-')}, file server ${e.ips[1]} has ${mac(e.macs[1], '-')}.`,
      { term: ['C:\\Users\\operator>arp -a', '', `Interface: ${e.own} --- 0x7`, '  Internet Address      Physical Address      Type', ...e.ips.map((ip, i) => `  ${ip.padEnd(22)}${mac(e.macs[i === e.victim ? e.liar : i], '-').padEnd(22)}dynamic`), `  ${e.last.padEnd(22)}${'ff-ff-ff-ff-ff-ff'.padEnd(22)}static`].join('\n'), title: `PC ${e.own}` },
    ],
    mark: e => ({ label: 'Which machine now gets packets that are not meant for it?', pick: e.ips, key: e.ips[e.liar], why: `The MAC address behind ${e.ips[e.victim]} is the card of ${e.ips[e.liar]}. Everything for ${e.ips[e.victim]} lands there.` }),
    stop: { label: 'What should the switch do against it from now on?', of: ['Dynamic ARP inspection', 'Allow two MAC addresses per port', 'Turn trunk negotiation off', 'Spanning tree with BPDU guard'], why: 'The switch compares ARP answers with the addresses that DHCP handed out. A limit of MAC addresses notices nothing, because the attacker uses only their own card.' },
  },
  dhcp: {
    name: 'Rogue DHCP server',
    why: e => (e.near ? 'A second server makes offers, and it names itself as gateway. The addresses look right, the server is not.' : 'A second server makes offers, with addresses from a network that does not exist here.'),
    make(rng) {
      const n = net(rng), close = rng.chance(0.5), foreign = rng.pick(['192.168.0', '192.168.1', '192.168.8', '172.16.5']);
      const [a, b, c] = rng.some([101, 108, 115, 123, 137, 142, 156, 164], 3), bad = close ? `${n}.${rng.pick([61, 77, 83, 94])}` : `${foreign}.1`;
      const good = x => [`${n}.10`, `${n}.${x}`, `${n}.1`, `${n}.10`];
      return { n, near: close, bad, rows: rng.shuffle([good(a), good(b), [bad, close ? `${n}.${c}` : `${foreign}.${c}`, bad, close ? `${n}.10` : bad]]) };
    },
    body: e => [
      `${e.near ? 'Everything works, but the traffic from some PCs to the internet takes a strange detour.' : 'Some PCs have had no internet since this morning.'} Known here: router ${e.n}.1, DHCP and DNS server ${e.n}.10. Three PCs were restarted, and these are the offers they accepted.`,
      { table: { title: 'DHCP offers in a capture', cols: ['From server', 'Address offered', 'Gateway', 'DNS server'], mono: [0, 1, 2, 3], rows: e.rows } },
    ],
    mark: e => ({ label: 'Which server does not belong there?', pick: [`${e.n}.1`, `${e.n}.10`, e.bad, e.rows.find(r => r[0] !== e.bad)[1]].sort(byNumber), key: e.bad, why: `Offers may come only from ${e.n}.10. ${e.bad} is in no list, and it makes itself the gateway.` }),
    stop: { label: 'What should the switch do against it from now on?', of: ['DHCP snooping that trusts only the uplink', 'Allow two MAC addresses per port', 'Hand out addresses for a longer time', 'Turn trunk negotiation off'], why: 'With DHCP snooping, offers come in only through the port that leads to the real server. A server behind a wall jack is no longer heard.' },
  },
  dnsp: {
    name: 'DNS poisoning',
    why: e => `The resolver that everyone here uses gives ${e.false}, another one gives the right address. So the false record sits in the resolver.`,
    make(rng) {
      const n = net(rng), right = `203.0.113.${rng.int(60, 120)}`;
      return { n, host: rng.pick(['bank.example.net', 'portal.example.net', 'shop.example.org', 'tickets.example.org']), right, false: `198.51.100.${rng.int(20, 200)}`, other: `203.0.113.${rng.pick([9, 25, 53])}`, first: rng.int(0, 1) };
    },
    body: e => {
      const ask = (server, answer) => [`C:\\Users\\operator>nslookup ${e.host} ${server}`, 'Server:  UnKnown', `Address:  ${server}`, '', 'Non-authoritative answer:', `Name:    ${e.host}`, `Address:  ${answer}`];
      const two = [ask(`${e.n}.10`, e.false), ask(e.other, e.right)];
      return [`Since noon everyone in the building who opens ${e.host} has landed on a copy of the page. All PCs use the resolver ${e.n}.10. The owner of the page says that its address has always been ${e.right}. You asked two resolvers.`, { term: [...two[e.first], '', ...two[1 - e.first]].join('\n'), title: 'PC in the office' }];
    },
    mark: e => ({ label: 'Which server holds the false record?', pick: [`${e.n}.10`, e.other, e.false, e.right].sort(), key: `${e.n}.10`, why: `${e.n}.10 answers with an address that its owner has never used. ${e.other} gives the right one. ${e.false} is only where the lie leads.` }),
    stop: { label: 'What brings the right page back for everyone?', of: ['Clear the cache of the resolver', 'Clear the DNS cache of every PC', 'Turn off the other resolver', 'Get a new certificate for the page'], why: 'The PCs would only ask the same resolver again. Once its cache is empty, it asks the owner of the name. An update and DNSSEC keep the lie from coming back.' },
  },
  flood: {
    name: 'MAC flooding',
    why: () => 'One PC normally shows one MAC address. Here one port shows thousands of invented ones, until the table is full and the switch sends frames to everyone.',
    make(rng) {
      const [a, b, port] = rng.some([3, 4, 5, 6, 7, 8, 9, 11, 12, 14, 16, 18], 3);
      const invented = Array.from({ length: 9 }, () => [rng.int(0, 127) * 2, ...Array.from({ length: 5 }, () => rng.int(0, 255))]);
      return { a, b, port, vlan: rng.pick([10, 20, 30]), known: cards(rng, 3), invented, at: rng.some([0, 1, 2, 3, 4, 5, 6, 7, 8], 3), pages: rng.int(150, 330) };
    },
    body: e => {
      const rows = e.invented.map(m => macRow(e.vlan, m, `Gi0/${e.port}`));
      [`Gi0/1`, `Gi0/${e.a}`, `Gi0/${e.b}`].forEach((p, i) => rows.splice(e.at[i], 0, macRow(e.vlan, e.known[i], p)));
      return ['PCs receive frames that are meant for others, and the network is slow. Gi0/1 leads to the router. Each of the other ports leads to a wall jack with one PC.', { term: macTable('SW1#show mac address-table', rows, ' --More--'), title: 'SW1', note: `The list goes on like this for ${e.pages} pages.` }];
    },
    mark: e => ({ label: 'Which port does it come from?', pick: ['Gi0/1', `Gi0/${e.a}`, `Gi0/${e.b}`, `Gi0/${e.port}`].sort(byNumber), key: `Gi0/${e.port}`, why: `The other ports have one address each. Behind Gi0/${e.port} there is a new one in every line.` }),
    stop: { label: 'What should the switch do against it from now on?', of: ['Allow two MAC addresses per port', 'Dynamic ARP inspection', 'Keep the entries of the table for longer', 'DHCP snooping that trusts only the uplink'], why: 'This is port security. The third address breaks the rule, long before the table is full. Keeping entries for longer would only keep the invented ones.' },
  },
  hop: {
    name: 'VLAN hopping',
    why: () => 'A wall jack has become a trunk, so whoever sits there is in every VLAN without passing the router.',
    make: rng => ({ port: rng.pick([5, 6, 7, 8, 9, 11, 12, 14, 15, 17, 18]), vlans: rng.pick(['10,20,30', '10,20,40', '5,10,50', '20,30,60']) }),
    body: e => {
      const list = [['Gi0/1', 'on'], [`Gi0/${e.port}`, 'auto'], ['Gi0/23', 'on'], ['Gi0/24', 'on']];
      return ['A visitor\'s laptop in the meeting room reached machines in every one of our networks. Gi0/1 leads to the router, Gi0/23 and Gi0/24 lead to the second switch. All other ports are wall jacks.', { term: ['SW1#show interfaces trunk', '', 'Port        Mode         Encapsulation  Status        Native vlan', ...list.map(([p, m]) => `${p.padEnd(12)}${m.padEnd(13)}${(m === 'on' ? '802.1q' : 'n-802.1q').padEnd(15)}trunking      1`), '', 'Port        Vlans allowed on trunk', ...list.map(([p, m]) => `${p.padEnd(12)}${m === 'on' ? e.vlans : '1-4094'}`)].join('\n'), title: 'SW1' }];
    },
    mark: e => ({ label: 'Which port is it?', pick: ['Gi0/1', `Gi0/${e.port}`, 'Gi0/23', 'Gi0/24'], key: `Gi0/${e.port}`, why: `It is a wall jack, and nobody made it a trunk. The mode "auto" means that the other side asked for one and the port agreed. The n in front of 802.1q stands for negotiated.` }),
    stop: { label: 'Which setting for the wall jacks prevents this?', of: ['Fixed access mode, no negotiation', 'Another native VLAN on the trunks', 'At most two MAC addresses', 'PortFast and BPDU guard'], why: 'A port in fixed access mode that does not negotiate never becomes a trunk. Another native VLAN helps against double tagging, which is the other form of VLAN hopping.' },
  },
  dos: {
    name: 'DoS, one sender',
    why: e => `${e.bad} alone starts thousands of connections and completes none. The waiting list of the server is full of them.`,
    make(rng) {
      const [a, b, c] = rng.some([12, 45, 77, 130, 164, 201], 3), begun = rng.int(41, 89) * 100 + rng.int(1, 99), busy = rng.int(91, 128) * 100 + rng.int(1, 99);
      const bad = `198.51.100.${a}`, shop = `203.0.113.${b}`;
      return { bad, shop, line: rng.int(12, 34), rows: rng.shuffle([[bad, begun, 0], [shop, busy, busy], [`203.0.113.${c}`, rng.int(11, 40)], [`192.0.2.${c}`, rng.int(11, 40)]].map(([ip, x, y]) => [ip, x.toLocaleString('en-US'), (y ?? x).toLocaleString('en-US')])) };
    },
    body: e => [
      `The web page hardly answers anyone. The line is used to ${e.line} percent. ${e.shop} is the branch office, which works on the same server all day.`,
      { table: { title: 'Connections to the web server, last minute', cols: ['Sender', 'Started', 'Established'], mono: [0, 1, 2], rows: e.rows } },
    ],
    mark: e => ({ label: 'Which address is behind it?', pick: e.rows.map(r => r[0]), key: e.bad, why: `Not the busiest one: the branch office completes what it starts. ${e.bad} starts thousands of connections and completes none.` }),
    stop: { label: 'What is the quickest step that is enough?', of: ['Block this sender on our router', 'Order a faster line', 'Block everyone except the branch office', 'Get a new certificate for the page'], why: 'One sender, and the line has room: one rule on your own router is enough. A faster line would not empty the waiting list of the server.' },
  },
  ddos: {
    name: 'DDoS, many senders',
    why: e => `${e.senders} addresses take part, and even the busiest sends only ${e.share} percent. That is a distributed attack.`,
    make: rng => ({ senders: (rng.int(82, 290) * 100 + rng.int(1, 99)).toLocaleString('en-US'), share: rng.pick(['0.1', '0.2', '0.3']), line: rng.int(98, 100), wall: rng.int(14, 32), server: rng.int(4, 13), sw: rng.int(3, 9), ask: rng.int(0, 1) }),
    body: e => [
      'The booking page has not answered since 10:05. No certificate has expired, no cable is loose.',
      { table: { title: 'Measured at 10:20', cols: ['What', 'Value'], rows: [['Line from the provider', `${e.line} percent used`], ['Firewall', `${e.wall} percent busy`], ['Switch behind it', `${e.sw} percent busy`], ['Web server', `${e.server} percent busy`], ['Senders in the last minute', e.senders], ['Share of the busiest sender', `${e.share} percent of the traffic`]] } },
    ],
    mark: e => (e.ask ? { label: 'You block the busiest sender. How much of the flood is gone?', pick: [`${e.share} percent`, '10 percent', '50 percent', 'all of it'], key: `${e.share} percent`, why: `The busiest sender makes only ${e.share} percent of the traffic. The rest comes from thousands of others.` } : { label: 'Where is the bottleneck?', pick: ['The line from the provider', 'The firewall', 'The switch behind it', 'The web server'], key: 'The line from the provider', why: `The line is ${e.line} percent full, everything behind it has little to do. The flood wins before it reaches your devices.` }),
    stop: { label: 'What helps?', of: ['Filtering by the provider', 'A faster firewall', 'A rule against the busiest sender', 'A second web server'], why: 'The line itself is full. Only somebody at its other end can keep the flood out of it, the provider or a filtering service.' },
  },
  worm: {
    name: 'Worm',
    why: () => 'One program tries address after address on port 445, the port for shared folders, and nobody is sitting there. That is how a worm looks for its next victims.',
    make(rng) {
      const pids = rng.some([1180, 2264, 3344, 4712, 5120, 6112, 7036, 8420], 3);
      return { n: net(rng), own: rng.int(100, 180), from: rng.int(20, 60), pids, server: `203.0.113.${rng.int(20, 90)}` };
    },
    body: e => [
      `Nobody has used this PC since yesterday, and still its network light never rests. The file server is ${e.n}.10.`,
      { table: { title: `PC ${e.n}.${e.own}, from netstat -ano`, cols: ['Foreign address', 'State', 'PID'], mono: [0, 1, 2], rows: [[`${e.n}.10:445`, 'ESTABLISHED', '4'], [`${e.server}:443`, 'ESTABLISHED', String(e.pids[0])], [`${e.server}:443`, 'CLOSE_WAIT', String(e.pids[1])], ...[0, 1, 2, 3, 4, 5].map(i => [`${e.n}.${e.from + i}:445`, 'SYN_SENT', String(e.pids[2])])] } },
    ],
    mark: e => ({ label: 'Which process does it? (PID)', pick: ['4', ...e.pids.map(String)].sort((a, b) => a - b), key: String(e.pids[2]), why: `Process ${e.pids[2]} knocks at one address after the other. Process 4 is Windows itself, with its connection to the file server.` }),
    stop: { label: 'What do you do first?', of: ['Take the PC off the network', 'Restart the PC', 'Install the missing updates', 'Give the PC another address'], why: 'First it must not reach anyone else. Updates come afterwards, and most malware survives a restart.' },
  },
  twin: {
    name: 'Evil twin',
    why: e => `The name ${e.ssid} comes from a radio that is not on your list. Name copied, radio unknown.`,
    make(rng) {
      const base = cards(rng, 1)[0], own = [1, 2, 3].map(i => [...base.slice(0, 4), i, rng.int(16, 250)]), [bad, other] = cards(rng, 2);
      const ssid = rng.pick(['STAFF', 'OFFICE', 'TEAM-WIFI', 'INTERNAL']);
      return { ssid, own: own.map(m => mac(m, ':')), bad: mac(bad, ':'), other: mac(other, ':'), rows: rng.shuffle([...own.map(m => [ssid, mac(m, ':'), rng.pick(['36', '44', '149', '157']), `-${rng.int(49, 74)} dBm`]), [ssid, mac(bad, ':'), rng.pick(['1', '6', '11']), `-${rng.int(33, 58)} dBm`], [rng.pick(['Cafe Mole', 'Tram Hotspot', 'Room 12', 'Bakery']), mac(other, ':'), '6', `-${rng.int(76, 86)} dBm`]]) };
    },
    body: e => [
      `Laptops near the entrance suddenly show another login page. The staff Wi-Fi is called ${e.ssid}. The building has three access points: ${e.own.join(', ')}. None of the switches knows any other.`,
      { table: { title: 'Wi-Fi scan at the entrance', cols: ['Name', 'BSSID', 'Channel', 'Signal'], mono: [1], rows: e.rows } },
    ],
    mark: e => ({ label: 'Which radio is the false one?', pick: e.rows.map(r => r[1]), key: e.bad, why: `${e.bad} sends your name but is not one of your three. ${e.other} has a name of its own: a neighbor, who imitates nobody.` }),
    stop: { label: 'What keeps the laptops from logging in there?', of: ['Checking the certificate of the login server', 'Hiding the name of the staff Wi-Fi', 'Another channel for our access points', 'Shutting down a port of our switch'], why: 'The name can be copied, the certificate cannot. A hidden name is still sent with every login, and the false radio is not on your switch.' },
  },
  rap: {
    name: 'Rogue access point',
    why: e => `The network "${e.ssid}" does not use your name, and its address is behind one of your ports. Somebody has plugged it in.`,
    make(rng) {
      const [own, bad, other, pc1, pc2] = cards(rng, 5), up = m => [...m.slice(0, 5), m[5] ^ 1];
      const [a, b, c, port] = rng.some([2, 3, 4, 5, 6, 8, 9, 11, 13, 15, 16, 19], 4), ssid = rng.pick(['kitchen', 'desk 4', 'FAST-WIFI', 'home-net']), cafe = rng.pick(['Cafe Mole', 'Tram Hotspot', 'Bakery']);
      return { ssid, cafe, port, ports: [a, b, c, port], vlan: rng.pick([10, 20, 50]), rows: rng.shuffle([['TEAM-WIFI', mac(own, ':'), `-${rng.int(48, 63)} dBm`], [ssid, mac(bad, ':'), `-${rng.int(40, 70)} dBm`], [cafe, mac(other, ':'), `-${rng.int(66, 80)} dBm`]]), table: rng.shuffle([[up(own), a], [pc1, b], [pc2, c], [up(bad), port]]) };
    },
    body: e => [
      'Your own Wi-Fi is called TEAM-WIFI. The scan in the hallway shows two other networks that nobody in the network office knows.',
      { table: { title: 'Wi-Fi scan in the hallway', cols: ['Name', 'BSSID', 'Signal'], mono: [1], rows: e.rows } },
      { term: macTable('SW1#show mac address-table', e.table.map(([m, p]) => macRow(e.vlan, m, `Gi0/${p}`)), 'Total Mac Addresses for this criterion: 4'), title: 'SW1', note: 'On many access points, the address of the cable port and that of the radio differ only in the last digit.' },
    ],
    mark: e => ({ label: 'Behind which port does it hang?', pick: e.ports.map(p => `Gi0/${p}`).sort(byNumber), key: `Gi0/${e.port}`, why: `Except for the last digit, the address on Gi0/${e.port} is the BSSID of "${e.ssid}". "${e.cafe}" is behind none of your ports, so it is a neighbor.` }),
    stop: { label: 'What is the first step?', of: ['Shut down the port and collect the device', 'Change the password of TEAM-WIFI', 'Give our own access points more power', 'Block its name on the DNS server'], why: 'It is a door into your network, so close it. It has a password of its own, and a Wi-Fi name has nothing to do with DNS.' },
  },
  tail: {
    name: 'Tailgating',
    why: () => 'One badge was read, and two people went in. The second one used the open door.',
    make(rng) {
      const b = rng.some([104, 109, 117, 122, 131, 138, 140, 153], 6), t = (h, lo, hi) => `${String(h).padStart(2, '0')}:${String(rng.int(lo, hi)).padStart(2, '0')}`;
      const rows = [[t(2, 5, 55), `${b[0]} (night watch)`, '1'], [t(6, 40, 59), String(b[1]), '1'], [t(8, 2, 28), `${b[2]}, ${b[3]}`, '2'], [t(rng.pick([10, 11]), 5, 55), String(b[4]), '2'], [t(13, 5, 55), `${b[5]} (refused)`, '0'], [t(15, 5, 55), String(b[1]), '1']];
      return { rows, at: rows[3][0], both: rows[2][0], ask: rows.map(r => r[0]) };
    },
    body: e => ['A laptop is missing from the server room. The door opens only with a badge. The camera above it counts the people who go in.', { table: { title: 'Door of the server room', cols: ['Time', 'Badges read', 'People going in'], mono: [0], rows: e.rows } }],
    mark: e => ({ label: 'At what time did it happen?', pick: e.ask, key: e.at, why: `At ${e.at} there were two people and one badge. At ${e.both} two people came as well, but both showed a badge.` }),
    stop: { label: 'What stops this for good?', of: ['A double door for one person at a time', 'A PIN in addition to the badge', 'A camera with a better picture', 'A new badge for this person'], why: 'PIN and badge check the person in front. The one behind needs neither. In a double door (access control vestibule) there is no room for two.' },
  },
  phish: {
    name: 'Phishing',
    why: e => `Somebody uses the name of the help desk and wants people to ${{ link: 'log in on a page that is not yours', file: 'open a file', reply: 'send their details to a stranger' }[e.way]}.`,
    make(rng, who) {
      const way = rng.pick(['link', 'file', 'reply']);
      const [topic, text] = rng.pick({ link: [['Your mailbox moves to a new server', 'Please log in once'], ['New rules for passwords', 'Please log in and confirm']], file: [['Your shift plan for next month', 'Please look at the attached plan.'], ['New phone list', 'Please check your entry in the attached list.']], reply: [['New badges for everyone', 'Please answer with your room and your phone number.'], ['We are updating the phone list', 'Please answer with your number and your working hours.']] }[way]);
      return { who, way, topic, text, trick: rng.int(0, 1) };
    },
    body: e => {
      const real = `${e.who}.example`, fake = e.trick ? `${e.who}-example.net` : `${e.who}.example.login-check.net`;
      const rows = {
        link: [['From', `Help desk <helpdesk@${real}>`], ['To', `office@${real}`], ['Subject', e.topic], ['Text', `${e.text}: https://mail.${real}`], ['Link leads to', `https://mail.${fake}/login`]],
        file: [['From', `Help desk <helpdesk@${fake}>`], ['To', `office@${real}`], ['Subject', e.topic], ['Text', e.text], ['Attachment', '1 file, 212 KB']],
        reply: [['From', `Help desk <helpdesk@${real}>`], ['Reply to', `helpdesk@${fake}`], ['To', `office@${real}`], ['Subject', e.topic], ['Text', e.text]],
      }[e.way];
      return [`This email came to forty employees this morning. All email addresses and pages of the company end in ${real}.`, { table: { title: 'The email', cols: ['Line', 'Content'], rows } }];
    },
    mark: e => ({ label: 'Which line gives it away?', pick: { link: ['From', 'To', 'Subject', 'Text', 'Link leads to'], file: ['From', 'To', 'Subject', 'Text', 'Attachment'], reply: ['From', 'Reply to', 'To', 'Subject', 'Text'] }[e.way], key: { link: 'Link leads to', file: 'From', reply: 'Reply to' }[e.way], why: `${e.trick ? `${e.who}-example.net is another name than ${e.who}.example. Anyone can buy a name that looks alike.` : 'Read a name from its end: this one belongs to login-check.net. The part in front can be anything.'}${e.way === 'file' ? '' : ' The sender in the line From can be forged.'}` }),
    stop: e => ({ label: 'What should an employee do first?', of: [{ link: 'Report it and click nothing', file: 'Report it and open nothing', reply: 'Report it and send nothing' }[e.way], 'Reply and ask whether it is real', { link: 'Open the link and look at the page', file: 'Open the file and look at it', reply: 'Send only the phone number' }[e.way], 'Send it on to all colleagues as a warning'], why: 'The network office can warn everyone and block the sender. A reply reaches the attacker, and an email that is passed on finds someone who falls for it.' }),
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
    brief: () => ['Three reports came in overnight, from three places in Halden. Each one is an attack, and each one left a trace.', 'Name the attack, find the entry that gives it away, and choose the measure that fits exactly this attack.'],
    shows: d => each(d, (r, e, i, x) => ({ title: `Report ${i + 1}: ${x.place}`, body: r.body(e) })),
    form: d => each(d, (r, e, i, x) => {
      const { label, pick } = r.mark(e), stop = stopOf(r, e);
      return [`**Report ${i + 1}: ${x.place}**`, { key: `name-${i}`, label: 'What is this attack called?', pick: NAMES }, { key: `mark-${i}`, label, pick }, { key: `stop-${i}`, label: stop.label, pick: x.order.map(k => stop.of[k]) }];
    }).flat(),
    key: d => Object.fromEntries(each(d, (r, e, i) => [[`name-${i}`, r.name], [`mark-${i}`, r.mark(e).key], [`stop-${i}`, stopOf(r, e).of[0]]]).flat()),
    why: d => Object.fromEntries(each(d, (r, e, i) => [[`name-${i}`, r.why(e)], [`mark-${i}`, r.mark(e).why], [`stop-${i}`, stopOf(r, e).why]]).flat()),
  },
];
