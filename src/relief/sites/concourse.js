// R06–R10. Address allocation, DHCP, next-hop selection and route summaries.
import { fieldTools } from '../field.js';

export function concourse(n) {
  const {pick,num,meter,job,show,yes,station}=fieldTools(n);
  const pair=24+n*2, base=`10.64.${pair}.`, print=128+(n%4)*32, vendor=(print^32)+4;
  const hosts=pick([21,43,10,38,24,9]), size=2**Math.ceil(Math.log2(hosts+2));
  const first=(Math.floor(n/2)*size) % 128, bits=32-Math.log2(size), anchor=first+3;
  const fresh=hosts-5, edge=first+1, queue=print+22, label=print+4, printerGW=print+1;
  const area = c=>{
    const width=2**(32-c.bits), end=c.start+width-1;
    const aligned=c.start%width===0 && end<256;
    return {width,end,aligned,inside:aligned && c.start<anchor && anchor<end && end<128};
  };
  const pool = c=>{
    const count=c.hi-c.lo+1;
    const room=c.lo>=first+6 && c.hi<first+size-1 && count>=fresh;
    return {count,room};
  };
  const arp = (c,to)=>{
    const width=2**(32-c.mask);
    const direct=Math.floor(queue/width)===Math.floor(to/width);
    const peer=direct?to:c.via;
    const local=Math.floor(queue/width)===Math.floor(peer/width);
    const ok=local && (to===label ? direct : !direct && c.via===printerGW);
    return {ok,peer,direct,local};
  };
  const aggregate = (c,octet)=>{
    const width=2**(24-c.prefix);
    return c.third%width===0 && octet>=c.third && octet<c.third+width;
  };
  const site=station('Central Station','Addresses before opening',`Hall ${n+1} · ${base}0/24`,
    'The first departure','Ticket desks, label printers and a partner office share the station. Fit the late desks without stealing an address or a route.',
    [`Ticket VLAN in ${base}0/25. Keep the reader at .${anchor}. Allow ${hosts} usable addresses including five reserved devices. Use the smallest traditional IPv4 subnet that fits.`,
     `Reserve the first five usable addresses. The router takes the first. Allow at least ${fresh} leases in this subnet. The other half of this /24 is already assigned.`,
     `Print desk .${queue}, labeler .${label} and router .${printerGW} are together on ${base}${print}/27. The partner at .${vendor} needs that router.`,
     `Return two whole /24s through the station using one summary. They are 10.64.${pair}.0 and 10.64.${pair+1}.0. Keep both adjacent /24s on the existing default.`],
    ['Turnstile','Access switch','Hall router','Depot'],
    [
    job('Room for the late shift','1.7 3.1 5.3','The fitters left a subnet on the plan. Will the last desk get a usable address?',
      'A /27 leaves five host bits. That makes 32 addresses. Subtract the network and broadcast addresses to get 30 for devices. Blocks of 32 start on multiples of 32.',
      'Start with the device count plus two. Round up to a power of two. Find which block of that size contains the reader. For example .70 is in the block starting .64 at /27.',
      [num('start',`Network ${base}`,first,n%3===1?first:first+1,0,255,'last octet'),num('bits','Prefix length',bits,bits+1,24,30,'bits')],
      [meter('Address span','IPAM · calculate subnet',`Smallest block for ${hosts} hosts including .${anchor}`,c=>{
        const a=area(c);
        return show(a.inside && a.width===size,`${base}${c.start}/${c.bits}\n${a.width-2} usable · ${a.aligned?'.'+(c.start+1)+' to .'+(a.end-1):'boundary rejected'}\nReader .${anchor} ${!a.aligned?'needs an aligned block':a.inside?'fits':'outside allowed space'}`,
          !a.aligned?`Blocks of ${a.width} start at multiples of ${a.width}.` : !a.inside?'Keep the reader strictly between network and broadcast, below .128.':a.width-2<hosts?'The size must account for both reserved endpoints.':a.width>size?'The next smaller block also fits. Save room for the next floor.':'The reader stays at its documented address.');
      }),
      meter('Neighboring floor','IPAM · reserve print half','No address claimed at or above .128',c=>{
        const a=area(c);
        return show(a.aligned && a.end<128,a.aligned?`Broadcast ${base}${a.end}\nPrint half .128–.255 · ${a.end<128?'free of overlap':'collision'}`:'No valid boundary for this allocation.',
          'The broadcast is the last number in the block. Another network can start only after it.');
      })]),
    job('No lease for the spare','1.7 3.4 5.3','The front row signs in. The late tills need leases too.',
      'A DHCP scope is the set of addresses a server can lease. A lease also carries a router option. A good address by itself only gets a desk onto its own network.',
      'Count both ends of the pool. On this sheet the network number is .'+first+'. Set aside the next five addresses, then count to the last usable host. Give each client the address of the router.',
      [num('lo','Pool begins',first+6,first+pick([4,6,1,6]),1,254,'last octet'),num('hi','Pool ends',first+5+fresh,first+(n%4===1?5:4)+fresh,1,254,'last octet'),num('dhcpGW','DHCP router option',edge,edge+(n%4===1?1:0),1,254,'last octet')],
      [meter('Lease rush','DHCP server · simulate simultaneous offers',`At least ${fresh} leases outside the five reservations`,c=>{
        const p=pool(c);
        return show(p.room,`Pool .${c.lo}–.${c.hi} · ${Math.max(p.count,0)} addresses\nFixed .${first+1}–.${first+5} · broadcast .${first+size-1}\n${c.lo<=first+5?'Starts in protected space':c.hi>=first+size-1?'Extends into broadcast or beyond':p.count<fresh?'Too few addresses for the late tills':'Endpoints within the lease area'}`,
          'The first desk to get an offer may work while a later one collides with a fixed device.');
      }),
      meter('Walk-up sale','Test client · renew and open remote till','A fresh lease reaches the depot via its router',c=>{
        const a=area(c), p=pool(c), ready=p.room && a.inside && c.start===first && a.width===size;
        return show(ready && c.dhcpGW===edge,`Leased ${p.room?base+c.lo:'no safe lease'}\nOption 3 · ${base}${c.dhcpGW} · router .${edge}\n${!ready?'Address plan mismatch':c.dhcpGW===edge?'Depot HTTP 200':'Next hop does not forward'}`,
          'An offer uses the server scope. Delivery to the depot also depends on the deployed subnet and router option.');
      }),meter('Reserved pair','IPAM · lease exclusion audit','Keep the router and clock off the lease list',c=>{
        const pinned=[edge,edge+1];
        const safe=v=>v<c.lo||v>c.hi;
        return show(pinned.every(safe),pinned.map((x,j)=>(j?'Clock':'Router')+' .'+x+' · '+(safe(x)?'excluded':'in pool')).join('\n'),
          'A new lease should never claim the router or time source. A pool can start above these two and still collide with one of the other three fixed devices.');
      })]),
    job('The printer next door','1.1 1.7 5.3 5.5','The print desk cannot finish a partner job. Compare a local delivery with a delivery through the router.',
      'The host mask decides which destinations are on-link. Address Resolution Protocol (ARP) finds a local link address. For a distant destination the desk needs the router’s link address.',
      'A /27 divides this last octet into ranges of 32. Compare the desk, the labeler and the partner. Watch which IP the desk asks for in each ARP capture.',
      [num('mask','Print desk prefix',27,n%2?26:28,24,30,'bits'),num('via','Print desk gateway',printerGW,printerGW+(n%2),1,254,'last octet')],
      [[label,'Local labeler',`Direct ARP for .${label}`],[vendor,'Partner print',`Send via .${printerGW}`]].map(([to,title,target])=>
        meter(title,`Print desk · capture ping ${base}${to}`,target,c=>{
          const a=arp(c,to);
          return show(a.ok,`From .${queue}/${c.mask} to .${to}\n${!a.local?'Gateway off-link':'ARP who has '+base+a.peer+'?'}\n${a.ok?'Correct first hop':a.direct?'No reply from this LAN':'Wrong or unreachable next hop'}`,
            'The desk must reach the labeler directly and use its documented router for the partner. A very short prefix puts both on-link.');
        }))),
    job('A summary with a hole','1.7 2.1 5.3','A single station route must bring customers back without diverting the neighboring depots.',
      'A shorter prefix covers more addresses. Summarizing two consecutive /24s into one prefix only works when the first block starts on the correct boundary.',
      `A /22 begins at a third octet divisible by four. A /23 begins on an even third octet. Check both wanted /24s and the first addresses on either side.`,
      [num('third','Summary network · 10.64.x.0',pair,pair-(n%2)*2,0,255,'third octet'),num('prefix','Summary prefix',23,n%2?22:24,20,24,'bits')],
      [meter('Return sweep','Depot router · path selection',`Route both ${pair} and ${pair+1} through the hall`,c=>{
        const paths=[pair,pair+1].map(t=>aggregate(c,t));
        return show(paths.every(Boolean),[pair,pair+1].map((t,i)=>`10.64.${t}.0/24 → ${paths[i]?'hall':'default'}`).join('\n')+(c.third%(2**(24-c.prefix))?'\nUnaligned route rejected':''),
          'The station route is more specific than the default wherever it matches. Check the far end of the allocation.');
      }),
      meter('Adjacent depots','Depot router · negative test','Both neighbors keep the default route',c=>{
        const out=[pair-1,pair+2];
        return show(out.every(t=>!aggregate(c,t)),out.map(t=>`10.64.${t}.0/24 → ${aggregate(c,t)?'hall':'default'}`).join('\n'),
          'One summary can repair two halls while drawing another customer into a dead end.');
      })])
    ]);
  site.block={id:'bits',start:null,held:2,base};
  return site;
}
