// Draw an objective from the visible menu, then play the rest of the
// after-hours library with fixed seeds. Only buttons and console commands
// change the network.
import assert from 'node:assert/strict';
import { DUTY_FAULTS } from '../../src/content/duty-faults.js';
import { LAB_LOGIN } from '../../src/cli/ssh.js';

const plans = {
  'identity-service': {auth:1812,acct:1813},
  'access-roles': {staff:'front',nurse:'ward'},
  'lost-device': {revoked:'previous',closed:'previous',factors:'badge'},
  'service-name': {bundle:'E'},
  'target-check': {probe:8080,path:'/ready',target:8443},
  'feed-source': {publicRoute:'Internet gateway',privateRoute:'NAT gateway',address:'198.51.100.42',mapWorker:'Private'},
  'catalog-peer': {peer:'Peering link',grant:'10.62.16.0/23',reply:'49152–65535'},
  'zone-reserve': {east:4,west:3},
  'region-move': {standby:'Hot',interval:1,records:'A + AAAA',ttl:60},
};

export function dutyGroup(player,app,typed) {
  return async check => {
    const u = await player(), p = await u.tab();
    const open = dev => app(p,(_,id)=>window.__SZ__.open(id),dev);
    const close = () => p.keyboard.press('Escape');
    const panel = p.locator('.fd-live');
    const press = k => panel.locator('[data-pl="'+k+'"]').click();
    const command = s => typed(p,'.cmdline input',s);
    const config = async (host,...lines) => {
      await open(host);
      for (const line of ['enable','configure terminal',...lines,'end']) await command(line);
      await close();
    };
    const wall = async () => { await open('WALL'); await panel.waitFor(); };
    await check('choose a specific heading in the night roster on a phone',async()=>{
      await p.setViewportSize({ width:360,height:740 });
      await p.click('#title >> text=Night Shift challenge');
      const picker = p.getByLabel('Practice focus');
      assert.equal(await picker.locator('optgroup option').count(),25);
      await picker.selectOption('4.2');
      assert.match(await p.locator('.shift-choice').textContent(), /matching fault is guaranteed/);
      assert.ok(await picker.evaluate(el => el.getBoundingClientRect().right < innerWidth));
      await p.getByRole('button',{name:/generate shift/i}).click();
      await p.waitForSelector('text=Take the ticket');
      assert.deepEqual(await app(p,a=>a.challenge.ch.faults.map(f=>f.id)),['spare-radio']);
    });

    const library = ['spare-radio',...DUTY_FAULTS.map(f=>f.id).filter(id=>id!=='spare-radio')];
    for (const [i,id] of library.entries()) await check('night ticket signs off through real controls · '+id, async()=>{
      if (i) await app(p,(a,primary)=>{ a.clearDesk(); a.startChallenge({primary,seed:115}); },id);
      await p.click('text=Take the ticket');
      assert.equal(await app(p,a=>a.lastEval.status),'open');
      const m = await app(p,a=>{
        const d = a.challenge.ch.duty;
        return d ? d[d.wall.key].tests.map(t=>({where:t.where,cmd:t.cmd,test:t.test})) : null;
      });
      if (m) {
        await wall();
        assert.equal(await panel.locator('.fd-ticket aside').count(),0,'no coach');
        assert.doesNotMatch(await panel.locator('.fd-ticket').innerText(), /undefined|\[object/);
        if (plans[id]) {
          for(const [key,value] of Object.entries(plans[id])) await panel.locator('#op-'+key).selectOption(String(value));
          await press('apply');
        } else if (id==='snmp-poll') {
          const contract = Number(/(\d+) Mb\/s contract/.exec(await panel.innerText())[1]);
          await panel.locator('#op-port').selectOption('161');
          await panel.locator('#op-counter').selectOption('ifHCOutOctets');
          await panel.locator('#op-threshold').fill(String(contract*85/100));
          await press('apply');
        } else if (id==='spare-radio') {
          const info = await app(p,a=>({ vlan:a.eng.s.params.vlans.guest, port:a.eng.s.links['lobby-extra'].a.port }));
          assert.match(await panel.innerText(),new RegExp('VLAN '+info.vlan));
          await close();
          await open('ACCESS-SW');
          await command('show mac address-table vlan '+info.vlan);
          assert.ok((await p.locator('.term').innerText()).includes(info.port));
          for(const line of ['enable','conf t','int '+info.port,'shutdown','end']) await command(line);
          await close();
          await wall();
          await press('ST-19');
        } else if (id==='optic-fit') {
          for (const side of ['rack','carrier']) await panel.locator('#pl-'+side).selectOption('LX');
        } else if (id==='optic-loss') {
          if (/^cross pair/i.test(await panel.locator('[data-pl=crossed]').textContent())) await press('crossed');
          await press('trace');
          await panel.locator('#pl-visit').selectOption('30');
          await press('clean');
        } else if (id==='optic-pair') {
          await panel.locator('#pl-rack').selectOption('D');
          await panel.locator('#pl-carrier').selectOption('U');
        } else if (id==='reserve-load') {
          for(const key of ['switch','camera','doors','screen','print']) {
            const actual = await panel.locator('[data-pl='+key+']').getAttribute('aria-pressed');
            if ((actual==='true') !== ['switch','camera','doors'].includes(key)) await press(key);
          }
        } else if (id==='handset') {
          await close();
          await config('DIST-SW-B','interface gi0/6','power inline auto','no shutdown');
          await wall();
        }
        await close();
        assert.equal(await app(p,a=>a.lastEval.status),'verify');
        assert.ok((await app(p,a=>a.challenge.evidence())).every(t=>!t.ok));
        for(const [n,t] of m.entries()) {
          await open(t.where);
          if (t.test==='file') {
            const [a,b] = (await panel.locator('.fd-grid tbody td').allTextContents()).map(v=>Number(v.replaceAll(',','')));
            await panel.locator('#op-rate').fill(String((b-a)*8/60/1e6));
          }
          if (t.test) await press(t.test);
          else if (t.cmd) await command(t.cmd);
          else await p.getByRole('button',{name:'Test call'}).click();
          if (n !== m.length-1) {
            assert.ok(await app(p,(a,i)=>a.challenge.evidence()[i].ok,n));
            await close();
          }
        }
      } else {
        assert.equal(id,'management-console');
        const target = await app(p,a=>a.eng.s.managementTarget);
        await config('EDGE-RTR','line vty 0 4','transport input ssh');
        assert.equal(await app(p,a=>a.lastEval.status),'open');
        await open('EDGE-RTR');
        await command('write memory');
        assert.equal(await app(p,a=>a.lastEval.status),'verify');
        await command('show startup-config | include transport input');
        await close();
        await open('DISPATCH-01');
        await command('ssh '+LAB_LOGIN.user+'@'+target);
        await command(LAB_LOGIN.password);
      }
      await p.waitForFunction(()=>{
        const a=window.__SZ__.app;
        return a.overlayKind==='scene' && performance.now()>a.scene.skippableAt;
      });
      await p.keyboard.press('Space');
      await p.waitForSelector('text=TICKET CLOSED');
      assert.match(await p.locator('.overlay').last().innerText(),/solved unguided/i);
      assert.equal(await app(p,a=>a.progress.challenges.length),i+1);
      assert.equal(await app(p,()=>localStorage.getItem('signalzero.save.v3')),null);
      if (!i) {
        await p.locator('[data-engineer=open]').click();
        await p.locator('[data-engineer=compare]').click();
        assert.match(await p.locator('.de-pair').innerText(),/ST-19/);
        assert.ok(await p.locator('.duty-example .bd').evaluate(x=>x.scrollWidth<=x.clientWidth+1));
        await close();
        assert.equal(await app(p,a=>a.challenge.hints),0,'a review after closure is free');
        await p.setViewportSize({width:1280,height:720});
      }
    });
    await check('cancel or ask for help, compare two independent faults and return to a live ticket',async()=>{
      await app(p,a=>{a.clearDesk(); a.startChallenge({primary:'dns-stale',seed:535,faults:2});});
      await p.click('text=Take the ticket');
      await open('DISPATCH-01');
      await command('nslookup clinic.ops.example');
      const help = p.locator('.wside [data-engineer=open]');
      await help.click();
      await p.click('text=Keep trying');
      assert.equal(await app(p,a=>a.challenge.hints),0);
      const evidence = () => app(p,a=>[a.eng.s.eventSeq,a.eng.s.changeSeq,a.challenge.evidence(),a.challenge.done]);
      const before = await evidence();
      await help.click();
      await p.click('text=Show walkthrough');
      const compare = p.locator('[data-engineer=compare]');
      await compare.waitFor();
      assert.equal(await p.locator('.de-repair').count(),0);
      const choices=p.locator('.de-read button[aria-pressed]');
      const note=p.locator('.de-feedback');
      assert.equal(await choices.count(),2);
      await choices.filter({hasText:'first address'}).click();
      assert.match(await note.innerText(),/Check the reading.*10\.138\.92\.20/s);
      assert.equal(await p.locator('.de-repair').count(),0);
      await p.click('.de-top nav button:last-child');
      assert.equal(await note.innerText(),'');
      await p.click('.de-top nav button:first-child');
      assert.match(await note.innerText(),/Check the reading/);
      await choices.filter({hasText:'resolver replied'}).click();
      assert.match(await note.innerText(),/That fits/);
      assert.deepEqual(await evidence(),before);
      await compare.click();
      await p.click('.de-repair summary');
      assert.match(await p.locator('.de-repair').innerText(),/db.ops.example/);
      assert.match(await p.locator('.de-pair').innerText(),/10\.138\.92\.99[\s\S]*10\.138\.92\.20/);
      await p.click('.de-top nav button:last-child');
      assert.doesNotMatch(await p.locator('.de-test').innerText(),/nslookup/);
      await compare.click();
      await p.locator('.de-notes .linkish').click();
      await p.getByRole('button',{name:/back to shift/i}).first().click();
      await p.locator('.de-notes h3').waitFor();
      await close();
      assert.deepEqual(await evidence(),before);
      await help.click();
      await compare.waitFor();
      assert.equal(await app(p,a=>a.challenge.hints),1);
      await close();
      await close();
      await p.keyboard.press('Escape');
      await p.locator('.menu [data-engineer=open]').click();
      await compare.waitFor();
      await close();
      assert.equal(await app(p,a=>a.challenge.hints),1);
    });
    return u.errors;
  };
}
