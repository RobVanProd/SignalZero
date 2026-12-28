import { commissionSite, verifySite } from '../../src/field/remote.js';
import { SURVEY } from '../../src/engine/wireless.js';
import { sampleRadio } from '../../src/game/wlan.js';
import { tuneLobby } from '../../src/content/airwaves.js';
import { repairProfile, testVpn } from '../../src/game/tunnels.js';
import { changePlant, plantTest } from '../../src/game/plant.js';
import { opsTest } from '../../src/game/operations.js';
import { repairOps } from '../../src/content/logbook.js';
import { accessTest,collectRadio } from '../../src/game/badges.js';
import { repairBadges } from '../../src/content/badges.js';
import { repairCloud } from '../../src/content/first-train.js';
import { cloudTest } from '../../src/game/station-cloud.js';
import { audioTest } from '../../src/game/platform-voices.js';
import { marketTest,repairMarket } from '../../src/game/market.js';
import { repairAudio } from '../../src/content/platform-voices.js';
import { repairPlant } from '../../src/content/power-light.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict, patchConnect, patchDisconnect, dhcpdConf, zoneFile, net } from '../../src/content/district.js';
import { MISSIONS, cli, buildMissionStart } from '../../src/content/missions.js';
import { Campaign } from '../../src/game/campaign.js';
import { Coach } from '../../src/game/coach.js';
import { iosIs, COACH } from '../../src/content/coach.js';
import { execute, createSession, saveFile } from '../../src/cli/index.js';

test('iosIs accepts IOS abbreviations and interface short names, rejects incomplete forms', () => {
  assert.ok(iosIs('sh int stat', 'show interfaces status'));
  assert.ok(iosIs('en', 'enable'));
  assert.ok(!iosIs('e', 'enable'), 'one letter is ambiguous on IOS');
  assert.ok(!iosIs('show int', 'show interfaces status'));
  assert.ok(iosIs('sh cable-diagnostics tdr int gi0/1', 'show cable-diagnostics tdr interface g0/1'));
  assert.ok(iosIs('show cable-diagnostics tdr interface GigabitEthernet0/1', 'show cable-diagnostics tdr interface g0/1'));
  assert.ok(iosIs('show cable-diagnostics tdr interface g 0/1', 'show cable-diagnostics tdr interface g0/1'));
  assert.ok(!iosIs('show cable-diagnostics tdr g0/1', 'show cable-diagnostics tdr interface g0/1'));
  assert.ok(!iosIs('show cable-diagnostics tdr interface g0/2', 'show cable-diagnostics tdr interface g0/1'));
  assert.ok(iosIs('do sh run | i ip route', 'show running-config'));
  assert.ok(!iosIs('sh ip route 10.42.10.20','show ip route 10.43.10.50'));
  assert.ok(!iosIs('sh vlan id 20','show vlan id 10'));
  assert.ok(iosIs('sh run | i logging','show running-config | include ntp|logging'));
});

/** A minimal stand-in for the App: what the coach reads and the feedback it gives. */
function harness(i) {
  const eng = i === 0 ? (() => { const e = new Engine(buildDistrict()); e.converge(); e.s.flows = []; return e; })() : buildMissionStart(buildDistrict, Engine, i);
  const camp = new Campaign(eng, i === 0 ? null : { index: i, phase: 'main', okSince: null, startT: eng.s.t, startChange: eng.s.changeSeq, startEvent: eng.s.eventSeq, hints: {}, results: [], done: false });
  if (i === 0) camp.begin(0);
  const said = [];
  const app = {
    eng, campaign: camp, mode: 'campaign', settings: { coach: true }, progress: {}, touch: false,
    saveProgress() {}, telemetry: { log() {} }, sound: { ok() {} },
    hud: { say: (text, who) => said.push({ who, text }), coachPulse() {} },
  };
  const coach = new Coach(app);
  coach.reset(MISSIONS[i]);
  const sessions = {};
  const run = (dev, ...lines) => {
    let r;
    for (const line of lines) {
      sessions[dev] ||= createSession(eng, dev);
      r = execute(eng, sessions[dev], line);
      r.tips = coach.onCommand(dev, line, r);
      coach.update();
    }
    return r;
  };
  const open = id => coach.noteOpen(id);
  return { eng, camp, coach, said, run, open };
}

