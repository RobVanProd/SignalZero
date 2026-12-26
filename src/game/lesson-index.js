// The console sequence is separate from field stages. Units describe an
// order for a learner to follow, never a gate or an exam score.
import { lessonById } from '../content/lessons.js';
import { lessonDue } from './lesson.js';

export const UNITS = [
  { title: 'Get a desk online', ids: ['L01','L02','L03'],
    goal: 'Follow a packet, get an address and open the right site by name.' },
  { title: 'Restore the clinic', ids: ['L04','L05','L06','L07'],
    goal: 'Check the return route, tags and wiring. Then isolate two faults on one call.' },
  { title: 'Connect the next floor', ids: ['L08','L09','L10','L11'],
    goal: 'Size a subnet, test both IP versions, learn a route and survey the wireless link.' },
  { title: 'Hand over a working service', ids: ['L12','L13','L14','L15'],
    goal: 'Protect management access, trace a false offer and recover the clinic before it opens.' },
  { title: 'Keep a call alive', ids: ['L16','L17','L18','L19','L20'],
    goal: 'Trace a shared address. Check light, power and traffic before making room for voice.' },
  { title: 'Open a new wing', ids: ['L21','L22','L23','L24'],
    goal: 'Control access, test a private path and build a clinic from a floor plan.' },
];

const terms = text => text.toLowerCase().replace(/\bwi[\s-]?fi\b/g,'wifi')
  .replace(/\b(lesson|incident)\s*(\d+)\b/g, (_, name, n) => (name === 'lesson' ? 'l' : 'm') + n)
  .replace(/\b([lm])(\d)\b/g, (_, type, n) => type + '0' + n)
  .match(/[a-z0-9]+(?:\.[a-z0-9]+)*/g) || [];
const index = new Map();

function matches(l, query) {
  if (!query.trim()) return true;
  if (!index.has(l.id)) {
    index.set(l.id, new Set(terms([l.id, l.short, l.title, l.subtitle, ...Object.values(l.objectiveNotes),
      ...l.summary, ...l.prepares, ...l.steps.flatMap(s => [s.title, ...(s.commands || []).map(c=>c.text)])].join(' '))));
  }
  const search = query.trim();
  const words = index.get(l.id), requested = terms(/^\d{1,2}$/.test(search) ? 'l' + search : search);
  return requested.length > 0 && requested.every(t => /^\d\.\d$/.test(t) ? l.objectives.includes(t) :
    words.has(t) || (t.length >= 4 && !t.includes('.') && [...words].some(w => w.startsWith(t))));
}

// Reading the index never starts a case or consumes a due recheck.
export function lessonIndex(saved, records, query = '', filter = 'all', now = Date.now()) {
  return UNITS.map((unit, number) => {
    const rows = unit.ids.map(id => {
      const lesson = lessonById(id), record = records?.[id], step = saved?.[id]?.i;
      const resume = step >= 0 && step < lesson.steps.length;
      const done = !!record || step >= lesson.steps.length;
      const repeat = !!record && !resume;
      const due = repeat && lessonDue(record, now);
      return { lesson, record, step, resume, done, repeat, due };
    });
    return { ...unit, number: number + 1, done: rows.filter(r => r.done).length,
      rows: rows.filter(r => {
        if (filter === 'active' && !r.resume || filter === 'new' && (r.done || r.resume) ||
            filter === 'solo' && (!r.repeat || r.record.firstSolo) || filter === 'due' && !r.due) return false;
        return matches(r.lesson, query);
      }) };
  }).filter(unit => unit.rows.length);
}
