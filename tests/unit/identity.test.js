// The identity as rules a machine can check: the inks and their contrast, one drawing of the mark, seven districts that
// mean the same thing to the engine, the skyline, the sound and the win, and an adaptive picture that does not hunt.
// See docs/IDENTITY.md. What only shows on a page (rendered contrast, motion) is in tests/browser/ui.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INKS, PLATES, UI, UI_PAIRS, contrast, cssInks } from '../../src/brand/inks.js';
import { markGeometry, markSvg, faviconHref, districtGlyph, glyphPaths, skylineSvg } from '../../src/brand/mark.js';
import { DISTRICTS, DISTRICT_IDS, LIT, PLACE, cityGlow, districtStates, roomPower } from '../../src/brand/halden.js';
import { FORMS } from '../../src/ui/forms.js';
import { cityChord, pitch } from '../../src/game/score.js';
import { payoff, Scene, Toll } from '../../src/game/payoff.js';
import { LOBBY, ROOM, VIEWS } from '../../src/world/layout.js';
import { Governor, STEPS } from '../../src/world/governor.js';
import { light } from '../../src/world/leds.js';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict } from '../../src/content/district.js';
import { MISSIONS, buildMissionStart } from '../../src/content/missions.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = (dir, ext) => fs.readdirSync(path.join(root, dir), { recursive: true }).filter(f => ext.test(f)).map(f => path.join(dir, f));
const all = s => Object.fromEntries(DISTRICT_IDS.map(k => [k, s]));

// ------------------------------------------------------------------ inks

test('inks: every pair the interface is allowed to use has the contrast it needs', () => {
  assert.ok(Math.abs(contrast('#000000', '#ffffff') - 21) < 1e-9 && contrast('#777777', '#777777') === 1, 'the measure itself');
  for (const [fg, bg, min] of UI_PAIRS) assert.ok(contrast(UI[fg], UI[bg]) >= min, `${fg} on ${bg}: ${contrast(UI[fg], UI[bg]).toFixed(2)}, needs ${min}`);
});

test('inks: the two plates have the same five steps of light, so a lit city is the same drawing', () => {
  const light = hex => contrast(hex, '#000000');
  for (const p of Object.values(PLATES)) {
    assert.equal(p.length, 5);
    for (let i = 1; i < 5; i++) assert.ok(light(p[i]) > light(p[i - 1]) * 1.15, `${p[i]} is clearly lighter than ${p[i - 1]}`);
  }
});

