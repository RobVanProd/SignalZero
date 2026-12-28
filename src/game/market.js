// Operator actions and restoration for the morning market. A new order
// inherits the player's completed equipment, including alternate layouts.
import {parseCidr,parseIp} from '../engine/ipv4.js';
import {GATES} from '../engine/station-cloud.js';
import {MARKET,FORECOURT,ANNEX,SOCKETS,STALL_PORTS,HANDOFFS,ROUTES,
  allocate,counterLink,leaseReport,installedLeases,policy} from '../engine/market.js';
import {marketChecks} from '../engine/market-checks.js';

const addressFields=plan=>Object.fromEntries(plan.groups.flatMap(([id,name])=>[
  [id+'Net',[name+' · network/prefix','cidr']],[id+'Gw',[name+' · router','ip']],
]));
const privateMode=['Shared','Private'];
export const MARKET_FIELDS=[
  addressFields(FORECOURT),
  {patch:['Outlet',SOCKETS.map(p=>p.id)],tcp:['HTTPS port','port'],path:['Request path','path']},
  {...Object.fromEntries(HANDOFFS.map(h=>[h.key,[h.name+' · '+h.asset,['Edge','Server','Offline']]])),
    owner:['Reservation holder',['None','scale','label']]},
  {...Object.fromEntries(STALL_PORTS.map(id=>['protect'+id,['Stall '+id,privateMode]])),
    ruleA:['Permit 1 · destination','permit'],ruleB:['Permit 2 · optional','permit'],servicePort:['TCP port','port']},
  {...addressFields(ANNEX),reserve:['Standby route',ROUTES.slice(1).map(r=>r.id)],
    relay:['Trusted standby relay',['None','R4','R7','R8']],boothMode:['Booth access ports',privateMode]},
];
const blank=plan=>Object.fromEntries(Object.keys(addressFields(plan)).map(k=>[k,'']));
const arrivals=[
  blank(FORECOURT),
  {patch:'P1',tcp:'8443',path:'/health'},
  {u1:'Server',u2:'Server',u3:'Edge',owner:'label'},
  {protectA:'Shared',protectB:'Shared',protectC:'Shared',ruleA:'10.81.0.0/16',ruleB:'',servicePort:'443'},
  {...blank(ANNEX),reserve:'B',relay:'R8',boothMode:'Shared'},
];
// Canonical replays and the comparison copy only. No wall action imports
// these addresses into a draft. Success is measured on the active site.
const replay=[
  {stallNet:'10.81.12.0/25',stallGw:'10.81.12.1',tillNet:'10.81.12.128/26',tillGw:'10.81.12.129',
    coldNet:'10.81.12.192/28',coldGw:'10.81.12.193'},
  {patch:'P3',tcp:'443',path:'/basket'},
  {u1:'Server',u2:'Edge',u3:'Edge',owner:'scale'},
  {protectA:'Private',protectB:'Private',protectC:'Private',ruleA:'10.81.0.20/31',ruleB:'',servicePort:'443'},
  {boothNet:'10.81.19.128/27',boothGw:'10.81.19.129',printNet:'10.81.19.160/28',printGw:'10.81.19.161',
    reserve:'D',relay:'R7',boothMode:'Private'},
];

function accepts(type,v) {
  if (Array.isArray(type)) return type.includes(v);
  if (typeof v!=='string' || v.length>24) return false;
  switch (type) {
    case 'cidr': return v==='' || !!parseCidr(v);
    case 'ip': return v==='' || parseIp(v)!==null;
    case 'permit': return v==='' || !!parseCidr(v) || parseIp(v)!==null;
    case 'port': return /^[1-9]\d{0,4}$/.test(v) && Number(v)<=65535;
    case 'path': return /^\/[a-z]{1,16}$/.test(v);
  }
  return false;
}
export function marketError(phase,draft) {
  const fields=MARKET_FIELDS[phase];
  const advice={cidr:'use 10.0.0.0/24 format',ip:'enter one IPv4 address',permit:'enter an IPv4 address or prefix',
    port:'enter a port from 1 to 65535',path:'begin with / followed by lowercase letters'};
  for (const [k,v] of Object.entries(draft)) {
    if (!Object.hasOwn(fields,k)) return 'Use controls for the current order.';
    const [label,type]=fields[k];
    if (!accepts(type,v)) return label+' · '+(advice[type] || 'choose a listed value');
  }
}

