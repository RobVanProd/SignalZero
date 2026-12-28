import {serviceMission,deskTest} from './service-wall.js';
import {marketUrl,PATHS} from '../engine/market.js';
import {marketChecks} from '../engine/market-checks.js';
import {beginMarket,repairMarket} from '../game/market.js';

const check=(...args)=>deskTest('market-test',...args);
const bulletins=[
  ['clients',143,'Look for all 143 clients in the register.'],
  ['items',2,'Read the two items on sample basket F17 from dispatch.'],
  ['devices',2,'Check that both devices at the weighing desk are ready.'],
  ['reachable',2,'Confirm that both shared services still answer.'],
  ['receipts',29,'Read the number of receipts returned in the normal opening interval.'],
].map(([field,count,how],phase)=>{
  const where=phase%2?'DISPATCH-01':'GUEST-KIOSK',family=phase%2?6:4,url=marketUrl(phase);
  return {where,cmd:'curl -'+family+' -i '+url,how,
    match:e=>e.type==='http' && e.host===where && !e.insecure && e.url===url &&
      (e.family??4)===family && e.status===200 && e.bulletin && e.market?.phase===phase &&
      e.market.path===PATHS[phase] && e.market[field]===count};
});
const posted={label:'The market page answers over HTTPS',check:e=>e.s.flowState.market.posted};
const local=label=>({label,check:e=>Object.values(marketChecks(e)).every(r=>r.ok)});

