// Commissioning at the service wall. The planning ruler previews a draft.
// The active instruments and all sign-off samples use installed settings.
import {h,clear} from './dom.js';
import {button,buttons,tag} from './field-instruments.js';
import {IncidentPanel,field} from './incident-panel.js';
import {fmtIp} from '../engine/ipv4.js';
import {FORECOURT,ANNEX,allocate,installedLeases,STALL_PORTS,policy,ROUTES} from '../engine/market.js';
import {counterProbe,openingSample} from '../engine/market-checks.js';
import {MARKET_FIELDS,marketError,deployMarket,marketTest,renewMarket} from '../game/market.js';

const orders=[
  [
    ['Demand','Stalls 90 · Tills 42 · Chillers 11. Each device needs one address. Give each group one more usable address for the router.'],
    ['Register','10.81.12.0/24 belongs to the market except 10.81.12.240/28. The signal crew retains that entire block.'],
    ['Layout','Enter each network in CIDR form and type a separate router address. The first and last addresses belong to the network and broadcast.'],
  ],
  [
    ['Till lead','Four outlets are available. Look for switch MARKET on access VLAN 22. The address comes from the forecourt register.'],
    ['Counter','The district carries the request from the gateway through dispatch. Use the standard HTTPS port at market.example.net.'],
    ['Order slip','Expect two items on F17. Compare the path used at dispatch with the one in the till. The health page only checks the listener.'],
  ],
  [
    ['Inventory','Only 10.81.0.8 may supply leases. The packing table and sign writer also need live connections.'],
    ['Client IDs','Scale S7 ends in 17. The printer ends in 71. The scale owns the last free host address after reserving the till router.'],
    ['Switch','Server admits replies. Edge blocks server replies and passes client traffic. Each device accepts the first permitted offer. Apply changes before renewing.'],
  ],
  [
    ['Stalls','A, B and C share one VLAN. The switch blocks local traffic between two Private ports. Each can still reach the shared uplink.'],
    ['Agreement','Orders 10.81.0.20 · Labels 10.81.0.21. Allow only TCP 443 to these two addresses. Replies follow established connections.'],
    ['Rule sheet','A line accepts one host or a CIDR prefix. Clear unused lines. This routed filter denies everything outside its permits.'],
  ],
  [
    ['Annex','Use 10.81.19.128/26. Signal equipment holds 10.81.19.176/28. Size the smallest LAN for each group, including one router.'],
    ['Load','21 booths and 8 printers each need a fresh lease and a receipt in one second. Protect booths from each other. The forecourt service grant carries over.'],
    ['Handoff','A is the primary. The crew will remove the entire Canal duct. Select an independent standby and trust only the relay listed for its route.'],
  ],
];
const titles=['Address register','Counter path','Lease journal','Stall boundaries','Opening drill'];
const badge=ok=>ok==null?'':ok?'mk-pass':'mk-fail';
const line=(label,value,ok)=>h('div',{class:'mk-reading'},h('span',{},label),
  h('samp',{class:badge(ok)},value));
const group=(title,...items)=>h('section',{class:'mk-box'},tag(title),items);
const settings=(...items)=>h('div',{class:'fd-settings'},items);
const address=n=>n==null?'—':fmtIp(n);

// Show the exact span of each allocation. Slots are computed from the
// written prefix. Narrow blocks and overlaps remain visible in the text.
function ribbon(r) {
  const size=2**(32-r.pool.len),offset=r.pool.ip%256;
  const slots=Array(size).fill('');
  const place=(net,className)=>{
    const start=net.ip-r.pool.ip;
    for (let i=start;i<start+2**(32-net.len);i++)
      slots[i]=slots[i]?'overlap':className;
  };
  place(r.keep,'crew');
  r.rows.forEach((row,i)=>{if (row.aligned) place(row.net,'group'+i);});
  const pieces=[];
  for (let i=0;i<size;) {
    let j=i+1;
    while (j<size && slots[j]===slots[i]) ++j;
    pieces.push(h('i',{class:slots[i],style:{width:((j-i)*100/size)+'%'}}));
    i=j;
  }
  return h('div',{class:'mk-ruler','aria-hidden':'true'},
    h('div',{class:'mk-ranges'},pieces),
    h('div',{class:'mk-axis'},[0,1,2,3,4].map(n=>h('span',{style:n===4?{right:0}:{left:n*25+'%'}},'.'+(offset+(n===4?size-1:n*size/4))))));
}

