// The site survey is a small set of measured cells. The numbers model these
// rooms and devices, not universal propagation laws or a regulatory database.
import { walk, note } from './signals.js';
import { bars, check, number, pick, rate, table, toggle } from './instruments.js';

function channels(n) {
  const extra = n >= 6, heard = n % 2 ? 1 : 0;
  const plan = extra ? [1, 7, 13] : [1, 6, 11], near = plan[n % 3], far = plan[(n + 1) % 3], clean = plan[(n + 2) % 3];
  const channels = Array.from({ length: extra ? 13 : 11 }, (_, i) => i + 1);
  const width = [[20, '20 MHz'], [40, '40 MHz']];
  return {
    ticket: 'The station has two new 2.4 GHz access points. Keep them off each other and the fixed ticket radio. Only the ' + (heard ? 'platform' : 'lobby') + ' can hear the bus depot.',
    lesson: extra ? 'Use the local channel rules on this order. Here channel 13 is available and the planner requires six steps of separation. The 1, 6 and 11 example would fall one step short. Start where the most radios can be heard.' : null,
    facts: [['Fixed radios', 'Tickets on ' + near + ' · depot on ' + far + ' · both 20 MHz'],
      ['Local plan', 'Channels 1–' + channels.length + ' allowed. Use 20 MHz. Keep audible centers at least ' + (extra ? 'six' : 'five') + ' channel numbers apart. Reuse the depot channel only out of range.'],
      ['Survey display', 'Each bar shows the local guard band around its center, clipped to the local plan.']],
    fields: [
      pick('lobby', 'Lobby channel', channels, near, heard ? far : clean), pick('platform', 'Platform channel', channels, near, heard ? clean : far),
      pick('width', 'Both AP widths', width, 40, 20),
    ],
    read(c) {
      const span = c.width / 10;
      const row = (name, ch, w = 2) => [name, Math.max(0, ch - 1 - w), Math.min(channels.length - 1, ch - 1 + w), String(ch)];
      const overlaps = (x, y, w = 2) => Math.abs(x - y) < span + w + (extra ? 2 : 1);
      const result = (name, ch, others) => {
        const hits = others.filter(o => overlaps(ch, o[1], o[2])).map(o => o[0] + (ch === o[1] ? ' · same channel' : ' · overlap'));
        return check(name + ' survey', !hits.length, hits.join(', ') || 'Clear', 'At 20 MHz use the ' + plan.join(', ') + ' plan. Start where the most neighbors are audible. Reuse a channel only in a separated cell.');
      };
      return {
        get follow() {
          return walk(this.tests,
            ['Channel plan',
              note('Band','Channel 1','Channel '+channels.length,'5 MHz per center step',
                'A 20 MHz transmission occupies space on both sides of its center. This local plan leaves '+(extra?'six':'five')+' channel numbers between audible 20 MHz cells.'),
              [0,'Lobby','Platform','Wider channels take up space on both sides. Compare the bands on the survey against the 20 MHz order.'],
              [1,'Lobby '+c.lobby,'Platform '+c.platform,
                'The lobby hears Tickets'+(heard?'':' and Depot')+'. Check every audible neighbor as well as the other new radio.',
                'New centers '+Math.abs(c.lobby-c.platform)*5+' MHz apart'],
              [2,'Platform '+c.platform,'Tickets '+near,
                heard?'The platform also hears Depot on '+far+'. It needs separation from all three neighbors.':'Depot is out of range here. A frequency can be reused where its other cell is inaudible.']]
          );
        },
        diagram: { type: 'spectrum', first: 1, total: channels.length, step: 1, rows: [row('Tickets', near), row('Depot', far), row('Lobby', c.lobby, span), row('Platform', c.platform, span)], legend: '2.4 GHz · numbers mark center channels' },
        tests: [
          check('Channel width', c.width === 20, c.width + ' MHz', 'Wide channels consume more of this small band and leave less room for reuse. Follow the local 20 MHz plan.'),
          result('Lobby', c.lobby, [['Tickets', near], ...(!heard ? [['Depot', far]] : []), ['Platform', c.platform, span]]),
          result('Platform', c.platform, [['Tickets', near], ...(heard ? [['Depot', far]] : []), ['Lobby', c.lobby, span]]),
        ],
      };
    },
  };
}

