// The middle of the campaign. Checks observe the live simulator. Only campaign goals can close an incident.
// Keep this module free of app state so a running coach can be reconstructed from a saved shift.
function shiftTutorKit(iosIs,parseDhcpd) {
  const access='ACCESS-SW', floor='DIST-SW-B', edge='EDGE-RTR', dispatch='DISPATCH-01';
  const kiosk='GUEST-KIOSK', staff='STAFF-LAPTOP', server='CORE-SRV', ward='NURSE-STATION';
  const dhcp='/etc/dhcp/dhcpd.conf', portal='curl https://portal.example.net', clinic='curl https://clinic.ops.example/health';
  const normalize=line=>line.trim().toLowerCase().replace(/\s+/g,' ');
  const ran=(c,dev,cmd)=>c.ran(dev,line=>{
    if(normalize(line)===normalize(cmd))return true;
    if(![access,floor,edge].includes(dev))return false;
    const nums=x=>(x.split('|')[0].match(/\d+/g)||[]).join('.');
    return nums(line)===nums(cmd)&&iosIs(line,cmd);
  });
  const step=(id,where,title,text,how,learned,done,must=false)=>({
    id,where,title,cmd:text?{dev:where,text}:undefined,how,learned,
    done:done||(c=>ran(c,where,text)),must,
  });
  const last=(dev,text,how)=>step('verify',dev,'Prove the repair',text,how,'',()=>false);
  const enable=(id,dev)=>step(id,dev,'Use privileged mode','enable',
    'Check the prompt. Type enable to change > into #. If it already ends in #, continue to the checks.',
    'Privileged mode lets you inspect settings. Nothing on the network changed.');
  const config=(id,dev)=>step(id,dev,'Open configuration mode','configure terminal',
    'Enter configure terminal at the # prompt. Use end first if you are still inside a previous change.',
    'Changes here affect the running device. Read the new prompt before selecting an interface.');
  const iface=(id,dev,name,clue)=>step(id,dev,'Select '+name,'interface '+name,clue,
    'Only commands in this interface context change the selected port. Check the number carefully.');
  const end=(id,dev)=>step(id,dev,'Return to the # prompt','end',
    'Leave configuration mode with end before running the next test.',
    'Leaving configuration mode does not prove that a user can get through.');
  const station=(c,id)=>c.eng.s.devices[id];
  const healthy=(c,...indexes)=>indexes.every(k=>c.goal(k));
  const boot=(host,id,how)=>step(id,host,'Discard the old lease','ipconfig /release',how,
    'The client has dropped the old address. A new discovery can use the current broadcast domain.');
  const renew=(host,id,why)=>step(id,host,'Request a new lease','ipconfig /renew',
    'Request a lease. Compare the network and default gateway with the address plan. If they are wrong, check the path back to the server.',
    why,c=>c.goal(0),true);
  const cameraScope=(c,cfg)=>{
    const gw=station(c,edge).subifs['Gi0/1.40']?.ip;
    if(!gw||gw.len>26)return false;
    return !!cfg?.subnets?.some(s=>s.len===gw.len&&s.net===(gw.addr&s.mask)>>>0&&
      s.options?.routers?.includes(gw.addr)&&s.ranges?.reduce((n,[lo,hi])=>n+hi-lo+1,0)>=50);
  };
  const cameraFile=c=>{const r=parseDhcpd(c.file(server,dhcp)||'');return r.ok&&cameraScope(c,r.cfg||r);};
  return {access,floor,edge,dispatch,kiosk,staff,server,ward,dhcp,portal,clinic,ran,step,last,enable,config,iface,end,station,healthy,boot,renew,cameraScope,cameraFile};
}

