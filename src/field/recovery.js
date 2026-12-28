// Independent time and data-loss budgets, restored data checks, caching, and
// fault drills. Durations belong to the quoted service contracts in each order.
import { walk, note } from './signals.js';
import { address, bars, check, number, path, pick, round, table, time, toggle } from './instruments.js';

function continuity(n) {
  // Type, minutes until ready, cost, recovery time objective. A cold site has to be equipped first.
  // Recovery teams always need ten more minutes for validation.
  const sites = [['Cold', 7200, 12, 10080], ['Warm', 480, 40, 720], ['Hot', 4, 95, 19]];
  const span = t => [[Math.floor(t / 1440), ' days'], [Math.floor(t % 1440 / 60), ' h'], [t % 60, ' min']]
    .filter(([v]) => v).map(([v, unit]) => v + unit).join(' ');
  const sync = [[60, 1], [30, 2], [15, 4], [5, 12]];
  const site = sites[n % 3], interval = sync[(n + 2) % 4];
  const rto = site[3], rpo = interval[0], budget = site[2] + interval[1];
  return {
    ticket: 'The planning team needs a recovery contract. Meet both service targets with a remote site and a copy schedule. Prove the plan with a real restore in an isolated exercise.',
    facts: [['Limits', 'At most ' + span(rpo) + ' of records lost. Users need service back within ' + span(rto) + '. Budget ' + budget + ' credits.'],
      ['Site · ready time / cost', sites.map(([type, t, price]) => type + ' ' + span(t) + ' / ' + price).join(' · ')],
      ['Copies · interval / cost', sync.map(([t, price]) => t + ' min / ' + price).join(' · ')],
      ['Assumptions', 'Completed remote copies exactly one interval apart. Failure just before the next copy. Site activation includes buying missing equipment and loading data. Allow 10 more minutes to validate the app.']],
    fields: [
      pick('site', 'Alternate facility', sites.map(s => s[0]), 'Cold', site[0]),
      pick('interval', 'Remote copy interval', sync.map(([t]) => [t, t + ' min']), 60, interval[0]),
      pick('exercise', 'Recovery exercise', ['Tabletop', 'Isolated restore'], 'Tabletop', 'Isolated restore'),
    ],
    read(c) {
      const [, boot, cost] = sites.find(s => s[0] === c.site);
      const total = cost + sync.find(s => s[0] === c.interval)[1], ready = boot + 10;
      const drill = c.exercise === 'Isolated restore';
      return {
        get follow() {
          return walk(this.tests,
            ['Service targets',
              [0,'Last good copy','RPO '+span(rpo),'If the site fails just before the next copy, almost the entire interval can be lost. The recovery point objective limits that gap.'],
              [1,c.site,'RTO '+span(rto),'Boot time ends when the standby starts. The recovery time objective ends when staff can actually use the service.',
                span(boot)+' + 10 min = '+span(ready)]],
            ['Acceptance',
              [2,c.site,'Copy schedule','Budget for two separate resources. Faster startup and more frequent copies address different risks.',
                cost+' + '+(total-cost)+' = '+total+' credits'],
              [3,c.exercise,'Test transaction','Talking through a plan can find gaps in ownership. Replaying a transaction after an isolated restore tests whether the application and records work together.']]
          );
        },
        diagram: bars('min', [['Data age', c.interval, rpo], ['Service return', ready, rto]]),
        tests: [
          check('Recovery point', c.interval <= rpo, span(c.interval) + ' at risk', 'The recovery point objective (RPO) limits the age of recoverable data. Consider a failure just before a copy completes.'),
          check('Recovery time', ready <= rto, span(ready) + ' to usable service', 'The recovery time objective (RTO) includes activation and validation. A hotter site has more already running.'),
          check('Contract cost', total <= budget, total + ' / ' + budget + ' credits', 'Add the two prices. Choose the least expensive facility and copy schedule that still meet both limits.'),
          check('Restore proof', drill, drill ? 'Sample transaction replayed' : 'Discussion only', 'A tabletop checks roles and decisions. A restore exercise measures whether data loads and service actually returns.'),
        ],
      };
    },
  };
}

