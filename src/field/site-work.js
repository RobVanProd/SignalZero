// Installation and survey bench. All cable traces are on isolated,
// labelled training runs. Radio capacities and carrier plans are site data.
import { walk, note } from './signals.js';
import { check, number, pick, toggle, table } from './instruments.js';

function connectors(n) {
  const tray = [
    ['Desk phone', 'Analog two-wire line', 'RJ11'],
    ['TV tuner', '75 Ω coax · threaded socket', 'F-type'],
    ['Video monitor', '75 Ω coax · bayonet socket', 'BNC'],
    ['Old optical pair', 'Round bayonet fiber pair', 'ST pair'],
    ['Workstation', 'Twisted-pair Ethernet', 'RJ45'],
  ];
  const orders = [0, 1, 2].map(i => tray[(n + i * 2) % tray.length]);
  const leads = ['Empty', ...tray.map(t => t[2])];
  const reach = 1 + n % 4;
  return {
    ticket: 'Refit three desks from the parts tray. Complete the short rack link with the shortest stocked cable that reaches the switch.',
    facts: [...orders.map(([name, port],i) => ['Jack ' + (i + 1), name + ' · ' + port]),
      ['Rack ' + (12 + n), 'Two compatible SFP+ cages, 10 Gb/s. Route including slack ' + (reach - .2).toFixed(1) + ' m. Passive twinax supported to 4 m.']],
    fields: [
      ...orders.map(([,,lead],i) => pick('j' + i, 'Jack ' + (i + 1), leads, 'Empty', lead)),
      pick('dac', 'Rack jumper', [[0, 'Loose RJ45 cable'], ...[1,2,3,4].map(x => [x, x + ' m SFP+ DAC'])], 0, reach),
    ],
    read(c) {
      const ok = orders.map(([,,want],i) => c['j' + i] === want);
      const rack = c.dac === 0 ? 'No SFP+ end' : c.dac < reach ? 'Short of rack' : '10 Gb/s · ' + c.dac + ' m';
      return {
        get follow() {
          return walk(this.tests,
            ['Desks',
              ...orders.map(([,port,want],i)=>[i,'Jack '+(i+1),c['j'+i],{
                RJ11:'An analog telephone pair uses a small modular telephone plug. The wider Ethernet plug is meant for four-pair data cable.',
                'F-type':'The threaded connector screws onto the coax socket. An equally rated bayonet plug cannot lock into that thread.',
                BNC:'Look at both the medium and the locking mechanism. This coax connector fastens with a bayonet twist.',
                'ST pair':'The round bayonet fitting here carries light. Use a matched pair for transmit and receive.',
                RJ45:'Twisted-pair Ethernet at the desk uses an eight-position modular end. A telephone plug cannot terminate all four pairs.',
              }[want],port])],
            ['Rack',
              note('Cable assembly','SFP+','SFP+',c.dac?c.dac+' m DAC':'Loose copper lead',
                'Direct attach copper includes compatible module ends and a fixed length of twinax cable in one assembly.'),
              [3,'Measured route','Stocked length','Include the slack and round up to the shortest stocked assembly that reaches. This order caps passive twinax at four meters.',
                'Need '+(reach-0.2).toFixed(1)+' m']]
          );
        },
        diagram: table(['Outlet', 'Tray item', 'Line check'], orders.map(([label],i) => [label, c['j' + i], ok[i] ? 'Compatible' : 'No service'])),
        tests: [
          ...orders.map(([name],i) => check(name, ok[i], ok[i] ? 'Signal present' : 'Jack ' + (i + 1) + ' · no signal',
            'Match the medium before the shape. The two coax fittings lock differently. A bayonet can also carry fiber.')),
          check('Switch jumper', c.dac === reach, rack, 'A direct attach copper cable includes the ends for both cages. Choose the shortest stock length that covers the whole route.'),
        ],
      };
    },
  };
}

