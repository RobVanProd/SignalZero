import { h } from './dom.js';
import { tag } from './field-instruments.js';
import { IncidentPanel } from './incident-panel.js';
import { CLOUD_FIELDS,deployCloud,cloudTest,boardRequest } from '../game/station-cloud.js';
import { BOARD,DEPARTURES,pool,BOOT,DETECT,recovery } from '../engine/station-cloud.js';

const tickets = [
  [
    ['Listener',BOARD + ' · public HTTPS on TCP 443. The front end serves its own /health. It forwards /departures to a worker.'],
    ['Worker','Requests use 8443. Health probes use 8080. /live means a process started. /ready waits for the timetable.'],
    ['Pool','Four ready workers. A fifth is still loading. Keep it out until ready. One successful request alone is inconclusive.'],
  ],
  [
    ['Public','The front end and the NAT gateway share a public subnet. Its default must reach the internet.'],
    ['Private','Workers initiate feed requests from a second subnet. They must have no individual public mapping.'],
    ['Vendor','The feed accepts 198.51.100.42. Read the source observed at the vendor after changing a route or a mapping.'],
  ],
  [
    ['Worker nets','East 10.62.16.0/24 · West 10.62.17.0/24. Exclude the adjacent 10.62.18.0/24. Use one return prefix.'],
    ['Catalog','172.23.60.9 · private peer. The return prefix also limits which clients this service may answer.'],
    ['Stateless','Queries leave clients on TCP 49152–65535 and reach TCP 443. Choose the return destination range on the peer’s outbound filter.'],
  ],
  [
    ['Rush hour','250 requests per second. One worker serves 90 requests per second. Both zones normally share the work.'],
    ['Budget','At most seven workers across both zones. Either remaining hall must carry all requests alone.'],
    ['Rehearsal','Each test removes a different hall on a copy, then sends a request from the lobby during peak demand.'],
  ],
  [
    ['Recovery','RTO · restore within 120 s. RPO · lose at most 5 minutes of changes. Copies are assumed to complete on schedule.'],
    ['Timing','Allow 30 s to detect the outage. Promotion takes another 240 s cold, 45 s warm or 10 s hot. Then change DNS.'],
    ['DNS','Prepare the time to live (TTL) well ahead. A client can cache the last old answer for that full duration. Rehearse both IP families.'],
  ],
];
const titles = ['Target pool','Outbound routes','Catalog link','Zone rehearsal','Recovery rehearsal'];
const note = text => h('p',{class:'fd-sub'},text);
const status = ok => ok?'ok':'bad';
const cap = s => s[0].toUpperCase()+s.slice(1);

// A single passenger view can be green while the pool is unhealthy.
function platform(eng) {
  const sample = boardRequest(eng);
  const mark = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
    '<rect x="5" y="2" width="14" height="16" rx="4"/><path d="M5 11h14M8 6h8M8 14h2m4 0h2M9 18l-4 4m10-4 4 4"/></svg>';
  return h('section',{class:'tr-board','aria-label':'Central Station sample departure screen'},
    h('div',{class:'tr-head'},h('i',{html:mark}),h('b',{},'Central Station'),h('span',{},sample.status?'HTTP ' + sample.status:'Offline')),
    sample.ok ? DEPARTURES.map(row=>h('div',{class:'tr-line'},
      h('b',{},row.service),h('strong',{},row.destination),h('span',{},'Tr ' + row.track),h('samp',{},row.minutes+' min'))) :
      h('div',{class:'tr-off'},'Departures unavailable'),
    h('small',{},'Lobby sample · IPv4 · ' + (sample.ok ? cap(sample.zone)+' worker' : 'No timetable')));
}

function zones(site,scale) {
  const r = pool(site);
  return [
    h('div',{class:'pl-slots'},r.lanes.map(z=>h('div',{class:'pl-slot tr-zone'},tag(cap(z.zone)+' hall'),
      h('div',{class:'tr-cluster','aria-hidden':'true'},Array.from({length:z.candidates},(_,i)=>
        h('i',{class:i<z.serving?'on':i<z.picked?'miss':''}))),
      scale ? [h('b',{},z.ready+' workers'),h('samp',{class:status(z.capacity>=r.peak)},z.capacity+' / '+r.peak+' req/s alone')] :
        [h('samp',{},z.ready+' ready · '+z.warm+' loading'),h('samp',{},z.picked+' admitted · '+z.serving+' serving')]))),
    scale ? note(site.config.east+site.config.west+' / 7 workers allocated. A zone cut tests the hall that stays online.') :
      note('One slot per worker. Green slots serve requests. A worker can be admitted and still fail to serve.'),
  ];
}

