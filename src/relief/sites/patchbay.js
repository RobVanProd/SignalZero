// R01–R05. Patch panels, cable certification, voice VLANs and LACP.
import { fieldTools } from '../field.js';

export function patchbay(n) {
  const {pick,rotated,num,choose,meter,job,show,station}=fieldTools(n);
  const ports=rotated(['01','02','03','04'],n);
  const [clinical,publicPort,spare,printer]=ports, a=11+n,b=44+n, patient=`P${11+n}`,key=`P${31+n}`;
  const mode=p=>p===clinical?'records · VLAN '+a:p===publicPort?'visitor · VLAN '+b:p===spare?'spare · isolated':'labels · occupied';
  const jacks=ports.slice().sort();
  const wired=c=>c.records!==c.guest;
  const [recordPlug,visitorPlug]=pick([[publicPort,clinical],[publicPort,spare],[clinical,spare],[spare,publicPort],[spare,clinical]]);
  const cabinet=pick(['North','West','South']),runs=rotated(['A','B','C','D'],n+2);
  const routes={[runs[0]]:[73+n,'6A','1–8 straight'],[runs[1]]:[76,'6A','pair 4–5 open'],[runs[2]]:[68,'5e','1–8 straight'],[runs[3]]:[92,'6A','1–8 straight']};
  const voice=a+100, desk=a+10, tag=190+n, alias=200+n;
  const states=rotated(['active','passive'],n), peer=states[0], trunk=pick(['e3','e4','e5']);
  const options=['e3','e4','e5'], slots=options.filter(x=>x!==trunk);
  const pair=c=>c.bundle!=='off' && (peer==='active'||c.bundle==='active') && c.member!==trunk;
  return station('Central Station','Patch the ticket hall',`Cabinet ${cabinet} · desk ${11+n}`,
    'The arrivals queue','The ticket hall reopens after a refit. Check the two desks, recorder, phone and secondary link. Leave working connections intact.',
    [`Desk jack ${patient} belongs on records VLAN ${a}. Visitor jack ${key} belongs on VLAN ${b}. A panel socket connects the wall jack to whichever switch port you choose. Each port takes one plug. Keep the label printer on port ${printer}.`,
     `The recorder needs certified 10GBASE-T. Use Cat 6A, all four pairs intact. Permanent link ≤90 m and whole channel ≤100 m. Two 5 m patch leads are already fitted.`,
     `The phone bridges an untagged PC on VLAN ${desk}. The phone must learn voice VLAN ${voice} via LLDP-MED and send tagged audio. The data and voice networks are separate.`,
     `Only ${slots.join(' and ')} reach the same aggregation partner. ${trunk} goes to another rack. Peer mode ${peer}. Both links must carry service VLAN ${tag}. Keep VLAN ${alias} local.`],
    ['Wall jack','Patch panel','Access switch','Counter'],
    [
    job('Two green lights','1.1 1.5 2.2 5.2 5.5',(n%5?'The two link lights are green. A desk cannot reach its own service.':'Both link lights are green. The visitor kiosk reports an internal address.')+' Follow the two cords and put each desk on the right network.',
      'A patch panel joins two ends of a cable. The switch decides which local network a device joins. A virtual LAN (VLAN) separates traffic on shared equipment. A green light only proves a physical link.',
      `Trace the jack on each desk. Compare the VLAN number with the work order. Read the port labels from the service strip. Run a test print before moving the plugs. Check all three services after the repair.`,
      [choose('records',patient+' · records to port',clinical,recordPlug,jacks),choose('guest',key+' · visitor to port',publicPort,visitorPlug,jacks)],
      [meter('Follow the visitor','Cable tracer · '+key,`Visitor on VLAN ${b} alone`,c=>
        show(wired(c)&&c.guest===publicPort,`${key} → port ${c.guest}\n${wired(c)?'Link up · '+mode(c.guest):'Two plugs assigned to one port'}\n`+jacks.map(p=>`${p} · ${mode(p)}`).join('\n'),
          `The visitor needs VLAN ${b}. ${c.guest===publicPort?'That port is assigned to visitors.':'Port '+c.guest+' is assigned to '+mode(c.guest)+'.'} Green means the cable has a link. Check where it leads.`)),
       meter('Follow the records desk','Cable tracer · '+patient,`Records desk on VLAN ${a} alone`,c=>
        show(wired(c)&&c.records===clinical,`${patient} → port ${c.records}\n${wired(c)?'Link up · '+mode(c.records):'Both plugs cannot share a port'}\n`+jacks.map(p=>`${p} · ${mode(p)}`).join('\n'),
          `The records desk needs VLAN ${a}. The cable goes to port ${c.records} · ${mode(c.records)}. A spare can have a physical link and no access to records.`)),
       meter('Print a label','Sample job · ticket printer','The label printer stays online on port '+printer,c=>{
         const displaced=[c.records,c.guest].includes(printer);
         return show(!displaced,`Port ${printer} · ${displaced?'printer displaced by a desk cord':'printer connected'}\nTest page · ${displaced?'queue stalled':'one label delivered'}`,
           'The label printer is your control. A cable can fix one user and unplug another. Compare this print job before and after moving the cords.');
       })]),
    job('A short run on paper','1.5 2.4 5.2 5.5','A new recorder must keep every pair and stay inside the signed cable limits.',
      'A wire map checks continuity and pair order. A length estimate by time-domain reflectometry (TDR) answers a different question. A short cable can still be missing a pair. The permanent link excludes the patch cords.',
      'Compare all four cable tags, then add the patch cords. An open pair disqualifies the run, even when the other pairs reach the recorder.',
      [choose('run','Recorder cable run',runs[0],runs[1+n%3],['A','B','C','D'])],
      [meter('Wire map','Certification register · scan rack tags','Cat 6A and all eight conductors mapped straight',c=>{
        const [,cat,wire]=routes[c.run];
        return show(cat==='6A'&&wire==='1–8 straight',Object.keys(routes).sort().map(k=>`${k} · Cat ${routes[k][1]} · ${routes[k][2]}`).join('\n')+`\nPatched · ${c.run}`,
          'Read the cable category from the register. Continuity by itself is insufficient for certification.');
      }),meter('Channel length','TDR and installed patch leads','Permanent ≤90 m · total ≤100 m',c=>{
        const l=routes[c.run][0];
        return show(l<=90&&l+10<=100,`Run ${c.run} · permanent ${l} m\nChannel ${l} + 5 + 5 = ${l+10} m\nSurvey · `+Object.keys(routes).sort().map(k=>`${k} ${routes[k][0]} m`).join(' / '),
          'The channel includes both patch cords. Use the installed survey lengths for runs with a damaged pair.');
      })]),
    job('Two devices, one socket','1.1 1.4 2.2 5.3','Staff plug a PC into the back of a phone. Check whether calls and workstation traffic really have separate networks.',
      'The PC sends ordinary untagged Ethernet. The switch classifies it on an access VLAN. A phone can learn a separate voice VLAN using a neighbor announcement and tag its own frames.',
      `Assign the PC’s network to untagged frames. Advertise the phone’s voice network. Compare a captured voice frame with a PC frame before signing off.`,
      [num('data','Access VLAN',desk,n%2?desk:voice,1,4094),num('voice','Voice VLAN',voice,desk,1,4094),choose('lldp','LLDP-MED policy','Send',n%2?'Off':'Send',['Send','Off'])],
      [meter('PC frame','Mirrored ingress · workstation','Untagged frames enter VLAN '+desk,c=>
        show(c.data===desk,`PC → phone → switch\n802.1Q tag absent · classified ${c.data}`,
          'The phone bridges this frame. The switch’s untagged VLAN determines its broadcast domain.')),
       meter('Call frame','Power cycle phone · capture first audio packet',`Tagged VLAN ${voice} separate from PC`,c=>{
        const on=c.lldp==='Send';
        return show(on&&c.voice===voice&&c.voice!==c.data,`Voice policy · ${on?'VLAN '+c.voice:'no announcement'}\nPhone · ${on?'tag '+c.voice:'untagged on '+c.data}\nPC · access VLAN ${c.data}`,
          'Without a voice policy this model’s phone falls back to the untagged network. Check both traces.');
      })]),
    job('A pair that never forms','1.6 2.2 5.2 5.4','The new link has carrier. During a maintenance cut the counters lose the board anyway.',
      'Link Aggregation Control Protocol (LACP) combines compatible links to the same partner. Passive mode waits for negotiation. At least one end must be active. A bundle can form and still omit a needed VLAN.',
      `The first member is already wired to ${slots[0]}. Use the other port with the same partner. Read the peer mode and test with the first member removed. Carry only the service VLAN.`,
      [choose('member','Add second member',slots[1],n%4===2?slots[1]:trunk,options),choose('bundle','LACP local mode','active',n%2?'off':'passive',['active','passive','off']),num('tag','Only permitted VLAN',tag,n%4?alias:tag,1,4094)],
      [meter('Partner check','Switch · LACP neighbors','Two distinct members on one negotiated bundle',c=>{
        const up=pair(c)&&c.member!==slots[0];
        return show(up,`First ${slots[0]} / candidate ${c.member}\nPeer ${peer} · local ${c.bundle}\n${up?'2 members collecting':c.member===trunk?'Partner mismatch':c.member===slots[0]?'Repeated port':'No negotiation'}`,
          'Both passive ends wait forever. Two active ends also work. Each member needs the same logical partner.');
      }),meter('Pull the first link','Failover rehearsal · service and local VLAN',`VLAN ${tag} survives and ${alias} stays local`,c=>{
        const up=pair(c)&&c.member!==slots[0];
        return show(up&&c.tag===tag,`${slots[0]} isolated · ${up?c.member+' forwarding':'no alternate member'}\nAllowed VLAN ${c.tag} · local VLAN ${alias} ${c.tag===alias?'exposed':'excluded'}`,
          'Testing normal operation alone misses a miswired spare. Check traffic isolation after the cut.');
      })])
    ]);
}
