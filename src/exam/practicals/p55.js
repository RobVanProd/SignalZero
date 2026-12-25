// Practicals for objective 5.5: the tool for a question and what it shows, eleven printouts about one fault, and the
// way from an IP address to a port.
import { lab } from '../lab.js';
import { parseIp } from '../../engine/ipv4.js';

const PLACES = ['the tram depot', 'the city library', 'the harbor office', 'the waterworks', 'the museum'];
const hex = (rng, n) => Array.from({ length: n }, () => rng.int(16, 254).toString(16)).join('');
const swap = n => Number(String(n).split('').reverse().join(''));
/** One MAC address, as a switch, Windows and Linux write it. */
const cisco = m => m.match(/.{4}/g).join('.'), dash = m => m.match(/../g).join('-'), colon = m => m.match(/../g).join(':');

// ------------------------------------------------------------------ tool-pick
/** The tools in the order of the list: group, name, the exam's name if it is another one, and why one takes it. */
const TOOLS = {
  ping: ['pc', 'ping', '', 'It checks one thing: does the device respond? You want to know no more than that.'],
  trace: ['pc', 'tracert or traceroute', '', 'Each router along the path names itself. So you see where the path ends, or where it goes in circles.'],
  nslookup: ['pc', 'nslookup', '', 'It queries the DNS server itself, past the cache of the PC.'],
  dig: ['pc', 'dig', '', 'On Linux it prints the whole response of the DNS server: status, records and TTL.'],
  ipcfg: ['pc', 'ipconfig or ip addr', '', 'Address, gateway and DNS server are settings of the device itself. So ask the device itself.'],
  arp: ['pc', 'arp', '', 'ARP resolves an IP address in the same network to a MAC address. The table keeps the replies.'],
  netstat: ['pc', 'netstat', '', 'It lists connections and listening ports, each with the process ID (PID) of its program.'],
  nmap: ['pc', 'Nmap', '', 'It scans the ports from outside and reports what comes back.'],
  tcpdump: ['pc', 'tcpdump', '', 'It prints one line in the console for each packet that reaches the server.'],
  analyzer: ['pc', 'protocol analyzer', '', 'It opens the capture and shows each packet with its time and all its fields.'],
  speed: ['pc', 'speed test', '', 'It downloads and uploads as much as it can, and measures the throughput.'],
  sharp: ['dev', 'show arp', '', 'The router sends an ARP request before it sends a packet. The table keeps which MAC address replied.'],
  shmac: ['dev', 'show mac address-table', 'show mac-address-table', 'A switch remembers on which port it learned each MAC address.'],
  shvlan: ['dev', 'show vlan brief', 'show vlan', 'It lists every VLAN with its access ports.'],
  shint: ['dev', 'show interfaces', 'show interface', 'It shows the state of a port and counts its errors.'],
  shroute: ['dev', 'show ip route', 'show route', 'The routing table holds what the router really uses, with the next hop for each network.'],
  shrun: ['dev', 'show running-config', 'show config', 'It prints the active configuration, line by line.'],
  lldp: ['dev', 'show cdp neighbors or show lldp neighbors', '', 'Directly connected devices introduce themselves with their name and their port.'],
  shpower: ['dev', 'show power inline', 'show power', 'It shows the watts of each port, and how many are left.'],
  toner: ['hand', 'toner and probe', '', 'The toner puts a tone on the wall jack. The probe picks it up on the cable that comes from there.'],
  tester: ['hand', 'cable tester', '', 'It checks every wire of the cable, from pin to pin.'],
  tap: ['hand', 'network tap', '', 'It is inserted into the cable itself. Without a switch there is no mirror port that could make a copy.'],
  wifi: ['hand', 'Wi-Fi analyzer', '', 'It lists the wireless networks in range, each with its channel and its signal strength.'],
  vfl: ['hand', 'visual fault locator', '', 'It sends red light into the fiber. Where the glass is damaged, the light comes out.'],
};
/**
 * The tickets. ask: what one wanted to know. ends: how it turned out, what the tool showed then, and what that means.
 * no: what it showed in none of these cases. also: tools that answer the same question; they are never offered beside it.
 */
