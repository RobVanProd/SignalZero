// The board indexes the exercise the player can open. Prefer a command they
// can actually try, then the decisions on an order, then related vocabulary.
// Build once on demand. Looking at a result must never assign a site.
import { FIELD_MISSIONS, CHAPTERS, fieldMission } from './index.js';
import { CALLS } from './calls.js';
import { POINTS, objective } from '../exam/syllabus.js';
import { notesFor } from './notes.js';
import { settings } from './instruments.js';
import { DISTRICTS } from '../brand/halden.js';

const words = s => String(s).toLowerCase().replace(/\bwi[\s-]?fi\b/g, 'wifi')
  .replace(/\b([fd])(\d)\b/g, (_, prefix, n) => prefix + '0' + n).match(/[a-z0-9]+(?:\.[a-z0-9]+)*/g) || [];
const tokens = values => new Set(words(values.join(' ')));
const points = list => list.flatMap(id => [id, POINTS.get(id).text, id.slice(0, 3)]);
const jobs = new Map();

function index(m) {
  if (!jobs.has(m.id)) {
    const { terms } = notesFor(m.id);
    const job = m.make(0);
    const { commands } = job.read(settings(job, 'ref')).diagram || {};
    jobs.set(m.id, [
      tokens([m.id, m.title, m.tool, ...(commands || []).map(([cmd]) => cmd)]),
      tokens([m.action, ...points(m.applied)]),
      tokens([CHAPTERS[m.chapter].title, DISTRICTS[m.district].place, ...terms.flatMap(t => [t.a, t.t]),
        ...m.objectives.map(id => objective(id).title), ...points(m.on)]),
      tokens([m.lesson, m.takeaway, m.experiment]),
    ]);
  }
  return jobs.get(m.id);
}

function relevance(terms, groups) {
  let sum = 0;
  for (const term of terms) {
    const at = groups.findIndex(g => g.has(term));
    if (at >= 0) sum += groups.length - at;
    else if (term.length >= 4 && !term.includes('.') && groups.some(g => [...g].some(w => w.startsWith(term)))) sum += 0.5;
    else return 0;
  }
  return sum;
}

export function findWork(query, filter, status, records) {
  const terms = words(query);
  if (query.trim() && !terms.length) return [];
  const ids = terms.filter(t => /^\d\.\d$/.test(t) && objective(t));
  const out = [];
  if (filter !== 'calls') for (const job of FIELD_MISSIONS) {
    const s = status[job.id];
    if (!ids.every(id => job.objectives.includes(id))) continue;
    if (filter === 'active' && !s.active || filter === 'new' && (s.active || s.done) ||
        filter === 'solo' && (!s.done || s.solo || s.active) || filter === 'due' && !s.due) continue;
    const score = terms.length ? relevance(terms, index(job)) : 1;
    if (score) out.push({ job, score, solo: !s.active && (filter === 'solo' || filter === 'due') });
  }
  if (['all', 'calls', 'active'].includes(filter)) for (const call of CALLS) {
    if (filter === 'active' && !records[call.id].active) continue;
    const stations = call.stations.map(s => fieldMission(s.field));
    if (!ids.every(id => stations.some(m => m.objectives.includes(id)))) continue;
    const score = terms.length ? relevance(terms, [
      tokens([call.id, call.title, call.caller]),
      tokens([call.message, ...call.stations.flatMap(s => [s.label, s.target])]),
      filter === 'calls' ? new Set(stations.flatMap(m => index(m).slice(0, 3).flatMap(g => [...g]))) : new Set(),
    ]) : 1;
    if (score) out.push({ call, score });
  }
  return out.sort((a, b) => b.score - a.score);
}
