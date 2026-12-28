// R111–R115. Risk review, Handling alerts, Privacy, Tabletop.
import { siteLab } from '../field.js';

export function continuity(n) {
  const { pick, next, read, plan, rotated }=siteLab(n);
  const assets=['Records','Dispatch','Orders'], rank=rotated(assets,n);
  const l=3+n%3, consequence=4+n%2;
  const score=id=>id===rank[0]?[l,consequence]:id===rank[1]?[2,4]:[1,5];
  const priority=['Confidentiality','Availability','Integrity'];
  const harm=['disclosure of private files','loss of service','unapproved order changes'];
  const decision=priority[assets.indexOf(rank[0])], main=l*consequence;
  const reports=['Suspected exposure','Confirmed incident','Planned test'];
  const findings=['A missing control is confirmed. No misuse appears in the preserved records.',
    'An independent investigation confirms exploitation of the missing control and unauthorized use.',
    'A signed exercise identifier matches the activity, timing and scope. There is no independent incident indication.'];
  const unit=pick(reports,1), level=reports.indexOf(unit);
  const ticket=731+n, expiry=15+n;
  const disposal=['Locked destruction bin','Open recycling','Desk drawer'];
  const screens=rotated(['Desk A','Desk B','Desk C'],n);
  const forms=6+n, bins=2+n%3;
  const allowed=25+n, delay=allowed-6, startup=10+n%3, lost=2+n%4;
  const restored=n%3===1?allowed+3:allowed-2, age=n%3===2?lost+1:lost-1;
  const pass=restored<=allowed&&age<=lost;
  const records=['Discussion','Timed validation','Planned target'], actions=['Release','Remediate and retest'];
  return plan('Branch clinic','Rehearse the response plan',`Safety review ${n+1}`,
    'The walk-through before opening','Schedule the most important control, sort the incident report, protect the front desk and decide whether the recovery exercise permits opening.',
    ['Risk board','Duty officer','Reception','Recovery team'],[
      {
        title:'One crew, three risks',points:'4.1.risk 4.1.vuln 4.1.threat 4.1.cia 5.1.plan',
        caller:'Choose the first work order for the control team. Calculate its local priority score and record the primary service property at risk.',
        contract:`Use the clinic’s ranking rule, likelihood × impact. Assign the only available crew to the largest score, record the initial score and set the primary protection objective. The planned control reduces that likelihood to 1. Reassess the remaining risks.`,
        idea:'A threat could harm an asset. A vulnerability is a weakness it might take advantage of. Risk considers how likely the harm is and how severe it would be. Confidentiality protects access to information, integrity protects correctness and availability protects use of the service.',
        walk:'Multiply the two ratings for each asset and compare products. Match the harm on the selected row to the primary objective. Check how much risk remains when its likelihood falls to 1.',
        fields:[['crew','First work order',rank[0],rank[1],assets],['score','Initial score',main,l+consequence,1,25],['goal','Protection objective',decision,next(priority,decision),priority]],
        tests:[
          read('Risk register','Approved local ratings','Highest product receives the crew',c=>[c.crew===rank[0],
            'Asset · likelihood × impact · harm\n'+assets.map((a,j)=>`${a} · ${score(a).join(' × ')} · ${harm[j]}${a===c.crew?' ← first':''}`).join('\n'),
            'Use the documented scale for this clinic. Other organizations may assess risk differently.']),
          read('Control benefit','Highest risk before and after','Record the original highest score',c=>[c.score===main,
            `Highest pair ${l} × ${consequence} · filed ${c.score}\nAfter control 1 × ${consequence} · other work remains at 8 and 5`,
            'A control lowers risk. Reassess the next priority after it takes effect.']),
          read('Impact classification','Highest risk scenario','Primary objective fits the projected harm',c=>[c.goal===decision,
            `Primary harm · ${harm[assets.indexOf(rank[0])]}\nObjective · ${c.goal}`,
            'A loss of access, a change to information and unwanted disclosure call for different protection goals.']),
        ],
        sketch:(c,{box,bar})=>box('Projected scores after allocation',assets.map(a=>bar(a,(c.crew===a?1:score(a)[0])*score(a)[1],25,'points',c.crew===a?2:1)).join('')),
      },
      {
        title:'A weakness or an incident?',points:'4.1.exploit 4.1.vuln 4.1.threat 5.1.gather 5.1.doc',
        caller:'Route a saved report using the evidence already collected. Keep the original record and put the follow-up on the correct clock.',
        contract:`Ticket ${ticket} arrived at minute ${expiry} of the exercise. Confirmed incidents require response in 5 minutes. A suspected exposure gets 30. A matched planned test is reviewed in 60. Set the latest permitted absolute minute. All three routes preserve evidence.`,
        idea:'A weakness creates exposure. An exploit takes advantage of a weakness. The existence of a weakness alone does not establish that someone used it. Check independent findings and the exercise register before labeling an incident.',
        walk:'Read the investigation finding. Choose the matching queue, then add that queue’s response interval to the arrival time. Compare the new deadline with the evidence record.',
        fields:[['queue','Report category',unit,next(reports,unit),reports],['time','Due at exercise minute',expiry+[30,5,60][level],expiry,0,150]],
        tests:[
          read('Investigation finding','Signed safety report','Keep unconfirmed and confirmed events separate',c=>[c.queue===unit,
            `${ticket} · ${findings[level]}\nFiled · ${c.queue}`,
            'Use the facts in the investigation. Preserve the distinction between potential and observed harm.']),
          read('Dispatch clock','Validated reporting rule','Correct deadline from the original arrival',c=>[c.time===expiry+[30,5,60][level],
            `Arrival minute ${expiry} · reporting allowance ${[30,5,60][level]} min\nDue at minute ${c.time} · elapsed ${c.time-expiry} min`,
            'A duration and an absolute time are different entries on the duty board.']),
        ],
      },
      {
        title:'The public sight line',points:'4.2.surf 4.2.dump 4.1.cia 4.1.locks',
        caller:'Move the registration screen out of public view. Route expired paper through approved disposal and reserve enough sealed containers for this shift.',
        contract:`No visitor in the queue or lobby may see the screen. The operator needs a clear view. All ${forms} paper packets are approved for secure destruction. Each locked container holds ${bins} packets. Request the fewest whole containers.`,
        idea:'Shoulder surfing exposes information on a visible display. Discarded documents can expose the same data through dumpster diving. Limit sight lines and maintain secure custody until disposal.',
        walk:'Read each desk’s visibility from both public positions and the operator’s chair. Follow the paper to an approved secure destination. Divide the packets by capacity and round up.',
        fields:[['desk','Screen position',screens[0],screens[1+n%2],screens.slice().sort()],['bin','Disposal route',disposal[0],disposal[1+n%2],disposal],['containers','Containers',Math.ceil(forms/bins),Math.ceil(forms/bins)-1,0,20]],
        tests:[
          read('Floor plan','Recorded visibility test','Operator only',c=>[c.desk===screens[0],
            `Operator sees all three\nQueue sees ${screens[1]} · lobby sees ${screens[2]}\nIn use ${c.desk}`,
            'A position hidden from the queue may still be visible from the lobby.']),
          read('Custody record','Paper workflow','Locked route to approved destruction',c=>[c.bin===disposal[0],
            `${forms} packets → ${c.bin}\n`+['Sealed collection for destruction','Uncontrolled public stream','Still retained on site'][disposal.indexOf(c.bin)],
            'The approved destruction process preserves custody even after the desk is cleared.']),
          read('Collection load','Capacity check','All packets fit with no spare container',c=>[c.containers===Math.ceil(forms/bins),
            `Packets ${forms} · ${bins} per container\nCapacity ${c.containers*bins} · one fewer ${Math.max(0,c.containers-1)*bins}`,
            'A partially filled final container still requires a secure collection slot.']),
        ],
      },
      {
        title:'The first successful transaction',points:'3.3.tabletop 3.3.valid 3.3.rto 3.3.rpo 5.1.verify',
        caller:'The tabletop looked good. Reconcile the hands-on recovery test before the team signs the release.',
        contract:`Service must recover within ${allowed} minutes of disruption. At most ${lost} minutes of records may be lost. Use the measured service result, including validation, and keep the verified data age. Release only if both targets hold.`,
        idea:'A tabletop exercise walks the team through decisions and responsibilities. A validation test runs the recovery and checks its result. RTO limits downtime. RPO limits the age of the last recoverable data at the time of disruption.',
        walk:'Compare the discussion estimate with the timed log. Measure from disruption to the first successful end-to-end transaction. Compare the last good record with the disruption time and check both targets.',
        fields:[['basis','Evidence for release',records[1],records[0],records],['rto','Measured recovery',restored,delay,0,80,'min'],['sign','Release decision',actions[+!pass],actions[+pass],actions]],
        tests:[
          read('Evidence register','Exercise artifacts','Use the completed practical test',c=>[c.basis===records[1],
            `Discussion · team expects ${delay} min\nTimed validation · transactions recorded\nPlanned target · ${allowed} min\nAttached ${c.basis}`,
            'An estimated recovery time is a planning input. Timed transactions show what actually worked.']),
          read('Stopwatch','Validation timeline','Elapsed to first successful transaction',c=>[c.rto===restored,
            `Outage minute ${startup} · server ready ${startup+restored-4} · transaction succeeds ${startup+restored}\nReported ${c.rto} min`,
            'A running server can still have an unavailable application. Include verification time.']),
          read('Release conditions','Time and data checks','Both limits met for release, otherwise schedule a retest',c=>[c.sign===actions[+!pass],
            `Recovery ${restored} min · limit ${allowed}\nOutage at minute ${startup} · last record at ${startup-age}\nData age ${age} min · limit ${lost}\nDecision ${c.sign}`,
            'A failed validation is useful evidence for a new plan. Repeat the test after remediation.']),
        ],
      },
    ]);
}