function segmentGuide(t) {
  const {access,edge,kiosk,clinic,portal,step,last,enable,config,iface,end,station,healthy,boot,renew}=t;
  return [
    step('address',kiosk,'Read the visitor address','ipconfig /all',
      'Compare the kiosk address and router with the guest row in Map → IPAM. A working connection can still be in the wrong network.',
      'The clinic uses 10.42.10.0/24. Guests belong in 10.42.30.0/24. The lease tells you which broadcast domain answered.'),
    step('exposure',kiosk,'Check the boundary',clinic,
      'Check the clinic health endpoint from the simulated visitor kiosk. Predict whether a visitor should receive an HTTP 200.',
      'A visitor must not be able to reach this internal service. We also need a positive test after the change.'),
    enable('sw-enable',access),
    step('member',access,'Find the access point','show vlan brief',
      'Look for Gi0/6, the port serving the guest access point. Which VLAN lists it?',
      'The switch puts untagged traffic into the access VLAN. All visitors on this access point share that choice.'),
    config('sw-config',access),
    iface('select-ap',access,'g0/6','Select the physical port labeled GUEST-AP. Keep the router trunk on Gi0/1 intact.'),
    step('separate',access,'Move the access point','switchport access vlan 30',
      'Use the VLAN from the guest address plan. Change only this access port.',
      'Now the broadcasts are separate. The kiosk can keep an old lease because its wireless link never went down.',
      c=>station(c,access).ports['Gi0/6'].accessVlan===c.eng.s.params.vlans.guest||c.goal(0),true),
    end('sw-end',access),
    boot(kiosk,'release','The old renewal would be unicast from the wrong network. Release it at the kiosk before asking again.'),
    renew(kiosk,'new-lease','A guest address fixes broadcast membership. The router can still forward packets to the clinic, so check the access policy too.'),
    enable('router-enable',edge),
    step('boundary',edge,'Read the guest gateway','show running-config interface g0/1.30',
      'Find the guest gateway and check for an inbound access list. Inbound here means packets arriving from guests.',
      'Apply policy near the source. Guests need address renewal, name lookup and public access. The internal records service stays private.'),
    config('router-config',edge),
    step('list',edge,'Create the guest policy','ip access-list extended GUEST-IN',
      'Use an extended list so you can match protocol, source, destination and port.',
      'An ACL stops at the first matching entry. Put specific required services before the wider block.'),
    step('allow-lease',edge,'Keep DHCP working','permit udp any any eq bootps',
      'Allow requests to the DHCP server port, UDP 67. A new client may have no source address yet.',
      'A fresh broadcast and a unicast lease renewal must both get through.'),
    step('allow-name',edge,'Allow the local resolver','permit udp 10.42.30.0 0.0.0.255 host 10.42.10.10 eq domain',
      'Allow the guest /24 to reach the resolver on UDP 53. This model uses UDP for its ordinary lookups.',
      'In this wildcard mask a zero checks a bit and a one ignores it. Only the final octet can vary.'),
    step('private',edge,'Protect the site','deny ip 10.42.30.0 0.0.0.255 10.42.0.0 0.0.255.255',
      'Block other traffic from the guest /24 to the internal /16. The two more specific permits are already above it.',
      'Filtering just TCP 443 would leave other internal paths open. This rule covers every IP protocol in the site range.'),
    step('public',edge,'Keep the public path','permit ip any any',
      'Permit the remaining traffic on this guest interface after the internal block.',
      'An unmatched packet would reach the implicit deny at the end of the list. This last rule leaves public access available.'),
    step('leave-list',edge,'Leave the list','exit','Return one level to (config)#.','The rules now exist. The router needs to know where to enforce them.'),
    iface('apply-at',edge,'g0/1.30','Select the guest subinterface. Applying the policy to the shared trunk would affect the wrong traffic.'),
    step('attach',edge,'Filter arriving guests','ip access-group GUEST-IN in',
      'Apply the list inbound. If a service is still wrong, check rule order with show access-lists and the guest interface settings.',
      'The policy must block internal access and preserve the portal in the same running configuration.',
      c=>healthy(c,0,1,2,3),true),
    end('router-end',edge),
    step('blocked',kiosk,'Test what must fail',clinic,
      'Retry the same clinic request. A working repair here produces a blocked request.',
      'The failed request is evidence only if another request can still succeed. A disconnected kiosk would fail both.',
      c=>healthy(c,0,1,2,3)&&c.ev(x=>x.host===kiosk&&x.type==='http'&&/clinic\.ops\.example/.test(x.url)&&!x.ok),true),
    last(kiosk,portal,'Verify a 200 from the public portal. If you changed the rules again, repeat the blocked clinic request on this same revision.'),
  ];
}

