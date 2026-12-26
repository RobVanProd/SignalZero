import { BENCH } from './bench.js';
import { powerPlan,powerKit,observePower } from './power-bench.js';
import { change,end,fresh,ladder,line,port,question,reading } from './lesson-prompts.js';
import { assignment,current,passed } from './workshop-case.js';
import { batteryReport } from '../engine/plant.js';

const sw=(cmd,...parts)=>line('SW1',cmd,...parts);
const power=sw('show power inline',['power inline','Check Admin for permission, Oper for delivery and Power for the class allowance. The first line totals all ports.']);
const status=sw('show interfaces status',['interfaces status','Match each device name to a port. Read the link status and the VLAN separately.']);
const setting=(cmd,detail)=>[...change('SW1'),port('SW1','Gi0/6','The class 2 phone at this rack.'),sw(cmd,[cmd,detail]),end('SW1')];
const inline=c=>current(c,'inline'),members=c=>current(c,'supply-ports');
const test=(c,battery=false)=>current(c,'supply-test',e=>e.battery===battery);
const plan=site=>{
  const p=powerPlan(site);
  return [
    ['SW1','Access VLAN 1 for all three devices. VLAN 30 is isolated for staging. All links are 12 m copper.'],
    ...Object.entries(p).map(([id,o])=>[id,o.port+' · '+o.addr+(id==='PHONE'?' · 802.3af class 2 · 7 W from SW1':' · Own AC plug')]),
    ['UPS','Protect SW1, camera aggregator REC and door controller DOOR at startup and for at least 30 minutes. 60 usable Wh · 200 W · 300 VA.'],
    ['Tests','SRV · '+BENCH[site].SRV+' · Independently powered with R1 and SW2. Check phone signaling, the recorder control port and the door on mains and on battery.'],
  ];
};
const verify=(c,battery)=>reading(c,battery?'Three replies · 30 min reserve':'Three replies · mains','SW1',
  'supply-test',e=>e.battery===battery,e=>e.ok,e=>battery && !e.supported?
    'Compare simultaneous startup power with both limits.':battery && e.minutes<30?
      'Compare the running load with the available energy.':'Compare the three rows on the transfer panel under each supply.');
export function powerProof(c) {
  return [
    reading(c,'Phone · class 2','SW1','inline',()=>true,e=>e.cls===2 && e.watts===7,'Compare the phone’s Admin and Oper columns.'),
    reading(c,'Three data links on VLAN 1','SW1','supply-ports',()=>true,e=>e.ok,'Match the assignment to each labeled access port.'),
    verify(c,false),verify(c,true),
  ];
}
const done=passed(powerProof);
const goal='Read the inline allocation and interface status on SW1. Use Transfer panel to verify all three services live and on a battery copy. Provide 30 minutes of reserve.';
const failures={
  dark:['Inline power was prohibited at the phone.','A phone with no other supply loses its link when the switch stops offering power.'],
  disabled:['The phone interface was administratively disabled.','An allowed power mode cannot start this endpoint on a shut port. Check the data port status too.'],
  staging:['The powered phone was on the staging VLAN.','The phone drew its allowance but the frames could not reach its gateway.'],
  recorder:['The recorder was isolated in the staging VLAN.','The cameras share a recorder. Its control session can fail independently of the phone and door.'],
  overload:['The printer exceeded the startup rating.','A printer’s brief startup peak can take down the whole output even if the steady load fits.'],
  runtime:['The display shortened the battery reserve.','A rack can start successfully and still spend its stored energy too quickly.'],
  mains:['The door had no battery supply.','A controller on a mains-only outlet is invisible to a successful test on building power.'],
  camera:['The recorder had no battery supply.','The aggregator uses a separate plug. Protecting the switch alone cannot keep the recorder running.'],
  switch:['The switch itself was on mains only.','Every local service uses the switch, including the independently powered recorder and door.'],
  two:['Phone power was disabled and the display reduced reserve.','The phone needs the correct inline mode. Removing the extra display load leaves enough energy once the phone is active.'],
  pair:['Recorder VLAN and printer startup both failed.','The live test isolates the recorder problem. A battery test reveals a separate startup overload.'],
};
const finals=assignment(failures,(site,fault)=>{
  const p=powerPlan(site), phone=p.PHONE.port,rec=p.REC.port;
  const fix=(port,cmd)=>'On SW1 enter enable, configure terminal, interface '+port+', '+cmd+', end.';
  const move=load=>'Move '+load+' to a battery outlet.';
  const release=load=>'Move the '+load+' to mains only.';
  const remedies={
    dark:fix(phone,'power inline auto'),disabled:fix(phone,'no shutdown'),
    staging:fix(phone,'switchport access vlan 1'),recorder:fix(rec,'switchport access vlan 1'),
    overload:release('label printer'),runtime:release('info display'),
    mains:move('the door controller'),camera:move('the camera aggregator'),switch:move('the sector switch'),
  };
  remedies.two=remedies.dark+' '+remedies.runtime;
  remedies.pair=remedies.recorder+' '+remedies.overload;
  return {
    title:'Night power at '+BENCH[site].name,focus:'SW1',ticket:'One or two checks failed after a rack move. Release the room for overnight duty.',
    body:['Match each port to this rack’s drawing. Compare the live service checks against the results with mains removed.'],
    goal,done,proof:powerProof,learned:['Each service reached its destination both ways. The class allowance is included in the rack’s power estimate.'],
    explain:'Which checks failed before the change? What showed whether power, forwarding or stored energy was responsible?',
    q:'Which finding explains all of the original results?',reveal:failures[fault][1]+' '+remedies[fault]+' '+goal,
  };
});

