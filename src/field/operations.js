import { address, bars, check, number, pick, rate, round, table, time, toggle } from './instruments.js';

function polls(n) {
  const index = 7 + n * 2, baseline = 48 + n * 3, peak = baseline + 20;
  const target = 30 + n * 10, delta = peak * 1e7 * target / 8;
  const start = 1200000000 + n * 100000000;
  return {
    ticket: 'Rebuild monitoring after a switch replacement. Detect the busy uplink within one sampling window, avoid paging during normal peaks and receive a link-down notification between polls.',
    facts: [['Agent', 'SNMPv3 authentication and privacy required. Requests on UDP 161. Only standard notification ports are open.'],
      ['Interface MIB', 'Uplink ifIndex ' + index + ' · spare ifIndex ' + (index + 1) + ' · both 1 Gb/s. Read ifHCInOctets.'],
      ['Replay', 'Two samples ' + target + ' s apart. The uplink gains ' + delta.toLocaleString('en-US') + ' bytes during the busy window.'],
      ['Baseline', 'Normal peaks reach ' + baseline + '%. Alert at or above the chosen utilization. The agent also sends a link-down trap.']],
    fields: [
      pick('security', 'SNMP security', ['v2c community', 'v3 authNoPriv', 'v3 authPriv'], 'v2c community', 'v3 authPriv'),
      number('index', 'Monitored ifIndex', 1, 64, index + 1, index),
      number('threshold', 'Utilization alert', 1, 100, 95, baseline + 10, '%'),
      number('trap', 'Collector notification UDP', 1, 65535, 161, 162),
    ],
    read(c) {
      const auth = c.security === 'v3 authPriv', uplink = c.index === index;
      const ok = auth && (uplink || c.index === index + 1);
      const after = start + (uplink ? delta : 0);
      const load = (after - start) * 8 / (target * 1e7);
      const normal = ok && uplink && c.threshold <= baseline, page = ok && load >= c.threshold;
      return {
        diagram: table(['Poll', 'ifHCInOctets', 'Utilization'], [
          ['Start', ok ? start.toLocaleString('en-US') : '—', '—'],
          ['+' + target + ' s', ok ? after.toLocaleString('en-US') : '—', ok ? load + '%' : 'No data']]),
        tests: [
          check('Poll uplink', ok && uplink, !auth ? 'Security level rejected' : !ok ? 'No such instance' : uplink ? 'Uplink counter' : 'Spare counter',
            'v3 authPriv supplies authentication and privacy. A new device may number interfaces differently. Check the management information base (MIB).'),
          check('Alert replay', page && !normal, !ok ? 'No samples' : normal ? 'False alarm at baseline' : page ? 'Only busy window paged' : 'Busy window missed',
            'Subtract byte counters, multiply by 8 and divide by elapsed seconds. Divide by 1,000,000,000 bits/s for the fraction used. Place the threshold above normal and at or below busy.'),
          check('Unsolicited trap', auth && c.trap === 162, auth && c.trap === 162 ? 'linkDown received' : 'Notification missing',
            'Traps travel from the agent to the manager on UDP 162 by default. Polls go the other way to 161.'),
        ],
      };
    },
  };
}

function logs(n) {
  const ntp = '10.12.' + (16 + n) + '.123', collector = '10.12.' + (40 + n) + '.14';
  const severity = n % 2 === 0 ? 4 : 5;
  const offset = (n + 1) * 8;
  const clock = s => new Date(36000000 + s * 1000).toISOString().slice(11, 19);
  const levels = ['Emergency', 'Alert', 'Critical', 'Error', 'Warning', 'Notice', 'Informational', 'Debug'];
  return {
    ticket: 'The event collector makes the call failure look earlier than the port change. Align future timestamps and forward the required context without filling the central log with routine events.',
    facts: [['Time source', ntp + ' · NTP over UDP 123. Switch is ' + offset + ' s fast. Phone clock is synchronized.'],
      ['Syslog', collector + ' · the phone already reports there. The switch sends events numbered at or below its configured severity limit.'],
      ['Retention', 'Forward all switch events through level ' + severity + ' (' + levels[severity] + ') including more urgent events. Drop quieter ones.'],
      ['Drill', 'Replay after synchronization. Historical entries stay as recorded. Missing switch entries indicate a delivery or filter problem.']],
    fields: [
      address('time', 'NTP server', '10.12.1.99', ntp), address('syslog', 'Syslog destination', '10.12.1.5', collector),
      pick('limit', 'Least urgent forwarded', levels.map((name, i) => [i, i + ' · ' + name]), 7, severity),
    ],
    read(c) {
      const drift = c.time === ntp ? 0 : offset;
      const events = [[0, 'Port change', severity], [1, 'Link lost', 3], [7, 'Routine poll', 6], [9, 'Trace detail', 7]];
      const sent = events.filter(e => c.syslog === collector && e[2] <= c.limit);
      const rows = sent.map(([t, msg, level]) => [t + drift, 'Switch', level, msg]).concat([[4, 'Phone', 3, 'Call failed']]);
      rows.sort((a, b) => a[0] - b[0]);
      return {
        diagram: table(['UTC', 'Source', 'Level', 'Event'], rows.map(([t, ...r]) => [clock(t), ...r])),
        tests: [
          check('Clock offset', !drift, '+' + drift + ' seconds', 'Point the switch at the trusted time source. Comparing timestamps is useful only when both clocks agree.'),
          check('Event delivery', c.syslog === collector && c.limit === severity, c.syslog !== collector ? 'Collector unreachable' : c.limit > severity ? 'Too much detail' : sent.length + ' switch events',
            'Lower syslog numbers indicate higher urgency. The limit should include the least urgent event the policy needs and everything more urgent.'),
          check('Correlated timeline', !drift && sent.length >= 2, rows[0][3] + ' seen first',
            'Read the ordered report. The switch change must be visible and earlier than the subsequent symptom. Correlation suggests a theory to test.'),
        ],
      };
    },
  };
}

