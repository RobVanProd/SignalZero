// Planning views of route selection and management contracts. These local
// calculators do not install a second routing protocol in the district.
import { walk, note } from './signals.js';
import { check, number, pick, toggle, table, records, address } from './instruments.js';

function campus(n) {
  const large = n % 2 === 0, gateway = n % 3 === 0;
  const access = 8 + n, floors = large ? 4 : 1;
  const distribution = 2 * floors, target = large ? 'Three tiers' : 'Collapsed core';
  const name = gateway ? '802.1Q subinterface' : 'Layer 3 switch SVI';
  const vid = 40 + n, addr = '10.14.' + (80 + n) + '.1';
  return {
    ticket: 'Draw the new campus path, order the aggregation switches and put the floor gateway on the installed routing device. Keep the spare uplinks independent.',
    facts: [
      ['Campus',large ? 'Four buildings, each with a distribution pair feeding a separate routed core pair.' : 'One building. One pair must combine distribution and core duties.'],
      ['Floor',access + ' access switches per building, dual uplinks. Order two distribution devices per building, including any combined pair.'],
      ['Gateway rack',gateway ? 'Layer 2 access switches, one tagged link to an external router. Use the router’s logical interface for this VLAN.' : 'Routing on the distribution switch. Give this VLAN its own logical switch interface.'],
      ['Address sheet','Desk VLAN ' + vid + ' · gateway ' + addr + '/24. Hosts use a star on each floor. The distribution peers have a cross-link.']],
    fields: [
      pick('design','Core arrangement',['Flat LAN','Collapsed core','Three tiers'],'Flat LAN',target),
      number('pairs','Distribution devices',1,18,1,distribution),
      pick('gateway','Local gateway',['Layer 3 switch SVI','802.1Q subinterface','Layer 2 access port'],'Layer 2 access port',name),
      number('tag','Gateway VLAN',1,4094,1,vid),
      address('ip','Gateway address','10.14.1.1',addr)],
    read(c) {
      const layout = c.design === target;
      const built = Math.floor(c.pairs / 2);
      const right = c.gateway === name && c.tag === vid && c.ip === addr;
      return {
        get follow() {
          return walk(this.tests,
            ['Campus',
              [0,floors+' building'+(floors>1?'s':''),c.design,'Access connects desks. Distribution connects access switches. A larger campus here has a separate core between buildings. A combined pair can perform both roles in the small site.'],
              [1,floors+' sites',c.pairs+' devices','Count distribution pairs per building. Adding more access switches to a building does not create a separate distribution pair on this plan.',
                floors+' × 2 = '+distribution+' units']],
            ['Gateway',
              [2,gateway?'External router':'Routing switch',c.gateway,'A switch virtual interface gives a VLAN an IP endpoint on a routing switch. An external router instead uses a tagged subinterface for each VLAN.'],
              [3,'VLAN '+c.tag,c.ip,'Match the assigned VLAN and its local gateway address together. The VLAN number alone does not determine an IP prefix.']]
          );
        },
        diagram: table(['Stage','Proposed installation'],[['Access',access * floors + ' switches'],['Distribution',built + ' complete pairs'],
          ['Core',c.design === 'Three tiers' ? 'Dedicated pair' : c.design === 'Collapsed core' ? 'Combined pair' : 'None'],
          ['Routing',c.gateway + ' · VLAN ' + c.tag + ' · ' + c.ip]]),
        tests: [
          check('Campus design',layout,c.design,'Access connects clients. Distribution combines access switches. A dedicated core ties several distribution blocks together.'),
          check('Order quantity',c.pairs === distribution,c.pairs + ' units · ' + built + ' complete pairs','Budget the distribution pair at each building once, even when it also serves as the core.'),
          check('Layer 3 interface',c.gateway === name,c.gateway,'A switched virtual interface belongs to a VLAN on a routing switch. A router with one tagged physical link can use a subinterface per VLAN.'),
          check('Client gateway',right,c.gateway + ' · ' + c.tag + ' · ' + c.ip,'A VLAN number and an address octet need not match. Read both identifiers from the register.'),
        ],
      };
    },
  };
}

