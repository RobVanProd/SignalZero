import assert from 'node:assert/strict';
import test from 'node:test';
import { airtime, block, evaluateRadio, KIOSK, signalAt, SURVEY, surveyStop } from '../../src/engine/wireless.js';
import { lobbyCell, deployRadio, pendingRadio, sampleRadio } from '../../src/game/wlan.js';
import { AIRWAVES, ADAPTER, PORTAL, tuneLobby } from '../../src/content/airwaves.js';
import { buildMissionStart, MISSIONS, cli } from '../../src/content/missions.js';
import { buildDistrict } from '../../src/content/district.js';
import { Engine } from '../../src/engine/engine.js';
import { Campaign, restoreShift } from '../../src/game/campaign.js';
import { parseIp } from '../../src/engine/ipv4.js';

const kiosk = 'GUEST-KIOSK';
const visit = phase => {
  const index = MISSIONS.findIndex(m => m.id === AIRWAVES[phase].id);
  const eng = buildMissionStart(buildDistrict, Engine, index);
  const campaign = new Campaign(eng);
  campaign.st.index = index;
  campaign.st.startEvent = eng.s.eventSeq;
  assert.equal(campaign.evaluate('action').status, 'open');
  return { eng, campaign, cell: eng.s.wlan, send: cli(eng) };
};
const output = command => command.lines.map(l => l.text ?? l).join('\n');
const path = eng => eng.probe({ from: kiosk, dst: parseIp('203.0.113.80'), proto: 'tcp', dport: 443, record: false });

test('bonded centers use fixed pairs, overlaps are continuous and different bands do not compete', () => {
  assert.equal(block({ channel: 6, width: 20 }).center, 2437);
  assert.equal(block({ channel: 6, width: 80 }), null);
  const lower = block({ channel: 36, width: 40 });
  assert.deepEqual(lower, { low: 5170, high: 5210, center: 5190 });
  assert.deepEqual(block({ channel: 40, width: 40 }), lower);
  assert.equal(block({ channel: 44, width: 40 }).low, lower.high);
  for (const channel of [36,40,44,48]) assert.equal(block({ channel, width: 80 }).center, 5210);
  const n = [{ channel: 1, width: 20, busy: 60 }];
  const meter = channel => airtime({ channel, width: 20 }, n);
  assert.deepEqual(meter(1), { busy: 70, adjacent: 0, competing: 60 });
  assert.deepEqual(meter(3), { busy: 40, adjacent: 30, competing: 0 });
  assert.equal(meter(6).busy, 10);
  assert.equal(meter(36).busy, 10);
});

test('both directions use distance and glass loss, AP output does not boost the handset', () => {
  const c = lobbyCell(3);
  const desk = SURVEY[1];
  const low = signalAt(c.config, desk);
  const high = signalAt({ ...c.config, power: 22 }, desk);
  assert.equal(high.up, low.up);
  assert.equal(high.down - low.down, 16);
  assert.ok(high.up < high.down);
  assert.equal(evaluateRadio(c).coverage, false);
  c.config.power = 14;
  assert.ok(evaluateRadio(c).coverage);
  c.config.power = 22;
  assert.ok(evaluateRadio(c).edge.down > -77);
  assert.equal(evaluateRadio(c).coverage, false);
  assert.equal(surveyStop(KIOSK), undefined);
  assert.equal(surveyStop(desk).name, 'Dispatch desk');
});

test('M31 association precedes DHCP, the new media event brings back an actual routed session and the WLAN report is local', () => {
  const {eng, campaign, cell, send} = visit(0);
  assert.equal(eng.portUp(kiosk, 'wlan0'), false);
  assert.equal(eng.portUp('GUEST-AP','eth0'), true);
  assert.match(output(send(kiosk, ADAPTER)), /disconnected/);
  assert.match(output(send('DISPATCH-01', ADAPTER)), /no wireless interface/i);
  assert.notEqual(path(eng).status, 'ok');
  assert.equal(eng.s.flowState.guest.ok, false);
  assert.ok(deployRadio(eng, { ...cell.config, ssid: 'HMN-Guest' }));
  assert.match(eng.linkStatus('ap-kiosk').reason, /security/);
  assert.ok(deployRadio(eng, { ...cell.config, mode: 'WPA2' }));
  assert.equal(eng.portUp(kiosk, 'wlan0'), true);
  assert.equal(campaign.evaluate().status, 'open', 'legacy-only policy would silently downgrade new visitors');
  assert.ok(tuneLobby(eng, AIRWAVES[0]));
  assert.equal(campaign.evaluate().status, 'verify');
  assert.equal(path(eng).status, 'ok');
  assert.equal(eng.s.devices[kiosk].lease.serverDev, 'CORE-SRV');
  assert.match(output(send(kiosk, ADAPTER)), /HMN-Guest/);
  assert.equal(campaign.evaluate().status, 'verify');
  send(kiosk, PORTAL);
  assert.equal(campaign.evaluate('command').status, 'won');
});

