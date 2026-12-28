// The instrument switches between local records. Terminal excerpts belong
// to this fictional site. The forms only change the simulated installation.
import { walk, note } from './signals.js';
import { check, number, pick, toggle, address, records, table } from './instruments.js';

function findPort(n) {
  const base = '10.' + (110 + n) + '.12.', serial = n + 12, tag = 130 + n;
  const workstation = serial + 4, mac = '0211.22aa.' + workstation + 'ab';
  const rack = n % 2 ? 'Cabinet B' : 'Cabinet A';
  const ports = [2, 3, 4, 5];
  const jack = ports[(n + 1) % 4];
  const alternate = ports[(n + 3) % 4];
  const labels = ports.map(i => 'Gi0/' + i);
  const path = (dev, cVoice) => {
    const active = dev === rack;
    return [dev, 'show mac address-table   (VLAN 12)',
      '  12  ' + mac + '  DYNAMIC  Gi0/' + (active ? jack : 24),
      '  12  0211.22aa.9900  DYNAMIC  Gi0/' + (active ? 24 : alternate),
      'show lldp neighbors',
      '  Gi0/24  CORE  uplink',
      '  Gi0/' + (active ? jack : alternate) + '   PHONE-' + (active ? serial : serial + 8),
      'show running-config  (desk ports)',
      ...ports.map(p => '  Gi0/' + p + '  data 12   voice ' + (cVoice(dev, p)))];
  };
  return {
    ticket: 'A phone stopped registering after a move. Use the desk PC’s IP to locate the shared edge port, then restore only its voice VLAN. Keep all other assignments.',
    facts: [['Desk PC', base + workstation + ' on data VLAN 12. A phone connects the PC to the switch.'],
      ['Voice', 'PHONE-' + serial + ' belongs on tagged VLAN ' + tag + '. Leave the PC untagged.'],
      ['Trace', 'Read the saved switch views. A MAC learned on Gi0/24 leads back toward the core. Do not reconfigure a trunk.']],
    fields: [pick('closet', 'Switch', ['Cabinet A','Cabinet B'], n % 2 ? 'Cabinet A' : 'Cabinet B', rack),
      pick('port', 'Interface', [...labels, 'Gi0/24'], 'Gi0/24', 'Gi0/' + jack),
      number('voice', 'Voice VLAN', 1, 4094, 12, tag),
      toggle('data', 'Preserve untagged data', false, true)],
    read(c) {
      const right = c.closet === rack && c.port === 'Gi0/' + jack;
      const trunk = c.port === 'Gi0/24';
      const cVoice = (dev,p) => dev === c.closet && 'Gi0/' + p === c.port ? c.voice : dev === rack && p === jack ? 1 : 120;
      const phone = cVoice(rack, jack);
      return {
        get follow() {
          return walk(this.tests,
            ['Locate',
              note('ARP',base+workstation,mac,'IP to hardware address',
                'Read the hardware address for the desk on VLAN 12. The switch forwarding table is indexed by that address and VLAN.'),
              note('Forwarding table',c.closet,'VLAN 12',mac+' · Gi0/'+(c.closet===rack?jack:24),
                'A learned address points toward the sender. An entry on the uplink directs you to another switch. Check the link neighbor before touching a port.'),
              [0,c.port,'PHONE-'+serial,'Match the local port in the forwarding table with the phone’s LLDP record. Both pieces of evidence must point to this edge.']],
            ['Shared socket',
              [1,'PHONE-'+serial,'Voice VLAN '+tag,'The phone uses a separate tagged VLAN. Assigning a tag on an unrelated port leaves this handset on its old network.'],
              [2,'Desk PC','Data VLAN 12','Test ordinary untagged traffic through the phone. Restoring registration must preserve the desk’s network.']]
          );
        },
        diagram: records('Switch trace · snapshot before change and current port plan',
          ['Gateway', 'show arp', 'Internet  ' + base + workstation + '  1  ' + mac + '  Vlan12',
            'Internet  ' + base + '91  2  0211.22aa.9900  Vlan12'], path('Cabinet A', cVoice), path('Cabinet B', cVoice)),
        tests: [
          check('Target port', right, c.closet + ' · ' + c.port + (trunk ? ' · uplink' : ' · edge'),
            'Match IP to MAC in the ARP table. Follow the MAC table past the uplink to an edge port. Cross-check its LLDP phone ID.'),
          check('Handset registration', right && phone === tag, 'Handset VLAN ' + phone,
            'The voice tag identifies a different service on the same physical jack. Check the switch’s current port plan and the phone’s assigned VLAN.'),
          check('Preserve data', right && c.data, !right ? 'Unapproved port targeted' : c.data ? 'PC still on 12' : 'Data VLAN lost',
            'The PC sends untagged traffic through the phone. Retain its existing access VLAN.'),
        ],
      };
    },
  };
}

