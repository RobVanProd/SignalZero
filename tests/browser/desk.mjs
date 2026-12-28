// Same build as the room. Keep WebGL disabled from launch through the
// course record, a fresh campaign, a phone replay and seven independent calls.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { engine, launchBrowser, noRenderer } from './portable.mjs';
import { MISSIONS } from '../../src/content/missions.js';
import { ALL_FAULTS } from '../../src/content/challenges.js';

const html=readFileSync(process.env.SZ_HTML || new URL('../../dist/signal-zero.html',import.meta.url));
const server=createServer((req,res)=>{
  res.writeHead(200,{'content-type':'text/html; charset=utf-8'});
  res.end(html);
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const url='http://127.0.0.1:'+server.address().port+'/';
const browser=await launchBrowser(true);
const errors=[];
let passed=0;
const wide={width:1366,height:800}, phone={width:360,height:740};
const create=async options=>{
  const p=await browser.newPage({ viewport:wide,...options });
  if (engine==='webkit') await noRenderer(p);
  p.setDefaultTimeout(18000);
  p.on('pageerror',e=>errors.push(String(e.stack || e)));
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  await p.route('**/*',route=>{
    if(route.request().url().startsWith(url))return route.continue();
    errors.push('External request '+route.request().url().slice(0,80));
    return route.abort();
  });
  return p;
};
const check=async(name,fn)=>{
  await fn();
  assert.deepEqual(errors,[]);
  console.log('PASS',name);
  passed++;
};
const btn=(p,name)=>p.getByRole('button',{name}).first().click();
const escape=p=>p.keyboard.press('Escape');
const command=async(p,...lines)=>{
  const input=p.locator('.cmdline input');
  for(const line of lines) { await input.fill(line); await input.press('Enter'); }
};
const start=p=>btn(p,/^start incident/i);
const open=(p,id)=>p.locator('[data-station="'+id+'"]').click();
const act=async(p,id,...lines)=>{
  await open(p,id);
  await command(p,...lines);
  await escape(p);
};
const next=(p,id)=>p.locator('.dk-jump[data-to="'+id+'"]').click();
const tab=(p,i)=>p.locator('.dk-tabs button').nth(i).click();
const result=async(p,title)=>{
  await p.waitForFunction(()=>!!window.SZ.scene?.skippableAt);
  await p.waitForFunction(()=>performance.now()>window.SZ.scene?.skippableAt);
  await p.keyboard.press('Space');
  await p.getByText(title,{exact:true}).first().waitFor();
};
const locate=(p,id)=>p.locator('[data-links="'+id+'"]');
const fit=async(p,label)=>{
  const overflow=await p.evaluate(()=>{
    const els=document.querySelectorAll('#hud,.dk-bar,.dk-tabs,.dk-work,.dk-board,.dk-order,.dk-status,.dk-key,.dk-slot,.dk-links,.dk-trace,.dk-ports button,.dk-jump,.dk-tabs button,.dk-work .mission,.dk-work .services,.dk-hot button,.dk-register h3');
    return [...els].filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+1)
      .map(e=>[e.className,e.textContent.slice(0,26),e.scrollWidth,e.clientWidth]);
  });
  assert.deepEqual(overflow,[],label);
};
const setup=async(p,index)=>{
  await p.evaluate(i=>{
    const a=window.SZ;
    a.clearDesk();
    a.replayMission(i);
  },index);
  await start(p);
};

async function campaign() {
  const p=await create({viewport:phone,hasTouch:true,isMobile:engine!=='firefox'});
  await check('desk opens in a browser with no WebGL, work order first on a phone',async()=>{
    await p.goto(url);
    await p.locator('[data-day=campaign]').click();
    await start(p);
    assert.deepEqual(await p.evaluate(()=>[window.SZ.desk,document.querySelectorAll('#view canvas').length]),[true,0]);
    await p.locator('.dk-order .coach').waitFor();
    assert.match(await p.innerText('.dk-order'),/open the network map/i);
    await next(p,'HOLO');
    await p.locator('.map-svg svg').waitFor();
    await escape(p);
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.to),'ACCESS-SW');
    await tab(p,1);
    assert.equal(await p.locator('[data-station=DIST-SW-B]').isDisabled(),true);
    assert.equal(await p.locator('[data-station=ROGUE-AP]').isVisible(),false);
    await locate(p,'EDGE-RTR').click();
    assert.match(await p.innerText('.dk-ports'),/admin down/i);
    assert.doesNotMatch(await p.innerText('.dk-ports'),/ACCESS-SW/);
    await escape(p);
    await locate(p,'ACCESS-SW').click();
    assert.match(await p.innerText('.dk-trace'),/missing cord/i);
    await p.locator('[data-peer]').first().click();
    assert.notEqual(await p.innerText('.dk-trace h2'),'ACCESS-SW');
    await btn(p,/back to ACCESS-SW/i);
    await escape(p);
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.links),'ACCESS-SW');
    await tab(p,0);
  });
  await check('learner checks the cable, patches it and must still verify from ACCESS-SW',async()=>{
    await next(p,'ACCESS-SW');
    assert.equal(await p.locator('.cmdline input').inputValue(),'');
    await command(p,'enable','show interfaces status','test cable-diagnostics tdr interface g0/1','show cable-diagnostics tdr interface g0/1');
    assert.match(await p.innerText('.term'),/notconnect/i);
    assert.match(await p.innerText('.term'),/Open/i);
    await escape(p);
    await next(p,'PATCH');
    await p.click('[data-port="P01"]');
    await p.click('[data-port="P04"]');
    await escape(p);
    await p.waitForFunction(()=>window.SZ.lastEval.status==='verify');
    assert.equal(await p.evaluate(()=>window.SZ.campaign.st.results.length),0);
    await tab(p,1);
    await locate(p,'ACCESS-SW').click();
    assert.match(await p.innerText('.dk-ports'),/EDGE-RTR/);
    await escape(p);
    await p.locator('[data-station=ACCESS-SW]').focus();
    await p.keyboard.press('e');
    await command(p,'show interfaces status');
    await result(p,/incident 01 resolved/i);
    assert.equal(await p.evaluate(()=>window.SZ.campaign.st.results.length),1);
    assert.equal(await p.evaluate(()=>Boolean(window.SZ.progress.coachBasics)),false);
    await btn(p,/next incident/i);
    await start(p);
    assert.equal(await p.locator('.dk-work').getAttribute('data-panel'),'0');
    await next(p,'DISPATCH-01');
    await command(p,'ipconfig /all');
    assert.match(await p.innerText('.term'),/169\.254\./);
    await escape(p);
  });
  await check('the day menu resumes the saved incident, desk settings omit camera controls',async()=>{
    await escape(p);
    await btn(p,/save .*quit to title/i);
    await p.reload();
    await btn(p,/resume night shift/i);
    await p.locator('.dk-order').waitFor();
    assert.equal(await p.evaluate(()=>window.SZ.mission().id),'M02');
    await p.keyboard.press('h');
    assert.match(await p.locator('.overlay').innerText(),/reading the desk/i);
    assert.doesNotMatch(await p.locator('.overlay').innerText(),/mouse look|WASD/);
    await escape(p);
    await escape(p);
    await btn(p,/save .*quit to title/i);
    await btn(p,/^settings/i);
    assert.doesNotMatch(await p.locator('.overlay').innerText(),/mouse sensitivity|invert look/i);
    await btn(p,/try the 3D room/i);
    await p.locator('[data-day=campaign]').waitFor();
  });
  await p.context().close();
}


