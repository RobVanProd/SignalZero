// Drawings for 5.1: the seven steps, and three ways through the layers.
import { svg, text, box, rect, path, circle, zone, arrow } from './kit.js';

/** A line with corners: the points one after the other, an arrow head at the last one. */
const bent = (points, cls = 'k') => { const n = points.length, [x1, y1] = points[n - 2], [x2, y2] = points[n - 1]; return (n > 2 ? path(`M${points.slice(0, -1).map(p => p.join(' ')).join(' L')}`, cls) : '') + arrow(x1, y1, x2, y2, { cls }); };
const step = (x, y, w, n, name, o = {}) => box(x, y, w, 56, [[String(n), { b: true, size: 14 }], [name, { size: 13 }]], { cls: o.cls || 's' });

const LAYERS = ['7  Application', '6  Presentation', '5  Session', '4  Transport', '3  Network', '2  Data link', '1  Physical'];
const stack = (x, title, mark) => [text(x + 62, 22, title, { b: true, size: 14 }), ...LAYERS.map((n, i) => rect(x, 34 + i * 27, 124, 27, mark.includes(i) ? 'fa' : 's') + text(x + 10, 52 + i * 27, n, { anchor: 'start', size: 12.5 }))];

export default {
  'method-steps': () => svg(640, 292, 'The seven steps. Find the cause: identify the problem, establish a theory, test the theory. If the test does not confirm it, go back to a new theory. Then repair: plan of action, implement or escalate. Then make sure: verify and prevent, document.',
    zone(6, 6, 628, 138, 'Find the cause', 'fd'), zone(6, 166, 312, 118, 'Repair it', 'fa'), zone(328, 166, 306, 118, 'Make sure', 'fg'),
    step(24, 48, 164, 1, 'Identify the problem'), step(238, 48, 164, 2, 'Establish a theory'), step(452, 48, 164, 3, 'Test the theory'),
    bent([[188, 76], [237, 76]]), bent([[402, 76], [451, 76]]),
    bent([[490, 104], [490, 124], [320, 124], [320, 105]], 'r'), text(405, 138, 'not confirmed', { size: 12 }),
    bent([[580, 104], [580, 155], [91, 155], [91, 205]]), text(572, 124, 'confirmed', { size: 12, anchor: 'end' }),
    step(20, 206, 142, 4, 'Plan of action'), step(178, 206, 128, 5, 'Implement, escalate'), step(342, 206, 134, 6, 'Verify, prevent'), step(492, 206, 128, 7, 'Document'),
    bent([[162, 234], [177, 234]]), bent([[306, 234], [341, 234]]), bent([[476, 234], [491, 234]])),

  'method-approaches': () => svg(640, 278, 'Three approaches to the seven layers. Bottom to top starts at the cable. Top to bottom starts at the application. Divide and conquer starts in the middle, at layer 3, and goes up if the ping works and down if it does not.',
    ...stack(8, 'Bottom to top', [6]), ...stack(220, 'Top to bottom', [0]), ...stack(432, 'Divide and conquer', [4]),
    circle(148, 210, 5, 'a'), arrow(148, 205, 148, 42, { cls: 'a' }), circle(360, 48, 5, 'a'), arrow(360, 53, 360, 216, { cls: 'a' }),
    circle(572, 156, 5, 'a'), arrow(572, 151, 572, 42, { cls: 'a' }), arrow(572, 161, 572, 216, { cls: 'a' }),
    text(580, 88, 'ping works', { size: 12, anchor: 'start' }), text(580, 200, 'it fails', { size: 12, anchor: 'start' }),
    text(8, 250, 'For dead links and dark', { size: 12.5, anchor: 'start' }), text(8, 267, 'lights: nothing works at all.', { size: 12.5, anchor: 'start' }),
    text(220, 250, 'For one application that', { size: 12.5, anchor: 'start' }), text(220, 267, 'fails while others work.', { size: 12.5, anchor: 'start' }),
    text(432, 250, 'For everything in between:', { size: 12.5, anchor: 'start' }), text(432, 267, 'one test rules out half.', { size: 12.5, anchor: 'start' })),
};
