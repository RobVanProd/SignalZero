// Plant measurements. Rates and error counts here describe the site's repeatable
// load test. Link negotiation itself uses the same model as the 3D shift.
import { walk, note } from './signals.js';
import { negotiate } from '../engine/link.js';
import { bars, check, number, path, pick, rate, round, table, time, toggle } from './instruments.js';

function duplex(n) {
  const auto = 'Auto', f100 = '100 full', f10 = '10 full';
  const modes = [auto, f100, '100 half', f10, '10 half'];
  const peers = [[f100, auto], [auto, f100], [f10, auto], [f100, f10], [auto, f10], [f10, f100], [auto, auto], [f100, f100]][n];
  const names = ['Encoder', 'Recorder'];
  const port = mode => ({ speed: mode === auto ? 'auto' : +mode.split(' ')[0],
    duplex: mode === auto ? 'auto' : mode.split(' ')[1], caps: [10, 100, 1000] });
  const target = mode => mode === auto ? 800 : mode === f100 ? 80 : 8;
  return {
    ticket: 'A video wall drops frames or loses signal under load. Bring both switch ports up to the agreed full-duplex rates. You can only adjust the switch ends.',
    facts: names.map((name, i) => [name, peers[i] + ' · needs ' + rate(target(peers[i])) + ' both ways']).concat([
      ['Load test', '60 s simultaneous send and receive on certified Cat 6. Both ports support 10, 100 and 1000 Mb/s. Auto advertises all three.']]),
    fields: names.map((name, i) => pick('port' + i, 'Gi' + (i + 1) + ' · ' + name, modes, peers[i] === auto ? f100 : auto, peers[i])),
    read(c) {
      const links = peers.map((mode, i) => negotiate(port(c['port' + i]), port(mode)));
      const rows = [], tests = [];
      links.forEach((l, i) => {
        const errs = l.mismatch ? [48, 120] : [0, 0];
        for (const [name, mode] of [['Gi' + (i + 1), l.duplexA], [names[i], l.duplexB]]) {
          rows.push([name, l.up ? l.speed + ' ' + mode : 'Down', mode === 'half' ? errs[0] : 0, mode === 'full' ? errs[1] : 0]);
        }
        const mbps = !l.up ? 0 : round(l.speed * (l.mismatch ? 0.06 : l.duplexA === 'half' ? 0.38 : 0.94));
        tests.push(check(names[i] + ' stream', !l.mismatch && mbps >= target(peers[i]), !l.up ? 'No common speed' : rate(mbps) + ' each way',
          !l.up ? 'Match the peer speed first. A forced 10 and a forced 100 have no common speed.' :
          l.mismatch ? 'The half-duplex end counts late collisions. Its full-duplex peer sees damaged frames. Match a fixed 10/100 peer exactly. Use Auto at both ends where possible.' :
          'Both ends can agree on a mode too slow for the stream. Check what each advertises and what the user needs.'));
      });
      return {
        get follow() {
          return walk(this.tests, ...links.map((l,i) => [names[i],
            note('Link partners', 'Gi' + (i + 1), names[i], c['port'+i] + ' / peer ' + peers[i],
              'Two automatic ends advertise their capabilities. A fixed 10 or 100 Mb/s peer sends no duplex advertisement. The automatic end falls back to half duplex.'),
            [i, l.up ? l.duplexA + ' duplex' : 'No carrier', l.up ? l.duplexB + ' duplex' : 'No carrier',
              !l.up ? 'Two forced speeds must agree before a load test is possible.' : l.mismatch ?
                'One end waits its turn while the other transmits freely. Compare late collisions on the half-duplex side with damaged frames at its peer.' :
                'Both ends must agree. Compare simultaneous throughput in each direction with the wall’s minimum.',
              'Target ' + rate(target(peers[i])) + ' each way'],
          ]));
        },
        diagram: table(['End', 'Mb/s · mode', 'Late col.', 'CRC'], rows), tests,
      };
    },
  };
}

