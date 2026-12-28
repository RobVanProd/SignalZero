import { BENCH } from './bench.js';
import { TRANSIT } from './network-bench.js';
import { monitorKit,monitorRead,pastServer } from './monitor-bench.js';
import { change,enable,end,fresh,ladder,line,question,reading } from './lesson-prompts.js';
import { assignment,current,passed,webRead,webTarget } from './workshop-case.js';
import { fmtMask } from '../engine/ipv4.js';

const show=(cmd,detail)=>line('R1','show '+cmd,[cmd,detail]);
const ntp=show('ntp status','Look for synchronized and the address of the time source. An unsynchronized clock can still print a plausible time.');
const peers=show('ntp associations','A star marks the selected peer. A tilde marks a configured peer. Reach is recent response history in octal.');
const logs=show('logging','Find Trap logging and Logging to. The local buffer can include events the router never forwarded.');
const journal=line('SRV','journalctl -u rsyslog',['journalctl','Read the service journal on the receiver.'],['-u rsyslog','Show only the log collector. Here it also keeps the messages it receives. Find the new Desk ID and its severity suffix.']);
const load=show('interfaces Gi0/1','Compare the five-minute input and output rates. Direction is relative to R1. Values are in bits per second.');
const report=(c,what)=>current(c,'report-read',e=>e.what===what);
const test=(c,key)=>current(c,'ops-test',e=>e.test===key);
const tested=(c,key)=>test(c,key)?.ok;
const receipts=c=>report(c,'series-'+test(c,'series')?.id);
const inspected=c=>tested(c,'series') && receipts(c);
const metered=c=>tested(c,'poll') && tested(c,'trap') && tested(c,'file') && test(c,'file').seq>test(c,'poll').seq;
const readingFor=(c,key,label,fail)=>reading(c,label,'SRV','ops-test',e=>e.test===key,e=>e.ok,fail);