async function tickets() {
  const p=await create();
  const take=()=>btn(p,/take a night shift ticket/i);
  const credit=async count=>{
    await p.locator('.x-record').waitFor();
    const bar=p.getByRole('progressbar',{name:/night shift tickets/i});
    assert.equal(await bar.getAttribute('aria-valuenow'),String(count));
  };
  await check('course can issue a real ticket and return with zero credit for leaving it',async()=>{
    await p.goto(url);
    await p.click('[data-day=course]');
    await credit(0);
    await take();
    await p.locator('#shift-topic').selectOption('2.3');
    await btn(p,/generate shift/i);
    await btn(p,/take the ticket/i);
    assert.equal(await p.evaluate(()=>window.SZ.challenge.ch.objectives.includes('2.3')),true);
    await escape(p);
    await btn(p,/give up the ticket/i);
    await credit(0);
  });
  const clinic='curl https://clinic.ops.example/health';
  const finish=async(device,line)=>{
    await p.waitForFunction(()=>window.SZ.lastEval.status==='verify');
    await open(p,device);
    await command(p,line);
  };
  // Fix only the random draw. All investigation, edits, tests, scoring,
  // saving and navigation use the same buttons and prompts as a player.
  const repairs={
    'named-stopped':async()=>{
      await act(p,'DISPATCH-01','nslookup clinic.ops.example');
      await act(p,'CORE-SRV','systemctl status named','sudo systemctl start named');
      await finish('DISPATCH-01',clinic);
    },
    'nginx-stopped':async()=>{
      await act(p,'DISPATCH-01',clinic);
      await act(p,'CLINIC-APP','systemctl status nginx','sudo systemctl start nginx');
      await finish('DISPATCH-01',clinic);
    },
    'dhcp-stopped':async()=>{
      await act(p,'NURSE-STATION','ipconfig /all');
      await act(p,'CORE-SRV','sudo systemctl start isc-dhcp-server');
      await act(p,'NURSE-STATION','ipconfig /renew');
      await finish('NURSE-STATION',clinic);
    },
    'default-route':async()=>{
      await act(p,'EDGE-RTR','enable','show ip route','configure terminal','no ip route 0.0.0.0 0.0.0.0 198.51.100.9',
        'ip route 0.0.0.0 0.0.0.0 198.51.100.1','end');
      await act(p,'CORE-SRV','curl -6 https://backup6.example.net/health');
      await finish('GUEST-KIOSK','curl -4 https://portal.example.net/');
    },
    'handset':async()=>{
      await open(p,'WALL');
      await p.locator('.fd-live.plant').waitFor();
      await escape(p);
      await open(p,'VOIP-PHONE');
      assert.equal(await p.getByRole('button',{name:/^test call$/i}).isDisabled(),true);
      await btn(p,/hang up/i);
      await act(p,'DIST-SW-B','enable','show power inline','configure terminal','interface Gi0/6','no shutdown','power inline auto','end');
      await p.waitForFunction(()=>window.SZ.lastEval.status==='verify');
      await act(p,'DIST-SW-B','show power inline');
      await open(p,'VOIP-PHONE');
      await btn(p,/^test call$/i);
    },
  };
  for (const [i,primary] of Object.keys(repairs).entries()) await check('course credits an unaided repair · '+primary,async()=>{
    await take();
    await p.locator('#shift-topic').waitFor();
    await p.evaluate(options=>{
      window.SZ.clearDesk();
      window.SZ.startChallenge(options);
    },{primary,seed:380+i,faults:1});
    await btn(p,/take the ticket/i);
    assert.equal(await p.locator('.dk-order .coach').isVisible(),false);
    assert.equal(await p.evaluate(()=>window.SZ.trainerNotes),false);
    const vlan=await p.evaluate(()=>window.SZ.eng.s.params.vlans.staff);
    assert.match(await p.locator('[data-station=STAFF-LAPTOP]').innerText(),new RegExp('VLAN '+vlan));
    await repairs[primary]();
    await result(p,/ticket closed/i);
    await p.getByText('Solved unguided',{exact:true}).first().waitFor();
    await btn(p,/back to the course/i);
    await credit(i+1);
    assert.equal(await p.evaluate(()=>localStorage.getItem('signalzero.save.v3')),null);
  });
  await p.reload();
  await p.click('[data-day=course]');
  await credit(5);
  await p.context().close();
}

