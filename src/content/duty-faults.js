// Uncoached Night Shift tickets using equipment introduced in the later
// campaign. The same controls, readbacks and end-user tests operate on the
// randomized district. The campaign's causes and coaching never travel with it.
import { fmtIp, parseIp } from '../engine/ipv4.js';
import { net } from './district.js';
import { cli } from './faults.js';
import { fiberReport } from '../engine/plant.js';
import { CORE, AGENT, TRAPS, pollThreshold } from '../engine/operations.js';
import { beginOps } from '../game/operations.js';
import { beginPlant, changePlant } from '../game/plant.js';
import { beginBadges, configureBadges } from '../game/badges.js';
import { beginCloud, deployCloud } from '../game/station-cloud.js';
import { POWER_LIGHT, repairPlant } from './power-light.js';
import { BADGES, repairBadges } from './badges.js';
import { FIRST_TRAIN, repairCloud } from './first-train.js';
import { LOGBOOK, repairOps } from './logbook.js';
import { LAB_LOGIN } from '../cli/ssh.js';

const pick = (rng, candidates) => candidates[Math.floor(rng() * candidates.length)];
const units = {
  plant: { label:'Plant', orders:POWER_LIGHT, fix:repairPlant },
  badges: { label:'Access', orders:BADGES, fix:repairBadges },
  cloud: { label:'Cloud', orders:FIRST_TRAIN, fix:repairCloud },
  operations: { label:'Operations', orders:LOGBOOK, fix:repairOps },
};
const management = 'management-console';
const edge = 'EDGE-RTR';
const dispatch = 'DISPATCH-01';
const link = { where:edge,cmd:'show interfaces g0/0',
  match:e => e.type === 'command' && e.host === edge && e.linksUp?.includes('Gi0/0') };

// Different sites start with different individual settings already correct.
// A variant must still fail the real acceptance test on that equipment.
function install(eng,key,phase,rng) {
  const s = eng.s;
  if (key === 'plant') {
    beginPlant(eng,phase);
    const p = s.plant;
    if (phase === 0) {
      const end = pick(rng,['rack','carrier']);
      p.fiber.rack = p.fiber.carrier = 'LX';
      p.fiber[end] = pick(rng,['SX','U','D']);
    } else if (phase === 1) {
      // Either the LEDs are dark or the line has insufficient margin.
      p.fiber.crossed = rng() < .5;
    } else if (phase === 2) {
      p.fiber.rack = p.fiber.carrier = pick(rng,['U','D']);
    } else if (phase === 3) {
      const port = s.devices['DIST-SW-B'].ports['Gi0/6'];
      const cause = pick(rng,['power','data','both']);
      port.adminUp = cause === 'power';
      port.poeOff = cause !== 'data';
    } else {
      const omitted = pick(rng,['switch','camera','doors']);
      Object.assign(p.outlets,{switch:true,camera:true,doors:true,clock:rng()<.5,print:rng()<.5,screen:rng()<.5,[omitted]:false});
    }
    p.carrierUp = fiberReport(p.fiber).up;
  } else if (key === 'operations') {
    // Each contract has an integer 85% threshold. Sample either side of
    // it, always below the circuit cap and above a 32-bit turn per minute.
    const site = {edge, core:CORE, server:parseIp(net(s.params,'clinic',10)),
      router:parseIp(net(s.params,'clinic',1)), link:'wan', port:'Gi0/0',
      contract:pick(rng,[760,820,880,940])};
    const rate = pollThreshold({site}) + pick(rng,[-45,-15,15,45]);
    const [port,counter] = pick(rng,[[TRAPS,'ifHCOutOctets'],[AGENT,'ifHCInOctets'],
      [AGENT,'ifOutOctets'],[AGENT,'ifHCOutOctets']]);
    // Two protected clinical transfers add 200 Mb/s to the archive load.
    beginOps(eng,phase,{site,archiveRate:rate-200,port,counter,threshold:850});
  } else if (key === 'badges') {
    const free = Object.keys(s.devices['ACCESS-SW'].ports).filter(port =>
      /^Gi0\/1[1-8]$/.test(port) && !eng.linkAt('ACCESS-SW',port));
    beginBadges(eng,phase,pick(rng,free));
    const changes = [
      [{auth:514,acct:1813},{auth:1812,acct:514},{auth:1813,acct:1812}],
      [{staff:'ward',nurse:'ward'},{staff:'front',nurse:'lead'},{staff:'lead',nurse:'none'}],
      [{revoked:'previous',closed:'none',factors:'key'},{revoked:'all',closed:'previous',factors:'cards'},
        {revoked:'none',closed:'all',factors:'words'}],
      null,
      [{bundle:'A'},{bundle:'B'},{bundle:'C'}],
    ][phase];
    if (changes) configureBadges(eng,pick(rng,changes));
  } else {
    beginCloud(eng,phase);
    const changes = [
      [{probe:8080,path:'/live',target:8443},{probe:443,path:'/ready',target:8443},{probe:8080,path:'/ready',target:443}],
      [{privateRoute:'NAT gateway',publicRoute:'Drop',address:'198.51.100.42',mapWorker:'Private'},
        {privateRoute:'NAT gateway',publicRoute:'Internet gateway',address:'198.51.100.43',mapWorker:'Public'},
        {privateRoute:'Drop',publicRoute:'Internet gateway',address:'198.51.100.42',mapWorker:'Private'}],
      [{peer:'Peering link',grant:'10.62.16.0/24',reply:'49152–65535'},
        {peer:'Peering link',grant:'10.62.16.0/22',reply:'443'},
        {peer:'Drop',grant:'10.62.16.0/23',reply:'8443'}],
      [{east:1,west:6},{east:4,west:4},{east:2,west:2},{east:5,west:0}],
      [{standby:'Hot',interval:15,records:'A + AAAA',ttl:30},{standby:'Warm',interval:5,records:'AAAA',ttl:60},
        {standby:'Cold',interval:1,records:'A + AAAA',ttl:120}],
    ][phase];
    deployCloud(eng,pick(rng,changes));
  }
  eng.mutated('After-hours maintenance','incident');
}