function spectrum(n) {
  const six = n % 2 === 1, wide = n % 4 < 2;
  const radar = n % 3 === 0;
  const total = 8, bw = wide ? 80 : 40, count = bw / 20;
  const blocks = n < 4 ? 0 : 1;
  const offset = wide ? (radar && !six ? 0 : blocks * 4) : (radar && !six ? 0 : blocks * 4) + (n % 3 ? 2 : 0);
  const air = band => Array.from({ length: total }, (_, i) => (band === 6 ? 1 : 36) + i * 4);
  const blocked = (band, i) => band === 5 && radar && i >= 4 ? 'DFS hold' :
    band === 5 && six ? 'Busy' : i >= offset && i < offset + count ? 'Free' : 'Busy';
  const free = band => air(band).filter((ch, i) => blocked(band, i) === 'Free').join(', ') || 'none';
  const target = wide ? 250 : 140;
  return {
    ticket: 'A scan cart needs a clear bonded channel. Find a contiguous, aligned block with enough capacity. The cart is inside the tested cell throughout this survey.',
    facts: [['Client', (six ? 'Wi-Fi 6E on 5 or 6 GHz' : '5 GHz only') + ' · at least ' + target + ' Mb/s with WPA3 already set'],
      ['Free 20 MHz slots', '5 GHz · ' + free(5) + '  /  6 GHz · ' + free(6)],
      ['Site limits', 'Only the eight displayed slots per band are licensed for this installation. ' + (radar ? 'Radar hold on 5 GHz channels 52–64.' : 'DFS checks complete.')],
      ['Bonding', 'Each free slot adds 80 Mb/s in this test. Count blocks from the first displayed channel in groups of 1, 2 or 4.']],
    fields: [
      pick('band', 'Band', [[5, '5 GHz'], [6, '6 GHz']], six ? 5 : 6, six ? 6 : 5),
      pick('slot', 'First slot in survey', Array.from({ length: total }, (_, i) => [i, (i + 1) + ' · ch ' + air(5)[i] + ' / ' + air(6)[i]]), 1, offset),
      pick('width', 'Channel width', [[20, '20 MHz'], [40, '40 MHz'], [80, '80 MHz']], 20, bw),
    ],
    read(c) {
      const k = c.width / 20, slots = air(c.band), range = slots.slice(c.slot, c.slot + k);
      const aligned = c.slot % k === 0 && range.length === k;
      const fit = c.band === 5 || six;
      const used = range.map((_, i) => blocked(c.band, i + c.slot));
      const legal = aligned && !used.includes('DFS hold');
      const throughput = fit && legal ? used.reduce((t, a) => t + (a === 'Free' ? 80 : 0), 0) : 0;
      const rows = [0, 4].map(i => [i === 0 ? '1–4' : '5–8', ...slots.slice(i, i + 4).map((ch, j) =>
        (range.includes(ch) ? '◆ ' : '') + ch + ' ' + blocked(c.band, i + j))]);
      return {
        get follow() {
          return walk(this.tests,
            ['Spectrum',
              [0,six?'5 / 6 GHz client':'5 GHz client',c.band+' GHz','A free channel helps only if the cart supports that band. Check radio capability first.'],
              note('Bond width',c.width+' MHz','20 MHz slots',c.width+' ÷ 20 = '+k+' consecutive slots',
                'Count from the start of the band plan. The first slot of a bonded channel must be on a block boundary.'),
              [1,'Slot '+(c.slot+1),range.join(' + '),'Reject a partial or misaligned block. If any part is on radar hold, the entire bonded channel is unavailable.'],
              [2,'Spectrum survey','Selected block','One busy slot can affect a wider transmission. This order requires every occupied slot to be clear.',used.join(' · ')],
              [3,'Cart',target+' Mb/s','Only free slots contribute to this site’s measured rate. Recheck whether the resulting rate carries the scan.',
                used.filter(x=>x==='Free').length+' free × 80 Mb/s if usable']]
          );
        },
        diagram: table(['Slots', 'A', 'B', 'C', 'D'], rows),
        tests: [
          check('Radio support', fit, c.band + ' GHz · ' + (fit ? 'supported' : 'cart cannot associate'), 'A 5 GHz-only client cannot tune to 6 GHz. Wi-Fi 6E adds support for that band.'),
          check('Bonding and DFS', legal, !aligned ? 'Invalid block boundary' : used.includes('DFS hold') ? 'Radar hold' : '◆ ' + range.join(' + '),
            'Start a 40 MHz pair on slot 1, 3, 5 or 7. An 80 MHz block starts on 1 or 5. Avoid all channels on radar hold.'),
          check('Clear spectrum', legal && !used.includes('Busy'), !legal ? 'Block unavailable' : used.filter(x => x === 'Free').length + ' of ' + k + ' free',
            'Check every slot marked ◆. A wider channel can extend into an occupied block.'),
          check('Cart transfer', throughput >= target, rate(throughput), 'Divide the target by the measured rate per slot. Use enough adjacent free slots on a supported band.'),
        ],
      };
    },
  };
}