function reproduce(n) {
  const zone = ['Green','North','East','West'][n % 4];
  const desk = 'D' + (20 + n), good = 'D' + (30 + n), doc = 'P' + (5 + n);
  const jobs = ['Print the wristband','Open a chart','Send an admission'];
  const symptom = jobs[n % 3], shared = jobs[(n + 1) % 3];
  const users = [desk,good,'Remote service desk'];
  return {
    ticket: '“The whole floor is offline.” Reproduce the two reports during a supervised test. Give the local and shared failures separate case records so each can be repaired by the right team.',
    facts: [['Call ' + (58 + n), zone + ' floor · ' + desk + ' reports a problem after the desk moved. ' + good + ' stayed on the same switch.'],
      ['Second report', doc + ' and other desks report a separate problem with “' + shared + '”.'],
      ['Procedure', 'Interview the first caller about their exact action. Check carrier first at the moved desk. Confirm the difference using the same action at the neighbor. Start the shared investigation at the reported application.']],
    fields: [
      pick('ask', 'Interview', users, users[2], desk),
      pick('job', 'Repeat at both desks', jobs, shared, symptom),
      pick('local', 'Moved desk · start at', ['Application','Physical link','Provider'], 'Provider', 'Physical link'),
      pick('group', 'Independent shared test', ['Merge as one outage',...jobs], 'Merge as one outage', shared),
    ],
    read(c) {
      const heard = c.ask === desk;
      const tried = c.job === symptom;
      const split = c.group === shared;
      const state = (name, action) => action === shared ? 'App error' : name === desk && action === symptom ? 'Dock offline' : 'Pass';
      return {
        get follow() {
          return walk(this.tests,
            ['First report',
              [0,c.ask,'Caller','Ask the person who saw the failure to describe the exact action and what changed. “The whole floor” is a hypothesis.'],
              [1,desk,good,'Repeat one action at the moved desk and at a control on the same switch. Keeping the action fixed separates a desk-specific symptom from a wider one.',
                state(desk,c.job)+' · '+state(good,c.job)],
              [2,'Moved dock',c.local,'A dock can lose physical carrier when moved. Verify its lead and link before changing shared equipment.']],
            ['Second report',
              note('Independent control',doc,good,'Reported action · '+shared,
                'A second fault can occur at the same time as a desk move. Test the other reported action independently.'),
              [3,c.group,'Application','A reproducible HTTP 503 from multiple desks is evidence that the service responded but could not serve the request. Keep it separate from a disconnected dock.']]
          );
        },
        diagram: records('Call recorder · controlled reproduction',
          ['Interview', c.ask, heard ? '“We do everything on wireless except this one job at the wired dock.”' : '“I did not see the dock move.”',
            heard ? 'Reported action — ' + symptom : 'Ask the operator who did the work.'],
          ['Compare', c.job, desk + ' · ' + state(desk, c.job), good + ' · ' + state(good, c.job),
            'Dock NIC link · ' + (c.local === 'Physical link' ? 'connector unseated at moved desk' : 'unchecked')],
          ['Second report', c.group, split ? 'Known-good cart · App error\nService log · 503 during maintenance' : 'Reported shared failure unconfirmed']),
        tests: [
          check('First account', heard, heard ? desk + ' · ' + symptom : 'No eyewitness', 'Ask the person who saw the problem. Capture the device, action and change. Deploy the interview selection, then read the transcript.'),
          check('Repeat the symptom', heard && tried, !heard ? 'Action unknown' : c.job + ' · ' + state(desk,c.job) + ' / ' + state(good,c.job),
            'Select the exact action reported in the interview and repeat it on both desks. Holding the test constant isolates the difference.'),
          check('Check the obvious', c.local === 'Physical link', c.local === 'Physical link' ? 'Unseated lead found' : 'Link unchecked', 'A desk just moved. Work upward from power and carrier before changing routes.'),
          check('Separate service case', split, split ? doc + ' · 503 repeated' : 'No independent service case', 'Open a second test for the shared report. An application error seen from a working cart warrants a separate top-down check.'),
        ],
      };
    },
  };
}