function order(key,phase,id,title,objectives,complaint,change,hint) {
  return { id,title,objectives,complaint,hint,key,phase,
    inject(eng,rng) {
      eng.s.duty = id;
      install(eng,key,phase,rng);
      return {change};
    },
    fix(eng) {
      if (key === 'plant' && phase === 3) {
        cli(eng)('DIST-SW-B','enable','configure terminal','interface Gi0/6','no shutdown','power inline auto','end');
      } else if (key === 'plant' && phase === 4) {
        for (const k of ['camera','switch']) if (!eng.s.plant.outlets[k]) changePlant(eng,k);
        repairPlant(eng);
      } else units[key].fix(eng);
    },
  };
}

export const DUTY_FAULTS = [
  order('plant',0,'optic-fit','Wrong converter optic',['1.1','1.5','5.2'],
    'The exchange reports no handoff. The upload queue is growing.',
    'Spares fitted during converter maintenance.',
    'Read both converters against the cable record. Recover physical carrier before testing an application.'),
  order('plant',1,'optic-loss','Excessive connector loss',['1.5','2.4','5.2','5.5'],
    'The handoff failed its acceptance margin after work on the first cabinet.',
    'The local patch enclosure was reopened.',
    'Compare the meter at each receiver with the steps along the trace. A link light alone cannot establish the margin.'),
  order('plant',2,'optic-pair','Unmatched single-fiber wavelengths',['1.5','5.2'],
    'The one-strand circuit is dark at both ends.',
    'The carrier released a single strand for service.',
    'Match the transmit wavelength at each converter to what the other end receives.'),
  order('plant',3,'handset','Desk phone port policy',['1.1','2.2','2.4','5.2'],
    'Ward B has no dispatch call. The nurse station next to the phone is working.',
    'Port settings were copied during a desk move.',
    'Compare the data link with its inline supply. A phone powered over the cable needs both.'),
  order('plant',4,'reserve-load','Critical equipment outside UPS limits',['2.4','3.3'],
    'The emergency transfer rehearsal failed. Preserve all three critical loads for half an hour.',
    'Desk outlets were reassigned after the last generator test.',
    'Check the critical outlet list, simultaneous startup watts and VA, then the runtime at steady load.'),
  order('badges',0,'identity-service','Misdirected RADIUS messages',['1.4','4.1'],
    'The rota service cannot produce a complete sign-in and accounting record.',
    'Identity collector moved to a new host.',
    'Separate authentication from accounting. Compare each message’s destination with the receiving service.'),
  order('badges',1,'access-roles','Overbroad or missing clinic permissions',['4.1','4.3'],
    'The access review found that desk permissions differ from the approved duties.',
    'Weekend coverage ended and staff assignments changed.',
    'Try a read and a restricted action from each role. Confirm denials in the audit record.'),
  order('badges',2,'lost-device','Incomplete lost-kit response',['4.1','4.3'],
    'A kit was reported missing. The revocation desk cannot certify the handover.',
    'A replacement kit was issued to reception.',
    'Check badge validity and existing sessions separately. Two objects can still represent a single factor type.'),
  order('badges',3,'spare-radio','Unapproved access point',['2.3','4.2','4.3'],
    'Facilities found a second transmitter using the guest name. Only one unit is authorized.',
    'The lobby demonstration has ended.',
    'Use the approved inventory and physical inspection to match radio and wired addresses before isolating a jack.'),
  order('badges',4,'service-name','Untrusted clinic identity',['1.1','4.1','5.3'],
    'The clinic page fails a secure connection check even though the server answers pings.',
    'The gateway identity bundle was renewed.',
    'Check validity, issuer and the exact requested name. A successful TCP connection does not establish identity.'),
  order('cloud',0,'target-check','Incorrect load balancer health test or listener',['1.1','1.2','1.3'],
    'The platform team can reach the public front end. Passenger requests are failing at the workers.',
    'The station worker template was updated.',
    'Compare the front end, worker readiness test and real request listener. Try every admitted worker.'),
  order('cloud',1,'feed-source','Broken private worker egress',['1.2','1.3','2.1'],
    'The station cannot certify a private timetable feed from the registered public address.',
    'The network team changed the public and private route tables.',
    'Trace which public source the feed vendor actually sees. A worker needs an outbound path without a public mapping.'),
  order('cloud',2,'catalog-peer','Incomplete private peering policy',['1.3','4.3','5.3'],
    'The catalog path failed review. Both worker networks need replies and the adjacent tenant must be excluded.',
    'A tenant was added beside the two worker networks.',
    'Evaluate the return prefix and reply destination ports separately. Test the neighboring address too.'),
  order('cloud',3,'zone-reserve','Inadequate zone redundancy or excess cost',['1.3','1.6','3.3'],
    'Station operations cannot certify peak service after losing either hall within budget.',
    'The number of active workers changed last night.',
    'Calculate how many workers each zone needs when it is the only survivor. Check both failure directions.'),
  order('cloud',4,'region-move','Regional recovery outside objectives',['1.3','3.1','3.3'],
    'The fallback timetable failed the recovery exercise. Account for both families and possible lost changes.',
    'Riverside is now the recovery region.',
    'Treat recovery time and maximum data age separately. Check both record types at cache expiry.'),
  order('operations',2,'snmp-poll','Incorrect outbound monitoring profile',['3.2','1.4','5.5'],
    'The carrier disputes our uplink report. Restore the outbound monitor, file the measured rate and test notifications separately.',
    'The monitoring team imported a profile from another circuit.',
    'Open M → Operations. Compare the poll destination and counter with the direction of traffic. Which speed does the carrier guarantee?'),
  {
    id:management, title:'Management transport lost after a line change', objectives:['3.1','3.5','4.3'],
    complaint:'Dispatch lost secure administration of EDGE-RTR. Restore SSH only on its VTY lines, preserve the approved change across a restart and test a fresh session from dispatch.',
    hint:'Use the local router console. Compare the VTY transport in running and startup configuration. Use the training login under IPAM & docs.',
    inject(eng,rng) {
      eng.s.duty = management;
      const target = net(eng.s.params,pick(rng,['clinic','staff']),1);
      eng.s.managementTarget = target;
      cli(eng)(edge,'enable','configure terminal','line vty 0 4','transport input none','end','write memory');
      return {change:'Remote console maintenance. Approved management address ' + target + '. Use the training login in IPAM & docs.'};
    },
    fix(eng) {
      cli(eng)(edge,'enable','configure terminal','line vty 0 4','transport input ssh','end','write memory');
    },
  },
];

