import { addPort,device,link,macCisco,macFromIndex } from '../engine/model.js';
import { net } from '../content/district.js';
import { parseIp } from '../engine/ipv4.js';
import { httpRequest } from '../engine/services.js';
import { ROTA, ROUNDS, PUBLISH, STAFF, ROLES, BUNDLES, FACTORS, SCOPES,
  accessSite, certificates, covers, badgeChecks } from '../engine/badges.js';
import { CORE } from '../engine/operations.js';

const roles = Object.keys(ROLES);
export const BADGE_CONTROLS = [
  {auth:[1812,1813,514],acct:[1812,1813,514]},
  {staff:roles,nurse:roles},
  {revoked:Object.keys(SCOPES),closed:Object.keys(SCOPES),factors:Object.keys(FACTORS)},
  {},
  {bundle:Object.keys(BUNDLES)},
];
const normal = {auth:1812,acct:1813,staff:'front',nurse:'ward',revoked:'previous',closed:'previous',factors:'key',bundle:'D'};
const faults = [
  {auth:1813,acct:1812},
  {staff:'lead',nurse:'front'},
  {revoked:'none',closed:'none',factors:'words'},
  {},
  {bundle:'A'},
];
const valid = (c,phase) => c && Object.entries(BADGE_CONTROLS[phase]).every(([key,values]) => values.includes(c[key]));
const radio = 'LOBBY-RADIO';

function install(eng,id) {
  const choice = certificates(eng)[id];
  const site = eng.s.devices[accessSite(eng).app].services.nginx.sites[0];
  site.cert = {names:[choice.name],issuer:choice.issuer,expired:!!choice.expired,untrusted:!!choice.untrusted};
}

function addRadio(eng,slot) {
  const s = eng.s;
  const ap = device(radio,'host','appliance',{index:97,role:'Lobby radio',zone:'lobby',
    ipcfg:{dhcp:false,static:{addr:parseIp(net(s.params,'guest',239)),len:24,gw:parseIp(net(s.params,'guest',1)),dns:[]}}});
  addPort(ap,'eth0');
  s.devices[radio] = ap;
  s.links['lobby-extra'] = link('lobby-extra',['ACCESS-SW',slot],[radio,'eth0'],{lengthM:35});
  Object.assign(s.devices['ACCESS-SW'].ports[slot],{mode:'access',accessVlan:s.params.vlans.guest,adminUp:true,description:'LOBBY JACK L-'+slot.split('/')[1]});
}

function enableRadius(eng) {
  eng.s.devices[accessSite(eng).core].services.freeradius = {kind:'radius',active:true,
    listen:[1812,1813].map(port=>({port,proto:'udp',family:4}))};
}
export function practiceBadges(eng,site,changes) {
  eng.s.badges={site,phase:4,config:{...normal,...changes},readings:{}};
  enableRadius(eng);
  install(eng,eng.s.badges.config.bundle);
}
export function beginBadges(eng,phase,slot='Gi0/11') {
  const s = eng.s;
  eng.evaluateFlows({record:false});
  const baseline = s.flows.filter(f => f.id !== 'badges' && s.flowState[f.id]?.ok).map(f => f.id);
  const config = {...normal,...faults[phase]};
  s.badges = {phase,baseline,config,readings:{}};
  enableRadius(eng);
  install(eng,config.bundle);
  if (phase === 3) addRadio(eng,slot);
  if (!s.flows.some(f=>f.id==='badges')) s.flows.push({
    id:'badges',from:STAFF,kind:'badges',label:'Clinic access policy',district:'security',
  });
  eng.mutated('Access desk · change ' + (phase + 1),'incident');
  eng.evaluateFlows({record:false});
}

export function restoreBadges(eng,phase,camp) {
  const s = eng.s, b = s.badges;
  if (b?.phase !== phase || !BADGE_CONTROLS.every((_,i) => valid(b.config,i)) ||
      !s.devices[CORE].services.freeradius || !s.flows.some(f=>f.id==='badges') ||
      (phase===3 && (!s.devices[radio] || !s.links['lobby-extra']))) {
    beginBadges(eng,phase);
    camp.okSince = null;
    return;
  }
  if (!Array.isArray(b.baseline)) b.baseline = s.flows.filter(f=>f.id!=='badges').map(f=>f.id);
  b.readings = {};
  for (const e of s.events) if (e.type==='access-test' && e.seq>camp.startEvent) b.readings[e.test] = e;
  eng.changed();
  eng.evaluateFlows({record:false});
}

