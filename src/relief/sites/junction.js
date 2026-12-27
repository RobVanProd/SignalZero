// R51–R55. Virtual gateway, Routed VLAN, Route source, Spanning tree.
import { siteLab } from '../field.js';

export function junction(n) {
  const { pick, rotated, read, plan } = siteLab(n);
  const oct = 26 + n, vip = 5 + n, lead = 115 + n, need = lead - 100;
  const vlan = 130 + n, mode = pick(['SVI','Subinterface']);
  const sources = ['OSPF','Internal EIGRP','External EIGRP'];
  const preferred = pick(sources), distance = { 'Internal EIGRP': 90, OSPF: 110, 'External EIGRP': 170 };
  const peers = rotated(['Canal','Tower','Dock'], n + 1);
  const uplinks = rotated(['U1','U2','U3'], n + 1);
  const [first, spare, stub] = uplinks;
  const primary = c => c.cost < 20 ? first : spare;
  // At the branch the unwanted source is progressively withdrawn. Import the signed set, then compare distance.
  const intended = preferred === 'External EIGRP' ? ['External EIGRP'] :
    preferred === 'OSPF' ? ['OSPF','External EIGRP'] : sources;
  const received = intended.length === 1 ? ['OSPF','External EIGRP'] : sources;
  const winner = c => received.filter(s => s !== c.rejected).sort((a,b) => distance[a] - distance[b])[0];
  const withdrawn = preferred === 'External EIGRP' ? 'OSPF' : preferred === 'OSPF' ? 'Internal EIGRP' : 'None';
  const sourceOptions = ['None', ...sources];
  const gateway = `10.90.${oct}.`;
  return plan('Central Station','When a router disappears',`Concourse ${n+1} · VLAN ${vlan}`,
    'Pull the primary feed','The duty lead wants to lose a router and a riser in separate drills. Keep a known path for each drill and preserve the approved carriers.',
    ['Counter','Access pair','First hop','Two carriers'],[
      {
        title:'Keep the same gateway', points:'2.1.fhrp 2.1.vip 3.3.ap',
        caller:'A test of the active router left ticket machines with a gateway that could no longer forward. Keep a stable address and move the active role.',
        contract:`Router A is ${gateway}1, priority ${lead}. B is .2, priority 100. Shared address .${vip}. Higher priority wins. Preemption and upstream tracking are on. Make B win outright when A loses its upstream.`,
        idea:'A first-hop redundancy protocol lets two routers present one virtual IP to clients. Losing the upstream can leave the active router’s LAN port up. Tracking must lower its priority far enough to hand over.',
        walk:'Point clients at the virtual address. Subtract the tracking decrement from A’s priority. It must fall below 100, with no tie. Test with the carrier up and down.',
        fields:[['gw','Client gateway · last octet',vip,1,1,254],['drop','Subtract on uplink loss',need+5,need-2,0,100]],
        tests:[
          read('Gateway owner','ARP and virtual address table',`Clients use ${gateway}${vip}`,c=>[c.gw===vip,
            `${gateway}${c.gw} → ${c.gw===vip?'shared MAC':c.gw===1?'router A only':c.gw===2?'router B only':'no reply'}`,
            'A physical address follows a machine. The virtual address follows the elected router.']),
          read('Carrier cut','Withdraw A’s upstream','B wins without a tie',c=>[lead-c.drop<100,
            `Normal A ${lead} / B 100\nCut A ${lead-c.drop} / B 100 · ${lead-c.drop<100?'B forwards':lead-c.drop===100?'tie, depends on address':'A still active'}`,
            'A cable to the clients can stay up during an upstream outage. Compare priorities after the tracked failure.']),
        ],
        sketch:(c,{box,bar})=>box('Active priority after loss',bar('A',lead-c.drop,150,'points')+bar('B',100,150,'points',2)),
      },
      {
        title:'A gateway for one tag', points:'2.1.subif 2.2.svi 2.2.dot1q 1.6.p2p',
        caller:'A new counter has a gateway on paper but cannot reach another subnet. Terminate its tag on the device that owns layer 3.',
        contract:`VLAN ${vlan} arrives tagged. ${mode==='SVI'?'The multilayer switch owns the gateway. Its VLAN is active with a forwarding port.':'The access switch has no layer 3 function. A point-to-point trunk runs to a router with one physical interface.'}`,
        idea:'A switch virtual interface (SVI) routes for a VLAN on a multilayer switch. A router can divide a single trunk into tagged subinterfaces. The tag must agree at both ends.',
        walk:'Read the ownership line. Give the IP interface to the device doing the routing. Compare the arriving tag with the interface’s VLAN.',
        fields:[['layer','Gateway interface',mode,mode==='SVI'?'Subinterface':'SVI',['SVI','Subinterface','Untagged port']],['dot','VLAN at termination',vlan,vlan+1,1,4094]],
        tests:[
          read('Device budget','Port and license list','Routed interface supported',c=>[c.layer===mode,
            `${mode==='SVI'?'Switch routing enabled · no external router':'L2 switch · one router trunk'}\nSelected ${c.layer}`,
            'Choose the kind of routed interface this device can supply, then check the tag independently.']),
          read('Arrival tag','802.1Q header and table','Frame maps to its intended network',c=>[c.dot===vlan,
            `Incoming VID ${vlan} · gateway mapping ${c.dot}`, 'A tag identifies the broadcast domain. It is independent of the third octet.']),
        ],
      },
      {
        title:'Two route decisions', points:'2.1.bgp 2.1.eigrp 2.1.ospf 2.1.ad',
        caller:'A retired source still advertises a clinic prefix. Choose the local route source and the preferred provider on a separate internet edge.',
        contract:`Same /24 from ${received.join(' and ')}. ${withdrawn==='None'?'All sources approved.':withdrawn+' retired. Reject only its copy.'} At the BGP edge prefer ${peers[0]} for outbound traffic. Peers tie on weight. Set local preference 200 for one, others keep 100.`,
        idea:'Compare administrative distance between routing sources for the same prefix on a Cisco router. Lower wins. Inside BGP, higher local preference wins when earlier decision factors tie. These are separate decisions.',
        walk:'Withdraw only a retired source. Compare the remaining distances. At the border, give the signed provider the higher local preference and inspect the selected route.',
        fields:[['rejected','Reject clinic route from',withdrawn,withdrawn==='None'?'Internal EIGRP':'None',sourceOptions],['lp','BGP peer with preference 200',peers[0],peers[1],['Canal','Tower','Dock']]],
        tests:[
          read('Clinic RIB','Candidate table · identical prefix','Only approved routes and correct winner',c=>[winner(c)===preferred&&c.rejected===withdrawn,
            received.map(x=>`${x} · AD ${distance[x]} · ${x===c.rejected?'filtered':'eligible'}`).join('\n')+`\nInstalled ${winner(c)} · filter ${c.rejected}`,
            'A valid backup must stay eligible. Internal EIGRP, OSPF and external EIGRP have different default distances.']),
          read('Carrier choice','Separate BGP router · best path','Approved provider is best',c=>[c.lp===peers[0],
            peers.map(id=>`${id} · local pref ${id===c.lp?200:100}`).join('\n')+`\nSelected ${c.lp}`,
            'BGP compares paths here before the routing table compares competing routing sources.']),
        ],
      },
      {
        title:'A spare that can forward', points:'2.2.stp 5.3.roles 5.3.states 1.6.hybrid',
        caller:'The new wing combines a star of desk links with redundant uplinks. Only one should forward at the access switch at a time.',
        contract:`On a non-root access switch, ${first} must be the root port and ${spare} the alternate. ${stub} ends on a desk. ${spare} total root cost 20. Set the preferred total strictly lower. RSTP is enabled.`,
        idea:'Rapid spanning tree separates a port’s role from its current state. The lowest-cost path to the root normally forwards. An alternate discards until it replaces the failed path.',
        walk:'Trace the two routes to the root. Choose the spare that actually reaches it. Compare total costs and run a pull test. The model shows settled states.',
        fields:[['cost',first+' total root cost',10+n%6,24+n,1,60],['alt','Secondary circuit to patch',spare,stub,['U1','U2','U3']]],
        tests:[
          read('Root port','RSTP costs · both candidate links','Preferred cost below 20',c=>[c.cost<20,
            `${first} ${c.cost} · ${spare} 20\n${c.cost===20?'Tie, compare bridge IDs':primary(c)+' root / forwarding on intended pair'}`,
            'The design requires an unambiguous cost winner. A tie can use a different tiebreaker.']),
          read('Pull test','Lift the designated primary','Alternate becomes root / forwarding',c=>[c.alt===spare,
            `${c.alt} · ${c.alt===stub?'desk edge, no BPDU':c.alt===first?'same circuit as primary':c.cost<20?'alternate / discarding → root / forwarding':'already lowest or tied → root / forwarding'}\nAfter cut · ${c.alt===spare?'root reachable':'no independent path'}`,
            'A spare cable counts only if it reaches the root through another circuit. Check the settled state after the cut.']),
        ],
      },
    ]);
}