function copper(n) {
  const east = n % 2 === 0, fast = n % 4 < 2, noise = n % 3 !== 1;
  const plenum = !!(n % 2);
  const length = 68 + n * 3;
  const good = east ? 'East' : 'West';
  const trays = ['East', 'West'].map(name => [name, name === good ? length : 94 + n]);
  const material = fast ? 'Cat 6A' : 'Cat 5e';
  const cost = (cat, shield, jacket, metres) => ((cat === 'Cat 6A' ? 4 : 2) + +shield + +(jacket === 'CMP')) * metres;
  const budget = cost(material, noise, plenum ? 'CMP' : 'CMR', length) + 20;
  return {
    ticket: 'Admissions needs a certified line beside a lift motor. Replace the permanent link, terminate both ends and stay within the purchase order.',
    facts: [['Trays', trays.map(([name, m]) => name + ' ' + m + ' m').join(' · ') + ' · add 8 m of patch leads'],
      ['Specification', (fast ? '10 Gb/s' : '1 Gb/s') + ' copper · permanent link ≤90 m · channel ≤100 m. ' + (noise ? 'High EMI requires a bonded shield.' : 'Tray separated from power.')],
      ['Building', plenum ? 'Return-air space. Use CMP plenum cable.' : 'Vertical riser. CMR or CMP allowed.'],
      ['Order', budget + ' credits · per metre 2 for Cat 5e or 4 for Cat 6A, +1 for shielding and +1 for CMP. Existing far end is T568B.']],
    fields: [
      pick('tray', 'Cable tray', ['East', 'West'], east ? 'West' : 'East', good),
      pick('cat', 'Cable category', ['Cat 5e', 'Cat 6A'], 'Cat 5e', material),
      pick('shield', 'Screen', ['UTP', 'Shield · open', 'Shield · bonded'], 'Shield · open', noise ? 'Shield · bonded' : 'UTP'),
      pick('jacket', 'Jacket', ['CMR', 'CMP'], 'CMR', plenum ? 'CMP' : 'CMR'),
      pick('end', 'RJ45 punch-down', ['Split pair', 'T568A', 'T568B'], 'Split pair', 'T568B'),
    ],
    read(c) {
      const metres = trays.find(([name]) => name === c.tray)[1], reach = metres <= 90 && metres + 8 <= 100;
      const wire = c.end === 'T568B', clean = !noise || c.shield === 'Shield · bonded';
      const jacket = !plenum || c.jacket === 'CMP', bill = cost(c.cat, c.shield !== 'UTP', c.jacket, metres);
      const speed = reach && wire && clean ? c.cat === 'Cat 6A' ? 10000 : 1000 : 0;
      return {
        get follow() {
          return walk(this.tests,
            ['Cable',
              [0,c.tray+' tray','Patch leads','The fixed cable and the end-to-end channel have separate limits of 90 and 100 meters. Count the leads once.',
                metres+' + 8 = '+(metres+8)+' m'],
              [1,c.end,'T568B','Check the wire map and the pair test. A split pair can pass a continuity test while the neighboring signals interfere.'],
              [2,c.cat,fast?'10 Gb/s':'1 Gb/s','The category sets a speed target. The motor test also needs a clean signal. On a high-interference run this site requires a bonded screen.',
                c.shield+' · '+(clean?'clean':'interference')]],
            ['Order',
              note('Jacket',plenum?'Return air':'Riser',c.jacket,jacket?'Approved grade':'Insufficient fire rating',
                'This site requires CMP in a return-air space. The jacket rating is a building requirement, independent of line speed.'),
              [3,'Material bill',budget+' credits','Calculate the price per meter including shielding and jacket, then multiply by the length of the fixed run.',
                metres+' × '+(bill/metres)+' = '+bill]]
          );
        },
        diagram: table(['Certifier', 'Reading'], [['Wire map', wire ? '1–8 straight' : c.end === 'T568A' ? 'Crossover' : 'Continuity OK · split pair'],
          ['NEXT', c.end === 'Split pair' ? 'Excessive crosstalk' : 'Pass'], ['Motor running', clean ? 'Clean' : 'Noise bursts'], ['Channel', metres + 8 + ' m']]),
        tests: [
          check('Path length', reach, metres + ' m permanent', 'Choose the shorter tray. Count fixed cable and patch leads separately.'),
          check('Termination', wire, wire ? 'Straight through' : 'Wire map fails', 'Match T568B at both ends. A split pair can have continuity while losing the cancellation from twisting.'),
          check('Full-load test', speed >= (fast ? 10000 : 1000), speed ? rate(speed) + ' certified' : 'Certification failed',
            !clean ? 'A floating screen fails the noise test. Use the bonded system on a high-EMI run.' : 'After length and wire map pass, match the category to the speed. Cat 6A supports 10GBASE-T at 100 m.'),
          check('Jacket and cost', jacket && bill <= budget, (jacket ? 'Jacket permitted' : 'Plenum required') + ' · ' + bill + ' credits',
            'Budget for the whole permanent run. Match the jacket to the space and remove optional upgrades.'),
        ],
      };
    },
  };
}

