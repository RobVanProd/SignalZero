// R86–R90. Mirror, Telemetry, Outage budget, Discovery.
import { siteLab } from '../field.js';

export function observer(n) {
  const { pick, next, read, plan }=siteLab(n);
  const ports=['Gi1/2','Gi1/6','Gi1/8','Gi1/11'], src=pick(ports), dst=next(ports,src,2);
  const jobs=5+n, dirs=['Ingress','Egress','Both'], address=`192.0.2.${16+n}`;
  const pcap=c=>{
    const lines=[];
    if(c.source===src){
      if(c.dir!=='Egress')lines.push(`+0 ms · ${address} → service · request ${jobs}`);
      if(c.dir!=='Ingress')lines.push(`+${44+n} ms · service → ${address} · reply ${jobs}`);
    }else if(c.source!==dst)lines.push('Unrelated printer status');
    return lines;
  };
  const labels=['Operator GUI','Read-only API','Configuration API'];
  const automatic=n%2===0, owner=automatic?labels[1]:labels[0];
  const threshold=60+n, baseline=threshold-6;
  const hours=100+n*10, mins=hours*60;
  const window=pick([5,10,20,25]), sla=(100-window/100).toFixed(2);
  const budget=Math.floor(mins*window/10000), outage=Math.max(1,budget-1);
  const stop=outage+2, offset=15+n, maintenance=3+n%3, allow=n%2===1;
  const modes=['Scheduled','Ad hoc','Both'], inventory=pick(modes,Math.floor(n/3));
  const recent=2+n, scan=25+n, serial=301+n;
  const site=plan('The Watch','Read the monitoring desk',`Duty log ${n+1}`,
    'When the dashboard went quiet','Prove that a reply reached the clinic, fix the dashboard, check the outage budget and reconcile the inventory using the approved observation feed.',
    ['Access port','Collector','Alert desk','Service log'],[
      {
        title:'Half of a conversation',points:'3.2.mirror 3.2.pcap 3.2.traffic 5.5.analyzer',
        caller:'The clinic reports a slow reply. Mirror the correct access port, collect a complete exchange and set a latency marker on the capture timeline.',
        contract:`Authorized test station ${address} on ${src}. The monitor on ${dst} accepts mirrored traffic only. Observe both directions and mark the time in milliseconds from request ${jobs} to its reply. The original pair is in the timing ledger.`,
        idea:'Port mirroring copies selected frames to a monitoring port. At a client-facing switch port, requests enter the switch and replies leave it. A one-way capture can make a healthy conversation look broken.',
        walk:'Choose the source port where the station connects. Verify that both directions appear with the same request number. Subtract the request timestamp from the reply timestamp and place the marker.',
        fields:[['source','Mirror source',src,dst,ports],['dir','Copied direction',dirs[2],dirs[n%2],dirs],['mark','Round-trip marker',44+n,39+n,0,200,'ms']],
        tests:[
          read('Source map','Collector inventory','Copy the clinic port to the monitor',c=>[c.source===src,
            `Station ${address} · ${src}\nAnalyzer ${dst} · selected source ${c.source}\n${c.source===dst?'Cannot use monitor as source':c.source===src?'Clinic source':'Different client'}`,
            'The destination is the instrument. Choose the endpoint port as the source.']),
          read('Capture buffer','Mirrored frame extract','Both sides of one request in the buffer',c=>[pcap(c).length===2,
            `Copy ${c.dir} from ${c.source} → ${dst}\n`+(pcap(c).join('\n')||'No frames'),
            'Match the request number on the two lines before using their time difference.']),
          read('Timing ledger','Independent fixture · ms since capture began','Place marker on measured round trip',c=>[c.mark===44+n,
            `Pair ${jobs} · request ${121+n} ms · reply ${165+2*n} ms\nMarker at +${c.mark} ms`,
            'One matched exchange gives one sample. Use many samples to characterize a service.']),
        ],
        sketch:(c,{signal})=>signal('Monitor path',[['Source',c.source],['Mirror',c.dir],['Buffer',pcap(c).length+' records']]),
      },
      {
        title:'The operator and the poller',points:'3.2.api 3.5.gui 3.5.api 3.2.base 3.2.alert 3.2.perf',
        caller:'Restore the monitoring workflow with the lowest necessary permission, then set the warning at the first sustained high sample.',
        contract:`${automatic?'An unattended dashboard consumes a structured data feed. No write permission.':'An operator needs a one-time visual inspection using the approved read-only browser console.'} The link ran at ${baseline}% last week. Alert on three consecutive samples at least 6 percentage points above baseline.`,
        idea:'An API provides structured data to software. A graphical interface is suited to an interactive check. A baseline gives context for a threshold. Requiring consecutive high readings suppresses isolated spikes.',
        walk:'Choose the access path that fits the consumer and permissions. Add six percentage points to the baseline. Slide a three-sample window across the replay. A single spike should stay quiet.',
        fields:[['feed','Monitoring access',owner,labels[2],labels],['alarm','Alert threshold',threshold,threshold-4,0,100,'%']],
        tests:[
          read('Consumer test','Management integration','Supported consumer and read-only privilege',c=>[c.feed===owner,
            `${automatic?'Unattended dashboard':'Interactive browser'} requested\n${c.feed} · ${['read-only page','read-only structured feed','write access enabled'][labels.indexOf(c.feed)]}`,
            'Use read access for observation. A configuration token grants more authority than the monitor needs.']),
          read('Threshold replay','Three consecutive intervals','First alarm at sample 7',c=>{
            const seq=[baseline,threshold+9,threshold-1,threshold-1,threshold,threshold+2,threshold+1];
            const first=seq.findIndex((v,i)=>i>1&&seq.slice(i-2,i+1).every(x=>x>=c.alarm));
            return [first===6,`Baseline ${baseline}% · samples ${seq.join(' ')} %\nThreshold ${c.alarm}% · ${first<0?'quiet':'first alert at sample '+(first+1)}`,
              'A low threshold can page the desk before the actual incident. A high one can miss it entirely.'];
          }),
        ],
        sketch:(c,{box,bar})=>box('Utilization',bar('Baseline',baseline,100,'%')+bar('Threshold',c.alarm,100,'%',2)),
      },
      {
        title:'Counting an outage once',points:'3.1.sla 3.2.avail 3.2.alert 5.1.doc',
        caller:'The same incident produced two alerts. Deduplicate the outage minutes and configure a whole-minute budget from the service agreement.',
        contract:`Contract window ${hours} h, fixed denominator ${mins} minutes. Minimum availability ${sla}%. Count the union of unplanned downtime. The ${maintenance}-minute planned stop is separate and ${allow?'counts under this agreement':'excluded from downtime'}. Budget is the maximum whole minutes allowed.`,
        idea:'Availability compares usable time with agreed service time. Two probes can see the same interruption. Charging both durations independently exaggerates downtime. The service agreement states how to handle maintenance.',
        walk:'Subtract the target percent from 100, divide by 100 and multiply by the window minutes. Round down. Combine overlapping intervals from the earliest start to the latest end, then apply the maintenance rule.',
        fields:[['budget','Allowed downtime',budget,budget+1,0,120,'min'],['billed','Reported downtime',stop+(allow?maintenance:0),stop+1+(allow?maintenance:0),0,120,'min']],
        tests:[
          read('Budget boundary','Contract simulator','Last whole minute that still meets the SLA',c=>[c.budget===budget,
            `${mins} min · target ${sla}%\n`+[c.budget,c.budget+1].map(t=>`${t} min down → ${(100-100*t/mins).toFixed(5)}%`).join('\n'),
            'Compare unrounded rates with the target. A rounded display can conceal a small breach.']),
          read('Incident timeline','Two monitors · end time is exclusive','Count each unavailable minute once',c=>[c.billed===stop+(allow?maintenance:0),
            `A ${offset}–${offset+outage} · B ${offset+outage-1}–${offset+stop} min\nSeparate planned ${maintenance} min · ${allow?'counted':'excluded'}\nFiled ${c.billed} min · ${(100-100*c.billed/mins).toFixed(4)}% available`,
            'Intervals overlap by one minute. Agreement terms determine whether the scheduled stop belongs in the report.']),
        ],
        sketch:(c,{box,span})=>box('Outage overlap',span('Monitor A',0,outage,stop,`${outage} min`,1)+span('Monitor B',outage-1,stop,stop,'3 min',2)),
      },
      {
        title:'The missing asset',points:'3.2.disc 3.1.hw 3.2.cfgmon 5.1.gather',
        caller:'The asset list is stale after a board replacement. Reconcile the passive equipment feed and choose when the register is refreshed.',
        contract:`Use only the existing inventory feed. ${inventory==='Scheduled'?'Nightly reconciliation is authorized. No one-off update.':inventory==='Ad hoc'?'Reconcile this change once now. No recurring task.':'Reconcile now and keep the nightly roster current.'} Match the active board using the most recent observation in minutes ago.`,
        idea:'Scheduled discovery refreshes a baseline at regular intervals. An ad hoc reconciliation checks a specific change. A past observation can stay visible after a device has been replaced.',
        walk:'Compare the time of each observation with the change record. Choose the active serial and confirm the next refresh matches the requested schedule.',
        fields:[['sync','Refresh policy',inventory,next(modes,inventory),modes],['serial','Active board serial',serial,serial-1,100,999]],
        tests:[
          read('Refresh queue','Passive register policy','Only the approved runs',c=>[c.sync===inventory,
            `Now ${c.sync!=='Scheduled'?'yes':'no'} · tonight ${c.sync!=='Ad hoc'?'yes':'no'}\nRequest · now ${inventory!=='Scheduled'?'yes':'no'} · tonight ${inventory!=='Ad hoc'?'yes':'no'}`,
            'The passive inventory feed already exists. A one-time reconciliation does not maintain tomorrow’s register.']),
          read('Replacement ledger','Approved asset observations','Newest post-change serial retained',c=>[c.serial===serial,
            `${scan} min ago · board ${serial-1}\n${recent+3} min ago · replacement\n${recent} min ago · board ${serial}\nFiled ${c.serial}`,
            'A smaller age indicates a more recent observation. Use timestamps to resolve stale inventory records.']),
        ],
      },
    ]);
  site.capture={records:pcap,ports,destination:dst};
  return site;
}
