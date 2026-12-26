// Read-only crosswalk. A topic can occur on several orders. A closed order
// never turns a question into a correct answer or signs a night ticket.
import { bank } from '../exam/index.js';
import { LESSONS } from '../content/lessons.js';
import { MISSIONS } from '../content/missions.js';
import { DOMAINS } from '../content/objectives.js';
import { EXAM_KEY, openRecord, standing } from '../game/exam.js';
import { PROGRESS_KEY, evidence } from '../game/progress.js';
import { LESSON_KEY } from '../game/store.js';
import { lessonDue } from '../game/lesson.js';
import { REVIEW_KEY,reviewNotes } from './review.js';
import { callUsing } from './calls.js';
import { fieldFor } from './index.js';

const need = p => p.state === 'seen' ? 2 : p.state === 'fading' ? 1 : 0;
const priority = s => s.active ? 0 : s.due ? 1 : s.done && !s.solo ? 2 : !s.solo ? 3 : !s.retained ? 4 : 5;
const count = (items, key) => items.filter(it => it.status[key]).length;

export function practicePlan(store, status, now = Date.now(), rounds = store.load(REVIEW_KEY)) {
  const notes = reviewNotes(rounds,status);
  const st = openRecord(store.load(EXAM_KEY), bank, now);
  const progress = store.load(PROGRESS_KEY);
  const labs = store.load(LESSON_KEY);
  const pages = standing(st, bank, now).map(o => {
    const lessons = LESSONS.filter(l=>l.objectives.includes(o.id)).map(l=>({
      id:l.id, title:l.title, done:!!progress?.lessons?.[l.id], active:labs?.[l.id]?.i < l.steps.length,
      solo:!!progress?.lessons?.[l.id]?.firstSolo, rechecked:!!progress?.lessons?.[l.id]?.recheck,
      due:lessonDue(progress?.lessons?.[l.id],now),
    }));
    const missions = MISSIONS.filter(m => m.objectives.includes(o.id)).map(m =>
      ({ id: m.id, title: m.title, done: !!progress?.missions?.[m.id]?.completions }));
    const jobs = fieldFor(o.id).map(m => {
      const points = o.points.filter(p => m.on.includes(p.id));
      const applied = points.filter(p => m.applied.includes(p.id));
      const review = points.filter(need).sort((a,b) => need(b) - need(a) || applied.includes(b) - applied.includes(a));
      const note = notes.get(m.id);
      const finding = note?.topic===o.id && note.needsPractice ? note : null;
      return { m, points, applied, status: status[m.id], review, finding };
    });
    const applied = o.points.filter(p => jobs.some(j => j.applied.includes(p)));
    const context = o.points.filter(p => !applied.includes(p));
    const review = o.points.filter(need).sort((a,b) => need(b) - need(a));
    // First finish existing work or a due recheck. Then use the learner’s
    // missed points to select which new instrument would be most relevant.
    const sorted = [...jobs].sort((a,b) => {
      const x = priority(a.status), y = priority(b.status);
      if (Math.min(x,y) <= 1) return x - y || (x ? a.status.time - b.status.time : b.status.time - a.status.time);
      return Boolean(b.finding) - Boolean(a.finding) || (b.finding?.at || 0) - (a.finding?.at || 0) ||
        need(b.review[0] || {}) - need(a.review[0] || {}) ||
        b.applied.includes(b.review[0]) - a.applied.includes(a.review[0]) ||
        x - y || Boolean(b.applied.length) - Boolean(a.applied.length) || a.status.time - b.status.time;
    });
    const next = sorted[0];
    const reason = next.status.active ? 'Resume an open order' : next.status.due ? 'Recheck on a changed site' :
      next.finding ? 'Change review · Round ' + next.finding.id + ' · ' +
        (next.finding.returned ? 'Try the returned ticket' : next.finding.ready ? 'Revisit a prediction' : 'Practice a missed requirement') :
      next.review.length ? next.applied.includes(next.review[0]) ? 'Practice a course point due for review' :
        'Background topic · Review in the course' : !next.status.done ? 'Start with a working example' :
        !next.status.solo ? 'Try a new site without coaching' : 'Practice on another site';
    const calls = [...new Set(jobs.map(j=>callUsing(j.m.id)))].filter(Boolean);
    return { ...o, lessons, calls, practicals:o.jobs, night:evidence(progress?.objectives?.[o.id]), missions, jobs, next, reason, review, applied, context,
      closed: count(jobs, 'done'), solo: count(jobs, 'solo'), due: count(jobs, 'due'), rechecked: count(jobs, 'retained') };
  });
  const domains = Object.entries(DOMAINS).map(([id, d]) => ({
    ...d, id, pages: pages.filter(o => String(o.domain) === id),
  }));
  return { domains, pages };
}
