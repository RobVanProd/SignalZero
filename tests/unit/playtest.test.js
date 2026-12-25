// The instrument of the pre-registered playtests: what the log records, what the report makes of it, and when a gate is
// passed, failed or still open. The thresholds themselves are fixed in docs/QA_AND_NEXT_ITERATION.md and
// docs/apprenticeship/PLAYTEST.md; the last tests here hold them still.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Telemetry, classify, INSTRUMENT } from '../../src/game/telemetry.js';
import { Store, PREFIX } from '../../src/game/store.js';
import { campaignReport, lessonReport, shiftMinutes, verdict, scoreCampaign, scoreLesson, GROUPS, CAMPAIGN_MIN } from '../../src/game/playtest.js';
import { buildMissionStart, MISSIONS } from '../../src/content/missions.js';
import { buildDistrict, patchConnect } from '../../src/content/district.js';
import { evaluate, text } from '../../scripts/playtest-report.mjs';
import { Engine } from '../../src/engine/engine.js';
import { createSession, execute } from '../../src/cli/index.js';

const MIN = 60000, HOUR = 60 * MIN;
/** A log written by hand: at(minutes, type, data) entries on one page load. */
const log = (events, { start = 1e12, last = null, id = 'a', inst = INSTRUMENT } = {}) => ({ v: 1, sessions: [{ id, start, inst, last: last ?? Math.max(...events.map(e => e[0])) * MIN, events: events.map(([m, type, data]) => ({ dt: Math.round(m * MIN), type, ...data })) }] });
const cmd = (m, kind, extra = {}) => [m, 'command', { kind, unknown: kind === 'rejected', ...extra }];
const start = [[0, 'campaign-start', {}], [0, 'mission-start', { id: 'M01', coach: true }], [0.5, 'incident-go', {}]];

// ------------------------------------------------------------------------------------------------ what is recorded

test('commands are classed by what they did, not by how they look', () => {
  const kinds = { 'show ip route': 'diagnostic', 'do show vlan brief': 'diagnostic', 'sudo journalctl -u named': 'diagnostic', 'ip route': 'diagnostic', 'ip -6 route': 'diagnostic', 'ip neigh': 'diagnostic', 'ipconfig': 'diagnostic', 'ipconfig /all': 'diagnostic', 'systemctl status named': 'diagnostic', 'arp -a': 'diagnostic', '': 'empty', '  ': 'empty', 'help': 'help', 'show ?': 'help', 'enable': 'other', 'ipconfig /renew': 'other', 'ip route 0.0.0.0 0.0.0.0 198.51.100.1': 'other', 'ip address dhcp': 'other', 'ip address 10.0.0.1 255.255.255.0': 'other', 'ip route add default via 10.0.0.1': 'other', 'arp -d *': 'other', 'systemctl restart named': 'other' };
  for (const [line, kind] of Object.entries(kinds)) assert.equal(classify(line), kind, JSON.stringify(line));
  assert.equal(classify('ip route 0.0.0.0 0.0.0.0 198.51.100.1', { changed: true }), 'change');
  assert.equal(classify('shwo ip route', { unknown: true }), 'rejected');
  const looks = ['ipconfig/all', 'ipconfig /all | findstr DNS', 'ipconfig /all|findstr /i dns', 'ping/n 1 10.42.10.1', 'systemctl', 'systemctl --no-pager status named', 'systemctl list-units', 'rndc status', 'service named status', 'sudo service isc-dhcp-server status', 'netplan get'];
  for (const line of looks) assert.equal(classify(line), 'diagnostic', line);
  for (const line of ['systemctl restart named', 'service named restart', 'rndc reload', 'netplan apply', 'ipconfig /flushdns', 'ipconfig /renew | findstr IPv4']) assert.equal(classify(line), 'other', `${line}, when it changed nothing`);
  // a real command without an answer gave the player nothing to go by, but it was no mistake either
  assert.equal(classify('tcpdump -n', { unsimulated: true }), 'unsimulated');
  assert.equal(classify('show processes', { unsimulated: true }), 'unsimulated');
});