function chain(n) {
  const full = 100 + 20 * n, changed = 15 + n * 5, count = 2 + n % 4;
  const bad = n % 2 !== 0;
  const speed = 5 + n, diff = changed * count - 5; // Data changed twice is stored once.
  const target = bad ? diff : changed * count;
  const limit = Math.ceil((full + target) / speed) + 6;
  const date = k => String(k * 2).padStart(2, '0') + ':00';
  return {
    ticket: 'Recover the patient index to its last valid state before the failure. Restore a full backup and the required changes in order. Validate the result before releasing the service.',
    facts: [['Full backup', '00:00 · ' + full + ' GB · taken before any changes. Link restores ' + speed + ' GB/min.'],
      ['Incrementals', count + ' files, one every 2 hours from 02:00 through ' + date(count) + '. Each holds ' + changed + ' GB since its predecessor. ' + (bad ? 'The 02:00 file fails integrity checks.' : 'All passed integrity checks.')],
      ['Differential', 'One complete set of changes since 00:00, taken at ' + date(count) + ' · ' + diff + ' GB · ' + (bad ? 'verified.' : 'fails integrity checks.')],
      ['Failure', date(count).replace(':00', ':15') + ' · RPO 15 min · RTO ' + limit + ' min including 5 min to test a chart. Read one file at a time.']],
    fields: [
      toggle('full', 'Load full backup first', false, true),
      pick('type', 'Follow-up set', ['None', 'Incremental chain', 'Differential'], 'None', bad ? 'Differential' : 'Incremental chain'),
      number('through', 'Incrementals from 02:00 in order', 0, count, 0, bad ? 0 : count, 'files', 'Used only for the incremental chain.'),
      toggle('test', 'Open and check a chart', false, true),
    ],
    read(c) {
      const chain = c.type === 'Incremental chain', useDiff = c.type === 'Differential';
      const files = chain ? c.through : 0;
      const corrupted = bad ? files > 0 : useDiff;
      const loaded = c.full && !corrupted;
      const last = useDiff ? count : files;
      const age = (count - last) * 120 + 15;
      const gb = (c.full ? full : 0) + (useDiff ? diff : files * changed);
      const duration = gb / speed + (c.test ? 5 : 0);
      return {
        get follow() {
          return walk(this.tests,
            ['Restore',
              note('Base image','00:00','Restore volume',c.full?full+' GB selected':'No full backup',
                'Each change file assumes a base. A differential contains all changes since the full backup, while each incremental depends on the preceding state.'),
              [0,c.type,'Patient index','Apply the chosen changes to the full image in order. One unreadable incremental breaks the remainder of that chain.',
                useDiff?'One differential':files+' incremental files'],
              [1,'Last record','RPO 15 min','Each missing two-hour interval adds 120 minutes of lost work. Include the 15 minutes between the last backup and the failure.',
                (count-last)+' × 120 + 15 = '+age+' min'],
              [2,speed+' GB/min',limit+' min limit','Divide the restored volume by the transfer rate, then allow five minutes for the staff test. A copy on disk is not yet a validated service.',
                gb+' ÷ '+speed+' + '+(c.test?5:0)+' = '+round(duration)+' min']]
          );
        },
        diagram: path(['Base', c.full ? '00:00' : 'Missing', c.full], ['Changes', corrupted ? 'Unreadable' : useDiff ? 'Since full' : files + ' files', loaded && last === count],
          ['Restored', loaded ? date(last) : 'Failed', loaded && age <= 15], ['User test', c.test && loaded ? 'Chart OK' : 'Pending', c.test && loaded]),
        tests: [
          check('Restore chain', loaded, !c.full ? 'No base image' : corrupted ? (useDiff ? 'Differential unreadable' : 'Broken incremental chain') : gb + ' GB to read',
            'Start from the full copy. Every incremental through the target time must be readable. A readable differential can replace the whole chain after the full backup.'),
          check('Last valid record', loaded && age <= 15, loaded ? time(age) + ' lost' : 'No valid data set',
            'Work backward from the time of failure. Restore changes through the final pre-failure copy.'),
          check('Validated service', loaded && c.test && duration <= limit, !loaded ? 'Restore failed' : !c.test ? 'No user test' : time(duration) + ' of ' + limit + ' min',
            'Divide the total GB by the restore rate. Include a validation transaction in elapsed time. Count the full backup and every change file you load.'),
        ],
      };
    },
  };
}

