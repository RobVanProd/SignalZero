import { serviceMission,deskTest } from './service-wall.js';
import { TIMETABLE,pool,recovery,servicePlan } from '../engine/station-cloud.js';
import { beginCloud,deployCloud } from '../game/station-cloud.js';

const kiosk = 'GUEST-KIOSK',desk = 'DISPATCH-01';
const check = (...args) => deskTest('station-test',...args);
const board = (where,family) => ({where,cmd:'curl -' + family + ' -i ' + TIMETABLE,
  how:'Fetch the departures page over IPv' + family + '. Look for HTTP 200, a serving zone and the two lines.',
  match:e=>e.type==='http' && !e.insecure && e.url===TIMETABLE && e.host===where && e.status===200 &&
    e.board?.region==='PORTAL' && (e.family??4)===family});
const publicBoard = board(kiosk,4), dispatch = board(desk,6);
const live = {label:'The departures board works from the lobby',check:e=>e.s.flowState.cloud.ok};

export const FIRST_TRAIN = [
  {
    title:'AN EMPTY PLATFORM',code:'LOAD BALANCING · READINESS',primer:'F22',objectives:['1.2','1.3','3.2','5.3','5.5'],
    brief:'Central Station is testing the first trains of the morning. The public address answers a health check. The platform displays still have no departures.',
    task:'Connect the public listener to the right backend port and admit only ready workers. Test the entire pool and the lobby display.',
    prompt:'The public health URL returns 200. The departures page returns 503. Which part of the service is still unproven?',
    inspect:[kiosk,'curl -i https://board.example.net/health','Check the front end'],
    observation:'The front end returned HTTP 200. Its monitor queried the application port and data requests went to the monitor port. The live endpoint also admitted a worker that was still starting.',
    problem:'The load balancer could not identify or reach the workers ready to serve departures.',
    why:'A load balancer receives a request on a listener and sends it to an eligible backend. Health checks can use a separate port. A process that is alive may still be loading its data. Readiness checks keep it out of the pool until it can serve.',
    fixTitle:'Choose the right probe',
    walkthrough:'Match the two ports to their functions. Try the liveness path. Compare the number admitted with the number ready, then test every target.',
    adjust:'Probe port 8080 at /ready. Send actual requests to 8443. A full sweep should serve four out of four.',
    tryIt:'Keep the ports correct and compare /live with /ready. One successful page can hide an intermittent failure.',
    real:'Confirm the health endpoint tests enough of the application. Check every target, then make a request from a client network.',
    goals:[{label:'All ready workers serve and warming workers stay out',check:e=>{
      const p=pool(e.s.cloud);
      return p.healthy && p.lanes.every(l=>l.ready===l.picked);
    }},live],
    tests:[check('sweep','Test every target','The probe sends a request through every admitted slot. Compare the total with the ready count.'),publicBoard],
    win:'The platform screens have both lines. The worker still starting receives no passengers yet.',
  },
  {
    title:'THE VENDOR LIST',code:'PRIVATE SUBNET · EGRESS',primer:'F21',objectives:['1.3','2.1','4.3','5.3'],
    brief:'The timetable provider accepts updates from a registered public address. The new workers cannot fetch them. One worker has also acquired its own public mapping.',
    task:'Restore outbound updates through the approved address. Keep the workers private and the front end public.',
    prompt:'A private worker needs to start an outbound connection. Which address does the feed vendor see when the request crosses a NAT gateway?',
    inspect:[kiosk,publicBoard.cmd,'Ask for the timetable'],
    observation:'The feed reported a worker’s own public address. The provider expected the address reserved for the shared translator.',
    problem:'The private route bypassed translation and the translator was bound to an unregistered address.',
    why:'This virtual private cloud has separate route tables for the public and private subnets. A NAT gateway translates outbound sources and tracks return traffic. Here its public subnet also needs an internet gateway. A private worker does not need a direct public mapping.',
    fixTitle:'Trace the outbound source',
    walkthrough:'Follow the worker default route to a translator. Give the translator an internet path and compare the observed source with the vendor record. Remove the individual public mapping.',
    adjust:'Use the internet gateway as the public default and the NAT gateway as the private default. Bind 198.51.100.42. Set the worker mapping to Private.',
    tryIt:'Fix only the two routes. Check what the vendor sees and whether the worker still has a separate public mapping.',
    real:'Read both subnet route tables, the gateway binding and the vendor allowlist. Verify return traffic and the absence of unintended public mappings.',
    goals:[{label:'The provider sees the registered NAT source and workers stay private',check:e=>pool(e.s.cloud).source.ok},live],
    tests:[check('feed','Check vendor log','Confirm the public source the feed sees and the worker’s mapping.'),publicBoard],
    win:'Timetable updates arrive at the private workers from the public feed.',
  },
  {
    title:'ACROSS THE PEER',code:'PEERING · RETURN PATH',primer:'F23',objectives:['1.3','1.7','2.1','4.3','5.3'],
    brief:'Station codes moved to a private catalog in another virtual network. The public page still answers. The applications cannot complete the catalog lookup.',
    task:'Route both worker subnets to the private catalog. Give replies a route and the correct destination ports without adding the next subnet.',
    prompt:'The worker sends from TCP 52000 to the catalog on 443. Which destination port will the return packet carry?',
    inspect:[desk,dispatch.cmd,'Try departures over the other IP family'],
    observation:'The catalog had a return for East alone. Its stateless outbound rule allowed destination port 443. The reply needed to reach a temporary client port instead.',
    problem:'An incorrect next hop, a short return prefix and a one-way filter broke the private lookup.',
    why:'Peering connects these two private networks. Each side needs a matching route. A stateless filter examines each direction separately. On the reply, the server port is the source and the client port is the destination. Group adjacent /24s only on an aligned /23 boundary.',
    fixTitle:'Trace both directions',
    walkthrough:'Choose the direct private path. Find the smallest prefix covering East and West. Trace the reply to the clients’ temporary ports, then test an adjacent subnet.',
    adjust:'Use Peering link, 10.62.16.0/23 and reply destination ports 49152–65535. The adjacent 10.62.18.0/24 must stay outside the grant.',
    tryIt:'Restore East first. Check West and the adjacent subnet before extending the prefix. A broader route can make the request work while violating the agreement.',
    real:'Check both route tables against the authorized prefixes. Use a controlled request and reply to inspect stateless filters.',
    goals:[{label:'East and West have a return path and the next subnet does not',check:e=>pool(e.s.cloud).peer.ok},live],
    tests:[check('catalog','Test three subnets','Verify both authorized replies and the adjacent exclusion.'),dispatch],
    win:'Both halls have the destination list. The neighboring subnet stayed outside the agreement.',
  },
  {
    title:'A HALL GOES DARK',code:'AVAILABILITY ZONES · CAPACITY',primer:'F99',objectives:['1.3','1.6','3.3','5.4'],
    brief:'The normal departures page works. Facilities needs to transfer one hall at a time to emergency power. The first rush will continue through the work.',
    task:'Serve 250 requests per second after losing either zone. Use at most seven workers. Rehearse both cuts and check the live page.',
    prompt:'Six workers can serve 540 requests per second together. Can that number alone guarantee 250 after either zone fails?',
    inspect:[kiosk,publicBoard.cmd,'Check the page before a cut'],
    observation:'Five workers shared East. Losing East left only one in West, enough for 90 requests per second. The normal page hid the shortage.',
    problem:'The healthy total concealed uneven placement across independent failure domains.',
    why:'An availability zone groups resources that can fail together. For a one-zone outage, size the surviving zone for the entire required load. Divide peak requests by capacity per worker and round up. Rehearse each direction separately.',
    fixTitle:'Redistribute the workers',
    walkthrough:'Divide peak demand by the rate of one worker. Each hall must meet demand alone. Keep the combined count inside the budget, then rehearse the loss of each side.',
    adjust:'Place at least three workers in each zone and at most seven in total. Three per zone leaves 270 requests per second after either cut.',
    tryIt:'Cut the larger pool first. Read the survivor count and capacity. Rebalance and rehearse both cuts on the copies.',
    real:'Use approved load tests and planned failovers. Include the dependencies the same failure could remove.',
    goals:[{label:'Either surviving zone carries the peak within budget',check:e=>servicePlan(e.s.cloud).ok},live],
    tests:[check('east','Lose East','Check how much West can serve and confirm an actual request.'),
      check('west','Lose West','Repeat in the other direction. The live district remains untouched.'),publicBoard],
    win:'Both halls carried the rush alone. Central Station is ready for the transfer.',
  },
  {
    title:'THE FIRST TRAIN',code:'REGIONAL RECOVERY · DNS',primer:'F38',objectives:['1.3','1.8','3.3','3.4','5.5'],
    brief:'Before relief arrives, the city wants a regional recovery rehearsal. The backup has a copy of the timetable. The first train will leave whether the board catches up or not.',
    task:'Restore IPv4 and IPv6 within 120 seconds with at most five minutes of lost updates. Rehearse a region loss and verify both live clients afterward.',
    prompt:'The provider moved the A record to Riverside. Which record could still send an IPv6 client to the old region?',
    inspect:[desk,'nslookup board.example.net','Check the board name before the drill'],
    observation:'The plan allowed 15 minutes between copies. A cold promotion and cached answers exceeded the deadline. Only the A record moved, leaving the AAAA answer at Central.',
    problem:'Standby readiness, replication frequency, DNS coverage and cache lifetime all mattered to the recovery promise.',
    why:'The recovery time objective (RTO) limits downtime. The recovery point objective (RPO) limits lost data. Here detection and promotion happen before the DNS change. An old answer fetched just before the change lasts another full TTL. Lower the TTL in advance and allow the previous TTL to expire.',
    fixTitle:'Set two recovery targets',
    walkthrough:'Choose a copy interval within the loss target. Add detection, promotion and one cache lifetime. Move both address records. Rehearse and read the before, cached and refreshed responses.',
    adjust:'One plan uses Warm, copies every five minutes, A + AAAA and a 30 s prepared TTL. Thirty seconds to detect, 45 to promote and 30 for cache expiry give 105 seconds.',
    tryIt:'Move only the A record first. Compare the two clients after cache expiry. Keep the rehearsal on a copy.',
    real:'Test the recovered data as well as application availability. Include stale caches, replication lag and detection time. Verify clients on both address families.',
    goals:[{label:'Both record types move within the time and data targets',check:e=>recovery(e.s.cloud.config).ok},live],
    tests:[check('region','Lose Central','Compare both clients before the DNS move, just before cache expiry and after refresh.'),publicBoard,dispatch],
    win:'Both boards show the first train. Dispatch has the recovery record. Morning shift is coming up the stairs.',
  },
].map((t,phase)=>({...t,phase,id:'M'+(56+phase)}));

export function repairCloud(eng) {
  const plans = [
    {probe:8080,path:'/ready',target:8443},
    {publicRoute:'Internet gateway',privateRoute:'NAT gateway',address:'198.51.100.42',mapWorker:'Private'},
    {peer:'Peering link',grant:'10.62.16.0/23',reply:'49152–65535'},
    {east:3,west:3},
    {standby:'Warm',interval:5,records:'A + AAAA',ttl:30},
  ];
  return deployCloud(eng,plans[eng.s.cloud.phase]);
}
export const cloudMission = serviceMission('cloud','Cloud',10,beginCloud,repairCloud);