function preferences(n) {
  const first = n % 2 ? 'Canal' : 'Station', second = first === 'Station' ? 'Canal' : 'Station';
  const line = n % 3 === 1 ? 'West' : 'East';
  const metric = 1024 + n * 128, other = metric + 256;
  const terms = 120 + 10 * n;
  const paths = ['East','West'];
  return {
    ticket: 'Prefer the contracted internet exit without losing the alternate. Inside the city lower the metric of one private path enough to win and then remove that path in the drill.',
    facts: [['External','Both BGP routes are for 203.0.113.0/24. Only local preference differs initially. Set ' + first + ' to the contracted value ' + terms + '. Retain ' + second + ' at 100.'],
      ['Internal','Two internal EIGRP routes reach the same /24. Keep both. The ' + line + ' service must win by exactly 128 metric units. The other path has a fixed metric of ' + other + '.'],
      ['Drill','A path failure removes that candidate. Count only the resulting steady routes. All unlisted attributes are equal.']],
    fields: [
      pick('preferred','BGP path to adjust',['Station','Canal'],second,first),
      number('pref','Local preference',50,400,80,terms),
      number('metric','Calculated ' + line + ' metric',1,9000,other+128,other-128),
      toggle('retain','Retain alternate paths',false,true)],
    read(c) {
      const a = c.preferred === 'Station' ? c.pref : 100;
      const b = c.preferred === 'Canal' ? c.pref : 100;
      const best = a === b ? 'Other tie-breakers' : a > b ? 'Station' : 'Canal';
      const otherLine = paths.find(p=>p!==line);
      const local = c.metric === other ? 'Equal cost' : c.metric < other ? line : otherLine;
      const lost = c.retain && best === first && local === line;
      return {
        get follow() {
          return walk(this.tests,
            ['Preference',
              [0,'Station '+a,'Canal '+b,'For these two equal prefixes the higher BGP local preference wins. Keep the other path available and follow the contracted value.'],
              [1,line+' '+c.metric,otherLine+' '+other,'The internal EIGRP comparison is independent. The lower metric wins. Check the size and direction of the difference against the order.',
                other+' − '+c.metric+' = '+(other-c.metric)]],
            ['Withdrawal',
              note('Fallback','External','Internal',c.retain?second+' and '+otherLine:'Alternates removed',
                'Choosing a preferred path does not require deleting its competitors. An available alternate can become best when the preferred path is withdrawn.'),
              [2,'Preferred lost','Steady routes','Check each failure separately. This drill measures the resulting route. Convergence time is outside the exercise.']]
          );
        },
        diagram: table(['Lookup','Candidate A','Candidate B','Normal'],[
          ['BGP','Station ' + a,'Canal ' + b,best],['EIGRP',line + ' ' + c.metric,otherLine + ' ' + other,local],
          ['After both preferred paths fail',c.retain ? second : 'Withdrawn',c.retain ? otherLine : 'Withdrawn',lost ? 'Rerouted':'Plan incomplete']]),
        tests: [
          check('Exit preference',best === first && c.pref === terms,best + ' · Station ' + a + ' / Canal ' + b,
            'Among these otherwise equal BGP candidates a higher local preference wins. Apply the contract value to the named path.'),
          check('Internal metric',local === line && other - c.metric === 128,local + ' · target advantage ' + (other - c.metric),
            'EIGRP prefers a lower composite metric. Subtract 128 from the fixed path’s metric. This model supplies already calculated metrics.'),
          check('Withdrawal',lost,!c.retain ? 'Secondary paths withdrawn' : lost ? 'Both alternates take over':'Normal winners differ',
            'Keep the alternate routes available, win each normal selection, then check the replacement after withdrawal.'),
        ],
      };
    },
  };
}