/** What a player types who does exactly what the coach says, up to the end of incident 4. */
const COACHED = [
  [['ACCESS-SW', 'enable'], ['ACCESS-SW', 'show interfaces status'], ['ACCESS-SW', 'test cable-diagnostics tdr interface g0/1'], ['ACCESS-SW', 'show cable-diagnostics tdr interface g0/1'], 'patch', ['ACCESS-SW', 'show interfaces status']],
  [['DISPATCH-01', 'ipconfig /all'], ['CORE-SRV', 'systemctl status isc-dhcp-server'], ['CORE-SRV', 'journalctl -u isc-dhcp-server'], ['CORE-SRV', 'nano /etc/dhcp/dhcpd.conf'], 'fix', ['CORE-SRV', 'dhcpd -t -cf /etc/dhcp/dhcpd.conf'], ['CORE-SRV', 'systemctl start isc-dhcp-server'], ['DISPATCH-01', 'ipconfig /renew'], ['DISPATCH-01', 'ipconfig /all']],
  [['DISPATCH-01', 'nslookup clinic.ops.example'], ['CORE-SRV', 'nano /etc/bind/db.ops.example'], 'fix', ['CORE-SRV', 'named-checkzone ops.example /etc/bind/db.ops.example'], ['CORE-SRV', 'rndc reload'], ['DISPATCH-01', 'ipconfig /flushdns'], ['DISPATCH-01', 'curl https://clinic.ops.example/health']],
  [['DISPATCH-01', 'tracert 203.0.113.20'], ['EDGE-RTR', 'enable'], ['EDGE-RTR', 'show ip route'], ['EDGE-RTR', 'show running-config | include ip route'], ['EDGE-RTR', 'configure terminal'], ['EDGE-RTR', 'no ip route 0.0.0.0 0.0.0.0 198.51.100.5'], ['EDGE-RTR', 'ip route 0.0.0.0 0.0.0.0 198.51.100.1'], ['EDGE-RTR', 'end'], ['DISPATCH-01', 'curl https://backup.example.net/health']],
];

test('following the coach to the letter gives exactly the ratio of the evidence gate, so it says little about the player there', () => {
  let now = 1e12;
  const t = new Telemetry(null, () => now);
  t.log('campaign-start');
  COACHED.forEach((steps, i) => {
    const eng = buildMissionStart(buildDistrict, Engine, i);
    const sess = {};
    t.log('mission-start', { id: MISSIONS[i].id, coach: true });
    t.log('incident-go');
    for (const s of steps) {
      now += 20000;
      if (s === 'patch') { const r = patchConnect(eng, 'P01', 'P04'); t.log('patch', { ok: r.ok }); continue; }
      if (s === 'fix') { t.log('edit', {}); continue; }
      const [dev, line] = s;
      sess[dev] ||= createSession(eng, dev);
      const before = eng.s.changeSeq;
      execute(eng, sess[dev], line);
      const ev = eng.s.events.filter(e => e.type === 'command').at(-1);
      assert.ok(!ev?.unknown, `${line}: understood`);
      t.command(dev, line, { changed: eng.s.changeSeq > before });
    }
    t.log('mission-win', { id: MISSIONS[i].id });
  });
  t.alive();
  const r = campaignReport(t.data);
  assert.deepEqual(r.missionsWon, ['M01', 'M02', 'M03', 'M04']);
  assert.equal(r.unknownCommands, 0);
  assert.deepEqual([r.diagnostic, r.changes], [16, 8]);
  assert.deepEqual(r.uncoached, { diagnostic: 0, changes: 0 }, 'nothing of it was the player\'s own idea');
});

test('what a player does without the coach is reported on its own', () => {
  const r = campaignReport(log([...start, cmd(1, 'diagnostic'), cmd(2, 'change'), [3, 'mission-win', { id: 'M01' }], [4, 'mission-start', { id: 'M05', coach: false }], [5, 'incident-go', {}], cmd(6, 'diagnostic'), cmd(7, 'diagnostic'), [8, 'patch', { ok: true }], [9, 'mission-win', { id: 'M05' }]]));
  assert.deepEqual([r.diagnostic, r.changes], [3, 2]);
  assert.deepEqual(r.uncoached, { diagnostic: 2, changes: 1 });
});

test('a damaged entry in a stored log is left out and the rest is kept', () => {
  const good = { id: 'x', start: 5, last: 0, events: [] };
  for (const bad of [null, 7, {}, { id: 'y' }, { id: 'y', start: 'soon', events: [] }, { id: 'y', start: 5, events: 'none' }]) {
    const t = new Telemetry({ v: 1, sessions: [bad, good] });
    assert.deepEqual(t.data.sessions.map(s => s.id), ['x', t.session.id]);
    assert.doesNotThrow(() => JSON.parse(t.export()));
  }
  for (const saved of [undefined, 'text', { v: 2, sessions: [good] }, { v: 1, sessions: {} }]) assert.equal(new Telemetry(saved).data.sessions.length, 1);
});