function loopGuide(t){
  const {access,floor,ward,clinic,step,last,enable,config,iface,end,station}=t;
  const rapid=(id,dev)=>[
    step(id+'-mode',dev,'Match the bridge protocol','spanning-tree mode rapid-pvst',
      'Use Rapid PVST+ on both switches to converge quickly when a riser fails.',
      'Each VLAN elects a root. One redundant path can wait as an alternate instead of forwarding a second copy.',
      c=>station(c,dev).stp.mode==='rapid-pvst'),
    step(id+'-enable',dev,'Restore the tree','spanning-tree vlan 1-4094',
      'Enable the disabled VLAN instances here. Leave both inter-switch risers in normal spanning-tree operation.',
      'Switches exchange bridge protocol data units (BPDUs) to agree which links forward. Both physical paths can remain connected.',
      c=>!station(c,dev).stp.disabled.some(([a,b])=>a<=10&&b>=10)),
    end(id+'-end',dev),
  ];
  return [
    enable('access-enter',access),
    step('flap',access,'Look for a moving address','show logging',
      'Follow a learned MAC address across the log. Do many entries bounce between the same two ports?',
      'A switch learns from source addresses. A looping frame can make a stationary device appear to move between risers.'),
    step('tree',access,'Check the clinic tree','show spanning-tree vlan 10',
      'Check whether spanning tree has put one of the redundant paths into a non-forwarding role.',
      'Without a tree, both links can flood the same broadcast back around the loop. Ethernet has no IP-style hop limit to stop it.'),
    config('access-config',access),
    iface('router-link',access,'g0/1','Confirm Gi0/1 faces EDGE-RTR. The two switch risers are Gi0/23 and Gi0/24. Do not set them to PortFast.'),
    step('edge-only',access,'Keep the router reachable','spanning-tree portfast trunk',
      'Only on Gi0/1 to the non-bridging router in this lab, let this trunk forward immediately when the tree starts.',
      'An edge port assumes there is no path back through a bridge. That assumption is unsafe between switches.'),
    step('global',access,'Return to switch settings','exit','Use exit once to return to (config)#.','Spanning tree mode applies to the bridge.'),
    ...rapid('access',access),
    enable('floor-enter',floor),config('floor-config',floor),...rapid('floor',floor),
    step('alternate',floor,'Locate the standby path','show spanning-tree vlan 10',
      'Wait for convergence and check both risers. Find the root or designated port and the alternate at the non-root end.',
      'An alternate can take over when a forwarding path fails. A disabled link cannot take over automatically.'),
    last(ward,clinic,'From the nurse station, open the clinic health URL. Expect HTTP 200. Watch how much service is lost when one riser is cut.'),
  ];
}