async function migration() {
  const p=await create({viewport:phone,hasTouch:true,isMobile:engine!=='firefox'});
  await p.goto(url+'?desk');
  await p.locator('#title').waitFor();
  const take=async primary=>{
    await p.evaluate(primary=>{
      window.SZ.clearDesk();
      window.SZ.startChallenge({primary,seed:573,faults:1});
    },primary);
    await btn(p,/take the ticket/i);
    await tab(p,1);
  };
  await check('the clinic migration requires the saved and applied plan, return lookup and a fresh staff request',async()=>{
    await take('server-mask');
    await open(p,'STAFF-LAPTOP');
    await command(p,'ipconfig /all');
    const address=/IPv4 Address[^\n]*?([\d]+\.\d+\.\d+\.\d+)/.exec(await p.innerText('.term'))[1];
    await escape(p);
    await open(p,'CLINIC-APP');
    await command(p,'ip route get '+address);
    assert.ok((await p.innerText('.term')).includes(address+' dev eth0'));
    await command(p,'nano /etc/netplan/01-netcfg.yaml');
    const editor=p.locator('.editor textarea');
    await editor.fill((await editor.inputValue()).replace('/16','/24'));
    await editor.press('Control+s');
    await editor.press('Control+x');
    assert.equal(await p.evaluate(()=>window.SZ.lastEval.status),'open');
    await command(p,'netplan apply','ip route get '+address);
    assert.ok((await p.innerText('.term')).includes(address+' via '));
    await escape(p);
    assert.deepEqual(await p.evaluate(()=>window.SZ.challenge.evidence().map(t=>t.ok)),[true,false]);
    await open(p,'STAFF-LAPTOP');
    await command(p,'curl https://clinic.ops.example/health');
    await result(p,/ticket closed/i);
  });
  await check('a trap can work before the poll and the filed rate has to match this circuit',async()=>{
    await take('snmp-poll');
    await open(p,'WALL');
    const panel=p.locator('.fd-live.operations');
    const press=k=>panel.locator('[data-pl="'+k+'"]').click();
    await press('trap');
    assert.match(await panel.innerText(),/Notification received/);
    await press('poll');
    assert.match(await panel.innerText(),/No reply on UDP 162/);
    const contract=Number(/(\d+) Mb\/s contract/.exec(await panel.innerText())[1]);
    await panel.locator('#op-port').selectOption('161');
    await panel.locator('#op-counter').selectOption('ifHCOutOctets');
    await panel.locator('#op-threshold').fill(String(contract*85/100));
    await press('apply');
    await press('poll');
    await panel.locator('#op-rate').fill('800');
    await press('file');
    assert.match(await panel.innerText(),/Recheck the units/);
    const [a,b]=(await panel.locator('.fd-grid tbody td').allTextContents()).map(n=>Number(n.replaceAll(',','')));
    await panel.locator('#op-rate').fill(String((b-a)*8/60/1e6));
    await press('file');
    assert.match(await panel.innerText(),/below threshold/);
    assert.deepEqual(await p.evaluate(()=>window.SZ.challenge.evidence().map(t=>t.ok)),[true,true,false]);
    await press('trap');
    await result(p,/ticket closed/i);
  });
  await p.context().close();
}

