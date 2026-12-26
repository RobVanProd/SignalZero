// A pair of managed media converters can drop the Ethernet handoff
// at either router. Use the same fiber and meter as the night crew.
import { spanForLesson } from '../game/plant.js';
import { BENCH } from './bench.js';
import { transitKit, TRANSIT } from './network-bench.js';
import { fiberReport, SPAN } from '../engine/plant.js';
import { fresh,ladder,line,question,reading } from './lesson-prompts.js';
import { assignment,current,passed,webCommand,webRead,webTarget } from './workshop-case.js';

export function lightKit(eng,v,cause) {
  transitKit(eng,v,cause==='return-route'?cause:null);
  const bx=['matched','wrong-end','strands'].includes(cause);
  const fiber={
    strands:bx?1:2,
    rack:bx?cause==='strands'?'LX':'U':cause==='reach'?'SX':'LX',
    carrier:bx?cause==='matched'?'U':'D':cause==='remote'?'SX':'LX',
    crossed:!['cross','patch'].includes(cause),
    soiled:['dust','patch'].includes(cause),
  };
  if(cause==='wrong-end')fiber.rack='D';
  if(cause==='disabled')eng.s.devices.R1.ports['Gi0/1'].adminUp=false;
  eng.s.plant=spanForLesson(fiber,'transit','R1');
}

export function measureLight(eng,rx,margin) {
  const {outward}=fiberReport(eng.s.plant.fiber);
  const valid=x=>typeof x==='number' && Number.isFinite(x);
  const level=valid(rx) && outward.rx!==null && Math.abs(rx-outward.rx)<0.05;
  const spare=valid(margin) && outward.margin!==null && Math.abs(margin-outward.margin)<0.05;
  return eng.event({type:'optical-budget',host:'R1',level,spare,ok:level&&spare,rx,margin});
}

const brief=dev=>line(dev,'show ip interface brief',['show ip interface brief','Status describes the local interface. Protocol describes its data link. Check the side that faces the other router.']);
const observe=(eng,host,line,out)=>{
  if(host!=='R1' && host!=='R2')return;
  const port=host==='R1'?'0/1':'0/0';
  const row=out.split('\n').find(t=>new RegExp('^Gi(?:gabitEthernet)?'+port+'\\s').test(t));
  if(row && /\b(?:down|up)\s+(?:down|up)\s*$/.test(row))
    eng.event({type:'handoff',host,up:/\bup\s+up\s*$/.test(row)});
};
const link=(c,id)=>current(c,'handoff',e=>e.host===id);
const meter=c=>current(c,'plant-test',e=>e.test==='meter');
const trace=c=>current(c,'plant-test',e=>e.test==='trace');
const connected=c=>c.eng.linkStatus('transit').up;
const page=c=>webRead(c).state==='pass';

