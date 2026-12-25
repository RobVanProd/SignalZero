// Reads the exported logs of a playtest and says which of the pre-registered gates are passed, failed or still open.
// Usage: node scripts/playtest-report.mjs <roster.json> [--json]
//
// roster.json (paths are relative to it):
//   { "campaign": [{ "id": "P01", "group": "non-networker", "log": "p01.json", "transfer": null }],
//     "lesson":   [{ "id": "P01", "log": "p01.json", "explanation": 2, "delayed": true }] }
//   group:       non-networker | technician
//   transfer:    the 48-72 h task on other gear, judged by the facilitator: true, false, or null while it is open
//   explanation: 0-3 by the rubric in docs/apprenticeship/PLAYTEST.md; delayed: only if that log is not at hand
// The thresholds are in src/game/playtest.js and are not options here.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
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

/** What makes a log unfit for the gates, in words. Nothing is left out silently. */
export function warnings(id, r) {
  if (!r) return [`${id}: the log holds no campaign`];
  return [
    r.instrument !== INSTRUMENT && `${id}: recorded with instrument ${r.instrument}, the definitions are those of ${INSTRUMENT}`,
    !r.complete && `${id}: only ${r.observedMin} of 45 minutes observed, so this player counts as open where the gate needs all of them`,
    r.logFull && `${id}: the log was full, later events are missing`,
    r.courseOpened && `${id}: opened the exam course during the session, which teaches outside the campaign (use the ?playtest link)`,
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
      const campaign = campaignReport(read(p.log).raw);
      out.warnings.push(...warnings(p.id, campaign));
      return { ...p, campaign };
    });
    out.campaign = { players, ...scoreCampaign(players) };
  }
  if (roster.lesson) out.lesson = roster.lesson.map(p => { const lesson = lessonReport(read(p.log).raw); return { ...p, lesson, ...scoreLesson({ lesson, explanation: p.explanation ?? null, delayed: p.delayed ?? null }) }; });
  return out;
}

const pad = (rows) => { const w = rows[0].map((_, i) => Math.max(...rows.map(r => String(r[i]).length))); return rows.map(r => `  ${r.map((c, i) => String(c).padEnd(w[i])).join('  ').trimEnd()}`).join('\n'); };

export function text(o) {
  const L = [];
  if (o.campaign) {
    L.push('Campaign', pad([['Gate', 'Needed', 'Found', 'Result'], ...o.campaign.gates.map(g => [g.label, g.need, g.value, g.verdict])]), '', pad([['Player', 'Group', 'First look', 'Look : change', 'without coach', 'Won', 'Stuck', 'Went on'], ...o.campaign.players.map(({ id, group, campaign: r }) => (r ? [id, group, r.firstUsefulActionSec === null ? 'never' : `${r.firstUsefulActionSec} s`, `${r.diagnostic} : ${r.changes}`, `${r.uncoached.diagnostic} : ${r.uncoached.changes}`, r.missionsWon.length, r.stuckPeriods, r.continued === null ? 'open' : r.continued ? 'yes' : 'no'] : [id, group, '-', '-', '-', '-', '-', '-']))]), '', `  ${DECISIONS[o.campaign.decision]}`, '');
  }
  for (const p of o.lesson || []) L.push(`Lesson 1, ${p.id}`, pad([['Gate', 'Needed', 'Result'], ...p.gates.map(g => [g.label, g.need, g.verdict])]), p.lesson?.transfer?.explanation ? `  Explanation to score: "${p.lesson.transfer.explanation}"` : '  No explanation in the log.', `  ${DECISIONS[p.decision]}`, '');
  if (o.warnings.length) L.push('Look at these first', ...o.warnings.map(w => `  ${w}`), '');
  return L.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [file, flag] = process.argv.slice(2);
  if (!file) { console.error('usage: node scripts/playtest-report.mjs <roster.json> [--json]'); process.exit(2); }
  const dir = path.dirname(path.resolve(file));
  const out = evaluate(JSON.parse(fs.readFileSync(file, 'utf8')), f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  console.log(flag === '--json' ? JSON.stringify(out, null, 2) : text(out));
}