function capture(n) {
  const base = '10.' + (60 + n) + '.18.', resolver = base + '53', worker = base + (31 + n);
  const port = 8400 + n, name = 'visit' + n + '.hmn.test';
  return {
    ticket: 'The visit terminal can reach the server by IP but its booking page fails. Restore the resolver and listener. Attach a trace from the passive copy of the client link.',
    facts: [['Published URL', 'https://' + name + ':' + port + '/ · ' + worker],
      ['DNS', 'Use the on-site resolver ' + resolver + '. Reachability by IP and name are separate tests.'],
      ['Monitoring', 'A passive tap feeds the procedure-room link to recorder ' + (n + 1) + '. Use its copy port for both request and response. The storage recorder sees only disks.']],
    fields: [address('dns', 'Client DNS', base + '52', resolver),
      number('port', 'Server TCP listener', 1, 65535, 443, port),
      pick('tap', 'Evidence feed', ['Storage recorder','Unrelated desk','Client tap'], 'Storage recorder', 'Client tap')],
    read(c) {
      const names = c.dns === resolver, service = c.port === port, copied = c.tap === 'Client tap';
      const dns = names ? 'A ' + worker : 'timeout';
      const response = !names ? 'No TCP attempt' : service ? 'HTTPS 200' : 'TCP reset';
      return {
        get follow() {
          return walk(this.tests,
            ['Transaction',
              [0,c.dns,name,'The browser first needs an address for the host. Reaching an IP directly bypasses this dependency.'],
              [1,worker,'TCP '+c.port,'Follow the destination port in the published URL. A TCP reset after a successful lookup belongs to a later stage of the request.']],
            ['Evidence',
              note('Vantage point','Visit terminal',c.tap,copied?'At the affected desk':'Different conversation',
                'Select the isolated test point that actually sees this client. A good result from another system cannot confirm this request.'),
              [2,'Client exchange','Service record','Record the DNS result and the next protocol event. A missing TCP attempt after a DNS timeout differs from a refused connection.']]
          );
        },
        diagram: records('Tool output · abbreviated',
          ['Client', 'ipconfig /all', '  IPv4 address   ' + base + '9', '  DNS server     ' + c.dns,
            'ping ' + worker, '  Reply · ICMP · 2 ms', 'dig ' + name, '  ' + dns],
          ['Server', 'netstat -an', '  TCP  ' + worker + ':' + c.port + '   LISTEN', '  TCP  127.0.0.1:9010   LISTEN'],
          ['Capture', 'tcpdump · ' + c.tap, ...(copied ? ['Client → ' + c.dns + ' UDP 53 query', names ? 'Resolver → client · ' + dns : 'No DNS reply',
            names ? 'Client → ' + worker + ' TCP ' + port + ' SYN' : 'No address',
            names && service ? 'SYN-ACK · TLS handshake · encrypted data' : response] : ['No visit traffic at this point'])]),
        tests: [
          check('Private lookup', names, dns, 'Compare the resolver in ipconfig with the service plan. A successful ICMP echo to the web host says nothing about the resolver.'),
          check('Browser', names && service, response, 'Check the destination port in the URL against the listening socket in netstat. A reset after a SYN can indicate a closed port.'),
          check('Trace attached', copied, copied ? 'Client exchange recorded' : 'Unrelated traffic',
            'Select the passive copy of this client link. The capture shows the packets that actually reached that point.'),
        ],
      };
    },
  };
}