const JOBS = {
  printer: { tool: 'ping', at: 'the label printer', also: ['arp', 'nmap', 'trace', 'sharp', 'shmac'],
    ask: 'The label printer at the loading dock prints nothing. Your PC is in the same network. Does the printer respond at all?',
    ends: [['Its power supply was dead.', '"Reply from" your own PC, "Destination host unreachable"', 'Without power it cannot reply to ARP. The PC reports this itself, so you see its own address after "Reply from".'],
      ['It had run out of labels. The network was fine.', '"Reply from" the printer, with a time', 'The printer was there all the time, so it replied.']],
    no: ['"Reply from" the gateway, "Destination host unreachable"', 'A list of the routers along the path to the printer'] },
  branch: { tool: 'trace', at: 'the branch office',
    ask: 'Nobody in the branch office reaches the server at headquarters. Where along the path do the packets stop?',
    ends: [['Behind its second router, the ISP had a faulty device that dropped everything.', 'The branch router and two more respond, then only asterisks', 'The packets got as far as the second router of the ISP. Nothing behind it responded.'],
      ['They did not stop anywhere. The service on the server had crashed.', 'Every router responds, and the server too', 'The trace tests the path to the machine, not the service. The path was fine from end to end.'],
      ['Two routers of the ISP sent the packets back and forth.', 'The same two addresses again and again, up to hop 30', 'A routing loop: each of the two forwards the packet to the other, until the TTL runs out.']],
    no: ['"Request timed out" four times, and nothing else'] },
  intranet: { tool: 'nslookup', at: 'the intranet', also: ['dig', 'analyzer', 'tcpdump'],
    ask: 'On the Windows PCs, the intranet opens by IP address, but not by name. What does the DNS server say about this name?',
    ends: [['Somebody had deleted the record.', '"Non-existent domain"', 'The server responded, and its answer was no: it knows no such name.'],
      ['The intranet had moved to a new server, and nobody had updated the record.', 'The name, with the address of the old server', 'A DNS server returns what is in the record, whether it is still true or not.'],
      ['The DNS server had been shut down by mistake.', '"DNS request timed out", again and again', 'No server was there to respond. For a name that does not exist, you would get a response.']],
    no: ['The name, with the correct address'] },
  shop: { tool: 'dig', at: 'the online store', also: ['nslookup'],
    ask: 'Tonight the online store moves to a new address. You are on a Linux server. For how long may others cache the old address after they have queried it?',
    ends: [['For one hour.', '3600 in front of "IN A"', 'The number in front of the record is its TTL, in seconds. 3600 seconds is one hour.'],
      ['For a whole day.', '86400 in front of "IN A"', 'The TTL is in seconds, and 86400 seconds is 24 hours. Lower it well before a move.'],
      ['For five minutes. Somebody had prepared the move.', '300 in front of "IN A"', 'The TTL is in seconds, and 300 seconds is five minutes.']],
    no: ['"aa" among the flags'] },
  partner: { tool: 'dig', at: 'the email to a partner', also: ['nslookup'],
    ask: 'Email to a partner comes back as undeliverable. You are on a Linux server. Which mail servers are listed in DNS for their domain?',
    ends: [['None. They had lost this record in a move. Their website still opened.', '"NOERROR" and "ANSWER: 0"', 'The name exists, but it has no record of the type MX.'],
      ['There was no such domain. Somebody had misspelled it.', '"NXDOMAIN"', 'NXDOMAIN means: this name does not exist at all.'],
      ['Two, and both were correct. The mailbox of the partner was full.', '"NOERROR" and two lines with "MX"', 'Two records give two lines in the response.']],
    no: ['"SERVFAIL"'] },
  archive: { tool: 'ipcfg', at: 'the PC in the archive', also: ['arp', 'netstat', 'sharp'],
    ask: 'A Windows PC in the archive has had no connectivity since this morning. Which address does it have?',
    ends: [['No DHCP server had responded to it. The server had crashed during the night.', 'An address that begins with 169.254', 'When no DHCP server responds, Windows assigns itself such an address (APIPA).'],
      ['Somebody had configured the address of another office by hand.', '"DHCP Enabled: No" and an address of another network', 'An address configured by hand comes without DHCP. And this one does not belong to the network of the archive.']],
    no: ['"DHCP Enabled: Yes" and an address of the archive', '"Request timed out" four times'] },
  laptop: { tool: 'ipcfg', at: 'the laptop without DNS', also: ['nslookup', 'dig', 'tcpdump', 'analyzer'],
    ask: 'One laptop opens websites by IP address, but not by name. Its neighbors have no trouble. Which DNS server does it use?',
    ends: [['Somebody had configured a DNS server that was decommissioned long ago.', 'Under "DNS Servers", a different address than its neighbors have', 'The neighbors query a server that works. This laptop queries one that is gone.'],
      ['The right one. A new security program on the laptop blocked port 53.', 'Under "DNS Servers", the same address as its neighbors have', 'The setting was correct. So the fault had to be somewhere else, and that is worth knowing, too.']],
    no: ['"Non-existent domain"', 'The MAC address of the DNS server'] },
  office: { tool: 'arp', at: 'the office printer', also: ['sharp', 'analyzer', 'tcpdump', 'nmap'],
    ask: 'The office printer works for some minutes, then it is unreachable, then it works again. You are at a PC in the same network. Which MAC address replies for the printer while it is unreachable?',
    ends: [['A visitor had given their tablet the same IP address.', 'The address of the printer with the MAC address of the tablet', 'Two devices replied for one address. While the tablet won, its MAC address was in the table.']],
    no: ['The address of the printer with the MAC address of the gateway', 'Two addresses with the MAC address of the printer', '"Request timed out" now and then'] },
  gateway: { tool: 'arp', at: 'the silent gateway', also: ['trace', 'nmap', 'analyzer', 'tcpdump', 'sharp', 'shmac', 'lldp'],
    ask: 'You are at a PC. It pings its gateway, and no reply comes back. Is the gateway there at all?',
    ends: [['It was there. It was only configured to ignore pings.', 'The address of the gateway, with a MAC address', 'A device that ignores pings still replies to ARP. Without that, nobody could send it anything.'],
      ['It was there, but the port of the PC was in the wrong VLAN.', 'No entry with the address of the gateway', 'ARP reaches only the VLAN of the PC, and nobody there replied for this address.']],
    no: ['"Reply from" the gateway, with a time', 'The gateway, and "LISTENING" beside it'] },
  taken: { tool: 'netstat', at: 'the port in use', also: ['nmap'],
    ask: 'On a Windows server a new mail service fails to start. The error message says that port 25 is already in use. Which program uses it?',
    ends: [['An old fax program was still running and occupied the port.', '0.0.0.0:25, "LISTENING" and a PID', 'LISTENING: a program waits for connections on this port. In Task Manager, the PID leads to the fax program.']],
    no: ['"25/tcp open smtp"', '"25/tcp closed smtp"', 'An unknown address, "ESTABLISHED" and a PID'] },
  night: { tool: 'netstat', at: 'the PC at night',
    ask: 'A PC sends data to an unknown address every night. Which program is doing that?',
    ends: [['A remote access program that nobody had authorized.', 'The unknown address, "ESTABLISHED" and a PID', 'ESTABLISHED: the connection is open. The PID leads to the program that holds it.']],
    no: ['Port 445, "LISTENING" and a PID', 'The unknown address with a MAC address', 'Every packet to the unknown address, but no PID'] },
  camera: { tool: 'nmap', at: 'the new camera',
    ask: 'A camera from an unknown vendor is mounted at the entrance. Which ports are open on it?',
    ends: [['Its web page, and Telnet as well.', '80 and 23 open, all others closed', 'Port 80 is the web page, port 23 is Telnet. Both accepted the connection.'],
      ['Only its web page. A firewall in front of it dropped everything else.', '80 open, all others filtered', 'From the other ports nothing came back. Nmap calls that filtered.'],
      ['Only its web page. The camera itself refused everything else.', '80 open, all others closed', 'A clear no from the device itself, a reset, means closed.']],
    no: ['0.0.0.0:80 and "LISTENING"'] },
  tablet: { tool: 'tcpdump', at: 'the new tablet', also: ['analyzer', 'netstat', 'ping'],
    ask: 'A new tablet cannot open a page on a Linux server. You are at the console of this server. Do the packets of the tablet arrive?',
    ends: [['They arrived, and the server replied. The replies got lost on the return path.', 'S from the tablet, S. from the server, then S again', 'The tablet asks a second time, because the SYN-ACK never reached it.'],
      ['They arrived. The web service had crashed, so the server refused the connection.', 'S from the tablet, R. from the server', 'R. is a reset: no service listens on this port.'],
      ['An access list on the router had blocked them.', 'No line with the address of the tablet', 'tcpdump shows what reaches the server. Nothing did.']],
    no: ['S, S. and then many lines with P.'] },
  slow: { tool: 'analyzer', at: 'the slow page', also: ['tcpdump'],
    ask: 'A page takes four seconds to open. Is the server slow, or do packets get lost? The traffic has been captured, and the file is on your laptop.',
    ends: [['The database behind the server needed four seconds for each response.', 'Four seconds of silence between request and response', 'The request arrived at once, and nothing had to be retransmitted. The time passed in the server.'],
      ['Because of a faulty cable, every tenth frame was lost.', 'The same packets, sent a second and a third time', 'What is not acknowledged is retransmitted. Many retransmissions mean that packets get lost.']],
    no: ['A download of 4 Mbps', 'Asterisks from the second hop on'] },
  line: { tool: 'speed', at: 'the new internet circuit',
    ask: 'The ISP has promised 500 Mbps. Does the new circuit deliver that?',
    ends: [['No. By mistake the ISP had provisioned only 100 Mbps.', 'A download of 94 Mbps, by cable at the router', 'By cable at the router, only the circuit itself can be the slow part.'],
      ['Yes. The old Wi-Fi was the slow part.', 'A download of 480 Mbps, by cable at the router', 'Close to the promise, so the circuit was fine.']],
    no: ['"1000 Mb/s", full duplex', '"Reply from" the ISP, time=9ms'] },
  crowd: { tool: 'shmac', at: 'port Gi0/9', also: ['lldp'],
    ask: 'Is one PC connected to port Gi0/9 of the switch, or has someone plugged in a small switch of their own?',
    ends: [['A small switch, with four PCs.', 'Four MAC addresses with Gi0/9', 'Each PC sends with its own MAC address, and the switch learns all four on this port.'],
      ['One PC, as planned.', 'One MAC address with Gi0/9', 'One device, one source address.']],
    no: ['Gi0/9 in the lines of four VLANs', 'One MAC address with four IP addresses'] },
  noisy: { tool: 'shmac', at: 'the noisy laptop', also: ['lldp'],
    ask: 'A laptop floods the network. You know its MAC address. On which port of the switch is it?',
    ends: [['At the wall jack in the hall, which leads to Gi0/14.', 'Its MAC address with Gi0/14', 'The switch had learned its MAC address on this port.'],
      ['Behind another switch. The trunk to it is on Gi0/24.', 'Its MAC address with Gi0/24', 'The switch learned it through the trunk. The other switch is the next one to check.']],
    no: ['Its MAC address with its IP address', 'Gi0/14, and how many errors it has'] },
  alarm: { tool: 'sharp', at: 'the address in the alarm', also: ['arp', 'nmap', 'ping'],
    ask: 'An alarm names the address 10.20.30.77 and nothing else. You are on the router of this network and have pinged it. Which MAC address does the device have?',
    ends: [['It was a forgotten access point.', '10.20.30.77 with a MAC address', 'The device replied to the ARP request of the router. With the MAC address you find its port.'],
      ['None. The device had been removed the day before.', '10.20.30.77 with "Incomplete"', 'The router sent an ARP request, and nobody replied. So there is no MAC address to show.']],
    no: ['A MAC address with the port Gi0/14', '"10.20.30.0/24 is directly connected"'] },
  desk: { tool: 'shvlan', at: 'the new desk', also: ['shmac', 'shint', 'shrun'],
    ask: 'At a new desk, a PC obtains an incorrect IP address. To which VLAN does its port, Gi0/9, belong?',
    ends: [['To the guest VLAN. Nobody had moved the port to the staff VLAN.', 'Gi0/9 in the line "30 GUEST"', 'The port is listed in the line of its VLAN, and that is the one for guests.'],
      ['To the staff VLAN, as planned. A private router under a desk handed out incorrect addresses.', 'Gi0/9 in the line "20 STAFF"', 'The port was in the right VLAN. The address came from a DHCP server that should not be there.']],
    no: ['Gi0/9 with the MAC address of the PC', 'Gi0/9 with "notconnect"'] },
  lines: { tool: 'shroute', at: 'the two circuits', also: ['shrun', 'trace'],
    ask: 'Two circuits lead from the router to the branch office, and the slow one is used. To which next hop does the router forward the packets, and who told it so?',
    ends: [['Years ago somebody had configured a route over the slow circuit by hand.', 'S, and the next hop on the slow circuit', 'S marks a static route, configured by hand. The router trusts it more than a route from OSPF.'],
      ['OSPF had selected the slow circuit. Somebody had given the fast one a high cost.', 'O, and the next hop on the slow circuit', 'O marks a route from OSPF. It takes the path with the lowest cost.']],
    no: ['S, and the next hop on the fast circuit', 'Both circuits, with their speed and their errors'] },
  internet: { tool: 'shroute', at: 'the path to the internet', also: ['shrun', 'trace', 'ping'],
    ask: 'After a repair, nobody in the building can reach the internet. Does the router know a path there?',
    ends: [['No. Nobody had configured the default route again.', '"Gateway of last resort is not set"', 'The gateway of last resort is the default route. Without it, the router drops everything for networks it does not know.'],
      ['Yes. The ISP had an outage.', 'S*, 0.0.0.0/0 and the router of the ISP', '0.0.0.0/0 is the default route, and it leads to the ISP. So the router was fine.']],
    no: ['"Destination host unreachable"', 'Asterisks from the second hop on'] },
  copies: { tool: 'shint', at: 'the slow file transfers',
    ask: 'Transfers to the file server have been slow since Tuesday. Do damaged frames arrive on its switch port?',
    ends: [['Yes. A chair had crushed the patch cable.', 'CRC errors, and more every minute', 'A damaged cable changes bits. Then the checksum does not match, and the port counts a CRC error.'],
      ['No. A disk in the server was failing.', '0 CRC errors, at 1000 Mb/s', 'Port and cable were fine. So the search continued in the server.']],
    no: ['"down, line protocol is down"', 'The MAC address of the server'] },
  dark: { tool: 'shint', at: 'the desk without a link', also: ['shrun'],
    ask: 'The PC at a desk has no link. What does the switch say about the state of its port?',
    ends: [['Somebody had disabled the port by hand.', '"administratively down"', 'That is what `shutdown` leaves behind. `no shutdown` enables the port again.'],
      ['In the wiring closet, the cable was not plugged in.', '"down" and "notconnect"', 'The port was enabled, but it detected no signal on the cable.']],
    no: ['"up", and no errors', 'Its VLAN, and nothing else'] },
  visit: { tool: 'shrun', at: 'the visit of the technician', also: ['shint', 'shvlan'],
    ask: 'An outside technician has worked on port Gi0/9 of the switch. Which settings did they leave there?',
    ends: [['They had set it to 10 Mbps by hand.', 'A line "speed 10" under the port', '`speed 10` is the command for this, and the configuration shows it word for word.'],
      ['They had assigned it to VLAN 40.', 'A line "switchport access vlan 40" under the port', 'That is the command for this, and the configuration shows it word for word.'],
      ['None. They had only replaced the cable.', 'The port, and no line under it', 'Only settings that differ from the default are listed under a port.']],
    no: ['The name of the technician, and the time'] },
  closet: { tool: 'lldp', at: 'the lost network map', also: ['toner', 'shrun', 'shint'],
    ask: 'The network map is lost. In the wiring closet, a cable leaves port Gi0/24 through the ceiling. At which switch does it end, and at which port?',
    ends: [['At the switch ARCHIVE-SW, at its port Gi0/12.', 'Gi0/24, ARCHIVE-SW and Gi0/12', 'First comes the port of this switch, then the name of the neighbor and its port.']],
    no: ['Gi0/24, and eleven MAC addresses', 'Gi0/24, "trunking" and its VLANs', 'Gi0/24, "connected" and its speed'] },
  watts: { tool: 'shpower', at: 'the dark camera', also: ['tester'],
    ask: 'A new camera does not turn on, and its cable is good. Does the switch deliver power to it?',
    ends: [['No. The switch had already allocated all its power.', '0.0 W on the port, 1.2 W left', 'The camera asked for power, but there was not enough left.'],
      ['No, although it had plenty left. The camera does not support PoE.', '0.0 W on the port, 212 W left', 'There was enough power. The switch detected no device that asks for it.'],
      ['Yes. The camera itself was defective.', '7.0 W on the port, 205 W left', 'Power flowed. So the switch and the cable did their part.']],
    no: ['"notconnect" on the port'] },
  jack: { tool: 'toner', at: 'the jack in room 12', also: ['tester'],
    ask: 'Behind the patch panel are 60 gray cables without labels. Which one comes from the wall jack in room 12?',
    ends: [['The third from the left.', 'A tone on one of the cables', 'Only the cable that comes from this jack carries the tone.'],
      ['None of them. The cable of the jack had been cut years ago.', 'No tone on any cable', 'The tone went into a wire that ended somewhere in the wall.']],
    no: ['A map of eight wires, pin by pin', 'Red light at the end of one cable'] },
  hundred: { tool: 'tester', at: 'the link at 100 Mbps',
    ask: 'The link between a PC and the switch runs at 100 Mbps. Both support 1 Gbps. Do all eight wires of the cable reach the other end?',
    ends: [['No. The wire on pin 7 was broken.', 'Every pin has continuity, except 7', '1 Gbps needs all four pairs. 100 Mbps gets by with two, so the link came up, but slowly.'],
      ['Yes. The PC had been set to 100 Mbps by hand.', 'Every pin has continuity, all in the right order', 'The cable was good. So the search continued at both ends.'],
      ['Yes, but the wires on pins 4 and 5 touched each other.', 'Pins 4 and 5 are connected to each other', 'A short: this pair is lost, and 1 Gbps needs all four.']],
    no: ['A tone on one of the cables'] },
  between: { tool: 'tap', at: 'the link between two routers', also: ['analyzer', 'tcpdump'],
    ask: 'Two routers are directly connected, with no switch in between. What do you insert into this link to get a copy of all their traffic?',
    ends: [['The left router had ended every connection. The copy showed what each of them had sent before.', 'Every frame, in both directions', 'It hands out a copy of everything that passes, one way and the other.']],
    no: ['Only the broadcasts of both routers', 'Only how many bytes passed each minute', 'Only the frames for your laptop'] },
  reading: { tool: 'wifi', at: 'the Wi-Fi in the reading room', also: ['analyzer'],
    ask: 'In the reading room the Wi-Fi is slow at all hours. Which networks share its channel there?',
    ends: [['The café next door used the same channel, and its signal was strong.', 'Another network on the channel, −48 dBm', '−48 dBm is strong. The closer to zero, the stronger the signal.'],
      ['None. The access point was too far away.', 'Only your own network, −84 dBm', 'Nobody else was on the channel, but −84 dBm is weak.']],
    no: ['Another network on the channel, −94 dBm', 'A download of 6 Mbps'] },
  fiber: { tool: 'vfl', at: 'the fiber without light',
    ask: 'No light comes out of a fiber patch cable between two racks. At which point is it damaged?',
    ends: [['A cable tie had crushed it in the middle.', 'Red light at the cable tie', 'The light leaves the glass where it is damaged, and you see it through the jacket.'],
      ['At no point. The transceiver in the switch was faulty.', 'Red light only at the far end', 'The light came through. So the cable was good.']],
    no: ['A tone at the cable tie', 'Every pin has continuity, except 7'] },
};
const group = k => TOOLS[k][0], clash = (x, y) => x.tool === y.tool || !!x.also?.includes(y.tool) || !!y.also?.includes(x.tool);
function closed(rng) {
  let got, quota, used, pool;
  do { // six tickets with six different tools, none that would do for two of them, and six more that would do for none
    const [pc, dev, hand] = (quota = rng.pick([[3, 2, 1], [2, 2, 2], [2, 3, 1]])), want = { pc, dev, hand };
    got = [];
    for (const id of rng.shuffle(Object.keys(JOBS))) { const j = JOBS[id]; if (want[group(j.tool)] > 0 && !got.some(k => clash(JOBS[k], j))) { want[group(j.tool)]--; got.push(id); } }
    used = got.map(id => JOBS[id].tool);
    pool = rng.shuffle(Object.keys(TOOLS).filter(k => !used.includes(k) && !got.some(id => JOBS[id].also?.includes(k))));
  } while (got.length < 6 || pool.length < 6);
  const room = { pc: 5 - quota[0], dev: 4 - quota[1], hand: 3 - quota[2] }, more = pool.filter(k => room[group(k)]-- > 0);
  const tools = [...used, ...more, ...pool.filter(k => !more.includes(k))].slice(0, 12);
  return { place: rng.pick(PLACES), exam: rng.chance(0.5), tools: Object.keys(TOOLS).filter(k => tools.includes(k)),
    list: rng.shuffle(got).map(id => { const j = JOBS[id]; return { id, end: rng.int(0, j.ends.length - 1), sees: rng.shuffle([...j.ends.map(e => e[1]), ...j.no]) }; }) };
}
const called = (d, k) => (d.exam && TOOLS[k][2]) || TOOLS[k][1];
const twice = (d, k) => (!TOOLS[k][2] ? '' : d.exam ? ` On the device you type \`${TOOLS[k][1]}\`.` : ` The exam writes \`${TOOLS[k][2]}\`.`);