function relayGuide(t){
  const {edge,server,staff,clinic,step,last,enable,config,iface,end,station,renew}=t;
  return [
    step('apipa',staff,'Identify a fallback address','ipconfig /all',
      'Find the laptop address and gateway. Compare 169.254.x.x with the staff subnet on Map → IPAM.',
      'Automatic Private IP Addressing (APIPA) can give a host a local address when it gets no DHCP reply. It does not identify the broken hop.'),
    step('logs',server,'Look for the staff subnet','journalctl -u isc-dhcp-server',
      'Find offers to working clients. Look for a request relayed through 10.42.20.1.',
      'A working DHCP server can be invisible from a different VLAN. Local Discover broadcasts stop at a router.'),
    enable('enter',edge),
    step('control',edge,'Read a working relay','show running-config interface g0/1.30',
      'Use the guest gateway as a control. Find the ip helper-address line and record the server address.',
      'A relay forwards a request to the server and identifies the client network. The server uses that network to choose a scope.'),
    step('missing',edge,'Compare the staff gateway','show running-config interface g0/1.20',
      'Compare the staff and guest interfaces. Which statement explains why the server sees guest clients but no staff request?',
      'The staff clients need a relay on the interface where their broadcast arrives. The server can stay on the clinic network.'),
    config('global',edge),
    iface('staff-vlan',edge,'g0/1.20','Select the subinterface for VLAN 20 on the client side.'),
    step('forward',edge,'Set the relay destination','ip helper-address 10.42.10.10',
      'Use the address of CORE-SRV. A helper pointing to the staff gateway would point back at the relay itself.',
      'The relay can now deliver the Discover and carry the offer back to the staff LAN.',
      c=>station(c,edge).subifs['Gi0/1.20'].helpers.includes(station(c,edge).subifs['Gi0/1.30'].helpers[0])||c.goal(0),true),
    end('leave',edge),
    renew(staff,'lease','The laptop now has a staff lease. Confirm that the router and resolver options work for an actual request.'),
    last(staff,clinic,'Open the clinic application by name on STAFF-LAPTOP. A 200 response tests the lease, route and name lookup together.'),
  ];
}

function subnetGuide(t){
  const {floor,edge,server,dhcp,step,last,enable,config,iface,end,station,cameraScope,cameraFile}=t;
  return [
    step('shortage',server,'Find the rejection','journalctl -u isc-dhcp-server | grep -i free',
      'Look for a refusal when new cameras try to join.',
      'No free leases means the request arrived at the server. Count available addresses before touching the relay.'),
    step('capacity',server,'Count both endpoints','cat '+dhcp,
      'Read the camera scope at the bottom. Count .10 through .30 including both ends. How many addresses would 50 cameras and a router need?',
      'The pool has 21 addresses. A /27 has 32 total, 30 usable. Six host bits give 64 total and 62 usable. That is a /26.'),
    enable('edge-enter',edge),
    step('reserved',edge,'Find the neighboring subnet','show running-config interface g0/1.41',
      'The doors use a /27 beginning at .64. Mark .64 through .95 as unavailable. A /26 starts at a multiple of 64.',
      'A .64/26 or .0/25 would overlap the doors. The .128/26 block ends at .191 and leaves both boundaries outside the host range.'),
    config('edge-config',edge),
    iface('cam-interface',edge,'g0/1.40','Choose the camera subinterface. Keep .41 for the doors.'),
    step('gateway',edge,'Choose a usable router address','ip address 10.42.40.129 255.255.255.192',
      'Use a free /26. The example takes the first host of .128/26. Remember which block you chose when setting the scope.',
      '255.255.255.192 leaves six host bits. A wider interface alone cannot add any addresses to a DHCP pool.',
      c=>station(c,edge).subifs['Gi0/1.40']?.ip?.len<=26||c.goal(0),true),
    end('edge-end',edge),
    step('scope',server,'Match the camera scope','nano '+dhcp,
      'Edit only the CAMERAS block. For .128/26 use subnet 10.42.40.128 netmask 255.255.255.192, range 10.42.40.140 10.42.40.190 and option routers 10.42.40.129. Keep braces and semicolons. Save Ctrl+O, Enter. Exit Ctrl+X.',
      'The example offers 51 leases. It excludes the gateway, the network number and .191, the broadcast address. The running service still needs to load the file.',
      c=>cameraFile(c)||c.goal(0),true),
    step('load',server,'Load the new configuration','systemctl restart isc-dhcp-server',
      'Restart the service. If it fails, read journalctl -u isc-dhcp-server for the line number and correct the file.',
      'Clients keeping an old address can still be off the new subnet. Bounce only the camera access link to prompt a new request.',
      c=>{const s=station(c,server).services['isc-dhcp-server'];return s.active&&cameraScope(c,s.cfg)||c.goal(0);},true),
    enable('floor-enter',floor),config('floor-config',floor),
    iface('bank',floor,'g0/4','Select the camera bank port on DIST-SW-B. Confirm the number before taking it down.'),
    step('off',floor,'Interrupt just the bank','shutdown',
      'Take this lab port down briefly. In production this would need a maintenance window.',
      'The local link is down. Re-enable it immediately to trigger fresh client requests.',
      c=>!station(c,floor).ports['Gi0/4'].adminUp||c.goal(0)),
    step('on',floor,'Reconnect the cameras','no shutdown',
      'Bring the port back. Give DHCP a few seconds to replace the old addresses. Check the scope, router and lease count if the feeds stay dark.',
      'The cameras need a working route to the recorder as well as 50 individual leases.',
      c=>c.goal(0),true),
    end('floor-end',floor),
    last(server,'dhcp-lease-list','Count the camera leases or open the CCTV wall in Sector B. All 50 feeds and the door controllers must work together.'),
  ];
}

