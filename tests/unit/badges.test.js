import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { CORE } from '../../src/engine/operations.js';
import { APP,STAFF,NURSE,ROTA,ROUNDS,PUBLISH,CLINIC,ROLES,FACTORS,SCOPES,certificateProblem,badgeChecks } from '../../src/engine/badges.js';
import { configureBadges,collectRadio,accessTest,permission,radioInventory,matrix } from '../../src/game/badges.js';
import { Campaign,restoreShift } from '../../src/game/campaign.js';
import { MISSIONS,buildMissionStart } from '../../src/content/missions.js';
import { buildDistrict } from '../../src/content/district.js';
import { cli } from '../../src/content/faults.js';

const begin = MISSIONS.findIndex(m=>m.id==='M51');
const snapshot = buildMissionStart(buildDistrict,Engine,begin).snapshot();
function start(phase) {
  const e = new Engine(structuredClone(snapshot));
  const c = new Campaign(e);
  c.begin(begin+phase);
  assert.equal(c.evaluate().status,'open');
  const run = cli(e);
  const cmd = (dev,...lines)=>run(dev,...lines).lines.map(l=>l.text??l).join('\n');
  const check = () => { e.evaluateFlows({record:false}); return c.evaluate().status; };
  return {e,c,cmd,check,set:cfg=>configureBadges(e,cfg)};
}
const rota = 'curl -i https://' + CLINIC + ROTA;
const rounds = 'curl -i https://' + CLINIC + ROUNDS;

test('managed sign-in and accounting have independent port and path requirements. An open UDP socket alone is insufficient', () => {
  const {e,c,cmd,check,set} = start(0);
  assert.match(cmd(STAFF,'curl -i https://clinic.ops.example/health'),/200 OK/);
  assert.match(cmd(STAFF,rota),/503 Service/);
  assert.ok(!set({auth:22,acct:1813}));
  assert.ok(set({auth:1812,acct:514}));
  assert.match(cmd(STAFF,rota),/200 OK/);
  assert.equal(check(),'open');
  assert.equal(accessTest(e,'audit').ok,false);
  assert.ok(set({auth:1812,acct:1813}));
  assert.equal(check(),'verify');
  assert.ok(!c.evidenceStatus()[0].ok);
  assert.ok(accessTest(e,'audit').ok);
  assert.match(cmd(CORE,'journalctl -u freeradius -n 1'),/STAFF-LAPTOP \/rota.*granted/);
  cmd(CORE,'systemctl stop freeradius');
  assert.equal(check(),'open');
  assert.match(cmd(STAFF,rota),/503 Service/);
  cmd(CORE,'systemctl start freeradius');
  assert.equal(check(),'verify');
  cmd(STAFF,rota);
  assert.equal(check(),'verify');
  assert.ok(accessTest(e,'audit').ok);
  assert.equal(check(),'won');
});

test('each desk gets its minimal access. A missing identity or an offline clinic cannot substitute for an intentional refusal', () => {
  const {e,c,cmd,check,set} = start(1);
  const original = e.snapshot();
  const rows = matrix(e);
  assert.deepEqual(rows.flatMap(r=>r.results.map(x=>x.status)),[200,403,403,200,200,200]);
  assert.deepEqual(e.snapshot(),original);
  assert.ok(!set({staff:'__proto__',nurse:'ward'}));
  for (const staff of Object.keys(ROLES)) for (const nurse of Object.keys(ROLES)) {
    set({staff,nurse});
    assert.equal(matrix(e).every(r=>r.ok),staff==='front' && nurse==='ward');
  }
  set({staff:'front',nurse:'ward'});
  assert.equal(check(),'verify');
  cmd(APP,'systemctl stop nginx');
  assert.ok(!accessTest(e,'matrix').ok);
  assert.equal(check(),'open');
  cmd(APP,'systemctl start nginx');
  assert.equal(check(),'verify');
  assert.match(cmd(NURSE,rounds),/200 OK/);
  assert.equal(permission(e,NURSE,PUBLISH).status,403);
  assert.equal(permission(e,'DISPATCH-01',ROUNDS).status,401);
  assert.equal(c.evidenceStatus()[1].ok,false);
  assert.match(cmd(STAFF,rounds),/403 Forbidden/);
  assert.ok(accessTest(e,'matrix').ok);
  assert.equal(check(),'won');
});