function route(site) {
  const c = site.config,{source} = pool(site);
  const row = (title,detail,ok) => h('li',{class:ok?'pass':'miss'},h('b',{},title),h('span',{},detail));
  return [h('ol',{class:'fd-path'},
    row('Worker',c.mapWorker,source.privateOnly),
    row('Private default',c.privateRoute,c.privateRoute==='NAT gateway'),
    row('Public default',c.publicRoute,source.internet),
    row('Vendor sees',source.source || 'No request',source.ok)),
    note('The private route chooses where the next request goes. NAT substitutes the source. The public route carries it outside.')];
}

function paths(site) {
  const {peer} = pool(site);
  return [tag('Stateless exchange  /  East sample'),
    h('div',{class:'op-legs'},h('samp',{},'Request 10.62.16.21:52000 → 172.23.60.9:443'),
      h('samp',{},'Reply   172.23.60.9:443 → 10.62.16.21:52000')),
    peer.routes.map((p,i)=>h('div',{class:'pl-lane ' + status(i===2?!p.route:p.ok)},
      h('b',{},['East','West','Adjacent'][i]+' · '+p.addr),
      h('samp',{},!p.forward?'No peer route':!p.route?'No return route':!p.reply?'Reply filtered':'Reply delivered'))),
    note('TCP replies target the client’s temporary port. Prove an exclusion as well as successful delivery.')];
}

function timeline(site,change) {
  const c = site.config, plan = recovery(c);
  const r = site.readings.region;
  const stages = [['Detect',DETECT],['Promote',BOOT[c.standby]],['Old answer',c.ttl]];
  const trial = r?.changeSeq===change ? r : null;
  return [h('div',{class:'tr-time'},stages.map(([label,n])=>h('div',{},
    h('samp',{},label),h('strong',{},n+' s')))),
    h('div',{class:'pl-lane '+status(plan.ok)},
      h('span',{},'Latest refresh'),h('samp',{},plan.seconds+' / 120 s'),
      h('span',{},'Max data age'),h('samp',{},c.interval+' / 5 min'),
      h('span',{},'Move to Riverside'),h('samp',{},c.records)),
    trial && h('div',{class:'tr-after'},
      tag('Rehearsal  /  Central → Riverside'),
      [4,6].map((family,i)=>h('section',{},h('b',{},'IPv'+family+' · '+(i?'Dispatch':'Lobby')),
        [['Before',trial.before],['Cached',trial.stale],['Refreshed',trial.after]].map(([label,results])=>{
          const x = results[i];
          return h('div',{},h('span',{},label),h('samp',{},x.at||'No reply'),
            h('b',{class:status(x.ok)},x.status||'—'));
        })))),
    note('While the old DNS answers stay cached, Central returns 503. After both answers expire, both clients must reach Riverside.')];
}

export class StationPanel extends IncidentPanel {
  constructor(app) {
    super(app,'cloud',app.eng.s.cloud);
    this.paint();
  }
  facts() { return tickets[this.p.phase]; }

  instrument() {
    const {app,p:site} = this, eng=app.eng;
    const fields = Object.entries(CLOUD_FIELDS[site.phase]).map(([key,[label,values]])=>[
      key,label,h('select',{id:'op-'+key},values.map(value=>h('option',{value,selected:site.config[key]===value},value)))]);
    const report = [()=>zones(site,false),()=>route(site),()=>paths(site),()=>zones(site,true),()=>timeline(site,eng.s.changeSeq)];
    return [h('div',{class:'fd-meterhead'},h('h3',{},titles[site.phase]),tag('Station cloud')),
      platform(eng),report[site.phase](),this.settings(site.config,fields)];
  }

  act(key) {
    const {app} = this;
    if (app.scene || app.campaign?.st.phase==='complete') return;
    let message;
    if (key==='apply') {
      if (!deployCloud(app.eng,this.draft())) { this.note.textContent='Settings already active.'; return; }
      message='Deployed. Recheck the board and repeat the tests.';
    } else {
      if (this.pending()) { this.note.textContent='Apply or reset the form before testing.'; return; }
      const result=cloudTest(app.eng,key);
      if (!result) return;
      message=result.value;
    }
    app.touchedNetwork();
    app.evaluate('action');
    if (app.scene) return;
    this.paint(message);
    if (key==='region') this.pane.querySelector('.tr-after')?.scrollIntoView({block:'center'});
  }

  live() {
    const f=this.app.eng.s.flowState.cloud;
    return {text:'Central Station   /   '+f.detail,up:f.ok};
  }
}