function failover(n) {
  const old = 600 + n * 60, rto = 65 + n * 15, probe = 5 + n;
  const record = '203.0.113.' + (55 + n * 3), standby = '203.0.113.' + (56 + n * 3);
  // An update at the beginning of the incident cannot recall an old cached answer.
  return {
    ticket: 'Rehearse losing the primary booking site. Clients use DNS to find the standby after promotion. Meet the worst-case recovery target without promoting on a single missed probe.',
    facts: [['Sites', 'Primary ' + record + ' · passive replica ' + standby + ' · data already synchronized'],
      ['Detection', 'Probe every ' + probe + ' s. Fail just after a probe. Promotion and DNS publication take another 15 s.'],
      ['DNS', 'Original TTL ' + old + ' s. A change made a day ahead has time to propagate. A change at failure leaves old entries alive. Minimum TTL 20 s.'],
      ['Target', 'All clients by ' + rto + ' s. Allow a cache to refresh immediately before publication. Two or more misses required.']],
    fields: [
      number('misses', 'Misses before promotion', 1, 8, 1, 2),
      number('ttl', 'New TTL', 20, 3600, old, 30, 's'),
      pick('when', 'Apply lower TTL', ['On failure', 'One day ahead'], 'On failure', 'One day ahead'),
      address('dest', 'Publish after promotion', record, standby),
    ],
    read(c) {
      const detect = probe * c.misses, online = detect + 15;
      const wait = c.when === 'On failure' ? old : c.ttl;
      const worst = online + wait, right = c.dest === standby;
      return {
        get follow() {
          return walk(this.tests,
            ['Promotion',
              [0,'Health probe',c.misses+' misses','A single missed sample can be noise. Count consecutive failures to avoid an unnecessary switch.',
                probe+' s × '+c.misses+' = '+detect+' s detection'],
              [1,'Primary','Standby','Add 15 seconds for promotion. The new authoritative answer must direct users to the ready replica.',
                detect+' + 15 = '+online+' s']],
            ['Cached client',
              note('TTL in force',c.when,'Old answer',wait+' seconds',
                'Changing the TTL cannot recall an answer already in a cache. Lower it far enough ahead for earlier answers to expire.'),
              [2,'Promotion','Last client','The last client could have refreshed the old address just before the record moved. Include that full wait in the worst case.',
                online+' + '+wait+' = '+worst+' s']]
          );
        },
        diagram: table(['Event', 'Since outage'], [['Primary lost', '0 s'], ['Failure detected', detect + ' s'], ['Replica promoted', online + ' s'],
          ['Last cache refresh', worst + ' s'], ['Booking', right ? 'HTTP 200' : 'Timeout']]),
        tests: [
          check('Single missed probe', c.misses >= 2, c.misses === 1 ? 'False promotion' : 'Primary retained', 'Allow at least one transient miss. Detection time grows with the number of probes.'),
          check('Standby mapping', right, 'Authoritative A · ' + c.dest, 'Publish the standby address only after it is able to accept writes.'),
          check('Worst client', right && worst <= rto, right ? worst + ' s / ' + rto + ' s' : 'Still on failed site',
            'Add the detection interval, promotion time and worst cached TTL. Lower TTL early enough for every older answer to expire before the drill.'),
        ],
      };
    },
  };
}

function redundancy(n) {
  const base = '10.' + (180 + n) + '.8.', vip = base + (n % 2 ? 254 : 1);
  const backup = 90 + n * 3, active = backup + 12 + n;
  return {
    ticket: 'Keep the same default gateway when the active router loses its WAN uplink. Return to the preferred path after repair without changing any desk settings during the drill.',
    facts: [['Segment', base + '0/24 · virtual IP ' + vip + ' · East ' + base + '2 · West ' + base + '3'],
      ['First-hop group', 'East priority ' + active + ' · West ' + backup + '. Both use the virtual IP. Highest priority wins. Ties fail the plan.'],
      ['Failure', 'East remains on the LAN after its WAN fails. Tracking subtracts the configured amount from East during that failure.'],
      ['Preemption', 'Enabled on West already. A higher-priority router needs preemption to reclaim an active role from a live peer.']],
    fields: [
      address('gw', 'Desk default gateway', base + '2', vip),
      toggle('track', 'Track East WAN', false, true),
      number('subtract', 'Priority decrement', 1, 80, 5, active - backup + 1),
      toggle('preempt', 'East preemption', false, true),
    ],
    read(c) {
      const down = active - (c.track ? c.subtract : 0);
      const cut = down < backup ? 'West' : 'East', back = c.preempt ? 'East' : cut;
      const via = name => c.gw === base + '2' ? 'East' : c.gw === base + '3' ? 'West' : c.gw === vip ? name : 'None';
      return {
        get follow() {
          return walk(this.tests,
            ['Default route',
              [0,'Desk',c.gw,'Clients use one virtual address. The router currently answering for that address can change without a client edit.'],
              [1,'East '+down,'West '+backup,'When the WAN fails the LAN may remain up. Track the WAN and lower East enough for West to have strictly higher priority.',
                active+' − '+(c.track?c.subtract:0)+' = '+down],
              [2,'East repaired',back+' active','East regains its normal priority. Preemption lets it take the active role back from a working peer.',
                c.preempt?'Preemption enabled':'Preemption off']]
          );
        },
        diagram: table(['Stage', 'East / West', 'Active', 'Desk uses'],
          [['Normal', active, 'East'], ['East WAN lost', down, cut], ['Restored', active, back]].map(([stage, pri, name]) => [stage, pri + ' / ' + backup, name, via(name)])),
        tests: [
          check('Virtual gateway', c.gw === vip, 'Next hop ' + c.gw, 'Point clients at the group’s virtual IP. A physical address pins the desk to one router.'),
          check('Uplink failure', via(cut) === 'West' && cut === 'West', down === backup ? 'Priority tie' : via(cut) + ' selected',
            'Track the failing uplink. Subtract more than the normal priority difference so the healthy peer has strictly higher priority.'),
          check('Return to East', back === 'East' && via(back) === 'East' && cut === 'West', cut !== 'West' ? 'Failover never occurred' : back + ' active · desk via ' + via(back),
            'After recovery East regains its priority. Enable preemption there if the plan requires it to reclaim the active role.'),
        ],
      };
    },
  };
}

