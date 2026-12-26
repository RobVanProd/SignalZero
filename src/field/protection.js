// Closed defensive drills. The evidence is authored for the game. Every
// change is tested against allowed activity and a set of denied requests.
import { walk, note } from './signals.js';
import { check, number, pick, table, toggle } from './instruments.js';

function zones(n) {
  const ot = 120 + n, iot = 220 + n, visitors = 320 + n;
  const groups = [ot,iot,visitors].map((v,i) => [v,['Control','Sensors','Visitors'][i] + ' · VLAN ' + v]);
  const port = 8001 + n;
  return {
    ticket: 'Facilities needs temperature readings from the public hall. Allow sensors to reach the collection service in the screened subnet. Keep visitors on the internet and keep industrial control traffic on its private network.',
    facts: [['Devices', 'Controller on VLAN ' + ot + ', sensors on VLAN ' + iot + ', visitor service on VLAN ' + visitors],
      ['Collector', 'Approved TCP listener ' + port + ' in the screened subnet. Sensors initiate requests. Reply traffic is stateful.'],
      ['Boundaries', 'No user or sensor access to controllers. No direct connections from the internet to the plant. Other ports default to deny.']],
    fields: [
      pick('sensor', 'Sensor access group', groups, ot, iot),
      pick('guest', 'Visitor access group', groups, iot, visitors),
      number('port', 'Sensors to collector · TCP', 1, 65535, 443, port),
      toggle('bridge', 'Permit collector to initiate into Control', true, false),
    ],
    read(c) {
      const collect = c.sensor === iot && c.port === port;
      const protect = c.sensor !== ot && c.guest !== ot && !c.bridge;
      return {
        get follow() {
          return walk(this.tests,
            ['Readings',
              [0,'VLAN '+c.sensor,'TCP '+c.port,'A sensor initiates one connection to a listener in the screened subnet. Check the source group as well as the destination port.'],
              [3,'Collector','Sensor','The firewall remembers the established session. Its reply can return without allowing the collector to start a session inside Control.',
                c.bridge?'New sessions into Control allowed':'New sessions into Control denied']],
            ['Boundaries',
              [1,'Waiting room','VLAN '+c.guest,'The visitor network has its own internet gateway. Sharing a sensor or control group would change who a guest could contact.'],
              [2,'People and sensors','Control '+ot,'Check membership and routed permissions independently. A working sensor report cannot justify a new path to the controller.']]
          );
        },
        diagram: table(['Request', 'Decision'], [['Sensor → collector', collect ? 'Accepted' : 'No data'],
          ['Visitor → internet', c.guest === visitors ? 'Accepted' : 'Blocked'],
          ['Visitor → sensor LAN', c.guest === iot ? 'Same network' : 'Blocked'],
          ['Collector → control', c.bridge ? 'Permitted' : 'Blocked']]),
        tests: [
          check('Telemetry', collect, collect ? 'Fresh reading received' : 'Missing sensor report', 'Match the sensor network and the exact listener on this collector.'),
          check('Visitor service', c.guest === visitors, c.guest === visitors ? 'Internet only' : 'Wrong network', 'Place visitors on the dedicated internet-only segment and check their access.'),
          check('Controller isolation', protect, protect ? 'No new path' : 'Unexpected access',
            'A device in the control VLAN is already inside the boundary. Remove unnecessary incoming permissions as well as incorrect port assignments.'),
          check('Return traffic', collect && !c.bridge, !collect ? 'No report' : c.bridge ? 'Unneeded grant' : 'Reply on existing session',
            'The collector can answer a sensor over an existing session. That does not require permission to start a new connection to a controller.'),
        ],
      };
    },
  };
}

