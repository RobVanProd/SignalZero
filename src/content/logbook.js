import { cli } from './faults.js';
import { EDGE, CORE, clockReport, logReport, pollReport, traffic } from '../engine/operations.js';
import { beginOps, configureOps, configDiff } from '../game/operations.js';

const meter = (test,title,how) => ({test,title,how,where:'WALL',
  match:e => e.type === 'ops-test' && e.test === test && e.ok});
const router = (what,cmd,how) => ({where:EDGE,cmd,how,
  match:e => e.type === 'show' && e.host === EDGE && e.what === what});
const service = {label:'District monitoring is online',check:e => e.s.flowState.ops.ok};
const clock = ['no ntp server 10.42.10.12','ntp server 10.42.10.10'];
const logs = 'logging trap notifications';
const status = router('ntp','show ntp status','Look for synchronized, local stratum 3 and reference 10.42.10.10.');

export const LOGBOOK = [
  {
    title:'FIVE MINUTES EARLY', code:'NTP · EVENT ORDER', primer:'F32', objectives:['1.4','3.2','3.4','5.5'],
    brief:'The rack crew logged a test at the service wall. EDGE-RTR recorded it five minutes in the future. The desk needs a timeline it can trust.',
    task:'Synchronize EDGE-RTR with the approved time server. Retire the old association and compare a fresh marker at both ends.',
    prompt:'Two UTC stamps for the same marker differ by exactly 300 seconds. What would help you decide which device needs attention?',
    inspect:[EDGE,'show ntp associations','Find the selected clock'],
    observation:'The router still had 10.42.10.12 configured. The reach register was zero, the stratum was 16 and there was no star beside the peer.',
    problem:'The edge clock was five minutes fast. The configured time source retired during the move.',
    why:'Network Time Protocol (NTP) uses UDP 123. The upstream here is stratum 2. A synchronized client is one stratum farther from the reference. A star marks the selected peer in the association table. A star before the time in show clock has a different meaning. It warns that the clock is unreliable.',
    fixTitle:'Replace the retired time source', lines:[...clock,'end'],
    adjust:'At EDGE-RTR remove 10.42.10.12 with no ntp server. Use ntp server 10.42.10.10 in configuration mode. Return to # with end.',
    tryIt:'Compare show clock and show ntp associations with the two clocks on the wall. Look for an unreachable configured peer.',
    goals:[{label:'Only the approved peer is configured and in sync',check:e => clockReport(e).ok && logReport(e).ok}],
    tests:[status,meter('marker','Send a time marker','Compare sender and collector UTC for the new event. Old entries retain the old time.')],
    real:'Check the source, reach history, offset and time zone at both ends. Allow time for polling and convergence.',
    win:'The crew and the duty desk now agree on the event order.',
  },
  {
    title:'QUIET COLLECTOR', code:'SYSLOG · SEVERITY', primer:'F32', objectives:['1.4','3.2','5.3','5.5'],
    brief:'A technician can see a maintenance notice in the router buffer. The central journal has no copy. The collection policy also has a limit on noise.',
    task:'Send syslog only to CORE-SRV. Include emergencies through notifications, exclude informational and debugging. Test delivery at the receiver.',
    prompt:'A level 5 notice is in the local buffer. With remote logging set to errors, which entries could the collector still receive?',
    inspect:[EDGE,'show logging','Compare the remote and local log settings'],
    observation:'The local buffer accepted debugging. Remote logging stopped at errors, level 3, and still named the retired collector.',
    problem:'The destination and severity threshold both prevented delivery of the notice.',
    why:'Syslog numbers run from 0 for emergencies through 7 for debugging. The trap threshold includes its own number and smaller ones. On this router logging trap controls remote syslog. An SNMP trap is a different message. With UDP 514, confirm receipt at the collector.',
    fixTitle:'Restore the collector and threshold',lines:['no logging host 10.42.10.12','logging host 10.42.10.10',logs,'end'],
    adjust:'Remove logging host 10.42.10.12 with no, add logging host 10.42.10.10 and set logging trap notifications. End configuration mode.',
    tryIt:'Read the host and Trap logging rows. Try the three markers at 4, 5 and 6. A correct receiver keeps 4 and 5.',
    goals:[{label:'One approved collector receives precisely levels 0 through 5',check:e => e.s.flowState.ops.ok}],
    tests:[meter('series','Send three markers','Look for 4 and 5 at CORE-SRV. Level 6 must stay local.'),
      {where:CORE,cmd:'journalctl -u rsyslog -n 6',how:'Read the most recent collector records. Find both suffixes, -4 and -5, for the series you sent.',
        match:e => e.type === 'journal' && e.host === CORE && e.unit === 'rsyslog' && e.sawBoth}],
    real:'Use an approved test event. Check the destination and threshold, then the timestamp and priority in the receiving journal.',
    win:'The receiver has both records. Routine information stays in the router buffer.',
  },
  {
    title:'AROUND THE DIAL', code:'SNMP · RATE AND THRESHOLD', primer:'F31', objectives:['1.4','3.2','5.4','5.5'],
    brief:'The carrier reports a busy uplink. Our monitor says it is idle. The same desk receives notifications, so someone assumed polling was healthy.',
    task:'Monitor outbound octets on Gi0/0 with a 64-bit counter. Alert at 85% of the circuit contract. File the measured rate and check notifications separately.',
    prompt:'A 32-bit byte counter can wrap in about 34 seconds on a gigabit port. What happens if the manager samples just once per minute?',
    observation:'The manager queried the notification port. The old profile also used the 32-bit output counter and based its alert on port speed.',
    problem:'The poll target, counter width and capacity reference were wrong.',
    why:'An SNMP manager polls a device agent on UDP 161. A trap travels the other way to the manager on UDP 162. The IF-MIB names interface counters. HC means high capacity. Out means leaving the interface. Subtract two octet counts, multiply by eight bits and divide by elapsed seconds for bits per second.',
    fixTitle:'Set up the outbound poll',adjust:'Use UDP 161, ifHCOutOctets and 765 Mb/s. Poll for 60 seconds. The difference is 6 billion octets, or 800 Mb/s. File that rate and test a trap.',
    walkthrough:'Send the poll to the agent on 161. Find the counter whose name includes HC and Out. Multiply the contract rate by 0.85 for the alarm.',
    tryIt:'Check the destination port first. Compare the HC and 32-bit counters on the same port. Use the contracted 900 Mb/s for the alert.',
    goals:[{label:'Manager reads 64-bit outbound octets',check:e => pollReport(e).profile},
      {label:'85% alert on the contracted circuit and trap path up',check:e => pollReport(e).ok},service],
    tests:[meter('poll','Poll for 60 seconds','Read the two samples. This compresses a minute of constant load on a copy.'),
      meter('file','File rate','Enter the measured Mb/s. A sample taken before the last change is stale.'),
      meter('trap','Test a trap','Check that an unsolicited notification reaches CORE-SRV on its own port.')],
    real:'Confirm the interface index and counter width, check for counter resets, then compare the measured rate with the carrier contract.',
    win:'The monitor sees the busy minute. The separate notification path works too.',
  },
  {
    title:'THE ARCHIVE PULSE', code:'FLOW RECORDS · BANDWIDTH', primer:'F102', objectives:['1.4','3.2','5.4','5.5'],
    brief:'The archive job has ramped up. Calls break into fragments every time it runs. The records still have to reach storage before relief arrives.',
    task:'Limit only the archive conversation. Leave 90 Mb/s spare and finish 30 GB within 480 seconds. Verify the copy and call quality.',
    prompt:'Interface totals show a busy minute. Which records would let you choose the right conversation to slow down?',
    observation:'The export showed CORE-SRV sending 6.6 billion bytes in 60 seconds to the backup address. That is 880 Mb/s before the other 200 Mb/s.',
    problem:'The archive sender and the clinical traffic offered more than the carrier could transport.',
    why:'Flow records group traffic by endpoints, protocol and ports over time. A byte total needs a duration to become a rate. Shaping spaces out packets to cap a flow. Here that gives interactive traffic room to move, at the cost of a longer transfer. A good call alone cannot prove the deadline is safe.',
    fixTitle:'Shape the archive job',adjust:'Limit flow K to 500–610 Mb/s. Try 550. The other transfers need 200 and the site reserves 90 out of 900. Thirty decimal GB in 480 s needs at least 500 Mb/s.',
    walkthrough:'Match the destination on the ticket to the export. Limit that group. A lower ceiling leaves more room for calls but takes longer. Watch both estimates.',
    tryIt:'Find the backup destination in the export. Use bytes × 8 ÷ seconds to find the busiest stream. Watch both spare capacity and copy time when you adjust it.',
    goals:[{label:'Meet both targets without slowing the other transfers',check:e => traffic(e.s.ops).ok},
      {label:'Backup available and phone quality at least 4',check:e => e.s.flowState.backup.ok && e.s.flowState.voice.metric?.mos >= 4},service],
    tests:[meter('copy','Check transfer','Check the projected finish time with both other transfers active.'),
      {title:'Place a test call',where:'VOIP-PHONE',how:'At the Ward B phone, press Test call. Check whether the voice score reaches 4.',
        match:e => e.type === 'voip-test' && e.mos >= 4}],
    real:'Confirm the export direction and interval. Measure jitter, loss and completion time together under the expected load.',
    win:'The archive has its window and dispatch can hear every word.',
  },
  {
    title:'THE NEXT BOOT', code:'BASELINE · SAVED CONFIGURATION', primer:'F101', objectives:['3.1','3.2','3.3','3.4','5.5'],
    brief:'A replacement router arrived with an older monitoring policy. There is a restart scheduled after shift change. The next team needs a durable repair.',
    task:'Reconcile the running policy with the approved change, save it and rehearse a restart of monitoring on an isolated copy.',
    prompt:'You can see the logging fix working right now. Which copy of the router settings determines whether the fix will be present after a restart?',
    inspect:[EDGE,'show running-config | include ntp|logging','Read the running policy'],
    observation:'The running and saved copies agreed with each other. Both pointed at a retired clock and sent debug messages beyond the approved threshold.',
    problem:'An obsolete configuration reintroduced two failures that would have persisted after a restart.',
    why:'The running configuration governs this session. The startup configuration seeds the next boot. Compare both with an approved baseline. Check live behavior before saving, then test the saved settings away from production. Matching files alone can preserve a mistake.',
    fixTitle:'Reconcile, test and save', lines:[...clock,logs,'end','show ntp status','show logging','copy running-config startup-config'],
    adjust:'Replace the retired time peer with 10.42.10.10. Restore logging trap notifications. Inspect the live clock and logging, then copy running-config startup-config at #.',
    tryIt:'Compare the three policies at the wall. Check the peer and severity separately. After a live repair, look for remaining differences in startup.',
    goals:[{label:'Clock and logging match the approved policy, running and saved',check:e => configDiff(e).ok},service],
    tests:[router('startup','show startup-config | include ntp|logging','Check the saved NTP peer, destination and severity against the change sheet.'),
      meter('rehearse','Rehearse restart','Reload the saved management lines on a copy. Confirm clock, collector, manager and other services.')],
    real:'Keep a tested rollback and console access. Compare the entire configuration before saving. Rehearse recovery on a compatible spare.',
    win:'Relief has a verified startup policy and the service desk is still online.',
  },
].map((t,phase) => ({ ...t,phase,id:'M' + (46+phase) }));