function light(n) {
  const single = n % 2 === 1, flipped = n % 4 < 2, high = n >= 4;
  const length = single ? 1800 + 400 * n : 120 + 18 * n;
  const module = single ? 'LR · 1310 nm' : 'SR · 850 nm';
  const tx = high ? -1 : -4, span = round(length / 1000 * (single ? 0.4 : 3.5));
  // The line cards have their own operating window, deliberately tighter
  // than sensitivity and overload. Numbers are supplied by this site's sheet.
  const max = high ? -4 : -1, min = -10;
  return {
    ticket: 'Bring the imaging uplink back at 10 Gb/s. Match the installed far optic and keep receive power inside the local operating window with clean connectors.',
    facts: [['Plant', length + ' m of ' + (single ? 'OS2 single-mode' : 'OM4 multimode') + ' · duplex LC · SFP+ slots'],
      ['Remote Tx', module + ' · ' + tx + ' dBm · far receiver already within limits on the return strand'],
      ['Light path', 'Fiber loss ' + span + ' dB. Two connector pairs lose 1 dB total when clean. Contamination adds 6 dB. The tracer enters local socket ' + (flipped ? 'A' : 'B') + '.'],
      ['Receive target', min + ' to ' + max + ' dBm inclusive, including design margin. The pad sits on the receive strand only.']],
    fields: [
      pick('module', 'Local module', ['SR · 850 nm', 'LR · 1310 nm'], single ? 'SR · 850 nm' : 'LR · 1310 nm', module),
      pick('rx', 'Local receive socket', ['A', 'B'], flipped ? 'B' : 'A', flipped ? 'A' : 'B'),
      toggle('clean', 'Clean LC end faces', false, true),
      pick('pad', 'Optical attenuator', [[0, 'None'], [4, '4 dB'], [10, '10 dB']], 0, high ? 4 : 0),
    ],
    read(c) {
      const matched = c.module === module, crossed = c.rx === (flipped ? 'A' : 'B');
      const loss = round(span + (c.clean ? 1 : 7) + c.pad), level = round(tx - loss);
      const good = crossed && level >= min && level <= max;
      return {
        get follow() {
          return walk(this.tests,
            ['Light',
              [1,'Remote Tx','Local '+c.rx,'The two strands run in opposite directions. The socket illuminated by the remote transmitter must feed the local receiver.'],
              note('Loss budget',tx+' dBm','Receiver',span+' + '+(c.clean?1:7)+' + '+c.pad+' = '+loss+' dB',
                'Add the loss of the fiber, both connector pairs and any pad. Clean the end faces before choosing attenuation.'),
              [2,level+' dBm',min+' to '+max+' dBm','Subtract total loss in dB from power in dBm. Too little light prevents detection. Excess light can overload the receiver.',
                tx+' − '+loss+' = '+level+' dBm']],
            ['Data',
              [0,module,c.module,'A meter measures light. Both ends still need compatible signaling, wavelength and fiber.'],
              [3,'Imaging','Archive','Test a real transfer through both strands. Correct optics alone cannot prove polarity or receive power.']]
          );
        },
        diagram: path(['Remote Tx', tx + ' dBm', true], ['Span + LC', round(loss - c.pad) + ' dB', c.clean], ['Pad', c.pad + ' dB', true], ['Power meter', crossed ? level + ' dBm' : 'Dark', good]),
        tests: [
          check('Transceiver pair', matched, matched ? 'Matching optical standard' : 'Incompatible optics', 'Use SR with multimode fiber here. LR uses single-mode. Match both ends, wavelength and distance.'),
          check('Polarity', crossed, crossed ? 'Tx reaches Rx' : 'Tx faces Tx', 'Follow the tracer from the remote transmitter. That socket feeds your receiver.'),
          check('Receive margin', good && c.clean, !crossed ? 'No signal' : !c.clean ? 'Contamination' : level < min ? 'Too faint' : level > max ? 'Too strong' : 'Within window',
            'Clean the connectors. Subtract all losses in dB from transmit power in dBm. Only add a pad if the clean signal is too strong.'),
          check('Image transfer', matched && good && c.clean, matched && good && c.clean ? '10 Gb/s carrier · study copied' : 'No qualified link',
            'A light meter can see optical power even when the transceiver cannot decode the data. Confirm the application too.'),
        ],
      };
    },
  };
}