export function monitorProof(c){
  return [
    readingFor(c,'marker','Time marker · agreed UTC','Check NTP on R1 and delivery of a level 5 event.'),
    readingFor(c,'series','Receive 4 and 5 only','Check the syslog destination and trap threshold.'),
    reading(c,'Latest marker in journal','SRV','report-read',e=>e.what.startsWith('series-'),()=>!!receipts(c),'Look for the newest Desk ID after sending the series.'),
    readingFor(c,'trap','Manager receives trap','Check whether notifications reach the manager.'),
    readingFor(c,'poll','64-bit output samples','Check agent port, direction and counter width.'),
    reading(c,'Correct rate and alert policy','SRV','ops-test',e=>e.test==='file',()=>metered(c),
      'Check the threshold, then file a calculation after the latest poll. Confirm trap delivery separately.'),
    webRead(c),
  ];
}
const done=passed(monitorProof);
const plan=site=>{
  const v=BENCH[site],t=TRANSIT[site];
  return [
    ['Clock','Use SRV '+v.SRV+' as the only NTP source and syslog collector. '+pastServer(site)+' has retired.'],
    ['Forward','Keep levels 0 through 5 on SRV. Leave 6 and 7 local. Compare the same Desk ID in journalctl -u rsyslog.'],
    ['Manager','SRV polls R1 at '+t.r1+' on Gi0/1. Use SNMPv3, 64-bit output octets, 60 seconds apart. Confirm unsolicited traps too.'],
    ['Capacity','1,000 Mb/s physical · 900 Mb/s contracted. Alert at 85% of the contract. Use decimal Mb/s.'],
    ['Routes','R1 default via '+t.r2+'. R2 reaches '+v.lan.net+'/'+v.lan.len+' via '+t.r1+'. '+webTarget(v)],
  ];
};
const goal=v=>'Send time and severity markers in Monitoring desk. Read the new record on SRV. Poll twice, test the trap and file the output rate. '+webTarget(v);
const failures={
  time:['R1 used a retired clock.','An old peer leaves the router free-running. Event delivery and event time are different checks.'],
  collector:['R1 forwarded logs to a retired receiver.','The local buffer keeps working while the central journal sees nothing.'],
  severe:['R1 filtered out notifications.','A threshold of 3 includes levels 0–3 only. The level-5 marker cannot reach the collector.'],
  verbose:['R1 sent more than the approved severity range.','A threshold of 7 sends all eight levels. A valid receiver can still be too noisy.'],
  reverse:['The manager polled the trap port.','A query targets agent port 161. Notifications travel separately to port 162 at the manager.'],
  small:['The output counter was too narrow.','More than 2³² octets can pass between samples. A 32-bit field loses whole turns.'],
  direction:['The manager was reading the incoming side.','Inbound octets count data entering R1. The accepted report is for data leaving it.'],
  threshold:['The alarm was based on the port speed.','85% of the 900 Mb/s contract is 765 Mb/s. The physical rate would give 850.'],
  both:['The clock source and alert basis were both wrong.','Independent timing and capacity faults have to be tested and corrected separately.'],
  'return-route':['The client LAN had no return route.','The manager can reach R1’s directly connected transport address while responses to the client network have no route.'],
  'no-default':['R1 lost the route toward the collector.','The collector lives beyond R2. An absent default breaks both the management checks and the clinic page.'],
};
const managerFix='On Monitoring desk choose UDP 161, ifHCOutOctets and a threshold of 765. Apply settings.';
const finals=assignment(failures,(site,fault)=>{
  const v=BENCH[site],t=TRANSIT[site],old=pastServer(site);
  const set=(cmd,dev='R1')=>'On '+dev+' use enable, configure terminal, '+cmd+', end.';
  const time=set('no ntp server '+old+', ntp server '+v.SRV);
  const threshold=set('logging trap notifications');
  const repairs={time,collector:set('no logging host '+old+', logging host '+v.SRV),
    severe:threshold,verbose:threshold,both:time+' '+managerFix,
    'return-route':set('ip route '+v.lan.net+' '+fmtMask(v.lan.len)+' '+t.r1,'R2'),
    'no-default':set('ip route 0.0.0.0 0.0.0.0 '+t.r2)};
  return {
    title:'The report from '+v.name,focus:'R1',ticket:'Reconcile the monitoring report after a maintenance window. Verify the user path independently.',
    body:['Find the failed checks. One or two settings may have drifted. Work from this site’s samples.'],
    goal:goal(v),proof:monitorProof,done,learned:['The sender and collector agree on time and event scope. Your counters cover the intended traffic. A separate desk check proves the service.'],
    explain:'Which observations disagreed? Explain the reason and cite a test that distinguished this failure from another possibility.',
    q:'Which finding accounts for the original report?',reveal:failures[fault][1]+' '+(repairs[fault] || managerFix)+' '+goal(v),
  };
});