// ------------------------------------------------------------------ read-output
const WIN = 'C:\\Users\\operator>', ROOT = 'root@web-srv:~# ';
const PAGES = [['the tram depot', 'depot.example', 'plan'], ['the city library', 'library.example', 'catalog'], ['the harbor office', 'harbor.example', 'berths'], ['the waterworks', 'water.example', 'meters'], ['the museum', 'museum.example', 'tickets']];
const NAME = { right: 'The address of the server', other: 'An address that the server does not have', unknown: 'Nothing: the DNS server knows no such name', silent: 'Nothing: no DNS server responds' };
const FAR = { none: 'They do not even reach R1', r1: 'To R1, and from there the wrong way', r2: 'To R2, and no farther', all: 'To the server' };
const DOOR = { yes: 'A yes: a service accepts the connection', no: 'A no: the server refuses the connection', nothing: 'Nothing' };
/** The faults: does it hit all or only PC-A, then the three answers on the way to the cause, and the cause. */
const READ = {
  record: ['all', 'other', 'all', 'yes', 'The DNS record is incorrect or missing'], resolver: ['one', 'silent', 'all', 'yes', 'PC-A queries the wrong DNS server'],
  gate: ['one', 'silent', 'none', 'nothing', 'PC-A has an incorrect default gateway'], double: ['one', 'silent', 'none', 'nothing', 'Another device uses the IP address of R1'],
  route: ['all', 'right', 'r1', 'nothing', 'R1 has no route to the data center'], local: ['all', 'right', 'all', 'no', 'The service accepts only local connections'],
  stopped: ['all', 'right', 'all', 'no', 'The service is not running'], own: ['all', 'right', 'all', 'nothing', 'The firewall of the server drops the packets'],
  way: ['all', 'right', 'all', 'nothing', 'An access list in the path drops the packets'],
};
const VALUED = ['gate', 'resolver', 'record', 'route', 'double']; // repairs with a value that can be wrong
const at = d => ({ me: `10.${d.s}.${d.a}.${d.pc}`, r1: `10.${d.s}.${d.a}.1`, r1b: `10.${d.s}.${d.b}.1`, printer: `10.${d.s}.${d.a}.20`, dns: `10.${d.s}.${d.b}.53`, app: `10.${d.t}.${d.c}.${d.n}`, net: `10.${d.t}.${d.c}.0/24`, own: `172.16.${d.s}.1`, r2: `172.16.${d.s}.2`, isp: '203.0.113.1' });
function printouts(rng) {
  const two = () => { for (;;) { const n = rng.int(21, 98); if (n % 10 && n % 11) return n; } };
  const kind = rng.pick(Object.keys(READ)), [a, b] = rng.some([10, 20, 30, 40, 50, 60, 70, 80], 2), s = two();
  let t; do t = two(); while ([s, swap(s)].includes(t));
  const d = { kind, page: rng.pick(PAGES), a, b, s, t, c: rng.int(2, 9), n: rng.pick([25, 26, 34, 35, 45]), pc: rng.int(31, 89), ms: rng.int(2, 9) };
  const [pc, printer, other, next, dns, spare] = rng.some([3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 18], 6);
  d.ports = { r1: rng.pick([1, 2, 12, 23, 24]), pc, printer, other, next, dns, spare };
  d.macs = Object.fromEntries(Object.keys(d.ports).map(k => [k, `02421a${hex(rng, 3)}`]));
  d.mac = `02421a${hex(rng, 3)}`; // the server
  d.how = { record: rng.pick(['old', 'typo', 'gone']), route: rng.pick(['missing', 'typo', 'swapped']) }[kind] || '';
  const A = at(d);
  d.bad = { gate: `10.${s}.${a}.${rng.pick([254, 100, 11, 2])}`, resolver: `10.${s}.${b}.${rng.pick([35, 5, 54])}`, record: d.how === 'typo' ? `10.${t}.${d.c}.${swap(d.n)}` : `10.${s}.${b}.30`, route: d.how === 'typo' ? `10.${t}.${d.c + 1}.0/24` : `10.${swap(t)}.${d.c}.0/24` }[kind] || '';
  d.near = rng.shuffle([...(VALUED.includes(kind) ? [kind] : []), ...rng.shuffle(VALUED.filter(k => k !== kind))].slice(0, 2)).map(k => [k, rng.chance(0.5)]);
  [d.port, d.who] = rng.some(['printer', 'pc', 'r1'], 2);
  return { ...d, url: `${d.page[2]}.${d.page[1]}`, A };
}
/** The repairs to choose from, device by device. Two of them come twice: once with a wrong value. */
function repairs(d) {
  const { A } = d, wrong = { gate: A.r1b, resolver: A.r1, record: A.r2, route: A.own, double: `Gi0/${d.ports.r1}` }, right = { gate: A.r1, resolver: A.dns, record: A.app, route: A.r2, double: `Gi0/${d.ports.other}` };
  const say = { gate: v => `PC-A: set the default gateway to ${v}`, resolver: v => `PC-A: set the DNS server to ${v}`, record: v => `DNS server: set the A record to ${v}`, route: v => `R1: add a route to ${A.net} via ${v}`, double: v => `SW1: unplug the device on ${v}`,
    local: () => 'Server: let the service listen on all addresses', stopped: () => 'Server: start the service', own: () => 'Server: permit TCP 443 in its firewall', way: () => 'R1 or R2: permit TCP 443 to the server' };
  const list = Object.keys(say).flatMap(k => { const n = d.near.find(x => x[0] === k), two = [say[k](right[k]), ...(n ? [say[k](wrong[k])] : [])]; return n?.[1] ? two.reverse() : two; });
  return { list, right: say[d.kind](right[d.kind]) };
}
const hop = (n, ms, ip) => `${String(n).padStart(3)}${`${(ms < 1 ? '<1' : String(ms)).padStart(6)} ms`.repeat(3)}  ${ip}`, star = n => `${String(n).padStart(3)}     *        *        *     Request timed out.`;
/** What each command prints. The forms are those of the game's consoles; Nmap and tcpdump, which it does not have, follow the real ones. */
const PRINT = {
  ipconfig: (d, A) => `${WIN}ipconfig /all\n\n   Physical Address. . . . . . . . . : ${dash(d.macs.pc).toUpperCase()}\n   IPv4 Address. . . . . . . . . . . : ${A.me}(Preferred)\n   Subnet Mask . . . . . . . . . . . : 255.255.255.0\n   Default Gateway . . . . . . . . . : ${d.kind === 'gate' ? d.bad : A.r1}\n   DNS Servers . . . . . . . . . . . : ${d.kind === 'resolver' ? d.bad : A.dns}`,
  arp: (d, A) => { const row = (ip, m, type) => `  ${ip.padEnd(22)}${dash(m)}     ${type}`; return [`${WIN}arp -a`, '', `Interface: ${A.me} --- 0x7`, '  Internet Address      Physical Address      Type', ...(d.kind === 'gate' ? [] : [row(A.r1, d.kind === 'double' ? d.macs.other : d.macs.r1, 'dynamic')]), row(A.printer, d.macs.printer, 'dynamic'), row(`10.${d.s}.${d.a}.255`, 'ffffffffffff', 'static')].join('\n'); },
  nslookup: (d, A) => {
    const quiet = READ[d.kind][1] === 'silent', late = 'DNS request timed out.\n    timeout was 2 seconds.', head = `Server:  UnKnown\nAddress:  ${d.kind === 'resolver' ? d.bad : A.dns}`;
    return `${WIN}nslookup ${d.url}\n${quiet ? `${late}\n${head}\n\n${late}\n${late}\n*** Request to UnKnown timed-out` : `${head}\n\n${d.how === 'gone' ? `*** UnKnown can't find ${d.url}: Non-existent domain` : `Name:    ${d.url}\nAddress:  ${d.kind === 'record' ? d.bad : A.app}`}`}`;
  },
  tracert: (d, A) => `${WIN}tracert ${A.app}\n\nTracing route to ${A.app} over a maximum of 30 hops\n\n${(d.kind === 'gate' ? [`  1  ${A.me}  reports: Destination host unreachable.`] : d.kind === 'double' ? [1, 2, 3].map(star) : d.kind === 'route' ? [hop(1, 0, A.r1), hop(2, d.ms, A.isp), star(3), star(4)] : [hop(1, 0, A.r1), hop(2, d.ms, A.r2), hop(3, d.ms + 1, A.app)]).join('\n')}${['double', 'route'].includes(d.kind) ? '' : '\n\nTrace complete.'}`,
  nmap: (d, A) => { const st = { yes: 'open', no: 'closed', nothing: 'filtered' }[READ[d.kind][3]]; return `${WIN}nmap -Pn -sT -p 443 ${A.app}\n\nPORT    ${'STATE'.padEnd(st.length + 1).padEnd(6)}SERVICE\n443/tcp ${st.padEnd(5)} https`; },
  addr: (d, A) => `${ROOT}ip addr show eth0\n2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP …\n    link/ether ${colon(d.mac)} brd ff:ff:ff:ff:ff:ff\n    inet ${A.app}/24 brd 10.${d.t}.${d.c}.255 scope global eth0`,
  ss: d => { const row = x => `LISTEN 0      4096   ${x.padStart(18)}         0.0.0.0:*`; return [`${ROOT}ss -tln`, 'State  Recv-Q Send-Q Local Address:Port Peer Address:Port Process', ...(d.kind === 'stopped' ? [] : [row(d.kind === 'local' ? '127.0.0.1:443' : '0.0.0.0:443')]), row('127.0.0.1:25'), row('0.0.0.0:22')].join('\n'); },
  tcpdump: (d, A) => {
    const syn = at => `${at} IP ${A.me}.52114 > ${A.app}.443: Flags [S], seq 2913371245 …`, cmd = `${ROOT}tcpdump -ni eth0 host ${A.me} and port 443\n`;
    return cmd + (d.kind === 'own' ? ['02:17:03.118204', '02:17:04.121877', '02:17:06.137301'].map(syn).join('\n') : READ[d.kind][3] === 'no' ? `${syn('02:17:03.118204')}\n02:17:03.118236 IP ${A.app}.443 > ${A.me}.52114: Flags [R.], seq 0, ack 2913371246 …` : '^C\n0 packets captured\n0 packets received by filter\n0 packets dropped by kernel');
  },
  iface: (d, A) => `R1#show interfaces Gi0/1.${d.a}\nGigabitEthernet0/1.${d.a} is up, line protocol is up\n  Hardware is Gigabit Ethernet, address is ${cisco(d.macs.r1)} (bia ${cisco(d.macs.r1)})\n  Internet address is ${A.r1}/24`,
  routes: (d, A) => {
    const typed = d.kind !== 'route' ? A.net : d.how === 'missing' ? '' : d.bad, order = l => l.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)\/(\d+)/).slice(1).reduce((n, x) => n * 256 + Number(x), 0);
    return ['R1#show ip route | begin Gateway', `Gateway of last resort is ${A.isp} to network 0.0.0.0`, '', `S*    0.0.0.0/0 [1/0] via ${A.isp}`, `      10.0.0.0/8 is variably subnetted, ${typed ? 5 : 4} subnets, 2 masks`,
      ...[...[[d.a, A.r1], [d.b, A.r1b]].flatMap(([v, ip]) => [`C        10.${d.s}.${v}.0/24 is directly connected, GigabitEthernet0/1.${v}`, `L        ${ip}/32 is directly connected, GigabitEthernet0/1.${v}`]), ...(typed ? [`S        ${typed} [1/0] via ${A.r2}`] : [])].sort((x, y) => order(x) - order(y)),
      '      172.16.0.0/16 is variably subnetted, 2 subnets, 2 masks', `C        172.16.${d.s}.0/30 is directly connected, GigabitEthernet0/2`, `L        ${A.own}/32 is directly connected, GigabitEthernet0/2`,
      '      203.0.113.0/24 is variably subnetted, 2 subnets, 2 masks', 'C        203.0.113.0/30 is directly connected, GigabitEthernet0/0', 'L        203.0.113.2/32 is directly connected, GigabitEthernet0/0'].join('\n');
  },
  mac: d => { const rows = [...['r1', 'pc', 'printer', 'other', 'next'].map(k => [d.a, k]), ...['r1', 'dns', 'spare'].map(k => [d.b, k])].sort((x, y) => x[0] - y[0] || d.ports[x[1]] - d.ports[y[1]]); return `SW1#show mac address-table\n          Mac Address Table\n-------------------------------------------\n\nVlan    Mac Address       Type        Ports\n----    -----------       --------    -----\n${rows.map(([v, k]) => `${String(v).padStart(4)}    ${cisco(d.macs[k])}    DYNAMIC     Gi0/${d.ports[k]}`).join('\n')}\nTotal Mac Addresses for this criterion: ${rows.length}`; },
};
const print = (d, k, note) => ({ term: PRINT[k](d, d.A), ...(note ? { note } : {}) });
const WHO = { printer: 'the printer', pc: 'PC-A', r1: 'R1' };
/** Where the MAC address of a device stands, and how the switch writes it. */
const spelled = (d, k) => ({ printer: `\`arp -a\` lists ${d.A.printer} with the MAC address ${dash(d.macs.printer)}.`, pc: `\`ipconfig /all\` names the MAC address of PC-A, ${dash(d.macs.pc).toUpperCase()}.`, r1: `\`show interfaces\` names the MAC address of R1, ${cisco(d.macs.r1)}.` })[k] + ` The switch ${k === 'r1' ? '' : `writes it as ${cisco(d.macs[k])} and `}learned it on Gi0/${d.ports[k]}.`;
const REASON = { // cause and repair
  record: (d, A) => [d.how === 'gone' ? 'By its IP address the server is reachable, and the service works. Only the name is missing on the DNS server.' : `By its IP address the server is reachable, and the service works. Only the name resolves to ${d.bad} instead of ${A.app}.`, `The record has to contain the address that the server really has. \`ip addr\` shows it: ${A.app}.`],
  resolver: (d, A) => [`By IP address everything works. But \`ipconfig\` names ${d.bad} as the DNS server, and nobody responds there. The correct one is ${A.dns}.`, `The DNS server is ${A.dns}. R1 is a router and does not respond to DNS queries.`],
  gate: (d, A) => [`\`ipconfig\` names ${d.bad} as the gateway. \`show interfaces\` says that R1 has ${A.r1} in this network.`, `The gateway has to be the address of R1 in the network of PC-A. ${A.r1b} belongs to the other VLAN.`],
  double: (d, A) => [`\`arp -a\` lists ${A.r1} with the MAC address ${dash(d.macs.other)}. R1 itself has ${cisco(d.macs.r1)}. So another device replies for R1.`, `\`show mac address-table\` lists ${cisco(d.macs.other)} on Gi0/${d.ports.other}. On Gi0/${d.ports.r1} is R1 itself.`],
  route: (d, A) => [`The server is in ${A.net}. \`show ip route\` ${d.how === 'missing' ? 'has no route to it' : `has a route to ${d.bad} instead`}, so R1 forwards the packets to the ISP.`, `The next hop to the data center is R2, ${A.r2}. ${A.own} is R1 itself.${d.how === 'missing' ? '' : ' Remove the incorrect route with `no ip route`.'}`],
  local: () => ['`ss` shows 127.0.0.1:443. The service runs, but it accepts connections only from the server itself. All others get a reset.', 'In its configuration, the service needs 0.0.0.0 instead of 127.0.0.1. Then it listens on every address of the server.'],
  stopped: () => ['`ss` shows ports 25 and 22, but no line with 443. Nothing listens there, so the server refuses the connection.', 'Once the service runs, `ss` shows a line with port 443, and Nmap says open.'],
  own: () => ['`tcpdump` shows the SYN of PC-A three times, and no reply. The service listens on 0.0.0.0:443. So the server itself drops the packets.', 'The packets arrive at the server, so no router is to blame. The firewall of the server needs a rule for TCP 443.'],
  way: () => ['`tcpdump` on the server sees nothing, although tracert gets there. So something along the path permits a ping and blocks TCP 443.', 'Nothing arrives at the server, so its own firewall is not to blame. The access list is on one of the two routers.'],
};
function pathWhy(d, A) {
  const [, name, far, door] = READ[d.kind];
  return {
    name: d.how === 'gone' ? '"Non-existent domain": the DNS server responded, and it knows no such name.' : name === 'right' ? `\`nslookup\` returns ${A.app}. The server has this address, as \`ip addr\` shows.` : name === 'other' ? `\`nslookup\` returns ${d.bad}. The server has ${A.app}, as \`ip addr\` shows.` : d.kind === 'resolver' ? `PC-A queries ${d.bad}, and nothing comes back.` : `The DNS server, ${A.dns}, is in another network. PC-A does not get out of its own, so no response comes back.`,
    far: { all: `The last hop is ${A.app}, and that is the server.`, r1: `Hop 1 is R1, hop 2 the router of the ISP, ${A.isp}. \`show ip route\` has no route to ${A.net}, so R1 uses the default route.`, none: d.kind === 'gate' ? `PC-A itself speaks in line 1: nobody replies for its gateway, ${d.bad}.` : `Not even hop 1 responds. R1 would show up there as ${A.r1}.` }[far],
    door: { yes: 'Nmap says open. By its IP address, the service is reachable.', no: 'Nmap says closed. The server replied with a reset.', nothing: far === 'all' ? 'Nmap says filtered: no reply came back, although the server is reachable.' : 'Nmap says filtered: no reply came back. The SYN did not even get to the server.' }[door],
  };
}

