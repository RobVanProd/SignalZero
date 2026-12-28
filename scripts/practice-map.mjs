// Instructor references. Keep links to study material separate from measured decisions.
// Run node scripts/practice-map.mjs to regenerate the tables after a content change.
import { readFileSync, writeFileSync } from 'node:fs';
import { isMain } from './lib/main.mjs';
import { SYLLABUS, POINTS } from '../src/exam/syllabus.js';
import { bank } from '../src/exam/index.js';
import { MISSIONS } from '../src/content/missions.js';
import { FIELD_MISSIONS } from '../src/field/index.js';
import { LESSONS } from '../src/content/lessons.js';
import { TRAINING, FOLLOW_UP } from '../src/content/training.js';
import { CALLS } from '../src/content/callouts.js';
import { FAULTS, randomParams, rngFrom } from '../src/content/challenges.js';
import { reliefEngine } from '../src/relief/engine.js';

const source = new URL('../docs/', import.meta.url);
const ids = group => group.map(r => r.id).join(' ');
const column = value => '"' + String(value).replaceAll('"', '""') + '"';
const csv = rows => rows.map(row => row.map(column).join(',')).join('\n') + '\n';
const match = (group, topic) => group.filter(item => item.objectives.includes(topic));

// Cross-references for the early files that predate per-point tags.
const examples = {
  '1.8.app': ['R44', 'Choose a voice failover trigger by jitter and loss.'],
  '1.8.transport': ['R44', 'Evaluate one policy across fiber, fixed wireless and cellular carriers.'],
  '1.8.vxlan': ['R27 R28', 'Map a tenant across VXLAN and allow for encapsulation overhead.'],
  '1.8.dci': ['R26 R27', 'Trace overlay paths between Data Quay sites.'],
  '2.2.duplex': ['M09 C05', 'Compare both ends of a link and verify service after the fix.'],
  '3.4.slaac': ['R16 M11 C16', 'Check a prefix and autonomous flag separately from the default router.'],
  '3.5.ssh': ['M12 C20', 'Use an approved SSH session to inspect the far routing peer.'],
  '5.1.multi': ['C23 C43 R120', 'Gather separate evidence, protect a control and verify each affected user.'],
  '5.2.mode': ['R11', 'Match optics, distance and installed OS2 or OM4 fiber.'],
};

// Each site's symptoms vary. The order is one assignment, even when it has twelve sites.
function workOrders() {
  const engine = reliefEngine();
  return Array.from({ length: engine.count }, (_, i) => {
    const m = engine.prepare(i, 0);
    const belongs = t => m.mixed || t.g === m.group;
    const failures = new Set();
    for (let n = 0; n < engine.variants; n++) {
      const job = n ? engine.prepare(i, n) : m;
      failures.add(job.broken.filter(belongs).map(t => t.title).join('|'));
    }
    return {
      id: engine.code(i), title: m.title, site: m.site.place, type: m.mixed ? 'mixed' : 'focused',
      observed: m.tests.filter(belongs).map(t => t.title).join(' / '), objectives: m.skills,
      variants: engine.variants, patterns: failures.size, points: m.work[m.group]?.points || [],
    };
  });
}

function consoleCases() {
  return CALLS.map(call => {
    const faults = call.faults.map(id => FAULTS.find(f => f.id === id));
    // The branch call also requires visiting the remote equipment over a simulated session.
    const tags = new Set(['5.1', ...faults.flatMap(f => f.objectives)]);
    if (call.faults.some(id => id.startsWith('ospf-'))) tags.add('3.5');
    return { ...call, objectives: [...tags].sort(), causes: faults.map(f => f.title).join(' / '),
      sites: call.seeds.map(seed => randomParams(rngFrom(seed)).site) };
  });
}