export function lightProof(c){
  return [
    reading(c,'At least 3 dB each way','R1','plant-test',e=>e.test==='meter',e=>e.ok,
      'Read the two directions separately. Check module type, polarity and loss.'),
    ...['R1','R2'].map(host=>reading(c,'Handoff up · both columns',host,'handoff',()=>true,e=>e.up && connected(c),
      'Compare the line status with the optical readings and the administrative setting.')),
    webRead(c),
  ];
}
const done=passed(lightProof);
const goal=v=>'Measure both directions in Light meter. Check the handoff in both interface summaries. '+webTarget(v);
const plan=(site,eng)=>{
  const t=TRANSIT[site], v=BENCH[site];
  return [
    ['Rack C','R1 Gi0/1 · '+t.r1+' ⇄ R2 Gi0/0 · '+t.r2+' at the carrier.'],
    ['Plant',SPAN.km+' km OS2 single-mode · '+(eng?.s.plant.fiber.strands===1?'One strand':'Two strands')+' · 3 dB spare required at each receiver.'],
    ['Return','R2 routes '+v.lan.net+'/'+v.lan.len+' through '+t.r1+'. R1 uses '+t.r2+' by default.'],
    ['Service','SRV · '+v.SRV+' · '+webTarget(v)],
  ];
};
const failures={
  reach:['The rack module needed a different medium or reach.','An SX transceiver here is rated for a short multimode run. This riser is 2.5 km of OS2 single-mode fiber.'],
  remote:['The carrier module was incompatible with this span.','The rack end can be right while the other end is rated for a shorter multimode path.'],
  cross:['The duplex patch put the two transmitters together.','On two strands, each transmitter must face a receiver. Compatible modules alone cannot correct polarity.'],
  dust:['One connector had excess loss.','An unusually large step in the trace explains the low margin. A link can stay active with too little reserve.'],
  'wrong-end':['The two single-strand ends sent the same wavelength.','BX sends and receives on different wavelengths. Each transmitter must match the opposite receiver.'],
  strands:['One module required a second strand.','The duplex module needs separate transmit and receive paths. Here two wavelengths have to share a strand.'],
  disabled:['The rack router port was shut down.','An optical reading can pass at the converter while the attached router has locally disabled its Ethernet interface.'],
  'return-route':['The provider lacked the return route.','Both converters could hear the light. R2 still needed a route to the client LAN.'],
};
const finals=assignment(failures,(site,cause)=>{
  const v=BENCH[site], t=TRANSIT[site];
  const action={
    reach:'Fit 1000BASE-LX at Rack C.',remote:'Fit 1000BASE-LX at the carrier.',
    cross:'Cross the duplex pair in Light meter.',
    dust:'Take a trace. Select the connector 30 m from Rack C, isolate and clean it.',
    'wrong-end':'Use BX10-U at the rack and BX10-D at the carrier, or the reverse.',
    strands:'Change the rack module to BX10-U to match the carrier’s BX10-D.',
    disabled:'On R1 use enable, configure terminal, interface Gi0/1, no shutdown, end.',
    'return-route':'On R2 use enable, configure terminal, ip route '+v.lan.net+' '+(site==='C'?'255.255.255.192':'255.255.255.128')+' '+t.r1+', end.',
  };
  return {
    title:'Accept the span at '+v.name,ticket:'The carrier replaced a panel. The handoff needs both a signed power budget and a working clinical service.',
    body:['A single problem remains. Check the site plan. Leave both directions within specification, even if the page already opens.'],
    goal:goal(v),proof:lightProof,done,learned:['The two directions have room for the specified loss. The client has also proved the routed application.'],
    explain:'Which reading separated a physical fault from a routing problem? Explain how your change satisfied the handoff.',
    q:'What accounted for the failed acceptance test?',reveal:failures[cause][1]+' '+action[cause]+' '+goal(v),
  };
});
const A=BENCH.A,P=BENCH.P;
export const LIGHT_LESSON={
  id:'L17',code:'APPRENTICESHIP · LESSON 17',service:'light',short:'Fiber',title:'A little light to spare',
  subtitle:'Read the power at both receivers and trace the loss',minutes:28,
  prepares:['M41','M42','M43'],objectives:['1.1','1.5','2.4','5.2','5.5'],
  objectiveNotes:{
    '1.1':'Separate physical signaling from IP forwarding','1.5':'OS2, duplex and bidirectional optics',
    '2.4':'Optical handoff and power budget','5.2':'Polarity, incompatible modules and attenuation','5.5':'Two-way power meter, event trace and interface summary',
  },
  scope:'The two routers use copper handoffs to optical converters. Loss of light drops the Ethernet links. The span assumes fixed launch levels, connector and splice losses. This simplified optical time-domain reflectometer (OTDR) shows idealized event losses. A trained crew isolates the fiber before optical work. Never look into a connector.',
  consoles:['R1','R2'],plan,kit:lightKit,read:observe,...finals,
  steps:[
    {
      id:'intro',kind:'explain',title:'Two ends of a glass path',fresh:fresh('A'),
      body:['The clinic leases 2.5 km of single-mode fiber marked OS2. At each end a media converter connects a copper Ethernet port to a removable optical module. Light carries the bits between converters.',
        'TX is the transmitter. RX is the receiver. On a duplex pair one strand carries light to the carrier and the other carries light back. A module has to fit the fiber type, distance and wavelength at the far end.',
        'You have local consoles at both ends. A qualified crew will isolate the fiber for each change. Never look into an optical port or a fiber end.'],
    },
    {
      id:'baseline',kind:'task',title:'Check three different things',support:'guided',
      body:['Find Gi0/1 on R1 and Gi0/0 on R2. Two up columns tell you that each router sees a usable local link. The page checks name resolution and the route there and back.'],
      commands:[brief('R1'),brief('R2'),webCommand(A)],goal:'Read both handoff ports, then request the page from PC-A.',
      done:c=>link(c,'R1')?.up && link(c,'R2')?.up && page(c),
      learned:['The desk works today. You still have to check how much more optical loss the link could tolerate.'],
    },
    {
      id:'calculate',kind:'task',title:'Put numbers on the reserve',support:'guided',
      body:['Use dBm for a power level and dB for a difference. Less negative means more power. If a module sends −4 dBm and the path loses 5 dB, you receive −9 dBm. With a receiver limit of −15 dBm, you have −9 − (−15) = 6 dB spare.',
        'Try the actual rack figures in Light meter. Subtract the loss from the launch power. Then subtract the minimum receiver level from your result. Use a minus sign for a negative reading.'],
      predict:question('A receiver needs at least −19 dBm. Which input is stronger?','−21 dBm','−12 dBm','−12 is seven decibels above the minimum. −21 is two below it.',1),
      goal:'Predict the received dBm and remaining dB for the outward strand. Check both answers in Light meter.',
      done:c=>current(c,'optical-budget')?.ok,
      learned:['−6.5 dBm − 3.4 dB = −9.9 dBm at the carrier. That is 9.1 dB above its −19 dBm limit. The handoff requires at least 3 dB spare in each direction.'],
    },
    {
      id:'normal',kind:'task',title:'Match both modules',support:'guided',
      body:['Open Light meter. Compare the modules’ reach, media and wavelengths. LX supports this 2.5 km OS2 run. The available SX part is rated for only 550 m over OM3 multimode fiber.',
        'After measuring, try SX at the rack. Look at what happens to both directions. Put the LX back and measure again. The crew handles the optical work.'],
      goal:'Measure the LX pair, fit SX at Rack C and measure the failed pair. Restore LX and measure both ways again.',
      done:c=>{
        const readings=c.events.filter(e=>e.type==='plant-test' && e.test==='meter');
        const bad=readings.find(e=>!e.ok && e.rack==='SX' && readings.some(t=>t.ok && t.seq<e.seq));
        return bad && meter(c)?.ok && meter(c).seq>bad.seq && c.eng.s.plant.fiber.rack==='LX';
      },
      learned:['Both ends need compatible optics. The module’s fit in a slot tells you little about its optical reach.'],
    },
    {
      id:'black',kind:'task',title:'After the patch was replaced',support:'guided',fresh:fresh('A','patch'),
      body:['A duplex jumper was replaced. Both modules are still LX. Compare their TX and RX labels in the meter before making changes. The converter passes loss of signal through to the router.'],
      goal:'With the patch as found, measure the pair and read the R1 interface summary. Leave the jumper in place.',
      commands:[brief('R1')],done:c=>meter(c)?.ok===false && link(c,'R1')?.up===false && !c.eng.s.plant.fiber.crossed,
      learned:['Both transmitters face one another. Neither receiver hears a signal. Changing a route cannot correct this physical problem.'],
    },
    {
      id:'marginal',kind:'task',title:'It works. Can you sign?',support:'guided',
      predict:question('If you restore the link and the page opens, is 3 dB spare assured?','Yes, a reply proves the full budget.','No, a receiver can work just above its limit.','Power margin measures how much loss could be added before the receiver falls below sensitivity.',1),
      body:['Have the crew cross the pair to put TX opposite RX. Measure again. Leave any cleaning for the next step. Check whether the application now responds.'],
      commands:[webCommand(A)],goal:'Cross the pair in Light meter, measure both directions and request the page. Leave the low margin in place.',
      done:c=>connected(c) && meter(c)?.ok===false && page(c),
      learned:['The outbound margin is 2.1 dB, below the 3 dB contract. In the opposite direction it is still 9.1 dB. The service works even though acceptance fails.'],
    },
    {
      id:'locate',kind:'task',title:'Find the sharp drop',support:'guided',
      body:['An optical time-domain reflectometer (OTDR) uses the timing of reflected and scattered light to locate changes along a strand. Read the trace from the rack outward.',
        'The slope represents normal loss along the fiber. Discrete steps mark connections and splices. Expect at most 0.5 dB at each connector here.'],
      goal:'Take a trace. Find the worst connector by distance. Have the crew isolate, inspect and clean it. Take a new trace and measure both directions.',
      done:c=>trace(c)?.ok && meter(c)?.ok && c.events.some(e=>e.type==='plant-test' && e.test==='trace' && !e.ok),
      learned:['At 30 m the connection was losing 7.5 dB. Cleaning reduced that loss to 0.5 dB. The slope and splice losses were unchanged.'],
    },
    {
      id:'single',kind:'task',title:'Only one strand remains',support:'supported',fresh:fresh('P','matched'),
      body:['One strand can carry two different wavelengths at once. These single-fiber bidirectional modules are labeled BX10-U and BX10-D. A U sends at 1310 nm and receives at 1490 nm. A D does the opposite.',
        'Compare the wavelengths and the handoff. Keep the modules as found for this reading.'],
      goal:'Measure the one-strand link and check both router interfaces before making changes.',
      hints:ladder('Match each transmitter with the remote receiver.','Read the TX and RX numbers at both ends.','Use Measure both ways, then show ip interface brief on both routers.'),
      done:c=>meter(c)?.ok===false && link(c,'R1')?.up===false && link(c,'R2')?.up===false,
      learned:['Each end transmits on 1310 nm but listens on 1490 nm. Reversing a pair of strands is impossible here.'],
    },
    {
      id:'complement',kind:'task',title:'Two colors, one path',support:'supported',proof:lightProof,
      body:['Use complementary optics to restore the path. Check that the spare margin is sufficient at both receivers. The two numbers may differ.'],
      goal:goal(P),done,
      hints:ladder('Each end has to receive on the other end’s transmit wavelength.','Keep one U and change the other end to D.','In Light meter fit BX10-D at the carrier. Measure again, run show ip interface brief on both routers, then '+webCommand(P).text+' on PC-A.'),
      learned:['Two wavelengths provide opposite directions on one strand. Differences in launch power and path loss can leave different reserves.'],
    },
    finals.makeTransfer('C','dust'),
  ],
  summary:['Check the fiber, module reach, strand count and remote RX wavelength.',
    'Subtract loss from launch power. Compare the received level to the receiver limit in each direction.',
    'Locate excess loss by distance. A working page can coexist with an unacceptable margin.'],
};
