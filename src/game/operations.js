// Operations owns the manager settings. A reboot rehearsal loads the
// management lines from the saved router configuration on a private copy.
import { Engine } from '../engine/engine.js';
import { parseIp } from '../engine/ipv4.js';
import { EDGE,CORE,SERVER,ROUTER,RETIRED,LEVELS,COUNTERS,AGENT,TRAPS,
  advanceWanCounters, managementSite, managementLines, clockReport, logReport, pollReport, traffic } from '../engine/operations.js';
import { runningConfig } from '../cli/ios-show.js';

const meter = phase => ({ port:phase === 2 ? TRAPS : AGENT,
  counter:phase === 2 ? COUNTERS[0] : COUNTERS[1], threshold:phase === 2 ? 850 : 765 });
const policy = ({server=SERVER,router=ROUTER}={}) => ({
  servers:[server], hosts:[server], level:5, skew:300, manager:server, agent:router,
});
const listener = (kind,port) => ({kind,active:true,listen:[{proto:'udp',port,family:4}]});
const isMgmt = line => /^(ntp server|logging (host|trap)) /.test(line);
const validProfile = cfg => cfg && [cfg.servers,cfg.hosts].every(list => Array.isArray(list) &&
  list.every(ip => Number.isInteger(ip) && ip >= 0 && ip < 2 ** 32)) && !!LEVELS[cfg.level];
const validPoll = cfg => [AGENT,TRAPS].includes(cfg.port) && COUNTERS.includes(cfg.counter) &&
  Number.isInteger(cfg.threshold) && cfg.threshold >= 1 && cfg.threshold <= 1000;
const validShaper = cfg => ['B','K','R'].includes(cfg.shaper) &&
  Number.isInteger(cfg.ceiling) && cfg.ceiling > 0 && cfg.ceiling <= 1000;

export function monitoringServices(services) {
  services.chrony = listener('ntp',123);
  services.rsyslog = listener('syslog',514);
  services.snmptrapd = listener('traps',TRAPS);
}

export function beginOps(eng,phase,profile={}) {
  const s = eng.s, d = s.devices[EDGE];
  eng.evaluateFlows({record:false});
  const baseline = s.flows.filter(f => f.id !== 'ops' && s.flowState[f.id]?.ok).map(f => f.id);
  const o = s.ops = { phase,baseline, ...meter(phase),shaper:'K',ceiling:1000,readings:{}, ...profile };
  monitoringServices(s.devices[CORE].services);
  d.ops = policy(o.site);
  if (phase < 2) { delete d.ops.manager; delete d.ops.agent; }
  if (phase >= 2) advanceWanCounters(d.ports['Gi0/0'],o,0);
  if (phase === 0 || phase === 4) d.ops.servers = [RETIRED];
  if (phase === 1) d.ops.hosts = [RETIRED];
  if (phase === 1 || phase === 4) d.ops.level = phase === 1 ? 3 : 7;
  if (!s.flows.some(f => f.id === 'ops')) s.flows.push({
    id:'ops',label:'District monitoring',from:CORE,kind:'operations',district:'data',
  });
  eng.mutated('Operations · shift ' + (phase + 1),'incident');
  eng.evaluateFlows({record:false});
  if (phase === 0 || phase === 1) eng.syslog(d,'%SYS-5-TEST','Maintenance marker');
}

export function restoreOps(eng,phase,camp) {
  const s = eng.s, o = s.ops;
  if (o?.phase !== phase || !validProfile(s.devices[EDGE].ops) || !validPoll(o) || !validShaper(o) ||
      !s.devices[CORE].services.chrony || !s.flows.some(f => f.id === 'ops')) {
    beginOps(eng,phase);
    camp.okSince = null;
    return;
  }
  if (!Array.isArray(o.baseline)) o.baseline = s.flows.filter(f => f.id !== 'ops').map(f => f.id);
  o.readings = {};
  for (const e of s.events) if (e.type === 'ops-test' && e.seq > camp.startEvent) o.readings[e.test] = e;
  eng.changed();
  eng.evaluateFlows({record:false});
}

export function configureOps(eng,cfg) {
  const o = eng.s.ops;
  if (!o || !cfg) return false;
  let update;
  if (o.phase === 2 && validPoll(cfg)) {
    const {port,counter,threshold} = cfg;
    update = {port,counter,threshold};
  } else if (o.phase === 3 && validShaper(cfg)) {
    const {shaper,ceiling} = cfg;
    update = {shaper,ceiling};
  } else return false;
  if (Object.keys(update).every(k => update[k] === o[k])) return false;
  Object.assign(o,update);
  eng.mutated(o.phase === 2 ? 'Manager · ' + o.counter + ' via UDP ' + o.port + ' at ' + o.threshold + ' Mb/s' :
    'Scheduler · flow ' + o.shaper + ' limited to ' + o.ceiling + ' Mb/s');
  eng.evaluateFlows({record:false});
  return true;
}