function jack(n) {
  const phone = n % 2 === 0;
  const pc = 50 + n, voice = 150 + n, count = phone ? 2 : 1;
  const users = phone ? 'Desk and tagged phone' : 'Desk alone';
  return {
    ticket: 'Recommission the desk port after an approved replacement. Clear the obsolete binding, keep the approved devices online and make sure an unexpected device stays isolated. Close the spare wall jack.',
    facts: [['Gi1', users + ' · data VLAN ' + pc + (phone ? ' · voice VLAN ' + voice : ' · no voice network assigned')],
      ['Current state', 'Gi1 error-disabled. The old desk address remains in the binding list. Use the approved replacement inventory before restarting service.'],
      ['Policy', 'Each authorized device consumes one address slot. Set the exact port-security limit. A denied extra device must leave the approved set running. Gi2 is unused.']],
    fields: [
      pick('action', 'Gi1 maintenance', ['No change', 'Reopen only', 'Update bindings and reopen'], 'Reopen only', 'Update bindings and reopen'),
      number('voice', 'Voice VLAN · 0 for none', 0, 4094, pc, phone ? voice : 0),
      number('limit', 'Gi1 address limit', 1, 8, 4, count),
      pick('extra', 'Extra address action', ['Allow', 'Shut entire port', 'Restrict and log'], 'Allow', 'Restrict and log'),
      toggle('spare', 'Gi2 enabled', true, false),
    ],
    read(c) {
      const cleared = c.action === 'Update bindings and reopen', fits = c.limit >= count;
      const call = c.voice === (phone ? voice : 0);
      const protectedPort = c.extra === 'Restrict and log' && c.limit === count;
      const extra = c.extra === 'Allow' || c.limit > count ? 'Policy too broad' : c.limit < count ? 'Blocks an approved device' :
        c.extra === 'Shut entire port' ? 'Error-disabled' : 'Restricted';
      return {
        get follow() {
          return walk(this.tests,
            ['Approved devices',
              [0,'Old binding','Gi1','A replacement changes the approved hardware address. Reopening the port while retaining the retired binding can immediately repeat the violation.',
                c.action],
              [1,users,c.limit+' addresses','A phone and workstation sharing one physical port each have a hardware address. Check the authorized count and whether this port carries a tagged voice VLAN.',
                c.voice?'Voice VLAN '+c.voice:'Voice unassigned']],
            ['Other devices',
              [2,'One extra address',c.extra,'Reject the unapproved address and log the event while keeping approved devices connected. Too high a limit admits the extra address.'],
              [3,'Unused jack','Link state','An unused cable should end on a disabled switch port. A restriction on the occupied jack cannot protect a different one.']]
          );
        },
        diagram: table(['Test point', 'State'], [['Gi1 restart', cleared ? 'Approved inventory' : 'Error-disabled'],
          ['Addresses', count + ' needed / ' + c.limit + ' slots'], ['Extra device test', extra], ['Spare jack', c.spare ? 'Up' : 'Down']]),
        tests: [
          check('Desk link', cleared, cleared ? 'Workstation online' : 'Old binding retained', 'Reopening the same port leaves a stale binding. Use the approved inventory for the replacement.'),
          check('Assigned devices', cleared && fits && call, !call ? 'Voice assignment differs' : !fits ? 'Too few slots' : !cleared ? 'Port disabled' : users,
            'A desk behind a phone can present a separate hardware address. Compare the voice tag and count with the approved devices.'),
          check('Extra device drill', protectedPort, extra, 'Set the exact limit and use a logged restriction so unexpected traffic is refused without losing the whole port.'),
          check('Unused jack', !c.spare, c.spare ? 'Carrier' : 'Administratively down', 'Disable the empty access port until another user is assigned.'),
        ],
      };
    },
  };
}