function errors(n) {
  const port = 'Gi0/' + (4 + n);
  const old = 180 + 7 * n, required = n % 2 ? 9000 : 1500;
  const patch = ['Amber lead', 'Blue lead', 'White lead'][n % 3];
  return {
    ticket: 'The bulk export stops under load. Eliminate new Ethernet errors on the access link and deliver the documented packet size. Keep the old counters available for the report.',
    facts: [['Trial', port + ' · 60 seconds under load. Assess increases between snapshots.'],
      ['Cable test', patch + ' has an intermittent termination. The other two leads pass.'],
      ['Peers', 'Both support auto negotiation. The local device was forced to full duplex and its peer fell back to half.'],
      ['Path', 'Contract requires exactly ' + required + ' bytes of IP MTU from end to end. Both endpoints accept this size.']],
    fields: [pick('wire', 'Replace', ['None','Blue lead','Amber lead','White lead'], 'None', patch),
      pick('speed', 'Negotiation', ['Force one end','Auto on both'], 'Force one end', 'Auto on both'),
      pick('mtu', 'Switch IP MTU', [1280,1500,9000], 1280, required),
      toggle('retain', 'Archive original counts', false, true)],
    read(c) {
      // Frames cut off by the half-duplex peer count as runts and as CRC errors on this full-duplex port.
      const runts = c.speed === 'Auto on both' ? 0 : 9, crc = (c.wire === patch ? 0 : 14) + runts;
      const large = c.mtu < required ? 91 : 0;
      return {
        get follow() {
          return walk(this.tests,
            ['Under load',
              note('Counter sample',port,'60 seconds',old+' → '+(old+crc)+' CRC',
                'Old errors remain in a cumulative counter after a repair. Subtract readings taken over the same load window.'),
              [0,c.wire,'CRC change','Damaged frames have several possible causes. Here the cable test found an intermittent termination, and a duplex mismatch damages frames as well.',
                (old+crc)+' − '+old+' = '+crc],
              [1,c.speed,'Runts','A runt is shorter than a valid Ethernet frame. Check duplex negotiation at both ends alongside the collision evidence.',
                (32+runts)+' − 32 = '+runts]],
            ['Large export',
              [2,'MTU '+c.mtu,required+' bytes','An undersized path drops large traffic even after physical errors stop. This service requires the exact agreed MTU.',
                (11+large)+' − 11 = '+large+' new oversize drops'],
              [3,'First sample','Audit record','Keep the original readings with the after-test. A final counter value by itself cannot establish an improvement.']]
          );
        },
        diagram: table(['Counter', 'Start', 'After 60 s', 'Increase'], [['CRC',old,crc],['Runts',32,runts],['Oversize drops',11,large]]
          .map(([name,v,delta]) => [name,v,v+delta,'+'+delta])),
        tests: [
          check('Damaged frames', !crc, '+' + crc + ' CRC', 'CRC errors can have many causes. Here a bad termination and the duplex mismatch both add to them. Replace the lead, set both ends to auto and retest.'),
          check('Short frames', !runts, '+' + runts + ' runts', 'A runt is shorter than the Ethernet minimum. Check collisions and duplex agreement. Use the test notes to distinguish the known mismatch.'),
          check('Export', c.mtu === required, large ? large + ' oversize drops' : 'MTU ' + c.mtu + ' · no drops', 'Match the specified IP MTU on the path. Old oversize counts remain visible on a working port.'),
          check('Before and after', c.retain, c.retain ? 'Baseline filed' : 'Record missing', 'Preserve the initial values so the new trial can be evaluated as a difference.'),
        ],
      };
    },
  };
}