test('two tabs: each keeps its own page load and takes over the other', () => {
  const a = new Telemetry(null, () => 1000), b = new Telemetry(JSON.parse(JSON.stringify(a.data)), () => 2000);
  a.log('campaign-start'); b.log('exam-open');
  a.absorb(JSON.parse(JSON.stringify(b.data)));
  assert.deepEqual(a.data.sessions.map(s => s.id), [a.session.id, b.session.id]);
  assert.equal(a.data.sessions[0], a.session, 'the own session is still the live object');
  assert.equal(a.session.events.length, 1);
  b.absorb(JSON.parse(JSON.stringify(a.data)));
  assert.deepEqual(b.data.sessions.map(s => s.events.length), [1, 1]);
});

test('when the storage is full, the oldest page load goes first and the running one never', () => {
  const t = new Telemetry({ v: 1, sessions: [{ id: 'old', start: 1, events: [] }, { id: 'new', start: 2, events: [] }] });
  assert.ok(t.dropOldest());
  assert.deepEqual(t.data.sessions.map(s => s.id), ['new', t.session.id]);
  assert.ok(t.dropOldest());
  assert.equal(t.dropOldest(), false);
  assert.deepEqual(t.data.sessions, [t.session]);
});

test('storage: everything of the game goes, nothing else, and nothing comes back afterwards', () => {
  const m = new Map([['other.page', '1'], [`${PREFIX}save.v3`, '{}'], [`${PREFIX}made.up`, '1'], [`${PREFIX}exam.v1`, '{"v":1}']]);
  const area = { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } };
  const s = new Store(area);
  assert.deepEqual(s.load(`${PREFIX}exam.v1`), { v: 1 });
  assert.equal(s.load(`${PREFIX}none`, 'fallback'), 'fallback');
  s.wipe();
  s.save(`${PREFIX}save.v3`, { late: true });
  assert.deepEqual([...m.keys()], ['other.page']);
  const broken = new Store({ getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } });
  assert.equal(broken.load('x', 1), 1);
  assert.equal(broken.save('x', 1), false);
  m.set(`${PREFIX}bad`, '{oops');
  assert.equal(new Store(area).load(`${PREFIX}bad`, null), null);
});

// ------------------------------------------------------------------------------------------------- what is reported

test('reading a work order or a report is not being stuck; silence at the console is', () => {
  const reading = campaignReport(log([[0, 'campaign-start', {}], [0, 'mission-start', { id: 'M01' }], [5, 'incident-go', {}], cmd(6, 'diagnostic'), [7, 'mission-win', { id: 'M01' }], [13, 'mission-start', { id: 'M02' }], [18, 'incident-go', {}], cmd(19, 'diagnostic'), [20, 'mission-win', { id: 'M02' }]], { last: 40 * MIN }));
  assert.equal(reading.stuckPeriods, 0);
  const stuck = campaignReport(log([...start, cmd(1, 'diagnostic'), cmd(10, 'change'), cmd(20, 'rejected')], { last: 60 * MIN }));
  assert.equal(stuck.stuckPeriods, 1, 'typing without looking does not end it, and one long silence is one period');
  const twice = campaignReport(log([...start, cmd(1, 'diagnostic'), cmd(6, 'diagnostic'), cmd(11, 'diagnostic'), cmd(12, 'diagnostic')], { last: 13 * MIN }));
  assert.equal(twice.stuckPeriods, 2);
});

test('time with the page hidden counts neither as stuck nor as observed', () => {
  const r = campaignReport(log([...start, cmd(1, 'diagnostic'), [2, 'hide', {}], [30, 'show', {}], cmd(31, 'diagnostic')], { last: 32 * MIN }));
  assert.equal(r.stuckPeriods, 0);
  assert.equal(r.observedMin, 4, 'two minutes before the break and two after it');
  assert.equal(r.complete, false);
});

/** Several page loads of one player: [start in minutes, events, last minute]. */
const loads = (...all) => ({ v: 1, sessions: all.map(([at, events, last], i) => log(events, { id: `load-${i}`, start: 1e12 + at * MIN, last: last * MIN }).sessions[0]) });