function duplexGuide(t){
  const {access,edge,dispatch,step,last,enable,config,iface,end,station}=t;
  return [
    step('measure',dispatch,'Locate the loss','pathping backup.example.net',
      'Separate simple reachability from reliability. Read the first hop where loss starts and continues downstream.',
      'The link is up. Loss that starts before the WAN points to the local path. Compare both ends of the link.'),
    enable('switch-enter',access),
    step('half',access,'Inspect the switch end','show interfaces g0/1',
      'Record speed, duplex and late collisions. Compare the counter values with the router end next.',
      'A half-duplex sender listens for other traffic. A full-duplex peer can send at the same time, creating apparent late collisions.'),
    enable('router-enter',edge),
    step('full',edge,'Inspect the router end','show interfaces g0/1',
      'Compare the setting with ACCESS-SW Gi0/1. Look for full duplex, runts and CRC errors.',
      'A CRC error means the received frame failed its integrity check. Opposite duplex modes explain the errors more specifically than a bad cable guess.'),
    step('forced',edge,'Read the forced settings','show running-config interface g0/1',
      'Find any manually fixed values. Compare them with the switch’s automatic configuration.',
      'At 100 Mb/s the automatic end can detect a forced partner’s speed and fall back to half duplex. Use matching negotiation at both ends.'),
    config('global',edge),
    iface('uplink',edge,'g0/1','Select the physical connection. A VLAN subinterface does not negotiate with a wire.'),
    step('speed',edge,'Allow speed negotiation','speed auto',
      'Restore automatic speed on the router, then match the duplex policy.',
      'Speed describes the line rate. Duplex controls whether both sides can transmit at once.',
      c=>station(c,edge).ports['Gi0/1'].speed==='auto'||c.goal(0)),
    step('duplex',edge,'Match duplex negotiation','duplex auto',
      'Let both partners negotiate. Wait briefly for the link to return.',
      'Historical counters can remain high. Look for new errors and use a fresh quality test.',
      c=>{
        const port=station(c,edge).ports['Gi0/1'],peer=station(c,access).ports['Gi0/1'];
        return c.goal(0)&&port.adminUp&&port.duplex===peer.duplex;
      },true),
    end('leave',edge),
    last(dispatch,'pathping backup.example.net','Repeat pathping from DISPATCH-01. Confirm zero loss under load. A test call with a mean opinion score of at least 4.0 is another valid proof.'),
  ];
}