function trace(n) {
  const ports = Array.from({ length: 5 }, (_,i) => 'P' + (n * 5 + i + 2));
  const copper = ports[(n + 1) % 5], fiber = ports[(n + 3) % 5];
  const testers = ['Off', 'Toner and probe', 'Visual fault locator', 'Cable length only'];
  return {
    ticket: 'Two unlabeled runs end at the same cabinet. Identify both from the test receivers and update the labels. Use a compatible tracer for each run.',
    facts: [['Isolation', 'The plant team disconnected both ends, confirmed the copper is unpowered and checked that the fiber is dark.'],
      ['Desk', 'Twisted pair to row ' + (n + 2) + '. Follow the strongest tone.'],
      ['Imaging', 'Optical pair from room ' + (26 + n) + '. Use the enclosed receiver indication. Never look into a connector.'],
      ['Cabinet', ports.join(' · ') + '. Fit the correct adapter for each test. The two distant racks are 34 m away.']],
    fields: [
      pick('tone', 'Desk tracer', testers, 'Cable length only', testers[1]),
      pick('light', 'Imaging tracer', testers, 'Off', testers[2]),
      pick('desk', 'Desk label', ['Unassigned', ...ports], 'Unassigned', copper),
      pick('image', 'Imaging label', ['Unassigned', ...ports], 'Unassigned', fiber),
    ],
    read(c) {
      const tone = c.tone === testers[1], light = c.light === testers[2];
      const rows = ports.map((p,i) => [p, !tone ? '—' : p === copper ? '93' : String(3 + i * 4), !light ? '—' : p === fiber ? 'Red' : 'Dark']);
      const distinct = c.desk !== c.image && ![c.desk,c.image].includes('Unassigned');
      return {
        get follow() {
          return walk(this.tests,
            ['Locate',
              note('Isolation','Far ends','Test receivers','Copper unpowered · fiber verified dark',
                'The plant team has disconnected these runs. Use the appropriate test receiver for each medium. Never look into a connector.'),
              [0,'Desk',c.tone,'Twisted pair carries an electrical tone. Compare the probe level across the cabinet and follow the strongest indication.',
                tone?rows.map(r=>r[0]+' '+r[1]).join(' · '):'No electrical tone'],
              [1,'Imaging',c.light,'An optical tracer sends visible light through the strand. Read the enclosed receiver indicator. Light does not establish a data rate.',
                light?fiber+' · red indicator':'No optical indication'],
              [2,c.desk,c.image,'Both runs have the same length. Record two distinct positions in the order desk, then imaging. A length test alone cannot identify the far end.']]
          );
        },
        diagram: table(['Port', 'Probe level', 'Enclosed detector'], rows),
        tests: [
          check('Copper trace', tone, tone ? 'Tone detected' : 'No tone', 'An electrical toner and an inductive probe identify a disconnected copper run. A length reading cannot uniquely identify two equally long cables.'),
          check('Optical trace', light, light ? 'Visible light detected' : 'No indicator', 'A visual fault locator sends visible light through short fiber. Use the detector provided. A tone probe hears no light.'),
          check('Panel record', distinct && c.desk === copper && c.image === fiber, distinct ? 'Desk ' + c.desk + ' · imaging ' + c.image : 'Incomplete or duplicate label',
            'If the tracers are ready, deploy them first. Read the highest level and the single red detector from the receiver panel. Give each run its own label.'),
        ],
      };
    },
  };
}