test('inks: the stylesheets take every colour name from src/brand/inks.js and define none of them again', () => {
  const css = files('src/ui', /\.css$/).map(read).join('\n');
  const js = [...files('src/ui', /\.js$/), ...files('src/exam', /\.js$/)].map(read).join('\n');
  const own = new Set([...css.matchAll(/(?:^|[{;\s])--([A-Za-z0-9-]+):/g)].map(m => m[1]));
  const set = new Set([...js.matchAll(/['"`{ ]--([A-Za-z0-9-]+)['"`]?[:,]/g)].map(m => m[1])); // from a script: style or setProperty
  for (const [, name] of [...css.matchAll(/var\(--([A-Za-z0-9-]+)/g), ...js.matchAll(/var\(--([A-Za-z0-9-]+)/g)]) assert.ok(name in UI || own.has(name) || set.has(name), `--${name} is used and defined nowhere`);
  // .sheet turns the screen names into paper inks; it does so by name, never with a colour of its own
  for (const [, name, value] of css.matchAll(/(?:^|[{;\s])--([A-Za-z0-9-]+):\s*([^;}]+)/g)) if (name in UI) assert.match(value.trim(), /^var\(--/, `--${name} is written into a stylesheet as ${value}`);
  assert.match(cssInks(), /^:root\{--bg:#07101c;/);
});

test('inks: a colour keeps its meaning: healthy, attention, failure and traffic can be told apart by everyone', () => {
  // brightness alone separates failure from health (red and green look alike to one man in twelve)
  assert.ok(contrast(INKS.phosphor, INKS.fault) > 2.2, contrast(INKS.phosphor, INKS.fault).toFixed(2));
  assert.equal(new Set([INKS.phosphor, INKS.sodium, INKS.fault, INKS.data, INKS.pencil]).size, 5);
});

// ------------------------------------------------------------------ the mark

test('mark: open, the strokes stand in the gap with air on both sides; closed, they meet and the ring is whole', () => {
  const at = (poly, y) => { const [a, b, c, d] = poly, t = (y - a[1]) / (d[1] - a[1]); return [a[0] + (d[0] - a[0]) * t, b[0] + (c[0] - b[0]) * t]; };
  for (const heavy of [false, true]) {
    const o = markGeometry({ heavy });
    for (const y of [10, 32, 54]) {
      const [l, r, g] = [at(o.strokes[0], y), at(o.strokes[1], y), at(o.gap, y)];
      assert.ok(g[0] < l[0] && l[1] < r[0] && r[1] < g[1], `heavy ${heavy}, height ${y}`);
      assert.ok(r[0] - l[1] >= 4.9, 'the break can be seen');
    }
    assert.ok(o.strokes[0][0][1] < o.ring.y && o.strokes[0][3][1] > o.ring.y + o.ring.h, 'the strokes run past the ring');
    const c = markGeometry({ heavy, closed: 1 });
    assert.ok(Math.abs(at(c.strokes[0], 32)[1] - at(c.strokes[1], 32)[0]) < 0.03, 'no gap is left');
    for (const g of [o, c]) for (const [x, y] of [...g.strokes.flat(), ...g.joined]) assert.ok(x >= -0.5 && x <= 64.5 && y >= -0.5 && y <= 64.5, `inside its square: ${x}, ${y}`);
  }
});

test('mark: one drawing for page, sign and favicon; the small cut is the heavy one', () => {
  assert.match(markSvg({ size: 64 }), /<mask /);
  assert.doesNotMatch(markSvg({ size: 64, closed: 1 }), /<mask /, 'nothing is cut out of a closed ring');
  assert.match(markSvg({ size: 20 }), /stroke-width="9\.5"/);
  assert.match(markSvg({ size: 64 }), /stroke-width="7"/);
  assert.match(markSvg({}), /role="img" aria-label="SIGNAL\/\/ZERO"/);
  const icon = decodeURIComponent(faviconHref().replace(/^data:image\/svg\+xml,/, ''));
  assert.match(icon, /^<svg [^>]*viewBox="0 0 64 64"/);
  const a = markSvg({ size: 64 }).match(/mask id="(m\d+)"/)[1], b = markSvg({ size: 64 }).match(/mask id="(m\d+)"/)[1];
  assert.notEqual(a, b, 'two marks on a page do not share a mask');
});

test('forms: every form has a number of its own', () => {
  const no = Object.values(FORMS).map(f => (Array.isArray(f) ? f[0] : f.no ?? f));
  assert.equal(new Set(no.map(String)).size, no.length);
});

// ------------------------------------------------------------------ the city

test('city: every service the engine watches lights exactly one of the seven districts, and every district has one', () => {
  const eng = buildMissionStart(buildDistrict, Engine, MISSIONS.length - 1);
  const { flows } = eng.s;
  for (const f of flows) assert.ok(DISTRICT_IDS.includes(f.district), `${f.id} lights ${f.district}`);
  assert.deepEqual(DISTRICT_IDS.filter(k => !flows.some(f => f.district === k)), [], 'no district is only decoration');
  assert.equal(new Set(DISTRICT_IDS.map(k => DISTRICTS[k].note)).size, 7, 'seven different voices');
  for (const k of DISTRICT_IDS) assert.ok(glyphPaths(k).b && glyphPaths(k).w && glyphPaths(k).s, `${k} has building, windows and sign`);
  const xs = DISTRICT_IDS.map(k => DISTRICTS[k].x);
  assert.deepEqual(xs, [...xs].sort((a, b) => a - b), 'west to east, on the strip as outside the window');
});

test('city: a district is as well as its worst service; what nobody watches is not claimed to be dark', () => {
  const flows = [{ id: 'a', district: 'ward' }, { id: 'b', district: 'ward' }, { id: 'c', district: 'voice' }];
  const s = districtStates({ flows, flowState: { a: { ok: true }, b: { ok: true, degraded: true }, c: { ok: false } } });
  assert.deepEqual([s.ward, s.voice, s.data], ['degraded', 'down', 'unknown']);
  assert.equal(cityGlow(all('ok')), 1);
  assert.equal(cityGlow(all('down')), 0);
  assert.ok(LIT.degraded > LIT.down && LIT.degraded < LIT.ok);
  const strip = skylineSvg({ ...all('ok'), voice: 'down', data: 'unknown' });
  assert.match(strip, /aria-label="City skyline, 5 of 7 districts lit: Data not monitored, Clinic ok/);
  assert.match(strip, /Voice down/);
  assert.match(districtGlyph('ward', 'ok'), /data-state="ok"/);
});

test('room: its light is the uplink; a switching loop browns it out', () => {
  assert.equal(roomPower(buildMissionStart(buildDistrict, Engine, 0)), 'emergency', 'incident 1: the cord is missing');
  assert.equal(roomPower(buildMissionStart(buildDistrict, Engine, 1)), 'mains');
  const storm = buildMissionStart(buildDistrict, Engine, 5);
  storm.advance(5);
  assert.equal(roomPower(storm), 'brownout', 'incident 6: the loop');
});

// ------------------------------------------------------------------ its sound

test('sound: a healthy city is a full chord, an outage is a missing voice, a poor service wavers', () => {
  const full = cityChord(all('ok'));
  assert.equal(full.length, 7);
  assert.ok(full.every(v => v.level > 0 && !v.waver));
  for (let i = 1; i < 7; i++) assert.ok(full[i].freq > full[i - 1].freq && full[i].level < full[i - 1].level, 'higher voices are quieter');
  assert.ok(cityChord(all('down')).every(v => v.level === 0));
  assert.ok(cityChord(all('unknown')).every(v => v.level === 0), 'nothing is heard of what is not watched');
  const one = cityChord({ ...all('ok'), clinic: 'degraded', data: 'down' });
  assert.deepEqual(one.filter(v => v.waver).map(v => v.id), ['clinic']);
  assert.ok(one[1].level < full[1].level && one[0].level === 0);
  assert.ok(Math.abs(pitch(12) - 2 * pitch(0)) < 1e-9);
});

// ------------------------------------------------------------------ what a win gives back

test('win: it names exactly what came back and what is still dark', () => {
  const toll = new Toll();
  toll.note({ ...all('unknown'), clinic: 'ok', ward: 'degraded' });
  toll.note({ ...all('unknown'), clinic: 'down', ward: 'ok' });
  assert.deepEqual([toll.worst.clinic, toll.worst.ward], ['down', 'degraded'], 'the worst moment counts');
  const flows = [{ id: 'x', district: 'clinic', label: 'Records app' }, { id: 'y', district: 'voice', label: 'Calls' }];
  const one = payoff({ worst: toll.worst, now: { ...all('unknown'), clinic: 'ok', voice: 'down', ward: 'degraded' }, flows, seconds: 75 });
  assert.deepEqual([one.back, one.dark, one.view], [['clinic'], ['ward', 'voice'], 'clinic']);
  assert.equal(one.title, 'City Clinic is back');
  assert.match(one.detail, /^Records app · restored in 1m 15s · Still dark: Ward and Voice$/);
  assert.doesNotMatch(one.detail, /Calls/);
});

test('win: "the city is back" only when all that is watched was out and works now', () => {
  const now = all('ok');
  assert.equal(payoff({ worst: all('down'), now }).title, 'The city is back');
  assert.equal(payoff({ worst: { ...all('down'), data: 'ok' }, now }).title, '6 districts are back');
  assert.notEqual(payoff({ worst: all('down'), now: { ...now, voice: 'degraded' } }).title, 'The city is back');
  const none = payoff({ worst: all('ok'), now, mission: { payoff: { view: 'room', title: 'The room has light' } } });
  assert.deepEqual([none.back, none.title, none.view], [[], 'The room has light', 'room'], 'a repair no district hangs on does not claim one');
});

test('win: the real incidents give back what they took', () => {
  for (const [i, m] of MISSIONS.entries()) {
    const eng = buildMissionStart(buildDistrict, Engine, i);
    const toll = new Toll();
    eng.advance(5);
    toll.note(districtStates(eng.s));
    m.reference(eng);
    eng.advance(60);
    const now = districtStates(eng.s);
    const r = payoff({ worst: toll.worst, now, mission: m });
    for (const k of r.back) assert.ok(now[k] === 'ok' && toll.worst[k] !== 'ok' && toll.worst[k] !== 'unknown', `${m.id} ${k}`);
    assert.ok(r.title && r.view, `${m.id} has something to show`);
    if (!r.back.length) assert.ok(m.payoff, `${m.id} lights no district again, so it says what it gave back instead`);
  }
});

test('win: skipping the sequence hurries it to its end, leaving stops it, and no timer is left behind', async () => {
  const s = new Scene();
  const t0 = Date.now();
  const slow = s.wait(60000);
  s.skip();
  await slow;
  await s.wait(60000);
  assert.ok(Date.now() - t0 < 1000 && s.skipped && !s.cancelled && s.waiting.size === 0);
  const c = new Scene();
  const w = c.wait(60000);
  c.cancel();
  await w;
  assert.ok(c.cancelled && c.waiting.size === 0);
});

// ------------------------------------------------------------------ the picture adapts

/** A machine: `cost(step)` is the time a frame takes; the display shows at most one frame per `sync` ms. */
function play(g, cost, seconds, sync = 1000 / 60) {
  const steps = [];
  for (let t = 0; t < seconds * 1000;) {
    const ms = Math.max(sync, cost(g.step));
    t += ms;
    const n = g.push(ms);
    if (n !== null) steps.push(n);
  }
  return steps;
}

test('picture: a fast machine keeps every line, a slow one finds its step, and neither hunts up and down', () => {
  const fast = new Governor();
  assert.deepEqual(play(fast, () => 6, 60), []);
  const px = i => STEPS[i].scale ** 2 * (STEPS[i].bloom ? 1.5 : 1);
  for (const load of [18, 24, 26, 34, 50, 90]) { // 26: fast at step 3, too slow at step 2, so trying step 2 has to be remembered as a mistake
    const cost = i => 4 + load * px(i);
    const slow = new Governor();
    const moves = play(slow, cost, 240);
    assert.ok(cost(slow.step) <= 1000 / 45, `load ${load} ends at step ${slow.step}, fast enough`);
    assert.ok(slow.step === 0 || cost(slow.step - 1) > 1000 / 57, `load ${load} ends at step ${slow.step}, though step ${slow.step - 1} would do`);
    assert.ok(moves[0] <= 2, `load ${load}: the first cut is a small one, not ${moves[0]} steps`);
    assert.ok(moves.length <= STEPS.length + 2, `load ${load}: ${moves.length} changes in four minutes: ${moves}`);
    assert.deepEqual(play(slow, cost, 600), [], `load ${load}: once settled it stays`);
  }
});

test('picture: a machine that is too slow even for the cheapest picture keeps the cheapest', () => {
  const px = i => STEPS[i].scale ** 2 * (STEPS[i].bloom ? 1.5 : 1);
  for (const load of [110, 160, 300]) {
    const g = new Governor();
    play(g, i => 4 + load * px(i), 240);
    assert.equal(g.step, STEPS.length - 1, `load ${load}`);
    assert.ok(!g.fixed, 'and it can still get better');
  }
  const capped = new Governor(); // the first cut helps a lot, the next two not at all
  play(capped, i => [80, 40, 30, 29, 29, 29][i], 120);
  assert.equal(capped.step, 2, 'what helped is not given back');
});

test('picture: when a machine gets its time back, the lines come back', () => {
  const g = new Governor();
  play(g, i => 4 + 90 * STEPS[i].scale ** 2, 60); // something else is using the machine
  assert.ok(g.step >= 3);
  play(g, () => 6, 240);
  assert.equal(g.step, 0);
});

test('picture: when fewer pixels do not help, the quality comes back', () => {
  const g = new Governor();
  play(g, () => 33.4, 60); // a display or a processor capped at 30 frames per second
  assert.equal(g.step, 0);
  assert.equal(g.fixed, true);
});

test('port lights: a mismatch and a loop show green and amber by turns, also when nothing may flicker', () => {
  let seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const over = (state, calm, steps = 64) => Array.from({ length: steps }, (_, phase) => light(state, phase, rnd(), calm));
  const shows = (state, calm) => [...new Set(over(state, calm))].sort().join(' ');
  for (const calm of [false, true]) {
    assert.equal(shows('up', calm), 'green');
    assert.equal(shows('blocking', calm), 'amber');
    assert.equal(shows('stp', calm), 'amber off');
    assert.equal(shows('err', calm), 'amber off');
    assert.equal(shows('mismatch', calm), 'amber green');
    assert.match(shows('storm', calm), /^amber green/);
    assert.equal(shows('nothing', calm), 'off');
  }
  // calm: a light changes at most once a second, and a busy port is as steady as a quiet one
  for (const state of ['up', 'busy', 'storm', 'mismatch', 'stp', 'err', 'blocking', 'rec']) {
    const l = over(state, true), changes = l.filter((c, i) => i && c !== l[i - 1]).length;
    assert.ok(changes <= l.length / 8, `${state}: ${changes} changes in ${l.length / 8} seconds`);
  }
  assert.equal(shows('busy', true), 'green');
  assert.equal(shows('busy', false), 'green off');
});

test('names: city, network and room are said in one place', () => {
  assert.deepEqual([PLACE.city, PLACE.org], ['Halden', 'Halden Municipal Networks']);
  const loose = files('src', /\.js$/).filter(f => !/halden\.js$|exam[\\/]content/.test(f) && /Halden Municipal Networks/.test(read(f)));
  assert.deepEqual(loose, []);
});

test('voice: one English, that of the exam and of the consoles, and no sign that a phone may draw as a coloured picture', () => {
  const bare = f => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/ .*$/gm, '$1'); // without comments
  const british = /\b\w*(?:neighbour|behaviour|colour|centre|labell(?!edby)|modell|judgement|randomis|recognis)\w*|\bfibre\b(?! channel)/gi;
  const picture = /(?![\d#*\u00a9\u00ae\u2122])\p{Emoji}/gu;
  const found = [];
  for (const f of files('src', /\.js$/)) {
    const text = bare(f);
    // what real tools print is not ours to spell, and the drawing code has no sentences
    if (!/src[\\/]cli|world[\\/](holo|textures|style|roomlight)\.js$/.test(f)) for (const m of text.matchAll(british)) found.push(`${f}: ${m[0]}`);
    // inside the engine a patch cord is called A\u2194B; nobody sees that
    for (const m of text.replace(/\u2194(?=\$\{b\}`|')/g, '').matchAll(picture)) found.push(`${f}: ${m[0]}`);
  }
  assert.deepEqual(found, []);
});

test('the restoration scene looks into the open room, never at a wall', () => {
  const free = (x, z) => x > ROOM.x0 + 0.5 && x < ROOM.x1 - 0.5 && z > ROOM.z0 + 0.5 && z < ROOM.z1 - 0.5 && !(x > LOBBY.x0 - 0.3 && z > LOBBY.z0 - 0.3);
  for (const [name, [x, z, yaw, , fov]] of Object.entries(VIEWS)) {
    // the picture is as wide as 16:9 at most; everything within three metres has to be floor
    const half = Math.atan(Math.tan((fov / 2) * (Math.PI / 180)) * (16 / 9));
    for (let k = -8; k <= 8; k++) for (let d = 0; d <= 3; d += 0.25) {
      const a = yaw + (half * k) / 8;
      assert.ok(free(x - Math.sin(a) * d, z - Math.cos(a) * d), `${name}: a wall ${d} m away, ${Math.round((half * k * 180) / 8 / Math.PI)} degrees off the middle`);
    }
  }
  for (const m of MISSIONS) if (m.payoff) assert.ok(VIEWS[m.payoff.view] || DISTRICT_IDS.includes(m.payoff.view), `${m.id} looks at something that exists`);
});
