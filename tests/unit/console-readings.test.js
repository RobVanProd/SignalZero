import test from 'node:test';
import assert from 'node:assert/strict';
import { interpret, latestReadings } from '../../src/content/console-readings.js';
import { LESSONS } from '../../src/content/lessons.js';
import { LessonRun } from '../../src/game/lesson.js';

const rows=(r,id,text)=>r.run(id,text).lines?.filter(x=>typeof x==='string') || [];
const lesson=id=>new LessonRun(LESSONS.find(x=>x.id===id));
const out=text=>({t:'out',text}),cmd=text=>({t:'cmd',text,prompt:'PC-A>'});

test('recognize guided diagnostics from the actual CLI, with evidence from stdout alone',()=>{
  const seen=new Set(),distinct=new Set();
  for (const lab of LESSONS) {
    const r=new LessonRun(lab);
    for (const s of lab.steps.filter(s=>s.support==='guided')){
      if(s.fresh)r.enter(r.indexOf(s.id));
      for(const {dev,text} of s.commands || []) {
        const output=rows(r,dev,text);
        if(text.startsWith('copy ')) rows(r,dev,''); // Enter: the name in brackets
        if(!output.some(l=>l.trim()) || !/^(?:show|ip |ping|curl|nslookup|dig|systemctl|journalctl|ipconfig|netsh|tracert|dhcpd|named-checkzone|route print)/.test(text)) continue;
        const item=interpret(text,output);
        assert.ok(item,lab.id+' '+text+' / '+output[0]);
        assert.ok(item.evidence.length && item.evidence.every(x=>output.includes(x)),text);
        assert.ok(item.right && item.trap && item.right!==item.trap && item.reason.length>40);
        assert.ok(item.terms.length>0,text);
        seen.add(lab.id);
        distinct.add(text);
      }
    }
  }
  assert.equal(seen.size,LESSONS.length);
  assert.ok(distinct.size>=60);
});

test('a worked prefix is calculated from that machine’s printed IPv4 settings',()=>{
  const run=lesson('L09');
  const short=rows(run,'PC-A','ipconfig /all');
  const dual=interpret('ipconfig /all',short);
  assert.match(dual.example[0][0],/192.168.10.0\/24/);
  assert.deepEqual(dual.example[2],['IPv4 gateway','192.168.10.1 falls inside this prefix.']);
  const output=['IPv4 Address. . . : 10.38.66.135(Preferred)','Subnet Mask . . : 255.255.255.192','Default Gateway . . : 10.38.66.20'];
  const x=interpret('ipconfig /all',output);
  assert.equal(x.example[0][0],'10.38.66.128/26');
  assert.match(x.example[1][1],/10.38.66.129 to 10.38.66.190 · 62/);
  assert.match(x.example[2][1],/outside/);
  assert.equal(interpret('ipconfig /all',output.slice(1)).example,undefined);
  const r=lesson('L01');
  assert.match(interpret('ip -4 addr',rows(r,'PC-A','ip -4 addr')).example[1][1],/254 addresses/);
});

test('tell absence of a response from an ICMP error, an HTTP result and an application error',()=>{
  const p=lesson('L01');
  const get=cmd=>interpret(cmd,rows(p,'PC-A',cmd));
  assert.equal(get('ping -c 1 192.168.20.10').title,'No route here');
  assert.equal(get('ping -c 2 192.168.10.99').title,'A device reported a problem');
  assert.match(get('ping -c 2 192.168.10.12').example[0][1],/0 missed .* 2 sent/);
  const silent=interpret('ping example',['Request timed out.','    Packets: Sent = 4, Received = 0, Lost = 4 (100% loss),']);
  assert.match(silent.example[0][1],/100%/);
  assert.equal(interpret('ping host',['Reply from 192.0.2.1: Destination host unreachable.','Sent = 1, Received = 1, Lost = 0']).example,undefined);
  const command='curl -i https://printer.bench.example/';
  for(const [code,title] of [[6,'Name resolution'],[7,'No completed request'],[28,'No completed request'],[60,'Identity check']])
    assert.equal(interpret(command,['curl: ('+code+') error']).title,title);
  for(const code of [200,401,403,404,503])
    assert.equal(interpret(command,['HTTP/1.1 '+code+' status']).title,'HTTP '+code);
  assert.equal(interpret(command,['no code shown']),undefined);
});