function reliability(n) {
  const failures = 3 + n % 3, typical = 35 + n * 5;
  const durations = Array.from({ length: failures }, (_, i) => typical + 10 * i);
  const uptime = failures * (220 + 20 * n), repair = durations.reduce((a, b) => a + b, 0) / failures;
  const mean = uptime / failures, limit = (repair - (n % 2 === 0 ? 10 : 25)) * failures;
  const changes = [['Unchanged', 0, 0], ['Remote reset', 12, 1], ['Local spare', 28, 3], ['Both', 40, 4]];
  const choice = changes.find(([, gain]) => (repair - gain) * failures <= limit);
  return {
    ticket: 'Complete the reliability report for the dispatch circuit. Fund the least expensive change that keeps the next period within the downtime budget. Repeat the observed failures to test the proposal.',
    facts: [['Closed incidents', durations.map((d, i) => 'T' + (i + 1) + ' · ' + d + ' min').join('  /  ')],
      ['Metered uptime', uptime + ' operating hours excluding repairs. Each ticket is one independent service failure.'],
      ['Proposal', 'Remote reset saves 12 min per repair for 1 credit. Local spare saves 28 min for 3. Both save 40 for 4. No repair can take less than 5 min.'],
      ['Downtime limit', limit + ' min total across the repeated incidents. Report the original means, then test the new plan.']],
    fields: [
      number('mean', 'Observed MTBF', 1, 2000, 100, mean, 'h'), number('repair', 'Observed MTTR', 1, 240, 20, repair, 'min'),
      pick('change', 'Recovery investment', changes.map(r => r[0]), 'Unchanged', choice[0]),
    ],
    read(c) {
      const [, gain, price] = changes.find(r => r[0] === c.change);
      const times = durations.map(d => Math.max(5, d - gain)), total = times.reduce((a, b) => a + b, 0);
      return {
        get follow() {
          return walk(this.tests,
            ['Past incidents',
              [0,uptime+' hours',failures+' failures','Divide operating hours by the number of failures to find the observed mean time between failures. Keep repair time separate.',
                uptime+' ÷ '+failures+' = '+mean+' h'],
              [1,'Repair log',failures+' repairs','Add only the repair minutes, then divide by the number of repairs. This average describes downtime per repair.',
                '('+durations.join(' + ')+') ÷ '+failures+' = '+repair+' min']],
            ['Next period',
              [2,c.change,limit+' min','Apply the saving to each incident separately. The mandatory five-minute check prevents any one repair from becoming arbitrarily short.',
                times.join(' + ')+' = '+total+' min'],
              [3,price+' credits','Minimum spend','Compare prices only among plans that meet the downtime budget. The largest time saving may cost more than this service requires.']]
          );
        },
        diagram: table(['Incident', 'Before', 'Proposed outage'], times.map((t, i) => ['T' + (i + 1), time(durations[i]), time(t)])),
        tests: [
          check('Time between failures', c.mean === mean, 'Report implies ' + c.mean * failures + ' operating hours',
            'Divide measured uptime by the failure count for mean time between failures. Leave downtime out of the numerator.'),
          check('Mean repair time', c.repair === repair, 'Report implies ' + c.repair * failures + ' repair minutes',
            'Add the observed repair times in minutes and divide by the number of completed repairs.'),
          check('Downtime budget', total <= limit, total + ' / ' + limit + ' min · new MTTR ' + round(total / failures) + ' min',
            'Apply the proposed savings to each incident with the minimum time floor. Count all resulting outage minutes.'),
          check('Minimum spend', price <= choice[2] && total <= limit, price + ' credits', 'Compare the qualifying investments by cost. Faster repair reduces downtime even at an unchanged failure rate.'),
        ],
      };
    },
  };
}