function roaming(n) {
  const labels = ['A', 'B', 'C', 'D', 'E', 'F'], locations = labels.map((v, i) => [i, 'Bay ' + v]);
  const row = n % 2, side = n % 4 < 2 ? 2 : 0, fixed = 2 - side + row * 3, seam = 1 + row * 3;
  const goal = side + row * 3, wall = n >= 4 ? 18 : 16;
  const distance = (a, b) => Math.abs(a % 3 - b % 3) + Math.abs(Math.floor(a / 3) - Math.floor(b / 3));
  const loss = (a, b) => 48 + 15 * distance(a, b) + ((a % 3 === side) !== (b % 3 === side) ? wall : 0);
  const powers = [10, 14, 18, 22].map(v => [v, v + ' dBm']);
  return {
    ticket: 'Calls drop along the concourse. Place one new access point. Cover all six bays in both directions and let a handset hear both radios at the handover. Limit leakage onto the street.',
    facts: [['Floor', 'A B C above D E F · fixed AP 1 in ' + labels[fixed] + ' at 14 dBm · handover in ' + labels[seam]],
      ['Walk test', '48 dB in the same bay, +15 dB per horizontal or vertical step. Crossing the partition at the ' + (side ? 'right' : 'left') + ' column adds ' + wall + ' dB.'],
      ['Handset', '14 dBm transmitter. Both directions need at least −67 dBm. Both APs share a network and use separate channels.'],
      ['Street', 'New AP must read at most −76 dBm outside. Loss to the street is 90 dB plus 6 dB per step from ' + labels[goal] + '.']],
    fields: [
      pick('mount', 'AP 2 ceiling mount', locations, fixed, goal), pick('power', 'AP 2 transmit power', powers, 22, 14),
    ],
    read(c) {
      const measurements = labels.map((name, i) => {
        const a = 14 - loss(fixed, i), b = c.power - loss(c.mount, i), back = 14 - loss(c.mount, i);
        const two = Math.min(b, back), best = Math.max(a, two);
        const active = i === fixed && i === c.mount ? '1+2' : i === fixed ? '1' : i === c.mount ? '2' : '';
        return { a, b, back, two, best, cell: [name, best + ' dBm', active, best >= -67] };
      });
      const poor = measurements.flatMap((v, i) => v.best < -67 ? [labels[i]] : []);
      const overlap = measurements[seam], outside = c.power - 90 - 6 * distance(goal, c.mount);
      return {
        get follow() {
          return walk(this.tests,
            ['Inside',
              note('Downlink','AP 2 · '+labels[c.mount],'Bay '+labels[seam],c.power+' − '+loss(c.mount,seam)+' = '+overlap.b+' dBm',
                'Subtract distance and wall losses from the selected AP power to estimate what the handset hears.'),
              note('Uplink','Handset','AP 2', '14 − '+loss(c.mount,seam)+' = '+overlap.back+' dBm',
                'The handset still transmits at 14 dBm. Raising the AP power helps only one direction. The weaker value limits this link.'),
              [0,'Six bays','Best two-way link','Take the weaker direction for each radio, then the stronger usable radio at each bay. Every bay needs at least −67 dBm.',
                measurements.map(x=>x.cell[0]+' '+x.best).join(' · ')+' dBm'],
              [1,'AP 1','AP 2','At the handover bay both cells must be usable. One strong cell is enough for coverage elsewhere.']],
            ['Outside',
              note('Street loss',labels[c.mount],labels[goal]+' wall','90 + 6 × '+distance(goal,c.mount)+' = '+(c.power-outside)+' dB',
                'Count the steps from the chosen mount to the outside wall. Moving inward adds loss.'),
              [2,c.power+' dBm','Street','A more negative reading is weaker. Keep this measurement at or below −76 dBm while preserving both directions indoors.']]
          );
        },
        diagram: { type: 'floor', cells: measurements.map(v => v.cell) },
        tests: [
          check('Two-way coverage', !poor.length, poor.length ? 'Weak bays ' + poor.join(', ') : 'All bays meet −67 dBm',
            'Each square shows the stronger usable link, limited by its weaker direction. Move the second AP across the partition. A louder AP cannot make a handset transmit louder.'),
          check('Handover in ' + labels[seam], Math.min(overlap.a, overlap.two) >= -67,
            'AP 1 ' + overlap.a + ' · AP 2 down ' + overlap.b + ' / up ' + overlap.back + ' dBm',
            'The handset must reach both cells in the handover bay. Compare the new AP’s downlink with the handset return signal.'),
          check('Street survey', outside <= -76, outside + ' dBm', 'A less negative number is stronger. Use the lowest power that allows the return path to work.'),
        ],
      };
    },
  };
}