test('revoking a missing factor and ending one session are distinct. Test both valid combinations and reject blanket revocations', () => {
  const {e,c,cmd,check,set} = start(2);
  assert.match(cmd(STAFF,rota),/401 Unauthorized/);
  const scopes = Object.keys(SCOPES);
  for (const revoked of scopes) for (const closed of scopes) for (const factors of Object.keys(FACTORS)) {
    set({revoked,closed,factors});
    const ok = revoked==='previous' && closed==='previous' && ['key','badge'].includes(factors);
    assert.equal(accessTest(e,'revoke').ok,ok,revoked+' '+closed+' '+factors);
  }
  set({revoked:'previous',closed:'previous',factors:'badge'});
  assert.equal(check(),'verify');
  assert.match(cmd(STAFF,rota),/200 OK/);
  assert.ok(c.evidenceStatus()[1].ok);
  set({revoked:'previous',closed:'previous',factors:'key'});
  assert.equal(check(),'verify');
  assert.ok(!c.evidenceStatus()[1].ok);
  assert.ok(accessTest(e,'revoke').ok);
  cmd(STAFF,rota);
  assert.equal(check(),'won');
});

test('the radio and wired MACs differ. Port isolation leaves the second radio on air, and protecting the approved guest service is mandatory', () => {
  const {e,c,cmd,check} = start(3);
  const [primary,spare] = radioInventory(e);
  assert.equal(primary.name,spare.name);
  assert.notEqual(spare.bssid,spare.uplink);
  const sw = 'ACCESS-SW';
  const table = cmd(sw,'en','show mac address-table vlan 30');
  assert.ok(table.split('\n').some(l=>l.includes(spare.uplink) && l.includes('Gi0/11')));
  assert.ok(!table.includes(spare.bssid));
  assert.ok(!collectRadio(e,primary.tag));
  assert.ok(!collectRadio(e,spare.tag));
  cmd(sw,'conf t','int g0/11','shutdown','end');
  assert.equal(check(),'open');
  assert.equal(accessTest(e,'survey').ok,false);
  assert.ok(!cmd(sw,'sh mac address-table vlan 30').includes(spare.uplink));
  cmd(sw,'conf t','int g0/6','shutdown','end');
  assert.ok(!collectRadio(e,primary.tag));
  assert.ok(collectRadio(e,spare.tag));
  assert.ok(!collectRadio(e,spare.tag));
  assert.equal(check(),'open');
  cmd(sw,'conf t','int g0/6','no shut','end');
  e.advance(4);
  assert.equal(check(),'verify');
  assert.ok(accessTest(e,'survey').ok);
  const resumed = restoreShift({s:e.snapshot(),camp:structuredClone(c.st)});
  assert.ok(resumed.eng.s.badges.readings.survey.ok);
  assert.ok(badgeChecks(resumed.eng).air);
  cmd('GUEST-KIOSK','curl https://portal.example.net/');
  assert.equal(check(),'won');
});

test('name, date and issuer checks stop before HTTP. Only validated requests on the installed service count as new proof', () => {
  const {e,c,cmd,check,set} = start(4);
  assert.equal(certificateProblem({names:['*.ops.example']},CLINIC),null);
  for (const target of ['ops.example','a.b.ops.example','clinic.ops.example.invalid'])
    assert.equal(certificateProblem({names:['*.ops.example']},target),'name');
  for (const [bundle,failure,win,lin] of [
    ['A','name',/WRONG_PRINCIPAL/,/alternative certificate/],
    ['B','expired',/CERT_EXPIRED/,/has expired/],
    ['C','untrusted',/UNTRUSTED_ROOT/,/local issuer/],
  ]) {
    set({bundle});
    assert.equal(check(),'open');
    assert.equal(badgeChecks(e).error,failure);
    assert.match(cmd(STAFF,rota),win);
    assert.match(cmd(CORE,rota),lin);
    assert.equal(permission(e,STAFF,ROTA).status,undefined);
  }
  assert.ok(!set({bundle:'__proto__'}));
  set({bundle:'D'});
  assert.equal(check(),'verify');
  assert.ok(accessTest(e,'chain').ok);
  set({bundle:'E'});
  assert.equal(check(),'verify');
  assert.ok(c.evidenceStatus().every(x=>!x.ok));
  e.event({type:'http',host:STAFF,url:'https://clinic.ops.example/rota',insecure:true,status:200,access:{logged:true}});
  assert.ok(!c.evidenceStatus()[1].ok);
  cmd(STAFF,rota);
  assert.ok(accessTest(e,'chain').ok);
  assert.equal(check(),'won');
});