// An incomplete earlier order would leave equipment the current form
// cannot edit. Rebuild that portion only on direct replay or invalid saves.
function earlierReady(site,phase) {
  if (!site?.config) return false;
  const c=site.config;
  if (phase>0 && !allocate(c).ok) return false;
  if (phase>1 && (!counterLink(c).local || c.tcp!=='443' || c.path!=='/basket')) return false;
  if (phase>2 && (!leaseReport(c).ok || !installedLeases(site).ok)) return false;
  if (phase>3 && !policy(c).ok) return false;
  return true;
}

export function beginMarket(eng,phase) {
  const s=eng.s,previous=s.market;
  s.flows=s.flows.filter(f=>f.id!=='market');
  eng.evaluateFlows({record:false});
  const baseline=s.flows.filter(f=>s.flowState[f.id]?.ok).map(f=>f.id);
  const carry=(previous?.phase===phase-1 || previous?.phase===phase) && earlierReady(previous,phase);
  const config={};
  for (const [index,values] of replay.slice(0,phase).entries()) {
    for (const key of Object.keys(MARKET_FIELDS[index])) config[key]=carry?previous.config[key]:values[key];
  }
  Object.assign(config,arrivals[phase]);
  const held=phase<2?[]:phase>2 && carry ? previous.held : leaseReport(config).leases;
  s.market={phase,config,held,readings:{},baseline};
  const sites=s.devices.PORTAL.services.nginx.sites;
  if (!sites.some(x=>x.market)) sites.push({market:true,names:[MARKET],cert:{names:[MARKET]},routes:{}});
  s.internet.names[MARKET]=GATES.PORTAL.v4;
  s.internet.names6[MARKET]=GATES.PORTAL.v6;
  s.flows.push({id:'market',label:'Morning market',kind:'market',from:'DISPATCH-01',district:'public'});
  eng.mutated('Market commissioning · order '+(phase+1),'incident');
  eng.evaluateFlows({record:false});
}

export function restoreMarket(eng,phase,camp) {
  const s=eng.s,site=s.market;
  const valid=site?.phase===phase && site.config && Array.isArray(site.held) &&
    (phase<2 || site.held.length===2) && MARKET_FIELDS.slice(0,phase+1).every(fields=>
      Object.entries(fields).every(([key,[,type]])=>accepts(type,site.config[key]))) &&
    earlierReady(site,phase);
  if (!valid || !s.flows.some(f=>f.id==='market')) {
    beginMarket(eng,phase);
    camp.startEvent=s.eventSeq;
    camp.okSince=null;
    return;
  }
  if (!Array.isArray(site.baseline)) site.baseline=s.flows.filter(f=>f.id!=='market').map(f=>f.id);
  site.readings={};
  for (const ev of s.events) if (ev.type==='market-test' && ev.phase===phase && ev.seq>camp.startEvent)
    site.readings[ev.test]=ev;
  eng.changed();
  eng.evaluateFlows({record:false});
}

export function deployMarket(eng,draft) {
  const site=eng.s.market;
  if (!site || !draft || marketError(site.phase,draft)) return false;
  const edits=Object.entries(draft).filter(([key,value])=>value!==site.config[key]);
  if (!edits.length) return false;
  for (const [key,value] of edits) site.config[key]=value;
  const fields=MARKET_FIELDS[site.phase];
  eng.mutated('Market · '+edits.map(([key,value])=>fields[key][0]+' '+(value || 'cleared')).join(' · '));
  eng.evaluateFlows({record:false});
  return true;
}

export function renewMarket(eng) {
  const site=eng.s.market;
  if (site?.phase!==2) return false;
  const next=leaseReport(site.config).leases;
  if (JSON.stringify(next)===JSON.stringify(site.held)) return false;
  site.held=next;
  eng.mutated('Market · requested fresh leases for the scale and label printer');
  eng.evaluateFlows({record:false});
  return true;
}

export function marketTest(eng,test) {
  const site=eng.s.market;
  if (!site) return;
  const checks=marketChecks(eng);
  if (!Object.hasOwn(checks,test)) return;
  const ev=eng.event({type:'market-test',phase:site.phase,test,...checks[test]});
  site.readings[test]=ev;
  return ev;
}

export function repairMarket(eng) {
  const phase=eng.s.market.phase;
  const changed=deployMarket(eng,replay[phase]);
  return phase===2 ? renewMarket(eng) || changed : changed;
}