// ------------------------------------------------------------------ find-the-port
const SWITCHES = ['SW1', 'SW2', 'SW3'];
const PORT = n => ({ test: s => { const m = /^(?:gi(?:g(?:abit ?ethernet)?)?|ge?|port|interface)? ?(?:0\/)?(\d{1,2})$/.exec(s); return !!m && Number(m[1]) === n; }, show: `Gi0/${n}` });
const VLAN = v => ({ test: s => /^(?:vlan ?)?(\d+)$/.exec(s)?.[1] === String(v), show: String(v) });
const NOBODY = 'No device responds at this address';
function house(rng) {
  const [x, y, z] = rng.shuffle(SWITCHES), chain = rng.chance(0.5), s = rng.int(20, 220), free = Object.fromEntries(SWITCHES.map(n => [n, { up: rng.shuffle([1, 2, 12, 23, 24]), low: rng.shuffle([3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]) }]));
  const ids = rng.some([10, 20, 30, 40, 50, 60, 70, 80, 110, 120, 130, 140], 2), octets = rng.some([4, 8, 12, 16, 24, 32, 36, 48], 2), vlans = ids.map((id, i) => ({ id, o: octets[i] })).sort((p, q) => p.id - q.id);
  const joints = [['R1', x], [x, y], [chain ? y : x, z]].map(([p, q]) => [p, p === 'R1' ? 1 : free[p].up.pop(), q, free[q].up.pop()]), last = rng.shuffle(Array.from({ length: 220 }, (_, i) => i + 20));
  const hosts = SWITCHES.flatMap(sw => [0, 1, 2].map(() => { const v = rng.pick(vlans); return { sw, port: free[sw].low.pop(), vlan: v.id, ip: `10.${s}.${v.o}.${last.pop()}`, mac: `02421a${hex(rng, 3)}` }; }));
  const on = list => rng.pick(hosts.map((h, i) => i).filter(i => list.includes(hosts[i].sw))), A = on([z]), B = on([rng.pick([x, y])]);
  const C = rng.pick(hosts.map((h, i) => i).filter(i => i !== A && i !== B)), gone = `10.${s}.${rng.pick(vlans).o}.${last.pop()}`, [sw, port, to] = rng.pick(joints.flatMap(([p, i, q, k]) => [...(p === 'R1' ? [] : [[p, i, q]]), [q, k, p]]));
  return { place: rng.pick(PLACES), s, vlans, joints, hosts, find: rng.shuffle([A, B]), C, gone, ghost: rng.chance(0.5) ? `02421a${hex(rng, 3)}` : '', shy: rng.chance(0.6) ? B : -1, link: { sw, port, to }, ages: hosts.map(() => rng.int(1, 58)), rate: [rng.int(180, 240), rng.int(120, 170), rng.int(60, 99)] };
}
const router = (d, vlan) => `Gi0/1.${vlan}`;
/** The first switch behind R1, and the way of a host's frames from there: [switch, port] pairs down to its own port. */
function trail(d, h) {
  const from = d.joints[0][2], way = [];
  for (let sw = h.sw, port = h.port; ;) { way.unshift([sw, port]); if (sw === from) return way; const j = d.joints.slice(1).find(k => k[2] === sw); [sw, port] = [j[0], j[1]]; }
}
const search = (d, h) => trail(d, h).map(([sw, port], i, all) => (i < all.length - 1 ? `${sw} has it on Gi0/${port}, and there \`show cdp neighbors\` names ${all[i + 1][0]}.` : `${all.length > 1 ? 'There it is' : `${sw} has it`} on Gi0/${port}.`)).join(' ');