test('the 45 minutes are minutes at the screen: a break moves no win out of them, an early leaver stays open', () => {
  const left = [[...start, cmd(1, 'diagnostic'), [9, 'mission-win', { id: 'M01' }]], 20];
  const early = campaignReport(loads([0, ...left]));
  assert.deepEqual([early.observedMin, early.complete, early.continued], [20, false, null]);
  // the same player opens the page half an hour or a day later, only to export the log
  for (const later of [50, 24 * 60]) {
    const r = campaignReport(loads([0, ...left], [later, [[0, 'title', {}]], 0.2]));
    assert.deepEqual([Math.round(r.observedMin), r.complete, r.continued], [20, false, null], `exported after ${later} min`);
  }
  // 45 minutes of play with eight minutes away in between: the third win and the end belong to the session
  const win = (m, id) => [m, 'mission-win', { id }];
  const go = (m, id) => [m, 'mission-start', { id }];
  const whole = campaignReport(log([...start, cmd(1, 'diagnostic'), win(14, 'M01'), go(15, 'M02'), win(30, 'M02'), go(31, 'M03'), win(44, 'M03')], { last: 45 * MIN }));
  const broken = campaignReport(log([...start, cmd(1, 'diagnostic'), win(14, 'M01'), [16, 'hide', {}], [24, 'show', {}], go(24.5, 'M02'), win(38, 'M02'), go(39, 'M03'), win(52, 'M03')], { last: 53 * MIN }));
  assert.deepEqual(whole.missionsWon, ['M01', 'M02', 'M03']);
  assert.deepEqual([broken.missionsWon, broken.continued, broken.observedMin, broken.complete], [whole.missionsWon, whole.continued, 45, true]);
  assert.equal(broken.continued, false, 'nothing was begun after the 45 minutes');
  const first = campaignReport(log([...start, [1, 'hide', {}], [9, 'show', {}], cmd(10, 'diagnostic')]));
  assert.equal(first.firstUsefulActionSec, 120, 'a phone call does not make the first look late');
  // two windows side by side
  const two = campaignReport(loads([0, [...start, cmd(1, 'diagnostic')], 30], [10, [[0, 'title', {}]], 10]));
  assert.equal(two.observedMin, 30);
  assert.equal(shiftMinutes(loads([0, ...left])), 20);
  assert.equal(shiftMinutes(log([[0, 'title', {}]])), null, 'no shift, no clock');
});

test('the first useful action is timed from "Begin night shift", not from the loading of the page', () => {
  const r = campaignReport(log([[7, 'campaign-start', {}], [7, 'mission-start', { id: 'M01' }], [8, 'incident-go', {}], cmd(8.5, 'other'), cmd(9, 'diagnostic')]));
  assert.equal(r.firstUsefulActionSec, 120);
});

test('voluntary means again after winning; trying a lost incident again is not', () => {
  const win = [...start, cmd(1, 'diagnostic'), [2, 'mission-win', { id: 'M01' }]];
  const of = more => campaignReport(log([...win, ...more], { last: 50 * MIN }));
  assert.equal(of([]).continued, false);
  assert.equal(of([[46, 'replay', { mission: 'M01' }]]).voluntaryReplays, 1);
  assert.equal(of([[46, 'challenge-start', { faults: 1 }]]).voluntaryReplays, 1);
  const lost = of([[20, 'replay', { mission: 'M02' }]]);
  assert.equal(lost.voluntaryReplays, 0);
  assert.equal(lost.continued, false);
  assert.equal(of([[46, 'replay', { mission: 'M02' }]]).startedNextAfter45, true, 'going on with an open incident after 45 minutes is');
  assert.equal(of([[46, 'mission-start', { id: 'M02' }]]).startedNextAfter45, true);
  assert.equal(campaignReport(log(win, { last: 20 * MIN })).continued, null, 'the log ends before the free choice');
});