test('show only what appeared, omit trainer text, isolate commands and keep newest six',()=>{
  const lines=[out('100% packet loss'),cmd('ping host'),{t:'note',text:'Reply from hidden: time=1ms'},cmd('unknown'),out('100% packet loss')];
  assert.deepEqual(latestReadings(lines),[]);
  for(let i=0;i<10;i++)
    lines.push(cmd('ping -n 1 192.0.2.'+i),out('Reply from 192.0.2.'+i+': bytes=32 time=1ms TTL=64'),{t:'note',text:'trainer: a hint'});
  const saved=structuredClone(lines);
  const recent=latestReadings(lines);
  assert.deepEqual(lines,saved);
  assert.equal(recent.length,6);
  assert.equal(recent[0].command,'ping -n 1 192.0.2.9');
  assert.deepEqual(recent[5].evidence,['Reply from 192.0.2.4: bytes=32 time=1ms TTL=64']);
  assert.ok(!JSON.stringify(recent).includes('a hint'));
});

test('DNS labels are separate and switch membership and duplex readings keep their scope',()=>{
  const r=lesson('L03');
  const dns='nslookup records.bench.example';
  const direct=interpret(dns,rows(r,'PC-A',dns));
  assert.deepEqual(direct.example,[['Resolver',r.v.SRV],['Answer','records.bench.example → '+r.v.SRV]]);
  const c=lesson('L06');
  const print=cmd=>interpret(cmd,rows(c,'SW1',cmd));
  const status=print('show interfaces status');
  assert.deepEqual(status.example,[['Link up','Gi0/1, Gi0/2, Gi0/4'],['No link','Gi0/3']]);
  assert.equal(print('sh int g0/1').title,'Link and duplex');
  assert.equal(interpret('sh int status',['% Invalid input detected at marker.']),undefined);
});

test('a missing IPv6 record is a negative answer, and the placeholder DNS servers count as settings',()=>{
  const none=interpret('nslookup -type=AAAA host.example',['Server:  UnKnown','Address:  192.0.2.1','','*** No IPv6 address (AAAA) records available for host.example']);
  assert.equal(none.title,'A negative answer');
  assert.ok(none.evidence.some(l=>l.includes('No IPv6 address (AAAA)')));
  const all=interpret('ipconfig /all',['   DNS Servers . . . . . . . . . . . : fec0:0:0:ffff::1%1',' '.repeat(39)+'fec0:0:0:ffff::2%1']);
  assert.equal(all.title,'Client settings');
  assert.equal(all.evidence.length,2);
});

test('no record of a type, a failed TLS handshake and a request the server cannot read each get their own reading',()=>{
  const server=['Server:  UnKnown','Address:  10.42.10.10',''];
  assert.equal(interpret('nslookup -type=MX backup.example.net',server).title,'No record of this type');
  assert.equal(interpret('nslookup backup.example.net',[...server,'Name:    backup.example.net','Address:  203.0.113.20']).title,'A direct lookup');
  assert.equal(interpret('nslookup gone.example.net',[...server,"*** UnKnown can't find gone.example.net: Non-existent domain"]).title,'A negative answer');
  assert.equal(interpret('curl https://10.42.10.20:80',['curl: (35) schannel: next InitializeSecurityContext failed']).title,'TLS handshake');
  assert.equal(interpret('curl -i http://10.42.10.20:443',['HTTP/1.1 400 Bad Request']).title,'HTTP 400');
});

test('show logging is read as a logging policy only where a collector is set: a switch has none to compare with',()=>{
  const head=['Syslog logging: enabled','    Trap logging: level informational, 2 message lines logged'],event='*Oct 15 02:17:57.000: %SW_MATM-4-MACFLAP_NOTIF: Host 0242.1a00.0901 in vlan 10 is flapping between port Gi0/23 and port Gi0/24';
  assert.equal(interpret('show logging',[...head,'Log Buffer (4096 bytes):',event]),undefined);
  assert.equal(interpret('show logging',[...head,'        Logging to 10.42.10.10 (udp port 514)',event]).title,'Logging policy');
});
