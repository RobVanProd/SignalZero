import test from 'node:test';
import assert from 'node:assert/strict';
import { Sound } from '../../src/game/audio.js';

test('a suspended audio device receives one wake request, even across many commands', async () => {
  const sound = new Sound();
  const events = [];
  let reject;
  sound.ctx = {
    state: 'suspended',
    resume() {
      events.push('wake');
      return new Promise((_, fail) => { reject = fail; });
    },
  };
  for (let i=0; i<50; i++) assert.equal(sound.ensure(), sound.ctx);
  assert.deepEqual(events,['wake']);
  reject(new DOMException('Navigated away from page','InvalidStateError'));
  await Promise.resolve();
  assert.equal(sound.pending,null);
  sound.ensure();
  assert.deepEqual(events,['wake','wake']);
  reject(new DOMException('Permission required','NotAllowedError'));
  await Promise.resolve();
  assert.equal(sound.pending,null);
});

test('a late audio transition cannot displace a newer request when hiding and restoring a tab', async () => {
  const sound = new Sound(), requests = [];
  const start = label => new Promise(resolve => requests.push({label, resolve}));
  sound.ctx = { state:'suspended', resume:()=>start('wake'), suspend:()=>start('sleep') };
  sound.ensure();
  sound.sleep(true);
  sound.ensure();
  sound.sleep(false);
  requests[0].resolve();
  requests[1].resolve();
  await Promise.resolve();
  sound.ensure();
  assert.deepEqual(requests.map(r=>r.label),['wake','sleep','wake']);
  requests[2].resolve();
  await Promise.resolve();
  assert.equal(sound.pending,null);
  sound.ctx.state='closed';
  sound.sleep(true);
  sound.sleep(false);
  assert.equal(requests.length,3);
});