export function repairOps(eng) {
  const t = LOGBOOK[eng.s.ops.phase];
  if (t.lines) cli(eng)(EDGE,'enable','configure terminal',...t.lines);
  else if (t.phase === 2) configureOps(eng,{port:161,counter:'ifHCOutOctets',threshold:765});
  else configureOps(eng,{shaper:'K',ceiling:550});
}

export function operationsMission(operations) {
  const { id,title,code,brief,task,goals,tests,adjust,tryIt,problem,observation,why } = operations;
  return {
    id,title,code,brief,operations,goals,act:8,station:'map',radioStart:brief,radioWin:operations.win,
    task:task + ' Use M → Operations or the service wall.', objectives:[...operations.objectives,'5.1'],
    setup:eng => beginOps(eng,operations.phase),
    constraints:[{label:'Keep other district services online',check:e => e.s.ops.baseline.every(key => e.s.flowState[key]?.ok)}],
    evidence:tests.map(t => ({label:t.cmd ? t.where + ' · ' + t.cmd : t.title,match:t.match})),
    hints:[operations.prompt,tryIt,adjust + ' Repeat the checks after your last change.'],
    debrief:{failure:problem,evidence:observation,fix:adjust,why,real:[operations.real,
      ...(operations.inspect ? [operations.inspect[1]] : []),...tests.filter(t => t.cmd).map(t => t.cmd)],pitfalls:[tryIt]},
    reference(eng) { repairOps(eng); eng.advance(3); },
  };
}