export function configureBadges(eng,values) {
  const b = eng.s.badges;
  if (!b || b.phase===3) return false;
  const controls=b.site ? Object.assign({},...BADGE_CONTROLS) : BADGE_CONTROLS[b.phase];
  if(!controls || !values || !Object.entries(controls).every(([k,opts])=>opts.includes(values[k]))) return false;
  const changed = Object.keys(controls).filter(k=>values[k]!==b.config[k]);
  if (!changed.length) return false;
  for (const k of changed) b.config[k] = values[k];
  if (b.phase===4) install(eng,b.config.bundle);
  eng.mutated('Access desk · ' + changed.map(k => k + ' ' + values[k]).join(' · '));
  eng.evaluateFlows({record:false});
  return true;
}

export function radioInventory(eng) {
  const s = eng.s;
  const ap = s.devices['GUEST-AP'], extra = s.devices[radio];
  return [
    { tag:'HM-21',name:s.wlan.config.ssid,bssid:macCisco(ap.ports.wlan0.mac),
      uplink:macCisco(ap.ports.eth0.mac),air:ap.powered !== false,port:'Gi0/6',authorized:true },
    { tag:'ST-19',name:s.wlan.config.ssid,bssid:macCisco(macFromIndex(extra.index,2)),
      uplink:macCisco(extra.ports.eth0.mac),air:extra.powered !== false,port:s.links['lobby-extra'].a.port,authorized:false },
  ];
}

// The extra radio is on independent power. A shutdown cuts Ethernet,
// but only the facilities crew can remove the unapproved transmitter.
export function collectRadio(eng,tag) {
  if (eng.s.badges?.phase !== 3) return false;
  const selected = radioInventory(eng).find(r=>r.tag===tag);
  if (!selected || selected.authorized || !selected.air || !badgeChecks(eng).isolated) return false;
  eng.s.devices[radio].powered = false;
  eng.mutated('Facilities · recovered unit ' + tag + ' on the isolated jack');
  eng.evaluateFlows({record:false});
  return true;
}

export function permission(eng,who,path,record=false) {
  // Opening or refreshing the role table should never consume the next
  // user's random source ports or write audit entries on their behalf.
  const rng = eng.s.rngState;
  try {
    const r = httpRequest(eng,eng.s.devices[who],'https://' + accessSite(eng).name + path,{record,sport:52301});
    return { status:r.status,logged:!!r.access?.logged,error:r.error?.msg };
  } finally {
    if (!record) eng.s.rngState = rng;
  }
}

export function matrix(eng,record=false) {
  const actions = [ROTA,ROUNDS,PUBLISH];
  const {nurse,staff}=accessSite(eng);
  return [nurse,staff].map(who => {
    const expect = who === nurse ? [200,200,403] : [200,403,403];
    const results = actions.map(path=>permission(eng,who,path,record));
    return {who,results,expect,ok:results.every((r,i)=>r.status===expect[i] && r.logged)};
  });
}

export function accessTest(eng,test) {
  const b = eng.s.badges;
  if (!b) return;
  const state = badgeChecks(eng);
  let result;
  const {staff,core}=accessSite(eng);
  if ((b.phase === 0 || b.site) && test === 'audit') {
    const r = permission(eng,staff,ROTA,true);
    const row = eng.s.devices[core].journal.at(-1);
    const ok = !!(r.logged && r.status === 200 && row?.unit==='freeradius' && row.msg.startsWith(staff + ' ' + ROTA + ' · granted'));
    result = {ok,value:ok ? row.msg : r.status === 200 ? 'Access granted, no accounting receipt' : 'Check sign-in first'};
  } else if ((b.phase === 1 || b.site) && test === 'matrix') {
    const rows = matrix(eng,!!b.site);
    const hits = rows.flatMap(r => r.results.filter((x,i) => x.status === r.expect[i] && x.logged));
    result = {ok:rows.every(r=>r.ok),...(b.site?{rows}:{}),value:hits.length + ' / 6 expected decisions with accounting'};
  } else if ((b.phase === 2 || b.site) && test === 'revoke') {
    const revoked = covers(b.config.revoked,'previous'),closed = covers(b.config.closed,'previous');
    result = {ok:state.lost && state.active,value:[revoked?'Missing badge revoked':'Missing badge valid',
      closed?'Old session closed':'Old session active',state.active?'Replacement valid':'Check replacement'].join(' · ')};
  } else if (b.phase === 3 && test === 'survey') {
    const live = radioInventory(eng).filter(r=>r.air);
    const ok = state.air && state.isolated && live.length===1 && live[0].authorized;
    result = {ok,value:live.length + ' on air · ' + (state.isolated ? 'Jack isolated' : 'Check uplink')};
  } else if (b.phase === 4 && test === 'chain') {
    const r = permission(eng,staff,b.site?'/health':ROTA);
    result = {ok:!state.error && r.status===200 && (!!b.site || r.logged),
      value:r.error || (r.status===200 ? 'Name, issuer and dates accepted · HTTP 200' : 'HTTP ' + r.status)};
  } else return;
  const ev = eng.event({type:'access-test',...(b.site?{host:core}:{}),test,...result});
  b.readings[test] = ev;
  return ev;
}
