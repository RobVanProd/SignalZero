// R91–R95. Local overrides, Zone trust, Resolver transport, Time source.
import { siteLab } from '../field.js';

export function clockroom(n) {
  const { pick, next, read, plan, rotated }=siteLab(n);
  const host='triage.clinic.example', serial=7020+n, published=`192.0.2.${31+n}`, stale=`192.0.2.${80+n}`;
  const local=['Use DNS','Temporary entry','Old entry'], override=n%2===1, active=override?local[1]:local[0];
  const temporary=`192.0.2.${180+n}`, expected=override?temporary:published;
  const zone=rotated(['Copy A','Copy B','Copy C'],n);
  const fresh=zone[0], today=11+n, copies={
    [zone[0]]:[today-1,today+3,'trusted'],
    [zone[1]]:[today-4,today-1,'trusted'],
    [zone[2]]:[today-1,today+4,'unknown signer']
  };
  const labels=['Signed only','Permit unverified','Reject all'];
  const transport=['DoH','DoT','Plain DNS'], web=n%2===0, choice=transport[+!web];
  const endpoints=rotated(['Blue','Red','Green'],Math.floor(n/2));
  const route=web?endpoints[0]:endpoints[1];
  const modes=['NTP','NTP with NTS','PTP'], target=pick(modes);
  const contracts=[
    'Use the basic NTP-only clock on the isolated print test bench. No enhanced time service is installed.',
    'Use authenticated NTP on the central log collector. The supported profile includes NTS.',
    'Use hardware timestamping from the local precision grandmaster for sub-millisecond sampling. Only the PTP domain supports that target.'
  ];
  const faults=4+n, max=120+5*n;
  return plan('City Clinic','Reconcile names and clocks',`Triage desk ${n+1}`,
    'The wrong ward at noon','Restore the staff lookup, preserve validation for signed names, use the approved private resolver path and verify synchronized timestamps.',
    ['Triage desk','Resolver','Authority','Time source'],[
      {
        title:'Only this desk is wrong',points:'3.4.hosts 3.4.prim 3.4.auth 3.4.a 5.5.nslookup',
        caller:'The browser and the direct DNS query disagree. Reconcile the local lookup order and the copy served by the secondary.',
        contract:`Primary ${host} → ${published} at serial ${serial}. A zone transfer may pull the current version or either archived copy. ${override?`This desk alone has an approved temporary mapping to ${temporary}. Leave shared DNS unchanged.`:'There is no local testing exception. Follow the shared DNS record on future changes too.'}`,
        idea:'A hosts entry can override a DNS result for an application. A direct query to an authoritative server bypasses that local step. A secondary refreshes its copy of the zone from an approved source.',
        walk:'Compare the local lookup policy with the exception record. Check the primary serial next to the secondary answer. Synchronize the secondary to the current release and test both lookup paths.',
        fields:[['hosts','Local lookup',active,local[2],local],['copy','Zone copy to pull',String(serial),String(serial-1),[serial-2,serial-1,serial].map(String)]],
        tests:[
          read('Client lookup','App lookup with a known-current DNS response','Honor the local exception record',c=>[c.hosts===active,
            `Hosts mode ${c.hosts} · ${host}\nCurrent DNS ${published}\nApplication ${[published,temporary,stale][local.indexOf(c.hosts)]} · needs ${expected}`,
            'A healthy direct DNS lookup does not rule out a stale local entry.']),
          read('Secondary answer','Direct A query and SOA serial','Secondary serves the current primary version',c=>[+c.copy===serial,
            `Primary ${serial} · ${published}\nSecondary ${c.copy} · ${+c.copy===serial?published:stale}\n${host}`,
            'Refresh the secondary from the correct source. A local hosts entry cannot repair other clients.']),
        ],
        sketch:(c,{signal})=>signal('Application resolution',[['Hosts',c.hosts],['Secondary',c.copy],['App',c.hosts===local[1]?temporary:c.hosts===local[0]&&+c.copy===serial?published:stale]]),
      },
      {
        title:'Signed yesterday',points:'3.4.dnssec 3.4.auth 3.4.recur 4.1.cia',
        caller:'Select the current trusted release for a zone that requires DNSSEC. Prove that valid names resolve while the negative control remains blocked.',
        contract:`Trusted clock is day ${today}. Signed copies are valid from the start day up to but excluding the end day. Use an in-date copy with a trusted signer. This contracted zone accepts only validated answers.`,
        idea:'DNSSEC lets a validating resolver check the origin and integrity of signed DNS data. Both the chain of trust and the signature time window matter. DNSSEC by itself leaves queries visible in transit.',
        walk:'Compare each status line with the trusted day and signer. Test the resolver against a known valid response and a response already marked bogus. Preserve valid service while refusing bogus data.',
        fields:[['zone','Approved release',fresh,zone[1+n%2],['Copy A','Copy B','Copy C']],['validation','Zone policy',labels[0],labels[1+n%2],labels]],
        tests:[
          read('Release log','Validation status from a trusted resolver','Active interval and trusted signer',c=>[c.zone===fresh,
            `Today ${today}\n`+['Copy A','Copy B','Copy C'].map(id=>`${id===c.zone?'→ ':''}${id} · days ${copies[id][0]}–${copies[id][1]} · ${copies[id][2]}`).join('\n'),
            'An expired signature needs an authorized, current release. Keep validation enabled.']),
          read('Validation controls','Two supplied resolver verdicts','Secure passes and bogus is refused',c=>[c.validation===labels[0],
            `Secure → ${c.validation===labels[2]?'refused':'served'}\nBogus → ${c.validation===labels[1]?'served':'refused'}`,
            'Blocking every answer also breaks legitimate service. Check both outcomes.']),
        ],
      },
      {
        title:'Queries beyond the clinic',points:'3.4.doh 1.4.dns 1.4.https 4.1.transit',
        caller:'Keep the approved resolver and protect client queries in transit. Fit the installed transport to the site’s outbound service profile.',
        contract:`${web?'The clinic permits only HTTPS through its approved web gateway. Use DNS inside HTTPS over TCP in this lab.':'The clinic permits a dedicated DNS over TLS service on TCP 853. No web gateway.'} Use the matching approved resolver endpoint. Plain DNS on port 53 is outside the policy.`,
        idea:'DoH carries DNS inside HTTPS. DoT carries DNS in a dedicated TLS session. These protect the client-to-resolver leg. The resolver still receives the question and must be trusted.',
        walk:'Identify which transport the exit supports. Compare the port on each approved endpoint with the selected client profile. Verify both the policy and the handshake.',
        fields:[['mode','Resolver transport',choice,transport[2],transport],['endpoint','Approved endpoint',route,endpoints[2],['Blue','Red','Green']]],
        tests:[
          read('Exit profile','Client service policy','Encrypted transport supported at this exit',c=>[c.mode===choice,
            `${c.mode} → ${['HTTPS · TCP 443','TLS · TCP 853','plain · UDP 53'][transport.indexOf(c.mode)]}\nPermitted ${web?'HTTPS · TCP 443':'dedicated TLS · TCP 853'}`,
            'A closed service port can stop resolution before any DNS data is returned.']),
          read('Resolver directory','Endpoint and expected service','Endpoint matches the approved service',c=>[c.endpoint===route,
            `${endpoints[0]} · HTTPS 443\n${endpoints[1]} · TLS 853\n${endpoints[2]} · plain 53\nNeeded ${web?'HTTPS 443':'TLS 853'} · selected ${c.endpoint}`,
            'An encrypted transport also needs a resolver that supports it. A port number alone does not verify server identity.']),
          read('Handshake replay','Client and selected endpoint','Approved path completes and receives an answer',c=>{
            const match=transport.indexOf(c.mode)===endpoints.indexOf(c.endpoint);
            return [match&&c.mode===choice,`${c.mode} → ${c.endpoint}\n${c.mode!==choice?'Blocked by exit policy':match?'Session authenticated · DNS reply':'Unsupported transport at endpoint'}`,
              'The endpoint has to speak the same protocol that the client sends and the network allows.'];
          }),
        ],
        sketch:(c,{signal})=>signal('Resolver path',[['Client',c.mode],['Exit',web?'HTTPS':'TLS 853'],['Resolver',c.endpoint]]),
      },
      {
        title:'Put the events in order',points:'3.4.ntp 3.4.ptp 3.4.nts 1.4.ntp 3.2.syslog',
        caller:'Select the time service the equipment supports and compensate for the measured clock error in a replay of the incident log.',
        contract:`${contracts[modes.indexOf(target)]} A shared marker reached the reference log at ${max} ms and the device at ${max+faults} ms. Apply a signed correction to the replay only. The live clock is managed separately.`,
        idea:'Network Time Protocol synchronizes common network clocks. Network Time Security authenticates NTP exchanges. Precision Time Protocol can use hardware timestamps on a suitable network for much tighter timing.',
        walk:'Check whether the site needs ordinary synchronization, authenticated exchanges or a local precision grandmaster. Subtract the device timestamp from the reference timestamp and add that signed correction to its record.',
        fields:[['clock','Synchronization profile',target,next(modes,target),modes],['delta','Replay adjustment',-faults,faults,-100,100,'ms']],
        tests:[
          read('Clock service','Supported timing profile','Meet equipment and trust requirements',c=>[c.clock===target,
            `${c.clock} · ${['UDP 123 · normal service','authenticated NTP · NTS','precision domain · grandmaster'][modes.indexOf(c.clock)]}\n${contracts[modes.indexOf(target)]}`,
            'Authentication and precision solve different problems. Select the supported service for this equipment.']),
          read('Event alignment','Common timestamp marker','Corrected timestamps agree exactly in the replay',c=>[c.delta===-faults,
            `Reference ${max} ms · device ${max+faults} ms\nCorrection ${c.delta} ms → ${max+faults+c.delta} ms\nResidual ${faults+c.delta} ms`,
            'A clock ahead of the reference needs a negative correction in the replay. Preserve the original evidence.']),
        ],
      },
    ]);
}