function register(panel,plan) {
  const map=h('div',{class:'mk-map'});
  const states=plan.groups.map(()=>h('div',{class:'mk-advice','aria-live':'polite'}));
  const sections=plan.groups.map(([key,name,n],i)=>h('div',{class:'mk-network'},
    h('strong',{class:'mk-key'},h('i',{class:'group'+i}),name+' · '+n+' clients'),
    settings(panel.input(key+'Net','Network/prefix'),panel.input(key+'Gw','Router address')),states[i]));
  panel.redraw=()=>{
    const r=allocate(panel.draft(),plan);
    clear(map).append(line(panel.pending()?'Draft':'Installed',plan.pool),ribbon(r),
      h('div',{class:'mk-legend'},h('span',{class:'mk-key'},h('i',{class:'crew'}),'Crew '+plan.keep),
        h('span',{class:'mk-key'},h('i',{class:'overlap'}),'Overlap')));
    r.rows.forEach((row,i)=>{
      const info=states[i],span=row.range?fmtIp(row.range.first)+' – '+fmtIp(row.range.last)+' · '+row.room+' client slots':'';
      const note=row.conflict?'Overlaps '+row.conflict:row.issue;
      info.className='mk-advice '+badge(!row.net?null:!note);
      info.textContent=[span,note].filter(Boolean).join(' · ');
    });
  };
  panel.redraw();
  return h('section',{class:'mk-register'},map,sections);
}

function counter(panel) {
  const r=counterProbe(panel.app.eng);
  const c=panel.p.config;
  return [
    group('Installed · '+c.patch,
      line('L1 · Carrier',r.link?'Up':'Down',r.link),
      line('L2 · Switch',r.link?r.port.neighbor+' · VLAN '+r.port.vlan:'No neighbor',r.link?r.local:null),
      line('L3 · Till address',address(r.address)),
      line('L3 · Router',address(r.gateway)+(r.local?' replied':' unreachable'),r.local),
      line('L4 · TCP '+c.tcp,!r.local?'No route':r.socket?'Connected':'No connection',r.socket),
      line('TLS · Identity',!r.socket?'Waiting':r.secure?'market.example.net':'Failed',r.socket?r.secure:null),
      line('L7 · '+c.path,r.resultText || 'No receipt',r.local?r.ok:null)),
    panel.choices('patch','Patch the till',{},'mk-sockets'),
    settings(panel.input('tcp'),panel.input('path')),
  ];
}

function leases(panel) {
  const site=panel.p,r=installedLeases(site);
  const journal=r.next.candidates.map((d,i)=>{
    const held=site.held[i];
    return h('div',{class:'mk-offers'},line(d.name,d.mac),
      d.offers.map(o=>line(o.ms+' ms · '+o.name,o.server+' · '+(o.admitted?'Admitted':'Filtered'))),
      line('In use',held?address(held.ip)+' via '+held.server:'No lease',r[d.id]));
  });
  return [
    group('Live offers · first reply first',journal,line('S7 target',address(r.next.pinned))),
    panel.choices('u1'),panel.choices('u2'),panel.choices('u3'),
    panel.choices('owner','Reservation · hardware ID',{scale:'Ends in 17',label:'Ends in 71'}),
  ];
}

function boundaries(panel) {
  const r=policy(panel.p.config);
  const pairs=r.local.attempts.filter(t=>t.i<t.j);
  return [
    group('Installed · local and routed paths',
      h('small',{},'Each pair of stalls is tested in both directions.'),
      h('div',{class:'mk-pairs'},pairs.map(t=>h('div',{class:badge(t.blocked)},
        h('b',{},STALL_PORTS[t.i]+' and '+STALL_PORTS[t.j]),h('small',{},t.blocked?'Blocked':'Direct')))),
      r.routes.map((t,i)=>line(t.name+' · '+t.ip,t.pass?'TCP 443 allowed':'Blocked',t.pass===(i<2)))),
    h('div',{class:'mk-stalls'},STALL_PORTS.map(p=>panel.choices('protect'+p))),
    settings(panel.input('ruleA'),panel.input('ruleB'),panel.input('servicePort')),
  ];
}