test('empty lines are not commands, and opening the exam course is reported', () => {
  const r = campaignReport(log([...start, cmd(1, 'empty'), cmd(1.1, 'empty'), cmd(2, 'rejected'), cmd(3, 'diagnostic'), [4, 'exam-open', {}]]));
  assert.equal(r.commands, 2);
  assert.equal(r.unknownCommands, 1);
  const silent = campaignReport(log([...start, cmd(1, 'unsimulated'), cmd(2, 'unsimulated'), cmd(3, 'diagnostic')]));
  assert.deepEqual([silent.commands, silent.notSimulated, silent.diagnostic, silent.unknownCommands, silent.firstUsefulActionSec], [3, 2, 1, 0, 180]);
  assert.deepEqual(r.courseOpened, ['during']);
  const at = m => campaignReport(log([[0, 'title', {}], [10, 'campaign-start', {}], cmd(11, 'diagnostic'), [m, 'exam-open', {}]].sort((a, b) => a[0] - b[0]), { last: 80 * MIN })).courseOpened;
  assert.deepEqual([at(5), at(20), at(70)], [['before'], ['during'], ['after']], 'the course teaches just as well before the shift, and before the transfer task');
  assert.equal(campaignReport(log([[1, 'lesson-step', { lesson: 'L01', step: 'intro' }]])), null, 'no campaign, no report');
});

test('lesson report: transfer, explanation and the delayed case of another day', () => {
  const L = { lesson: 'L01' };
  const day1 = [[0, 'lesson-predict', { ...L, step: 'local', correct: false }], [1, 'lesson-predict', { ...L, step: 'local', correct: true }], [2, 'lesson-step', { ...L, step: 'transfer' }], [6, 'lesson-task-done', { ...L, step: 'transfer' }], [7, 'lesson-explain', { ...L, step: 'transfer', text: 'no return route' }], [8, 'lesson-finished', { ...L, transferFault: 'no-return' }]];
  const one = lessonReport(log(day1));
  assert.deepEqual(one, { instrument: INSTRUMENT, logFull: false, courseOpened: [], predictionsRight: '0 of 1', transfer: { fault: 'no-return', fixedWithoutHelp: true, minutes: 4, explanation: 'no return route' }, delayed: null });
  const both = { v: 1, sessions: [...log(day1).sessions, ...log([[0, 'lesson-step', { ...L, step: 'transfer' }], [3, 'lesson-giveup', { ...L, step: 'transfer', fault: 'gateway-is-host' }]], { id: 'b', start: 1e12 + 50 * HOUR }).sessions] };
  const r = lessonReport(both);
  assert.equal(r.transfer.fixedWithoutHelp, true);
  assert.equal(r.delayed.fixedWithoutHelp, false);
  assert.equal(r.delayed.hoursLater, 50);
  assert.equal(r.delayed.fault, 'gateway-is-host');
  assert.equal(lessonReport(log([[0, 'lesson-step', { ...L, step: 'transfer' }]])).transfer.fixedWithoutHelp, null, 'left open is neither yes nor no');
  // Day 3 at the same hour as day 1: the link opens the last case at once, so it comes less than 48 h after the first one.
  const sameHour = lessonReport({ v: 1, sessions: [...log([[40, 'lesson-step', { ...L, step: 'transfer' }], [46, 'lesson-task-done', { ...L, step: 'transfer' }], [47, 'lesson-explain', { ...L, step: 'transfer', text: 'first' }], [48, 'lesson-finished', { ...L, transferFault: 'no-return' }]]).sessions, ...log([[0, 'lesson-step', { ...L, step: 'transfer' }], [5, 'lesson-task-done', { ...L, step: 'transfer' }], [6, 'lesson-explain', { ...L, step: 'transfer', text: 'second' }], [7, 'lesson-finished', { ...L, transferFault: 'gateway-is-host' }]], { id: 'b', start: 1e12 + 48 * HOUR }).sessions] });
  assert.deepEqual([sameHour.transfer.explanation, sameHour.transfer.fault, sameHour.delayed?.explanation, sameHour.delayed?.fault, sameHour.delayed?.hoursLater], ['first', 'no-return', 'second', 'gateway-is-host', 47]);
  // playing the lesson again on the next day is neither the second case nor does it replace the first
  const again = lessonReport({ v: 1, sessions: [...log(day1).sessions, ...log([[0, 'lesson-step', { ...L, step: 'transfer' }], [2, 'lesson-giveup', { ...L, step: 'transfer', fault: 'no-return' }], [3, 'lesson-explain', { ...L, step: 'transfer', text: 'again' }], [4, 'lesson-finished', { ...L, transferFault: 'no-return' }]], { id: 'b', start: 1e12 + 24 * HOUR }).sessions] });
  assert.deepEqual([again.transfer, again.delayed], [one.transfer, null]);
});

// ------------------------------------------------------------------------------------------------- when it is decided

