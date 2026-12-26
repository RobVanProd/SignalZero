// Entry of the preview page used by scripts/exam-view.mjs: the exam course alone, without the 3D world.
import { ExamScreen } from '../../src/ui/exam/screen.js';
import { bank } from '../../src/exam/index.js';
import { solution } from '../../src/exam/items.js';
import { block, blocks } from '../../src/ui/exam/blocks.js';
import { h } from '../../src/ui/dom.js';
import { partName, partAction } from '../../src/content/study-links.js';

const store = { st: null };
const incident = id => { const name = partName(id); return name ? { name, go: partAction(id) } : null; };
window.examPreview = {
  bank, solution, h, block, blocks,
  open(view, args, st) {
    store.st = st || store.st;
    window.screen0?.dispose();
    window.screen0 = new ExamScreen({ load: () => store.st, save: s => { store.st = s; }, log() {}, exit() {}, play() {}, incident, tickets: 0, touch: matchMedia('(pointer: coarse)').matches, calm: true }, { view, args });
    return window.screen0;
  },
  /** one figure or exhibit alone, on paper and on glass */
  show(b) {
    const ctx = { bank, quiet: true };
    document.getElementById('ui').replaceChildren(h('div', { id: 'pair', style: { padding: '20px', display: 'grid', gap: '20px', width: '760px' } }, h('div', { class: 'sheet', style: { padding: '18px' } }, block(b, ctx)), h('div', { class: 'glass', style: { padding: '18px' } }, block(b, ctx))));
  },
};