export function configDiff(eng) {
  const d = eng.s.devices[EDGE];
  const approved = managementLines(policy()), live = managementLines(d.ops);
  const saved = (d.startup || []).filter(isMgmt);
  // Include the entire running configuration in the equality check.
  // Byte count and edit stamp are generated headings, not configuration.
  const clean = lines => lines.filter(l => !/^(Current configuration|! Last configuration)/.test(l));
  const matches = JSON.stringify(clean(runningConfig(eng,d).slice(2))) === JSON.stringify(clean(d.startup || []));
  const ok = matches && live.join('\n') === approved.join('\n');
  return { approved,live,saved,matches,ok };
}

// One unique set of messages. Successful proof requires both delivery and
// exclusion. Do not infer success from a datagram leaving the router.
function logSeries(eng) {
  const {core,edge}=managementSite(eng);
  const id = 'Desk-' + (eng.s.eventSeq+1);
  const shots = [4,5,6].map(level => {
    const mark = id + '-' + level;
    eng.syslog(eng.s.devices[edge],'%SYS-' + level + '-TEST',mark);
    return eng.s.devices[core].journal.at(-1)?.msg.endsWith(': ' + mark) ? level : null;
  }).filter(n => n !== null);
  const ok = logReport(eng).ok && shots.join(',') === '4,5';
  return { ok,id,shots,value:shots.length ? id + ' · received ' + shots.join(', ') : 'No records arrived at '+core };
}

export function startupDrill(eng) {
  const copy = new Engine(eng.snapshot());
  const d = copy.s.devices[EDGE];
  const diff = configDiff(copy);
  d.ops.servers = [];
  d.ops.hosts = [];
  d.ops.level = 6;
  for (const line of diff.saved) {
    const [kw,action,val] = line.split(' ');
    if (kw === 'ntp') d.ops.servers.push(parseIp(val));
    else if (action === 'host') d.ops.hosts.push(parseIp(val));
    else d.ops.level = LEVELS.indexOf(val);
  }
  copy.mutated('Rehearsal · load saved management policy','incident');
  copy.evaluateFlows({record:false});
  const clock = clockReport(copy).ok;
  const logs = logSeries(copy).ok;
  const poll = pollReport(copy).ok;
  const service = copy.s.ops.baseline.every(key => copy.s.flowState[key]?.ok);
  const ok = diff.ok && clock && logs && poll && service;
  return { ok,clock,logs,poll,service,value:[
    diff.matches ? 'Saved' : 'Unsaved changes', clock ? 'Clock in sync' : 'Clock fault',
    logs ? 'Logs received' : 'Logging fault', poll ? 'Poll up' : 'Poll failed',service ? 'Services up' : 'Service fault',
  ].join(' · ') };
}

export function opsTest(eng,test,input) {
  const o = eng.s.ops;
  if (!o) return;
  let result;
  const {edge,core}=managementSite(eng);
  if ((o.phase === 0 || o.site) && test === 'marker') {
    const t = clockReport(eng);
    const journal=eng.s.devices[core].journal;
    const previous=journal.at(-1);
    eng.syslog(eng.s.devices[edge],'%SYS-5-TEST','Time marker');
    const newest=journal.at(-1);
    const stamped = previous!==newest && newest?.msg.endsWith(': Time marker');
    result = {ok:!!(t.ok && stamped),value:stamped ? 'UTC difference ' + t.offset + ' s' : 'No marker received'};
  } else if ((o.phase === 1 || o.site) && test === 'series') result = logSeries(eng);
  else if (o.phase === 2 && test === 'poll') {
    const {profile,samples} = pollReport(eng);
    result = {ok:profile,samples,value:!samples ? 'No reply on UDP ' + o.port :
      o.counter + ' · ' + samples.join(' → ') + ' octets'};
  } else if (o.phase === 2 && test === 'file') {
    const p = pollReport(eng), sample = o.readings.poll;
    const measured = p.profile && sample?.ok && sample.changeSeq === eng.s.changeSeq;
    const ok = !!(measured && p.ok && input === p.rate);
    result = {ok,value:!measured ? 'Poll the high-capacity outbound counter on the current profile first.' :
      input !== p.rate ? 'Recheck the units. Use the difference in octets × 8 ÷ seconds ÷ 1,000,000.' :
      !p.ok ? 'Rate correct. Check the threshold and trap path.' : input + (input>=p.threshold?' Mb/s · high utilization alert':' Mb/s · below threshold')};
  } else if (o.phase === 2 && test === 'trap') {
    const ok = pollReport(eng).traps;
    if (ok) eng.journal(eng.s.devices[core],'snmptrapd',edge+' · test notification');
    result = {ok,value:ok ? 'Notification received on UDP 162' : 'No notification received'};
  } else if (o.phase === 3 && test === 'copy') {
    const r = traffic(o);
    const up = eng.s.flowState.backup?.ok;
    result = {ok:r.ok && up,value:!up ? 'Upload unavailable' : r.seconds + ' s · ' + r.spare + ' Mb/s spare · ' +
      (r.protectedFlows ? 'Other transfers intact' : 'Clinical transfer limited') };
  } else if (o.phase === 4 && test === 'rehearse') result = startupDrill(eng);
  else return;
  const e = eng.event({type:'ops-test',...(o.site ? {host:core} : {}),test,...result});
  o.readings[test] = e;
  return e;
}
