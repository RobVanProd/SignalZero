// A practice bench needs no renderer. When the field desk was opened
// directly (including the WebGL fallback), keep its existing storage and
// return point. Leave the campaign and course records alone.
import { BenchScreen } from '../ui/bench.js';
import { lessonById } from '../content/lessons.js';
import { LESSON_KEY, SETTINGS_KEY } from './store.js';
import { PROGRESS_KEY, emptyProgress } from './progress.js';

export function openLessonOnly(store, first, back) {
  let bench;
  const save = () => bench.keep();
  const check = e => {
    if (e.key === null || (e.key === LESSON_KEY && !e.newValue)) {
      store.wiped = true;
      location.reload();
    }
  };
  const warn = () => {
    if (bench.root.querySelector('.bn-warning')) return;
    const notice = document.createElement('div');
    notice.setAttribute('role', 'alert');
    notice.className = 'bn-warning';
    notice.textContent = !store.owns('lesson') ?
      'Another tab took over. Changes here will not replace its lesson.' :
      'This browser could not save this step. You can still practice.';
    bench.root.prepend(notice);
  };
  const host = {
    settings: store.load(SETTINGS_KEY, {}), flat: true, back: { field: 'route' }, courseOn: true,
    telemetry: { log() {} }, touch: matchMedia('(pointer: coarse)').matches, calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    homeLabel: () => 'Back to the training route',
    openLesson(id) {
      const lesson = lessonById(id);
      const state = store.load(LESSON_KEY, {})[id];
      store.claim('lesson');
      bench = new BenchScreen(host, lesson, { resume: state?.i < lesson.steps.length ? state : null });
    },
    saveLesson(id, state) {
      if (!store.owns('lesson') || !store.save(LESSON_KEY, { ...store.load(LESSON_KEY, {}), [id]: state })) warn();
    },
    recordLesson(id, summary) {
      const p = store.load(PROGRESS_KEY) || emptyProgress();
      p.lessons ||= {};
      p.lessons[id] = { completedAt: Date.now(), ...summary };
      if (!store.owns('lesson') || !store.save(PROGRESS_KEY, p)) warn();
    },
    leaveLesson() {
      removeEventListener('pagehide', save);
      removeEventListener('storage', check);
      back();
    },
  };
  host.openLesson(first);
  addEventListener('pagehide', save);
  addEventListener('storage', check);
}