test('a gate is decided early only when no missing player could change it', () => {
  const sum = v => v.reduce((a, b) => a + b, 0);
  const med = v => { const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  assert.equal(verdict([1, 1, 1, null, null], 5, v => sum(v.map(x => Math.min(1, x))), v => v >= 3), 'pass');
  assert.equal(verdict([0, 0, 0], 5, v => sum(v.map(x => Math.min(1, x))), v => v >= 3), 'fail');
  assert.equal(verdict([0, 0, 1, 1], 5, v => sum(v.map(x => Math.min(1, x))), v => v >= 3), 'open');
  assert.equal(verdict([100, 100, 100], 5, med, v => v <= 180), 'pass');
  assert.equal(verdict([100, 100], 5, med, v => v <= 180), 'open');
});

test('one missing player: the real gates decide as soon as that player cannot change them', () => {
  const missing = (k, n = 9) => scoreCampaign(team((g, i) => ({ campaign: report({ continued: (g === 'technician' ? 5 : 0) + i < k }) })).slice(0, n));
  for (let k = 0; k <= 9; k++) assert.equal(gate(missing(k), 'repeat'), k + 1 < 6 ? 'fail' : k >= 6 ? 'pass' : 'open', `${k} of 9 went on`);
  assert.equal(missing(4).decision, 'freeze');
  for (const [g0, need] of [['non-networker', 3], ['technician', 4]]) {
    for (let k = 0; k <= 4; k++) {
      const r = scoreCampaign(team((g, i) => ({ transfer: g !== g0 ? true : i === 4 ? null : i < k })));
      assert.equal(gate(r, g0 === 'technician' ? 'transfer-tech' : 'transfer-non'), k + 1 < need ? 'fail' : k >= need ? 'pass' : 'open', `${g0} ${k} of 4`);
    }
  }
});

const won = n => Array.from({ length: n }, (_, i) => `M0${i + 1}`);
const report = o => ({ complete: true, firstUsefulActionSec: 90, commands: 40, diagnostic: 24, changes: 6, unknownCommands: 4, missionsWon: won(5), stuckPeriods: 1, continued: true, ...o });
const team = (f = () => ({})) => Object.entries(GROUPS).flatMap(([group, n]) => Array.from({ length: n }, (_, i) => ({ id: `${group}-${i}`, group, transfer: true, campaign: report(), ...f(group, i) })));
const gate = (r, id) => r.gates.find(g => g.id === id).verdict;

test('ten good players expand the content; failing repeat or transfer freezes it, whatever else passes', () => {
  const good = scoreCampaign(team());
  assert.ok(good.gates.every(g => g.verdict === 'pass'), JSON.stringify(good.gates.filter(g => g.verdict !== 'pass')));
  assert.equal(good.decision, 'expand');
  const bored = scoreCampaign(team((g, i) => ({ campaign: report({ continued: i < 2 }) })));
  assert.equal(gate(bored, 'repeat'), 'fail');
  assert.equal(bored.decision, 'freeze');
  const scripted = scoreCampaign(team((g, i) => ({ transfer: g === 'technician' ? i < 3 : true })));
  assert.equal(gate(scripted, 'transfer-tech'), 'fail');
  assert.equal(scripted.decision, 'freeze');
  assert.equal(scoreCampaign(team().slice(0, 7)).decision, 'undecided');
  assert.equal(scoreCampaign([]).decision, 'undecided');
  const slow = scoreCampaign(team(() => ({ campaign: report({ firstUsefulActionSec: null }) })));
  assert.equal(gate(slow, 'first-action'), 'fail', 'never useful is worse than late');
});

test('the pre-registered thresholds are the ones that decide', () => {
  const edge = (id, pass, fail, wrap = o => ({ campaign: report(o) })) => {
    assert.equal(gate(scoreCampaign(team(() => wrap(pass))), id), 'pass', `${id} ${JSON.stringify(pass)}`);
    assert.equal(gate(scoreCampaign(team(() => wrap(fail))), id), 'fail', `${id} ${JSON.stringify(fail)}`);
  };
  assert.equal(CAMPAIGN_MIN, 45);
  assert.deepEqual(GROUPS, { 'non-networker': 5, technician: 5 });
  edge('first-action', { firstUsefulActionSec: 180 }, { firstUsefulActionSec: 181 });
  edge('evidence', { diagnostic: 12, changes: 6 }, { diagnostic: 11, changes: 6 });
  edge('unknown', { commands: 40, unknownCommands: 10 }, { commands: 40, unknownCommands: 11 });
  edge('progress-non', { missionsWon: won(3) }, { missionsWon: won(2) });
  edge('progress-tech', { missionsWon: won(5) }, { missionsWon: won(4) });
  edge('stuck', { stuckPeriods: 2 }, { stuckPeriods: 3 });
  const n = k => scoreCampaign(team((g, i) => ({ campaign: report({ continued: (g === 'technician' ? 5 : 0) + i < k }) })));
  assert.equal(gate(n(6), 'repeat'), 'pass');
  assert.equal(gate(n(5), 'repeat'), 'fail');
  const t = (g0, k) => scoreCampaign(team((g, i) => ({ transfer: g === g0 ? i < k : true })));
  assert.equal(gate(t('non-networker', 3), 'transfer-non'), 'pass');
  assert.equal(gate(t('non-networker', 2), 'transfer-non'), 'fail');
  assert.equal(gate(t('technician', 4), 'transfer-tech'), 'pass');
  assert.equal(gate(t('technician', 3), 'transfer-tech'), 'fail');
});

test('lesson 1: which result asks for what', () => {
  const r = (transfer, explanation, delayed) => scoreLesson({ lesson: { transfer: { fixedWithoutHelp: transfer } }, explanation, delayed }).decision;
  assert.equal(r(true, 2, true), 'build-next');
  assert.equal(r(true, 1, true), 'fix-explain');
  assert.equal(r(false, 3, true), 'change-lesson');
  assert.equal(r(true, 3, false), 'change-lesson');
  assert.equal(r(true, null, true), 'undecided');
  assert.equal(r(true, 3, null), 'undecided');
  assert.equal(scoreLesson({ lesson: null }).decision, 'undecided');
  assert.equal(scoreLesson({ lesson: { transfer: { fixedWithoutHelp: true }, delayed: { fixedWithoutHelp: false } }, explanation: 3, delayed: true }).decision, 'change-lesson', 'the log wins over the notes');
});

test('the facilitator\'s report: gates, decision, and what makes a log unfit', () => {
  const session = log([...start, cmd(1, 'diagnostic'), cmd(2, 'diagnostic'), cmd(3, 'change'), [4, 'mission-win', { id: 'M01' }], [5, 'exam-open', {}], [46, 'replay', { mission: 'M01' }]], { last: 50 * MIN });
  const day1 = log([[0, 'exam-open', {}], [1, 'lesson-step', { lesson: 'L01', step: 'transfer' }], [2, 'lesson-task-done', { lesson: 'L01', step: 'transfer' }], [3, 'lesson-finished', { lesson: 'L01', transferFault: 'no-return' }]], { inst: 1 });
  const files = { 'lesson.json': { raw: day1 }, 'a.json': { raw: session }, 'old.json': { raw: log([...start, cmd(1, 'diagnostic')], { last: 10 * MIN, inst: undefined }) }, 'none.json': { raw: { v: 1, sessions: [] } } };
  delete files['old.json'].raw.sessions[0].inst;
  const out = evaluate({ campaign: [{ id: 'P1', group: 'technician', log: 'a.json', transfer: true }, { id: 'P2', group: 'non-networker', log: 'old.json', transfer: null }, { id: 'P3', group: 'non-networker', log: 'none.json' }, { id: 'P4', group: 'technician', log: null }], lesson: [{ id: 'P1', log: 'none.json', explanation: 2 }, { id: 'P5', log: 'lesson.json' }] }, f => files[f]);
  assert.equal(out.campaign.decision, 'undecided');
  assert.equal(out.warnings.length, 8, out.warnings.join('\n'));
  const t = text(out);
  for (const s of ['VOLUNTARY REPEAT', 'P1: opened the exam course during the session', 'P2: recorded with instrument 1', 'P2: only 10 of 45 minutes', 'P3: the log holds no campaign', 'P4: no log', 'Lesson 1, P1', 'P1, Lesson 1: the log holds no lesson', 'P5, Lesson 1: recorded with instrument 1', 'P5, Lesson 1: opened the exam course before the lesson']) assert.ok(t.includes(s), s);
  assert.throws(() => evaluate({ campaign: [{ id: 'P1', group: 'expert', log: 'a.json' }] }, f => files[f]), /group must be/);
  assert.throws(() => evaluate({ campaign: [{ id: 'P1', group: 'technician', log: 'a.json' }, { id: 'P1', group: 'technician', log: 'a.json' }] }, f => files[f]), /twice/);
});