export function practiceTables() {
  const orders = workOrders(), calls = consoleCases(), jobs = bank.practicals();
  const tagged = new Set(jobs.flatMap(j => j.on));
  const points = [...POINTS.values()].map(p => [
    p.objective, p.id, p.text, p.extra ? 'supplement' : 'course',
    ids(jobs.filter(j => j.on.includes(p.id))), ids(orders.filter(r => r.points.includes(p.id))),
    ...(examples[p.id] || ['', '']),
    ids(FIELD_MISSIONS.filter(m => m.applied.includes(p.id))),
    ids(FIELD_MISSIONS.filter(m => m.on.includes(p.id) && !m.applied.includes(p.id))),
  ]);
  const coverage = SYLLABUS.map(o => {
    const set = TRAINING.find(s => s.id === o.id);
    const direct = o.points.filter(p => tagged.has(p.id));
    return [
      o.id, o.title, o.points.length, direct.length, ids(o.points.filter(p => !tagged.has(p.id))),
      ids(bank.practicalsOf(o.id)), ids(match(MISSIONS, o.id)), ids(match(calls, o.id)),
      ids(match(orders, o.id)), ids(match(LESSONS, o.id)), ids(match(FIELD_MISSIONS, o.id)),
      set.bench, set.focus, set.solo, set.practical,
    ];
  });
  return {
    'PRACTICE_COVERAGE.csv': csv([
      ['N10-009', 'title', 'course_points', 'with_course_practical_tag', 'without_course_practical_tag',
        'course_practicals', 'campaign_tags', 'case_tags', 'work_order_tags', 'console_lessons', 'field_missions',
        'warm_up', 'guided', 'solo', 'practical'], ...coverage,
    ]),
    'POINT_PRACTICE.csv': csv([
      ['objective', 'course_point', 'description', 'scope', 'course_practical_tags', 'focused_order_references',
        'other_examples', 'what_to_look_for', 'field_decision_or_reading', 'field_background'], ...points,
    ]),
    'CALLOUTS.csv': csv([
      ['case', 'title', 'faults', 'causes', 'N10-009', 'seed_A', 'seed_B', 'seed_C', 'site_A', 'site_B', 'site_C'],
      ...calls.map(c => [c.id, c.title, c.faults.length, c.causes, c.objectives.join(' '), ...c.seeds, ...c.sites]),
    ]),
    'RELIEF_ORDERS.csv': csv([
      ['order', 'title', 'site', 'type', 'observables', 'N10-009', 'site_plans', 'failure_patterns'],
      ...orders.map(r => [r.id, r.title, r.site, r.type, r.observed, r.objectives.join(' '), r.variants, r.patterns]),
    ]),
  };
}

// A heading can occur several times in one job. Count distinct incidents only.
function milestones(text) {
  const label = '| Campaign through | At least once | Twice or more | Three times or more | Four times or more |';
  const start = text.indexOf(label);
  const end = text.indexOf('</details>', start);
  if (start < 0 || end < 0) throw Error('Missing objectives table in PRACTICE_MAP.md');
  const stops = new Set([12, 20, 40, 60, MISSIONS.length]);
  const sizes = [...stops].filter(n => n <= MISSIONS.length);
  const rows = sizes.map(n => {
    const sequence = MISSIONS.slice(0, n);
    const counts = SYLLABUS.map(o => match(sequence, o.id).length);
    const totals = [1, 2, 3, 4].map(k => counts.filter(count => count >= k).length);
    return '| ' + [sequence.at(-1).id, ...totals].join(' | ') + ' |';
  });
  const topics = SYLLABUS.map(o => {
    const hits = sizes.map(n => match(MISSIONS.slice(0, n), o.id).length);
    return '| ' + [o.id + ' · ' + o.title, ...hits].join(' | ') + ' |';
  });
  return text.slice(0, start) + [label, '| --- | ---: | ---: | ---: | ---: |', ...rows, '',
    '<details>', '<summary>Number of incidents tagged for each objective at each milestone</summary>', '',
    '| Objective | ' + sizes.map(n => MISSIONS[n - 1].id).join(' | ') + ' |',
    '| --- |' + ' ---: |'.repeat(sizes.length), ...topics, '', ''].join('\n') + text.slice(end);
}

export function campaignTable(text) {
  text = milestones(text);
  const label = '| Original incident | Follow-up | Question to answer using the instruments |';
  const start = text.indexOf(label);
  const end = text.indexOf('\n## ', start);
  if (start < 0 || end < 0) throw Error('Missing campaign table in PRACTICE_MAP.md');
  const rows = MISSIONS.map(m => {
    const link = FOLLOW_UP[m.id];
    return '| ' + m.id + ' · ' + m.title + ' | ' + link.order + ' · ' + link.title + ' | ' + link.ask + ' |';
  });
  return text.slice(0, start) + [label, '| --- | --- | --- |', ...rows, ''].join('\n') + text.slice(end);
}

if (isMain(import.meta)) {
  for (const [name, contents] of Object.entries(practiceTables())) writeFileSync(new URL(name, source), contents);
  const path = new URL('PRACTICE_MAP.md', source);
  writeFileSync(path, campaignTable(readFileSync(path, 'utf8')));
}
