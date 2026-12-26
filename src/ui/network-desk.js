// The same consoles, time, service wall and incident checks as the room.
// Only reaching a station is different. Keep each button in the DOM as
// values change, so an operator using the keyboard never loses their place.
import { h,clear } from './dom.js';
import { icon } from './icons.js';
import { skyline } from './forms.js';
import { STATIONS } from '../world/layout.js';
import { SURVEY } from '../engine/wireless.js';
import { deskTarget,linkInventory,portReading } from '../game/network-desk.js';

const stations=new Map(STATIONS.map(st=>[st.id,st]));
const areas=[
  ['Racks A–D','EDGE-RTR ACCESS-SW PATCH CORE-SRV CLINIC-APP CCTV-NVR'],
  ['Operations','DISPATCH-01 HOLO WALL'],
  ['Lobby','GUEST-KIOSK ROGUE-AP'],
  ['Sector B','DIST-SW-B NURSE-STATION VOIP-PHONE STAFF-LAPTOP CCTV'],
];
const labels={
  'EDGE-RTR':['A','Router · IOS'],
  'ACCESS-SW':['B','Switch · IOS'],
  PATCH:['C','Patch cords','Patch panel'],
  'CORE-SRV':['D','DHCP + DNS · Ubuntu'],
  'CLINIC-APP':['D','Records · Ubuntu'],
  'CCTV-NVR':['D','Video · Linux'],
  'DISPATCH-01':['01','Clinic · Windows'],
  HOLO:['M','Topology + IPAM','Network table'],
  WALL:['02','Monitored services','Service wall'],
  'GUEST-KIOSK':['03','Guest Wi-Fi · Windows'],
  'ROGUE-AP':['?','Inspect wall jack','Unknown device'],
  'DIST-SW-B':['B1','Switch · IOS'],
  'NURSE-STATION':['B2','Ward · Windows'],
  'VOIP-PHONE':['B3','Place a test call','Ward B phone'],
  'STAFF-LAPTOP':['B4','Staff · Windows'],
  CCTV:['B5','Camera feeds','CCTV wall'],
};
const text=(el,s)=>{ if(el.textContent!==s) el.textContent=s; };
const btn=(name,fn,cls='')=>h('button',{type:'button',class:cls,onclick:fn},name);

export class NetworkDesk {
  constructor(app) {
    this.app=app;
    this.backdrop=document.getElementById('view');
    document.documentElement.classList.add('desk-mode');
    this.city=h('div',{class:'dk-city'});
    this.backdrop.append(this.city);
    this.controls={enabled:false,pos:{x:0,z:6.6}};
    this.rogue={visible:false};
    this.slots=new Map();
    this.stormLinks=new Set();
    this.reset();
  }

  mount(hud) {
    const brand=hud.root.querySelector('.brand');
    const toolbar=hud.root.querySelector('.toolbar');
    brand.lastChild.textContent='Network desk';
    const upper=h('header',{class:'dk-bar'},brand,toolbar);
    const register=h('div',{class:'dk-register'},areas.map(([name,group])=>{
      const ids=group.split(' ');
      const head=h('h3',{},name);
      if(name==='Sector B') {
        this.lock=h('span',{},icon('lock',12),'No power');
        head.append(this.lock);
      }
      return h('section',{},head,ids.map(id=>this.station(id)));
    }));
    this.inventory=h('div',{class:'dk-trace',hidden:true});
    this.register=register;
    const intro=h('div',{class:'dk-intro'},
      h('h2',{},'Stations'),h('p',{},'Select a name to work there. Link counts show how many connections are up. Select a count to see both ends.'));
    this.board=h('section',{class:'dk-board scroll','aria-label':'Station desk',tabindex:-1},intro,register,this.inventory);
    this.intro=intro;
    const order=h('aside',{class:'dk-order scroll'},hud.mission,hud.radio);
    const shortcuts=h('nav',{class:'dk-hot','aria-label':'Network records'},
      btn([icon('map'), 'Topology'],()=>this.app.openMap(),'btn small'),
      btn('IPAM & docs',()=>this.map('ipam'),'btn small'),
      btn('Change log',()=>this.map('changes'),'btn small'));
    const status=h('aside',{class:'dk-status scroll'},hud.services,shortcuts);
    this.work=h('main',{class:'dk-work'},order,this.board,status);
    this.tabs=h('nav',{class:'dk-tabs','aria-label':'Desk panels'},['Work order','Stations','Services'].map((label,i)=>
      btn(label,()=>this.tab(i))));
    hud.root.classList.add('dk');
    hud.root.replaceChildren(upper,this.tabs,this.work);
    this.tab(0);
  }

