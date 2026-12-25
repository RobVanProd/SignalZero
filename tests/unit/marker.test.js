// The coach's marker: it points at a station, and it never covers what one has to read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeMarker } from '../../src/ui/marker.js';

const SIZE = { w: 120, h: 50 };
const DESK = { w: 1366, h: 800 };
const CARD = { x0: 16, y0: 50, x1: 436, y1: 348 }; // the task card at the upper left
const meets = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const boxOf = (m, s) => (m.how === 'edge' ? { x0: m.x - s.w / 2, x1: m.x + s.w / 2, y0: m.y - s.h / 2, y1: m.y + s.h / 2 }
  : { x0: m.x - s.w / 2, x1: m.x + s.w / 2, y0: m.how === 'above' ? m.y - s.h : m.y, y1: m.how === 'above' ? m.y : m.y + s.h });

test('in the open the label stands above the pin, close under a card below it', () => {
  assert.deepEqual(placeMarker({ x: 700, y: 400 }, SIZE, [CARD], DESK), { x: 700, y: 400, how: 'above', angle: 0 });
  assert.deepEqual(placeMarker({ x: 320, y: 380 }, SIZE, [CARD], DESK), { x: 320, y: 380, how: 'below', angle: 0 });
});

test('a station behind a card gets an arrow beside the card that points at it', () => {
  const m = placeMarker({ x: 400, y: 200 }, SIZE, [CARD], DESK);
  assert.equal(m.how, 'edge');
  assert.ok(m.x - SIZE.w / 2 >= CARD.x1, 'to the right of the card');
  assert.ok(Math.abs(m.angle) > 3.1, 'pointing to the left');
});

test('a station out of view keeps its arrow, but not on top of a card', () => {
  assert.deepEqual(placeMarker({ x: 56, y: 600, edge: true, angle: Math.PI }, SIZE, [CARD], DESK), { x: 66, y: 600, how: 'edge', angle: Math.PI }, 'moved in until the whole name can be read');
  const m = placeMarker({ x: 76, y: 200, edge: true, angle: Math.PI }, SIZE, [CARD], DESK);
  assert.ok(!meets(boxOf(m, SIZE), CARD));
  assert.equal(m.angle, Math.PI, 'it still says where the station is');
});

test('wherever the station is, the marker covers no card as long as there is room anywhere next to one', () => {
  const layouts = [
    [DESK, [CARD, { x0: 1050, y0: 80, x1: 1350, y1: 228 }, { x0: 16, y0: 744, x1: 514, y1: 782 }]],
    [{ w: 412, h: 860 }, [{ x0: 8, y0: 60, x1: 404, y1: 330 }]], // a phone: the card is as wide as the screen
  ];
  for (const [screen, cards] of layouts) {
    for (let x = 56; x < screen.w - 56; x += 13) for (let y = 60; y < screen.h - 60; y += 11) for (const edge of [false, true]) {
      const m = placeMarker({ x, y, edge, angle: 1 }, SIZE, cards, screen);
      const box = boxOf(m, SIZE);
      assert.ok(box.x0 >= 0 && box.x1 <= screen.w, `${screen.w}: station at ${x},${y} puts the label off the screen`);
      assert.ok(!cards.some(c => meets(box, c)), `${screen.w}: station at ${x},${y}${edge ? ' (out of view)' : ''} puts the marker on a card: ${JSON.stringify(m)}`);
    }
  }
});

test('with no room at all it stays where the station is', () => {
  const all = { x0: 0, y0: 0, x1: 1366, y1: 800 };
  assert.deepEqual(placeMarker({ x: 300, y: 300 }, SIZE, [all], DESK), { x: 300, y: 300, how: 'above', angle: 0 });
});
