// Incident review uses fixed, already-collected evidence. The only
// operations are defensive decisions on local case records.
import { walk, note } from './signals.js';
import { check, number, pick, toggle, records, table } from './instruments.js';

function edge(n) {
  const furniture = ['single terminal','terminal and phone','two terminals and a phone'];
  const count = 1 + n % 3, vlan = 50 + 3 * n;
  const focus = n % 2 ? 'VLAN boundary' : 'MAC table pressure';
  return {
    ticket: 'A switch alarm and a segmentation exception arrived together. Match the priority report to the evidence and restore the edge baseline without cutting off approved users.',
    facts: [['Desk ' + (211+n), 'Access VLAN ' + vlan + ', ' + furniture[count - 1] + '. The voice profile is already assigned.'],
      ['Approved baseline','Fixed access role. Disable automatic trunk negotiation. Limit learned addresses to the number of enrolled devices. Report unexpected addresses.'],
      ['Priority','Open the incident file and use the time of the first alert. Treat the second finding separately.']],
    fields: [
      pick('first','First finding',['Unclassified','VLAN boundary','MAC table pressure'],'Unclassified',focus),
      pick('role','Port role',['Automatic','Static trunk','Fixed access'],'Automatic','Fixed access'),
      number('vlan','Data network',1,4094,1,vlan),
      number('max','Learned address limit',1,32,20,count),
      toggle('notice','Report excess identities',false,true)],
    read(c) {
      const pressure = 'Forwarding table near capacity · unusual address growth';
      const boundary = 'Policy exception · edge negotiated a trunk · VLAN scope under review';
      const noTrunk = c.role === 'Fixed access';
      const user = noTrunk && c.vlan === vlan && c.max >= count;
      return {
        get follow() {
          return walk(this.tests,
            ['Alerts',
              note('Order of events','First report','Later report',n%2?boundary:pressure,
                'Use alert times to set the order. The count of learned addresses and the negotiated VLAN role describe different properties of one port.'),
              [0,'First timestamp',c.first,'Unexpected address growth puts pressure on the forwarding table. An unapproved trunk changes the network boundary. Investigate each finding separately.']],
            ['Edge',
              [1,c.role,'VLAN '+c.vlan,'A fixed user-facing role prevents this socket from becoming a general trunk. The phone already has a separate voice profile.'],
              [2,c.max+' permitted',count+' enrolled','Set the identity limit from the enrolled inventory and record excess arrivals. A cap alone may leave the next shift without evidence.'],
              [3,'Desk','Assigned network','Prove that all approved devices can reconnect. It is possible to eliminate the alarm by interrupting legitimate service.']]
          );
        },
        diagram: records('Incident file · read-only evidence',
          ['Timeline','07:14  ' + (n%2 ? boundary : pressure), '07:19  ' + (n%2 ? pressure : boundary)],
          ['Proposed edge','Mode · ' + c.role, 'Users · ' + count, 'Limit · ' + c.max, 'VLAN · ' + c.vlan]),
        tests: [
          check('Earliest finding',c.first === focus,c.first,'Read the first timestamp. Unusual MAC growth suggests table pressure. An unexpected trunk changes where multiple VLANs can travel.'),
          check('Segment boundary',noTrunk && c.vlan === vlan,c.role + ' · VLAN ' + c.vlan,'An ordinary desk needs a fixed access assignment. A trunk at an unapproved boundary creates a VLAN hopping risk.'),
          check('Address control',c.max === count && c.notice,c.max + ' devices · ' + (c.notice?'reporting':'no report'),
            'Limit identities to the approved device count. A sudden increase warrants investigation for a fault or MAC flooding. Keep an audit trail.'),
          check('Desk continuity',user,user ? 'All assigned devices at work' : 'Device or network unavailable','An overly low limit can silence the phone or workstation. Preserve every enrolled client.'),
        ],
      };
    },
  };
}

