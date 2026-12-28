import { scenario,test,result,device,flow,ios,ping,http,socket,CORE,EDGE,STAFF,DESK } from './tools.js';
import { fiberReport } from '../../engine/plant.js';
import { changePlant,powerDrill,handsetReady } from '../../game/plant.js';
import { clockReport,logReport,pollReport,traffic,POLL } from '../../engine/operations.js';
import { configureOps,startupDrill } from '../../game/operations.js';
import { badgeChecks,ROTA,PUBLISH } from '../../engine/badges.js';
import { configureBadges,permission } from '../../game/badges.js';
import { pool,NAT_SOURCE } from '../../engine/station-cloud.js';
import { deployCloud,cloudTest,regionCut,boardRequest } from '../../game/station-cloud.js';
import { deployAudio } from '../../game/platform-voices.js';
import { deployMarket } from '../../game/market.js';
import { marketChecks } from '../../engine/market-checks.js';
import { delivery, measurements, rush } from '../../engine/platform-voices.js';

const fiber = (name,f) => test(name,e=>f(fiberReport(e.s.plant.fiber)));
const light = fiber('Optical link',r=>result(r.up,'Link up',r.inward.issue || r.outward.issue));
const logs = test('Approved live logging',e=>result(logReport(e).ok,'Levels 0–5','Policy mismatch'));
const entry = (level) => test('Level '+level+' at collector',e=>{
  const id='Receipt check '+level;
  e.syslog(device(e,EDGE),'%SYS-'+level+'-TEST',id);
  const last=device(e,CORE).journal.at(-1);
  return result(last?.unit==='rsyslog' && last.msg.endsWith(id),'Received','Absent');
});
const ops = cfg => e=>configureOps(e,{...e.s.ops,...cfg});
const access = cfg => e=>configureBadges(e,{...e.s.badges.config,...cfg});
const rota = http('Staff rota',STAFF,'https://clinic.ops.example'+ROTA);
const cloud = cfg => e=>deployCloud(e,{...e.s.cloud.config,...cfg});
const audio = cfg => e=>deployAudio(e,cfg);
const market = cfg => e=>deployMarket(e,cfg);
const inspect = (name,key)=>test(name,e=>{
  const r=marketChecks(e)[key];
  return result(r.ok,r.value);
});
const sample = (name,key)=>test(name,e=>{
  const r=measurements(e.s.announcements)[key];
  return result(r.ok,r.value);
});
const platform = test('One lobby request',e=>{
  const r=boardRequest(e);
  return result(r.ok,r.status ? 'HTTP '+r.status : 'No answer');
});
const duringCut = i=>test(i?'Dispatch over IPv6':'Lobby over IPv4',e=>{
  const r=regionCut(e).after[i];
  return result(r.ok,'Riverside · HTTP 200',r.status?'HTTP '+r.status:'No answer');
});

