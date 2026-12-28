// R66–R70. Carrier, Field network, Noise, Jumbo path.
import { siteLab } from '../field.js';

export function crossing(n) {
  const { pick, read, plan, next } = siteLab(n);
  const links=['Cellular','Satellite','Wi-Fi bridge'];
  const path=pick(links), idx=links.indexOf(path);
  const telemetry=8+n, video=12+n%4, cap=telemetry+video, reserve=cap+4;
  const speeds=[idx===1?12:42,50,64], delays=[55,580,14];
  const available=k=>k===path||k===(idx===0?links[1]:links[0]);
  const link=k=>`${k} · ${available(k)?'up':k===links[0]?'no service':k===links[1]?'sky blocked':'mast offline'} · ${speeds[links.indexOf(k)]} Mb/s · ${delays[links.indexOf(k)]} ms`;
  const modes=['Ad hoc','Infrastructure','Mesh','Point to point'];
  const topo=pick(modes,1), request=[
    'Two legacy stations must talk directly without an access point, bridge or relay.',
    'Handsets must associate with one wired access point that forwards into the LAN.',
    'Three roof nodes relay traffic for each other. Losing one backhaul hop must leave another path.',
    'Two dedicated directional bridges join the clinic and one remote trailer.'
  ];
  const graph=['Station → peer','Handset → AP → LAN','Node A → B, alternate A → C → B','Bridge → bridge'];
  const vlan=221+n;
  const medium=['UTP','Shielded copper','Optical fiber'];
  const tray=pick(medium,2), run=tray==='Optical fiber'?120+n:52+n;
  const damaged=32+n, good=64+n*2, min=64;
  const mtu=pick([9000,4000,1500,8000]), allowance=pick([18,22,26]);
  const overhead=allowance===18?0:allowance===22?1:2;
  return plan('Branch clinic','Restore the mobile unit',`Road team ${n+1}`,
    'The mobile ward','Keep dispatch online, join the two work areas and deliver a full archive packet. Separate frame errors on copper from a size limit on the storage path.',
    ['Road crew','Trailer network','Wired handoff','Archive'],[
      {
        title:'A carrier in the valley',points:'1.5.cell 1.5.sat 1.5.wifi 5.4.thru 5.4.lat 5.4.bottle',
        caller:'Choose a usable uplink for the trailer and set a rate limit that passes the video and readings without using the dispatch reserve.',
        contract:`Readings ${telemetry} Mb/s plus video ${video} Mb/s. Contract caps this trailer at ${reserve} Mb/s including 4 Mb/s reserved for dispatch. Set the combined readings and video limit to use the rest. Choose an available carrier that can carry the entire contract with round trip ≤ ${[80,650,30][idx]} ms.`,
        idea:'A cellular connection needs coverage. Satellite needs an unobstructed path and can have a long round trip. A Wi-Fi bridge needs a reachable peer. Link speed alone says little about delay.',
        walk:'Read status before comparing round trips. Add the two payload rates, then subtract the protected reserve from the contract cap. Compare the two results before setting the limiter.',
        fields:[['carrier','Active bearer',path,next(links,path),links],['rate','Video and readings limit',cap,cap+4,1,80,'Mb/s']],
        tests:[
          read('Route survey','Carrier reports · rated throughput and measured delay','An available path within the delay budget',c=>[c.carrier===path,
            links.map(k=>link(k)+(c.carrier===k?' ← selected':'')).join('\n')+`\nNeed ${reserve} Mb/s · delay ceiling ${[80,650,30][idx]} ms`,
            'A lower published delay on an unreachable path is of no use. Rates shown here are observed site values.']),
          read('Busy interval','Queue replay at the handoff','All payload passes and 4 Mb/s remains',c=>[c.rate===cap,
            `Offered ${cap} Mb/s · limit ${c.rate}\nPayload held ${Math.max(0,cap-c.rate)} Mb/s\nGuaranteed headroom ${Math.max(0,reserve-c.rate)} Mb/s`,
            'A queue limit that is too low holds readings. Too high, and the contract can no longer guarantee dispatch room.']),
        ],
        sketch:(c,{box,bar})=>box('Trailer shaper',bar('Payload demand',cap,reserve,'Mb/s')+bar('Allowance',c.rate,reserve,'Mb/s',2)),
      },
      {
        title:'The trailer link',points:'2.3.mesh 2.3.adhoc 2.3.infra 2.3.p2p 1.6.hybrid 1.6.p2p 1.6.mesh',
        caller:'Refit the temporary radio system to match the site drawing. Keep its handoff separate from the staff network.',
        contract:`${request[modes.indexOf(topo)]} The capture gateway at the edge of this arrangement feeds a wired star. Its radio interface belongs in VLAN ${vlan}. The neighboring VLAN ${vlan+1} is staff only.`,
        idea:'Ad hoc stations talk as peers. Infrastructure clients use an AP. Mesh nodes can relay over multiple paths. A point-to-point bridge joins two endpoints. Combining a radio segment with a wired star creates a hybrid design.',
        walk:'Trace the devices in the request. Look for a client, a relay, or two dedicated ends. Follow the capture gateway into the wired star, then verify the tag on that separate connection.',
        fields:[['radio','Field mode',topo,next(modes,topo),modes],['edge','Gateway handoff VLAN',vlan,vlan+1,1,4094]],
        tests:[
          read('Path replay','Field equipment simulator','Paths match the requested roles',c=>[c.radio===topo,
            `${c.radio} · ${graph[modes.indexOf(c.radio)]}\nDemand · ${request[modes.indexOf(topo)]}`,
            'Count the endpoints and identify who forwards frames between them.']),
          read('Star handoff','Gateway test frame','Radio traffic reaches the field VLAN only',c=>[c.edge===vlan,
            `Frame → VLAN ${c.edge} → ${c.edge===vlan?'field collector':c.edge===vlan+1?'staff network':'unknown network'}\nField port ${vlan}`,
            'The gateway tags its wired handoff independently of the radio technology.']),
        ],
        sketch:(c,{signal})=>signal('Physical path',[['Radio',graph[modes.indexOf(c.radio)]],['Gateway','VLAN '+c.edge],['Switch','Wired star']]),
      },
      {
        title:'Errors beside the generator',points:'5.2.shield 5.2.emi 5.2.runt 5.2.crc 5.5.shint 1.5.eth',
        caller:'The generator is running. Select an approved cable assembly and set the analyzer to count short frames without losing legitimate traffic.',
        contract:`Cable route ${run} m. ${tray==='UTP'?'Quiet office, RJ45 only. No bonding provision. Use the approved unshielded lead.':tray==='Shielded copper'?'High EMI, RJ45 only. Both ends support an approved bonded shield system.':'High EMI. Optical endpoints are fitted at both ends and copper is limited to 100 m.'} The analyzer counts frames from destination MAC through FCS. Set its minimum legal Ethernet frame size.`,
        idea:'Electromagnetic interference can cause corrupted frames. A full shield installation needs suitable ends and bonding. Optical fiber is immune to electrical noise. A runt is shorter than 64 bytes including the frame check sequence, regardless of why it occurred.',
        walk:'Check the port type and length before the noise level. Choose cable compatible with the site installation. Set the analyzer boundary so 63 bytes is short and 64 bytes is legal. An analyzer setting changes the report, never the wire.',
        fields:[['wire','Replacement assembly',tray,next(medium,tray),medium],['minimum','Minimum accepted length',min,good+4,32,128,'B']],
        tests:[
          read('Generator cycle','Interface error deltas over 60 seconds','Link up, approved installation, zero CRC increments',c=>[c.wire===tray,
            `${run} m · ${c.wire}\n`+(c.wire===tray?'Approved · up · Δ CRC 0':(c.wire==='UTP'&&tray==='Shielded copper')?`Up · Δ CRC ${12+n} when generator runs`:(c.wire==='Shielded copper'&&tray==='UTP')?'Shield installation lacks approved bonding':'No compatible link'),
            'FCS errors count corrupted frames. Confirm the physical cause with a controlled comparison.']),
          read('Runt counter','Known reference frames · includes FCS','Flag every frame under 64 B only',c=>[c.minimum===min,
            `Lower bound ${c.minimum} B\n`+[damaged,63,64,good+8].map(x=>`${x} B · ${x<c.minimum?'runt':'accepted'}`).join('\n'),
            'A 64 byte frame is legal. The preamble and interframe gap are outside this measurement.']),
        ],
      },
      {
        title:'The archive that stalls',points:'2.2.mtu 2.2.jumbo 5.2.giant 1.1.encap 5.4.loss',
        caller:'Small packets work, but a storage copy stalls. Fit the required IP packet and the full Ethernet frame through the same path.',
        contract:`All fixed IP hops support ${mtu} bytes. Use that full IP MTU on the sender. The transit switch counts from destination MAC through FCS including ${overhead} VLAN tag${overhead===1?'':'s'}. Program the smallest frame limit that passes full packets. The switch supports up to 10000 bytes.`,
        idea:'An IP MTU counts the entire IP packet. Here Ethernet adds 14 header bytes and a 4 byte FCS. Each VLAN tag adds 4 more. Jumbo service requires sufficient capacity along the entire path.',
        walk:'Set the sender to the fixed route limit. For the switch, add 18 bytes plus 4 for each tag. Watch the exact boundary with one packet at the limit and one just over it. Vendors count frame overhead differently.',
        fields:[['ip','Sender IP MTU',mtu,mtu-100,576,9600,'B'],['frame','Switch maximum frame',mtu+allowance,mtu,576,10000,'B']],
        tests:[
          read('Path MTU','No-fragment IP test at sender','Match the limiting IP hop',c=>[c.ip===mtu,
            `Sender ${c.ip} B · route ${mtu} B\nMaximum without fragmentation ${Math.min(c.ip,mtu)} B\n${c.ip>mtu?'Oversize at router':c.ip<mtu?'Local size cap':'Full IP size supported'}`,
            'A no-fragment test exposes a lower IP limit even when a small echo succeeds.']),
          read('Tagged frame test','Switch fixture · sends target IP size plus link overhead','Target passes and one byte larger drops',c=>[c.frame===mtu+allowance,
            `Limit ${c.frame} B · ${overhead} tag(s)\n`+[mtu+allowance,mtu+allowance+1].map(x=>`${x} B → ${x>c.frame?'giant dropped':'forwarded'}`).join('\n'),
            'A switch can count the packet as an oversize frame even when the IP limits agree.']),
        ],
        sketch:(c,{box,bar})=>box('Transit size',bar('Sender + overhead',c.ip+allowance,10000,'B')+bar('Port ceiling',c.frame,10000,'B',2)),
      },
    ]);
}
