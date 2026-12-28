// The upper monitor samples the installed plant. Switching its observation
// point never deploys the form, edits a member, or signs off a measurement.
import {h,clear} from './dom.js';
import {tag} from './field-instruments.js';
import {IncidentPanel} from './incident-panel.js';
import {AUDIO_FIELDS,deployAudio,audioTest} from '../game/platform-voices.js';
import {program,delivery,rush,failover,trunkReport,LEAVE,AGE,LINK,BUFFER,MEDIA_PORT} from '../engine/platform-voices.js';

const orders=[
  [
    ['Register','Line 04 · Data Quay · 239.42.2.4. Line 07 uses 239.42.3.7. All six speakers joined line 04. They use UDP 5004 for audio and 5005 for control.'],
    ['Source','The 10 Mb/s trunk carries 1 Mb/s of captions plus 2 Mb/s per audio copy. Overload causes gaps at every listener.'],
    ['Audience','Decoders accept direct, broadcast and subscribed audio. The switch learns group memberships. Each hall also has one ticket desk outside the audience.'],
  ],
  [
    ['West trunk','Allow tagged audio on 42 and captions on 12. Workshop frames on 99 must stop at the hub.'],
    ['Port list','W1 and W2 use access VLAN 42. W3 moved to a former workshop jack. The decoder sends and receives untagged frames.'],
    ['Compare','Use East as a control. Select a speaker to read the switch port and received signal.'],
  ],
  [
    ['Group table','All receivers report at startup. Their entries last 90 s. The querier asks for reports every 30 s on its own VLAN. Audio uses 42.'],
    ['West uplink','W1, W2 and W3 share an uplink. At 15 s W3 leaves. Check group listens for remaining members before pruning.'],
    ['Policy','This switch drops unregistered multicast when snooping. Flood sends copies to every port in the VLAN, including both ticket desks.'],
  ],
  [
    ['Playback','Each 10 ms window needs two audio packets and one caption packet. Late or dropped packets miss playback.'],
    ['Backup','The archive offers 12 packets per window for 50 ms, then pauses for 50 ms. Ten bursts supply 600 packets. The shaper holds excess at the sender.'],
    ['Switch','Ten 1,250-byte packets fit each window. Archive arrives first. The switch serves priority traffic first, queues up to 15 waiting packets and drops the rest.'],
  ],
  [
    ['Line register','04 · Data Quay · 239.42.2.4. Both halls now hear 07 · River Clinic · 239.42.3.7. Use the same audio port as the main.'],
    ['Reserve path','Audio uses VLAN 42. Captions use 12. Workshop tag 99 must stay off the reserve trunk.'],
    ['Monitor','One heartbeat per second. A single one can go missing. Startup takes one more second after detection. Once started, the reserve stays on until the drill ends.'],
  ],
];
const titles=['Program distribution','West switch','Group table','Output queue','Standby encoder'];
const previews={2:['Startup','After 95 s','W3 leaves'],4:['Main','One miss','Main down']};
const status=ok=>ok?'pa-ok':'pa-bad';

function readout(label,value,ok) {
  return h('div',{class:'pa-read'},h('span',{},label),
    h('samp',{class:ok==null?'':status(ok)},value));
}

function railSign(site) {
  const t=program(site);
  const speaker='<svg viewBox="0 0 28 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">'+
    '<path d="M2 8H7L14 3V21L7 16H2ZM18 7Q23 12 18 17M22 3Q31 12 22 21"/></svg>';
  return h('div',{class:'pa-sign'},h('i',{html:speaker}),h('b',{},t.service),h('strong',{},t.destination),
    h('samp',{},'Track '+t.track));
}

// Receiver selection exposes the difference between a frame arriving on
// an egress port and a complete announcement reaching its intended socket.
function receivers(panel,sample) {
  const receivers=h('div',{class:'pa-halls'});
  const info=h('div',{class:'pa-tap','aria-live':'polite'});
  const select=r=>{
    panel.tap=r.id;
    for (const b of receivers.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset.tap===r.id));
    clear(info).append(h('b',{},r.id+' / VLAN '+r.vlan),
      h('span',{},(r.onWire?'Frames on UDP '+sample.port:'No frames')+' · '+r.reason));
  };
  for (const [i,name] of ['East','West'].entries()) {
    const rows=sample.plays.filter(r=>Number(r.west)===i);
    receivers.append(h('section',{},h('div',{class:'pa-hall'},h('b',{},name),
      h('samp',{class:status(!sample.taps[i])},sample.taps[i]?'Desk · audio':'Desk · quiet')),
      h('div',{class:'pa-speakers'},rows.map(r=>h('button',{type:'button','data-tap':r.id,
        class:!r.joined?'pa-off':status(r.heard),'aria-label':r.id+' · '+r.reason,
        onclick:()=>select(r)},h('b',{},r.id),h('small',{},!r.joined?'Left':r.heard?'Clear':!r.onWire?'Silent':sample.port!==MEDIA_PORT?'Ignored':'Loss'))))));
  }
  select(sample.plays.find(r=>r.id===panel.tap) || sample.plays[0]);
  return [receivers,info];
}

