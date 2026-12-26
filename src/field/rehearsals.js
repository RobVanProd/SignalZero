// Operations and incident rehearsals. Each station works with supplied
// records and tests the response on a fictional service.
import { walk, note } from './signals.js';
import { check, number, pick, toggle, records, table } from './instruments.js';

function release(n) {
  const base = 92 + n, version = 240 + n;
  const managed = n%2 === 0, rack = 'SW-' + (n+12);
  const central = 'Controller GUI', local = 'Device GUI';
  const approved = managed ? 'Controller team' : 'Local team';
  const target = 'V' + version, prior = 'V' + (version-1);
  const plans = [base-2,base-1,base,base+1].map(i=>'R'+i);
  return {
    ticket: 'A software rollout changed one closet’s traffic policy. Find the revision that introduced the change, then arrange a rollback with the responsible team. Keep the new software and verify the result after the next synchronization.',
    facts: [['Scope', rack + ' should run ' + target + ' with its last approved traffic policy. Preserve other racks.'],
      ['Authority', 'You are the local technician. Apply standalone changes yourself. Escalate controller-owned changes with a request for that team to carry them out.'],
      ['Change record', 'Use the revision immediately before the first queue drop. A draft is not the running production configuration.']],
    fields: [
      pick('owner','Change owner',['Local team','Controller team'],approved === 'Local team'?'Controller team':'Local team',approved),
      pick('gui','Apply policy through',[central,local],managed ? local : central, managed ? central : local),
      pick('rev','Restore revision',plans,plans[2],plans[1]),
      pick('os','Software to retain',[prior,target],prior,target),
      toggle('publish','Publish to production',false,true),
    ],
    read(c) {
      const scope = c.owner === approved, control = c.gui === (managed ? central : local);
      const online = c.publish && scope && control;
      const live = online ? c.rev : plans[2];
      const os = online ? c.os : target;
      return {
        get follow() {
          return walk(this.tests,
            ['Authority',
              [0,rack,c.owner,'Identify who owns the change for this closet. A local technician can apply standalone policy and must pass controller-owned work to the central team.'],
              [1,c.gui,'After sync','The authoritative configuration is the one that survives synchronization. A device view can show a local change that the controller will later replace.']],
            ['Release',
              [2,c.os,target,'Compare the installed operating system with the approved inventory separately from the queue policy. A policy rollback need not downgrade the software.'],
              [3,c.rev,live+' live','Find the last policy before the first observed queue drop. Publish through the approved owner and check after synchronization.',
                c.publish?'Release requested':'Draft only']]
          );
        },
        diagram: records('Change room  /  Before and after',
          ['Inventory', rack + '   software ' + target, managed ? 'SDN managed · controller owns policy' : 'Independent switch · no controller',
            'Peer shelf ' + prior + ' · maintenance pending'],
          ['Change log','01:12  ' + plans[0] + ' · initial policy',
            '01:26  ' + plans[1] + ' · new voice reservation · approved',
            '01:49  ' + plans[2] + ' · image rollout with default queues',
            '01:50  first voice queue drop', '01:55  ' + plans[3] + ' · draft only'],
          ['After sync',rack + ' · production', 'Policy ' + live,'Software ' + os, 'Voice reservation ' + (live === plans[1] ? 'active':'missing')]),
        tests: [
          check('Authorization', scope, c.owner + (scope?' · authorized':' · outside scope'), 'Look at the ownership line in inventory. Controller changes require an escalation to the central team.'),
          check('Persistent control', control, c.gui + (control?' is authoritative':' cannot retain the change'), 'A controller can overwrite local changes on managed devices. A standalone unit has no central session.'),
          check('Software inventory', c.os === target, 'Planned ' + c.os + ' · approved ' + target, 'Match this switch’s software release. A policy rollback does not require rolling back the software.'),
          check('Voice after sync', live === plans[1], 'Production ' + live + (live === plans[1]?' · reservation active':' · voice drops'), 'Use the approved revision just before drops began. Have the owner publish it at the authoritative console.'),
        ],
      };
    },
  };
}