test('coach M01: every step is reachable with the real commands, in order, with feedback for each', () => {
  const { eng, coach, said, run, open } = harness(0);
  assert.equal(coach.current().id, 'look');
  coach.lookTravel = 2; coach.update();
  coach.walkTravel = 2; coach.update();
  open('map');
  assert.equal(coach.current().id, 'open-sw');
  open('EDGE-RTR');
  assert.ok(said.some(s => /follow the orange marker/.test(s.text)), 'opening the wrong console redirects the player');
  open('ACCESS-SW');
  assert.equal(coach.current().id, 'enable');
  const early = run('ACCESS-SW', 'show cable-diagnostics tdr');
  assert.ok(early.tips.some(t => /user EXEC mode.*Type enable first/.test(t.text)), 'a command typed in user mode is explained');
  run('ACCESS-SW', 'en');
  run('ACCESS-SW', 'sh int stat');
  assert.equal(coach.current().id, 'tdr-run');
  run('ACCESS-SW', 'test cable-diagnostics tdr interface g0/1');
  // the owner's exact stumble: missing "interface"
  const bad = run('ACCESS-SW', 'show cable-diagnostics tdr');
  assert.ok(bad.tips.some(t => /type exactly: show cable-diagnostics tdr interface g0\/1/.test(t.text)), 'incomplete command gets a coaching note');
  const bad2 = run('ACCESS-SW', 'show cable-diagnostics tdr g0/1');
  assert.ok(bad2.tips.some(t => /The \^ marks/.test(t.text)), 'invalid input gets a coaching note');
  assert.equal(coach.current().id, 'tdr-show', 'rejected commands do not tick the step');
  const good = run('ACCESS-SW', 'show cable-diagnostics tdr interface g0/1');
  assert.ok(good.lines.some(l => /Open/.test(l)));
  assert.equal(coach.current().id, 'go-patch');
  assert.ok(said.some(s => /nothing is plugged into the front of the panel/.test(s.text)), 'the TDR result is explained');
  open('PATCH');
  assert.equal(coach.current().id, 'patch');
  patchConnect(eng, 'P01', 'P04');
  coach.update();
  assert.equal(coach.current().id, 'verify');
  assert.equal(said.filter(s => /^COACH · STEP/.test(s.who)).length, coach.steps.length - 1, 'one explanation per completed step');
});

test('coach: opening a later place early gives nothing away; every finding is still explained, in its turn', () => {
  const h = harness(0);
  h.coach.lookTravel = 2; h.coach.walkTravel = 2; h.coach.update();
  h.open('map');
  h.open('PATCH'); // the panel is right beside the switch
  assert.equal(h.coach.current().id, 'open-sw');
  assert.match(h.said.at(-1).text, /^This is PATCH\. The current step .* is at ACCESS-SW: follow the orange marker\.$/);
  h.open('ACCESS-SW');
  h.run('ACCESS-SW', 'enable', 'show interfaces status', 'test cable-diagnostics tdr interface g0/1', 'show cable-diagnostics tdr interface g0/1');
  assert.equal(h.coach.current().id, 'go-patch', 'having looked at the panel before is not being there now');
  assert.match(h.said.at(-1).text, /All four pairs are "Open"/);
  for (const [i, place, step] of [[1, 'CORE-SRV', 'open-pc'], [2, 'map:ipam', 'lookup'], [3, 'EDGE-RTR', 'trace']]) {
    const o = harness(i);
    o.open(place);
    assert.equal(o.coach.current().id, step, `${MISSIONS[i].id}: ${place} first`);
    assert.ok(!o.said.some(s => /^COACH · STEP/.test(s.who)));
  }
});

test('coach: whoever finds the switch without the lessons about the controls is not sent back to them', () => {
  const h = harness(0);
  h.open('ACCESS-SW');
  assert.equal(h.coach.current().id, 'enable');
});