function radios(n) {
  const names = ['Care', 'Staff', 'Transit', 'Intake'], ssid = 'HMN-' + names[n % names.length];
  const extra = (n * 3 + 1) % 4;
  const inventory = [0,1,2,3].map(i => ({
    name: 'Radio ' + (i + 1), bssid: '02:04:10:00:0' + (n + 1) + ':0' + (i + 1),
    ssid: i === (extra + 2) % 4 ? 'HMN-Guest' : ssid, jack: 'Hall ' + (i + 10 + n), trusted: i !== extra,
  }));
  const suspect = inventory[extra], ports = inventory.map(r => r.jack);
  const authorized = inventory.filter(r => r.trusted).map(r => r.bssid.slice(-5)).join(', ');
  return {
    ticket: 'A staff member reported a second sign-in screen in the hall. An inventory check found an unauthorized radio on a city-owned jack. Use the supplied controller and cable records to contain that unit alone, preserve evidence and restore service.',
    facts: [['Approved radios', 'Controller inventory · BSSID endings ' + authorized],
      ['Survey', inventory.map(r => r.name + ' · ' + r.ssid + ' · ' + r.bssid.slice(-5)).join(' / ')],
      ['Cable record', inventory.map(r => r.bssid.slice(-5) + ' → ' + r.jack).join(' / ')],
      ['Response', 'Preserve the controller log. Isolate only the unregistered jack. Managed clients must validate the approved network identity before rejoining.']],
    fields: [
      pick('port', 'Isolated hall port', ['None', ...ports], 'None', suspect.jack),
      pick('profile', 'Managed connection policy', ['Name alone', 'Approved server identity', 'Disable all wireless'], 'Name alone', 'Approved server identity'),
      toggle('log', 'Preserve incident report and radio IDs', false, true),
    ],
    read(c) {
      const online = inventory.filter(r => r.jack !== c.port);
      const valid = online.filter(r => r.trusted).length;
      const safe = online.every(r => r.trusted);
      return {
        get follow() {
          return walk(this.tests,
            ['Investigate',
              [3,'Survey','Incident record','Preserve the original radio identifiers and controller log before taking action. The advertised network name can be shared by several radios.'],
              note('Inventory','Controller','Observed IDs',suspect.bssid.slice(-5)+' absent from register',
                'Compare each observed hardware ID with the supplied inventory and cable record. The discrepancy identifies a jack for this controlled response.'),
              [0,'Cable record',c.port,'Limit isolation to the unregistered device. The name alone cannot distinguish it from authorized coverage.']],
            ['Reconnect',
              [1,'Hall','Approved radios','Count the approved radios still serving the hall. Disabling the entire service would interrupt unaffected users.'],
              [2,'Managed client','Network identity','Require validation of the approved server identity before reconnecting. The advertised name is just a label.']]
          );
        },
        diagram: table(['Radio ID', 'Network', 'Jack', 'State'], inventory.map(r => [r.bssid.slice(-5), r.ssid, r.jack, c.port === r.jack ? 'Isolated' : 'Connected'])),
        tests: [
          check('Unapproved radio', safe, safe ? 'Disconnected' : 'Still connected', 'Several approved access points can share one SSID. Compare each unique radio ID with the inventory and trace the missing ID to its jack.'),
          check('Approved coverage', valid === 3 && c.profile !== 'Disable all wireless', valid + ' / 3 approved radios online · ' + (c.profile === 'Disable all wireless' ? 'Clients blocked' : 'Enabled'),
            'Do not disconnect the managed guest unit or shut down all staff access. Verify every registered radio.'),
          check('Managed identity', c.profile === 'Approved server identity', c.profile, 'An advertised name can be imitated. Managed clients should validate the trusted authentication service.'),
          check('Incident record', c.log, c.log ? 'Survey and IDs on file' : 'No evidence retained', 'Keep the report and device identifiers for the authorized response team.'),
        ],
      };
    },
  };
}

function access(n) {
  const open = 7 + n, close = open + 3, office = 'Ward ' + (n + 1);
  const authorize = ['All staff', 'Network maintenance', 'Observers'];
  return {
    ticket: 'Arrange temporary console access for an approved technician without expanding anyone else’s privileges. Keep ordinary audit sessions read-only. End the change window automatically.',
    facts: [['Work order', 'Network maintenance · ' + office + ' · ' + open + ':00 inclusive to ' + close + ':00 exclusive local time'],
      ['Identity', 'The organization confirms identity centrally with single sign-on and a second factor. Devices use a central authorization service for command permissions.'],
      ['Required tests', 'Technician at opening and during the last hour. Deny changes from other sites, observers, users without a second factor and anyone either side of the window.']],
    fields: [
      pick('role', 'Role permitted to change settings', authorize, 'All staff', 'Network maintenance'),
      toggle('zone', 'Require approved location', false, true),
      toggle('mfa', 'Require second factor', false, true),
      number('start', 'Opening hour', 0, 23, 0, open),
      number('end', 'Closing hour', 1, 24, 24, close),
    ],
    read(c) {
      const allows = (role, here, hour, factor) => (c.role === role || c.role === 'All staff') && (!c.zone || here) &&
        (!c.mfa || factor) && hour >= c.start && hour < c.end;
      const test = (h, here = true, second = true, role = authorize[1]) => allows(role, here, h, second);
      const expected = test(open) && test(close - 1), time = !test(open - 1) && !test(close);
      const outsider = test(open, false), one = test(open, true, false), audit = test(open, true, true, 'Observers');
      const result = pass => pass ? 'Write permitted' : 'No change';
      return {
        get follow() {
          return walk(this.tests,
            ['Permission',
              [0,c.role,office,'Try the first and last hours of the approved interval. Staff on duty must be able to complete the authorized work.'],
              [1,'Observer','Write request','Check the read-only account separately. A successful maintenance session alone cannot show whether the role is too broad.',
                result(audit)]],
            ['Limits',
              note('Compare requests','Elsewhere','One factor only',result(outsider)+' · '+result(one),
                'Keep the role and time fixed. Change only the location, then only the identity evidence, to isolate which condition is enforced.'),
              [2,'Place and factors','Both required','A valid role must still satisfy the site restriction and second-factor requirement.'],
              [3,c.start+':00',c.end+':00','Test the hour before work begins and the exact closing hour. The starting hour is included and the closing hour is excluded.']]
          );
        },
        diagram: table(['Session', 'Result'], [['Operator at ' + open + ':00', result(test(open))], ['Observer at opening', result(audit)],
          ['Outside site', result(outsider)], ['One factor', result(one)], ['At ' + close + ':00', result(test(close))]]),
        tests: [
          check('Authorized window', expected, expected ? 'First and last hour accepted' : 'Maintenance blocked',
            'Check the role and both ends of the approved window. The closing time is the first hour without permission.'),
          check('Read-only audit', !audit && c.role === authorize[1], 'Write role · ' + c.role + ' / observer · ' + result(audit),
            'An identity proves who someone is. A role limits what they can do. Keep observers out of the change group.'),
          check('Place and identity', c.zone && c.mfa && !outsider && !one,
            (!c.zone ? 'Site check off · ' : '') + (!c.mfa ? 'MFA off · ' : '') + 'Other site · ' + result(outsider) + ' / one factor · ' + result(one),
            'Use both the approved site and a second factor. The tests change one condition at a time.'),
          check('Outside hours', time && c.start === open && c.end === close, c.start + ':00 to ' + c.end + ':00',
            'Test the hour before opening and exactly at closing. Keep no extra change time.'),
        ],
      };
    },
  };
}

