// The exam course without the room around it, for browsers that cannot draw in 3D. The same course on the same record:
// whoever opens the page later on a computer that can, goes on where they stopped.
import { MISSIONS } from '../content/missions.js';
import { ask } from '../ui/dom.js';
import { FieldDesk } from '../ui/field.js';
import { ExamScreen } from '../ui/exam/screen.js';
import { EXAM_KEY } from './exam.js';
import { PROGRESS_KEY } from './progress.js';
import { Store } from './store.js';

/** What the parts of the game are called that a page of the course sends people to. */
export function partName(id) {
  if (id === 'L01') return 'Lesson 1 · Next hop';
  if (id === 'shift') return 'Night Shift';
  const m = MISSIONS.find(x => x.id === id);
  return m ? `Incident ${id.slice(1)} · ${m.title}` : null;
}

/** Opens the course; `back` is called when it is left. */
export function openCourseOnly(back, at) {
  const store = new Store();
  let told = false;
  let kept = false; // the record has been stored
  const keep = () => screen.keep();
  const look = () => { // another tab has recorded something, or deleted everything
    const now = store.load(EXAM_KEY);
    if (now) screen.replace(now);
    else if (kept) { store.wiped = true; location.reload(); }
  };
  const other = e => { if (e.key === EXAM_KEY || e.key === null) look(); };
  const awake = e => { if (e.persisted) look(); }; // the back button: the page was asleep and has heard nothing
  const screen = new ExamScreen({
    load: () => store.load(EXAM_KEY),
    save: st => {
      kept = store.save(EXAM_KEY, st);
      if (kept || told) return;
      told = true;
      ask({ title: 'Nothing can be saved here', text: 'This browser does not let the page keep anything, or its storage is full. Everything works, but your record is lost when you close the page.', ok: 'Understood', cancel: null });
    },
    log() {}, play() {},
    field: id => new FieldDesk({ store, exitText: 'Back to course', exit() {} }, id),
    incident: id => { const name = partName(id); return name && { name, go: false }; },
    exit: () => { removeEventListener('pagehide', keep); removeEventListener('storage', other); removeEventListener('pageshow', awake); back(); },
    tickets: (store.load(PROGRESS_KEY)?.challenges || []).filter(c => c.unguided).length,
    touch: matchMedia('(pointer: coarse)').matches, calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }, at);
  addEventListener('pagehide', keep);
  addEventListener('storage', other);
  addEventListener('pageshow', awake);
  window.__SZ__ = { exam: () => screen }; // the tests' way in, as in app.js
  return screen;
}