function queue(n) {
  const link = 100 + 10 * n, voice = 12 + n * 2, charts = 24 + n * 3, copy = link - voice - charts;
  const mark = [46, 34, 32][n % 3];
  return {
    ticket: 'The noon copy coincides with reports of poor voice quality. Classify trusted voice traffic and shape the copy at the fastest sustainable rate. Preserve the full chart workload.',
    facts: [['WAN', rate(link) + ' usable · three flows only · rates already include headers'],
      ['Flow report', 'Voice ' + voice + ' Mb/s marked DSCP ' + mark + ' · charts ' + charts + ' Mb/s · copy requests ' + link + ' Mb/s. Other traffic is unmarked.'],
      ['Scheduler', 'Priority policer drops voice above its reservation. Best effort shares leftover bandwidth in proportion to demand.'],
      ['Policy', 'Reserve exactly the contracted voice rate. During the burst test unclassified calls exceed 20 ms jitter. Keep all three streams within link capacity.']],
    fields: [
      pick('match', 'Voice class · DSCP', [0, 32, 34, 46], 0, mark),
      number('reserve', 'Priority reservation', 0, link, 0, voice, 'Mb/s'), number('cap', 'Copy shaper', 0, link, link, copy, 'Mb/s'),
    ],
    read(c) {
      const match = c.match === mark;
      const priority = match ? Math.min(voice, c.reserve) : c.match === 0 ? Math.min(charts + c.cap, c.reserve) : 0;
      const best = match ? charts + c.cap : c.match === 0 ? voice : voice + charts + c.cap;
      const ratio = Math.min(1, (link - priority) / best);
      const data = c.match === 0 ? priority / (charts + c.cap) : ratio;
      const calls = match ? priority : voice * ratio;
      const sent = c.cap * data;
      return {
        diagram: bars('Mb/s', [['Voice delivered', round(calls), voice], ['Charts delivered', round(charts * data), charts],
          ['Copy delivered', round(sent), copy], ['Offered total', c.cap + voice + charts, link]]),
        tests: [
          check('Call quality', match && calls === voice && c.reserve === voice, !match ? 'Voice best effort · 34 ms jitter' : calls < voice ? rate(voice - calls) + ' voice dropped' : '4 ms jitter · ' + c.reserve + ' reserved',
            'Match the marking observed on the trusted voice flow. A priority policer that is too small still drops calls. Reserve the contracted voice load.'),
          check('Chart fetches', data === 1, rate(charts * data), 'Leave enough room for the chart traffic. Best effort queues share the capacity left over after priority traffic.'),
          check('Sustained copy', sent === copy && c.cap + voice + charts <= link, rate(sent) + ' · ' + (c.cap + voice + charts > link ? 'queue growing' : 'stable'),
            'Subtract the voice and chart loads from usable link capacity. Shape the copy to that remainder. QoS cannot add bandwidth.'),
        ],
      };
    },
  };
}