export const MONITOR_LESSON={
  id:'L19',code:'APPRENTICESHIP · LESSON 19',service:'monitor',short:'Monitoring',title:'What the board missed',
  subtitle:'Match clocks, events and traffic counters',minutes:35,prepares:['M27','M46','M47','M48','M50','M63'],
  objectives:['1.4','3.2','3.4','5.3','5.4','5.5'],objectiveNotes:{
    '1.4':'UDP destinations for time, logs, polls and traps','3.2':'Event collection, counter size, baselines and thresholds',
    '3.4':'Synchronize time and identify the selected source','5.3':'Distinguish routing from collection failures',
    '5.4':'Measure utilization against the rated circuit','5.5':'Compare router output, collector journal and manager',
  },
  scope:'R1 uses a preconfigured managed SNMPv3 profile. This exercise tests UDP paths, counter choice and alert policy. NTP synchronization and loss of sync happen immediately. Only the approved server offers time. The collector copies received messages into its journal. A real rsyslog server usually writes them to a file such as /var/log/syslog. A poll uses a 60-second copy of the live counter at steady load. The alert here concerns utilization. It does not imply packet loss.',
  plan,consoles:['R1','R2'],kit:monitorKit,read:monitorRead,...finals,
  steps:[
    {
      id:'intro',kind:'explain',title:'Reconstruct a call',fresh:fresh('A'),
      body:['The desk says the line was busy. The board shows a quiet link and puts the router alarm five minutes after the incident. Before you trust that story, check how it was recorded.',
        'SRV has three jobs. It gives R1 a shared clock, collects messages from R1 and asks R1 for counters. Test each job in turn. Start on a working link.'],
    },
    {
      id:'base',kind:'task',title:'Give two records the same clock',support:'guided',focus:'R1',
      body:['Network Time Protocol (NTP) lets R1 synchronize to SRV over UDP 123. Find the selected source and compare a fresh time marker at the receiver.',
        'R1 is stratum 3 here. Its upstream clock is stratum 2. The number describes distance in the time hierarchy. It does not report a delay in seconds.'],
      commands:[ntp,peers],goal:'Check status and associations. Send a time marker in Monitoring desk.',
      done:c=>tested(c,'marker') && report(c,'clock') && report(c,'peers'),
      learned:['The star marks the source in use. This marker arrived with no clock difference.'],
    },
    {
      id:'offset',kind:'task',title:'A record from the future',support:'guided',fresh:fresh('A','time'),focus:'R1',
      body:['A replacement router has the wrong upstream. Its own clock runs five minutes fast. Compare the configured address with the plan. Send another marker.'],
      predict:question('Can the record arrive with an incorrect time?','Yes. Forwarding and clock synchronization are separate.','No. The collector must reject it.','A collector can receive an event even when the source clock is offset.'),
      commands:[peers,ntp],goal:'Check the peer and clock, then send a time marker before changing anything.',
      done:c=>report(c,'peers') && report(c,'clock') && test(c,'marker')?.value==='UTC difference 300 s',
      learned:['A configured address with no successful replies is not a usable clock. The message arrived 300 seconds ahead of the receiver’s time.'],
    },
    {
      id:'sync',kind:'task',title:'Use the approved source',support:'guided',focus:'R1',
      body:['Remove the retired address. Point R1 at the current time source. A real clock can take several samples to settle. This exercise accelerates the adjustment.'],
      commands:[...change('R1'),line('R1','no ntp server '+pastServer('A'),['no ntp server','Remove this peer alone.']),
        line('R1','ntp server '+BENCH.A.SRV,['ntp server','Add the current time source from the plan.']),end('R1'),ntp],
      goal:'Replace the clock source. Check status, then send a new time marker.',
      done:c=>report(c,'clock') && tested(c,'marker'),
      learned:['New events agree. Correcting the clock does not rewrite records already stored.'],
    },
    {
      id:'series',kind:'task',title:'The same event in two places',support:'guided',focus:'R1',
      body:['Syslog gives lower numbers to more urgent messages. Warnings are level 4, notifications 5 and informational messages 6. A forwarding threshold of 5 includes 0 through 5.',
        'Send levels 4, 5 and 6. Look in the local buffer and compare the newest Desk ID with the journal at SRV. This collector accepts UDP 514.'],
      predict:question('Which IDs should appear at SRV?','5 and 6','4 and 5','The threshold includes itself and higher priorities. Level 6 stays local.',1),
      commands:[enable('R1'),logs,journal],goal:'Send the three levels in Monitoring desk. Compare the router buffer and the collector journal.',
      done:c=>inspected(c) && report(c,'logs')?.seq>test(c,'series').seq,
      learned:['The three source records and two received records are consistent. A local buffer entry alone does not prove delivery.'],
    },
    {
      id:'filter',kind:'task',title:'Restore a quiet collector',support:'guided',fresh:fresh('A','severe'),focus:'R1',
      body:['This buffer sends only levels 0–3. The collector needs notifications too. In the logging command, trap sets the remote severity threshold. This is distinct from an SNMP trap.'],
      commands:[enable('R1'),logs,...change('R1'),line('R1','logging trap notifications',['logging trap','Allow this priority and all more urgent ones to reach the collector.'],['notifications','Level 5.']),end('R1'),logs,journal],
      goal:'Send a series before the edit. Read the threshold, set notifications, send another series and check both logs again.',
      done:c=>c.events.some(e=>e.type==='ops-test' && e.test==='series' && !e.ok) && inspected(c) && report(c,'logs')?.seq>test(c,'series').seq,
      learned:['The new series arrived at the correct levels. Compare the ID, not just the last timestamp.'],
    },
    {
      id:'rate',kind:'task',title:'From a count to a rate',support:'guided',focus:'R1',
      body:['Simple Network Management Protocol (SNMP) lets a manager ask an agent for a running counter on UDP 161. A trap is an unsolicited notification to the manager on UDP 162. Test both directions.',
        'Poll twice in Monitoring desk. One octet is eight bits. Subtract the first count from the second, multiply by 8, divide by 60 seconds, then by 1,000,000 for Mb/s.',
        'Here 6,000,000,000 new octets give 800 Mb/s. File that rate. Compare it with the interface’s five-minute output average under steady load.'],
      commands:[load],goal:'Read Gi0/1. Poll twice, send a test trap and file the measured output rate.',
      done:c=>report(c,'interface') && metered(c),learned:['The link averages 800 Mb/s. The 85% alert uses 900 Mb/s contracted capacity. It should trigger at 765 Mb/s, before the full line is used.'],
    },
    {
      id:'short',kind:'task',title:'Whole turns disappear',support:'guided',fresh:fresh('A','small'),
      body:['A 32-bit counter wraps back to zero every 4,294,967,296 octets. In one minute this link moves more than that. You cannot tell how many complete turns occurred from two small readings alone.',
        'Compare ifOutOctets (32-bit output) with ifHCOutOctets (64-bit high-capacity output). Keep the direction the same.'],
      predict:question('Do two small readings reveal every wrap?','No, complete turns can disappear.','Yes, always subtract the smaller from the larger.','Several different transfer sizes can leave the same two values. A wider counter or a shorter interval helps.'),
      goal:'Poll the short counter. Switch to ifHCOutOctets, apply and poll the wide counter.',
      done:c=>c.events.some(e=>e.type==='ops-test' && e.test==='poll' && e.samples && !e.ok) && tested(c,'poll'),
      learned:['A complete turn of the short counter can vanish between polls. A high-capacity reading preserves the full change over this interval.'],
    },
    {
      id:'compare',kind:'task',title:'One arrow only',support:'supported',fresh:fresh('P','practice'),
      body:['The replacement manager can receive notifications. Test whether its requests get replies before changing the profile.'],
      goal:'Run a poll and a trap test on the replacement profile. Leave the settings unchanged.',
      hints:ladder('An agent answers requests. A manager receives notifications.','Check the destination of each message.','Choose Poll twice and Send test trap. Compare the results.'),
      done:c=>tested(c,'trap') && test(c,'poll')?.samples===null,
      learned:['The notification arrived at port 162. The query also went to port 162 on R1, where there is no listening agent.'],
    },
    {
      id:'manager',kind:'task',title:'Count this circuit',support:'supported',focus:'R1',
      body:['Correct the query destination, width and alert policy. File the measured output rate for this site. Check it against the output rate on R1.'],
      goal:'Read Gi0/1. Repair the manager, poll again, check the trap and file this site’s rate.',
      hints:ladder('Measure outward traffic. The alert percentage applies to the contracted speed.','Use the 64-bit outbound counter. Convert the difference into bits before dividing by 60.',managerFix+' Run show interfaces Gi0/1, poll twice, send a trap and file 720 Mb/s.'),
      done:c=>report(c,'interface') && metered(c),learned:['5,400,000,000 octets in 60 seconds gives 720 Mb/s. The alarm stays quiet for a valid reason.'],
    },
    finals.makeTransfer('C','reverse'),
  ],
  summary:['Verify clock agreement before comparing timestamps. Match an event ID on the sender and receiver.',
    'Test polls and unsolicited notifications separately. Measure changes in the intended direction with a counter wide enough for the sampling interval.',
    'Compare utilization with the contracted rate. Prove the user path even when monitoring looks healthy.'],
};