  tab(i) {
    this.work.dataset.panel=i;
    [...this.tabs.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
  }

  station(id) {
    const st=stations.get(id);
    const [no,role,name]=labels[id];
    const sub=h('small',{},role);
    const tag=h('span',{class:'dk-tag','aria-hidden':'true'},no);
    const key=btn([tag,h('span',{},h('b',{},name||st.label),sub)],()=>this.enter(id),'dk-key');
    key.dataset.station=id;
    let links, survey;
    if(st.dev) {
      links=btn([],()=>this.trace(id),'dk-links');
      links.dataset.links=id;
    }
    if(SURVEY.some(s=>s.id===id)) {
      survey=btn([icon('radio',16),'Survey'],()=>{
        this.move(id);
        this.map('wireless');
      },'dk-survey');
      survey.dataset.survey=id;
    }
    const el=h('div',{class:'dk-slot'},key,links,survey);
    this.slots.set(id,{el,key,links,survey,sub,st,role});
    return el;
  }

  map(tab) {
    const {app}=this;
    app.openMap();
    if(app.overlayKind==='map')app.mapWin.show(tab);
  }

  reset() {
    this.returnToStep=false;
    this.selection=null;
    this.chain=[];
    this.at=null;
    this.app.pick=null;
    this.controls.pos={x:0,z:6.6};
    if(this.board) {
      this.closeTrace(false);
      this.board.scrollTop=0;
      this.work.querySelector('.dk-order').scrollTop=0;
      this.work.querySelector('.dk-status').scrollTop=0;
      this.tab(0);
    }
  }

  move(id) {
    const slot=this.slots.get(id);
    if(!slot || slot.key.disabled || slot.el.hidden)return false;
    const [x,z]=slot.st.stand;
    this.controls.pos={x,z};
    this.at=id;
    this.app.pick={station:id};
    this.app.hud.setServices(this.app.eng);
    this.outline();
    return true;
  }

  enter(id) {
    if(this.controls.enabled && this.move(id)) this.app.interact();
  }

  // The next-step slip can take you to a station. Reading, changing
  // settings and collecting proof are still the learner's own actions.
  shortcut(step) {
    const goal=deskTarget(step);
    const slot=this.slots.get(goal?.station);
    if(!slot)return;
    const jump=btn(goal.action || 'Open '+(labels[goal.station][2] || slot.st.label),()=>{
      if(!this.controls.enabled || this.app.coach.current()!==step) return;
      if(!goal.tab)this.enter(goal.station);
      else if(this.move(goal.station))this.map(goal.tab);
      this.returnToStep=!!this.app.overlayKind;
    },'btn small dk-jump');
    jump.dataset.to=goal.station;
    return jump;
  }

  travel(id) {
    this.tab(1);
    this.closeTrace(false);
    if(!this.move(id))return;
    const {key,survey}=this.slots.get(id);
    const target=survey && !survey.hidden?survey:key;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'nearest'});
  }

  outline() {
    const c=this.app.coach, current=c?.active?c.current():null;
    const aim=deskTarget(current)?.station;
    this.tabs.children[0].classList.toggle('dk-assigned',!!current);
    for(const [id,slot] of this.slots) {
      slot.el.classList.toggle('dk-next',id===aim);
      slot.el.classList.toggle('dk-here',id===this.at);
      if(id===aim)slot.key.setAttribute('aria-current','step');
      else slot.key.removeAttribute('aria-current');
    }
  }

  showCity(states) {
    const key=JSON.stringify(states);
    if(key!==this.skyKey) {
      this.skyKey=key;
      clear(this.city).append(skyline(states));
    }
  }

  sync(eng) {
    const s=eng.s;
    this.doorUnlocked=s.devices['DIST-SW-B'].powered!==false;
    this.lock.hidden=this.doorUnlocked;
    this.rogue.visible=!!s.devices['ROGUE-AP'] && !!(s.links.rogue || s.links.rogue2);
    const {rows,storms}=linkInventory(eng);
    this.rows=rows;
    this.stormLinks=storms;
    this.alarmTarget=Math.min(.6,s.flows.filter(f=>!s.flowState[f.id]?.ok).length*.2);
    const [wall,label]=this.app.mapWin.servicePanel;
    for(const [id,{el,key,links,survey,sub,st,role}] of this.slots) {
      const locked=st.zone==='sectorb' && !this.doorUnlocked;
      const disabled=locked || !!st.dev && s.devices[st.dev]?.powered===false;
      if(st.type==='rogue')el.hidden=!this.rogue.visible;
      key.disabled=disabled;
      if(survey)survey.hidden=!(s.wlan?.walk && wall==='wireless');
      if(links) {
        const ports=rows.get(id) || [];
        const live=ports.filter(p=>p.up).length;
        links.hidden=disabled;
        links.dataset.state=ports.some(p=>p.state==='mismatch'||p.state==='storm')?'warn':
          ports.some(p=>p.state==='down')?'down':live && live===ports.length?'up':'';
        const count=live+'/'+ports.length;
        if(links.dataset.count!==count) {
          clear(links).append(h('span',{},count),h('small',{},'Links'));
          links.dataset.count=count;
          links.setAttribute('aria-label','Inspect '+st.label+' links, '+live+' of '+ports.length+' up');
        }
      }
      if(id==='WALL')text(sub,wall && !(wall==='wireless' && this.app.challenge)?label:role);
      if(id==='STAFF-LAPTOP')text(sub,'VLAN '+s.params.vlans.staff+' · Windows');
      if(id==='PATCH')text(sub,s.patch.cords.length+' patch cord'+(s.patch.cords.length===1?'':'s'));
    }
    this.outline();
    if(this.selection)this.displayPorts();
    this.showCity(this.app.audible());
  }

  // A port list follows the installed cables. The switch can have additional
  // empty ports, so never present a count of connected links as its capacity.
  trace(id,back=false) {
    if(!this.selection)this.source=id;
    else if(!back)this.chain.push(this.selection);
    this.selection=id;
    this.drawn=null;
    this.inventory.hidden=false;
    this.register.hidden=this.intro.hidden=true;
    this.displayPorts();
    this.board.scrollTop=0;
    this.inventory.querySelector('h2').focus({preventScroll:true});
  }

  displayPorts() {
    const id=this.selection, slot=this.slots.get(id), ports=this.rows.get(id) || [];
    const allowed=slot && !slot.el.hidden && !slot.key.disabled;
    const key=JSON.stringify([id,allowed,ports]);
    if(this.drawn===key)return;
    this.drawn=key;
    const prior=this.inventory.contains(document.activeElement)?document.activeElement.dataset.peer:null;
    const nav=h('div',{class:'dk-actions'},
      btn('← All stations',()=>this.closeTrace(),'btn small'),
      this.chain.length>0 && btn('Back to '+this.chain.at(-1),()=>this.trace(this.chain.pop(),true),'btn small'));
    const target=h('h2',{tabindex:-1},id);
    const table=h('div',{class:'dk-ports'},
      h('div',{class:'dk-port-head'},h('span',{},'Here'),h('span',{},'Far end'),h('span',{},'Link')),
      ports.map(p=>h('button',{type:'button','data-peer':p.id,'data-state':p.state,onclick:()=>this.trace(p.peer)},
        h('span',{},p.port),
        h('span',{},h('b',{},p.peer),h('small',{},p.other)),
        h('span',{},portReading(p)),icon('next',14))));
    clear(this.inventory).append(nav,h('div',{class:'eyebrow'},'Live connections'),target,
      h('p',{},'Select a row to see the far end. Only installed connections between powered devices appear here. A missing cord has no row.'),
      ports.length?table:h('p',{class:'dk-none'},'No connections on record for this device.'),
      h('div',{class:'dk-actions'},
        allowed && btn('Open '+slot.st.label,()=>this.enter(id),'btn primary small'),
        btn('Locate on map',()=>{this.app.mapWin.sel=id; this.app.openMap();},'btn small')),
      this.app.trainerNotes ? h('div',{class:'dk-notes'},h('b',{},'What does “up” prove?'),
        h('p',{},'The two ends have a link. A switch can still block traffic on it. To test the path, check the VLAN and address, then try the service from a user’s desk.'),
        ports.some(p=>p.state==='shut') && h('p',{},'Admin down means an interface was switched off in software. Check the work order before enabling it. Some ports are deliberately out of service.'),
        ports.some(p=>p.state==='mismatch') && h('p',{},'The two ends disagree on duplex. The first value belongs to this device. The second belongs to the far end.')) :
      h('p',{},'Duplex readings list this port first and the far end second.'));
    if(prior) ([...this.inventory.querySelectorAll('[data-peer]')].find(b=>b.dataset.peer===prior) ||target).focus({preventScroll:true});
  }

  closeTrace(focus=true) {
    this.selection=null;
    this.chain=[];
    this.inventory.hidden=true;
    this.register.hidden=this.intro.hidden=false;
    if(focus) this.slots.get(this.source)?.links?.focus();
  }
}