function serviceSet(n) {
  const staff = 20 + n, guest = 80 + n, modern = n % 2 === 0;
  const name = ['HMN-Care', 'HMN-Fleet', 'HMN-Lab', 'HMN-Staff'][n % 4];
  const standard = modern ? 'WPA3 Enterprise' : 'WPA2 Enterprise';
  const tags = [staff, guest, 1];
  return {
    ticket: 'Replace an autonomous access point with a managed one. Keep the same staff network across the hall. Give visitors internet after sign-in and prevent access to staff or other guests.',
    facts: [['Existing AP', 'Managed by WLC · ' + name + ' · ' + standard + ' with 802.1X · radio ID …:a1'],
      ['Replacement', 'Controller profile applies both WLANs. Local mode only advertises setup. Radio ID …:b2. Staff VLAN ' + staff + '.'],
      ['Visitor policy', 'Guest VLAN ' + guest + ' has a restricted gateway with a captive portal. Only the AP can block peers within the same cell. Other VLANs are closed.']],
    fields: [
      pick('mode', 'AP management', ['Local', 'Controller'], 'Local', 'Controller'),
      pick('ssid', 'Staff network name', ['HMN-Care', 'HMN-Fleet', 'HMN-Lab', 'HMN-Staff', 'Setup'], 'Setup', name),
      pick('auth', 'Staff authentication', ['WPA2 Personal', 'WPA2 Enterprise', 'WPA3 Personal', 'WPA3 Enterprise'], 'WPA2 Personal', standard),
      pick('staff', 'Staff VLAN', tags, 1, staff), pick('guest', 'Guest VLAN', tags, staff, guest),
      toggle('isolate', 'Guest client isolation', false, true),
    ],
    read(c) {
      const joined = c.mode === 'Controller';
      const same = joined && c.ssid === name && c.auth === standard;
      const guestWeb = joined && c.guest === guest;
      const isolated = guestWeb && c.isolate;
      return {
        get follow() {
          return walk(this.tests,
            ['Staff',
              note('Advertisement','WLC','New AP',joined?c.ssid+' · '+c.auth:'Local setup only',
                'The controller distributes the wireless network name and authentication profile. The hardware radio ID stays unique.'),
              [0,'…:a1','…:b2','A saved profile expects the same network name and compatible security when the handset changes radios.'],
              [1,'Staff SSID','VLAN '+c.staff,'Association gets a client onto the air. Mapping the profile to the right wired network gets it to the staff service.']],
            ['Visitors',
              [2,'Guest SSID','VLAN '+c.guest,'The captive portal is reachable only through the guest gateway. It signs the visitor in for internet service.'],
              [3,'One visitor','Other devices','Within one cell a frame can pass straight between clients. Enable isolation on the AP and keep staff traffic in its assigned VLAN.',
                c.isolate?'Peer isolation on':'Peers can talk']]
          );
        },
        diagram: table(['Radio', 'Network', 'Security'], [['…:a1', name, standard], ['…:b2', joined ? c.ssid : 'Setup', joined ? c.auth : 'Local setup']]),
        tests: [
          check('Staff handover', same, !joined ? 'No WLC profile' : same ? 'Same ESS · different BSSID' : 'Saved profile rejected',
            'Join the wireless LAN controller (WLC). Match the SSID and enterprise security of the adjacent radio. A personal passphrase cannot provide individual 802.1X identities.'),
          check('Staff application', same && c.staff === staff, same ? 'Client on VLAN ' + c.staff : 'No staff association',
            'The security profile gets staff onto Wi-Fi. The WLAN must also deliver them to the staff VLAN.'),
          check('Visitor sign-in', guestWeb, !joined ? 'SSID absent' : guestWeb ? 'Portal → internet' : 'No portal on VLAN ' + c.guest,
            'Map visitors to the restricted gateway VLAN. A portal records acceptance before granting access.'),
          check('Guest isolation', isolated && c.staff === staff, !guestWeb ? 'Guest policy unavailable' : !c.isolate ? 'Guest peers reachable' :
            c.staff === guest ? 'Staff mapped to guest cell' : c.staff !== staff ? 'Staff VLAN mapping differs' : 'Guest peers and staff blocked',
            'Map staff and guests to the two intended VLANs so the gateway policy can separate them. Enable client isolation to prevent direct traffic between visitors on this AP.'),
        ],
      };
    },
  };
}