async function route() {
  const p=await create({viewport:phone});
  await check('course targets, incident replay and tickets return to the same practice plan',async()=>{
    await p.goto(url+'?field=plan-2.3');
    const page=p.locator('.fp-row[data-obj="2.3"][open]');
    await page.locator('.fp-night summary').click();
    await page.locator('[data-night="2.3"]').click();
    assert.equal(await p.locator('#shift-topic').inputValue(),'2.3');
    await escape(p);
    await page.waitFor();
    await page.locator('summary').filter({hasText:/night incidents/i}).click();
    await page.locator('[data-room=M34]').click();
    await start(p);
    await escape(p);
    await btn(p,/leave the incident/i);
    await page.waitFor();
    await p.goto(url+'?field=route');
    await p.locator('.rt-night summary').click();
    await p.locator('[data-room=M01]').click();
    await start(p);
    await escape(p);
    await btn(p,/leave the incident/i);
    await p.locator('.rt-layout').waitFor();
    assert.equal(await p.evaluate(()=>localStorage.getItem('signalzero.save.v3')),null);
  });
  await p.context().close();
}

async function district() {
  const p=await create();
  await p.goto(url+'?desk');
  await p.locator('#title').waitFor();
  await check('desk can reach each station and the appropriate service instrument in every act',async()=>{
    for(const [index,m] of MISSIONS.entries()) {
      await setup(p,index);
      const current=await p.evaluate(()=>{
        const a=window.SZ;
        const aim=a.hud.root.querySelector('.dk-jump');
        const next=aim && a.hud.root.querySelector('[data-station="'+aim.dataset.to+'"]');
        return [a.mission().id,!next || next.disabled || !next.offsetHeight,a.world.slots.size];
      });
      assert.deepEqual(current,[m.id,false,16],m.id);
      await fit(p,m.id);
      if([5,21,31,36,41,46,51,56,60,61,65,66,70].includes(index+1)) {
        await open(p,'WALL');
        assert.equal(await p.evaluate(()=>window.SZ.mapWin.tabName === (window.SZ.mapWin.servicePanel[0] || 'services')),true);
        await escape(p);
      }
    }
    assert.equal(await p.evaluate(()=>localStorage.getItem('signalzero.save.v3')),null);
  });
  await check('both ends of a mismatched link stay up and reverse their duplex readings',async()=>{
    await setup(p,8);
    await locate(p,'ACCESS-SW').click();
    const warning=p.locator('.dk-ports [data-state=mismatch]');
    assert.match(await warning.innerText(),/half \/ full/);
    await warning.click();
    assert.equal(await p.innerText('.dk-trace h2'),'EDGE-RTR');
    assert.match(await warning.innerText(),/full \/ half/);
    await btn(p,/locate on map/i);
    assert.equal(await p.evaluate(()=>window.SZ.mapWin.sel),'EDGE-RTR');
    await escape(p);
    await escape(p);
  });
  await check('work order, stations, services and cable endpoints fit at eight widths',async()=>{
    for (const width of [320,360,620,820,900,980,1131,1280]) {
      await p.setViewportSize({width,height:width<360?568:680});
      for (const i of width<=880?[0,2,1]:[1]) {
        if(width<=880)await tab(p,i);
        await fit(p,'width '+width+' panel '+i);
      }
      await locate(p,'ACCESS-SW').click();
      await fit(p,'width '+width+' links');
      await escape(p);
    }
    await p.setViewportSize(wide);
  });
  await check('two physical survey locations, explicit samples and a live client retest',async()=>{
    await setup(p,33);
    await act(p,'GUEST-KIOSK','netsh wlan show interfaces');
    await open(p,'WALL');
    await p.locator('#wl-power').selectOption('14');
    await btn(p,/apply settings/i);
    await escape(p);
    await p.waitForFunction(()=>window.SZ.lastEval.status==='verify');
    for(const [i,id] of ['WALL','DISPATCH-01'].entries()) {
      await p.locator('[data-survey="'+id+'"]').click();
      assert.equal(await p.evaluate(()=>Object.keys(window.SZ.eng.s.wlan.samples).length),i);
      await btn(p,/take sample here/i);
      assert.equal(await p.evaluate(id=>window.SZ.eng.s.wlan.samples[id].ok,id),true);
      await escape(p);
    }
    await open(p,'GUEST-KIOSK');
    await command(p,'netsh wlan show interfaces','curl https://portal.example.net/');
    await result(p,/incident 34 resolved/i);
  });
  await p.context().close();
}