function trust(n) {
  const gateway = '02:19:31:40:' + (21+n) + ':01', other = '02:19:31:40:' + (21+n) + ':08';
  const dns = '192.0.2.' + (55+n), local = n % 2 === 0;
  const transport = n % 3 === 1 ? 'DoH' : 'DoT';
  const server = 'resolver-' + (n+3) + '.hmn.test';
  const macAlert = 'Address binding review', dnsAlert = 'Resolver integrity review';
  return {
    ticket: 'The security team supplied a gateway binding and a DNS validation report. Separate a bad neighbor entry from a bad name answer, preserve the evidence and restore the approved resolver policy.',
    facts: [['Asset record','The gateway’s registered MAC is ' + gateway + '. No router change was approved.'],
      ['Name register','The signed scheduling record points to ' + dns + '. A trusted validator must reject bogus signed data.'],
      ['Resolver','Use ' + server + ' with ' + (transport==='DoH' ? 'DNS over HTTPS' : 'DNS over TLS') + '. Leave endpoint evidence intact for the incident response team.']],
    fields: [pick('review','Escalation',['None',macAlert,dnsAlert],'None',local ? macAlert:dnsAlert),
      pick('resolver','Managed resolver',['Old resolver','Personal resolver',server],'Old resolver',server),
      pick('channel','DNS transport',['Plain DNS','DoH','DoT'],'Plain DNS',transport),
      toggle('validate','Require DNSSEC validation',false,true),
      pick('hold','Response',['Clear records immediately','Preserve and quarantine affected component','Ignore warning'],'Ignore warning','Preserve and quarantine affected component')],
    read(c) {
      const evidence = c.hold === 'Preserve and quarantine affected component';
      const path = c.resolver === server && c.channel === transport;
      const finding = c.review === (local ? macAlert : dnsAlert);
      return {
        get follow() {
          return walk(this.tests,
            ['Triage',
              note('Neighbor','Recorded gateway','Observed address',gateway+' / '+(local?other:gateway),
                'Compare the hardware binding with the asset sheet. A local gateway discrepancy and an incorrect DNS answer have different owners.'),
              [0,'Local finding','Resolver finding','Use both reports when selecting a team. The local table describes the first hop. The validator describes the signed DNS answer.',
                local?'A '+dns+' · secure':'A 192.0.2.220 · bogus'],
              [3,'Supplied records','Response team','Preserve the original observations for investigation. Follow the approved isolation process without erasing evidence.']],
            ['Name service',
              [1,c.resolver,c.channel,'Use the approved resolver through its enrolled transport. A protected channel controls who can observe the exchange in transit.'],
              [2,'Signed response','Validator','DNSSEC validation checks the authenticity and integrity of signed data. This remains a separate requirement even over a protected channel.']]
          );
        },
        diagram: records('Supplied incident record',
          ['Neighbor','Gateway address · 10.5.' + (4+n) + '.1','Observed MAC · ' + (local ? other:gateway),'Inventory MAC · ' + gateway],
          ['Name service','Expected A · ' + dns, 'Observed A · ' + (local ? dns:'192.0.2.220'), 'Validation · ' + (local ? 'Secure':'Bogus')],
          ['Policy trial','Transport · ' + c.channel, 'Bogus fixture · ' + (c.validate?'Rejected':'Not checked')]),
        tests: [
          check('Triage',finding,c.review,'Compare the gateway’s local address binding with inventory and the DNS answer with the signed record. Report the layer of the mismatch.'),
          check('Resolver connection',path,c.resolver + ' · ' + c.channel,'Use the approved endpoint and encrypted transport. DoH carries DNS over HTTPS. DoT uses a dedicated TLS transport.'),
          check('Answer validation',c.validate,c.validate ? 'Bogus data rejected' : 'Unchecked answer',
            'Transport encryption protects a connection to the resolver. DNSSEC checks the origin and integrity of signed DNS data.'),
          check('Incident hold',evidence,c.hold,'Preserve the supplied evidence, escalate and follow the approved isolation process. A mismatch alone does not establish attacker intent.'),
        ],
      };
    },
  };
}

