import { MISSIONS } from './missions.js';
import { lessonById } from './lessons.js';

/** What the parts of the game are called that a page of the course sends people to. */
export function partName(id) {
  const lesson = lessonById(id);
  if (lesson) return 'Lesson ' + Number(id.slice(1)) + ' · ' + lesson.title;
  if (id === 'shift') return 'Night Shift';
  const m = MISSIONS.find(x => x.id === id);
  return m ? `Incident ${id.slice(1)} · ${m.title}` : null;
}

export function partAction(id) {
  return lessonById(id) ? 'Open the lesson' : id === 'shift' ? 'Take a ticket' : 'Play it';
}