export const RECOVERY = [
  {
    id: 'F36', title: 'Two clocks for a disaster', district: 'branch', tool: 'Recovery planner', practical: 'dr-plan',
    on: ['3.3.rpo', '3.3.rto', '3.3.cold', '3.3.warm', '3.3.hot', '3.3.tabletop', '3.3.valid'],
    lesson: 'The recovery point objective (RPO) limits how much recent work can be lost. The recovery time objective (RTO) limits time without service. A cold site needs equipment and setup, a warm site is partially ready and a hot site can activate quickly.',
    experiment: 'Buy a hot site and a 60-minute copy schedule. Change only the copy interval to 5 minutes. Compare the two limits and the bill.',
    takeaway: 'Fast activation and fresh data solve different problems. Use a restore test to validate both, including time for users to check the application.',
    make: continuity,
  },
  {
    id: 'F37', title: 'The missing hours', district: 'clinic', tool: 'Restore sequence', practical: 'dr-plan',
    on: ['3.1.backup', '3.3.rpo', '3.3.rto', '3.3.valid', '4.1.cia'],
    lesson: 'A full backup is a base image. An incremental contains changes since the prior backup. A differential contains all changes since the full backup. Both approaches need a valid base, enough time to load the data and an application check.',
    experiment: 'Leave off the final incremental. Compare data loss with time saved. Try the differential instead and check whether it can be read.',
    takeaway: 'A missing incremental breaks that chain. Compare the latest valid recovery point and the time each usable restore path takes.',
    make: chain,
  },
  {
    id: 'F38', title: 'The last cached address', district: 'public', tool: 'Failover timeline', practical: 'dr-plan',
    on: ['3.3.ap', '3.3.valid', '3.3.rto', '3.4.a', '3.4.recur', '3.2.avail'],
    lesson: 'In an active-passive deployment, a standby takes over when the primary fails. Clients may keep a DNS answer until its time to live (TTL) expires. Time to detect, promote and redirect the last cache all contribute to the outage.',
    experiment: 'Set the TTL to 20 seconds only at failure. Compare the promotion time with the last cache refresh. Then apply the change a day earlier.',
    takeaway: 'Rehearse the slowest client as well as the first successful request. Lowering a TTL cannot revoke an answer already in use.',
    make: failover,
  },
  {
    id: 'F39', title: 'One address, two routers', district: 'ward', tool: 'Gateway redundancy', practical: 'two-routers',
    on: ['2.1.fhrp', '2.1.vip', '5.3.gw', '3.3.ap', '3.3.valid'],
    lesson: 'A first-hop redundancy protocol lets two routers share a virtual IP. Desks send traffic to that address while the active router forwards it. Tracking reduces priority when an upstream path fails. Preemption lets the preferred router take the role back.',
    experiment: 'Disable WAN tracking and cut the upstream link. East stays visible on the LAN. Restore tracking, then disable preemption and watch which router remains active after repair.',
    takeaway: 'Test failures beyond the gateway’s local interface. Verify normal operation, the fault and the return to the intended design.',
    make: redundancy,
  },
  {
    id: 'F40', title: 'The cost of being down', district: 'voice', tool: 'Reliability report', practical: 'dr-plan',
    on: ['3.3.mttr', '3.3.mtbf', '3.1.sla', '3.2.avail', '5.1.doc'],
    lesson: 'Mean time between failures (MTBF) describes operating time per failure on a repairable system. Mean time to repair (MTTR) describes time spent restoring each failure. Both affect availability. Record the measured period before testing changes.',
    experiment: 'Replay the old incidents with a local spare. Which mean changes in the proposed period? Compare the cost with the cheaper remote option.',
    takeaway: 'Separate failure frequency from repair duration. Estimate the effect of an improvement on total downtime, then collect another period of real observations.',
    make: reliability,
  },
];