function intake(n) {
  const reports = [
    ['A suspicious sign-in email was forwarded unopened.', 'Report message through security channel', 'Phishing'],
    ['Printed contact lists were found in an open waste bin.', 'Secure papers and notify privacy lead', 'Discarded records'],
    ['A visitor saw a staff sign-in over the operator’s shoulder.', 'Protect account and screen privacy', 'Shoulder surfing'],
    ['Endpoint protection confirmed malicious software on a cart.', 'Isolate cart and alert response team', 'Malware'],
  ];
  const order = [n%4, (n+1+Math.floor(n/4))%4];
  order.push([0,1,2,3].find(i=>!order.includes(i) && i !== (n+3)%4));
  const picks = ['Leave pending',...reports.map(r=>r[1])];
  const incident = 'IR-' + (431+n);
  return {
    ticket: 'The morning team handed over three separate reports. Route each one to the right first response and preserve the original notes. Only the response team can clear an incident.',
    facts: [['Report set',incident + ' · open each caller’s note on the incident desk.'],
      ['Procedure','Keep the original messages and timestamps with their case IDs. Do not open links, discard evidence or return a flagged device to service.'],
      ['Protection','Limit exposure immediately. Escalate a credential observation to account support, visible personal records to privacy, and a confirmed device alert to incident response.']],
    fields: [...order.map((_,i)=>pick('r'+i,incident + ' / ' + (i+1),picks,picks[0],reports[order[i]][1])),
      pick('notes','Records',['Replace originals','Keep originals and timestamps','Delete after review'],'Delete after review','Keep originals and timestamps')],
    read(c) {
      return {
        get follow() {
          return walk(this.tests,
            ...order.map((j,i)=>['Caller '+(i+1),
              note('Original statement',incident+' / '+(i+1),'07:'+(22+i*4),reports[j][0],
                'Read the first-hand statement before deciding what needs protection. Each report has its own evidence and owner.'),
              [i,reports[j][2],'First response',[
                'Keep the message unopened and route it through the security reporting process so the original is available.',
                'Secure the exposed paper records and involve the privacy lead. Electronic protections do not cover discarded printouts.',
                'Protect the observed account and review screen privacy. An observation is enough to escalate even before misuse is confirmed.',
                'Follow the approved device isolation procedure and escalate to response staff. Preserve the finding for further review.',
              ][j]],
              [3,'Original time','Case history','Retain the original statement and timestamp alongside the selected action. A summary alone loses evidence needed for correlation.']])
          );
        },
        diagram: records('Incident desk · supplied statements',...order.map((j,i)=>['Caller ' + (i+1),incident + '/' + (i+1),'07:' + (22+i*4),reports[j][0], 'Response · ' + c['r'+i]])),
        tests: [
          ...order.map((j,i)=>check('Report ' + (i+1),c['r'+i]===reports[j][1],c['r'+i],
            'Read caller ' + (i+1) + ' separately. Identify the exposed object or account. Choose the action that limits that particular exposure.')),
          check('Case history',c.notes==='Keep originals and timestamps',c.notes,'An incident summary is useful alongside the original record. Preserve both timestamps and content under the case policy.'),
        ],
      };
    },
  };
}

function privacy(n) {
  const age = 30 + 5*n, duration = 90 + 10 * (n%3);
  const items = [age, duration - 2,duration+1,duration+9];
  const method = 'Provider tokens only';
  const source = 'REG-' + (210+n);
  return {
    ticket: 'Release a payment reconciliation export and apply the approved data-retention schedule to an EU registration archive. Keep the two policies separate.',
    facts: [['Payment desk','This merchant uses a PCI DSS program. The local reporting contract allows only approved provider tokens, with no account numbers or card verification codes.'],
      ['Privacy office',source + ' · our GDPR retention schedule for this processing purpose is ' + duration + ' days. Remove expired rows starting on day ' + duration + '. No holds apply.'],
      ['Next review','The youngest batch is ' + age + ' days old. Schedule its deletion for the exact number of days remaining.'],
      ['Storage','Enable approved encryption at rest on both the live volume and snapshots. Transport is already encrypted.']],
    fields: [pick('export','Payment export',['Include card numbers','Include verification codes',method],'Include card numbers',method),
      number('retention','Retention period',1,365,365,duration,'days'),
      number('due','Youngest batch · delete in',0,365,7,duration-age,'days'),
      toggle('volume','Protect live disk',false,true), toggle('backup','Protect snapshots',false,true)],
    read(c) {
      const saved = items.filter(t=>t<c.retention);
      return {
        get follow() {
          return walk(this.tests,
            ['Data copies',
              [0,'Payment desk','Export','The reporting contract needs a provider token to reconcile the payment. Exclude unnecessary payment details before creating a new copy.'],
              [3,'Volume','Snapshots','Transport protection ends at the endpoints. Check stored data and each retained copy independently.']],
            ['Expiry',
              note('Recorded ages',source,'Retention rule',items.join(' · ')+' days',
                'Use the privacy office’s schedule for this processing purpose. The number of days here is a local requirement.'),
              [1,c.retention+' days','Saved rows','At the threshold a batch expires. Retain rows strictly younger than the approved period and review the deleted count.'],
              [2,age+' days old',duration+' day limit','Subtract the age already accumulated. Starting a new full interval today would retain the existing batch for too long.',
                duration+' − '+age+' = '+(duration-age)+' days']]
          );
        },
        diagram: table(['Batch','Age in days','Proposed action'],items.map((days,i)=>[source + '-' + (i+1),days,days<c.retention?'Keep':'Delete'])),
        tests: [
          check('Payment minimization',c.export===method,c.export,'Follow the merchant’s approved token workflow. Keep raw payment data and verification codes out of this report.'),
          check('Retention schedule',c.retention===duration,c.retention + ' days · ' + saved.length + ' batches retained','Use the policy supplied by the privacy office. The period is specific to this purpose. GDPR does not prescribe one duration for all records.'),
          check('Next deletion',c.due===duration-age,'Day ' + (age+c.due) + ' of batch life','Subtract the current age from the local retention period. Delete when the threshold is reached.'),
          check('Stored copies',c.volume && c.backup,'Live ' + (c.volume?'protected':'clear') + ' · snapshots ' + (c.backup?'protected':'clear'),
            'TLS protects transport. Protect every stored copy independently, including backups and snapshots.'),
        ],
      };
    },
  };
}