function rollout(n) {
  const rev = 31 + n, switches = 8 + 2 * (n % 3), spare = 2 + n % 3;
  const window = Math.ceil(switches / spare) * 5 + 8;
  return {
    ticket: 'A configuration monitor found drift on the floor switches. Rehearse a safe rollout of the approved revision with a rollback test. Keep enough switches serving users during each batch.',
    facts: [['Version history', 'r' + (rev - 1) + ' retired · r' + rev + ' approved after staging · r' + (rev + 1) + ' untested. Live switches differ from the approved template.'],
      ['Capacity', switches + ' switches. At least ' + (switches - spare) + ' must stay up. Each batch is unavailable for 5 minutes.'],
      ['Change window', window + ' minutes including 3 minutes for a first-switch preflight and 5 minutes held for rollback.'],
      ['Rollback drill', 'The first validation probe will fail once. Recover the existing site-specific port map before the normal run.']],
    fields: [
      number('build', 'Template revision', 1, 100, rev + 1, rev),
      toggle('save', 'Snapshot local configuration', false, true),
      pick('gate', 'On failed validation', ['Continue', 'Stop only', 'Restore snapshot'], 'Continue', 'Restore snapshot'),
      number('batch', 'Switches per batch', 1, switches, switches, spare),
    ],
    read(c) {
      const back = c.save && c.gate === 'Restore snapshot';
      const rounds = Math.ceil(switches / c.batch);
      const duration = 8 + 5 * rounds;
      const valid = c.build === rev, safe = c.batch <= spare && duration <= window;
      return {
        diagram: table(['Rehearsal', 'Outcome'], [['Injected failure', back ? 'Port map restored' : c.gate === 'Continue' ? 'Fault spreads' : 'Switch still changed'],
          ['Normal run', rounds + ' batches · ' + (switches - c.batch) + ' minimum online'], ['Reserved window', time(duration)], ['Drift after', valid ? 'Template matches' : 'Unexpected revision']]),
        tests: [
          check('Change approval', valid, c.build === rev ? 'Staged and approved' : c.build > rev ? 'Ahead of approval' : 'Retired version',
            'Use the approved version from the configuration repository. The most recent edit may still be in testing.'),
          check('Restore point', back, back ? 'Original local state recovered' : 'Local settings at risk',
            'Preserve a snapshot of the installed configuration and restore it on a failed check. A generic template omits site details.'),
          check('Rollout window', safe, !safe && c.batch > spare ? 'Too few switches online' : time(duration) + ' of ' + time(window),
            'Subtract preflight and rollback time first. Divide the fleet into batches small enough to keep service available, then round the batch count up.'),
        ],
      };
    },
  };
}

function evidence(n) {
  const source = 5 + n * 2, uplink = 23, tool = 24;
  const speed = 5 + n, delay = 20 + n * 5, disk = delay * speed / 8;
  const desk = '10.10.' + (30 + n) + '.8', resolver = '10.10.1.53';
  const real = '192.0.2.' + (15 + n), old = '192.0.2.' + (91 + n);
  const altered = n % 2 === 0;
  return {
    ticket: 'A desk opened an unexpected status page. Compare what the switch delivered in a controlled DNS replay with the approved answer. Decide whether to investigate the delivered reply or the application cache next.',
    facts: [['Scope', 'Only the diagnostic replay on Gi0/' + source + ' is approved. Desk ' + desk + ' · analyzer on Gi0/' + tool + ' · uplink Gi0/' + uplink + ' carries unrelated records.'],
      ['Baseline', resolver + ' should return ' + real + ' for status.hmn.test. The affected browser used ' + old + '.'],
      ['Capture', 'Replay lasts ' + delay + ' s at ' + rate(speed) + ' total. The query is first, the answer last. Decimal MB. Collect the whole exchange in both directions.'],
      ['Evidence', 'A differing reply needs resolver investigation. If the approved reply reached the desk, check application cache next. No live user traffic is included.']],
    fields: [
      number('source', 'Mirror source · Gi0/', 1, 24, uplink, source),
      pick('direction', 'Direction', ['Receive', 'Transmit', 'Both'], 'Receive', 'Both'),
      pick('record', 'Analyzer record', ['Flow summary', 'Packet replay'], 'Flow summary', 'Packet replay'),
      number('buffer', 'Buffer size', 1, 200, 5, Math.ceil(disk), 'MB'),
      pick('follow', 'Investigate next', ['Undecided', 'Delivered reply', 'Application cache'], 'Undecided', altered ? 'Delivered reply' : 'Application cache'),
    ],
    read(c) {
      const scoped = c.source === source;
      const query = scoped && c.direction !== 'Transmit';
      const reply = scoped && c.direction !== 'Receive' && c.buffer >= disk;
      const decoded = c.record === 'Packet replay';
      const known = query && reply && decoded;
      const correct = c.follow === (altered ? 'Delivered reply' : 'Application cache');
      return {
        diagram: table(['At desk port', 'Visibility', 'DNS data'], [['Inbound from desk', query ? 'UDP → 53' : 'Missing', query && decoded ? 'status.hmn.test' : '—'],
          ['Outbound to desk', reply ? 'UDP from 53' : 'Missing', reply && decoded ? altered ? old : real : '—']]),
        tests: [
          check('Evidence scope', scoped, scoped ? 'Only diagnostic traffic' : 'Mirror request blocked',
            'Mirror only the approved source port. The analyzer’s destination port is already configured.'),
          check('Exchange present', query && reply, (!scoped ? 'No source' : c.direction !== 'Both' ? 'One direction only' : c.buffer < disk ? 'Buffer filled early' : 'Query and reply'),
            'Collect both directions. Multiply megabits per second by seconds and divide by eight for megabytes. Round up.'),
          check('Triage note', known && correct, !known ? 'Need decoded query and reply' : correct ? 'Supported by packet evidence' : 'Review answer against baseline',
            'A flow record has endpoints, volumes and timing. Read the DNS answer in the replay before deciding where the incorrect address appeared. A mismatch alone does not prove an attack.'),
        ],
      };
    },
  };
}

