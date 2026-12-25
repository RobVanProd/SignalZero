// Reads the exported logs of a playtest and says which of the pre-registered gates are passed, failed or still open.
// Usage: node scripts/playtest-report.mjs <roster.json> [--json]
//
// roster.json (paths are relative to it):
//   { "campaign": [{ "id": "P01", "group": "non-networker", "log": "p01.json", "transfer": null },
//                  { "id": "P02", "group": "technician", "log": null }],
//     "lesson":   [{ "id": "P01", "log": "p01.json", "explanation": 2, "delayed": true }] }
//   group:       non-networker | technician
//   log:         null for somebody who did not come: they stay in the table and count as open
//   transfer:    the 48-72 h task on other gear, judged by the facilitator: true, false, or null while it is open
//   explanation: 0-3 by the rubric in docs/apprenticeship/PLAYTEST.md; delayed: only if that log is not at hand
// The thresholds are in src/game/playtest.js and are not options here.
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from './lib/main.mjs';
import { campaignReport, lessonReport, scoreCampaign, scoreLesson, GROUPS } from '../src/game/playtest.js';
import { INSTRUMENT } from '../src/game/telemetry.js';

const DECISIONS = {
  expand: 'Both deciding gates passed: new missions may be built.',
  freeze: 'A deciding gate failed: do not add missions. Work on the loop (repeat) or on unguided practice (transfer).',
  undecided: 'Not decided yet: a deciding gate is still open.',
  'build-next': 'Lesson 1 passed: the next lesson may be built.',
  'change-lesson': 'The transfer or the delayed case failed: change Lesson 1 before building Lesson 2.',
  'fix-explain': 'Only the explanation failed: fix the explain-back and prediction steps first.',
};

/** What makes a log unfit for the gates, in words. Nothing is left out silently. `part`: campaign | lesson */
export function warnings(id, r, part = 'campaign', log = true) {
  const who = part === 'lesson' ? `${id}, Lesson 1` : id;
  if (!log) return [`${who}: no log, counts as open`];
  if (!r) return [`${who}: the log holds no ${part}`];
  const [link, what] = part === 'lesson' ? ['?lesson=L01', 'lesson'] : ['?playtest', 'session'];
  const when = { before: `before the ${what}`, during: `during the ${what}`, after: part === 'lesson' ? 'after it' : 'after the 45 minutes' };
  return [
    r.instrument !== INSTRUMENT && `${who}: recorded with instrument ${r.instrument}, the definitions are those of ${INSTRUMENT}`,
    part === 'campaign' && !r.complete && `${who}: only ${r.observedMin} of 45 minutes at the screen, so this player counts as open where the gate needs all of them`,
    r.logFull && `${who}: the log was full, later events are missing`,
    r.courseOpened.length && `${who}: opened the exam course ${r.courseOpened.map(w => when[w]).join(' and ')}. It teaches the same things in other words (use the ${link} link)`,
  ].filter(Boolean);
}

export function evaluate(roster, read) {
  const out = { warnings: [] };
  if (roster.campaign) {
    const seen = new Set();
    const players = roster.campaign.map(p => {
      if (!GROUPS[p.group]) throw new Error(`${p.id}: group must be one of ${Object.keys(GROUPS).join(', ')}`);
      if (seen.has(p.id)) throw new Error(`${p.id} is listed twice`);
      seen.add(p.id);
      const campaign = p.log ? campaignReport(read(p.log).raw) : null;
      out.warnings.push(...warnings(p.id, campaign, 'campaign', !!p.log));
      return { ...p, campaign };
    });
    out.campaign = { players, ...scoreCampaign(players) };
  }
  if (roster.lesson) {
    out.lesson = roster.lesson.map(p => {
      const lesson = p.log ? lessonReport(read(p.log).raw) : null;
      out.warnings.push(...warnings(p.id, lesson, 'lesson', !!p.log));
      return { ...p, lesson, ...scoreLesson({ lesson, explanation: p.explanation ?? null, delayed: p.delayed ?? null }) };
    });
  }
  return out;
}

const pad = (rows) => { const w = rows[0].map((_, i) => Math.max(...rows.map(r => String(r[i]).length))); return rows.map(r => `  ${r.map((c, i) => String(c).padEnd(w[i])).join('  ').trimEnd()}`).join('\n'); };

export function text(o) {
  const L = [];
  if (o.campaign) {
    L.push('Campaign', pad([['Gate', 'Needed', 'Found', 'Result'], ...o.campaign.gates.map(g => [g.label, g.need, g.value, g.verdict])]), '', pad([['Player', 'Group', 'First look', 'Look : change', 'without coach', 'Won', 'Stuck', 'No answer', 'Went on'], ...o.campaign.players.map(({ id, group, campaign: r }) => (r ? [id, group, r.firstUsefulActionSec === null ? 'never' : `${r.firstUsefulActionSec} s`, `${r.diagnostic} : ${r.changes}`, `${r.uncoached.diagnostic} : ${r.uncoached.changes}`, r.missionsWon.length, r.stuckPeriods, r.notSimulated, r.continued === null ? 'open' : r.continued ? 'yes' : 'no'] : [id, group, '-', '-', '-', '-', '-', '-', '-']))]), '', `  ${DECISIONS[o.campaign.decision]}`, '');
  }
  if (o.campaign?.players.some(p => p.campaign?.notSimulated)) L.splice(-2, 0, '  No answer: real commands that the game does not simulate. They count neither as a look nor as a mistake.');
  for (const p of o.lesson || []) L.push(`Lesson 1, ${p.id}`, pad([['Gate', 'Needed', 'Result'], ...p.gates.map(g => [g.label, g.need, g.verdict])]), p.lesson?.transfer?.explanation ? `  Explanation to score: "${p.lesson.transfer.explanation}"` : '  No explanation in the log.', `  ${DECISIONS[p.decision]}`, '');
  if (o.warnings.length) L.push('Look at these first', ...o.warnings.map(w => `  ${w}`), '');
  return L.join('\n');
}

if (isMain(import.meta)) {
  const [file, flag] = process.argv.slice(2);
  if (!file) { console.error('usage: node scripts/playtest-report.mjs <roster.json> [--json]'); process.exit(2); }
  const dir = path.dirname(path.resolve(file));
  const out = evaluate(JSON.parse(fs.readFileSync(file, 'utf8')), f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  console.log(flag === '--json' ? JSON.stringify(out, null, 2) : text(out));
}
