// R106–R110. Neighbor records, Name integrity, Path evidence, Decoys.
import { siteLab } from '../field.js';

export function witness(n) {
  const { pick, next, rotated, read, plan }=siteLab(n);
  const macs=['02:2A:11:07:00:14','02:2A:11:07:00:36','02:2A:11:07:00:52'];
  const known=pick(macs), event=next(macs,known), allowed=n%2===0;
  const decisions=['Log handoff','Escalate mismatch','Ignore'];
  const receipt=allowed?decisions[0]:decisions[1];
  const serial=330+n, answer=`192.0.2.${30+n}`, local=`192.0.2.${130+n}`;
  const recent=n%3===0, stale=n%3===1;
  const reasons=['Approved update','Stale cache','Unverified reply'];
  const signal=pick(reasons), code=482+n;
  const target=401+n, session=target+9, normal=n%2===1;
  const actions=['Accept approved path','Hold and escalate','Dismiss all warnings'];
  const response=actions[+!normal], locations=rotated(['Central','North','Harbor']);
  const scope=n%2===0, view=['Honeypot','Honeynet','Production'];
  const paths=['Isolated collector','Public dashboard','Production control'];
  const incident=101+n;
  return plan('The Watch','Reconcile suspicious reports',`Evidence tray ${n+1}`,
    'Two versions of the same night','Match each alert to the independent register. Keep legitimate changes working, refer unexplained observations for investigation and separate decoy alerts from public service incidents.',
    ['Saved observations','Independent record','Triage','Duty officer'],[
      {
        title:'The neighbor changed at midnight',points:'4.2.arps 4.2.arpp 5.5.arp 2.1.fhrp 5.1.changed',
        caller:'A recorded ARP entry for the gateway changed. Reconcile the approved device record with the handoff log before you dismiss or refer the report.',
        contract:`Simulated gateway 192.0.2.1. The local failover design can move that address between two physical interfaces using their own MAC addresses. ${allowed?'A managed change was approved and completed.':'No handoff was approved.'} File the authorized active address and disposition. Do not modify any client cache.`,
        idea:'ARP associates a local IPv4 address with a hardware address. An unexpected mapping can be a symptom of spoofing or cache poisoning. A documented failover can also change a mapping on this design. Some other redundancy protocols keep a virtual MAC stable.',
        walk:'Check the before and after values against the independent controller record. File the authorized active address. Refer unexplained differences without declaring an attack on the strength of one observation.',
        fields:[['approved','Authorized active MAC',allowed?event:known,macs.find(x=>x!==event&&x!==known),macs],['triage','Neighbor report',receipt,decisions[2],decisions]],
        tests:[
          read('Neighbor register','Saved ARP table and handoff record','Record the authorized active gateway',c=>[c.approved===(allowed?event:known),
            `Before ${known}\nObserved ${event}\nController · ${allowed?'handoff completed to '+event:'original remains active'}\nFiled ${c.approved}`,
            'Use the independent inventory to reconcile a disputed observation.']),
          read('Handoff record','Change approval and alert disposition','Document a matched change or refer the discrepancy',c=>[c.triage===receipt,
            `Observed ${event}\nApproved ${allowed?event:known}\nDecision ${c.triage}`,
            'An unapproved change merits investigation. A matching, authorized handoff should stay in the record too.']),
        ],
      },
      {
        title:'A reply with no matching release',points:'4.2.dnss 4.2.dnsp 3.4.auth 3.4.dnssec 5.5.dig',
        caller:'Reconcile an application name with the approved release and a saved resolver verdict. Distinguish a stale but documented answer from one with no trusted source.',
        contract:`The current validated release for chart.clinic.example is ${serial} → ${answer}. Keep this address in the approved record. Use the signed release ledger and expiry time to classify observation ${code}. An unexplained result stays under review.`,
        idea:'DNS spoofing concerns false responses. Cache poisoning concerns incorrect data that persists in a cache. One different answer alone proves neither. Authorized changes, cache lifetime and independent validation matter.',
        walk:'Compare the saved answer with the current release. Check whether a differing address came from a signed prior release still within its cache lifetime. Escalate a bogus or unexplained reply. Record the current approved address.',
        fields:[['record','Approved last octet',30+n,130+n,1,254],['dns','Finding',signal,next(reasons,signal),reasons]],
        tests:[
          read('Release ledger','Independent authoritative record','Approved address matches latest release',c=>[c.record===30+n,
            `Release ${serial} · ${answer}\nFiled 192.0.2.${c.record}`,
            'A directly observed answer is evidence. It does not replace the approved record.']),
          read('Reply timeline','Saved validation and cache interval','Finding accounts for version, time and trust status',c=>[c.dns===signal,
            `Report ${code} · saw ${recent?answer:local}\n`+(recent?`Secure · serial ${serial}`:stale?`Secure prior release ${serial-1} · ${local} · cached for 20 more seconds`:'Bogus verdict · no matching release')+`\nFinding ${c.dns}`,
            'A still-cached prior release may look stale to an operator even while the cache entry remains valid.']),
        ],
      },
      {
        title:'An unfamiliar intermediary',points:'4.2.onpath 4.1.pki 5.1.gather 5.1.doc',
        caller:'A clerk reports an unfamiliar route and a change of issuer. Correlate the correct session with the approved service record and route the report safely.',
        contract:`Correlate the restored session at ${locations[0]}, reference time ${target} s. This sensor reads 9 seconds ahead. A managed intermediary is permitted only with a matching service record and trusted identity. Hold unverified sessions and retain evidence.`,
        idea:'An on-path incident can affect traffic between two parties. A legitimate managed intermediary can also change the visible path. Compare independent identity and route records. An unexpected issuer calls for caution.',
        walk:'Add the sensor offset to the reference time. Select the matching record. Compare the observed intermediary and the approved issuer. Continue only when both match. Leave all trust checks enabled.',
        fields:[['time','Sensor timestamp',session,target,300,600,'s'],['action','Session decision',response,actions[2],actions]],
        tests:[
          read('Evidence join','Synchronized service and sensor logs','Correct site and timestamp attached',c=>[c.time===session,
            `Reference ${locations[0]} ${target} s · sensor +9 s\n${locations[1]} ${target} s\n${locations[0]} ${session} s\nAttached ${c.time} s`,
            'Correlate the same event. A nearby timestamp may belong to a different session.']),
          read('Identity comparison','Approved service record · correlated session','Hold unknown paths and retain approved routes',c=>[c.action===response,
            `Registered intermediary · ${locations[0]} gateway · Civic CA\nObserved · ${normal?locations[0]+' gateway · Civic CA':'unregistered path · issuer unknown'}\nDecision ${c.action}`,
            'Investigate a mismatch before the user proceeds. More evidence is needed to identify the cause.']),
        ],
      },
      {
        title:'A decoy rang the desk',points:'4.1.pot 4.1.net 4.3.trust 3.2.alert',
        caller:'Map the existing decoy alert to the correct monitoring group. Preserve the isolation boundary and forward its record to the private queue.',
        contract:`Event ${incident} came from ${scope?'one isolated decoy host':'a network of three isolated decoys'}. The alert service accepts case IDs equal to the event number plus 500. Only the isolated collector is authorized. Production access remains closed.`,
        idea:'A honeypot is a decoy resource. A honeynet is a network of decoys. Their alerts need context and separation from production. Activity on a decoy alone does not prove an outage of a real service.',
        walk:'Read the registered scope and choose the corresponding monitoring group. Check the collector’s destination. Match the event to its private case number without forwarding the record into the production network.',
        fields:[['scope','Monitoring group',view[+!scope],view[2],view],['sink','Alert destination',paths[0],paths[1+n%2],paths],['caseNo','Private case',incident+500,incident,1,999]],
        tests:[
          read('Asset scope','Existing decoy register','Monitoring group matches recorded scope',c=>[c.scope===view[+!scope],
            `Decoy assets ${scope?1:3} · production assets 0\nGroup ${c.scope}`,
            'One host and a network of decoys use different monitoring groups here.']),
          read('Queue boundary','Alert route test','Notify only the isolated collector',c=>[c.sink===paths[0],
            `Alert → ${c.sink}\n${c.sink===paths[0]?'Private queue reached':'Route crosses boundary'}`,
            'Monitoring data belongs on the approved private path.']),
          read('Ticket join','Private incident register','Event reaches its own case',c=>[c.caseNo===incident+500,
            `Event ${incident} · offset +500\nFiled case ${c.caseNo} · references event ${c.caseNo-500}`,
            'Linking the wrong case can hide the incident from the assigned team.']),
        ],
      },
    ]);
}