function carriage(n) {
  const size = 1320 + n * 16, cost = 78 + 4 * (n % 3), limit = size + cost;
  const peer = '198.51.100.' + (11 + n);
  return {
    ticket: 'Carry a branch IPv6 service across an IPv4-only carrier. Use the commissioned GRE transport inside the approved IPsec service. Meet the privacy requirement and the exact packet-size reservation.',
    facts: [['Branch peer',peer + ' · carrier IPv4 only. Both appliances are already enrolled. GRE carries the inner IPv6 packet.'],
      ['Security','The provider requires IKE for peer negotiation and an encrypted ESP profile. The provider manages its keys.'],
      ['Bench measurement','Original IPv6 packet ' + size + ' B. GRE with its IPv4 header adds 24 B. For this packet the protected outer path adds a further ' + (cost - 24) + ' B including all padding.'],
      ['Path','Book precisely enough space for that measured packet. The provider can supply up to 1600 B.']],
    fields: [address('peer','Carrier peer','198.51.100.199',peer),
      pick('carrier','Inner transport',['Native IPv6','GRE over IPv4'],'Native IPv6','GRE over IPv4'),
      pick('security','Service profile',['None','AH','Encrypted ESP'],'AH','Encrypted ESP'),
      toggle('ike','Use managed IKE negotiation',false,true),
      number('mtu','Carrier packet reservation',1280,1600,size,limit,'B')],
    read(c) {
      const handshake = c.ike && c.peer === peer && c.security !== 'None';
      const encapsulated = c.carrier === 'GRE over IPv4';
      const safe = handshake && c.security === 'Encrypted ESP';
      const up = encapsulated && safe;
      return {
        get follow() {
          return walk(this.tests,
            ['Carrier',
              [0,c.peer,'Managed peer','Both endpoints are enrolled. IKE negotiates the provider profile with the named public peer. A working negotiation alone cannot carry a client packet.'],
              [1,'Inner IPv6',c.carrier,'GRE can encapsulate the client packet in IPv4 so this carrier can forward it. Encapsulation solves the address-family problem.'],
              [2,c.security,'Service policy','The carrier also requires confidentiality. GRE alone does not provide it. Check the enrolled encrypted ESP profile.'],
              [3,size+' B inner',c.mtu+' B booked','Add the IPv4 and GRE overhead and then this packet’s measured protection overhead. The quoted value already includes padding.',
                size+' + 24 + '+(cost-24)+' = '+limit+' B']]
          );
        },
        diagram: table(['Stage','Result'],[['Inner','IPv6 · ' + size + ' B'],['Carrier',encapsulated ? 'GRE + IPv4 · ' + (size+24) + ' B':'No native IPv6'],
          ['Profile',handshake ? c.security : 'Not negotiated'],['Trial',!up ? 'Policy hold' : c.mtu < limit ? 'Too large' : 'Delivered']]),
        tests: [
          check('Negotiation',handshake,handshake ? 'Peer ready' : 'No association','Use the approved IPv4 endpoint, an IPsec profile and managed IKE for the security association.'),
          check('Family transport',encapsulated,c.carrier,'A tunnel can carry an inner IPv6 packet across an outer IPv4 network. The inner addresses remain IPv6.'),
          check('Confidentiality',safe,handshake ? c.security : 'No negotiated protection','GRE supplies encapsulation. AH provides authentication and integrity without payload confidentiality. Select the approved encrypted ESP service.'),
          check('Full packet and reservation',up && c.mtu === limit,!up ? 'Waiting for protected path' : c.mtu + ' B booked · ' + limit + ' B required',
            'Add the measured overhead of both layers to the inner size. Actual IPsec overhead varies with the negotiated profile and padding.'),
        ],
      };
    },
  };
}