function doors(n) {
  const rack = n % 4 + 1, gap = n + 2;
  const doors = ['North', 'South', 'West', 'East'];
  const target = doors[(n + 1) % 4];
  const t = min => '06:' + String(min).padStart(2,'0');
  const alarms = doors.map((d,i) => [d, i === (n + 1) % 4 ? 1 : 2, 2, t(15 + 3 * i)]);
  return {
    ticket: 'A corridor camera counted two entries at each door during handover. One door recorded only one approved badge. Preserve that interval for the facilities team, protect the affected rack and keep approved work and emergency exit available.',
    facts: [['Door log', alarms.map(([door,b,,at]) => at + ' ' + door + ' · ' + b + ' badge events').join(' / ')],
      ['Camera time', 'Clock was ' + gap + ' minutes ahead of the badge log. Corridor counters are independent. Use the camera minute for the evidence bookmark.'],
      ['Facilities', 'Work order covers rack ' + rack + ' only. Use a controlled ingress check for each person and leave free emergency egress. Other racks already meet policy.'],
      ['Record', 'A count discrepancy warrants review. It cannot identify an individual or establish intent. Preserve only this camera and minute.']],
    fields: [
      pick('door', 'Camera for review', doors, doors[(n + 3) % 4], target),
      number('minute', 'Camera minute after 06:00', 0, 59, 15, 15 + 3 * ((n + 1) % 4) + gap),
      number('rack', 'Cabinet to secure', 1, 4, rack === 1 ? 2 : 1, rack),
      pick('entry', 'Entry procedure', ['Group entry', 'One badge per entrant', 'Close all access'], 'Group entry', 'One badge per entrant'),
    ],
    read(c) {
      const door = c.door === target, time = c.minute === 15 + 3 * ((n + 1) % 4) + gap;
      return {
        get follow() {
          return walk(this.tests,
            ['Event',
              note('Two sources',c.door,'Badge and camera',
                alarms.find(x=>x[0]===c.door)[1]+' badge events · 2 entries',
                'Compare independent counts to find a discrepancy. That finding merits review and says nothing about a particular person’s intent.'),
              [0,'Badge time','Camera time','The camera is ahead of the reader, so add the offset to the selected door’s badge time. Preserve only that camera and minute.',
                alarms.find(x=>x[0]===c.door)[3]+' + '+gap+' min']],
            ['Controls',
              [1,'Work order','Rack '+c.rack,'Use the cabinet number on the order. A door control covers the room and cannot secure equipment inside an unlocked rack.'],
              [2,c.entry,'Second arrival','A second entrant needs an independent check. Keep emergency egress free.'],
              [3,'Approved worker','Entrance','Also test an authorized arrival. Closing access to everyone would mask a failed entry procedure.']]
          );
        },
        diagram: table(['Door', 'Granted', 'Counted', 'Camera at'], alarms.map(([name,b,m,at]) =>
          [name,b,m,t(+at.slice(-2) + gap)])),
        tests: [
          check('Event review', door && time, c.door + ' · ' + t(c.minute), 'Compare two independent counts, then add the camera clock offset to the badge timestamp.'),
          check('Cabinet lock', c.rack === rack, 'Rack ' + c.rack + ' secured', 'Match the physical asset with the work order. Do not disturb another tenant’s rack.'),
          check('Unbadged entry drill', c.entry !== 'Group entry', c.entry === 'Group entry' ? 'Second entrant unverified' : 'No unverified passage',
            'Tailgating means following an authorized entrant without separate approval. Check each entrant individually.'),
          check('Approved entry', c.entry !== 'Close all access', c.entry === 'Close all access' ? 'Staff locked out' : 'Staff admitted · exit free',
            'Preserve availability for authorized staff. Emergency exit stays free under every option.'),
        ],
      };
    },
  };
}

