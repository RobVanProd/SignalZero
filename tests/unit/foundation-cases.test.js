import assert from 'node:assert/strict';
import test from 'node:test';
import { LessonRun, lessonRecord, priorCase, lessonDue } from '../../src/game/lesson.js';
import { LESSONS } from '../../src/content/lessons.js';
import { fmtMask } from '../../src/engine/ipv4.js';
import { healthUrl, serviceName, ZONE_FILE, LEASE_FILE } from '../../src/content/service-bench.js';
import { PANELS } from '../../src/content/copper-bench.js';
import { TRANSIT, FLOORS } from '../../src/content/network-bench.js';

const day=86400000;
function repair(r) {
  const {v,variant:site}=r;
  const t=TRANSIT[site], f=FLOORS[site], p=PANELS[site];
  const type=(id,...lines)=>lines.forEach(line=>r.run(id,line));
  const edit=(id,...lines)=>type(id,'enable','configure terminal',...lines,'end');
  switch (r.st.transferFault) {
    case 'no-return':return type('SRV','ip route add default via '+v['R1-far']);
    case 'no-default':case 'wrong-gateway':case 'gateway-is-host':
      return type('PC-A','ip route replace default via '+v['R1-lan']);
    case 'stopped':return type('SRV','systemctl start isc-dhcp-server');
    case 'no-helper':return edit('R1','int gi0/0','ip helper-address '+v.SRV);
    case 'semicolon':case 'lease-router':{
      const file=r.run('SRV','nano '+LEASE_FILE).editor;
      const fixed=file.text.replace(/(range [^;\n]+)\n/,'$1;\n').replace(v.unused,v['R1-lan']);
      assert.notEqual(fixed,file.text);
      r.saveFile(file.dev,file.path,fixed);
      type('SRV','dhcpd -t -cf '+LEASE_FILE,'systemctl restart isc-dhcp-server');
      return type('PC-A','ipconfig /release');
    }
    case 'old-zone':{
      const file=r.run('SRV','nano '+ZONE_FILE).editor;
      const fixed=file.text.replace(v['PC-B'],v.SRV).replace('47 ; serial','48 ; serial');
      r.saveFile(file.dev,file.path,fixed);
      type('SRV','named-checkzone bench.example '+ZONE_FILE,'rndc reload');
      return type('PC-A','ipconfig /flushdns');
    }
    case 'old-cache':return type('PC-A','ipconfig /flushdns');
    case 'dns-off':return type('SRV','systemctl start named');
    case 'web-off':return type('SRV','systemctl start nginx');
    case 'specific':return edit('R1','no ip route '+v.far.net+' '+fmtMask(v.far.len)+' '+v['PC-B']);
    case 'bad-default':return edit('R1','no ip route 0.0.0.0 0.0.0.0 '+t.wrong,'ip route 0.0.0.0 0.0.0.0 '+t.r2);
    case 'return-route':case 'small-return':return edit('R2','ip route '+v.lan.net+' '+fmtMask(v.lan.len)+' '+t.r1);
    case 'pruned':return edit('SW1','int gi0/4','switchport trunk allowed vlan add '+f.guest);
    case 'wrong-floor':return edit('SW1','int gi0/2','switchport access vlan '+f.guest);
    case 'first-match':return edit('R1','ip access-list extended VISITORS','no 5');
    case 'detached':return edit('R1','interface g0/0.'+f.guest,'ip access-group VISITORS in');
    case 'forced':return edit('R1','int g0/0','speed auto','duplex auto');
    case 'disabled':return edit('SW1','int '+p.uplink,'no shutdown');
    case 'serial':case 'spare':case 'missing-cord':
      if (r.st.transferFault!=='missing-cord') assert.ok(r.cord(r.st.transferFault==='serial'?p.serial:p.extra).ok);
      return assert.ok(r.cord(p.switch,p.router).ok);
    default:assert.fail(r.st.transferFault);
  }
}
function sign(r) {
  const a=l=>r.run('PC-A',l), b=l=>r.run('PC-B',l);
  const url='curl -i '+healthUrl(r.v), ping='ping -n 1 ';
  switch(r.lesson.id) {
    case 'L01':return a('ping -c 1 '+r.v.SRV);
    case 'L02':a('ipconfig /renew');return a(ping+r.v.SRV);
    case 'L03':return a(url);
    case 'L04':a(ping+r.v.SRV);b(ping+r.v.SRV);return a(url);
    case 'L05':a(url);b('nslookup -type=A '+serviceName(r.v));return b(url);
    case 'L06':r.run('SW1','show interfaces status');a(ping+r.v['PC-B']);return a(ping+r.v['R1-lan']);
  }
}
for (const lesson of LESSONS.slice(0,6)) {
  test(lesson.id+' · first case, old saves and later calls use the intended plans',()=>{
    const first=new LessonRun(lesson,{startAt:'transfer'});
    assert.equal(first.variant,'P');
    const old=first.save();
    delete old.transferSite;
    const loaded=new LessonRun(lesson,{resume:old});
    assert.equal(loaded.variant,'P');
    assert.equal(loaded.step.fresh.variant,'P');
    assert.ok(loaded.step.reveal[loaded.st.transferFault]);
    let previous=first.st;
    const sites=new Set();
    for(let seed=0;seed<30;seed++){
      const draw=lesson.draw(seed,previous);
      sites.add(draw.transferSite);
      assert.notEqual(draw.transferSite,previous.transferSite);
      assert.notEqual(draw.transferFault,previous.transferFault);
      previous=draw;
    }
    assert.equal(sites.size,2);
    const study=new LessonRun(lesson,{startAt:'transfer',previous,working:false});
    assert.equal(study.variant,'P');
    assert.equal(study.transfer,null);
    assert.equal(study.summary().transferSite,undefined);
  });
  for(const site of ['C','D']) for (const fault of lesson.rechecks) {
    test(lesson.id+' · recheck '+site+' / '+fault,()=>{
      const previous={transferSite:site==='C'?'D':'C',transferFault:lesson.faults.find(f=>f!==fault)};
      const opts={previous,transferFault:fault,startAt:'transfer'};
      const trial=new LessonRun(lesson,opts);
      assert.equal(trial.variant,site);
      assert.equal(trial.st.transferFault,fault);
      assert.ok(lesson.cases[fault] && trial.step.reveal[fault]);
      const content=JSON.stringify(trial.step);
      assert.doesNotMatch(content,/10\.20\.(30|31)|172\.18\.7\.|roster\.bench|Bench B|undefined/);
      sign(trial);
      assert.equal(trial.isDone(),false);
      const r=new LessonRun(lesson,{resume:JSON.parse(JSON.stringify(trial.save({dev:'PC-A'})))});
      assert.equal(r.st.transferFault,fault);
      assert.equal(r.variant,site);
      repair(r);
      assert.equal(r.isDone(),false);
      sign(r);
      const snapshot=JSON.stringify(r.eng.s);
      assert.ok(r.step.done(r.ctx()));
      assert.ok(r.step.proof(r.ctx()).every(t=>t.state==='pass'));
      assert.equal(JSON.stringify(r.eng.s),snapshot);
      assert.ok(r.finishTask());
      assert.equal(r.afterResult(),'explain');
      r.answerExplain('I tested the application again after making the change.');
      const index=r.step.check.options.findIndex(o=>o.fault===fault);
      assert.ok(r.answerCheck(index).correct);
      const summary=r.summary(),at=summary.transferStartedAt-day;
      const old=lessonRecord(null,{...summary,transferSite:'P',transferFault:previous.transferFault,transferStartedAt:at-200},at);
      assert.ok(lessonRecord(old,summary).recheck);
      assert.ok(!lessonRecord(old,{...summary,gaveUp:['transfer']}).recheck);
    });
  }
}

for (const l of LESSONS) {
  test(l.id+' · delayed cases differ from the first solo even with intervening attempts',()=>{
    const initial=l.draw(1);
    const more=l.draw(3,initial);
    const record={firstSolo:{at:1000,site:initial.transferSite,fault:initial.transferFault},...more};
    assert.ok(!lessonDue(record,day+999));
    assert.ok(lessonDue(record,day+1000));
    assert.equal(priorCase(more,record,day+999),more);
    const ref=priorCase(more,record,day+1000);
    for(let seed=0;seed<40;seed++){
      const next=l.draw(seed,ref);
      assert.notEqual(next.transferSite,initial.transferSite);
      assert.notEqual(next.transferFault,initial.transferFault);
      assert.notEqual(next.transferFault,more.transferFault);
    }
    assert.equal(priorCase(more,{...record,recheck:{}},day+1000),more);
  });
}