test('M32 and M33 interference changes the live packet path even at a strong signal', () => {
  for (const phase of [1,2]) {
    const { eng, cell, campaign } = visit(phase);
    const before = path(eng);
    const radio = evaluateRadio(cell).link;
    assert.ok(radio.rf.down > -67 && radio.up);
    assert.ok(before.pass < .9 && before.pass > 0);
    assert.ok(eng.s.flowState.guest.degraded || !eng.s.flowState.guest.ok);
    const alt = phase === 1 ? { channel: 6 } : { channel: 40, width: 40 };
    Object.assign(cell.draft, alt);
    assert.ok(pendingRadio(cell));
    assert.equal(path(eng).pass, before.pass);
    assert.ok(deployRadio(eng));
    assert.ok(path(eng).pass >= .99);
    const link = evaluateRadio(cell).link;
    assert.equal(link.rf.down, radio.rf.down);
    if (phase === 2) assert.ok(link.phy < radio.phy && link.effective > radio.effective);
    assert.equal(campaign.evaluate().status, 'verify');
    assert.ok(deployRadio(eng, cell.previous));
    assert.equal(campaign.evaluate().status, 'open');
  }
});

test('M34 uses real locations, keeps drafts across reload and invalidates even a healthy-to-healthy revision', () => {
  const { eng, cell, campaign } = visit(3);
  assert.equal(sampleRadio(eng, KIOSK), undefined);
  assert.equal(sampleRadio(eng, SURVEY[1]).ok, false);
  cell.draft.power = 14;
  assert.equal(sampleRadio(eng, SURVEY[1]), undefined);
  assert.equal(deployRadio(eng, { ...cell.draft, channel: 3, width: 80 }), false);
  assert.equal(deployRadio(eng, { ...cell.draft, power: 20 }), false);
  const saved = { s: eng.snapshot(), camp: structuredClone(campaign.st) };
  const resume = restoreShift(saved);
  const restored = resume.eng;
  const run = new Campaign(restored, resume.camp);
  assert.equal(restored.s.wlan.draft.power, 14);
  assert.equal(restored.s.wlan.config.power, 6);
  assert.ok(deployRadio(restored));
  assert.equal(run.evaluate().status, 'verify');
  for (const p of SURVEY) assert.ok(sampleRadio(restored, p).ok);
  assert.deepEqual(run.evidenceStatus().map(e => e.ok), [true,true,false,false]);
  assert.ok(deployRadio(restored, { ...restored.s.wlan.config, channel: 40 }));
  assert.equal(run.evaluate().status, 'verify');
  assert.deepEqual(run.evidenceStatus().map(e => e.ok), [false,false,false,false]);
  assert.deepEqual(restored.s.wlan.samples, {});
  const damaged = restored.snapshot();
  damaged.wlan.config.width = 120;
  const repair = restoreShift({ s: damaged, camp: structuredClone(run.st) });
  assert.equal(repair.eng.s.wlan.config.width, 40);
  assert.equal(repair.camp.okSince, null);
});

test('M35 separates Wi-Fi association from the Ethernet uplink and requires new observations after service returns', () => {
  const { eng, send, campaign } = visit(4);
  assert.match(output(send(kiosk, ADAPTER)), /connected/);
  assert.ok(eng.portUp(kiosk, 'wlan0'));
  assert.ok(!eng.portUp('GUEST-AP', 'eth0'));
  tuneLobby(eng, AIRWAVES[4]);
  assert.equal(campaign.evaluate().status, 'open');
  assert.equal(eng.s.flowState.guest.ok, false);
  sampleRadio(eng, SURVEY[0]);
  send('ACCESS-SW','enable','configure terminal','interface g0/6','no shutdown','end');
  assert.equal(campaign.evaluate().status, 'verify');
  assert.ok(campaign.evidenceStatus().every(p => !p.ok));
});