function queueMonitor(site) {
  const r=rush(site);
  return [
    readout('10 ms windows','First 100 ms of 1 s'),
    h('div',{class:'pa-plot','aria-label':'Packets waiting after each 10 millisecond window'},
      r.chart.map(({offer,waiting},i)=>h('div',{title:((i+1)*10)+' ms · '+offer+' offered · '+waiting+' queued'},
        h('span',{},waiting),h('i',{style:{height:(waiting/BUFFER*64)+'px'},class:waiting===BUFFER?'full':''})))),
    readout('Largest queue',r.peak+' / '+BUFFER+' packets'),
    readout('Audio',r.voice.late+' late · '+r.voice.dropped+' lost',r.sound),
    readout('Captions',r.captions.late+' late · '+r.captions.dropped+' lost',r.text),
    readout('Archive',r.archive.sent+' delivered · '+r.backlog+' held · '+r.archive.dropped+' lost',r.copy),
  ];
}

function monitor(panel) {
  const site=panel.p,c=site.config;
  const box=h('section',{class:'pa-monitor','aria-label':'Station signal monitor'});
  const report=h('div',{class:'pa-report'});
  box.append(railSign(site));
  const views=previews[site.phase];
  if (views) box.append(h('div',{class:'pa-views',role:'group','aria-label':'Preview on a copy'},
    views.map((label,i)=>h('button',{type:'button','data-preview':i,onclick:()=>render(i)},label))));
  box.append(report);
  function render(view) {
    panel.preview=view;
    for (const b of box.querySelectorAll('[data-preview]')) b.setAttribute('aria-pressed',String(+b.dataset.preview===view));
    clear(report);
    if (site.phase===3) { report.append(...queueMonitor(site)); return; }
    const leave=site.phase===2 && view===2;
    const at=leave?LEAVE+1:site.phase===2 && view===1?95:0;
    const cut=site.phase===4 && view===2;
    const r=delivery(site,{at,depart:leave,reserve:cut});
    if (site.phase===0) {
      report.append(readout('Sender',r.copies+' × 2 + 1 = '+r.demand+' Mb/s',r.full),
        h('div',{class:'pa-load','aria-hidden':'true'},Array.from({length:LINK},(_,i)=>h('i',{
          class:i===0?'caption':i<r.demand?r.full?'audio':'over':''}))),
        readout('Destination',(r.mode==='Multicast'?r.group:r.mode)+' · UDP '+r.port));
    }
    if (site.phase===1) report.append(readout('West trunk','Tagged '+c.westTags),
      readout('Caption strip',r.captions?'Updating':'No signal',r.captions));
    if (site.phase===2) report.append(
      readout('Preview time',at+' s · '+r.total+' / '+r.wanted+' clear'),
      readout('Last general report',r.member.last+' s · expires at '+(r.member.last+AGE)+' s'),
      readout('Group uplinks',c.forward==='Flood'?'Flooding':!r.member.active?'No entry':r.member.pruned?'East only':'East + West'));
    if (site.phase===4) {
      if (view) {
        const f=failover(site,cut);
        report.append(readout('Active source',cut ? (f.promote?'Reserve':'None') :
          f.promote?'Main + reserve':'Main',cut?f.promote:!f.promote));
        if (cut) {
          const leak=trunkReport(site,true).lab;
          report.append(readout('Takeover',f.promote?f.seconds+' s · captions '+(f.captions?'live':'missing'):'No promotion',f.timely && f.captions),
            readout('Workshop VLAN 99',leak?'Passed':'Blocked',!leak));
        } else report.append(readout('Duplicate calls',f.overlap+' / 6 receivers',!f.overlap));
        if (cut && !f.promote) return;
      }
      report.append(readout(cut?'Reserve program':'Main program',r.group+' · UDP '+r.port));
    }
    report.append(...receivers(panel,r));
  }
  render(panel.preview);
  return box;
}

export class AudioPanel extends IncidentPanel {
  constructor(app) {
    super(app,'announcements',app.eng.s.announcements);
    this.preview=0;
    this.tap=this.p.phase===1?'W3':'E1';
    this.paint();
  }

  facts() { return orders[this.p.phase]; }

  instrument() {
    const site=this.p;
    const fields=Object.entries(AUDIO_FIELDS[site.phase]).map(([key,[label,values]])=>[
      key,label,h('select',{id:'op-'+key},values.map(value=>h('option',{value,selected:site.config[key]===value},value)))]);
    return [h('div',{class:'fd-meterhead'},h('h3',{},titles[site.phase]),tag('Central Station')),
      monitor(this),h('p',{class:'fd-sub'},site.phase===3?'The graph shows packets waiting after each window.' :
        'Select a speaker to inspect its port.'+(previews[site.phase]?' Previews run on copies. Use the sign-off buttons to record evidence.':'')),
      this.settings(site.config,fields)];
  }

  act(key) {
    const {app}=this;
    if (app.scene || app.campaign?.st.phase==='complete') return;
    let message;
    if (key==='apply') {
      if (!deployAudio(app.eng,this.draft())) { this.note.textContent='Settings already active.'; return; }
      message='Deployed. Repeat the sign-off checks on these settings.';
    } else {
      if (this.pending()) { this.note.textContent='Apply or reset the form before testing.'; return; }
      const result=audioTest(app.eng,key);
      if (!result) return;
      this.preview=({age:1,leave:2,gap:1,cut:2})[key] || 0;
      message=result.value;
    }
    app.touchedNetwork();
    app.evaluate('action');
    if (!app.scene) this.paint(message);
  }

  live() {
    const f=this.app.eng.s.flowState.announcements;
    return {text:(f.ok?'Audio ready':'First failing check')+'  /  '+f.detail,up:f.ok};
  }
}
