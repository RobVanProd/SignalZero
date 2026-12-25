// Moving through the room, with the mouse and without one.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.addEventListener ||= () => {};
globalThis.document ||= { addEventListener() {}, pointerLockElement: null };
const { Controls } = await import('../../src/world/controls.js');

const camera = () => ({ position: { set() {} }, rotation: {} });
function walk(keys, seconds, { mouse = false } = {}) {
  const dom = {};
  const c = new Controls(camera(), dom);
  document.pointerLockElement = mouse ? dom : null;
  c.enabled = true;
  c.pos.set(0, 0, 0);
  for (const k of keys) c.keys[k] = true;
  const from = { yaw: c.yaw, pitch: c.pitch };
  for (let t = 0; t < seconds; t += 1 / 60) c.update(1 / 60);
  return { x: c.pos.x, z: c.pos.z, turned: c.yaw - from.yaw, tilted: c.pitch - from.pitch };
}

test('without a mouse the arrow keys turn, and forward then goes where one looks', () => {
  const left = walk(['ArrowLeft'], 0.5);
  assert.ok(left.turned > 0.5 && Math.hypot(left.x, left.z) < 0.01, 'left turns to the left on the spot');
  assert.ok(walk(['ArrowRight'], 0.5).turned < -0.5);
  const ahead = walk(['ArrowUp'], 1);
  assert.ok(ahead.z < -2 && Math.abs(ahead.x) < 0.01 && ahead.turned === 0);
  assert.ok(walk(['PageUp'], 0.5).tilted > 0.3 && walk(['PageDown'], 0.5).tilted < -0.3);
  assert.ok(walk(['PageUp'], 20).tilted < 1.4, 'the neck ends somewhere');
});

test('while the mouse looks around, the arrow keys step sideways as A and D do', () => {
  const arrow = walk(['ArrowRight'], 1, { mouse: true });
  const letter = walk(['KeyD'], 1, { mouse: true });
  assert.deepEqual(arrow, letter);
  assert.ok(arrow.x > 2 && arrow.turned === 0);
  assert.ok(walk(['KeyD'], 1).x > 2, 'A and D always step sideways');
});

test('a key held while a window opens or closes is let go', () => {
  const c = new Controls(camera(), {});
  document.pointerLockElement = null;
  c.enabled = true;
  c.keys.KeyA = true;
  c.enabled = false; // a console opens; the release of the key is never reported
  c.enabled = true;
  c.pos.set(0, 0, 0);
  for (let t = 0; t < 0.5; t += 1 / 60) c.update(1 / 60);
  assert.deepEqual([c.pos.x, c.pos.z], [0, 0]);
});