function trend(n) {
  const direction = n%2 ? 'in' : 'out';
  const capacity = 1000, minutes = (n%3) + 1, rate = 710 + n*15;
  const total = rate * minutes*60 / 8;
  const major = ['Imaging','Backup','Research'][n%3];
  const octets = direction === 'out' ? 'ifHCOutOctets' : 'ifHCInOctets';
  const other = direction === 'out' ? 'ifHCInOctets' : 'ifHCOutOctets';
  const margin = 10 + n*3, alarm = rate - margin;
  return {
    ticket: 'Rebuild the utilization monitor on the loaded side of the link. Match the interface counter to the direction in the incident. Use the flow summary to identify which team should receive the capacity alert.',
    facts: [['Link', 'Observe traffic ' + (direction === 'in'?'entering':'leaving') + ' the edge from the device’s point of view. Capacity ' + capacity + ' Mb/s per direction.'],
      ['Alert', 'Configure the threshold exactly ' + margin + ' Mb/s below the measured average. Decimal MB and Mb. No reset or wrap in this interval.'],
      ['Access', 'The collector must authenticate and protect polling traffic. Remove access using old shared community strings. Do not collect application contents.']],
    fields: [
      pick('counter','MIB counter',['ifHCOutOctets','ifHCInOctets','ifInErrors'],'ifInErrors',octets),
      number('alarm','Alert above',1,1000,990,alarm,'Mb/s'),
      pick('consumer','Team to notify',['Imaging','Backup','Research'],['Imaging','Backup','Research'][(n+1)%3],major),
      pick('access','Poll authorization',['v2c community','v3 auth only','v3 auth + privacy'],'v2c community','v3 auth + privacy'),
    ],
    read(c) {
      const heavy = c.counter === octets;
      const observed = heavy ? rate : c.counter === other ? 80 : null;
      const safe = c.access === 'v3 auth + privacy';
      const right = c.consumer === major;
      const row = (obj,inc) => obj + '     820 → ' + (820+inc) + ' MB';
      return {
        get follow() {
          return walk(this.tests,
            ['Collector',
              [0,c.access,'Polls','Check both authentication and privacy before using management counters. This inventory requires a protected read.'],
              [1,c.counter,direction==='in'?'Into edge':'Out of edge','Read direction from the device’s point of view. An error counter measures events. An octet counter measures traffic volume.'],
              note('Rate','Counter delta','Mean speed',total+' MB × 8 ÷ '+minutes*60+' s = '+rate+' Mb/s',
                'Subtract the first sample from the second and convert bytes to bits. This interval has no counter wrap or reset.'),
              [2,'Mean',c.alarm+' Mb/s alert','The order specifies a fixed distance below the observed rate. A percentage of link capacity would answer a different question.',
                rate+' − '+margin+' = '+alarm+' Mb/s']],
            ['Contributor',
              note('Flow summary','Group rates',rate+' Mb/s total',(rate-140)+' + 70 + 70 Mb/s',
                'Match direction and time window before comparing totals. Interface counters show volume while a flow summary separates contributors.'),
              [3,c.consumer,'Notification','Notify the group with the largest measured share. High utilization alone says nothing about whether their work is legitimate.']]
          );
        },
        diagram: records('Collector  /  Recorded interval',
          ['MIB counters', 'Reading interval ' + minutes*60 + ' seconds',row(octets,total),row(other,minutes*600),'ifInErrors         1 → 2 errors'],
          ['Flow summary', 'Mean over the same interval and direction',
            ...['Imaging','Backup','Research'].map(k=>k.padEnd(12) + (k === major ? rate-140 : 70) + ' Mb/s')],
          ['Alert replay','Replay the archived readings', 'Selected object  ' + c.counter,
            'Alarm ' + (observed == null ? 'wrong units' : observed > c.alarm ? 'triggered' : 'silent'), 'Destination  ' + c.consumer]),
        tests: [
          check('Feed protection', safe, safe?'Protected polls only': c.access + ' · no privacy', 'Community-based polling cannot meet this privacy requirement. Select authenticated and encrypted polls.'),
          check('Direction', heavy, c.counter + ' · ' + (observed === null ? 'errors' : observed + ' Mb/s'), 'Find the managed object counting bytes in the requested direction. One octet equals one byte.'),
          check('Alarm margin', heavy && c.alarm === alarm, !heavy?'Wrong measurement source':(rate-c.alarm) + ' Mb/s below average',
            'Subtract the earlier counter, multiply by eight and divide by elapsed seconds. Set the requested margin.'),
          check('Primary contributor', right, c.consumer + (right?' · largest flow group':' · secondary traffic'), 'The counter measures a total. A flow summary identifies which group contributes most.'),
        ],
      };
    },
  };
}

