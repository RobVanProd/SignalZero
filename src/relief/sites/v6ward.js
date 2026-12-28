// R16–R20. Router advertisements, RA Guard, relay scope and DNS cutover.
import { fieldTools } from '../field.js';

export function v6ward(n) {
  const {pick,rotated,num,choose,meter,job,show,station}=fieldTools(n);
  const vlan=140+n*7, prefix=`2001:db8:${vlan}:20`, zone=pick(['blue','green','gold','lime']), name=`rx-${n+1}.clinic.example`;
  const ports=['Gi0/1','Gi0/2','Gi0/3','Gi0/4'], [router,cart,sign,phone]=rotated(ports,n);
  const slaac=n%2===0, reserve=45+n*5, maxAge=reserve*3;
  const mode=slaac?'Other only':'Managed', endpoint=pick([12,24,37,52,68,79]), old=pick([12,24,37,52,68,79],1);
  const address=val=>`2001:db8:77:9::${val}`;
  const client=slaac?'Stateless kiosks':'Managed carts';
  const ttl=pick([60,90,120]);
  const v6=c=>c.len===64 && c.flag===(slaac?'On':'Off');
  const validTime=c=>c.life>=reserve*2 && c.life<=maxAge;
  const relay=c=>c.vlan===vlan && c.mode===mode;
  const guarded=c=>c.guard===router;
  const lookup=(c,elapsed)=>elapsed<c.cache?old:c.record;
  const live=c=>v6(c)&&validTime(c)&&relay(c)&&guarded(c);
  return station('City Clinic','The IPv6 admission cart',`Wing ${zone} · VLAN ${vlan}`,
    'The ward opens','A cold cart needs an address, a router and a working prescription lookup. Old carts can hide three different faults.',
    [`${prefix}::/64 on VLAN ${vlan}. ${client} ${slaac?'form their own addresses from the prefix. Ask DHCPv6 only for DNS options.':'must use a DHCPv6 address. Disable autonomous address creation.'}`,
     `R1 advertises every ${reserve} s. Keep the default for two to three intervals, even if one announcement is missed. Inventory · ${router} R1, ${cart} cart, ${sign} sign, ${phone} phone.`,
     `Permit router advertisements only from R1. Relay DHCPv6 using the client VLAN. The server checks both link and client type. Test at the relay with the recorded client request.`,
     `The new clinic host is ${address(endpoint)}. The old one ends in ::${old}. A cart on the floor last cached the old AAAA record before cutover. The resolver holds no old copy. Complete the change by +${ttl} s. New answers must be cached at least 30 s.`],
    ['Cart',`VLAN ${vlan}`,'R1','Clinic DNS'],
    [
    job('Who gives the cart a router?','1.8 3.4 5.3','A technician assumes that receiving an address also gives the cart its default route. Check both against the plan.',
      'IPv6 router advertisements (RAs) carry a default-router lifetime independently of address configuration. A router can announce a prefix without offering itself as a default. With stateless address autoconfiguration (SLAAC), the autonomous flag lets this Ethernet client form its own address from a /64.',
      `Read the prefix at R1 before looking at the switch. A managed cart must receive its address from the server. Multiply the interval by two and by three to find the accepted lifetime range.`,
      [num('len','Announced prefix length',64,n%3===0?60:64,48,80,'bits'),choose('flag','Autonomous flag',slaac?'On':'Off',n%3===1?(slaac?'On':'Off'):slaac?'Off':'On',['On','Off']),num('life','Router lifetime',reserve*2+10,n%3===2?reserve*2+10:n%3===1?reserve:0,0,900,'s')],
      [meter('Router advertisement','R1 · inspect prefix option',`Announce /64 · ${slaac?'allow autonomous addresses':'server addresses only'}`,c=>
        show(v6(c),`${prefix}::/${c.len} · A ${c.flag}\nSelf-addressing ${c.flag==='Off'?'disabled':c.len===64?'available':'unusable on this Ethernet client'}`,
        'The prefix and the A flag describe how the host can form an address. A default route is a separate decision.')),
       meter('Missed announcement','Test host beside R1 · skip the next RA',`Default remains valid for ${2*reserve}–${maxAge} s`,c=>
        show(validTime(c),`Lifetime ${c.life} s · interval ${reserve} s\nT+${2*reserve-1} · ${c.life>=reserve*2?'default via fe80::1':'no default'}\nRetires by ${maxAge} s · ${c.life<=maxAge?'yes':'no'}`,
          'A zero lifetime removes this router as a default. A very long lifetime keeps stale paths after a move.'))]),
    job('The second announcement','4.2 4.3 3.4','A retired sign was left in router mode. Protect the floor against wrong announcements and keep the real router reachable.',
      'RA Guard is an ingress policy. Authorize the switch port facing the actual router. A client port should still receive a legitimate advertisement forwarded out to it.',
      `Use the inventory to identify R1’s cable. Replay recorded announcements on each ingress in the isolated test. Blocking everything would also suppress the real default.`,
      [choose('guard','Authorized RA ingress',router,pick([sign,'All','None']),ports.concat(['All','None']))],
      [meter('Trusted source','RA Guard · replay R1 frame',`R1 enters on ${router} and reaches the carts`,c=>
        show(c.guard==='All'||guarded(c),`${router} · fe80::1 → ff02::1\n${c.guard==='All'||guarded(c)?'Delivered to '+cart:'Dropped at ingress'}`,
          'The router enters the switch at one port. Ordinary hosts see that frame on the way out of their own ports.')),
       meter('Access port replay','Switch · replay an RA at each user jack','No access port may announce itself as a router',c=>{
         const hosts=[cart,sign,phone],allowed=hosts.filter(p=>p===c.guard||c.guard==='All');
         return show(!allowed.length,hosts.map(p=>`${p} · ${allowed.includes(p)?'admitted':'blocked'}`).join('\n'),
           'Filtering the one offending sign leaves the same risk on the next desk. Limit which ports can introduce router advertisements.');
       })]),
    job('An address without a name','1.8 3.4 5.5','At the relay, one client asks for settings and another expects an address. Only this wing’s documented mode is supported.',
      'Managed (M) asks these clients to obtain an address from DHCPv6. Other (O) without M requests extra settings such as DNS. In either case the relay identifies the client link for the server.',
      `Choose the mode from the equipment plan. Trace the request from UDP 546 at the client to 547 at the server. Compare the relay link with the signed VLAN.`,
      [choose('mode','M / O policy',mode,n%3===1?mode:n%2?'Other only':'Managed',['Neither','Other only','Managed']),num('vlan','Relay client VLAN',vlan,vlan+(n%3===2?0:1),1,4094)],
      [meter('Cold client','Client replay · observe selected exchange',slaac?'Information-request for DNS only':'Solicit for an address and DNS',c=>
        show(c.mode===mode,`M ${Number(c.mode==='Managed')} · O ${Number(c.mode!=='Neither')}\n${c.mode==='Neither'?'No DHCPv6 request':c.mode==='Managed'?'Solicit · IA_NA and DNS':'Information-request · DNS'}`,
          'IA_NA is the request for a non-temporary address. This client uses the documented RA flags.')),
       meter('Relay log','Inject recorded DHCPv6 request at relay',`DNS and correct address policy for ${vlan}`,c=>
        show(relay(c),`Client UDP 546 → 547 · relay link VLAN ${c.vlan}\n${c.vlan!==vlan?'No matching scope':c.mode!==mode?'Client policy mismatch':(slaac?'DNS only':'Address and DNS')+' · Reply'}\nRouter option · none`,
          'A DHCPv6 response does not supply this cart’s IPv6 default gateway. Inspect the router advertisement for that.'))]),
    job('Yesterday’s prescription server','1.4 3.4 5.3','A newly imaged cart and a cart that was already on the floor must agree by the end of the move.',
      'DNS publishes an AAAA record for IPv6. A cache can keep a previously valid address until its time to live (TTL) elapses. Editing a new record cannot shorten a TTL that was already issued.',
      `Set the last group of the new address. On this rehearsal copy you can go back before the cutover. Set the old TTL there and run the move again. A fresh cart has no old copy and neither has its resolver, so it uses the published record immediately.`,
      [num('record','AAAA suffix · digits as printed',endpoint,n%3===1?endpoint:old,1,99),num('cache','Planned TTL before and after move',ttl,n%3===2?ttl:ttl*3,0,900,'s')],
      [meter('Authoritative zone',`DNS · ${name} AAAA`,`${address(endpoint)} · TTL at least 30 s`,c=>
        show(c.record===endpoint&&c.cache>=30,`${name}\nAAAA ${address(c.record)} · TTL ${c.cache} s`,
          'Use the published value as a control. A cached response can still be different.')),
       meter('Cutover rehearsal',`Cart · HTTPS by name at +${ttl} s`,'Both carts reach the current clinic application',c=>{
         const answer=lookup(c,ttl);
         return show(live(c)&&answer===endpoint&&c.record===endpoint,
           `Cold answer ::${c.record} · warm answer ::${answer}\n${!live(c)?'Network prerequisites failed':answer!==endpoint||c.record!==endpoint?'One or more carts reach the retired address':'Both carts · HTTP 200'}`,
           'The clients use independent caches. This test also needs the approved RA source, lifetime and relay.');
       })])
    ]);
}