function offersGuide(t){
  const {access,kiosk,portal,step,last,enable,config,iface,end,station,boot,renew}=t;
  const sw=c=>station(c,access);
  const protects=c=>c.goal(2);
  return [
    step('lease',kiosk,'Read the source of the lease','ipconfig /all',
      'Look at the gateway and the DHCP server. Compare them with the guest plan and the authorized server at 10.42.10.10.',
      'An offer can carry a usable address and still send traffic through the wrong gateway. A lease is evidence of a reply, not proof of its origin.'),
    enable('privileged',access),
    step('locate',access,'Trace the unexpected device','show mac address-table vlan 30',
      'Compare the learned ports with the guest access point on Gi0/6 and the router on Gi0/1. Which other lobby jack is active?',
      'The learned address points to Gi0/9. Taking that jack down contains the immediate fault. A different jack would still accept an unauthorized offer.'),
    config('global',access),
    iface('lobby',access,'g0/9','Select only the unexpected lobby jack. Keep the guest access point and the router uplink in service.'),
    step('isolate',access,'Contain the current device','shutdown',
      'Disable the identified lab port. Next protect other visitor ports against the same failure.',
      'A port shutdown follows a cable. A DHCP snooping policy controls server replies even if a device moves.',
      c=>!sw(c).ports['Gi0/9'].adminUp||protects(c)),
    step('exit-port',access,'Return to global mode','exit',
      'Type exit once. Check for the (config)# prompt before entering the switch-wide commands.',
      'DHCP snooping needs global and VLAN activation, then a trusted path for real server replies.'),
    step('start',access,'Enable DHCP snooping','ip dhcp snooping',
      'Enable inspection on the switch. Next limit it to the affected VLAN.',
      'The switch can distinguish client messages from offers and acknowledgments that should come only from a trusted direction.',
      c=>sw(c).snoop.enabled),
    step('vlan',access,'Select the guest VLAN','ip dhcp snooping vlan 30',
      'Apply inspection to the guest broadcast domain.',
      'Untrusted access ports may send requests. Server replies must arrive on a trusted port.',c=>sw(c).snoop.vlans.includes(30)),
    step('relay',access,'Check the relay policy','no ip dhcp snooping information option',
      'This lab relay rejects a client-side request that already has option 82 and a zero relay address. Turn off insertion on this switch.',
      'This setting fits the relay on this site. Other networks can use relay information to select policy.',c=>sw(c).snoop.opt82===false),
    iface('trusted',access,'g0/1','Select only the uplink toward the authorized relay. Never trust a visitor jack.'),
    step('trust',access,'Allow server replies','ip dhcp snooping trust',
      'Trust the uplink and check whether a fresh client can obtain a legitimate offer.',
      'Trust describes where server replies may enter. It does not replace the lease the kiosk already holds.',
      c=>sw(c).ports['Gi0/1'].snoopTrust&&protects(c),true),
    end('leave',access),
    boot(kiosk,'release','Discard the previous gateway and resolver. An earlier lease survives a change of switch policy.'),
    renew(kiosk,'lease-again','The authorized server supplied a guest address. Verify the portal and watch what happens if the unwanted device changes ports.'),
    last(kiosk,portal,'Confirm a 200 from the visitor portal. The kiosk must keep its legitimate lease and stay isolated from internal services.'),
  ];
}

export function addShiftGuides(coaches,iosIs,parseDhcpd){
  // Keep the original facilitator links on their registered lesson and campaign protocols.
  if(typeof location!=='undefined'&&/(?:^\?|&)(?:playtest|lesson)(?:=|&|$)/.test(location.search))return;
  const kit=shiftTutorKit(iosIs,parseDhcpd);
  Object.assign(coaches,{
    M05:segmentGuide(kit),M06:loopGuide(kit),M07:relayGuide(kit),
    M08:subnetGuide(kit),M09:duplexGuide(kit),M10:offersGuide(kit),
  });
}