function rack(n) {
  const height = 2 + n % 3, first = 4 + n % 5, volts = n % 2 ? 230 : 120;
  const low = 35 + n, high = 55 + n;
  const rows = Array.from({ length: 14 }, (_,i) => 14 - i);
  const available = u => first <= u && u < first + height;
  return {
    ticket: 'Plan a rack installation without moving commissioned equipment. Verify the supply and room monitors before releasing the change.',
    facts: [['Enclosure', '14U. Bottom space is U1. The shelf rises ' + height + 'U from the mounting point. See the rack drawing for occupied units.'],
      ['Nameplate', volts + ' V AC only. Select the matching approved distribution feed. Power headroom and depth are verified.'],
      ['Room limit', low + '–' + high + '% relative humidity. Current value 71%. Use the facilities setpoint.'],
      ['Release', 'The room must have a signed fire suppression inspection. Facilities owns the inspection and all electrical work.']],
    fields: [number('base', 'Bottom unit', 1, 14, 1, first, 'U'),
      pick('supply', 'PDU feed', [[0,'Unassigned'],[120,'120 V'],[230,'230 V']], 0, volts),
      number('humidity', 'Room setpoint', 15, 85, 71, low + 8, '%'),
      toggle('inspection', 'Request and log inspection', false, true)],
    read(c) {
      const top = c.base + height - 1;
      const clashes = rows.filter(u => u >= c.base && u <= top && !available(u));
      const fit = top <= 14 && !clashes.length;
      return {
        get follow() {
          return walk(this.tests,
            ['Space and power',
              [0,'U'+c.base,'U'+top,'The mounting point counts as the first occupied unit. Check every unit through the top for overlap and stay inside the enclosure.',
                'Top = '+c.base+' + '+height+' − 1 = '+top],
              [1,c.supply+' V',volts+' V','Compare equipment input ratings with the installed supply before energizing it. A matching plug shape cannot establish voltage compatibility.']],
            ['Room',
              [2,c.humidity+'% RH',low+'–'+high+'% RH','Follow the specified humidity band. Dry conditions increase static risk and excessive humidity can create condensation risk.'],
              [3,'Facilities','Rack release','The fire protection system requires qualified inspection. Good temperature and humidity readings do not provide that approval.']]
          );
        },
        diagram: { type: 'rack', rows: rows.map(u => [u, available(u), u >= c.base && u <= top]) },
        tests: [
          check('Rack clearance', fit, top > 14 ? 'Beyond U14' : fit ? 'Fits U' + c.base + '–' + top : 'Occupied U' + clashes.join(', '),
            'A 2U shelf mounted at U5 occupies U5 and U6. Find consecutive unoccupied units. A total count alone is insufficient.'),
          check('Power compatibility', c.supply === volts, c.supply === volts ? 'Approved ' + volts + ' V' : 'Hold · feed ' + c.supply + ' V', 'Read the device nameplate and PDU voltage. An adapter does not convert the supply.'),
          check('Humidity', c.humidity >= low && c.humidity <= high, c.humidity + '% RH', 'Stay inside this room’s specified humidity range. Very dry air increases static risk. Excess moisture can contribute to condensation.'),
          check('Fire protection', c.inspection, c.inspection ? 'Facilities signed' : 'Inspection pending', 'Confirm the approved system is in service with facilities before turnover.'),
        ],
      };
    },
  };
}