function switchingAlerts(n) {
  const mapping = n%2 === 0, room = n+23;
  const kinds = ['MAC flooding','VLAN hopping','Expected failover'];
  const classes = ['Review source limits','Restore VLAN boundary','No policy change'];
  const actions = ['Hold isolated and escalate','Return to approved service'];
  const cases = [
    ['Table pressure','Confirmed incident. The switch’s forwarding table filled with unrecognized source entries. Legitimate destinations were no longer learned reliably.'],
    ['Segment escape','Confirmed incident. A visitor device crossed into an unauthorized VLAN. The address table remained within limits.'],
    ['Planned move','Learning moved to the standby uplink at the approved time. No cross-zone event.'],
  ];
  const order = [n%3,(n+1)%3,(n+2)%3];
  const idx = order[mapping?0:1];
  const second = order[(mapping?1:0)];
  return {
    ticket: 'Three archived switch alarms look alike on the service map. The response lead has already confirmed the cause of each. Route the two marked records to the right safeguards. Keep confirmed incidents isolated and release the approved move.',
    facts: [['Assignment', 'Review files A and B for closet ' + room + '. File C is for comparison.'],
      ['Record policy', 'The security team owns all confirmed incident changes. An approved failover stays available.'],
      ['Boundaries', 'Learning limits protect the switch’s address table. VLAN policy protects the boundary between roles.']],
    fields: [
      pick('type','File A classification',kinds,kinds[(idx+1)%3],kinds[idx]),
      pick('first','File A work order',classes,classes[(idx+2)%3],classes[idx]),
      pick('second','File B work order',classes,classes[(second+1)%3],classes[second]),
      pick('hold','File A disposition',actions,actions[+(idx!==2)],actions[+(idx===2)]),
      pick('holdB','File B disposition',actions,actions[+(second!==2)],actions[+(second===2)]),
    ],
    read(c) {
      const file = key => key === 'A' ? idx : second;
      const release = key => c[key==='A'?'hold':'holdB'] === actions[1];
      const decision = key => release(key) === (file(key) === 2);
      const route = key => c[key === 'A'?'first':'second'] === classes[file(key)];
      const brief = key => release(key) ? 'released' : 'held for security';
      return {
        get follow() {
          return walk(this.tests,
            ...['A','B'].map((key,i)=>['File '+key,
              note('Read the record','Closet '+room,cases[file(key)][0],cases[file(key)][1],
                'Separate loss of address learning, an unauthorized network crossing and an expected topology change. A service alarm can accompany any of them.'),
              ...(!i?[[0,'Observed effect',c.type,'Classify the confirmed effect in the original report. A scheduled move to a spare port is a useful comparison.']]:[]),
              [1+2*i,c[i?'second':'first'],'Assigned control','Check learned-address limits for table pressure and VLAN boundaries for a segment escape. Avoid changing policy for an approved transition.'],
              [2+2*i,key,'Response team','Hold a confirmed incident for the designated responders. Preserve the record and return verified routine work to service.']])
          );
        },
        diagram: records('Confirmed events  /  Closet ' + room,...[idx,second,order[2]].map((i,j)=>['File ' + 'ABC'[j], ...cases[i]])),
        tests: [
          check('Record A', c.type===kinds[idx], c.type + (c.type===kinds[idx] ? ' · confirmed':' · report mismatch'), 'Classify the effect described in the confirmed report. A move alone can be normal.'),
          ...['A','B'].flatMap(key=>[
            check('Safeguard ' + key, route(key), (route(key)?'Assigned':'Mismatch') + ' · ' + cases[file(key)][0], 'Match the type of damage to the control. Preserve an approved failover.'),
            check('Disposition ' + key, decision(key), brief(key) + (decision(key)?' · approved':' · incorrect release status'), 'Keep confirmed incident changes with the response team. Release the planned change.'),
          ]),
        ],
      };
    },
  };
}

