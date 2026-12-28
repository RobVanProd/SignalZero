// R116–R120. Subnet plan, Power and ports, Application path, Cutover.
import { siteLab } from '../field.js';

export function opening(n) {
  const { pick, read, plan, next }=siteLab(n);
  const prefix=pick([26,27,28]), size=2**(32-prefix), region=10+n;
  const base=size*(Math.floor(n/3)%(256/size-1)), block=`10.44.${region}`, devices=size/2+1+n%4;
  const network=base+size, last=network+size-3, gateway=network+1;
  const radios=3+n%6, kiosks=4+n%4, spare=2, portNeed=radios+kiosks+spare+1;
  const supply=12+n%4, power=radios*supply, reserve=20+n;
  const front=`192.0.2.${80+n}`, old=`192.0.2.${60+n}`, right=443;
  const hops=['Office','Service','Internet'], names=['desk','portal','status'], target=pick(names);
  const clients=['Kiosk VLAN','Guest VLAN','All clients'];
  const policies=['Portal only','Office subnet','All destinations','No destinations'];
  const start=15+n, window=28+n, validate=4+n%2, back=8+n%3;
  const deadline=start+window-back, canary=n%3;
  const decisions=['Proceed','Roll back','Hold for more tests'];
  const event=['Canary transaction passed and guest access was blocked.','Canary transaction failed. Guest access was blocked.','Canary passed. Guest isolation has not been tested.'][canary];
  const checks=c=>[
    c.len===prefix&&c.gw===gateway&&c.end===last,
    c.ports>=portNeed&&c.ports<=portNeed+1&&c.power>=power+reserve&&c.power<=power+reserve+4,
    c.dest===front&&c.path===hops[1]&&c.grant===policies[0]&&c.clients===clients[0],
    c.stop===deadline&&c.vote===decisions[canary],
  ];
  const site=plan('Central Station','Open the east concourse',`Platform ${region}`,
    'The first train home','Four teams left unfinished work. Trace all four systems, protect a working control and make one coordinated change. Test a ticket sale and a blocked guest request before handing over the platform.',
    ['Kiosks','Access switch','Ticket service','Operations'],[
      {
        title:'Room for the next platform',points:'1.7.subnet 1.7.vlsm 1.7.cidr 3.1.ipam 3.4.scope 3.4.excl 5.3.pool',
        caller:'Fit the new subnet after a reserved block in the station /24. Reserve the gateway and printer and give the rest to the kiosks.',
        contract:`${block}.0/24. Reserved through .${network-1} inclusive. Need ${devices} usable addresses in total. Choose the smallest conventional subnet that fits, starting at .${network}. Gateway first usable, printer last usable. DHCP takes every address in between. Enter final octets only.`,
        idea:'A /p IPv4 network leaves 32 − p host bits. Its size is two raised to that power. Ordinary client subnets reserve the network and broadcast addresses. A manually configured address inside a DHCP pool can cause a conflict.',
        walk:'Compare /26, /27 and /28 blocks of 64, 32 and 16 addresses. Subtract two for usable space. Add one to the network for the gateway. Subtract two from broadcast for the last lease so the printer stays reserved.',
        fields:[['len','IPv4 prefix length',prefix,prefix+1,25,29],['gw','Gateway last octet',gateway,network,0,255],['end','DHCP final octet',last,last+1,0,255]],
        tests:[
          read('Allocation register','Prefix and address demand','Aligned, smallest block with enough usable addresses',c=>{
            const width=2**(32-c.len),base=network-network%width,aligned=network===base;
            const boundary=aligned?`Block ends at .${base+width-1}`:`Containing block .${base}–.${base+width-1} overlaps reserved space`;
            return [c.len===prefix,
              `${block}.${network}/${c.len} · ${aligned?'aligned':'misaligned'}\nNeed ${devices} · usable ${width-2} · next smaller ${width/2-2}\n${boundary}`,
              'Choose the longest prefix that still fits the demand and starts on the right boundary.'];
          }),
          read('Router reservation','Assigned network · first usable rule','Gateway after network address',c=>[c.gw===gateway,
            `Network ${block}.${network}\nConfigured gateway ${block}.${c.gw}\nOffset ${c.gw-network}`,
            'The first usable address is a site convention. The network address itself is reserved here.']),
          read('Lease boundary','Planned block · final reservations','Lease ends immediately before the printer',c=>[c.end===last,
            `Target broadcast .${last+2} · printer .${last+1}\nLeases .${network+2} through .${c.end}\n${c.end>=last+1?'Reservation overlaps':c.end<last?'Unused space before printer':'Adjacent with no overlap'}`,
            'The broadcast address is one above the printer. Keep both outside the lease pool.']),
        ],
      },
      {
        title:'The last access switch',points:'2.4.load 2.2.speed 5.2.budget 5.5.shpower 5.1.obvious',
        caller:'The access closet is live. Check the obvious first, then reserve enough ports and power for the opening shift without taking another crew’s allocation.',
        contract:`${radios} access points at ${supply} W each, ${kiosks} locally powered kiosks, one dedicated uplink and ${spare} spare ports. Allow at most one extra port beyond that. Hold ${reserve} W extra for PoE growth. Shared budget permits up to 4 W beyond the required total.`,
        idea:'A switch needs physical ports even for devices that draw no power from it. Power over Ethernet has a separate total budget. The uplink and reserved ports still occupy positions.',
        walk:'Verify incoming power and the uplink first. Count each connected endpoint, the uplink and the spares. Multiply access point count by watts per point and add the power reserve.',
        fields:[['ports','Assigned switch ports',portNeed,portNeed-1,1,48],['power','PoE allocation',power+reserve,power,1,250,'W']],
        tests:[
          read('Cabinet self-test','Independent supply and link indicators','Power present and uplink negotiated at 1 Gb/s',()=>[true,
            'UPS output present · switch running\nFixed uplink · up at 1 Gb/s',
            'The upstream connection and switch supply work. Keep them available as a control while commissioning the platform.']),
          read('Port register','Patch sheet','All endpoints and spares fit with at most one extra',c=>[c.ports>=portNeed&&c.ports<=portNeed+1,
            `${radios} APs + ${kiosks} kiosks + 1 uplink + ${spare} reserved\nAllocation ${c.ports} · margin ${c.ports-portNeed}`,
            'A powered-off kiosk still needs its planned network port.']),
          read('PoE headroom','Maximum simultaneous draw','Reserve the growth budget plus at most 4 W',c=>[c.power>=power+reserve&&c.power<=power+reserve+4,
            `Draw ${radios} × ${supply} W · assigned ${c.power} W\nRemaining ${c.power-power} W · need ${reserve}–${reserve+4} W`,
            'The local kiosk power supplies do not draw from this PoE allocation.']),
        ],
        sketch:(c,{bar,box})=>box('Switch power',bar('Radios',power,250,'W')+bar('Reserved total',c.power,250,'W',2)),
      },
      {
        title:'A sale, end to end',points:'3.4.a 2.1.static 4.3.acl 5.3.table 5.1.verify 1.4.https',
        caller:'Kiosks need one encrypted application. Repair name resolution, choose the correct next hop and limit access to the portal only.',
        contract:`${target}.station.example moved from ${old} to ${front}. The Service router reaches 192.0.2.0/24. The Office router reaches internal staff networks only. Public Internet egress is prohibited. Allow the kiosk VLAN to reach only the portal on TCP ${right}. Keep guests outside the ticket service.`,
        idea:'Name resolution supplies a destination. Routing chooses a path. Policy decides whether the connection is allowed. A successful lookup alone cannot prove that a ticket sale will work.',
        walk:'Look up the name and compare it with the move record. Match the destination to the routed prefix. Select the narrowest permit. Test staff-only destinations from the kiosk, then test the portal from the guest network.',
        fields:[['dest','Portal A record',front,old,[old,front,`192.0.2.${30+n}`]],['path','Next hop for portal',hops[1],next(hops,hops[1]),hops],['grant','Kiosk outbound rule',policies[0],pick(policies.slice(1)),policies],['clients','Portal admission',clients[0],clients[2],clients]],
        tests:[
          read('Name lookup','Kiosk resolver','Use the published service address',c=>[c.dest===front,
            `Published ${front}\n${target}.station.example → ${c.dest}`,
            'Test the address returned to the client that actually uses the application.']),
          read('Forwarding decision','Known destination IP','Private path reaches the service router',c=>[c.path===hops[1],
            `${front} → ${c.path}\nRoute table · Office 10.0.0.0/8 · Service 192.0.2.0/24 · Internet default prohibited`,
            'Compare the destination with the advertised prefixes before relying on a default path.']),
          read('Application boundary','Firewall policy fixture','Allow HTTPS to portal only and block staff paths',c=>[c.grant===policies[0],
            `Rule ${c.grant}\nPortal HTTPS ${[0,2].includes(policies.indexOf(c.grant))?'allowed':'denied'} · staff ${[1,2].includes(policies.indexOf(c.grant))?'allowed':'denied'}`,
            'An overbroad policy can let the sale succeed while exposing another service.']),
          read('Guest isolation','Portal access list · two source networks','Kiosk admitted and guest denied',c=>[c.clients===clients[0],
            `Portal accepts ${c.clients}\nKiosk request ${c.clients===clients[1]?'denied':'admitted'} · guest request ${c.clients===clients[0]?'denied':'admitted'}`,
            'A service can be open in the intended direction and still admit the wrong users. Test one client from each network.']),
        ],
      },
      {
        title:'The rollback clock',points:'3.1.change 3.3.rto 3.3.valid 5.1.plan 5.1.verify 5.1.doc',
        caller:'Rehearse the release before the next train. Reserve enough time to retreat if the test fails. Use the supplied canary outcome to set the gate.',
        contract:`Window opens at minute ${start}, lasts ${window} min. A rollback takes ${back} min. Set the latest decision minute that leaves the full rollback time. Validation takes ${validate} min before a decision. A failed sale needs rollback. Missing isolation evidence requires a hold. Proceed only after both tests pass.`,
        idea:'A canary is a small trial before a wider release. Reserve time to roll back before the service deadline. A missing test result is a reason to pause and obtain the evidence.',
        walk:'Add the window duration to the opening time. Subtract the rollback duration. Check when validation must begin. Compare the recorded trial with both acceptance conditions.',
        fields:[['stop','Latest decision minute',deadline,deadline+back,1,120],['vote','Rehearsal decision',decisions[canary],next(decisions,decisions[canary]),decisions]],
        tests:[
          read('Rollback margin','Maintenance timeline','Full rollback time at the last possible decision',c=>[c.stop===deadline,
            `Window ${start}–${start+window} · decision ${c.stop}\nRollback finishes ${c.stop+back} · margin ${start+window-c.stop-back} min\nStart validation by ${c.stop-validate}`,
            'The decision deadline precedes the end of the window. A zero margin here means the entire reserved rollback fits exactly.']),
          read('Canary record','Saved trial from the last run','Apply the release policy to the supplied outcome',c=>[c.vote===decisions[canary],
            `${event}\nRecorded action ${c.vote}`,
            'A controlled rollback or a hold can be the correct outcome of a practice change.']),
          read('Platform rehearsal','Isolated end-to-end test · independent of last run','Valid commissioning plan, sale succeeds and guest request denied',c=>{
            const ok=checks(c);
            const failed=['address plan','access capacity','service path','release plan'].filter((t,j)=>!ok[j]);
            return [!failed.length,`Planning checks · ${failed.length?'review '+failed.join(', '):'passed'}\n`+
              (ok.slice(0,3).every(Boolean)?'Test sale confirmed · guest denied':`Sale ${c.dest===front&&c.path===hops[1]&&[0,2].includes(policies.indexOf(c.grant))&&c.clients!==clients[1]&&ok[0]&&ok[1]?'confirmed':'blocked'} · guest ${c.clients!==clients[0]?'admitted':'denied'}`),
              'The current plan runs in a simulator. Its result is separate from the previous canary record. Verify both service and isolation.'];
          }),
        ],
        sketch:(c,{box,span})=>box('Time reserved',span('Validation',Math.max(0,c.stop-validate),c.stop,70,validate+' min',1)+span('Rollback',c.stop,c.stop+back,70,back+' min',2)),
      },
    ]);
  site.work[3].checks[2].aggregate=true;
  site.commission=true;
  site.block={id:'len',start:network,held:2,base:block+'.'};
  return site;
}