function roof(n) {
  const mesh = n % 2 === 1, standard = n % 3 === 1 ? '802.11ax' : '802.11ac';
  const name = mesh ? 'Mesh' : 'Point to point';
  const key = mesh ? 'Enterprise' : 'Managed PSK';
  const cols = mesh ? ['West','North','East'] : ['Opposite roof'];
  const ch = [36,40,44,48][n % 4];
  return {
    ticket: 'Restore the roof radios after replacement. Keep every assigned peer joined through the handover test.',
    facts: [['Site ' + (n + 1), mesh ? 'Three neighboring mesh nodes around the mast. Peers relay each other’s traffic and need coverage in all directions.' : 'One dedicated bridge to a fixed antenna across the water. Use the focused antenna pair.'],
      ['Service', 'Provision the specified 5 GHz profile, ' + standard + ', channel ' + ch + '. The test controller enforces this profile for all peers.'],
      ['Enrollment', mesh ? 'Per-device identities through the authentication service.' : 'A managed pre-shared key is already installed at both ends.'],
      ['Survey', 'The weakest allowed reading is −70 dBm. A dip below this site’s limit causes a disassociation in the test.']],
    fields: [
      pick('mode', 'Link type', ['Ad hoc','Point to point','Mesh'], 'Ad hoc', name),
      pick('antenna', 'Antenna', ['Directional','Omnidirectional'], mesh ? 'Directional' : 'Omnidirectional', mesh ? 'Omnidirectional' : 'Directional'),
      pick('phy', 'Radio profile', ['802.11g','802.11ac','802.11ax'], '802.11g', standard),
      pick('channel', 'Primary', [36,40,44,48], ch === 36 ? 44 : 36, ch),
      pick('auth', 'Enrollment', ['Unmanaged','Managed PSK','Enterprise'], 'Unmanaged', key),
    ],
    read(c) {
      const aim = c.antenna === 'Directional';
      const levels = cols.map((_,i) => (mesh ? aim ? [-81,-54,-80][i] : -61 - i : aim ? -59 : -77) - (n % 4));
      const tune = c.phy === standard && c.channel === ch, auth = c.auth === key;
      const join = tune && auth && c.mode === name;
      const stable = levels.every(r => r >= -70);
      return {
        get follow() {
          return walk(this.tests,
            ['Join',
              [0,c.mode,cols.length+' peer'+(mesh?'s':''),'A point-to-point bridge joins two ends. Mesh participants can relay for several neighbors. Match the intended topology.'],
              [1,c.phy,'Channel '+c.channel,'Both radio protocol and channel must agree with the commissioning sheet before authentication can begin.'],
              [2,'Device',c.auth,'Individual enrollment and a managed shared key represent different trust models. Use the one supported at this site.']],
            ['Coverage',
              note('Antenna pattern',c.antenna,'Peers',cols.map((v,i)=>v+' '+levels[i]).join(' · ')+' dBm',
                'A directional pattern concentrates energy toward one peer. A cluster of peers around a mast may need coverage in several directions.'),
              [3,'Weakest peer','−70 dBm minimum','All assigned peers must stay joined. Evaluate the weakest reading as well as the configuration.',
                'Lowest '+Math.min(...levels)+' dBm']]
          );
        },
        diagram: table(['Peer', 'Worst dBm', 'Walk test'], cols.map((label,i) => [label, levels[i], !join ? 'No session' : levels[i] < -70 ? 'Disassociated' : 'Held'])),
        tests: [
          check('Topology', c.mode === name, c.mode, 'A dedicated bridge has two ends. Mesh peers forward through other peers. A local ad hoc group alone cannot supply either service here.'),
          check('Channel and profile', tune, c.phy + ' · ch ' + c.channel, 'Match the commissioning sheet. 802.11g uses 2.4 GHz. Both ac and ax can support this 5 GHz installation.'),
          check('Credentials', auth, c.auth, 'A shared secret and individual device enrollment require different profiles. No key entry is needed.'),
          check('All peers stay joined', join && stable, !join ? 'No association' : stable ? 'Held through test' : 'Disassociated at ' + Math.min(...levels) + ' dBm',
            'A directional antenna concentrates power along one bearing. An omnidirectional one can reach peers around the mast. Match the pattern to the required paths.'),
        ],
      };
    },
  };
}

function carrier(n) {
  const island = n % 2 === 1, call = !island || n % 4 === 1;
  const delay = call ? 140 : 800, usage = 7 + 4 * n;
  const plans = [
    ['LTE', !island, 51, 22, 9],
    ['Low orbit', true, 82, 38, 18],
    ['Geostationary', true, 626, 30, 11],
  ];
  const best = island ? call ? 1 : 2 : 0;
  const cap = Math.ceil(usage / 5) * 5;
  const available = plans.map(([name],i) => [i, name]);
  return {
    ticket: 'Order a backup link for a mobile clinic. Switch over during the cut drill and keep the whole service online through the end of the billing period.',
    facts: [['Survey', island ? 'Island · no cellular coverage. Clear view of the sky.' : 'Town · cellular coverage and clear view of the sky.'],
      ['Traffic', (call ? 'Voice and forms' : 'Batch records') + ' · RTT ≤ ' + delay + ' ms, at least 15 Mb/s, ' + usage + ' GB this period.'],
      ['Quote', 'Choose the cheapest working base plan. Add just enough 5 GB bundles for this period. No data is included.'],
      ['Cut drill', 'Keep the primary normally. Transfer automatically on path failure. The carriers use separate last miles.']],
    fields: [pick('link', 'Standby provider', available, best === 0 ? 2 : 0, best),
      number('units', 'Data bundles', 1, 16, 1, cap / 5),
      pick('trigger', 'Cutover', ['Manual','Always use backup','On primary loss'], 'Manual', 'On primary loss')],
    read(c) {
      const [name,up,ms,rate,cost] = plans[c.link];
      const works = up && ms <= delay && rate >= 15;
      return {
        get follow() {
          return walk(this.tests,
            ['Service',
              [0,name,delay+' ms limit','Check coverage before comparing delay and throughput. A service with high capacity can still miss the application’s latency limit.',
                up?'Minimum rate 15 Mb/s':'No coverage here'],
              [1,name,cost+' credits','Compare prices only among links that meet every application constraint. A cheaper unavailable carrier cannot cover an outage.']],
            ['Failover',
              [2,usage+' GB',c.units+' units','Usage is sold in blocks of 5 GB. Divide the total by five and round up to the next whole block when necessary.',
                c.units+' × 5 = '+c.units*5+' GB'],
              [3,'Primary lost',c.trigger,'The backup is metered for the outage. Switch on primary loss so the allowance remains available while the main link is healthy.']]
          );
        },
        diagram: table(['Carrier','RTT','Rate','Base cost'], plans.map(([link,seen,t,r,price]) => [link, seen ? t + ' ms' : 'No signal', r + ' Mb/s', price])),
        tests: [
          check('Application trial', works, !up ? 'No signal' : name + ' · ' + ms + ' ms · ' + rate + ' Mb/s',
            'A fast download can have a long round trip. The propagation distance to a high satellite matters to speech.'),
          check('Base cost', works && cost === plans[best][4], name + ' · ' + cost + ' credits', 'First remove plans with no coverage or excessive delay. Compare only the remaining bids.'),
          check('Usage allowance', c.units * 5 === cap, c.units * 5 + ' GB ordered for ' + usage + ' GB', 'Round the requirement up to complete bundles. A bit rate does not give a monthly allowance.'),
          check('Cutover policy', c.trigger === 'On primary loss', c.trigger, 'Use the backup only while the primary path is unhealthy.'),
        ],
      };
    },
  };
}