test('coach M04: only a trace that ends at the router is explained as one', () => {
  const h = harness(3);
  h.open('DISPATCH-01');
  h.run('DISPATCH-01', 'tracert 10.42.10.10', 'tracert 10.42.30.77', 'tracert 198.51.100.2');
  assert.equal(h.coach.current().id, 'trace');
  assert.match(h.run('DISPATCH-01', 'tracert 203.0.113.20').lines.map(l => l.text ?? l).join('\n'), /^ {2}2 {2}10\.42\.10\.1 {2}reports: Destination host unreachable\./m);
  assert.equal(h.coach.current().id, 'open-rtr');
});

test('coach M01: fixing it directly skips the diagnostic steps instead of getting stuck on them', () => {
  const { eng, coach } = harness(0);
  coach.lookTravel = 2; coach.walkTravel = 2; coach.update();
  patchConnect(eng, 'P01', 'P04');
  coach.update();
  assert.equal(coach.current().id, 'verify');
});

test('coach M02–M04: the reference solution ticks every step up to verification', () => {
  const walk = {
    1: h => {
      h.open('DISPATCH-01'); h.run('DISPATCH-01', 'ipconfig /all');
      h.open('CORE-SRV'); h.run('CORE-SRV', 'systemctl status isc-dhcp-server', 'journalctl -u isc-dhcp-server');
      saveFile(h.eng, 'CORE-SRV', '/etc/dhcp/dhcpd.conf', dhcpdConf(h.eng.s.params)); h.coach.update();
      h.run('CORE-SRV', 'dhcpd -t -cf /etc/dhcp/dhcpd.conf', 'systemctl start isc-dhcp-server');
      h.open('DISPATCH-01'); h.run('DISPATCH-01', 'ipconfig /renew');
    },
    2: h => {
      h.open('DISPATCH-01'); h.run('DISPATCH-01', 'nslookup clinic.ops.example');
      h.open('map'); h.open('map:ipam');
      saveFile(h.eng, 'CORE-SRV', '/etc/bind/db.ops.example', zoneFile(h.eng.s.params, net(h.eng.s.params, 'clinic', 20), 2026101402)); h.coach.update();
      h.run('CORE-SRV', 'named-checkzone ops.example /etc/bind/db.ops.example', 'rndc reload');
      h.run('DISPATCH-01', 'ipconfig /flushdns');
    },
    3: h => {
      h.open('DISPATCH-01'); h.run('DISPATCH-01', 'tracert backup.example.net', 'tracert 203.0.113.20');
      h.open('EDGE-RTR'); h.run('EDGE-RTR', 'enable', 'show ip route', 'show running-config | include ip route');
      h.run('EDGE-RTR', 'configure terminal', 'no ip route 0.0.0.0 0.0.0.0 198.51.100.5', 'ip route 0.0.0.0 0.0.0.0 198.51.100.1', 'end');
    },
  };
  for (const i of [1, 2, 3]) {
    const h = harness(i);
    const seen = [];
    const orig = h.coach.celebrate.bind(h.coach);
    h.coach.celebrate = s => { seen.push(s.id); orig(s); };
    walk[i](h);
    const id = MISSIONS[i].id;
    assert.equal(h.coach.current()?.id, 'verify', `${id}: stuck at ${h.coach.current()?.id} (ticked ${seen.join(',')})`);
    assert.deepEqual(seen, COACH[id].slice(0, -1).map(s => s.id), `${id}: every step is ticked in order, none skipped`);
  }
});

test('coach is off in challenges and when the setting is off', () => {
  const h = harness(0);
  h.coach.app.settings.coach = false;
  assert.equal(h.coach.active, false);
  h.coach.app.settings.coach = true;
  h.coach.app.mode = 'challenge';
  assert.equal(h.coach.active, false);
});