function exposure(n) {
  const names = ['Clinic desk','Branch relay','Voice gateway'];
  const idx = n%3;
  const count = [2,1,3][n % 3];
  const plans = [
    [4,5,25,'Expired support','Vendor replacement'],
    [3,4,20,'Old OS','Apply reviewed update'],
    [2,3,15,'Failed redundancy test','Restore redundant feed'],
  ].map(([p,i,d,issue,fix],j)=>({asset:names[(idx+j)%3],p,i,d:d+n,issue,fix}));
  const window = plans.slice(0,count).reduce((s,r)=>s+r.d,0);
  const list = [...plans].sort((a,b)=>a.asset.localeCompare(b.asset));
  const controls = ['Acknowledge only',...plans.map(r=>r.fix)];
  return {
    ticket: 'Prioritize safeguards for the last change window. Remove the most exposure within the time budget. Record any outstanding actions and keep time for validation.',
    facts: [['Review ' + (91+n),'The columns are estimated likelihood, business impact, and minutes to complete the approved change. The review team supplied the values.'],
      ['Scoring','Priority score = likelihood × impact. Protect each selected asset with its approved action. The trial credits the full score for an appropriate action only.'],
      ['Window',window + ' minutes for changes. Address the highest score first and maximize the sum covered. Budget another ' + (8+n) + ' minutes separately for end-user validation.'],
      ['Procedure','Select “Defer and record” for remaining work. The approved treatments are replacement for unsupported gear, an update for the old OS and a redundant feed for failed resilience.']],
    fields: [pick('first','First asset',['No priority',...names],'No priority',plans[0].asset),
      ...list.map((r,i)=>pick('a'+i,r.asset,['Defer and record',...controls],controls[0],plans.indexOf(r)<count ? r.fix : 'Defer and record')),
      number('minutes','Total booked window',1,200,10,window+8+n,'min')],
    read(c) {
      const handled = list.filter((r,i)=>c['a'+i]===r.fix);
      const bad = list.filter((r,i)=>c['a'+i]!==r.fix && c['a'+i]!=='Defer and record');
      const cost = handled.reduce((s,r)=>s+r.d,0);
      const score = handled.reduce((s,r)=>s+r.p*r.i,0);
      const best = plans.slice(0,count).reduce((s,r)=>s+r.p*r.i,0);
      return {
        get follow() {
          return walk(this.tests,
            ['Priority',
              ...list.map(r=>note('Estimate',r.asset,r.issue,r.p+' × '+r.i+' = '+r.p*r.i+' points',
                'Multiply the assigned likelihood by the impact. This is the review team’s ranking scale. A score is not a predicted dollar loss.')),
              [0,c.first,'First change','Compare the resulting scores before choosing the first asset. The work list is printed in alphabetical order.']],
            ['Release',
              [1,'Selected fixes','Approved actions','Match each safeguard to the actual problem. Record anything deferred so the next team can pick it up.'],
              [2,cost+' min',window+' min limit','Add the time and score of the approved actions. Compare combinations that fit the window to find how much exposure can be addressed.',
                'Completed controls · '+handled.length+' of '+list.length],
              [3,'Changes','Validation','The checkout reserve is separate from the repair window. Include both when booking the full operation.',
                window+' + '+(8+n)+' = '+(window+8+n)+' min']]
          );
        },
        diagram: table(['Asset','Finding','Likelihood','Impact','Minutes'],list.map(r=>[r.asset,r.issue,r.p,r.i,r.d])),
        tests: [
          check('Top priority',c.first === plans[0].asset,c.first,'Multiply likelihood by impact for each row. Apply the largest product first.'),
          check('Appropriate treatment',bad.length===0,bad.length ? 'Review ' + bad.map(r=>r.asset).join(', ') : 'Actions or recorded deferrals',
            'Choose the approved control for each finding. Record a deferral explicitly when it will not fit.'),
          check('Window coverage',cost<=window && score===best,score + ' points · ' + cost + ' of ' + window + ' min',
            'Compare combinations within the change budget. Replacing one large exposure with several small ones is useful only if the total covered improves.'),
          check('Final checkout',c.minutes === window+8+n,c.minutes + ' min booked','Add the separate validation allowance to the authorized change window. Recheck the service and document residual risk.'),
        ],
      };
    },
  };
}