export const SITE_WORK = [
  {
    id: 'F61', title: 'The parts tray', district: 'data', tool: 'Connector tray', practical: 'connector-tray',
    on: ['1.5.dac','1.5.coax','1.5.st','1.5.rj11','1.5.rj45','1.5.ftype','1.5.bnc','5.2.term'],
    lesson: 'Start with the medium, then the fitting. RJ11 fits the phone line. RJ45 carries this Ethernet connection. Threaded F-type and bayonet BNC both carry coax signals. An ST bayonet terminates fiber.',
    experiment: 'Put the coax bayonet on the workstation run. Compare the third outlet with the rack link.',
    takeaway: 'A bayonet describes a locking mechanism. Identify the cable and optical or electrical signal before choosing the fitting.',
    notes: ['BNC ST DAC SFP', 'A twinax DAC has compatible transceiver ends fixed to a short copper cable. It connects two supported cages. A loose twisted-pair patch cable cannot plug directly into an SFP+ cage.'],
    trials: [
      [{ j2: 'BNC' }, 2, 'Put a BNC fitting on jack 3. Will that workstation come online?', 'BNC terminates coax. This desk uses twisted-pair Ethernet with an RJ45 plug.'],
      [{ dac: 0 }, 0, 'Remove the DAC and try a loose RJ45 cable. Does the analog phone line still pass?', 'The phone is a separate copper run. The rack cages now have no compatible ends.'],
    ],
    make: connectors,
  },
  {
    id: 'F62', title: 'Two unlabeled runs', district: 'ward', tool: 'Cable tracing receiver', practical: 'find-the-port',
    on: ['1.5.fiber','5.5.toner','5.5.vfl','3.1.physlog'],
    lesson: 'Identify the far end before changing a circuit record. A toner puts a traceable electrical signal onto idle copper. A visual fault locator sends visible light down a short, disconnected optical path.',
    experiment: 'Switch off the desk tracer. Look at the electrical receiver and the enclosed optical detector.',
    takeaway: 'Physical tracing supports the label. A matching length alone cannot identify two runs. Keep eyes away from optical connectors and follow the site’s isolation procedure.',
    notes: ['UTP TDR OTDR', 'Stray coupling may produce a weak indication on neighboring pairs. Compare levels across the row. A reflectometer measures distance to a change in the medium. The receiver here identifies an endpoint.'],
    trials: [
      [{ tone: 'Off' }, 1, 'Silence the electrical toner. Does the optical indication remain?', 'The receivers follow different media. Only the copper levels disappear.'],
      [{ light: 'Cable length only' }, 1, 'Both runs are 34 m. Can a length result light the far-end detector?', 'Length can narrow the search. The enclosed detector needs the optical test source to identify the specific port.'],
    ],
    make: trace,
  },
  {
    id: 'F63', title: 'Room for one shelf', district: 'data', tool: 'Rack elevation', practical: 'rack-plan',
    on: ['2.4.rack','2.4.volt','2.4.humid','2.4.fire'],
    lesson: 'A rack unit is 1.75 inches of height. A shelf uses consecutive units starting at its mounting point. Check voltage, room conditions and safety sign-off alongside available space.',
    experiment: 'Shift the shelf up one U. Check clearance and room conditions separately.',
    takeaway: 'A free slot does not establish readiness. Check the entire equipment envelope, power specification and facilities release.',
    notes: ['PDU PSU UPS', 'The power supply accepts only the listed input range. A power distribution unit provides outlets. A UPS supplies temporary power. Each has a distinct rating and job.'],
    trials: [
      [{ base: 5 }, 0, 'Move this 2U shelf from U4 to U5. Does the whole shelf fit?', 'U5 stays free. U6 belongs to commissioned equipment, leaving the top of the shelf in conflict.'],
      [{ supply: 230 }, 2, 'Change the proposed feed to 230 V. Is the room humidity still acceptable?', 'Humidity is independent of this proposed electrical change. The 120 V nameplate still prevents release.'],
    ],
    make: rack,
  },
  {
    id: 'F64', title: 'Across the water', district: 'public', tool: 'Rooftop link survey', practical: 'wifi-complaints',
    on: ['1.5.wifi','2.3.mesh','2.3.adhoc','2.3.p2p','2.3.psk','2.3.antenna','5.4.disas','5.4.cover'],
    lesson: 'A directional antenna puts more energy toward one bearing. A mesh mast may need to reach several directions. A station that leaves coverage can lose its association even with the right credentials.',
    experiment: 'Rotate the roof link to an omnidirectional pattern. Compare enrollment with the weakest survey level.',
    takeaway: 'Choose the topology, authentication profile and antenna pattern for the actual peers. A peer can join at first and still drop during a walk test.',
    notes: ['PSK IBSS MIMO RSSI', 'Ad hoc peers talk directly without a central AP. A point-to-point bridge joins two endpoints. A mesh can carry traffic across several peers. The received level is measured in dBm. A less negative number is stronger.'],
    trials: [
      [{ antenna: 'Omnidirectional' }, 3, 'Use the broad antenna instead of the focused pair. Will the far end stay joined?', 'The far end drops below this site’s −70 dBm threshold. The pattern spreads the same energy around the mast.'],
      [{ mode: 'Ad hoc' }, 1, 'Switch to ad hoc mode. Is the channel and radio profile check still good?', 'The radios are still tuned alike. The requested bridge function is missing.'],
    ],
    make: roof,
  },
  {
    id: 'F65', title: 'The last ferry', district: 'branch', tool: 'Carrier cut drill', practical: 'slow-line',
    on: ['1.5.cell','1.5.sat','5.4.thru','3.3.valid'],
    lesson: 'A cellular carrier needs local radio coverage. A satellite service needs a usable sky path. Round-trip delay, capacity and monthly consumption describe different constraints on either link.',
    experiment: 'Move voice to the high satellite and compare the rate and round-trip time with the contract.',
    takeaway: 'A link can fit a file transfer and still be a poor voice circuit. Check the service during failure and the cost of keeping it online.',
    notes: ['LTE WAN SLA ISP', 'RTT is the time out and back. Throughput measures data delivered each second. The allowance in GB covers all data for the billing period. Compare like units before ordering.'],
    trials: [
      [{ link: 2 }, 0, 'The geostationary service offers 30 Mb/s. Will it pass the town’s voice trial?', 'The rate clears the minimum, but the 626 ms round trip exceeds the 140 ms contract.'],
      [{ trigger: 'Manual' }, 0, 'Disable automatic transfer. Can the standby link itself still pass the application test?', 'The test runs directly on the available link. A manual policy leaves a gap in the separate cutover drill.'],
    ],
    make: carrier,
  },
];