for (const m of MISSIONS.filter(m => ['M05','M06','M07','M08','M09','M10'].includes(m.id) || m.act >= 3)) {
  test(m.id + ': follow the coach through the consoles to fresh user evidence', () => {
    const { eng, camp, coach, run, open } = harness(MISSIONS.indexOf(m));
    const send = (dev, line) => {
      camp.markBefore();
      const r = run(dev, line);
      const output = r.lines.map(l => l.text ?? l).join('\n');
      assert.ok(!r.unknown && !r.unsimulated, line + ' ' + output);
      assert.doesNotMatch(output, /% Invalid input|% Incomplete command|not recognized as an internal|command not found/, line);
      camp.evaluate('command');
      coach.update();
    };
    const enabled = new Set();
    camp.evaluate();
    coach.update();
    for (const s of coach.steps) {
      if (s.proof !== undefined && camp.evidenceStatus()[s.proof].ok) continue;
      assert.equal(coach.current()?.id, s.id, m.id + ' expected ' + s.id);
      if (s.open) { open(s.open); continue; }
      if (m.market && !s.cmd) {
        if (s.id==='market') assert.ok(repairMarket(eng));
        else assert.ok(marketTest(eng,m.market.tests[s.proof].test).ok,s.id);
        camp.evaluate('action');
        coach.update();
        continue;
      }
      if (m.announcements && !s.cmd) {
        if (s.id === 'audio') assert.ok(repairAudio(eng));
        else assert.ok(audioTest(eng,m.announcements.tests[s.proof].test).ok,s.id);
        camp.evaluate('action');
        coach.update();
        continue;
      }
      if (m.cloud && !s.cmd) {
        if (s.id === 'cloud') assert.ok(repairCloud(eng));
        else assert.ok(cloudTest(eng,m.cloud.tests[s.proof].test).ok,s.id);
        camp.evaluate('action');
        coach.update();
        continue;
      }
      if (m.badges && !s.cmd) {
        if (s.id === 'access') assert.ok(repairBadges(eng));
        else if (s.id === 'collect') assert.ok(collectRadio(eng,'ST-19'));
        else assert.ok(accessTest(eng,m.badges.tests[s.proof].test).ok,s.id);
        camp.evaluate('action');
        coach.update();
        continue;
      }
      if (m.operations && !s.cmd) {
        if (s.id === 'manager') repairOps(eng);
        else if (s.where === 'VOIP-PHONE') eng.event({ type:'voip-test',mos:eng.s.flowState.voice.metric.mos });
        else assert.ok(opsTest(eng,m.operations.tests[s.proof].test,800).ok, s.id);
        camp.evaluate('action');
        coach.update();
        continue;
      }
      if (m.plant && !s.cmd) {
        if (s.id === 'cross') changePlant(eng,'crossed');
        else if (s.id === 'locate') assert.ok(!plantTest(eng,'trace').ok);
        else if (s.id === 'plant' || s.id === 'service') repairPlant(eng);
        else if (s.where === 'VOIP-PHONE') eng.event({ type:'voip-test',mos:eng.s.flowState.voice.metric.mos });
        else assert.ok(plantTest(eng,m.plant.tests[s.proof].test).ok, s.id);
        camp.evaluate('action');
        coach.update();
        continue;
      }
      if (m.vpn && !s.cmd) {
        if (s.id === 'policy') assert.ok(repairProfile(eng));
        else assert.ok(testVpn(eng, s.id.slice(4)).ok, s.id);
        camp.evaluate('action');
        coach.update();
        continue;
      }
      if (m.wireless && !s.cmd) {
        if (s.id === 'tune') assert.ok(tuneLobby(eng, m.wireless));
        else assert.ok(sampleRadio(eng, SURVEY.find(p => p.id === s.where)).ok);
        camp.evaluate('action');
        coach.update();
        continue;
      }
      if (m.response && !s.cmd) {
        if (s.id === 'remote') commissionSite(eng);
        else if (s.id === 'site-proof') assert.equal(verifySite(eng), true);
        else if (s.where === 'CCTV') eng.event({ type: 'view', what: 'cctv', live: eng.s.flowState.cams.metric.reach });
        else if (s.where === 'VOIP-PHONE') eng.event({ type: 'voip-test', mos: eng.s.flowState.voice.metric.mos });
        else assert.fail('No interaction for ' + s.where);
        camp.evaluate('action');
        coach.update();
        continue;
      }
      const { dev, text } = s.cmd;
      if (eng.s.devices[dev].os === 'ios' && !enabled.has(dev)) {
        send(dev, 'enable');
        enabled.add(dev);
      }
      for (const line of s.lines || [text]) {
        send(dev, line);
        if (line.startsWith('copy ')) send(dev, ''); // Enter takes the file name
        if (line.startsWith('nano ')) {
          const path = line.slice(5);
          const original = eng.s.devices[dev].files[path];
          const edited = m.id === 'M08' ? original.replace('10.42.40.0 netmask 255.255.255.224', '10.42.40.128 netmask 255.255.255.192')
            .replace('10.42.40.10 10.42.40.30', '10.42.40.140 10.42.40.190').replace('routers 10.42.40.1;', 'routers 10.42.40.129;')
            : original.replace('via: 10.42.10.254', 'via: 10.42.10.1');
          saveFile(eng, dev, path, edited);
          coach.update();
        }
      }
      if (camp.st.phase === 'main') {
        eng.advance(m.response?.wait && s.lines ? 55 : 4);
        camp.evaluate();
        coach.update();
      }
    }
    assert.ok(['armed', 'complete'].includes(camp.st.phase), JSON.stringify(camp.evaluate()));
  });
}