export const WALL_TESTS = {
  M41:scenario('Fit matching SX optics at both ends. Keep the 2.5 km single-mode span.',
    e=>{changePlant(e,'carrier','SX');changePlant(e,'rack','SX');},
    light,flow('Local dispatch records','clinic'),
    'The two modules agree with each other. Their multimode specification and reach do not match this strand. Dispatch reaches local records without the WAN.'),

  M42:scenario('Leave a high-loss connector in the duplex path. Compare the carrier light with the reserve for aging and repairs.',
    e=>{ const p=e.s.plant; p.fiber.soiled=true; p.carrierUp=fiberReport(p.fiber).up; },
    light,fiber('At least 3 dB spare',r=>{
      const spare=Math.min(r.inward.margin,r.outward.margin);
      return result(r.ok,spare.toFixed(1)+' dB spare');
    }),
    'A receiver above sensitivity can establish link with too little headroom. Subtract its sensitivity from the received power to check the spare margin.'),

  M43:scenario('Fit a BX10-U at each end of the single strand. Check the two optical directions.',
    e=>{changePlant(e,'rack','U');changePlant(e,'carrier','U');},
    fiber('Rack → carrier',r=>result(r.outward.up,'Received',r.outward.issue)),
    fiber('Carrier → rack',r=>result(r.inward.up,'Received',r.inward.issue)),
    'Both U modules send at 1310 nm and listen at 1490 nm. The D module reverses those wavelengths so that each receiver can see the far transmitter.'),

  M44:scenario('Turn off inline power on Gi0/6 of DIST-SW-B. Keep the port enabled for data.',
    ios('DIST-SW-B','interface g0/6','power inline never'),
    test('Phone powered and linked',e=>result(handsetReady(e),'7 W and carrier','No powered link')),
    flow('Ward workstation','nurse'),
    'The phone gets its power from that switch port. A separately powered PC on another port can keep working through the same switch.'),

  M45:scenario('Move the door controller from battery to mains only. Test before and during a mains interruption.',
    e=>changePlant(e,'doors'),
    ping('Door on mains',DESK,'10.42.40.70'),
    test('Door on emergency power',e=>result(powerDrill(e).access,'Echo reply','No echo reply')),
    'The live ping never exercised the battery outlet. The controller and every device forwarding its traffic must have a power source during the transfer.'),

  M46:scenario('Stop the time service on CORE-SRV. Leave the log receiver running.',
    e=>{device(e,CORE).services.chrony.active=false;},
    test('Router time source',e=>result(clockReport(e).synced,'In sync','Source lost')),entry(5),
    'UDP 123 and UDP 514 serve different purposes. The collector can receive a message with a bad source time. In this exercise the clock shows its offset as soon as sync is lost.'),

  M47:scenario('Set the edge’s remote syslog threshold to errors, severity 3. Send one error and one notification.',
    ios(EDGE,'logging trap errors'),entry(3),entry(5),
    'The threshold includes severity 3 and numerically smaller values. A level 5 notification can stay in the local buffer without reaching the remote log.'),

  M48:scenario('Use the 32-bit outbound octet counter with the same 60-second interval. The true rate is 800 Mb/s.',
    ops({counter:'ifOutOctets'}),
    test('Poll reaches the agent',e=>result(pollReport(e).answered,'Reply','No reply')),
    test('Recover 800 Mb/s from two samples',e=>{
      const {samples}=pollReport(e);
      if (!samples) return result(false,'No readings');
      const [a,b]=samples;
      const delta=b<a ? b-a+2**32 : b-a;
      const rate=Math.round(delta*8/POLL/1e6);
      return result(rate===800,rate+' Mb/s inferred');
    }),
    'Six billion octets arrive per minute. That exceeds the whole 32-bit counter range. Even correcting a visible wrap cannot tell you how many wraps went unseen. Use the high-capacity counter.'),

  M49:scenario('Limit flow K to 400 Mb/s. The 30 GB copy has eight minutes. Keep 90 Mb/s free for the voice service.',
    ops({shaper:'K',ceiling:400}),
    test('Copy within 480 s',e=>{const t=traffic(e.s.ops);return result(t.seconds<=480,t.seconds+' s');}),
    test('At least 90 Mb/s spare',e=>{const t=traffic(e.s.ops);return result(t.spare>=90,t.spare+' Mb/s spare');}),
    'Thirty decimal GB is 240 gigabits. At 400 Mb/s the transfer takes 600 seconds. Extra spare capacity can come at the expense of a delivery deadline.'),

  M50:scenario('Change the running log threshold to debugging. Do not save it. Compare the live and booted log policies.',
    ios(EDGE,'logging trap debugging'),logs,
    test('Approved logging after restart',e=>result(startupDrill(e).logs,'Levels 0–5','Policy mismatch')),
    'The unsaved change alters the live threshold. The rehearsal loads the previously saved one. A good saved policy does not certify today’s running configuration.'),

  M51:scenario('Send RADIUS accounting to port 1812. Keep authentication on the correct port.',
    access({acct:1812}),rota,
    test('Accounting receipt',e=>result(permission(e,STAFF,ROTA).logged,'Recorded','Missing')),
    'The gateway authenticates on 1812. Accounting uses 1813. In this lab the application can accept a request without a matching audit receipt.'),

  M52:scenario('Give reception the ward lead role. Check both a permitted read and a required refusal.',
    access({staff:'lead'}),rota,
    http('Publishing refused · expected 403',STAFF,'https://clinic.ops.example'+PUBLISH,4,403),
    'A more powerful role still opens the rota. That positive check cannot show excess rights. The publish check should be refused for reception.'),

  M53:scenario('Close the missing kit’s session but leave its badge valid. Keep the replacement available.',
    access({revoked:'none',closed:'previous'}),
    test('Missing kit fully retired',e=>result(badgeChecks(e).lost,'Retired','Badge still valid')),rota,
    'Closing an old session removes one grant. Revocation prevents a later sign-in with the missing badge. Check both separately from the replacement.'),

  M54:scenario('Re-enable Gi0/11 after facilities has collected the extra radio. Inspect the air and the empty jack.',
    ios('ACCESS-SW','interface g0/11','no shutdown'),
    test('Spare off the air',e=>result(badgeChecks(e).air,'Silent','Still broadcasting')),
    test('Spare jack disabled',e=>result(badgeChecks(e).isolated,'Disabled','Enabled')),
    'An unplugged port can read down while still accepting the next device. The survey tells you what is transmitting. Administrative state tells you what can reconnect.'),

  M55:scenario('Use the bundle with the correct name and an expired validity period. Keep the server listening.',
    access({bundle:'B'}),rota,socket('TCP 443 connection',STAFF,'10.42.10.20'),
    'The TCP handshake comes first. An expired certificate can stop the client during service identity checks before any HTTP request is sent.'),

  M56:scenario('Change the worker probe to /live as a fifth worker starts. Keep both ports correct.',
    cloud({path:'/live'}),platform,test('Every admitted target serves',e=>{
      const r=cloudTest(e,'sweep');
      return result(r.ok,r.value);
    }),
    'A single lobby request takes one slot. A worker that is alive can attract requests before it loads the data. The sweep includes that worker.'),

  M57:scenario('Add a public mapping to a worker but leave its outbound NAT route unchanged.',
    cloud({mapWorker:'Public'}),
    test('Vendor sees the registered address',e=>{const r=pool(e.s.cloud).source;return result(r.source===NAT_SOURCE,r.source || 'No request');}),
    test('Worker has no public mapping',e=>result(pool(e.s.cloud).source.privateOnly,'Private','Public mapping')),
    'The outbound log shows the translated source. It cannot show every other address assigned to the worker. Check the mapping list separately.'),

  M58:scenario('Summarize the two /24 return routes with 10.62.16.0/22. Keep the reply filter unchanged.',
    cloud({grant:'10.62.16.0/22'}),
    test('Adjacent subnet excluded',e=>result(!pool(e.s.cloud).peer.adjacent.route,'No route','Included')),
    test('East and West get replies',e=>{const p=pool(e.s.cloud).peer;return result(p.east.ok && p.west.ok,'Both replied','Incomplete');}),
    'A /22 covers third octets 16 through 19. The intended 16 and 17 are consecutive, aligned /24s that fit a /23. A successful test inside the grant misses the extra reach.'),

  M59:scenario('Keep two 90-request workers in each zone. Test 250 requests per second normally and after losing East.',
    cloud({east:2,west:2}),
    test('Both zones together',e=>{const r=pool(e.s.cloud);return result(r.healthy,r.capacity+' requests/s');}),
    test('West carries the rush alone',e=>{const r=cloudTest(e,'east');return result(r.ok,r.capacity+' requests/s');}),
    'Four workers can handle 360 requests per second together. Losing one zone leaves only 180. Each independent survivor needs the full peak capacity.'),

  M60:scenario('In the regional rehearsal, move only the A record. Test after each old DNS answer has expired.',
    cloud({records:'A'}),duringCut(0),duringCut(1),
    'The A record carries the IPv4 address. The unchanged AAAA record still gives the IPv6 client the old region, even on a fresh lookup. Both checks matter at the first train.'),
  M61:scenario('Send the call by local broadcast. Each decoder accepts broadcast audio on this port.',
    audio({mode:'Broadcast'}),sample('All six speakers','speakers'),sample('Ticket desks quiet','taps'),
    'The same single stream fits the trunk. The switch copies the broadcast to every port in the VLAN, including both desks that never subscribed.'),

  M62:scenario('Allow the workshop tag on the West trunk as well. Leave every access port in place.',
    audio({westTags:'12,42,99'}),sample('Workshop isolated on the trunk','tags'),sample('Speakers and captions','speakers'),
    'The speakers are still on the right access VLAN. An unintended tag can cross the trunk even when no passenger device uses it.'),

  M63:scenario('Turn off the querier. Sample the program immediately and again at 95 seconds, with nobody leaving.',
    audio({querier:'Off'}),sample('Startup reports','speakers'),sample('Listeners at 95 seconds','age'),
    'Fresh reports still populate the switch at startup. Without a querier, those entries expire after 90 seconds. This plant drops unknown groups.'),

  M64:scenario('Give only audio priority. Keep the archive shaper at the rate you selected.',
    audio({priority:'Audio first'}),
    test('Captions on time',e=>{const r=rush(e.s.announcements);return result(r.text,r.captions.late+' late');}),
    test('Voice on time',e=>{const r=rush(e.s.announcements);return result(r.sound,r.voice.late+' late');}),
    'The scheduler sends audio first, but captions wait behind arriving archive traffic. Late packets are counted even if they arrive intact.'),

  M65:scenario('The reserve loses VLAN 12. Stop the main encoder and observe the backup in both halls.',
    audio({spareTags:'42'}),
    test('Six speakers',e=>{const r=delivery(e.s.announcements,{reserve:true});return result(r.total===6,r.total+' / 6 clear');}),
    test('Captions across the same link',e=>result(delivery(e.s.announcements,{reserve:true}).captions,'Visible','Missing')),
    'The spare still reaches the audio group over VLAN 42. Its caption traffic cannot cross the reserve trunk without VLAN 12.'),

  M66:scenario('Move the chillers to 10.81.12.240/28 with router 10.81.12.241. Keep the other assignments.',
    market({coldNet:'10.81.12.240/28',coldGw:'10.81.12.241'}),
    inspect('Enough room in each LAN','size'),inspect('Register clear','register'),
    'The new block has enough usable addresses. The signal crew already owns that space, so the full installation cannot use it.'),

  M67:scenario('Change the till request to /health. Leave the patch and service port alone.',
    market({path:'/health'}),inspect('Basket F17 received','basket'),inspect('Till gateway reachable','local'),
    'The same network delivers the health page. Only the basket resource carries the order receipt.'),

  M68:scenario('Admit server replies on the packing table again. Leave the current client leases in place.',
    market({u2:'Server'}),inspect('Installed leases match','renewals'),inspect('Next discovery protected','sources'),
    'Both devices retain their assigned addresses. The next time the scale starts from a fresh discovery, it would again accept the faster offer from the packing table.'),

  M69:scenario('Leave the protected local ports alone. Expand the routed grant to 10.81.0.0/24.',
    market({ruleA:'10.81.0.0/24',ruleB:''}),inspect('Only two destinations','routed'),inspect('Stalls separated','neighbors'),
    'The grant now includes other routed destinations. The private access ports still block direct frames between stalls.'),

  M70:scenario('Use standby B with its matching relay R8. Rehearse opening day and a Canal duct cut.',
    market({reserve:'B',relay:'R8'}),inspect('Normal opening','normal'),inspect('Opening during the cut','duct'),
    'B has enough capacity, but it shares the Canal duct with A. Both disappear when the crew lifts that duct.'),
};