function hostClass(n) {
  const i = 24 + n;
  const privateIPs = ['10.' + i + '.7.9','172.' + (16 + n) + '.6.9','192.168.' + i + '.9'];
  const pool = [...privateIPs,'127.0.0.9','172.32.6.9','240.0.0.9','100.64.3.9'];
  const historical = ['A','B','C'], slot = n % 3;
  return {
    ticket: 'Migrate a paper register to CIDR. The historical class names identify three drawers. Choose the approved private host from the named drawer and configure the current network.',
    facts: [['Register ' + (n + 6), 'Class ' + historical[slot] + ' drawer. Its current LAN uses ' + privateIPs[slot].slice(0,-1) + '0/27.'],
      ['Legacy labels', 'A began with 1–126, B with 128–191, C with 192–223. Use the current prefix for forwarding.'],
      ['Restrictions', 'Permit only RFC 1918 on the LAN. Reserve 127/8 for local self-test. Keep 240/4, historically class E, out of this deployment.']],
    fields: [pick('host', 'LAN address', pool, pool[4], privateIPs[slot]), number('bits', 'Current prefix', 8, 30, 24, 27),
      pick('loop', 'Local self-test', pool, pool[6], pool[3]),
      pick('spare', 'Exclude as historical class E', pool, pool[2], pool[5])],
    read(c) {
      const group = privateIPs.indexOf(c.host), local = c.loop.startsWith('127.');
      return {
        get follow() {
          return walk(this.tests,
            ['Address book',
              [0,'Drawer '+historical[slot],c.host,'Check the approved private ranges. In the 172 block, only 172.16 through 172.31 are private. Shared carrier space has a different purpose.'],
              [1,c.host,'/'+c.bits,'The old class identifies a paper drawer. The live prefix controls the subnet. A /27 leaves five host bits, or 32 addresses per block.']],
            ['Special use',
              [2,c.loop,'Local stack','127.0.0.0/8 stays on the host. A reply tests local IP processing and says nothing about the cable.'],
              [3,c.spare,'Reserved','Separate the 240.0.0.0/4 reserved block from ordinary private assignments and carrier-grade shared addressing.']]
          );
        },
        diagram: table(['Destination', 'Configured value'], [['LAN', c.host + '/' + c.bits], ['Local test',c.loop], ['Reserved',c.spare]]),
        tests: [
          check('Approved private address', group === slot, group < 0 ? 'Outside RFC 1918' : 'Private · drawer ' + historical[group], 'Find a host in the assigned /27, within 10/8, 172.16/12 or 192.168/16. The private 172 range ends at 172.31.255.255.'),
          check('Present network', c.bits === 27, 'Prefix /' + c.bits, 'Address classes belong to the old inventory. The current prefix determines which destinations are local.'),
          check('Self-test', local, local ? 'Local stack only' : 'Not loopback', 'A successful loopback ping stays inside the host. It cannot prove that its cable works.'),
          check('Reserved space', c.spare === pool[5], c.spare, '240.0.0.0/4 is reserved here. The 100.64.0.0/10 shared carrier range is also outside RFC 1918, for a different reason.'),
        ],
      };
    },
  };
}