function airtime(n) {
  const carts = 12 + n, steer = 4 + n;
  const old = 3 + n % 2, fast = 6 + n % 3;
  const use24 = 80 - 4 * old - 6 * (carts - steer);
  const use5 = 80 - 3 * fast - 4 * steer;
  return {
    ticket: 'Telemetry stalls at the morning handover. Keep the legacy sensors on 2.4 GHz and steer enough dual-band carts onto 5 GHz to leave at least 20% idle airtime in both cells.',
    facts: [['2.4 GHz', old + ' fixed sensors at 4% airtime each, plus ' + use24 + '% background'],
      ['5 GHz', fast + ' fixed tablets at 3% each, plus ' + use5 + '% background'],
      ['Carts', carts + ' dual-band clients, each needs 6% on 2.4 GHz or 4% on 5 GHz for the same traffic.'],
      ['Controller', 'All carts comply with steering here. Background includes overhead. A second 5 GHz radio on the same channel shares its airtime.']],
    fields: [
      toggle('enabled', 'Advertise the 5 GHz WLAN', false, true),
      number('prefer', 'Carts steered to 5 GHz', 0, carts, 0, steer, 'carts'),
      pick('sensors', 'Sensor band', ['2.4 GHz', '5 GHz'], '5 GHz', '2.4 GHz'),
    ],
    read(c) {
      const moved = c.enabled ? c.prefer : 0;
      const low = c.sensors === '2.4 GHz';
      const a = use24 + (low ? 4 * old : 0) + 6 * (carts - moved);
      const b = use5 + (c.enabled ? 3 * fast : 0) + 4 * moved;
      return {
        get follow() {
          return walk(this.tests,
            ['Airtime',
              [0,c.sensors+' sensors',c.enabled?'5 GHz on':'5 GHz off','Count all fixed-band clients before balancing the dual-band ones. A radio that is off can look impressively idle.'],
              note('Steering',carts+' carts',moved+' moved', (carts-moved)+' remain on 2.4 GHz',
                'Move a cart once. Remove six percentage points of demand from 2.4 GHz and add four to 5 GHz for the same traffic.'),
              [1,'2.4 GHz','80% ceiling','Background, sensors and carts all contend for the same channel. The remaining idle time absorbs bursts.',
                use24+' + '+(low?old*4:0)+' + 6 × '+(carts-moved)+' = '+a+'%'],
              [2,'5 GHz','80% ceiling','The other band has its own limit. Steering too many carts can move the problem across the hall.',
                use5+' + '+(c.enabled?fast*3:0)+' + 4 × '+moved+' = '+b+'%']]
          );
        },
        diagram: bars('%', [['2.4 GHz demand', a, 80], ['5 GHz demand', b, 80]]),
        tests: [
          check('Client inventory', low && c.enabled, (low ? old : 0) + ' sensors · ' + (c.enabled ? fast : 0) + ' tablets · ' + carts + ' carts',
            'A quiet cell can be a failed cell. Check that both fixed client groups can associate before interpreting utilization.'),
          check('2.4 GHz reserve', low && a <= 80, (carts - moved) + ' carts · ' + (a > 100 ? (a - 100) + '% excess demand' : (100 - a) + '% idle'),
            'Subtract the background and sensors from 80%. Divide the remaining budget by the cost of each cart. Move the excess to 5 GHz.'),
          check('5 GHz reserve', c.enabled && b <= 80, c.enabled ? moved + ' carts · ' + (b > 100 ? (b - 100) + '% excess demand' : (100 - b) + '% idle') : 'WLAN off',
            'Steering everyone can move the bottleneck. Account for existing 5 GHz traffic too.'),
        ],
      };
    },
  };
}

