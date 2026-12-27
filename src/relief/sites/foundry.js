// R101–R105. Device groups, Admission, Web policy, Screened subnet.
import { siteLab } from '../field.js';

export function foundry(n) {
  const { pick, rotated, next, read, plan }=siteLab(n);
  const roles=['Telemetry sensors','Plant control','Visitors','Personal staff phones'];
  const services=['Telemetry gateway','Control broker','Internet only','Staff portal'];
  const vlans=rotated(['110','120','130','140'],Math.floor(n/4));
  const k=n%4, visible=roles.map((r,i)=>`${vlans[i]} · ${r} → ${services[i]}`).join('\n');
  const methods=['Certificate 802.1X','MAC + restricted segment','Open admission'];
  const legacy=n%2===0, method=methods[+legacy], port=3+n;
  const labels=['02:40:00:01:20:A1','02:40:00:01:20:B3','02:40:00:01:20:D4'];
  const legal=pick(labels,Math.floor(n/3)), policy=pick(['Maintenance','Intake','Archive']);
  const domains=rotated(['work.example','schedule.example','stock.example'],n);
  const types=['Documents','Executable files','Unapproved video'], reject=pick(types,Math.floor(n/3));
  const tiers=['Screened subnet','Trusted LAN','Management LAN'];
  const gate=4000+n, target=8400+n, source=['Web tier','Any host','Internet','No source'];
  return plan('Ward B','Fence off the plant network',`Plant annex ${n+1}`,
    'An open day at the plant','Bring the public status page online, keep visitors out of control systems, admit only approved equipment and preserve staff access to required content.',
    ['Visitor','Web front end','Access policy','Plant broker'],[
      {
        title:'The four colored outlets',points:'4.1.iot 4.1.ot 4.1.guest 4.1.byod 4.3.acl 5.3.vlan',
        caller:'Assign the new endpoint to its own zone and allow only the approved destination. A correct VLAN alone will not enforce the service policy.',
        contract:`New endpoint · ${['an industrial temperature sensor that reports readings','an operations console for the supervised control process','a visitor’s tablet','a personal phone enrolled for staff use'][k]}. Consult the segmentation matrix. All other paths default to deny. Management stays out of reach.`,
        idea:'IoT devices often send telemetry to one gateway. Operational technology includes industrial control and SCADA functions. Guests and staff-owned devices can have different entitlements. Segmentation separates the devices and policy controls what may cross.',
        walk:'Identify the device’s role. Match it to the zone ID and destination in the matrix. Verify one allowed request and the refused control requests. Keep all work inside this simulator.',
        fields:[['zone','Access VLAN',vlans[k],vlans[(k+1)%4],['110','120','130','140']],['allow','Only allowed service',services[k],services[(k+2)%4],services]],
        tests:[
          read('Segment matrix','Access switch record','Device class matches the assigned VLAN',c=>[c.zone===vlans[k],
            `${visible}\nAssigned ${c.zone} → ${roles[vlans.indexOf(c.zone)]}`,
            'A personal staff device is still outside the control network. Its enrollment policy determines the destination.']),
          read('Reachability matrix','Application permissions for this port','Permit the approved service only',c=>[c.allow===services[k],
            `${visible}\nRequired class ${roles[k]}\n`+services.map(s=>`${s} · ${c.allow===s?'permit':'deny'}`).join('\n')+'\nManagement · deny',
            'A successful connection to one destination is insufficient. Check endpoints the client must never reach.']),
        ],
        sketch:(c,{signal})=>signal('Policy path',[['Endpoint',roles[k]],['VLAN',c.zone],['Permitted',c.allow]]),
      },
      {
        title:'One old sensor',points:'4.3.macf 4.3.dot1x 4.3.portsec 4.3.trust 4.1.iot',
        caller:'Reconcile the asset record and restore the strongest supported port policy. Block unrelated devices on the same jack.',
        contract:`Port ${port}, installed address ${legal}. ${legacy?'The approved legacy sensor cannot use 802.1X. Its exception permits a MAC allowlist only inside the isolated sensor VLAN.':'The replacement supports certificate-based 802.1X. No exception on this port.'} Keep the physical inventory accurate for both device types.`,
        idea:'802.1X can verify device credentials at admission. A MAC filter recognizes an address without proving the device’s identity. A legacy exception therefore requires isolation, limited reach and monitoring.',
        walk:'Compare the equipment capability with the exception. Match the registered address exactly. Test the approved endpoint and an unrelated endpoint. For a legacy record keep its service scope restricted.',
        fields:[['method','Admission method',method,methods[2],methods],['asset','Recorded hardware address',legal,next(labels,legal),labels]],
        tests:[
          read('Capability record','Managed enrollment register','Strongest supported method under this policy',c=>[c.method===method,
            `Port ${port} · 802.1X ${legacy?'unsupported':'available'} · exception ${legacy?'isolated VLAN only':'none'}\nPlan ${c.method}`,
            'A policy that all the devices fail cannot provide authorized service.']),
          read('Asset match','Port and inventory comparison','The approved address is recorded',c=>[c.asset===legal,
            `Installed ${legal}\nInventory ${c.asset}`,
            'The equipment record supports operations. It never replaces a certificate when one is required.']),
          read('Admission replay','Two fixed device records','Approved device online and unrelated device denied',c=>{
            const allowed=c.method===methods[2]||c.method===methods[0]&&!legacy||c.method===methods[1]&&c.asset===legal;
            const other=c.method===methods[2]||c.method===methods[1]&&c.asset===next(labels,legal);
            return [allowed&&!other,`Approved ${allowed?'admitted':'blocked'} · unrelated ${other?'admitted':'blocked'}`,
              'Confirm reach and isolation. The separate capability check still enforces the approved method.'];
          }),
        ],
      },
      {
        title:'A safe download disappears',points:'4.3.url 4.3.content 1.2.proxy',
        caller:'Repair the web gateway. Block a retired site, keep the current business site working, and refuse a prohibited file category even on an allowed site.',
        contract:`${policy} uses ${domains[0]}. Retired host ${domains[1]} must be blocked. Block ${reject.toLowerCase()} at the managed content gateway. All other sites and classes in the fixture must stay available. The gateway receives trusted content labels.`,
        idea:'A URL rule chooses a destination or path. A content rule evaluates the material returned. A trusted destination can still deliver a file that violates the local policy. Here the gateway already has authorized access to the labels.',
        walk:'Apply each rule to one dimension. Test a permitted file on the working site and the same file on the retired site. Next, try the prohibited content class on the working site.',
        fields:[['block','Blocked host',domains[1],domains[0],domains.slice().sort()],['class','Denied content',reject,next(types,reject),types]],
        tests:[
          read('Destination probe','Same permitted file across three hostnames','Only the retired host is denied',c=>[c.block===domains[1],
            `Retired ${domains[1]}\n`+domains.map(host=>host+' → '+(host===c.block?'blocked':'available')).join('\n'),
            'A destination rule should leave other business hosts reachable.']),
          read('Content probe','Content rule replay after host check','Deny the prohibited class only',c=>[c.class===reject,
            `Policy excludes ${reject}\n`+types.map(type=>type+' → '+(type===c.class?'blocked':'available')).join('\n'),
            'Content classification is evaluated separately from the destination in this fixture.']),
        ],
      },
      {
        title:'A window onto the plant',points:'4.3.screened 4.3.acl 4.3.trust 1.2.firewall',
        caller:'Publish the read-only status page. Restrict backend access to the web tier. A direct public connection to internal systems must fail.',
        contract:`The public front end must sit between the Internet and internal zones in a separate subnet. Public entry uses approved TCP ${gate}. Only this web tier may request the status broker on TCP ${target}. No other transit is approved. Default deny remains on.`,
        idea:'A screened subnet separates public services from the trusted network. A front-end rule controls entry. A second boundary should allow only the exact source and service needed behind that front end.',
        walk:'Check the front-end placement and listener. Compare source restrictions with the backend port. Replay a status request, a direct external request and a request from a different zone.',
        fields:[['tier','Front-end location',tiers[0],tiers[1+n%2],tiers],['entry','Public listener TCP',gate,gate+1,1,65535],['source','Broker rule source',source[0],source[1],source],['broker','Broker rule TCP',target,gate,1,65535]],
        tests:[
          read('Zone drawing','Front-end placement','Entry service separated from trusted and management systems',c=>[c.tier===tiers[0],
            `Internet → ${c.tier} → internal boundary\n${c.tier===tiers[0]?'Dedicated public zone':'Sensitive zone exposed'}`,
            'A public listener belongs in its dedicated zone under this design.']),
          read('Listener test','Public entry replay','Service answers on the contracted port',c=>[c.entry===gate,
            `TCP ${gate} → listener ${c.entry} · ${c.entry===gate?'accepted':'unavailable'}`,
            'A working public listener proves only the front half of the path.']),
          read('Broker policy','Three sources to the real backend port','Web tier passes, Internet and staff do not',c=>{
            const from=['Web tier','Internet','Staff LAN'];
            const permit=from.map(s=>c.broker===target&&(c.source==='Any host'||s===c.source));
            return [permit[0]&&!permit[1]&&!permit[2],`Rule ${c.source} · TCP ${c.broker}\nBroker TCP ${target}\n`+from.map((s,i)=>`${s} → ${permit[i]?'permit':'deny'}`).join('\n'),
              'A broad permit might restore the page while exposing the broker to other networks. Confirm the denials too.'];
          }),
        ],
        sketch:(c,{signal})=>signal('Two boundaries',[['Entry','TCP '+c.entry],['Location',c.tier],['Source',c.source],['Broker','TCP '+c.broker]]),
      },
    ]);
}