export const PROTECTION = [
  {
    id: 'F56', title: 'Read the temperature', district: 'security', tool: 'Zone policy test', practical: 'access-design',
    on: ['4.1.iot', '4.1.ot', '4.1.guest', '4.1.least', '4.3.trust', '4.3.screened', '4.3.acl', '5.3.acl'],
    lesson: 'A screened subnet hosts services shared between zones. Device placement matters before a filter even sees a packet. A stateful rule can let a sensor request reach the collector and allow its reply without opening the controller network.',
    experiment: 'Allow new sessions from the collector to Control. Check whether the sensor reading changes. Then remove that permission and put a sensor in the controller VLAN.',
    takeaway: 'Test the connections that must succeed and the ones that must stay blocked. A healthy sensor display cannot prove separation.',
    make: zones,
  },
  {
    id: 'F57', title: 'The replaced desk', district: 'voice', tool: 'Port security drill', practical: 'harden-switch',
    on: ['4.3.portsec', '4.3.macf', '4.3.unused', '2.2.voice', '5.2.err', '5.2.admin'],
    lesson: 'Port security can limit the hardware addresses accepted at a jack. An error-disabled port has been shut by protection. Fix the condition and confirm the approved equipment before restoring service.',
    experiment: 'Lower the limit below the combined phone and desktop count. Then restore the limit and compare a whole-port shutdown with restricting an extra address.',
    takeaway: 'A phone and computer can share one jack while using separate VLANs and addresses. Check service for each authorized device and deny unexpected traffic.',
    make: jack,
  },
  {
    id: 'F58', title: 'A second sign-in', district: 'security', tool: 'Radio inventory audit', practical: 'evidence-desk',
    on: ['2.3.bssid', '2.3.essid', '4.1.pki', '4.2.rap', '4.2.twin', '5.1.gather', '5.1.doc', '3.1.cablemap'],
    lesson: 'A legitimate network can have many radios advertising one name. A rogue access point lacks approval. An imitation can also copy the network name. Use trusted inventory and the supplied cable record before isolating equipment.',
    experiment: 'Disable all managed wireless profiles. Compare authorized coverage with the state of the suspect jack. Restore them and keep the report.',
    takeaway: 'Correlate the observed radio identity with a trusted record. Verify containment and continued coverage separately. A repeated SSID alone is ordinary.',
    make: radios,
  },
  {
    id: 'F59', title: 'Three hours of access', district: 'ward', tool: 'Operator access policy', practical: 'access-design',
    on: ['4.1.mfa', '4.1.rbac', '4.1.sso', '4.1.geo', '4.1.timeauth', '1.8.zta', '1.8.authz', '4.1.least'],
    lesson: 'Authentication establishes identity. Authorization controls permitted work. Even a recognized operator can be outside the approved role, location or time window. Check each condition independently.',
    experiment: 'Remove the location check. Then restore it and extend access by just one hour. Compare the replayed sessions with the work order.',
    takeaway: 'Test both edges of a time window and an account with a different job. A successful authorized login is only one of the checks.',
    make: access,
  },
  {
    id: 'F60', title: 'One badge short', district: 'security', tool: 'Facilities event review', practical: 'log-desk',
    on: ['2.4.lock', '4.1.camera', '4.1.locks', '4.1.cia', '4.2.tail', '3.2.siem', '5.1.gather', '5.1.impl', '5.1.doc'],
    lesson: 'Door grants count authorized entries. A separate sensor counts people passing. A difference can signal tailgating or a counting error. Reconcile the clocks, preserve the relevant evidence and refer it for review.',
    experiment: 'Use the badge timestamp directly on the camera. Then correct the time and try closing every door to entry. Check what happens to permitted work.',
    takeaway: 'Match evidence across systems without assuming intent. A control must protect the equipment and still let authorized staff do their work safely.',
    make: doors,
  },
];