export const RADIO = [
  {
    id: 'F16', title: 'On the same frequency', district: 'public', tool: 'Channel survey', practical: 'wifi-survey',
    on: ['2.3.g24', '2.3.overlap', '2.3.width', '5.4.chan', '5.4.wint', '5.5.wifi', '3.1.survey'],
    lesson: 'Nearby access points sharing a channel take turns. Partly overlapping channels can interfere without coordinating. In this 2.4 GHz plan, 1, 6 and 11 make three separated 20 MHz choices. Reuse one where the other transmitter is out of range.',
    experiment: 'Move the lobby one channel away from Tickets. Compare that overlap with using exactly the same channel. Widen both APs and inspect the bars.',
    takeaway: 'Plan for the radios a client can actually hear. A floor plan alone cannot show whether two cells interfere.',
    make: channels,
  },
  {
    id: 'F17', title: 'Room for a scan', district: 'clinic', tool: 'Bonded channel survey', practical: 'wifi-survey',
    on: ['2.3.g5', '2.3.g6', '2.3.reg', '2.3.width', '5.4.thru', '5.4.chan', '5.5.wifi'],
    lesson: 'Bonding joins adjacent 20 MHz slots into a wider channel. Every slot in the block must be usable. Dynamic frequency selection (DFS) protects radar users on some 5 GHz channels. A 6 GHz radio also needs compatible clients.',
    experiment: 'Move the first slot into the radar hold. Then switch bands. Compare regulatory clearance with whether this cart can even join.',
    takeaway: 'Check client bands, local channel permissions, measured occupancy and the required throughput before bonding spectrum.',
    make: spectrum,
  },
  {
    id: 'F18', title: 'Six bays, one call', district: 'voice', tool: 'Roaming walk test', practical: 'wifi-complaints',
    on: ['1.2.ap', '2.3.infra', '5.4.wsig', '5.4.cover', '5.4.roam', '3.1.survey', '5.5.wifi'],
    lesson: 'Receive power equals transmit power minus path loss. A signal of −60 dBm is stronger than −70 dBm. A phone must hear the AP and be heard in return. For a call to move between APs, their usable coverage must overlap.',
    experiment: 'Move AP 2 to the opposite row and turn it up to 22 dBm. Read both directions in the handover bay. Check whether turning up the AP helped the handset transmit.',
    takeaway: 'Fix placement before raising transmit power. The coverage map uses the weaker direction of each link, then shows the best usable link per bay.',
    make: roaming,
  },
  {
    id: 'F19', title: 'Two doors into the ward', district: 'ward', tool: 'WLAN controller', practical: 'wlan-setup',
    on: ['1.2.wlc', '2.3.bssid', '2.3.essid', '2.3.wpa2', '2.3.wpa3', '2.3.guest', '2.3.portal', '2.3.aptype', '4.1.guest', '4.3.dot1x'],
    lesson: 'The wireless controller gives several radios a shared network profile. A client sees the network name (SSID) and each radio’s distinct BSSID. Staff use individual identities. Guest sign-in and traffic isolation are separate controls.',
    experiment: 'Disable guest client isolation. Visitors can still sign in. Now restore it and put guests on the staff VLAN. Check which protections remain.',
    takeaway: 'A successful association proves little about access. Test staff mobility, visitor internet, visitor-to-staff access and peer isolation separately.',
    make: serviceSet,
  },
  {
    id: 'F20', title: 'The morning handover', district: 'ward', tool: 'Airtime scheduler', practical: 'wifi-complaints',
    on: ['2.3.steer', '2.3.g24', '2.3.g5', '5.4.cong', '5.4.bottle', '5.4.thru'],
    lesson: 'Wi-Fi devices on the same channel share time. A slower transmission occupies more airtime for the same data. Band steering encourages compatible devices onto a different radio so both groups have room for bursts.',
    experiment: 'Move every cart to 5 GHz. Compare the spare capacity on each band. Then switch off the high band and watch the client count.',
    takeaway: 'Plan airtime per cell with all users present. Check both bands after steering. A low utilization reading can hide disconnected clients.',
    make: airtime,
  },
];