export const MORNING_MARKET=[
  {
    title:'ROOM FOR EVERY STALL',code:'VLSM · ADDRESS REGISTER',primer:'F06',objectives:['1.7','3.1','5.3'],
    brief:'The train doors open. Outside Central Station, the market manager unrolls an empty pitch plan. The stallholders need addresses before they can unpack. A signal crew already has a corner of the block.',
    task:'Build three LANs inside 10.81.12.0/24. Use the smallest block for each group, include one router per LAN and protect the existing signal equipment.',
    prompt:'A stall needs its own address. For 90 stalls and a router, can a /26 hold the whole group?',
    inspectTitle:'Read the opening register',
    observation:'The register is online but has no clients. The signal crew already holds a separate range.',
    problem:'One allocation must serve groups of different sizes. A plan that fits one group can still overlap a neighbor or consume the signal crew’s space.',
    why:'Variable-length subnet masks (VLSM) let each LAN use a prefix that fits its demand. Reserve the network and broadcast addresses, then one usable address for the router. Align the network to its block size and compare both ends with existing allocations.',
    fixTitle:'Lay out the forecourt',
    walkthrough:'Start with the largest group. Add three to the client count for network, broadcast and router. Round up to a power of two. Place the next group on a free boundary. Use the preview before applying the sheet.',
    adjust:'One layout uses 10.81.12.0/25, 10.81.12.128/26 and 10.81.12.192/28 in order. Try routers 10.81.12.1, 10.81.12.129 and 10.81.12.193.',
    tryIt:'A /25 has 128 addresses, a /26 has 64, a /27 has 32 and a /28 has 16. Check the last client slot after reserving the router.',
    real:'Record every prefix and gateway in the address register. Verify lease capacity, exclusions and existing reservations before commissioning.',
    goals:[local('Every group fits and all 143 clients get distinct addresses'),posted],
    tests:[check('size','Check each range','Check every LAN for a usable router and room for the requested clients.'),
      check('register','Issue test leases','Allocate all clients on a copy and compare the plan with the signal crew’s range.')],
    win:'The first 143 labels come off the printer. A signal technician checks the cabinet and gives the crew a thumbs-up.',
  },
  {
    title:'A LIGHT ON THE COUNTER',code:'OSI · SERVICE PATH',primer:'F41',objectives:['1.1','1.4','5.2','5.5'],
    brief:'A baker has put two loaves on the first order. The till shows a link light. The clerk is still waiting for the receipt.',
    task:'Connect the till to its own LAN and retrieve the two-item basket F17 over HTTPS. Compare it with the same basket at dispatch.',
    prompt:'The port light is steady. Does that establish which switch and VLAN are on the other end?',
    inspectTitle:'Find the baker’s receipt at dispatch',
    observation:'Dispatch can fetch basket F17. At the till, even a working cable can end at a demonstration switch.',
    problem:'The cord reached the demonstration switch. The till was also configured for an old test port and a health page.',
    why:'Carrier shows a physical link. A switch neighbor and VLAN identify the local network. The router must answer on it before remote traffic can leave. TCP then needs a listener. TLS checks the service name. HTTP finally asks the application for a specific resource.',
    fixTitle:'Follow the first missing reply',
    walkthrough:'Read the link and switch rows. Patch the till into the commissioned LAN. Once its gateway replies, follow the connection through TCP, TLS and the receipt itself.',
    adjust:'Patch P3 into MARKET VLAN 22. Set HTTPS to TCP 443 and request /basket. A health response alone leaves the order untested.',
    tryIt:'Compare the switch and VLAN behind the lit outlets. Then compare /health with the path that returned F17 from dispatch.',
    real:'Trace the physical outlet and switch record, test the next hop, then confirm a secure transaction with the expected contents.',
    goals:[local('The till reaches its router and receives basket F17'),posted],
    tests:[check('local','Trace the outlet','Read carrier, switch, access VLAN and the reply from the router you assigned.'),
      check('basket','Request the basket','Check TCP, the certificate and the application payload at the till.')],
    win:'The clerk reads back two loaves. The baker ties a paper bag and hands it across the counter.',
  },
  {
    title:'THE BORROWED SCALE',code:'DHCP · INVENTORY',primer:'F29',objectives:['3.1','3.4','4.2','4.3'],
    brief:'A grower brings a borrowed scale and a label printer. On power-up, one joins the old packing network. The other takes the address reserved for the scale.',
    task:'Admit server replies only from the authorized uplink. Match the reservation to the scale and obtain fresh leases for both devices. Keep every packing service connected.',
    prompt:'If the switch starts filtering server replies now, what happens to the address the scale already accepted?',
    inspectTitle:'Read the weighing desk count',
    observation:'Neither device has the expected assignment. The two clients accepted replies from different sources.',
    problem:'An old packing device also offered leases. The reservation still pointed at the printer. Correcting those settings left the clients holding their earlier leases.',
    why:'These clients take the first permitted offer. Check server identifiers against the approved inventory before trusting a port. A reservation follows a client identity. A switch filter protects future exchanges, so inspect the addresses already in use and request a fresh lease.',
    fixTitle:'Reconcile the two replies',
    walkthrough:'Compare both offer timelines with the inventory. Leave client traffic on edge ports. Match the scale’s label to the hardware address on its offer. Apply the settings, then request fresh leases.',
    adjust:'Keep U1 as Server and set U2 and U3 to Edge. Bind the reservation to Scale S7, apply, then press Release and renew both. A renewal alone would ask the old server again.',
    tryIt:'Compare the winner at 3 ms with the one at 4 ms. A faster reply can come from the wrong source. Check the current leases after changing the switch.',
    real:'Use the service inventory and approved switch records. Protect client ports, reconcile reservations, then verify renewed addresses and neighboring equipment.',
    goals:[local('One approved source, the reserved scale and a working printer'),posted],
    tests:[check('sources','Compare server offers','Repeat both discoveries on a copy. Verify the admitted server and all three live links.'),
      check('renewals','Read current leases','Compare the installed leases with the inventory and the reserved address.')],
    win:'A grower weighs a box of pears. The scale sends the weight and the printer issues the right label.',
  },
  {
    title:'NEIGHBORS AT THE MARKET',code:'SWITCH ISOLATION · ROUTED POLICY',primer:'F56',objectives:['2.2','4.1','4.3','5.3'],
    brief:'Three stalls share a switch. The test sheet shows that each stall can reach the others, and the router admits traffic to offices outside the market agreement.',
    task:'Keep the three stalls separate. Allow new routed TCP sessions only to the order and label services on port 443. Preserve both replies.',
    prompt:'Two stalls on the same LAN exchange frames through a switch. Will changing only a rule on the router stop that local path?',
    inspectTitle:'Check that both shared services answer',
    observation:'Both shared services are reachable. That count says nothing about which other destinations are reachable.',
    problem:'Local traffic between stalls stayed on the switch. The routed rule separately admitted a much larger address range than the market needed.',
    why:'A local frame can travel directly between ports without crossing the router. Two private ports on this switch cannot forward to one another. For traffic leaving the LAN, a stateful policy admits the listed destinations and return traffic. Everything else is denied.',
    fixTitle:'Test both sides of the router',
    walkthrough:'Set the access ports and check every local pair. Write only the approved destination addresses or a prefix covering exactly those two. Compare both successful replies with the blocked paths.',
    adjust:'Set A, B and C to Private. Enter 10.81.0.20 and 10.81.0.21 on separate permit lines with TCP 443. One 10.81.0.20/31 match also covers the pair.',
    tryIt:'Watch how the local and routed results change independently. Individual addresses work in the filter. In a prefix match, a /31 selects two consecutive addresses.',
    real:'Compare local isolation and routed access against the agreement. Verify each permitted transaction and confirm that unrelated tenants remain outside the grant.',
    goals:[local('All six local paths blocked and only the two shared services allowed'),posted],
    tests:[check('neighbors','Test adjacent stalls','Try each directed pair between the three stalls on the same switch.'),
      check('routed','Check the service grant','Check both required replies, the complete permit list and destinations outside it.')],
    win:'Each stall gets its own labels. The neighboring tills and the cold room stay out of reach.',
  },
  {
    title:'RAISE THE SHUTTERS',code:'COMMISSIONING · ACCEPTANCE DRILL',primer:'F65',objectives:['1.6','1.7','3.3','5.4'],
    brief:'A second row of stalls has opened under the railway arch. A canal crew must lift a cable duct at dawn. The manager needs a signed opening test before the shutters go up.',
    task:'Commission the annex. Return 29 receipts in one second with booths isolated, both normally and after the Canal duct is removed. Preserve the signal crew’s range.',
    prompt:'The primary and the standby have different circuit labels. What else must you check before relying on the standby during duct work?',
    inspectTitle:'Read the annex bulletin',
    observation:'The forecourt is operating. The new annex has no commissioned addresses. A normal receipt count alone cannot certify a cutover.',
    problem:'The annex needed its own smaller address plan. The first two circuits shared a duct and the booth switch allowed neighboring traffic.',
    why:'Independent failure paths, a trusted relay and enough capacity have to survive together. Test a fresh population after the cut. Existing leases or a light test load can conceal a missing service on the standby path.',
    fixTitle:'Commission and prove the annex',
    walkthrough:'Use the annex register, route sheet and contract to design the installation. Compare the normal opening interval with the same work after the duct cut. Follow the first missing result.',
    adjust:'One plan uses 10.81.19.128/27 with router 10.81.19.129 and 10.81.19.160/28 with router 10.81.19.161. Choose D with R7 or E with R8. Set the booth ports to Private.',
    tryIt:'Count routers as well as devices. Cross out every route in the cut duct, then compare each remaining rate and relay with the full opening load.',
    real:'Document the installed ranges, physical paths and service owner. Rehearse a shared failure at realistic load, verify isolation and obtain the application owner’s acceptance.',
    goals:[local('Both opening runs deliver all receipts with private booths'),posted],
    tests:[check('normal','Open the annex','Issue fresh leases and process all 29 transactions on a copy of the live layout.'),
      check('duct','Lift the Canal duct','Repeat the full opening after removing every circuit in the duct. Check receipts and booth separation.')],
    win:'Twenty-nine receipts arrive under the arch. The grower raises the shutters. Morning shift signs the register and takes the keys.',
  },
].map((order,phase)=>{
  const bulletin=bulletins[phase];
  return {...order,phase,id:'M'+(66+phase),inspect:[bulletin.where,bulletin.cmd,order.inspectTitle],
    tests:[...order.tests,bulletin]};
});

export const marketMission=serviceMission('market','Market',12,beginMarket,repairMarket);