function timeSource(n) {
  const t = 10000 + n * 50, offset = 12 + 5 * n, d = 4 + n % 3;
  const stamps = [t, t+d+offset, t+d+offset+3, t+d*2+3];
  const preferred = n % 2 ? 'Grandmaster B' : 'Grandmaster A';
  return {
    ticket: 'Align a sensor clock with the approved local source to within 2 microseconds. Keep authenticated internet time for the logging host on a separate service.',
    facts: [['Fabric','PTP-aware switches, hardware timestamps. The operations sheet names ' + preferred + ' as the traceable source.'],
      ['Sample T1 = ' + t,'Symmetric delay. Reference sends at T1, sensor receives at T2, sensor sends at T3, reference receives at T4. Units are microseconds.'],
      ['Offset','Sensor lead = ((T2 − T1) − (T4 − T3)) ÷ 2. Correct an ahead clock by subtracting the lead.'],
      ['Log host','Standard NTP with Network Time Security is required. The local precision clock has a different purpose.']],
    fields: [
      pick('proto','Sensor clock',['NTP','PTP'],'NTP','PTP'),
      pick('master','Time source',['Free running','Grandmaster A','Grandmaster B'],'Free running',preferred),
      pick('direction','Sensor adjustment',['Advance','Retard'], 'Advance','Retard'),
      number('correction','Adjustment',0,80,0,offset,'µs'),
      pick('logs','Log host',['NTP only','NTP with NTS','PTP only'],'NTP only','NTP with NTS')],
    read(c) {
      const ready = c.proto === 'PTP' && c.master === preferred;
      const left = offset + (c.direction === 'Advance' ? 1 : -1) * c.correction;
      return {
        get follow() {
          return walk(this.tests,
            ['Sensor',
              [0,c.master,c.proto,'Use the documented source and precision time protocol. A precise clock synchronized to the wrong reference still disagrees with the system.'],
              note('Two directions','Reference','Sensor',
                'T2 − T1 = '+(stamps[1]-stamps[0])+' µs · T4 − T3 = '+(stamps[3]-stamps[2])+' µs',
                'Each difference compares two clocks. With symmetric delay, the clock offset adds in one direction and subtracts in the other. A difference can be negative.'),
              [1,c.direction+' '+c.correction+' µs','±2 µs','Subtract the return difference from the forward one and halve the result. A positive value means the sensor is ahead.',
                '('+(stamps[1]-stamps[0])+' − ('+(stamps[3]-stamps[2])+')) ÷ 2 = '+offset+' µs']],
            ['Logs',
              note('Requirement','Log host','Trusted time','Authenticated network time',
                'The log host uses ordinary network time. Its requirement is a trusted source for timestamps, separate from the sensor’s microsecond tolerance.'),
              [2,c.logs,'Operations log','Network Time Security authenticates NTP time exchanges. The local hardware timestamping setup serves a different system.']]
          );
        },
        diagram: table(['Timestamp','Clock','µs'],stamps.map((stamp,i)=>['T' + (i+1),i===0||i===3?'Reference':'Sensor',stamp])),
        tests: [
          check('Traceable source',ready,c.proto + ' · ' + c.master,'Use the approved PTP grandmaster on the hardware timestamping path.'),
          check('Clock error',ready && Math.abs(left) <= 2,ready ? left + ' µs residual':'Source unavailable',
            'The two directions contain the same path delay but opposite clock error. Subtract, halve and correct the sign. Negative timestamp differences can occur across clocks.'),
          check('Authenticated time',c.logs === 'NTP with NTS',c.logs,'NTS authenticates NTP time service. Authentication does not, by itself, guarantee finer precision.'),
        ],
      };
    },
  };
}

function inventory(n) {
  const machines = 36 + n * 8, batch = 10 + 2 * (n % 3);
  const mins = Math.ceil(machines/batch);
  const group = 'IDF-' + (8+n);
  const roster = ['All district devices','Decommissioned shelf',group];
  return {
    ticket: 'Reconcile an approved cabinet inventory and refresh the monitoring dashboard. Deliver the complete batch before the morning cutoff and keep write access disabled.',
    facts: [['Scope',group + ' · ' + machines + ' managed devices already in inventory. A one-time replacement report and a recurring reconciliation are required.'],
      ['Manager','The approved read-only SNMPv3 profile supplies authentication and privacy. Retire the old shared community.'],
      ['Dashboard','The graphical console can inspect one entry. The read-only API imports at most ' + batch + ' entries per minute. Book the shortest whole-minute slot that imports every entry.'],
      ['Sources','An archived Nmap report is a past observation only. The training manager replays supplied device records locally. No network probe is sent.']],
    fields: [
      pick('scope','Inventory group',roster,roster[0],group),
      pick('mode','Reconciliation',['Snapshot only','Ad hoc only','Scheduled only','Ad hoc and scheduled'],'Snapshot only','Ad hoc and scheduled'),
      pick('auth','Polling profile',['SNMPv2c community','SNMPv3 read only','SNMPv3 read and write'],'SNMPv2c community','SNMPv3 read only'),
      pick('feed','Dashboard connection',['GUI inspection','Read-only API'],'GUI inspection','Read-only API'),
      number('slot','Refresh window',1,20,1,mins,'min')],
    read(c) {
      const local = c.scope === group, access = c.auth === 'SNMPv3 read only', automated = c.feed === 'Read-only API';
      const got = !access || !local ? 0 : automated ? Math.min(c.slot * batch,machines) : 1;
      return {
        get follow() {
          return walk(this.tests,
            ['Inventory',
              [0,'Work order',c.scope,'Start with the authorized list of cabinet devices. A previous report is only a snapshot of the equipment at that time.'],
              [1,'Replacement',c.mode,'An immediate update catches the replacement. A scheduled reconciliation catches later differences. Keep both duties covered.'],
              [2,'Manager',c.auth,'The manager needs private, authenticated access to read the inventory. No configuration privileges are required.'],
              [3,c.feed,machines+' entries','The graphical view inspects one record. For the dashboard import, divide the equipment count by the API batch rate and round up to include the final partial batch.',
                machines+' ÷ '+batch+' per minute · '+c.slot+' min booked']]
          );
        },
        diagram: records('Local replay · inventory manager',['Sources','Approved · ' + group + ' · ' + machines + ' entries','Plan · ' + c.scope,'Refresh · ' + c.mode],
          ['Manager','Profile · ' + c.auth,access ? 'Read authorized' : 'Policy refused'],
          ['Dashboard','Channel · ' + c.feed,'Window · ' + c.slot + ' min','Imported · ' + got + ' of ' + machines]),
        tests: [
          check('Approved scope',local,c.scope,'Limit the reconciliation to the cabinet named on this order. An old discovery report can miss replacements.'),
          check('New and recurring checks',c.mode === 'Ad hoc and scheduled',c.mode,'An ad hoc refresh addresses the replacement now. A scheduled refresh catches later changes.'),
          check('Management policy',access,c.auth,'Use the approved authenticated, private, read-only profile. A community string alone does not meet the policy.'),
          check('Dashboard update',got===machines && c.slot===mins,got + ' of ' + machines + ' · ' + c.slot + ' min',
            'Choose the API for a batch. Divide the number of devices by the import rate and round up. Scope and polling permissions must also be valid.'),
        ],
      };
    },
  };
}