export const OPERATIONS = [
  {
    id: 'F31', title: 'The quiet uplink', district: 'data', tool: 'SNMP manager', practical: 'snmp-plan',
    on: ['3.2.snmp', '3.2.trap', '3.2.mib', '3.2.ver', '3.2.auth', '3.2.base', '3.2.alert', '1.4.snmp'],
    lesson: 'A manager polls an agent for counters in a management information base (MIB). A counter is cumulative. Two samples over a known time give a rate. An unsolicited trap can tell the manager about an event between samples.',
    experiment: 'Poll the spare interface instead. Then restore the correct index and move only the trap listener to port 161. Compare the two blind spots.',
    takeaway: 'A working poll and a working notification path are separate checks. Compare calculated utilization with the normal baseline before choosing an alert threshold.',
    make: polls,
  },
  {
    id: 'F32', title: 'The clock ran ahead', district: 'voice', tool: 'Event collector', practical: 'log-desk',
    on: ['3.2.syslog', '3.2.siem', '3.4.ntp', '1.4.ntp', '1.4.syslog', '5.1.changed'],
    lesson: 'Syslog centralizes events. Lower severity numbers mean more urgent events. An event management system can correlate records across sources only when it can trust their timestamps. Network Time Protocol (NTP) aligns the clocks.',
    experiment: 'Keep the log destination correct but change the NTP address. Which event now appears first? Then lower the severity limit to 3.',
    takeaway: 'Check clock drift and missing event levels before building a timeline. Synchronizing a device now cannot repair timestamps already stored.',
    make: logs,
  },
  {
    id: 'F33', title: 'The noon copy', district: 'voice', tool: 'Traffic scheduler', practical: 'slow-line',
    on: ['1.2.qos', '3.2.flow', '3.2.traffic', '3.2.perf', '5.4.cong', '5.4.jitter', '5.2.drop'],
    lesson: 'Flow records reveal which conversations fill a link. A DSCP marking can identify a trusted class. A priority queue serves calls first, a policer drops excess traffic and a shaper paces a bulk transfer to fit the remaining capacity.',
    experiment: 'Remove the copy limit. Then put it back and reduce the voice reservation below demand. Compare congestion with priority drops.',
    takeaway: 'Quality of service decides who waits when demand exceeds capacity. Measure the affected application and the work that shares its link.',
    make: queue,
  },
  {
    id: 'F34', title: 'The rollback window', district: 'public', tool: 'Change rehearsal', practical: 'config-drift',
    on: ['3.1.change', '3.1.prod', '3.1.backup', '3.1.golden', '3.2.cfgmon', '1.8.drift', '1.8.vcs', '5.1.plan'],
    lesson: 'Configuration drift means the installed state differs from the intended version. A versioned template describes the approved target. A backup preserves the current device. Small batches limit how many users a bad change can affect.',
    experiment: 'Skip the snapshot and run the failure drill. Then restore it and change every switch at once. Compare the effect on recovery and availability.',
    takeaway: 'Test the rollback before rollout. Budget time for validation and recovery, and check the resulting configuration against the approved revision.',
    make: rollout,
  },
  {
    id: 'F35', title: 'The reply on the wire', district: 'security', tool: 'Evidence recorder', practical: 'evidence-desk',
    on: ['3.2.pcap', '3.2.flow', '3.2.mirror', '4.2.dnss', '5.1.test', '5.1.retest', '5.5.analyzer'],
    lesson: 'A flow summary records who talked and how much. A packet record can show the DNS answer itself. A mirror copies selected traffic to an analyzer. This isolated replay tests whether a suspect answer reached the client or the application reused an older address.',
    experiment: 'Switch from a packet replay to a flow summary. Check which information disappears. Then record only frames entering the switch from the desk.',
    takeaway: 'Choose evidence that can distinguish two explanations. An unexpected DNS reply warrants investigation for misconfiguration or spoofing. A correct reply directs attention to the application.',
    make: evidence,
  },
];