function intercept(n) {
  const letter = n % 3;
  const diagnoses = ['Expected gateway move','False ARP claim','Confirmed on-path relay'];
  const mac = i => '02-51-41-00-01-' + (20+n+i);
  const addr = '10.' + (64+n) + '.11.1';
  const claim = letter === 2 ? mac(0) : mac(1);
  const group = letter === 0 ? 'Scheduled change' : 'Security review';
  const ip = '10.' + (64+n) + '.11.40';
  return {
    ticket: 'Review a closed incident from the imaging desk. Decide which claim the evidence supports, identify the local gateway binding to retain and determine whether the desk can be released. Avoid attributing interception to an address change alone.',
    facts: [['Endpoint', ip + '  /  gateway ' + addr + '. Verified pre-change hardware ' + mac(0) + '.'],
      ['Authority', 'The change log and independent report are trusted. A false ARP announcement is a spoofed claim. The response team confirms interception separately.'],
      ['Release', 'Record scheduled work routinely. Refer both unauthorized behavior and confirmed interception to security.']],
    fields: [pick('issue','Supported conclusion',diagnoses,diagnoses[(letter+1)%3],diagnoses[letter]),
      pick('mac','Approved gateway binding',[mac(0),mac(1),mac(2)],mac(2), letter?mac(0):mac(1)),
      pick('path','Confirmed interception',['No','Yes'],letter===2?'No':'Yes',letter===2?'Yes':'No'),
      pick('group','Decision owner',['Scheduled change','Security review'],letter?'Scheduled change':'Security review',group)],
    read(c) {
      const valid = c.mac === (letter ? mac(0) : mac(1));
      const right = c.issue === diagnoses[letter];
      const assertion = (c.path === 'Yes') === (letter === 2);
      return {
        get follow() {
          return walk(this.tests,
            ['Gateway',
              note('Read the change log',addr,claim,letter===0?'Replacement approved · '+mac(1):'No authorized replacement',
                'Check the cache against the independent change record. A legitimate replacement can change the link-layer address.'),
              [0,c.issue,'Evidence','Read the independent report as well as the local binding. An intact gateway entry cannot show what happened farther along the path.'],
              [1,c.mac,'Approved binding','Accept a replacement only when the change record authorizes it. Otherwise keep the verified pre-change binding.']],
            ['Handover',
              [2,'Interception',c.path,'A false claim proves a bad announcement. Confirming that traffic passed through an unauthorized intermediary requires independent evidence.'],
              [3,'Finding',c.group,'Refer unauthorized activity even when interception is unconfirmed. Record a verified scheduled move in the normal change log.']]
          );
        },
        diagram: records('Preserved evidence',
          ['Endpoint', 'Gateway cache at event', 'Address        Hardware', addr + '   ' + claim],
          ['Change log', letter === 0 ? 'Replacement approved · ' + mac(1) : 'No approved gateway replacements.'],
          ['Independent report', [
            'Authorized device answered. The scheduled replacement is complete.',
            'A false gateway announcement reached the desk. No independent record of intercepted traffic.',
            'The approved gateway binding stayed intact. Security confirmed an unauthorized intermediary relayed traffic beyond it.',
          ][letter]]),
        tests: [
          check('Incident label', right, c.issue + (right?' · supported':' · inconsistent'), 'A legitimate move, a false claim about a local address and confirmed traffic interception require different evidence.'),
          check('Trusted binding', valid, c.mac + (valid ? ' · approved' : ' · unverified'), 'Change the pre-event address only if the authoritative change record approves it.'),
          check('Interception report', assertion, 'Confirmed · ' + c.path + (assertion?' · supported':' · unsupported'), 'Look for direct confirmation that traffic passed through an unauthorized intermediary.'),
          check('Handover', c.group === group, c.group + (c.group === group ? ' · accepted':' · returned'), 'The planned move belongs to operations. Refer unapproved activity to the response team.'),
        ],
      };
    },
  };
}