test('M20 requires both repairs and discards stale proof even if the desks are tested out of order', () => {
  const { run, camp, eng, coach } = harness(19);
  const chart = 'curl https://clinic.ops.example/health';
  run('CLINIC-APP', 'systemctl start nginx');
  run('DISPATCH-01', chart);
  assert.equal(camp.evaluate().status, 'open');
  run('DIST-SW-B', 'enable', 'configure terminal', 'interface g0/2', 'no shutdown', 'end');
  eng.advance(5);
  assert.equal(camp.evaluate().status, 'verify');
  assert.deepEqual(camp.evidenceStatus().map(e => e.ok), [false, false]);
  run('NURSE-STATION', chart);
  assert.equal(camp.evaluate().status, 'verify');
  coach.update();
  assert.equal(coach.current().where, 'DISPATCH-01');
  run('CLINIC-APP', 'systemctl stop nginx');
  assert.equal(camp.evaluate().status, 'open');
  coach.update();
  assert.equal(coach.current().id,'fix-0');
  assert.equal(coach.current().where,'CLINIC-APP');
  assert.ok(!coach.done.has('verify'));
  coach.reset(camp.mission,camp.st.coach.M20);
  assert.equal(coach.current().id,'fix-0');
  run('CLINIC-APP', 'systemctl start nginx');
  assert.equal(camp.evaluate().status, 'verify');
  run('DISPATCH-01', chart);
  assert.equal(camp.evaluate().status, 'verify');
  coach.update();
  assert.equal(coach.current().where, 'NURSE-STATION');
  run('NURSE-STATION', chart);
  assert.equal(camp.evaluate().status, 'won');
});

test('opening the link during sign-off returns the coach to the patch and keeps earlier diagnostics', () => {
  const {eng,camp,coach}=harness(0);
  patchConnect(eng,'P01','P04');
  assert.equal(camp.evaluate().status,'verify');
  coach.update();
  assert.equal(coach.current().id,'verify');
  patchDisconnect(eng,'P01');
  assert.equal(camp.evaluate().status,'open');
  coach.update();
  assert.equal(coach.current().id,'patch');
  assert.ok(coach.done.has('tdr-show'));
  assert.equal(coach.last,null);
});

test('a new IOS diagnostic accepts abbreviations and still checks the interface', () => {
  const {run,coach}=harness(6);
  run('STAFF-LAPTOP','ipconfig /all');
  run('EDGE-RTR','enable','sh run int gi0/1.10');
  assert.equal(coach.current().id,'compare');
  run('EDGE-RTR','sh run int gi0/1.30');
  assert.equal(coach.current().id,'staff');
});