export const POWER_LESSON={
  id:'L18',code:'APPRENTICESHIP · LESSON 18',service:'power',short:'PoE & UPS',title:'Keep the line open',
  subtitle:'Separate power, data and battery reserve',minutes:29,prepares:['M23','M44','M45'],
  objectives:['1.2','2.2','2.4','3.3','5.2','5.4','5.5'],objectiveNotes:{
    '1.2':'Power and reachability of a shared recorder','2.2':'Switchport mode and PoE','2.4':'Watts, volt-amperes and usable battery energy',
    '3.3':'Emergency transfer on a rehearsal copy','5.2':'Distinguish disabled power from a disabled port',
    '5.4':'Test the load at startup and over time','5.5':'Read inline allocations and run a transfer test',
  },
  scope:'The phone uses an 802.3af allowance. The sector switch input includes the full allocation. A copy tests simultaneous startup peaks and steady energy consumption with fixed usable watt-hours. Real runtimes depend on load, losses and battery condition. The probes test signaling, recorder control and door reachability. They do not play audio, stream video or operate physical doors. Use approved procedures and qualified staff for real power work.',
  consoles:['SW1','R1'],plan,kit:powerKit,read:observePower,...finals,
  steps:[
    {
      id:'intro',kind:'explain',title:'Three devices, two ways to lose them',fresh:fresh('A'),
      body:['One room. A desk phone, a camera recorder and a door controller all use SW1 for data. The phone also gets its electricity over that same Ethernet cable. The recorder and the door have their own plugs.',
        'Power over Ethernet (PoE) lets the switch supply a compatible device. An uninterruptible power supply (UPS) keeps selected loads alive when the building supply fails. Protecting the switch covers the phone’s power too.',
        'Use the consoles for data and inline power. Use Transfer panel for service tests and the UPS. Every outage in this lesson happens on a copy.'],
    },
    {
      id:'good',kind:'task',title:'Read across a port',support:'guided',focus:'SW1',
      body:['Find PHONE on Gi0/6. Admin auto lets SW1 detect a powered device. Oper on means it supplies power. Class 2 reserves up to 7 W here. The Max column is the port limit.',
        'Find REC and DOOR too. Both use wall power. A zero in their inline power column is expected. Look for connected in the data table.'],
      commands:[power,status],goal:'Read the three data ports and the phone’s inline allocation.',
      done:c=>inline(c)?.cls===2 && members(c)?.ok,
      learned:['SW1 reserves 7 W of its PoE budget. That budget and the building’s battery capacity have different limits.'],
    },
    {
      id:'signals',kind:'task',title:'Verify the endpoints',support:'guided',
      body:['A lit phone could still be on the wrong network. Check its Session Initiation Protocol (SIP) reply from SRV. Check that SRV can reach the recorder control port and ping the door.'],
      goal:'Use Check live services in Transfer panel. Compare the three readings.',
      done:c=>test(c)?.ok,learned:['These checks establish signaling and control paths. Media quality and the movement of a physical door need their own tests.'],
    },
    {
      id:'off',kind:'task',title:'Remove the phone’s supply',support:'guided',focus:'SW1',
      body:['Disable inline power only on Gi0/6. Leave the cable and data settings alone. Read both tables again.'],
      predict:question('What should happen to this phone’s data link?','It should drop. The phone has no other supply.','It should stay up because the VLAN is unchanged.','The powered device has to be awake to take part in Ethernet negotiation.'),
      commands:[...setting('power inline never','Stop offering power on this port.'),power,status],
      goal:'Turn off inline power to PHONE. Read the new power and link states.',
      done:c=>inline(c)?.admin==='never' && !inline(c).watts && members(c)?.members.find(m=>m.id==='PHONE')?.status==='notconnect',
      learned:['The interface is allowed to carry data. The far end has gone dark. This is different from an administratively disabled port.'],
    },
    {
      id:'on',kind:'task',title:'Restore the powered link',support:'guided',focus:'SW1',
      body:['Allow automatic detection again and check the allocation. In Transfer panel, verify that all three services now respond.'],
      commands:[...setting('power inline auto','Supply power when a suitable device is detected.'),power],
      goal:'Restore automatic power. Read the allocation, then check live services.',
      done:c=>inline(c)?.cls===2 && test(c)?.ok,
      learned:['Power is a prerequisite for this phone. A reply verifies something the power reading alone cannot prove.'],
    },
    {
      id:'load',kind:'task',title:'How long could it run?',support:'guided',
      body:['Watts (W) measure real power. Volt-amperes (VA) measure apparent power. The UPS has a maximum for each. Watt-hours (Wh) measure stored energy. Compare startup peaks against the ratings, then estimate runtime from steady watts.',
        'With the full phone allowance, critical loads draw 64 + 38 + 9 = 111 W. At 60 usable Wh that gives 60 ÷ 111 × 60 ≈ 32 minutes. Try adding the 22 W display to the battery outlets.'],
      predict:question('With the display, can the rack last 30 minutes?','Yes. The total is below 200 W.','No. Half an hour at 133 W takes 66.5 Wh.','The UPS can supply the power, but it has only 60 Wh available.',1),
      goal:'Move Info display onto battery in Transfer panel. Cut mains on a copy. Leave the display on battery for this reading.',
      done:c=>test(c,true)?.supported && test(c,true).minutes===27 && test(c,true).door && c.eng.s.plant.outlets.screen,
      learned:['The copy starts and checks succeed, but 27 minutes falls short of the required reserve.'],
    },
    {
      id:'startup',kind:'task',title:'The first second matters',support:'guided',
      body:['Move the display back to mains. Try protecting the label printer instead. Its heater draws a short startup peak. Compare the W and VA meters.'],
      goal:'Move Info display to mains only. Put Label printer on battery and cut mains on a new copy.',
      done:c=>test(c,true)?.supported===false && !c.eng.s.plant.outlets.screen && c.eng.s.plant.outlets.print,
      learned:['The printer alone needs 280 W and 405 VA at startup. This model trips the protected output, so all three checks fail on the copy. The live room is unchanged.'],
    },
    {
      id:'safety',kind:'task',title:'Prove the minimum load',support:'guided',
      body:['Protect just the switch, camera aggregator and door controller. Check the peaks, runtime and all replies.'],
      goal:'Move the printer off battery. Rehearse the transfer and check the live services too.',
      done:c=>test(c,true)?.ok && test(c)?.ok && batteryReport(c.eng,c.eng.s.plant.outlets).w===111,
      learned:['At the expected load the rack meets both startup limits and has two minutes of reserve above the requirement.'],
    },
    {
      id:'compare',kind:'task',title:'A phone with a display',support:'supported',fresh:fresh('P','practice'),focus:'SW1',
      body:['A different room failed two checks. Keep the configuration in place. Compare mains and battery before moving anything. Use the new port numbers in the site plan.'],
      goal:'Inspect power and data on SW1. Check live services and run the battery copy before any change.',
      hints:ladder('Is this phone dark or just unreachable?','Compare each row of the two test columns. One problem appears only on battery.','Run show power inline and show interfaces status on SW1. Use both test buttons on Transfer panel.'),
      done:c=>inline(c)?.cls===2 && members(c)?.ok===false && test(c)?.voice===false && test(c,true)?.door===false,
      learned:['The phone is powered but isolated on VLAN 30. The door works on mains and disappears in the transfer. It needs a protected outlet.'],
    },
    {
      id:'correct',kind:'task',title:'Two independent repairs',support:'supported',focus:'SW1',proof:powerProof,
      body:['Restore the phone data VLAN and protect the door. Leave the working power negotiation and recorder port alone.'],
      goal,done,hints:ladder('One change is in SW1 and one is at the UPS.','Check the VLAN on Gi0/5 and which strip powers the door.','On SW1 use enable, configure terminal, interface Gi0/5, switchport access vlan 1, end. Move Door controller to battery. '+goal),
      learned:['Both faults are resolved. The powered phone now has a data path. The door keeps its independent supply during a transfer.'],
    },
    finals.makeTransfer('C','recorder'),
  ],
  summary:['Separate the PoE allowance from link and service tests.','Check W and VA at startup. Use steady W and usable Wh for the runtime estimate.',
    'Test on a copy with mains removed. Every shared dependency has to survive too.'],
};