function exercise(n) {
  const files = [
    ['Visitor reads a private printout', 'Printer in a public lobby', 'Confidentiality', 'Secure print release'],
    ['An operator overwrites a verified record', 'No approval for edits', 'Integrity', 'Require a second review'],
    ['Building loses utility power', 'No standby power', 'Availability', 'Add protected power'],
  ];
  const incident = n%3, next = (n+1)%3;
  const [risk, weakness, goal, protect] = files[incident];
  const clock = 9 + n, limit = 35 + n%4;
  const board = ['Run a live outage','Discuss a tabletop','Restore production'];
  const entries = files.flatMap(row=>row.slice(0,2));
  return {
    ticket: 'Lead a recovery exercise with department heads. Work from the written scenario. Do not interrupt the live clinic. Record what could go wrong, the weakness that makes it possible and the primary protection goal. Choose a safeguard and calculate time left for a decision.',
    facts: [['Exercise ' + (n+14), risk + '. The site survey lists “' + weakness + '”. All other controls are unchanged.'],
      ['Run of show', 'The moderator opens the incident at minute 0. At minute ' + clock + ' the service owner must respond by minute ' + limit + '.'],
      ['Ground rules', 'Discuss roles and decisions only. Keep the live reserve available. No equipment tests during this meeting.']],
    fields: [
      pick('run','Activity',board,board[0],board[1]),
      pick('threat','Threat event',entries,weakness,risk),
      pick('weak','Vulnerability',entries,risk,weakness),
      pick('cia','Primary protection goal',files.map(f=>f[2]),files[next][2],goal),
      pick('mitigate','Proposed safeguard',files.map(f=>f[3]),files[next][3],protect),
      number('time','Time remaining for decision',0,60,limit,limit-clock,'min'),
    ],
    read(c) {
      const event = c.threat === risk, gap = c.weak === weakness;
      const response = c.mitigate === protect, aim = c.cia === goal;
      return {
        get follow() {
          return walk(this.tests,
            ['Tabletop',
              [0,c.run,'Working service','Read the exercise boundaries before taking action. A tabletop rehearses decisions while the live systems remain available.'],
              [1,c.threat,c.weak,'The event is something that can happen. The weakness is the existing condition that lets it affect the service. State both parts.'],
              [2,risk,c.cia,'Disclosure affects confidentiality, an unauthorized alteration affects integrity and a service interruption affects availability. Identify the immediate consequence.'],
              [3,weakness,c.mitigate,'Choose a control that changes the identified condition. Test the same story against the proposed control.']],
            ['Meeting clock',
              note('Current time','Opening','Decision requested',clock+' minutes already elapsed',
                'The deadline is a time on the exercise clock. The remaining interval is shorter than the full meeting.'),
              [4,'Minute '+clock,'Minute '+limit,'Subtract the time already used. Reserve the whole remaining interval through the decision deadline.',
                limit+' − '+clock+' = '+(limit-clock)+' min']]
          );
        },
        diagram: table(['Exercise log','Proposed response'],[['Format',c.run],['Primary impact',c.cia],['Decision at minute',clock+c.time],['Safeguard',c.mitigate]]),
        tests: [
          check('No interruption', c.run === board[1], c.run === board[1]?'Discussion only':'Requests a live change', 'A tabletop is discussion-based. A live cut tests infrastructure and needs separate authorization.'),
          check('Risk statement',event && gap,(event?'Event identified':'Event misclassified') + ' · ' + (gap?'weakness identified':'weakness misclassified'), 'A threat can cause harm. The vulnerability is an existing condition that allows it to do so.'),
          check('Impact',aim,c.cia + (aim?' · direct effect':' · different effect'), 'Disclosure affects confidentiality. Unauthorized alteration affects integrity. Loss of service affects availability.'),
          check('Safeguard',response,c.mitigate + (response?' · covers the gap':' · leaves gap open'), 'Choose the control that addresses the stated weakness.'),
          check('Decision window', clock+c.time === limit, 'Decision at minute ' + (clock+c.time) + ' · deadline ' + limit, 'Subtract the time already used from the deadline.'),
        ],
      };
    },
  };
}