function power(n) {
  const cameras = 3 + n, ap = [30, 60, 90][n % 3], count = 4 + n % 4;
  const need = round(15.4 * cameras + ap * 2 + count * 15.4);
  const shelf = Math.ceil((need + 15) / 10) * 10;
  const borrowed = 30 * (2 + n % 2);
  return {
    ticket: 'Two new radios reboot at shift change. Keep the entire camera bank, all phones and both access points powered. Leave at least 15 W spare for a test port.',
    facts: [['Supply', shelf + ' W at the power sourcing equipment (PSE) · ' + count + ' fixed phones each reserve 15.4 W'],
      ['Critical', cameras + ' cameras each reserve 15.4 W. Both APs request ' + ap + ' W each at the switch.'],
      ['Auxiliary', 'A display bank reserves ' + borrowed + ' W. It has independent wall supplies if needed.'],
      ['Switch policy', 'Reserves the requested PSE class at startup. Rejects an over-budget bank. Per-port limits are separate.']],
    fields: [
      number('cams', 'Camera ports on PoE', 0, 12, cameras - 1, cameras),
      pick('standard', 'AP port capability', [[15.4, '802.3af · 15.4 W'], [30, '802.3at · 30 W'], [60, '802.3bt type 3 · 60 W'], [90, '802.3bt type 4 · 90 W']], 15.4, ap),
      pick('displays', 'Display supply', ['PoE', 'Wall'], 'PoE', 'Wall'),
    ],
    read(c) {
      const fixed = round(count * 15.4), cam = round(15.4 * c.cams), aux = c.displays === 'PoE' ? borrowed : 0;
      const total = round(fixed + cam + 2 * ap + aux), spare = round(shelf - total);
      const access = c.standard >= ap;
      return {
        get follow() {
          return walk(this.tests,
            ['Ports',
              [0,c.cams+' selected',cameras+' installed','Each camera reserves the full class allocation at startup. A missing device can make the budget look healthier.',
                c.cams+' × 15.4 W = '+cam+' W'],
              [1,c.standard+' W port',ap+' W radio','Check what a single switch port can offer before adding up the whole shelf. Both radios need that class.']],
            ['Supply',
              note('Fixed loads','Phones','Cameras',count+' × 15.4 + '+cam+' = '+round(fixed+cam)+' W',
                'Reserve power for the entire phone bank and the selected camera ports.'),
              note('Other loads','Two radios','Displays','2 × '+ap+' + '+aux+' = '+(2*ap+aux)+' W',
                'Wall-powered displays draw nothing from this switch. Both radio requests still count, even if a port cannot supply them.'),
              [2,shelf+' W available',total+' W requested','Keep at least 15 W free after every required device receives its allocation.',
                shelf+' − '+total+' = '+spare+' W']]
          );
        },
        diagram: bars('W', [['One radio', ap, c.standard], ['Phones + cameras', round(fixed + cam), shelf], ['All requested', total, shelf]]),
        tests: [
          check('Cameras', c.cams === cameras, c.cams + ' ports requested · ' + cam + ' W', 'Reserve one powered port per installed camera. Empty ports cannot replace a missing camera.'),
          check('Per-port class', access, (access ? 'Negotiated ' : 'Denied ') + ap + ' W per radio',
            'Match the requested power at the switch. A large total power supply cannot lift a single port above its supported standard.'),
          check('Cold start', spare >= 15 && access && c.cams === cameras, spare < 0 ? -spare + ' W over budget' : spare + ' W spare' + (!access ? ' · AP denied' : ''),
            'Add every PSE reservation and the required headroom. Move optional devices to their alternative supply.'),
        ],
      };
    },
  };
}