export const OBSERVATIONS = [
  {
    id: 'F66', title: 'Where the phone went', district: 'voice', tool: 'Switch records', practical: 'find-the-port',
    on: ['5.5.lldp','5.5.shmac','5.5.shrun','5.5.sharp','2.2.voice','2.2.dot1q','5.3.vlan'],
    lesson: 'Start with an IP address. The gateway’s ARP table gives you a MAC. The switch forwarding table tells you the port toward it. Check the neighboring phone’s identity before touching the port.',
    experiment: 'Aim the change at the uplink instead of the edge port. Follow the same MAC on the other switch.',
    takeaway: 'A learned address on a trunk points toward the device. An access port and the correct neighbor ID locate it. The tagged phone and untagged PC can then use the same jack.',
    notes: ['ARP MAC LLDP CDP VLAN', 'LLDP and CDP report direct neighbors. Open the cabinet records for the MAC table, LLDP neighbor and running port plan. Check the VLAN as well as the address. The MAC snapshot records the original trace.'],
    trials: [
      [{ port: 'Gi0/24' }, 0, 'Target the uplink where the desk address was learned from another switch. Is that the edge port?', 'Gi0/24 is a transit link. The switch that sees the PC on a desk port also identifies the attached phone.'],
      [{ data: false }, 1, 'Remove the untagged data network. Can the phone still register?', 'Its independent voice tag still reaches the phone service. Check the PC before signing off.'],
    ],
    make: findPort,
  },
  {
    id: 'F67', title: 'Everyone is offline', district: 'clinic', tool: 'Call recorder', practical: 'case-order',
    on: ['5.1.users','5.1.symptoms','5.1.dup','5.1.multi','5.1.obvious','5.1.approach','5.1.gather','5.1.doc'],
    lesson: 'A report describes what a person experienced. Ask which task, where and when. Repeat it at a second desk and hold the action constant. A second failure may need its own case.',
    experiment: 'Run the shared application test at both desks instead of the moved desk’s original task. Compare the two records.',
    takeaway: 'The moved desk needed a physical check. The shared outage reproduced at a working station. Treating both as one fault would have left a team waiting.',
    notes: ['NIC OSI', 'Work from the bottom up when a physical change is likely. Work from the top down when a specific application returns a server error on multiple working clients. The starting point is a hypothesis, and the comparison tests it.'],
    trials: [
      [{ job: 'Open a chart' }, 1, 'Compare chart access instead of printing at both desks. Have you reproduced the local print report?', 'Both desks see the separate application outage. That does not isolate the failing dock.'],
      [{ group: 'Merge as one outage' }, 2, 'Merge the two reports. Does the physical check still find the unseated lead?', 'The lead remains loose. The second error needs its own record even after a local cause has been found.'],
    ],
    make: reproduce,
  },
  {
    id: 'F68', title: 'Listen here', district: 'ward', tool: 'Client and server trace', practical: 'read-output',
    on: ['1.4.icmp','1.4.udp','5.5.ping','5.5.tcpdump','5.5.dig','5.5.netstat','5.5.ipcfg','5.5.tap','3.2.pcap'],
    lesson: 'Compare the client configuration, a ping by address, the name lookup and the listening socket. A passive tap can copy both directions to a recorder. The test exchange changes as you repair each stage.',
    experiment: 'Move the listener to TCP 443 without editing the URL. Find the reset and the name lookup in the capture.',
    takeaway: 'ICMP reachability, a usable DNS answer and an accepting TCP socket are three different observations. Repeat the user request and confirm the result at the client.',
    notes: ['ICMP DNS UDP TCP HTTPS', 'ipconfig shows the client’s configured resolver. dig asks for a record. netstat shows the local socket state. tcpdump displays the selected copy of the packet exchange. A listening socket on 127.0.0.1 accepts only local connections.'],
    trials: [
      [{ port: 443 }, 0, 'Listen on 443 instead of 8400. Does the DNS answer still arrive?', 'The resolver still supplies the right address. The application asks for a TCP port with no listener.'],
      [{ dns: '10.60.18.51' }, 1, 'Choose a silent resolver. Will the page open by name despite the ping reply?', 'A ping by numeric address skipped DNS. The page request stops before a TCP connection is attempted.'],
    ],
    make: capture,
  },
  {
    id: 'F69', title: 'Count what changed', district: 'data', tool: 'Counter snapshots', practical: 'interface-evidence',
    on: ['5.2.runt','5.2.crc','5.2.giant','5.2.drop','2.2.duplex','2.2.mtu','5.5.shint','3.2.base'],
    lesson: 'A counter is a total. Compare snapshots over the same interval. Runts are undersized Ethernet frames. A failed frame check and an oversize drop are different observations and can require separate repairs.',
    experiment: 'Force only one end of the link. Compare new runts with old and new CRC errors.',
    takeaway: 'Keep the original counters and record the interval. A clean trial leaves old errors on the display. Check new errors and the actual user transfer.',
    notes: ['CRC MTU NIC', 'Ordinary Ethernet expects at least 64 bytes from the destination address through the frame check sequence. Duplex disagreement can leave short fragments and CRC errors at the full-duplex end. The trial separately counts damaged frames and oversized packets.'],
    trials: [
      [{ speed: 'Force one end' }, 1, 'Force one side back to the mismatched setting. Do the short-frame counts stay flat?', 'The trial adds nine runts. The total includes 32 from before the observation window.'],
      [{ mtu: 1280 }, 0, 'Reduce the path limit. Does the repaired cable still produce zero new CRC errors?', 'Correctly formed packets can exceed a configured size limit. The oversize counter increases independently of CRC.'],
    ],
    make: errors,
  },
  {
    id: 'F70', title: 'The address drawers', district: 'branch', tool: 'IPv4 migration ledger', practical: 'odd-host',
    on: ['1.7.rfc1918','1.7.loop','1.7.abc','1.7.e','1.7.pubpriv','1.7.cidr'],
    lesson: 'Class A, B and C are historical labels. Today an explicit prefix determines a route. Private addresses belong to specific blocks. Loopback stays inside a host. Some other ranges are reserved for different purposes.',
    experiment: 'Try 172.32.6.9 as a private address and keep the loopback check in place.',
    takeaway: 'Use CIDR and the actual address allocation. A historical class, a private range and a prefix length answer different questions.',
    notes: ['IP CIDR IPAM', 'Private IPv4 ranges are 10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16. A /27 splits a /24 into eight blocks of 32. The first block spans .0 to .31.'],
    trials: [
      [{ host: '172.32.6.9' }, 0, 'Move the desk to 172.32.6.9. Is it still in private space?', 'Only second octets 16 through 31 are in the private 172 block. The desk also needs the assigned LAN.'],
      [{ bits: 8 }, 2, 'Apply the historical class A default mask. Does the local self-test still work?', 'The loopback test remains local. It cannot prove that the prefix on the Ethernet adapter is right.'],
    ],
    make: hostClass,
  },
];