export const CONTROL_PLANE = [
  {
    id: 'F76', title: 'One building or four', district: 'clinic', tool: 'Campus path planner', practical: 'place-devices',
    on: ['1.6.hybrid','1.6.tier3','1.6.collapsed','1.6.star','2.1.subif','2.2.svi','2.2.dot1q'],
    lesson: 'A three-tier campus separates access, distribution and core. A smaller site can combine the last two roles. A switched virtual interface on a routing switch and a tagged router subinterface are two ways to supply a VLAN gateway.',
    experiment: 'Keep the right address and VLAN but move the gateway function to a Layer 2 access port. Check the resulting path.',
    takeaway: 'Fit the arrangement to the campus and hardware. Match the VLAN and routed network independently when placing the gateway.',
    notes: ['SVI VLAN LAN', 'A hybrid topology can combine a star at each access switch with cross-linked distribution blocks. A single trunk can carry multiple VLANs to router subinterfaces. An SVI gives the switch a logical interface in one VLAN.'],
    trials: [
      [{ gateway: 'Layer 2 access port' }, 3, 'Put the right IP on a simple Layer 2 port. Will the gateway test pass?', 'A switching port alone supplies no Layer 3 gateway. This site routes the tagged VLAN at the external router.'],
      [{ pairs: 6 }, 0, 'Order six distribution devices instead of eight. Is the selected core arrangement still correct?', 'The design still has three layers. The order leaves one building without a full pair.'],
    ],
    make: campus,
  },
  {
    id: 'F77', title: 'Two ways out', district: 'branch', tool: 'Route preference drill', practical: 'route-pick',
    on: ['2.1.bgp','2.1.eigrp','2.1.metric','2.1.prefix','3.3.valid'],
    lesson: 'Compare routes to the same prefix within each protocol. Among these BGP candidates higher local preference wins. The separate EIGRP calculation favors a smaller composite metric.',
    experiment: 'Lower local preference on the contracted exit. Watch the two route selections separately.',
    takeaway: 'BGP policy and EIGRP metric are specific to their protocols. Keep the alternate route eligible and repeat the lookup after losing the usual path.',
    notes: ['BGP AS EIGRP IGP', 'BGP distributes routes between autonomous systems and within them. EIGRP is an interior routing protocol. Compare these two independent lookups within their own protocols. Administrative distance matters when route sources compete to install the same prefix.'],
    trials: [
      [{ pref: 90 }, 0, 'Set Station to 90 while Canal retains 100. Is Station preferred?', 'Canal has higher local preference. The smallest-number rule for the separate EIGRP metric would give the wrong answer here.'],
      [{ retain: false }, 1, 'Remove the alternate routes. Is the private path’s normal metric still correct?', 'It still wins under normal conditions. With no eligible backup the withdrawal drill fails.'],
    ],
    make: preferences,
  },
  {
    id: 'F78', title: 'An island of IPv6', district: 'branch', tool: 'Tunnel service order', practical: 'v6-sites',
    on: ['1.8.tunnel','1.4.gre','1.4.ike','1.4.esp','1.4.ah','3.5.s2s','2.2.mtu'],
    lesson: 'An outer IPv4 packet can carry an inner IPv6 packet. This provider uses GRE for carriage and a separate IPsec service for protection. Headers increase the size the carrier must accept.',
    experiment: 'Choose AH in place of encrypted ESP and compare the negotiation and confidentiality checks.',
    takeaway: 'Transport, confidentiality and maximum size are separate contract checks. Count the overhead of the actual profile rather than assuming one fixed tunnel cost.',
    notes: ['GRE IPsec IKE ESP AH MTU', 'IKE negotiates the security association. AH supplies integrity and authentication. An encrypted ESP profile also shields payload contents. The provider handles the pre-enrolled tunnel. This exercise only checks the service order.'],
    trials: [
      [{ security: 'AH' }, 2, 'Switch to AH. Will the carrier meet the payload privacy requirement?', 'An authenticated packet is not necessarily confidential. Only the approved encrypted profile satisfies this contract.'],
      [{ mtu: 1344 }, 1, 'Reserve just the IPv6 packet and 24 bytes of GRE transport. Does the carrier family selection still pass?', 'The outer IPv4 selection is correct. The protected packet also needs the measured security overhead.'],
    ],
    make: carriage,
  },
  {
    id: 'F79', title: 'The clock in the lab', district: 'data', tool: 'Precision clock trace', practical: 'log-desk',
    on: ['3.4.ptp','3.4.ntp','3.4.nts','3.2.base'],
    lesson: 'Two-way timestamps let a clock estimate its error when travel time is symmetric. Precision Time Protocol supports precise local timing. Network Time Security protects NTP exchanges on the logging host.',
    experiment: 'Reverse the correction sign. Compare the new sensor error with the logged time service.',
    takeaway: 'An ahead clock needs a negative correction. Real timing networks also have asymmetry and jitter. Authentication and precision address different risks.',
    notes: ['PTP NTP NTS', 'If one difference is 15 µs and the reverse difference is −5 µs, the estimated lead is (15 − (−5)) ÷ 2 = 10 µs. Their average is the estimated one-way travel time, 5 µs.'],
    trials: [
      [{ direction: 'Advance' }, 1, 'Advance a clock already 12 µs ahead by 12 µs. Does it enter tolerance?', 'The new error is 24 µs. Advancing adds the lead again. Retarding the clock cancels it in this model.'],
      [{ logs: 'NTP only' }, 1, 'Use unauthenticated time on the log host. Is the sensor still within tolerance?', 'The sensor retains its local PTP clock. The log host now lacks the required NTS assurance.'],
    ],
    make: timeSource,
  },
  {
    id: 'F80', title: 'The missing cabinet', district: 'data', tool: 'Management inventory', practical: 'snmp-plan',
    on: ['3.2.comm','3.2.api','3.2.disc','3.2.snmp','3.5.gui','3.5.api','5.5.nmap'],
    lesson: 'A discovery report is a snapshot. A replacement needs an immediate refresh and a schedule for future changes. A graphical console lets an operator inspect an entry. An API moves a batch to another system.',
    experiment: 'Reduce the import slot by one minute. Compare the inventory count with the manager’s approval.',
    takeaway: 'Record the source, scope and age of inventory data. A successful read can still leave a partial dashboard if the scheduled window is too short.',
    notes: ['GUI API SNMP MIB', 'Nmap is a network discovery and inventory tool. Here the original report is a supplied archive. The management API and the SNMP profile are separate interfaces. Read permission supplies the device data needed by this dashboard.'],
    trials: [
      [{ slot: 3 }, 3, 'Allow three minutes at ten devices a minute. Will all 36 entries arrive?', 'Only 30 fit. Even a partial final batch needs one more minute.'],
      [{ mode: 'Ad hoc only' }, 2, 'Drop the recurring refresh. Does the existing management authorization remain valid?', 'The read-only profile is unchanged. A later replacement would no longer have a scheduled reconciliation.'],
    ],
    make: inventory,
  },
];
