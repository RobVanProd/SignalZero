import { batteryReport, fiberReport } from '../../engine/plant.js';
import { clockReport, pollReport } from '../../engine/operations.js';
import { ROTA, ROUNDS } from '../../engine/badges.js';
import { pool } from '../../engine/station-cloud.js';
import { plantTest, handsetReady } from '../../game/plant.js';
import { opsTest } from '../../game/operations.js';
import { accessTest, permission } from '../../game/badges.js';
import { cloudTest, boardRequest } from '../../game/station-cloud.js';
import { audioTest } from '../../game/platform-voices.js';
import { marketTest } from '../../game/market.js';
import { counterLink,leaseReport,policy } from '../../engine/market.js';
import { delivery, LINK } from '../../engine/platform-voices.js';
import { point, probe, gate, b6, records, phone, guest, tcp, dns } from './probes.js';
import { result, ping, DESK, STAFF, WARD } from '../relief/tools.js';

// The same measurements as the service wall. These tests can emit game
// events so workingExample only ever calls them on disposable engines.
function instrument(section, run) {
  return (name,test,why) => point(name,'Service wall  /  '+section,why,e=>{
    const r=run(e,test);
    return result(r.ok,r.value);
  });
}
const plant = instrument('Plant',plantTest);
const ops = instrument('Operations',opsTest);
const access = instrument('Access',accessTest);
const cloud = instrument('Cloud',cloudTest);
const audio = instrument('Audio',audioTest);
const market = instrument('Market',marketTest);
const opening = point('Hear the opening call','Audio  /  Receiver taps',
  'This sample plays the current program with all six listeners present and no competing transfer or source failure.', e=>{
    const r=delivery(e.s.announcements);
    return result(r.ok,r.total+' / 6 clear · captions '+(r.captions?'live':'missing'));
  });
const light = point('Match the optical path','Fiber shelf  /  Receiver',
  'Each receiver needs the right medium, distance and wavelength. With no usable light, look at the optical path before making any IP changes.',e=>{
    const r=fiberReport(e.s.plant.fiber);
    return result(r.up,r.up?'Carrier up':r.outward.issue || r.inward.issue || 'Carrier down');
  });
const meter = plant('Leave a reserve at both ends','meter',
  'Subtract receiver sensitivity from received power in dBm to get the spare margin in dB. This job calls for at least 3 dB in each direction.');
const time = point('Synchronize the router clock','EDGE-RTR  /  NTP',
  'NTP gives devices a shared reference. An offset makes events that happened together appear to be far apart. Check the approved source as well as the time.',e=>{
    const r=clockReport(e);
    return result(r.ok,(r.synced?'In sync':'Unsynchronized')+' · offset '+r.offset+' s');
  });
const role = (label,client,path,status,why) => point(label,client+'  /  HTTPS '+path,why,e=>{
  const r=permission(e,client,path);
  return result(r.status===status,r.status?'HTTP '+r.status:r.error || 'No response');
});
const rota = role('Open the duty rota',STAFF,ROTA,200,
  'The reception role permits the duty list. Getting that page requires a trusted service, a valid identity and permission for this particular resource.');
const board = point('Read the public board','GUEST-KIOSK  /  HTTPS',
  'This is one visitor’s view through the public listener. A single page can succeed even if another worker or an entire zone would fail.',e=>{
    const r=boardRequest(e);
    return result(r.ok,r.status?'HTTP '+r.status:r.error || 'No response');
  });
const distribution = point('Cover peak demand','Cloud  /  Live pool',
  'Add the capacity of ready workers serving real traffic. A process that is running may still be waiting for its timetable or for a route back.',e=>{
    const r=pool(e.s.cloud);
    return result(r.healthy,r.capacity+' / '+r.peak+' requests per second');
  });