async function readings() {
  const p=await create({viewport:{width:320,height:640},hasTouch:true,isMobile:engine!=='firefox'});
  await p.goto(url+'?desk');
  await p.locator('#title').waitFor();
  await check('duty engineer offers two interpretations and distinct feedback on a phone for every fault',async()=>{
    for (const {id} of ALL_FAULTS) {
      await p.evaluate(primary=>{
        window.SZ.clearDesk();
        window.SZ.startChallenge({primary,seed:177,faults:1});
      },id);
      await btn(p,/take the ticket/i);
      await p.locator('.dk-bar [aria-label*="Menu"]').click();
      await p.locator('.menu [data-engineer=open]').click();
      await btn(p,/show walkthrough/i);
      const choices=p.locator('.de-read button[aria-pressed]');
      const note=p.locator('.de-feedback');
      assert.equal(await choices.count(),2,id);
      const replies=[];
      for (const i of [0,1]) {
        await choices.nth(i).click();
        replies.push(await note.innerText());
        assert.ok(await p.locator('.duty-example .bd').evaluate(el=>el.scrollWidth<=el.clientWidth+1),id);
      }
      assert.equal(replies.filter(text=>/^That fits/.test(text)).length,1,id);
      assert.equal(replies.filter(text=>/^Check the reading/.test(text)).length,1,id);
      await p.locator('[data-engineer=compare]').click();
      assert.ok(await p.locator('.duty-example .bd').evaluate(el=>el.scrollWidth<=el.clientWidth+1),id);
      assert.deepEqual(await p.evaluate(()=>[window.SZ.challenge.hints,window.SZ.challenge.done]),[1,false],id);
      await btn(p,/back to ticket/i);
      await escape(p);
    }
  });
  await p.context().close();
}

const filter=process.argv.slice(2);
try {
  for(const group of [campaign,tickets,migration,route,district,readings]) if(!filter.length || filter.includes(group.name)) await group();
  assert.ok(passed>0,'Choose campaign, tickets, migration, route, district or readings');
  console.log(passed+' desk checks passed');
} finally {
  await browser.close();
  server.close();
}