function rack(n) {
  const switches = 4 + n, watts = 90, side = 2 + n % 2;
  const left = side * watts + 25, right = (switches - side) * watts + 25;
  const critical = 160 + n * 40, minutes = 30 + (n % 4) * 15;
  const needs = critical * minutes / 60 / 0.8;
  const packs = Math.ceil(needs / 100);
  const air = n % 2 ? 'Rear' : 'Front';
  return {
    ticket: 'Split the test switches across two existing power strips. During an outage only the dispatch gateway must run on its UPS. Keep the cold aisle clear and order just enough battery packs.',
    facts: [['Normal load', switches + ' switches draw 90 W each. PDU A has ' + left + ' W available, B has ' + right + ' W.'],
      ['Gateway', critical + ' W · separate 600 W UPS · ' + minutes + ' minutes required'],
      ['Battery', 'Each new pack stores 100 Wh. Model 80% usable after conversion losses. Buy the minimum whole number.'],
      ['Rack', 'Cold aisle at the ' + air.toLowerCase() + '. Fan intake must be on the cold side. Hot aisle is 39 °C, cold aisle 21 °C.']],
    fields: [
      number('a', 'Switches on PDU A', 0, switches, switches, side),
      number('packs', '100 Wh battery packs', 0, 10, 0, packs),
      pick('intake', 'Fan intake', ['Front', 'Rear'], air === 'Front' ? 'Rear' : 'Front', air),
    ],
    read(c) {
      const a = c.a * watts, b = (switches - c.a) * watts;
      const runtime = c.packs * 100 * 0.8 / critical * 60;
      return {
        get follow() {
          return walk(this.tests,
            ['Rack',
              [0,'PDU A','PDU B','A switch draws its full 90 W from one strip. An overloaded strip cannot use the reserve of another.',
                c.a+' × 90 = '+a+' W · '+(switches-c.a)+' × 90 = '+b+' W'],
              [2,air+' cold aisle',c.intake+' intake','A fan facing the hot aisle draws exhaust back into the equipment. Check the inlet temperature.']],
            ['Outage',
              note('Usable energy',c.packs+' packs','80% efficiency',c.packs+' × 100 × 0.8 = '+c.packs*80+' Wh',
                'Watt-hours measure stored energy. Conversion losses leave only part of the battery rating available.'),
              [1,critical+' W load',minutes+' min target','Divide usable energy by the protected load and multiply by 60 for minutes. Buy the minimum whole pack count.',
                c.packs*80+' ÷ '+critical+' × 60 = '+round(runtime)+' min']]
          );
        },
        diagram: bars('W', [['PDU A', a, left], ['PDU B', b, right], ['UPS', critical, 600]]),
        tests: [
          check('PDU loading', a <= left && b <= right, 'A ' + (left - a) + ' W free · B ' + (right - b) + ' W free',
            'Calculate how many whole switches fit each strip. Enough capacity in total can still overload one strip.'),
          check('Runtime and cost', runtime >= minutes && c.packs === packs, time(runtime) + ' · ' + (c.packs * 80) + ' Wh usable',
            'Watts describe power. Watt-hours describe stored energy. Multiply watts by hours of service, divide by 80 usable Wh per pack and round up.'),
          check('Inlet temperature', c.intake === air, c.intake === air ? '21 °C' : '39 °C · recirculation', 'Draw air from the cold aisle and exhaust into the hot aisle. Use the rack plan to locate each.'),
        ],
      };
    },
  };
}