const byId = Object.fromEntries(DUTY_FAULTS.map(f=>[f.id,f]));
const caseFor = eng => byId[eng.s.duty];

// The desk can use its normal instruments without ever loading a campaign
// or its coach. Change fixed addresses to the ones on the current shift.
export function dutyOrder(eng) {
  const entry = caseFor(eng);
  if (!entry?.key) return null;
  const {key,phase,complaint} = entry;
  const {label,orders} = units[key];
  const tests = [...orders[phase].tests];
  if (key === 'plant') {
    if (phase < 3) tests.splice(tests.length - 1,0,link);
    if (phase === 3) tests[0] = { ...tests[0],
      match:e=>e.type === 'command' && e.host === 'DIST-SW-B' && e.poweredPhone };
    if (phase === 4) {
      const ip = eng.s.devices['DOOR-CTRL'].ipcfg.static.addr;
      tests[1] = {where:dispatch,cmd:'ping '+fmtIp(ip),match:e=>e.type==='ping' && e.host===dispatch && e.ok && e.ip===ip};
    }
  }
  if (key === 'badges' && phase === 4) {
    const ip = eng.s.devices['CLINIC-APP'].ipcfg.static.addr;
    tests.push({where:'STAFF-LAPTOP',cmd:'ping '+fmtIp(ip),match:e=>e.type==='ping' && e.host==='STAFF-LAPTOP' && e.ok && e.ip===ip});
  }
  const part = { phase,tests,id:'NIGHT',code:label,title:'Call from dispatch',task:complaint };
  return {wall:{key,label},[key]:part};
}

