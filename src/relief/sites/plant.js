// R71–R75. Distribution, Power, Environment, Rack plan.
import { siteLab } from '../field.js';

export function plant(n) {
  const { pick, rotated, next, read, plan } = siteLab(n);
  const outlets=['B-14','B-16','B-18'], panels=rotated(['P07','P12','P23'],n+1);
  const strand=rotated(['F02','F04','F08'],Math.floor(n/3));
  const k=(n+Math.floor(n/3))%3, vlan=110+n, names=rotated(['Records','Nurses','Imaging'],n+2);
  const map=outlets.map((jack,i)=>`${jack} → ${panels[i]} → ${names[i]} · tag ${vlan+i}`).join('\n');
  const outletsP=['A','B','C'], outlet=pick(outletsP), load=180+n*10;
  const spare=rotated([40,90,0],n), present=id=>900-load+(id===outlet?-50:30+spare[outletsP.indexOf(id)]);
  const cabinets=['Rack 2','Rack 5','Rack 8'], active=pick(cabinets,Math.floor(n/3));
  const inlet=20+n%5, rh=42+2*(n%6);
  const ready=n%2===0, actions=['Release','Hold for facilities'];
  const base=4+n, bottom=base+3, height=3;
  const ports=['Front','Rear','Side'], face=pick(ports);
  const rackRows=[`U1–${base+2} · live equipment`,`U${bottom}–${bottom+3} · free`,`U${bottom+4} · keep clear for airflow`,`U${bottom+5}–U24 · live equipment`];
  const site=plan('Ward B','Commission the wiring room',`Floor ${n+2} · wing B`,
    'The room inspection','Trace the ward outlet, secure the power feed and sign off the rack only when facilities and equipment limits permit it.',
    ['Wall outlet','Floor IDF','Fiber riser','Main frame'],[
      {
        title:'Follow a bed number',points:'2.4.idf 2.4.mdf 2.4.patch 2.4.fdp 3.1.physlog 3.1.cablemap 3.1.layers',
        caller:'A bed moved. Find its copper termination, match the right fiber handoff to the main room and put the port in the correct logical service.',
        contract:`Work at outlet ${outlets[k]}. Its former department moves with it. Terminate on the documented patch port. The floor IDF uses riser ${strand[0]} at the MDF, cross-connected to ${strand[1]} on the floor. Map the access port using the old department record.`,
        idea:'The floor’s intermediate distribution frame collects local runs. A fiber distribution panel organizes uplinks to the main distribution frame. A physical path is layer 1. The VLAN is layer 2. A routed gateway is layer 3.',
        walk:'Trace the wall label across the cable map. Read the local end of the fiber pair. Match the service tag for the department, then check the gateway that would answer there.',
        fields:[['patch','Patch panel',panels[k],panels[(k+1)%3],panels],['fiber','Local fiber pair',strand[1],strand[0],strand],['tag','Access VLAN',vlan+k,vlan+(k+1)%3,1,4094]],
        tests:[
          read('Copper tags','Patch panel register','Correct outlet and copper port',c=>[c.patch===panels[k],
            `${map}\nRequest ${outlets[k]} · selected ${c.patch} reaches ${outlets[panels.indexOf(c.patch)]}`,
            'The panel is passive. Changing a VLAN cannot reconnect a different wall jack.']),
          read('Riser trace','Fiber distribution record','IDF pair terminates on the assigned MDF pair',c=>[c.fiber===strand[1],
            `MDF ${strand[0]} → IDF ${strand[1]}\nLocal ${c.fiber} → ${c.fiber===strand[1]?'ward uplink':'unassigned pair'}`,
            'Panel labels can differ between the two rooms. Check both ends of the documented path.']),
          read('Service map','VLAN and gateway diagram','Assigned department reaches its gateway',c=>[c.tag===vlan+k,
            `${map}\n${outlets[k]} needs ${names[k]}\nL2 tag ${c.tag} → L3 ${c.tag>=vlan&&c.tag<=vlan+2?`10.${n+1}.${c.tag}.1`:'no local interface'}`,
            'An intact run can still reach the wrong gateway. Compare the logical service with the change record.']),
        ],
        sketch:(c,{signal})=>signal('Three records',[['Copper',c.patch],['Fiber',c.fiber],['VLAN',c.tag]]),
      },
      {
        title:'Reserve for the new switch',points:'2.4.pdu 2.4.load 2.4.lock 4.1.locks 3.1.rackd',
        caller:'Schedule the new switch on an approved feed and secure its actual enclosure. The maintenance aisle must stay accessible.',
        contract:`Switch peak ${load} W. Each PDU has a 900 W operating ceiling after site derating. The switch mounts in ${active}. Only its cabinet lock is in scope. Use the virtual planning sheet. Facilities handles the physical installation.`,
        idea:'A power distribution unit shares a feed across several loads. Sum peak demands against the local operating limit. A locked cabinet limits physical access to its equipment and ports.',
        walk:'Compare the remaining watts on each PDU with the peak load. Check the cabinet number on the equipment record before applying the one available lock.',
        fields:[['pdu','PDU for planned load',outlet,next(outletsP,outlet),outletsP],['lock','Secure enclosure',active,next(cabinets,active),cabinets]],
        tests:[
          read('Peak interval','PDU planning meter','Every planned total ≤ 900 W',c=>[present(c.pdu)+load<=900,
            outletsP.map(id=>`${id} · ${present(id)} W + ${c.pdu===id?load:0} W = ${present(id)+(c.pdu===id?load:0)} W`).join('\n')+'\nOperating limit 900 W',
            'Existing load consumes part of the feed before the new device starts.']),
          read('Cabinet record','Asset and access log','Protect the assigned cabinet',c=>[c.lock===active,
            `Switch → ${active}\n${cabinets.map(id=>id+' · '+(c.lock===id?'locked':'service access')).join('\n')}`,
            'Locking an adjacent cabinet would still expose the target ports.']),
        ],
        sketch:(c,{bar,box})=>box('Watts per feed',outletsP.map((id,i)=>bar('PDU '+id,present(id)+(c.pdu===id?load:0),900,'W',1+i%2)).join('')),
      },
      {
        title:'Before the room goes live',points:'2.4.humid 2.4.temp 2.4.fire 3.1.change',
        caller:'Calibrate the two monitoring alerts against the room specification. Record whether the new rack may enter service after calibration.',
        contract:`Room-specific intake test at ${inlet} °C and ${rh}% RH must pass. Raise an alert at the first whole unit above each of those figures. A current fire suppression inspection is mandatory for release. Facilities owns the life safety systems.`,
        idea:'Network rooms track air temperature and relative humidity separately. A normal reading does not prove an alarm works. The inspection record is a separate release condition.',
        walk:'Replay one normal and one high sample per sensor. Alerts trigger at or above your chosen threshold. Check the inspection status before recording a release or hold. This exercise changes monitoring only.',
        fields:[['temp','Intake alert at',inlet+1,inlet+4,15,40,'°C'],['humidity','Humidity alert at',rh+1,rh-1,20,85,'% RH'],['permit','After both sensor tests',actions[+!ready],actions[+ready],actions]],
        tests:[
          read('Intake alarm','Two simulated temperatures','First quiet, second alerts',c=>[c.temp===inlet+1,
            `Threshold ${c.temp} °C\n`+[inlet,inlet+1].map(v=>`${v} °C → ${v>=c.temp?'alert':'quiet'}`).join('\n'),
            'Probe the exact boundary to catch a threshold that misses the first high sample.']),
          read('Humidity alarm','Two simulated RH samples','First quiet, second alerts',c=>[c.humidity===rh+1,
            `Threshold ${c.humidity}% RH\n`+[rh,rh+1].map(v=>`${v}% RH → ${v>=c.humidity?'alert':'quiet'}`).join('\n'),
            'Relative humidity reports a percentage. It has its own approved range.']),
          read('Release log','Facilities inspection register','Record the correct action assuming both sensors pass',c=>[c.permit===actions[+!ready],
            `Fire suppression inspection · ${ready?'current':'overdue'}\nProposed after sensor tests · ${c.permit}`,
            'Only authorized staff may clear a missing safety inspection. A hold is a successful handover when release is unsafe.']),
        ],
      },
      {
        title:'A three-unit gap',points:'2.4.rack 2.4.air 3.1.rackd 3.1.hw',
        caller:'Place the enclosure and record its service access face without overlapping existing equipment or obstructing airflow.',
        contract:`Plan a ${height}U enclosure in a 24U rack. Positions count upward. The manufacturer marks the ${face.toLowerCase()} panel for cable access. Keep the reserved air path clear. Record the lowest occupied unit and access face.`,
        idea:'Rack drawings show vertical space in rack units. A 3U chassis occupies the first unit plus two more. Physical clearances and cable access also matter.',
        walk:'Find a continuous run of three open units. Add two to the proposed starting number and check the top. Compare the access label with the panel named in the installation record.',
        fields:[['mount','Lowest occupied U',bottom,bottom+2,1,22],['access','Cable access',face,next(ports,face),ports]],
        tests:[
          read('Rack overlay','Elevation drawing','Three free units with no obstruction',c=>[c.mount>=bottom&&c.mount<=bottom+1,
            `${rackRows.join('\n')}\nProposed U${c.mount}–U${c.mount+2} · ${c.mount>=bottom&&c.mount<=bottom+1?'clear':c.mount<=bottom+4&&c.mount+2>=bottom+4?'air path blocked':'space conflict'}`,
            'The first unit counts toward the chassis height. A gap left for airflow stays empty.']),
          read('Clearance','Cabinet and equipment labels','Correct face exposed for service',c=>[c.access===face,
            `Equipment connector panel · ${face}\nCabinet service opening · ${c.access}`,
            'Plan service access at installation time so a cable change will not disturb neighboring systems.']),
        ],
        sketch:(c,{span,box})=>box('Elevation · U1 to U24',span('Open',bottom-1,bottom+3,24,'4U',1)+span('Proposed',c.mount-1,c.mount+2,24,`U${c.mount}–${c.mount+2}`,2)),
      },
    ]);
  site.rack=bottom;
  return site;
}