export const PLANT = [
  {
    id: 'F11', title: 'Clear the video wall', district: 'security', tool: 'Interface counters', practical: 'interface-evidence',
    on: ['2.2.speed', '2.2.duplex', '5.2.crc', '5.4.thru', '5.5.shint', '5.5.speed'],
    lesson: 'Full duplex carries traffic in both directions at once. On these older 10/100 links a forced peer stops negotiating. An automatic port can detect its speed yet fall back to half duplex. Look at counters on both ends under load.',
    experiment: 'Change Gi1 to Auto and watch the late collisions. Now force 10 full. Compare a slow link with a down link.',
    takeaway: 'Carrier can stay up through a duplex mismatch. Compare errors on both ends over the same interval, then repeat the load test after the repair.',
    make: duplex,
  },
  {
    id: 'F12', title: 'When the lift starts', district: 'clinic', tool: 'Cable certifier', practical: 'cable-bench',
    on: ['1.5.eth', '1.5.plenum', '1.5.rj45', '5.2.cat', '5.2.shield', '5.2.xtalk', '5.2.emi', '5.2.term', '5.5.tester'],
    lesson: 'Twisting pairs helps reject noise. Splitting a pair defeats that even when every pin has continuity. Nearby motors add electromagnetic interference (EMI). Cable category, length, bonding and the fire rating of the jacket each solve different problems.',
    experiment: 'Swap the punch-down for a split pair. Compare the wire map and near-end crosstalk (NEXT). Restore it, then leave the shield open during the motor test.',
    takeaway: 'Test during the reported disturbance. A simple continuity test can miss a cable that fails with data or nearby equipment running.',
    make: copper,
  },
  {
    id: 'F13', title: 'A light at the other end', district: 'data', tool: 'Optical power meter', practical: 'link-parts',
    on: ['1.5.fiber', '1.5.sfp', '1.5.lc', '5.2.mode', '5.2.atten', '5.2.txrx', '5.2.xmis', '5.2.xsig'],
    lesson: 'One fiber transmits and its partner receives. Match the optical standard at both ends. Power is measured in dBm. Each loss in dB subtracts from the level. A receiver can be overloaded as well as starved of light.',
    experiment: 'Add 10 dB of attenuation, then swap the receive strand. What is the difference between a weak reading and a dark strand?',
    takeaway: 'Check polarity, matching optics, connector condition and power margin before replacing an entire fiber span.',
    make: light,
  },
  {
    id: 'F14', title: 'Lights out at roll call', district: 'public', tool: 'PoE allocation', practical: 'poe-budget',
    on: ['2.4.load', '5.2.budget', '5.2.poestd', '5.5.shpower'],
    lesson: 'Power over Ethernet (PoE) supplies a device through its network cable. Each port has a limit. The whole switch has another. Plan with power reserved at the switch because some of that energy is lost in the cable.',
    experiment: 'Restore the display bank to PoE. Then switch it back to wall power and lower just the AP port class. Compare total and per-port failures.',
    takeaway: 'A cold start can reveal power shortages that average draw hides. Check the device class and the total budget with all required loads present.',
    make: power,
  },
  {
    id: 'F15', title: 'Keep dispatch breathing', district: 'voice', tool: 'Rack power planner', practical: 'rack-plan',
    on: ['2.4.air', '2.4.ups', '2.4.pdu', '2.4.load', '2.4.temp', '3.1.rackd'],
    lesson: 'A power distribution unit (PDU) divides a feed among devices. An uninterruptible power supply (UPS) stores energy for outages. A rack also needs a path for cool air in and hot air out.',
    experiment: 'Double the battery count. Observe which number changes. Then move a switch from A to B and compare the two power limits.',
    takeaway: 'Size distribution for simultaneous load, batteries for the time needed on backup power and airflow for the actual equipment orientation.',
    make: rack,
  },
];