export default [
  {
    id: 'tool-pick', title: 'Six tickets without their tools', on: Object.keys(TOOLS), minutes: 8, exam: true,
    make: closed,
    brief: d => [`Six tickets from ${d.place} are closed. Each one says what somebody wanted to know, and how it turned out. Two entries are missing: which tool gave the answer, and what it showed.`, 'Fill them in. Choose the tool that answers exactly this question. Then choose what it must have shown, if this outcome is true.'],
    shows: d => d.list.map((t, i) => ({ title: `Ticket ${i + 1}: ${JOBS[t.id].at}`, body: [JOBS[t.id].ask, `**Outcome:** ${JOBS[t.id].ends[t.end][0]}`] })),
    form: d => d.list.flatMap((t, i) => [{ key: `tool${i + 1}`, label: `Ticket ${i + 1}, ${JOBS[t.id].at}: the tool`, pick: d.tools.map(k => called(d, k)) }, { key: `see${i + 1}`, label: `Ticket ${i + 1}, ${JOBS[t.id].at}: what it showed`, pick: t.sees }]),
    key: d => Object.fromEntries(d.list.flatMap((t, i) => [[`tool${i + 1}`, called(d, JOBS[t.id].tool)], [`see${i + 1}`, JOBS[t.id].ends[t.end][1]]])),
    why: d => Object.fromEntries(d.list.flatMap((t, i) => { const k = JOBS[t.id].tool; return [[`tool${i + 1}`, TOOLS[k][3] + twice(d, k)], [`see${i + 1}`, JOBS[t.id].ends[t.end][2]]]; })),
  },

  {
    id: 'read-output', title: 'Eleven printouts, one fault', on: ['ipcfg', 'arp', 'nslookup', 'trace', 'nmap', 'netstat', 'tcpdump', 'shint', 'shroute', 'shmac'], minutes: 12, exam: true,
    make: printouts,
    brief: d => [READ[d.kind][0] === 'all' ? `On Sunday the page https://${d.url} moved to a new server in the data center. Since then, nobody in ${d.page[0]} has been able to open it.` : `In ${d.page[0]}, the page https://${d.url} has not opened on PC-A since this morning. At the next desk it opens.`,
      'A colleague has printed everything and gone home. There is one fault. Go from question to question: What does the name resolve to? How far do the packets get? Does the service respond? Then name the cause and the fix.'],
    shows: d => [
      { title: 'What is known', body: [{ ul: [`The page runs on a Linux server in the data center, on port 443.`, `R1 is the router here, R2 the router of the data center. They are directly connected: R1 is ${d.A.own}, R2 is ${d.A.r2}.`, `The DNS server is ${d.A.dns}, the printer in the network of PC-A is ${d.A.printer}. The router of the ISP is ${d.A.isp}.`, '`tracert` and `nmap` were given the address of the server, not its name.'] }] },
      { title: 'PC-A, a Windows PC', body: [print(d, 'ipconfig', 'Shortened.'), print(d, 'arp', 'Shortened.'), print(d, 'nslookup'), print(d, 'tracert', ['double', 'route'].includes(d.kind) ? 'Cut off. The asterisks continue to hop 30.' : ''), print(d, 'nmap', 'Shortened. `-Pn`: without a ping first. `-sT`: open a full connection, as a browser does.')] },
      { title: 'The server', body: [print(d, 'addr', 'Shortened.'), print(d, 'ss', '`ss -tln` is the newer form of `netstat -tln`: the TCP ports on which a service listens.'), print(d, 'tcpdump', 'Shortened. Captured while somebody at PC-A tried to open the page. tcpdump sees what arrives before the firewall of the server does.')] },
      { title: 'R1', body: [print(d, 'iface', 'Shortened.'), print(d, 'routes')] },
      { title: 'SW1, the switch here', body: [print(d, 'mac')] },
    ],
    form: d => [
      { key: 'name', label: `What does the name ${d.url} resolve to on PC-A?`, pick: Object.values(NAME) },
      { key: 'far', label: 'How far do the packets of tracert get from PC-A?', pick: Object.values(FAR) },
      { key: 'door', label: 'What does PC-A get back from port 443 of the server?', pick: Object.values(DOOR) },
      { key: 'cause', label: 'So what is wrong?', pick: Object.values(READ).map(r => r[4]) },
      { key: 'fix', label: 'And what fixes it?', pick: repairs(d).list },
      'Two more questions, for the network map:',
      { key: 'port', label: `On which port of SW1 is ${WHO[d.port]}${d.port === 'printer' ? `, ${d.A.printer}` : ''}?`, pick: Object.values(d.ports).sort((x, y) => x - y).map(p => `Gi0/${p}`) },
      { key: 'who', label: `Which device is on Gi0/${d.ports[d.who]} of SW1?`, pick: ['R1', 'PC-A', 'the printer', 'the DNS server', 'the web server'] },
    ],
    key: d => { const [, name, far, door, cause] = READ[d.kind]; return { name: d.how === 'gone' ? NAME.unknown : NAME[name], far: FAR[far], door: DOOR[door], cause, fix: repairs(d).right, port: `Gi0/${d.ports[d.port]}`, who: WHO[d.who] }; },
    why: d => { const [cause, fix] = REASON[d.kind](d, d.A); return { ...pathWhy(d, d.A), cause, fix, port: spelled(d, d.port), who: spelled(d, d.who) }; },
  },

  {
    id: 'find-the-port', title: 'Which cable do you unplug?', on: ['sharp', 'shmac', 'lldp', 'ping', 'shvlan'], minutes: 10, exam: true, console: ['R1', ...SWITCHES],
    make: house,
    brief: d => [`Three devices in ${d.place} are flooding the DNS server with queries. The monitoring system knows their IP addresses and nothing else, and nobody has documented which cable goes where.`, 'Find out where they are connected. R1 is the router. SW1, SW2 and SW3 are the switches, and how these are linked is for you to work out. Look, but change nothing. If R1 has no entry for an address, ping it from there first.'],
    shows: d => ({ title: 'Monitoring, 02:10', body: [{ table: { cols: ['Address', 'DNS queries in the last hour', 'Last seen'], rows: [...d.find.map((i, n) => [d.hosts[i].ip, `${d.rate[n]},000`, 'now']), [d.gone, `${d.rate[2]},000`, '01:22']], mono: [0] } }] }),
    form: d => [
      'The first two are still active. Where is each of them connected?',
      { grid: { cols: ['Address', 'Switch', 'Port', 'VLAN'], rows: d.find.map((i, n) => [d.hosts[i].ip, { key: `sw${n + 1}`, pick: SWITCHES }, { key: `port${n + 1}`, type: 'text', hint: 'like Gi0/7' }, { key: `vlan${n + 1}`, type: 'number', hint: 'number' }]) } },
      { key: 'gone', label: `And the third one, ${d.gone}?`, pick: [...SWITCHES.map(s => `It is connected to ${s}`), NOBODY] },
      { key: 'rev', label: `A colleague at ${d.hosts[d.C].sw} wants to unplug the cable on Gi0/${d.hosts[d.C].port}. Which IP address does the device there have?`, type: 'text', hint: 'an IP address' },
      { key: 'link', label: `Where does the cable on Gi0/${d.link.port} of ${d.link.sw} lead?`, pick: ['R1', ...SWITCHES].filter(s => s !== d.link.sw).map(s => `To ${s}`) },
    ],
    key: d => ({ ...Object.fromEntries(d.find.flatMap((i, n) => { const h = d.hosts[i]; return [[`sw${n + 1}`, h.sw], [`port${n + 1}`, PORT(h.port)], [`vlan${n + 1}`, VLAN(h.vlan)]]; })), gone: NOBODY, rev: d.hosts[d.C].ip, link: `To ${d.link.to}` }),
    why: d => {
      const C = d.hosts[d.C];
      return {
        ...Object.fromEntries(d.find.flatMap((i, n) => { const h = d.hosts[i]; return [[`sw${n + 1}`, `R1: ${i === d.shy ? 'after a ping, ' : ''}\`show arp\` lists ${h.ip} with the MAC address ${cisco(h.mac)}. ${search(d, h)}`], [`port${n + 1}`, `\`show mac address-table address ${cisco(h.mac)}\` on ${h.sw} names Gi0/${h.port}. That is not a trunk, so the device itself is there.`], [`vlan${n + 1}`, `The first column of the same line: VLAN ${h.vlan}. The ${h.ip.split('.')[2]} in the IP address is not its number.`]]; })),
        gone: `A ping from R1 gets no reply, and then \`show arp\` says Incomplete. ${d.ghost ? 'The MAC address that was there before was left over, and no switch has it in its table anymore.' : 'So no device has this address anymore.'}`,
        rev: `${C.sw}: \`show mac address-table interface Gi0/${C.port}\` names ${cisco(C.mac)}. R1: \`show arp | include ${cisco(C.mac)}\` gives the address.`,
        link: `${d.link.sw}: \`show cdp neighbors\` names ${d.link.to} in the line of Gi0/${d.link.port}. The local port is in the second column.`,
      };
    },
    net: d => {
      const vlans = Object.fromEntries(d.vlans.map(v => [v.id, `NET-${v.o}`])), ports = Object.fromEntries(SWITCHES.map(s => [s, {}]));
      for (const [p, i, q, k] of d.joints) { if (p !== 'R1') ports[p][`Gi0/${i}`] = { trunk: 'all' }; ports[q][`Gi0/${k}`] = { trunk: 'all' }; }
      for (const h of d.hosts) ports[h.sw][`Gi0/${h.port}`] = { access: h.vlan };
      const e = lab({
        R1: { router: { 'Gi0/0': '203.0.113.2/30', ...Object.fromEntries(d.vlans.map(v => [router(d, v.id), { vlan: v.id, ip: `10.${d.s}.${v.o}.1/24` }])) }, routes: [['0.0.0.0/0', '203.0.113.1']] },
        ...Object.fromEntries(SWITCHES.map(s => [s, { switch: ports[s], vlans, ports: 24 }])),
        ...Object.fromEntries(d.hosts.map((h, i) => [`H${i + 1}`, { pc: 'linux', ip: `${h.ip}/24`, gw: `${h.ip.replace(/\d+$/, '')}1`, mac: h.mac }])),
      }, [...d.joints.map(([p, i, q, k]) => `${p} Gi0/${i} - ${q} Gi0/${k}`), ...d.hosts.map((h, i) => `H${i + 1} - ${h.sw} Gi0/${h.port}`)]);
      // R1 has talked to most of them before
      const knows = (ip, mac, vlan, minutes) => { const iface = router(d, vlan); (e.s.devices.R1.neigh ||= {})[`${iface}|${parseIp(ip)}`] = { iface, ip: parseIp(ip), mac, state: 'REACHABLE', t: e.s.t - 60 * minutes }; };
      d.hosts.forEach((h, i) => { if (i !== d.shy) knows(h.ip, h.mac, h.vlan, d.ages[i]); });
      if (d.ghost) knows(d.gone, d.ghost, d.vlans.find(v => d.gone.startsWith(`10.${d.s}.${v.o}.`)).id, 100 + d.ages[0]);
      return e;
    },
    solve: () => [], // the answers go into the form
  },
];
