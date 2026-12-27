// R96–R100. Trust chain, Access decision, Key rotation, Data handling.
import { siteLab } from '../field.js';

export function registry(n) {
  const { pick, rotated, read, plan, next }=siteLab(n);
  const today=12+n, dns=`queue${15+n}.clinic.example`, old='legacy.clinic.example';
  const certs=['Leaf H','Leaf J','Leaf P','Leaf U'], named=rotated(certs,n);
  const ca=pick(['Ward CA','Civic CA','Port CA'],Math.floor(n/4));
  const detail={
    [named[0]]:[dns,ca,today+8],
    [named[1]]:[dns,'Self-signed',today+4],
    [named[2]]:[old,ca,today+9],
    [named[3]]:[dns,ca,today-1]
  };
  const levels=['Read queue','Edit queue','Admin console','All apps'], right=pick(levels.slice(0,2));
  const transport=['SSE','SASE','Direct'], wan=n%3===0;
  const profiles=['SSO only','SSO + managed device','Allow by location'];
  const packages=['Encrypted storage','Authenticated transport','Both','Neither'];
  const newKey=31+n, oldKey=newKey-1, volumes=3+n%3, snapshots=2+Math.floor(n/4);
  const center=['East','West','Harbor'], region=pick(center), keep=5+n;
  const outputs=['Raw payment data','Token + minimal ID','Full profile','No receipt'];
  return plan('City Clinic','Protect the appointment desk',`Registration desk ${n+1}`,
    'First patient of the day','Establish trusted service, restrict access to the shift role, check stored and moving data and keep the receipt within the clinic’s handling rules.',
    ['Staff device','Access service','Queue','Backup store'],[
      {
        title:'An identity at the service door',points:'4.1.pki 4.1.selfsig 4.1.transit',
        caller:'Restore the appointment service on its approved name. Keep certificate checking enabled and confirm the served identity and issuing authority.',
        contract:`Staff open ${dns}. Today is day ${today}. All start dates are in the past. Certificates expire at the start of the listed day. The approved trust catalog assigns ${ca} to this service. Clients reject unapproved self-signed leaves.`,
        idea:'A certificate presents a service name and validity interval. Clients check the requested name, dates and a path to a trusted certificate authority. A self-signed certificate needs an explicit trust arrangement.',
        walk:'Compare every leaf with the actual hostname and date first. Follow its issuer to the approved authority in the catalog. Test a valid staff connection and check that an unrelated identity stays untrusted.',
        fields:[['leaf','Service certificate',named[0],named[1+n%3],certs],['authority','Managed trust profile',ca,next(['Ward CA','Civic CA','Port CA'],ca),['Ward CA','Civic CA','Port CA']]],
        tests:[
          read('Certificate inventory','Service identity and dates','Approved issuer, matching name and current leaf',c=>[c.leaf===named[0],
            `${dns} · day ${today} · issuer ${ca}\n`+certs.map(id=>`${id===c.leaf?'→ ':''}${id} · ${detail[id][0]} · ${detail[id][1]} · expires ${detail[id][2]}`).join('\n'),
            'An in-date certificate for a different service still fails the name check.']),
          read('Trust store','Approved reference leaf and an unregistered self-signed control','Clinic chain accepted, unrelated identity refused',c=>[c.authority===ca,
            `Approved ${ca} · active ${c.authority}\nReference leaf ${c.authority===ca?'trusted':'unknown issuer'}\nUnregistered self-signed control refused`,
            'Configure only authorized trust anchors. A certificate warning calls for investigation.']),
          read('Client connection','Full managed-client check','Valid session to the requested service',c=>{
            const [name,issuer,end]=detail[c.leaf];
            const status=name!==dns?'wrong name':today>=end?'expired':issuer!==c.authority?'issuer untrusted':issuer!==ca?'outside policy':'authenticated';
            return [status==='authenticated',`${dns} · ${c.leaf} · ${c.authority}\nClient reports ${status}`,
              'Evaluate the identity the client actually sees after the managed trust and service settings take effect.'];
          }),
        ],
      },
      {
        title:'One shift, one application',points:'4.1.sso 1.8.zta 1.8.authz 1.8.least 1.8.sase 4.1.rbac',
        caller:'Restore queue access for the duty worker. Check an unmanaged device and a request for the admin console as well.',
        contract:`The duty role must ${right.toLowerCase()} and has no other assignment. Require the corporate single sign-on identity and a managed device for every session. ${wan?'The contract includes managed WAN connectivity with cloud security.':'Existing WAN links stay. Buy cloud security services only.'}`,
        idea:'Single sign-on can supply identity to multiple applications. Zero trust still evaluates context and authorization. SSE supplies cloud security services. SASE combines these with network connectivity such as SD-WAN.',
        walk:'Choose a gate that tests identity and device status. Grant the narrowest permission that satisfies the role. Compare managed and unmanaged attempts, then select the service package that matches the WAN contract.',
        fields:[['gate','Access condition',profiles[1],profiles[n%2?0:2],profiles],['right','Role grant',right,levels[3],levels],['path','Service package',transport[+wan],transport[2],transport]],
        tests:[
          read('Session matrix','Three recorded requests from the clinic','Only a managed device with valid SSO passes',c=>[c.gate===profiles[1],
            `Managed + SSO → allow\nPersonal + SSO → ${c.gate===profiles[1]?'deny':'allow'}\nManaged without SSO → ${c.gate===profiles[2]?'allow':'deny'}`,
            'A trusted location alone cannot establish a user identity or current device posture.']),
          read('Permission test','Authorized device · role simulation','Exactly the assigned permission set',c=>[c.right===right,
            `Duty · ${right}\nGrant · ${c.right}\nRead ${c.right!==levels[2]?'yes':'no'} · edit ${[levels[1],levels[3]].includes(c.right)?'yes':'no'} · admin ${levels.indexOf(c.right)>=2?'yes':'no'}`,
            'Editing includes reading here. Check excess access as well as missing access.']),
          read('Access fabric','Service contract','Include security and exactly the requested WAN service',c=>[c.path===transport[+wan],
            `Security ${c.path==='Direct'?'absent':'included'} · managed WAN ${c.path==='SASE'?'included':'absent'}\nNeed cloud security · WAN ${wan?'included':'already supplied'}`,
            'Service packaging and application authorization are separate decisions.']),
        ],
      },
      {
        title:'The last old copy',points:'4.3.keys 4.1.rest 4.1.transit 3.3.valid',
        caller:'Complete the managed key rotation plan. Protect the transfer, and demonstrate that older backups stay readable throughout the transition.',
        contract:`New writes use managed key version ${newKey}. Protect the backup store and its transfer. ${volumes} volumes and ${snapshots} snapshots still depend on version ${oldKey}. Verify one migrated copy per dependency before retiring that version. The lab changes a plan only.`,
        idea:'Transport protection covers a connection. Storage encryption protects saved data. Managed key rotation moves new writes first. Older copies still need access to the previous version until migration and restore checks succeed.',
        walk:'Check both segments of the backup path. Assign the approved version for new writes. Count every volume and snapshot and simulate a restore for each before approving retirement.',
        fields:[['protection','Backup protection',packages[2],packages[n%2],packages],['key','New write version',newKey,oldKey,1,100],['proof','Verified restores before retirement',volumes+snapshots,volumes,0,20]],
        tests:[
          read('Backup path','Storage and transfer policy','Both segments protected',c=>[c.protection===packages[2],
            `Volume encryption ${[0,2].includes(packages.indexOf(c.protection))?'yes':'no'}\nAuthenticated encrypted transfer ${[1,2].includes(packages.indexOf(c.protection))?'yes':'no'}`,
            'An encrypted disk does not establish a protected network connection.']),
          read('New write receipt','Managed key inventory','Approved current version used for new writes',c=>[c.key===newKey,
            `Managed version ${newKey} · previous ${oldKey}\nTest write ${c.key} · ${c.key===newKey?'current':c.key===oldKey?'previous':'not assigned'}`,
            'The version number identifies a managed key. Key material stays in its manager.']),
          read('Retirement rehearsal','One restore per migrated dependency','All old dependencies verified once',c=>[c.proof===volumes+snapshots,
            `Version ${oldKey} · ${volumes} volumes + ${snapshots} snapshots\nRestore checks ${c.proof} · ${c.proof>volumes+snapshots?'more than inventory':Math.max(0,volumes+snapshots-c.proof)+' unverified'}`,
            'A retirement plan needs a successful restore of all required records. This rehearsal never removes a key.']),
        ],
        sketch:(c,{box,bar})=>box('Migration record',bar('Dependencies',volumes+snapshots,10,'copies')+bar('Verified',c.proof,10,'copies',2)),
      },
      {
        title:'A receipt can travel too far',points:'4.1.local 4.1.pci 4.1.gdpr 4.1.cia',
        caller:'Design a payment confirmation that contains only the fields needed for reconciliation and keep the backup inside the approved region.',
        contract:`The clinic’s approved handling plan calls for one payment token and the minimum appointment identifier. No card details or full personal profiles. Backup location ${region} only. Erase the working export after exactly ${keep} days. These are local instructions for this exercise.`,
        idea:'PCI DSS concerns payment account data. GDPR includes principles such as minimizing personal data and limiting retention. Location requirements must come from the actual policy. A token can still link to a person.',
        walk:'Compare fields leaving the payment service with reconciliation needs. Check where the backup lands and when the export expires. The privacy team sets the rules in this scenario.',
        fields:[['out','Export schema',outputs[1],outputs[n%2?2:0],outputs],['region','Backup site',region,next(center,region),center],['ttl','Working retention',keep,keep+7,1,60,'days']],
        tests:[
          read('Field preview','Synthetic record · no live data','Token and minimal appointment ID only',c=>[c.out===outputs[1],
            `Needed · token, appointment ID\nExport · ${['card details, appointment ID','token, appointment ID','token, appointment ID, profile','empty'][outputs.indexOf(c.out)]}`,
            'A successful receipt needs enough information to reconcile the payment without copying unnecessary fields.']),
          read('Replica route','Approved storage register','All copies remain in the required region',c=>[c.region===region,
            `Required ${region} · primary ${region} → backup ${c.region}`,
            'Check replicas and exports as well as the primary database.']),
          read('Retention test','Policy clock','Keep through the approved period, then remove',c=>[c.ttl===keep,
            `Approved ${keep} days · working export ${c.ttl} days\nAt day ${keep-1} ${c.ttl>keep-1?'present':'gone'} · day ${keep} ${c.ttl>keep?'present':'gone'}`,
            'Following this work order is one control. It does not certify regulatory compliance.']),
        ],
      },
    ]);
}
