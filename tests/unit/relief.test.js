import assert from 'node:assert/strict';
import test from 'node:test';
import { fieldMission } from '../../src/field/index.js';
import { healthy, settings } from '../../src/field/instruments.js';

function site(id, n = 0) {
  const job = fieldMission(id).make(n);
  const ref = settings(job, 'ref');
  return {
    ref, inspect: delta => job.read({ ...ref, ...delta }),
    reads: delta => job.read({ ...ref, ...delta }).diagram.pages.map(p=>p[1]),
    fails: delta => job.read({ ...ref, ...delta }).tests.filter(t=>!t.ok).map(t=>t.label),
  };
}

test('the read-only command lists identify unique simulated measurements on every installation', () => {
  for (let i=91; i<=95; i++) for (let n=0; n<8; n++) {
    const { diagram } = site('F'+i,n).inspect({});
    assert.equal(diagram.type, 'records');
    assert.equal(new Set(diagram.commands.map(([c]) => c.toLowerCase())).size, diagram.pages.length);
    for (const [j,[cmd,why]] of diagram.commands.entries()) {
      assert.ok(why.length > 40);
      assert.ok(diagram.pages[j][1].startsWith('> ' + cmd + '\n'));
    }
  }
});

test('the correct DHCP gateway can be read from each cache and a bad one leaves leases intact', () => {
  for (let n=0; n<8; n++) {
    const {ref, reads, fails} = site('F91',n);
    const [original,arp,echo] = reads({});
    assert.match(original,/169\.254\./);
    assert.ok(arp.includes(ref.router));
    assert.equal(echo.match(/Reply/g).length,3);
    const other = fieldMission('F91').make(n).fields[2].options.find(([v])=>v!==ref.router)[0];
    assert.deepEqual(fails({router:other}), ['Routed echoes']);
    const after = reads({router:other});
    assert.deepEqual(after.slice(0,2),[original,arp]);
    assert.equal(after[2].match(/Reply/g).length,1);
  }
});

test('both protocols tolerate a silent hop and a broken backup can hide behind a primary', () => {
  for (let n=0; n<8; n++) {
    const { reads, inspect, fails } = site('F92',n);
    for (const tr of reads({}).slice(0,2)) {
      assert.match(tr,/timed out/);
      assert.match(tr,/Live destination\n  3   8 ms/);
    }
    for (const ad of [111, 139, 254]) assert.ok(healthy(inspect({ad})));
    assert.deepEqual(fails({ad:255}), ['Backup cut test']);
    assert.deepEqual(fails({ad:109}), ['Primary route']);
  }
});

test('the original name record and the served answer are different evidence', () => {
  for (let n=0; n<8; n++) {
    const { ref, reads, fails } = site('F93',n);
    const [primary, resolver, fresh] = reads({});
    assert.equal(primary.includes('Address  ' + ref.a), n%2 === 0);
    assert.equal(resolver.includes('Address  ' + ref.a), false);
    assert.ok(fresh.includes('Address  ' + ref.a));
    assert.deepEqual(fails({reset:false}), ['Client lookup']);
    assert.deepEqual(fails({secure:false}), ['Forged response test']);
  }
});

test('the VLAN can be allowed but inactive and the radio can be powered without a session', () => {
  const sw = site('F94');
  assert.match(sw.reads({tag:141})[1], /112 \(inactive\)/);
  assert.match(sw.reads({tag:141})[2], /1,10,112\nAllowed and active\nGi0\/24  1,10$/);
  assert.deepEqual(sw.fails({gateway:'ACCESS-1'}), ['Routing point']);
  const ap = site('F95');
  assert.deepEqual(ap.fails({ch:6}), ['Local speed']);
  assert.match(ap.reads({ch:6})[2], /11 Mb\/s/);
  assert.deepEqual(ap.fails({mode:'Ad hoc pair'}), ['Managed profile','Local speed']);
});

test('rack position, HTTP exposure and data direction have independent negative tests', () => {
  assert.deepEqual(site('F96').fails({slot:9}), ['Rack elevation']);
  assert.deepEqual(site('F97').fails({firewall:'Both endpoints'}), ['Direct request']);
  for (let n=0; n<8; n++) {
    const {ref, reads, fails} = site('F98',n);
    assert.equal(ref.direction.startsWith('File server'),!(n%2));
    assert.ok(reads({})[0].includes(':' + ref.dest));
    assert.deepEqual(fails({slots:ref.slots-1}), ['PAT reservation','Import']);
    assert.deepEqual(fails({dest:20}), ['First data flow','Import']);
    assert.deepEqual(fails({control:20}), ['FTP control','Import']);
  }
});

test('workload placement, protected sign-in and controller authority are separately checked', () => {
  assert.deepEqual(site('F99').fails({target:'East'}), ['Permitted copies']);
  assert.deepEqual(site('F99').fails({capacity:9}), ['Smallest working link']);
  assert.deepEqual(site('F100').fails({policy:'MAC alone'}), ['Revoked session test']);
  assert.deepEqual(site('F100').fails({verify:'Validate internal CA'}), ['Identity check']);
  assert.deepEqual(site('F101').fails({gui:'Device GUI'}), ['Persistent control','Voice after sync']);
  assert.deepEqual(site('F101').fails({publish:false}), ['Voice after sync']);
});

test('replay capacity is calculated from the archived objects and the applicable interval', () => {
  for (let n=0; n<8; n++) {
    const {ref, reads, fails} = site('F102',n);
    const [counters,flows] = reads({});
    const [,duration] = counters.match(/interval (\d+) seconds/);
    const row = counters.split('\n').find(r=>r.startsWith(ref.counter));
    const [,begin,end] = row.match(/([\d.]+) → ([\d.]+) MB/);
    const rate = (+end - +begin) * 8 / +duration;
    const total = [...flows.matchAll(/(\d+) Mb\/s/g)].reduce((s,a)=>s+Number(a[1]),0);
    assert.equal(rate,total);
    assert.equal(rate - ref.alarm, 10 + 3*n);
    assert.deepEqual(fails({access:'v3 auth only'}),['Feed protection']);
  }
});

test('confirmed reports require the correct safeguard and unsupported inferences fail', () => {
  assert.deepEqual(site('F103').fails({hold:'Return to approved service'}), ['Disposition A']);
  assert.deepEqual(site('F103').fails({second:'Review source limits'}), ['Safeguard B']);
  assert.deepEqual(site('F104',1).fails({path:'Yes'}), ['Interception report']);
  assert.deepEqual(site('F104',2).fails({path:'No'}), ['Interception report']);
  const meeting = site('F105');
  assert.deepEqual(meeting.fails({run:'Run a live outage'}),['No interruption']);
  assert.deepEqual(meeting.fails({weak:meeting.ref.threat,threat:meeting.ref.weak}),['Risk statement']);
});