export function dutyChecks(eng) {
  if (eng.s.duty === management) {
    const target = eng.s.managementTarget;
    return [
      {label:'EDGE-RTR · Read the saved VTY transport', match:e => e.host===edge && e.type==='command' && e.sshSaved},
      {label:'DISPATCH-01 · ssh ' + LAB_LOGIN.user + '@' + target + ' · sign in', match:e =>
        e.type==='ssh' && e.host===dispatch && e.target===edge && e.ip===parseIp(target) && e.stage==='login' && e.ok},
    ];
  }
  const m = dutyOrder(eng);
  if (!m) return [];
  return m[m.wall.key].tests.map(t => ({
    label: t.where === 'WALL' ? m.wall.label + ' · ' + t.title : t.where + ' · ' + (t.cmd || t.title),
    match:t.match,
  }));
}

// The live district already monitors the user-facing services. The margin
// contract and management persistence must hold even if traffic happens to
// be working. One extra check makes each shortfall visible on the HUD.
export function additionalService(eng) {
  if (eng.s.duty === management) {
    const d = eng.s.devices[edge];
    const lines = d.vty?.transport || ['ssh'];
    const saved = d.startup?.some(s => s.trim() === 'transport input ssh');
    const socket = eng.probe({ from:dispatch, dst:parseIp(eng.s.managementTarget), proto:'tcp', sport:50231, dport:22,record:false });
    return {id:'management',label:'Dispatch → SSH only, running and saved',ok:lines.length===1 && lines[0]==='ssh' && saved && socket.kind==='syn-ack'};
  }
  if (eng.s.duty && eng.s.plant?.phase < 3)
    return {id:'optical',label:'Optical handoff · 3 dB in each direction',ok:fiberReport(eng.s.plant.fiber).ok};
}

export function specialistReport(eng,id) {
  if (['management','optical','reserve','cloud','badges','ops'].includes(id)) return caseFor(eng)?.complaint;
}

// Campaign repair notes that also apply to a fresh site. The phone can
// also lack a data path here and the spare AP moves between jacks.
export function dutyAdvice(id) {
  const entry = byId[id];
  if (!entry) return '';
  if (id === 'optic-loss') return 'Cross the pair if necessary. Trace from Rack C, then ask the crew to isolate and clean the 30 m connection. Measure and trace again.';
  if (id === 'handset') return 'Restore both data and automatic power negotiation. Check for 7 W allocated and a live port before placing a call.';
  if (id === 'spare-radio') return 'Match the crew’s uplink MAC to the switch table first. After isolating that port, request collection of ST-19 on the Access desk. Repeat the survey and guest check.';
  if (id === management) return 'Use the local console. Save the approved transport, then use the training login from IPAM & docs for a new session.';
  if (id === 'snmp-poll') return 'On Operations poll UDP 161 using ifHCOutOctets. Set the alarm to 85% of your circuit contract. Apply, poll, calculate the rate from the two readings and test a trap.';
  return units[entry.key].orders[entry.phase].adjust;
}