function opening(panel) {
  const full=ANNEX.groups.reduce((total,[,,n])=>total+n,0);
  const result=h('div',{class:'mk-results','aria-live':'polite'});
  const meter=h('output',{for:'mk-load'});
  const load=h('input',{id:'mk-load',type:'range',min:1,max:full,value:panel.load ?? full,oninput:draw});
  function draw() {
    panel.load=Number(load.value);
    meter.value=panel.load+' / s';
    clear(result);
    for (const cut of [false,true]) {
      const r=openingSample(panel.app.eng,cut,panel.load);
      result.append(line(cut?'Canal cut':'Normal',r.count+' / '+r.requested+' · '+r.detail,r.ok),
        h('div',{class:'mk-volume','aria-hidden':'true'},Array.from({length:full},(_,i)=>h('i',{
          class:i>=r.requested?'empty':i<r.count?'fulfilled':'missing',
        }))));
    }
  }
  draw();
  return [
    register(panel,ANNEX),
    group('Carrier register · receipts per second',
      ROUTES.map(r=>line(r.id+' · '+r.duct,r.rate+'/s · relay '+r.relay+(r.id==='A'?' · Main':'')))),
    panel.choices('reserve'),panel.choices('relay'),panel.choices('boothMode'),
    group('Installed · opening samples',
      h('div',{class:'mk-demand'},h('label',{for:'mk-load'},'Preview load'),load,meter),
      result,h('small',{},'The sign-off checks always run all '+full+' transactions.')),
  ];
}

export class MarketPanel extends IncidentPanel {
  constructor(app) {
    super(app,'market',app.eng.s.market);
    this.paint();
  }
  facts() {return orders[this.p.phase];}

  edit(key,value,container) {
    this.values[key]=value;
    container.classList.toggle('pending',this.p.config[key]!==value);
    this.redraw?.();
    this.note.textContent=this.pending()?'Draft pending. Apply it before testing the installed equipment.':'';
  }

  input(key,label) {
    const [title,type]=this.fields[key];
    const box=h('input',{id:'op-'+key,value:this.values[key],type:'text',spellcheck:'false',
      autocomplete:'off',autocapitalize:'none',inputmode:type==='port'?'numeric':'text',
      maxlength:type==='port'?5:24,oninput:()=>this.edit(key,box.value.trim(),row)});
    const row=field(key,label || title,box);
    return row;
  }

  choices(key,label,names={},kind='') {
    const [title,values]=this.fields[key];
    const name=label || title;
    const row=h('div',{class:'mk-choice '+kind},h('strong',{},name));
    const group=h('div',{role:'group','aria-label':name});
    const select=value=>{
      this.edit(key,value,row);
      for (const b of group.children) b.setAttribute('aria-pressed',String(b.dataset.choice===value));
    };
    for (const value of values) {
      group.append(h('button',{type:'button','data-field':key,'data-choice':value,
        'aria-pressed':String(value===this.values[key]),onclick:()=>select(value)},names[value] || value));
    }
    row.append(group);
    return row;
  }

  instrument() {
    const {phase,config}=this.p;
    this.fields=MARKET_FIELDS[phase];
    this.values=Object.fromEntries(Object.keys(this.fields).map(key=>[key,config[key]]));
    this.draft=()=>({...this.values});
    this.pending=()=>Object.keys(this.values).some(key=>config[key]!==this.values[key]);
    this.redraw=null;
    const body=[p=>register(p,FORECOURT),counter,leases,boundaries,opening][phase](this);
    return [
      h('div',{class:'mk-awning','aria-hidden':'true'}),
      h('div',{class:'fd-meterhead'},h('h3',{},titles[phase]),tag(phase===4?'Annex':'Forecourt')),
      h('div',{class:'mk-editor'},body),
      buttons(button('Apply settings',()=>this.act('apply'),'primary small',{'data-pl':'apply'}),
        button('Reset form',()=>this.paint(),'small ghost',{'data-pl':'reset'}),
        phase===2 && button('Release and renew both',()=>this.act('renew'),'small',{'data-pl':'renew'})),
    ];
  }

  act(key) {
    const {app}=this;
    if (app.scene || app.campaign?.st.phase==='complete') return;
    let message;
    if (key==='apply') {
      const error=marketError(this.p.phase,this.values);
      if (error) {this.note.textContent=error;return;}
      if (!deployMarket(app.eng,this.draft())) {this.note.textContent='Settings already active.';return;}
      message=this.p.phase===2?'Applied. Both clients still hold the previous leases.':
        'Installed. Repeat the checks on the active equipment.';
    } else {
      if (this.pending()) {this.note.textContent='Apply or reset the draft before testing.';return;}
      if (key==='renew') {
        if (!renewMarket(app.eng)) {this.note.textContent='The exchange returned the same assignments.';return;}
        message='New exchange complete. Compare the installed leases with the register.';
      } else {
        const result=marketTest(app.eng,key);
        if (!result) return;
        if (this.p.phase===4) this.load=null;
        message=result.value;
      }
    }
    app.touchedNetwork();
    app.evaluate('action');
    if (!app.scene) this.paint(message);
  }

  live() {
    const f=this.app.eng.s.flowState.market;
    return {text:'Installed  /  '+f.detail,up:f.ok};
  }
}