export const REHEARSALS = [
  {
    id: 'F101', title: 'The change that came back', district: 'voice', tool: 'Release console', practical: 'config-drift',
    on: ['1.8.sdn','3.1.sw','3.1.prod','3.5.gui','5.1.changed','5.1.impl'],
    lesson: 'In software-defined networking, a controller can distribute policy to forwarding devices. An edit made at the wrong graphical interface may disappear on synchronization. Establish who owns the policy before arranging the change.',
    experiment: 'Push a local configuration to a controller-owned switch. Watch the next sync and compare software and policy versions.',
    takeaway: 'Compare the last known good revision with the timeline. Identify who has authority to apply the fix. A staged draft cannot change production traffic.',
    notes: ['SDN GUI', 'The control plane decides how to forward traffic. The data plane carries it. A GUI can belong to the controller or to the individual switch. Use the inventory to identify the authoritative system.'],
    trials: [
      [{gui:'Device GUI'},3,'Use the switch’s local interface. Will the approved reservation survive synchronization?', 'The controller still holds the new default queues. Its next synchronization restores that policy.'],
      [{publish:false},2,'Leave the approved rollback in draft. Is the selected software release still correct?', 'The requested image and the applied queue policy have separate versions. The missing production change affects the queues.'],
    ],
    make: release,
  },
  {
    id: 'F102', title: 'Who filled the link?', district: 'data', tool: 'Telemetry replay', practical: 'snmp-plan',
    on: ['3.2.mib','3.2.comm','3.2.flow','3.2.perf','3.2.snmp','3.2.alert'],
    lesson: 'The management information base (MIB) describes objects a monitoring system can read. A counter increases over time. Its difference across a known interval gives a rate. Flow data can then identify the largest contributor.',
    experiment: 'Switch to the other direction. Compare the measured rate with the original alert threshold.',
    takeaway: 'Match the object, direction and interval before deciding that load changed. A protected SNMP session and a useful alert threshold solve separate problems.',
    notes: ['MIB SNMP', 'In and out are relative to the measured interface. HC identifies high-capacity counters. Older SNMP community strings do not protect the traffic. This site uses SNMPv3 with authentication and privacy.'],
    trials: [
      [{counter:'ifHCInOctets'},2,'Read input instead of output. Does the configured alert still represent the requested margin?', 'Input averages only 80 Mb/s. The 700 Mb/s threshold was calculated using the busy output side.'],
      [{access:'v2c community'},3,'Switch to community-based polling. Does the archived flow summary still identify Imaging as the main contributor?', 'Changing poll authorization does not alter the saved flow record. The privacy requirement now fails.'],
    ],
    make: trend,
  },
  {
    id: 'F103', title: 'Two reports and a move', district: 'security', tool: 'Protective work queue', practical: 'harden-switch',
    on: ['4.2.hop','4.2.flood','4.3.portsec','5.1.impl'],
    lesson: 'A forwarding table under pressure and a failed VLAN boundary call for different controls. Check the supplied effect and the change record before treating a movement of addresses as an incident.',
    experiment: 'Return the table incident to service. Compare the release decision with the work order that is still open.',
    takeaway: 'Separate an approved change from unexpected behavior. Match the safeguard to the reported effect. A request to review policy does not clear a confirmed incident.',
    notes: ['MAC VLAN', 'MAC flooding can overwhelm a forwarding table. VLAN hopping crosses an intended VLAN boundary. A planned move of addresses during failover can be normal. These are confirmed case records.'],
    trials: [
      [{hold:'Return to approved service'},2,'Release file A before review. Does the release follow policy?', 'File A is a confirmed table incident. The response lead must clear it before release.'],
      [{second:'Review source limits'},1,'Assign file B to the address review team. Does file A still have the right work order?', 'File A still goes to the table team. File B is a separate segmentation problem.'],
    ],
    make: switchingAlerts,
  },
  {
    id: 'F104', title: 'What can we prove?', district: 'ward', tool: 'Independent evidence', practical: 'evidence-desk',
    on: ['4.2.arps','4.2.onpath','5.1.changed','5.1.impl'],
    lesson: 'An ARP announcement claims a local mapping. An on-path intermediary handles traffic between other parties. A changed address may be legitimate, and a false claim alone does not prove that anyone intercepted traffic.',
    experiment: 'Treat an approved replacement as evidence of interception. Compare the conclusion with the independently verified record.',
    takeaway: 'Record the strongest conclusion supported by independent evidence. Keep a claim about a local address separate from a claim about the rest of the path.',
    notes: ['ARP MAC', 'Compare the observed hardware address, the last approved binding and the change record. A confirmed interception elsewhere on the path can leave the local cache unchanged.'],
    trials: [
      [{path:'Yes'},2,'Report confirmed interception based on the changed cache alone. Does the report support that conclusion?', 'The change was authorized and the independent record confirms the scheduled replacement.'],
      [{group:'Security review'},1,'Escalate the scheduled change. Does the replacement still match the approved binding?', 'The chosen handover team does not change the hardware identity in the signed change log.'],
    ],
    make: intercept,
  },
  {
    id: 'F105', title: 'The relief meeting', district: 'clinic', tool: 'Recovery tabletop', practical: 'dr-plan',
    on: ['3.3.tabletop','4.1.vuln','4.1.threat','4.1.cia','4.1.risk'],
    lesson: 'A tabletop exercise lets a team practice roles, assumptions and timing without changing a live system. Name the event, identify the condition that makes it harmful and trace the direct impact to a protection goal.',
    experiment: 'Keep the timeline intact but replace the discussion with an outage. Read the authorization check.',
    takeaway: 'A tabletop can reveal missing ownership and poor assumptions. Actual failover performance still needs a separately planned technical test.',
    notes: ['CIA RTO', 'Confidentiality protects against unwanted disclosure, integrity against unwanted changes and availability against loss of service. A discussion deadline measures the response process, not actual recovery time.'],
    trials: [
      [{cia:'Availability'},2,'Is a visitor reading a private printout primarily an availability failure?', 'The record is still available. The direct harm is disclosure to someone who should not see it.'],
      [{run:'Run a live outage'},4,'Switch the activity to a live cut. Does the written calculation of the decision deadline still agree?', 'The deadline is unchanged. The new activity violates the tabletop rules.'],
    ],
    make: exercise,
  },
];