export const WALL = {
  M41:[gate,light,meter],
  M42:[plant('Keep each connection within budget','trace',
    'An optical trace locates sudden loss by distance. Each connector here should lose at most 0.5 dB. A larger step calls for a closer inspection at that point.'),
    gate,meter],
  M43:[phone,records(),light],
  M44:[b6,point('Power the desk phone','DIST-SW-B  /  Gi0/6',
    'A switch can carry Ethernet data and supply power over the same cable. This phone needs a 7 W allocation and a data link before it can make a call.',
    e=>result(handsetReady(e),'7 W · link up','Power or link missing')),phone],
  M45:[probe(ping('Reach the door on mains',DESK,'10.42.40.70'),DESK+'  /  ping 10.42.40.70',
    'Start with the live controller. This reply establishes what the protected circuit must preserve during an outage.'),
    point('Handle the startup surge','Power shelf  /  Protected outlets',
      'A battery unit has both a real power limit and an apparent power limit. Check startup against 200 W and 300 VA before calculating runtime.',e=>{
        const r=batteryReport(e,e.s.plant.outlets);
        return result(r.supported,r.peakW+' W · '+r.peakVA+' VA');
      }),plant('Keep services for thirty minutes','mains',
      'Remove mains power on a copy. Test the controller, phone and cameras as well as estimated runtime. An unprotected device saves watts by going dark.')],
  M46:[gate,time,ops('Compare a fresh marker','marker',
    'A new event has a sender timestamp and a collection time. Compare the two in UTC. Fixing a clock leaves old log entries unchanged.')],
  M47:[ops('Deliver just the requested markers','series',
    'Lower syslog numbers are more urgent. The collector should receive warning 4 and notice 5. Information 6 stays local.'),time,
    point('Apply the approved severity limit','EDGE-RTR  /  logging trap',
      'The threshold includes its own number and all lower numbers. A correct limit is useful only when the destination is also reachable.',e=>{
        const n=e.s.devices['EDGE-RTR'].ops.level;
        return result(n===5,'Levels 0–'+n);
      })],
  M48:[ops('Read the outbound octets','poll',
    'The manager asks the agent on UDP 161. A fast link can wrap a 32-bit counter between samples. Collect two 64-bit readings a minute apart.'),
    ops('Receive an unsolicited notification','trap',
    'A notification takes a different path, from the agent to the receiver on UDP 162. It can work even when polling fails.'),
    point('Alert at 85% of the circuit','Operations  /  Alert policy',
      'Use the purchased capacity for the threshold. Ethernet port speed can exceed the rate the provider agreed to carry.',e=>{
        const threshold=e.s.ops.threshold;
        return result(threshold===pollReport(e).threshold,threshold+' Mb/s');
      })],
  M49:[phone,b6,ops('Complete the copy within budget','copy',
    'Throttle only the archive. Leave 90 Mb/s for calls, protect the other transfers and check that 30 GB can finish in 480 seconds.')],
  M50:[time,records(),ops('Recover monitoring after a restart','rehearse',
    'Compare the live configuration with the one loaded at boot. A one-time repair disappears on restart if the saved copy is still wrong.')],
  M51:[tcp,rota,access('Find the accounting receipt','audit',
    'A successful login and a record of the decision are separate exchanges. The accounting server needs to receive a receipt on UDP 1813.')],
  M52:[rota,role('Let the ward read rounds',WARD,ROUNDS,200,
    'The ward needs to read rounds. Test the protected page with its own identity, even if the public health page works.'),
    role('Keep reception out of rounds',STAFF,ROUNDS,403,
    'The same page must return 403 to reception. The gateway recognized the identity and refused that action. A timeout would leave the decision unknown.')],
  M53:[access('Retire the missing kit','revoke',
    'Close existing sessions and revoke future use of the lost badge. A legitimate replacement must still be able to meet the factor policy.'),tcp,rota],
  M54:[guest,access('Find one approved transmitter','survey',
    'A network name can appear on several radios. Match the hardware to the approved list, then check whether the unauthorized jack can still carry traffic.'),rota],
  M55:[dns,tcp,access('Verify the service identity','chain',
    'A listening socket cannot vouch for a server. Check name coverage, issuer and validity dates before trusting the response.')],
  M56:[guest,cloud('Serve through every admitted worker','sweep',
    'A health probe decides which targets may receive requests. A warming worker can be alive before it has enough data to serve the board.'),board],
  M57:[cloud('Check the public source at the feed','feed',
    'An outbound translator should present the registered public address and leave the workers private. The visitor entrance is a separate path.'),guest,board],
  M58:[guest,board,cloud('Reach the catalog from both zones','catalog',
    'Each permitted worker subnet needs a route to the catalog and a return path. Include the adjacent network as a negative test for an overbroad rule.')],
  M59:[distribution,cloud('Lose the East zone','east',
    'Take East out of service. Compare throughput in West alone with 250 requests per second and check that a real page still opens.'),
    cloud('Lose the West zone','west',
    'Repeat in the other direction. Two zones sharing a healthy total can have very different reserves.')],
  M60:[board,point('Limit the data at risk','Cloud  /  Replication',
    'The recovery point objective limits how many minutes of updates may be lost. Compare the replication interval with the five-minute allowance.',e=>{
      const n=e.s.cloud.config.interval;
      return result(n<=5,n+' min between copies');
    }),cloud('Recover both address families','region',
    'Detection, standby startup and the lifetime of a cached answer all spend the 120-second recovery budget. Test both A and AAAA clients after expiry.')],
  M61:[board,point('Count source copies','Audio  /  Encoder',
    'Add every copy on the sender trunk and the 1 Mb/s caption feed. A single speaker test can miss overload when all six are listening.', e=>{
      const r=delivery(e.s.announcements);
      return result(r.full,r.copies+' audio · '+r.demand+' / '+LINK+' Mb/s');
    }),audio('Listen across both halls','speakers',
    'An IPv4 group identifies listeners. The UDP port tells a decoder which application should receive those frames. Check both when the switch passes traffic but playback fails.')],
  M62:[point('Listen in East','Audio  /  East switch',
    'These speakers use the same source but branch before the West trunk. Three complete calls here establish a working control.',e=>{
      const n=delivery(e.s.announcements).east;
      return result(n===3,n+' / 3 clear');
    }),audio('Trace tagged frames to West','tags',
    'Compare the tags that reach the other end of the trunk. Audio and captions are separate. A workshop frame should stay behind.'),
    audio('Check every access port','speakers',
    'Once the trunk carries audio, compare each decoder with its neighbor to find a local access VLAN issue.')],
  M63:[opening,audio('Keep memberships current','age',
    'A fresh membership lasts 90 seconds here. Take a later sample and count unwanted copies even if the expected listeners still receive traffic.'),
    audio('Keep West after one leave','leave',
    'A leave at one speaker travels up a shared link. Test the remaining five listeners before another general query can mask a fault.')],
  M64:[opening,audio('Time the live classes','rush',
    'A late packet can miss playback even when it eventually arrives. The counter checks each 10 ms window for voice and captions.'),
    audio('Finish the backup','archive',
    'A quiet queue can also mean the source was held back. Compare delivered packets with the 600 that entered the transfer.')],
  M65:[opening,audio('Ignore a missing heartbeat','gap',
    'A missed monitor packet can leave the program intact. Check the sender count even if a second stream misses its listeners.'),
    audio('Receive the standby program','cut',
    'Add detection and startup time, then check sound and captions at the receivers. A running encoder can still use the wrong destination.')],
  M66:[board,market('Count usable client slots','size',
    'The router needs its own usable address. Subtract the network and broadcast addresses too, then compare each LAN with its client count.'),
    market('Compare against the whole register','register',
    'Individually valid ranges can overlap each other or a reserved block. Allocate the entire population and check the existing claims.')],
  M67:[point('Check the link light','Market  /  Outlet',
    'Carrier tells you that the cable has a live peer. Check which peer it is and what network it presents to the till.',e=>{
      const r=counterLink(e.s.market.config);
      return result(r.link,r.port.id+' · carrier '+(r.link?'up':'down'));
    }),market('Find the till router','local',
    'Read the switch identity and the access VLAN, then check the reply from the router assigned to the tills.'),
    market('Read the sample order','basket',
    'A TCP listener can work while a different application resource answers. Verify the basket and the number of items.')],
  M68:[point('Account for every lead','Market  /  Port inventory',
    'A working printer shares the packing outlet. Keep it connected while preventing that branch from supplying leases.',e=>{
      const r=leaseReport(e.s.market.config);
      return result(r.links,'All three connected','A lead is down');
    }),market('Check the offer sources','sources',
    'A fast offer does not establish authority. Match the server identifier and the reservation owner to the approved inventory.'),
    market('Read the existing leases','renewals',
    'The switch controls new exchanges. The devices keep earlier addresses until the operator requests a fresh assignment.')],
  M69:[point('Reach both shared services','Market  /  Routed checks',
    'A reply from the two permitted destinations establishes availability. You still need evidence from an unrelated tenant.',e=>{
      const n=policy(e.s.market.config).reached;
      return result(n===2,n+' / 2 reachable');
    }),market('Test the local pairs','neighbors',
    'An Ethernet frame between neighbors stays on the switch. Check every pair in both directions before trusting local separation.'),
    market('Inspect the entire grant','routed',
    'A broad permit can include extra tenants. Inspect the edges of every prefix as well as the two working service addresses.')],
  M70:[point('Protect the first market','Market  /  Forecourt',
    'The new annex uses a separate range. Check that the existing stalls still have both shared services and isolated access ports.',e=>{
      const r=policy(e.s.market.config);
      return result(r.ok,'Stalls isolated · services live','Review the existing agreement');
    }),market('Run the opening batch','normal',
    'Issue a new lease to each device and count receipts during the opening interval. Test neighboring booths as well.'),
    market('Remove the Canal duct','duct',
    'Remove all circuits sharing the failure. Repeat the batch with fresh leases so the old addresses cannot mask a missing relay.')],
};