export const INCIDENT_DESK = [
  {
    id: 'F86', title: 'The first alarm', district: 'security', tool: 'Edge protection review', practical: 'harden-switch',
    on: ['4.2.hop','4.2.flood','4.3.portsec','5.3.vlan','3.2.alert'],
    lesson: 'A VLAN boundary alert concerns which networks can cross a port. A MAC table alarm concerns how many identities a switch has learned. Read the chronology and investigate both without assuming a cause.',
    experiment: 'Keep the correct role but reduce the identity limit below the number of enrolled desk devices.',
    takeaway: 'The first alert guides triage. Restore the access boundary and cap unexpected learning, then check that every authorized user still has service.',
    notes: ['MAC VLAN CAM', 'VLAN hopping is unauthorized access across a VLAN boundary. MAC flooding places pressure on forwarding table capacity. A configuration mistake or equipment fault can produce similar symptoms. Confirm with inventory and alerts.'],
    trials: [
      [{ role: 'Automatic' }, 1, 'Restore automatic trunk negotiation at the desk. Is the access boundary fixed?', 'The role is no longer explicitly limited to the approved access VLAN. The approved baseline requires a fixed role.'],
      [{ max: 12 }, 3, 'Leave room for twelve identities at the single terminal. Can the approved terminal still work?', 'It can connect. The excessive allowance still violates the edge control.'],
    ],
    make: edge,
  },
  {
    id: 'F87', title: 'Check the binding', district: 'ward', tool: 'Integrity evidence', practical: 'evidence-desk',
    on: ['4.2.arpp','4.2.arps','4.2.dnsp','4.2.onpath','3.4.dnssec','3.4.doh','5.5.arp','5.1.doc'],
    lesson: 'ARP relates a local IP address to a hardware address. DNS relates a name to a record. A false binding at either layer can redirect traffic. Identify which reference no longer agrees before deciding how to respond.',
    experiment: 'Keep encrypted resolver transport while dropping validation. Inspect the supplied bogus-record test.',
    takeaway: 'Compare independent trusted records. Protecting the connection to a resolver and validating signed DNS answers address different problems.',
    notes: ['ARP MAC DNSSEC DoH DoT', 'A false ARP claim is spoofing. A cache containing a false binding may be poisoned. DNS poisoning concerns false name data. Either can raise concern about an on-path observer, but a mismatch alone does not establish interception.'],
    trials: [
      [{ validate: false }, 2, 'Use the encrypted resolver with DNSSEC validation off. Does the validation fixture reject the bogus signed data?', 'The encrypted connection alone does not validate the origin of the DNS record.'],
      [{ channel: 'Plain DNS' }, 0, 'Change the resolver transport. Does the original gateway mismatch still warrant the same review?', 'The supplied incident record has a gateway MAC mismatch. The new policy affects resolver privacy, a separate issue.'],
    ],
    make: trust,
  },
  {
    id: 'F88', title: 'Three voices', district: 'security', tool: 'Response handoff', practical: 'evidence-desk',
    on: ['4.2.phish','4.2.dump','4.2.surf','4.2.malware','5.1.users','5.1.multi','5.1.doc'],
    lesson: 'A convincing email, exposed papers, a visible sign-in and a device alert call for different first actions. Identify what could be exposed. Contain that exposure and keep the original reports.',
    experiment: 'Route the suspicious message to the paper-records team. Check which other reports are still handled correctly.',
    takeaway: 'Keep the cases separate. A report can warrant protection and escalation before the team has established whether anyone used the exposed information.',
    notes: ['CIA MFA', 'Phishing uses a deceptive message. Dumpster diving concerns discarded information, while shoulder surfing involves seeing someone’s private actions. A confirmed malware notice concerns a device. Keep evidence and follow the site response plan.'],
    trials: [
      [{ r0: 'Secure papers and notify privacy lead' }, 0, 'Use the paper exposure procedure for the unopened email. Did the message reach security?', 'The email belongs in the approved reporting channel without opening the link. Securing physical papers addresses a different exposure.'],
      [{ notes: 'Replace originals' }, 1, 'Replace the original notes. Are the contact lists still assigned to the right response?', 'The paper-record response remains correct. The original evidence and timestamps are now missing.'],
    ],
    make: intake,
  },
  {
    id: 'F89', title: 'Only what we need', district: 'public', tool: 'Retention ledger', practical: 'access-design',
    on: ['4.1.rest','4.1.pci','4.1.gdpr','4.1.least','4.1.transit'],
    lesson: 'The merchant’s payment controls and the privacy office’s retention schedule both apply. A token can keep raw payment data out of a report. Encryption at rest must cover stored copies as well as the live volume.',
    experiment: 'Keep the live disk protected but leave snapshots in the clear. Read the stored-copies check.',
    takeaway: 'Follow the specific data purpose and approved retention schedule. Protect every stored copy. These local controls alone cannot establish regulatory compliance.',
    notes: [['PCI DSS', 'GDPR', 'TLS'], 'PCI DSS concerns payment account data. GDPR concerns personal data and includes storage limitation. The approved deletion schedule here belongs to this organization. Encrypted transport protects the transfer, while disk and snapshot controls protect stored copies.'],
    trials: [
      [{ backup: false }, 3, 'Leave the snapshot unprotected while encrypting the live disk. Are all stored copies covered?', 'An independently stored snapshot needs its own approved protection. The encrypted network path does not cover a stored copy.'],
      [{ retention: 365 }, 0, 'Retain the registry for a year. Is the payment export still limited to tokens?', 'The payment choice has not changed. The registration archive is now keeping data past its local deadline.'],
    ],
    make: privacy,
  },
  {
    id: 'F90', title: 'Before sunrise', district: 'security', tool: 'Risk and change register', practical: 'change-request',
    on: ['4.1.risk','4.1.vuln','4.1.exploit','4.1.threat','3.1.change','5.1.plan','5.1.verify','5.1.doc'],
    lesson: 'A threat is a potential cause of harm. A vulnerability is a weakness. An exploit takes advantage of a weakness. Risk also depends on the likelihood and consequences of harm. Use the supplied estimates to plan the change window.',
    experiment: 'Defer the largest exposure. Compare available minutes with the total score covered.',
    takeaway: 'State how you prioritized the work, which risk remains and when you will verify the result. The local scores aid ranking and are not probabilities or a promise of safety.',
    notes: ['CVE CIA SLA', 'An identified weakness does not show that anyone exploited it. The review team supplies ordinal likelihood and impact values. Here a 4 × 5 issue ranks above a 3 × 4 issue. Operational time and remaining exposure still matter.'],
    trials: [
      [{ a1: 'Defer and record' }, 2, 'Defer the unsupported clinic desk. Does the change set cover the maximum score available?', 'That removes a 20-point treatment. Deferral helps document the remaining risk, but the approved time would have allowed treatment.'],
      [{ minutes: 45 }, 1, 'Book only the 45 minutes of changes. Are the selected treatments themselves still appropriate?', 'The treatments still match their findings. The missing eight minutes leave no time for the required test.'],
    ],
    make: exposure,
  },
];
