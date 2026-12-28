// Repair a copy of a working instrument. Neither the prediction nor the
// copy can write to a field order, a campaign save or an exam record.
import { h, clear } from './dom.js';
import { followPanel } from './field-signals.js';
import { fieldMission } from '../field/index.js';
import { experiment, trialsFor } from '../field/experiments.js';
import { settings, display, configure, healthy } from '../field/instruments.js';
import { button, buttons, controls, facts, readings, tag } from './field-instruments.js';

export function compareReasoning(topic) {
  return h('div', { class: 'set-reason' },
    h('p', {}, h('strong', {}, 'Before the next repair  /  '), topic.ask),
    h('details', { class: 'set-answer' },
      h('summary', {}, 'Check your reasoning'),
      h('p', {}, topic.explain)));
}

export function practiceExperiment(topic, launch, { manual = false } = {}) {
  const m = fieldMission(topic.bench);
  const job = m.make(0);
  const trials = trialsFor(m.id);
  const baseline = settings(job, 'ref');
  const before = job.read(baseline);
  const section = h('div', { class: 'set-lab', 'data-experiment': m.id, tabindex: '-1' });
  const panel = h('details', { class: 'set-example' },
    h('summary', {}, 'Try a change on a working network · ' + m.title),
    h('p', {}, m.lesson),
    h('details', { class: 'set-facts' }, h('summary', {}, 'Site plan · ' + m.tool), facts(job.facts)),
    section);
  const show = (...children) => {
    clear(section).append(...children);
    if (panel.open) {
      section.focus({ preventScroll: true });
      section.scrollIntoView({ block: 'nearest' });
    }
  };
  function prompt(index) {
    const trial = trials[index];
    const target = before.tests[trial[1]];
    const answer = (guess, label) => button(label, () => run(index, guess), 'small', { 'data-predict': String(guess) });
    show(tag('Working copy  /  ' + (index + 1) + ' of ' + trials.length),
      h('p', {}, 'All ' + before.tests.length + ' checks pass. ', h('b', {}, target.label + ' · '), target.reading),
      followPanel(before.follow, {}),
      h('p', {}, h('strong', {}, 'Predict  /  '), trial[2]),
      buttons(answer(true, 'Yes'), answer(false, 'No'), answer(null, 'Show me')),
      h('p', { class: 'small muted' }, 'Try the change, then restore service on this copy. This exercise is unscored.'));
  }
  function run(index, guess) {
    const trial = trials[index];
    const { config, observed, report, why } = experiment(job, trial);
    // Keep the chosen path and step in view when the learner fixes the copy.
    // A correct prediction about one service can still leave a different path broken.
    const cursor = { path: report.follow.findIndex(path => !path.steps.at(-1).ok) };
    const trace = h('div', {}, followPanel(report.follow, cursor, before.follow, true));
    const fields = job.fields.filter(f => Object.hasOwn(trial[0], f.id));
    const draft = { ...config };
    let applied = config;
    const note = h('div', { role: 'status', class: 'set-result' });
    const live = h('div', { class: 'set-live' }, readings(report, before));
    const key = h('details', { class: 'set-key' }, h('summary', {}, 'Check the original settings'),
      facts(fields.map(f => [f.label, display(f, baseline[f.id])])));
    const retry = () => prompt(index);
    const next = () => prompt((index + 1) % trials.length);
    const again = button('Reset this example', retry, 'small ghost');
    const test = button('Apply and test', apply, 'small primary', { 'data-apply-example': true });
    const editor = controls({ fields }, draft, (id, value) => {
      draft[id] = value;
      editor.show({}, applied, 'On the copy');
      note.textContent = 'Draft change. Apply it to update the readings below.';
    }, true, 'set-' + m.id + '-');
    function apply() {
      const checked = configure(job, draft);
      editor.show(checked.errors);
      if (Object.keys(checked.errors).length) {
        note.textContent = 'Correct the marked settings. The last readings are unchanged.';
        editor.el.querySelector('[aria-invalid="true"]')?.focus();
        return;
      }
      applied = checked.config;
      const updated = job.read(applied);
      cursor.open = trace.firstElementChild.open;
      clear(trace).append(followPanel(updated.follow, cursor, report.follow, false));
      clear(live).append(readings(updated, report, true));
      if (!healthy(updated)) {
        const failed = updated.tests.find(t => !t.ok);
        note.textContent = 'Still failing · ' + failed.label + '. ' + failed.tip;
        return;
      }
      show(tag('Restored  /  All ' + updated.tests.length + ' checks pass'),
        compareReasoning(topic),
        trace, live,
        buttons(button(manual ? 'Open field job · ' + m.id : 'Start guided · ' + topic.focus, launch, 'small primary'),
          button(index + 1 < trials.length ? 'Try a second change' : 'Repeat the first change', next, 'small'),
          button(manual ? 'Back to the page' : 'Back to the set', () => { panel.open = false; panel.querySelector('summary').focus(); }, 'small ghost')));
    }
    const prediction = guess == null ? 'Observed' : guess === observed.ok ? 'As predicted' : 'Different result';
    show(tag(prediction + '  /  ' + (observed.ok ? 'Pass' : 'Fail') + ' · ' + observed.label),
      h('p', {}, observed.reading, '. ', why), trace,
      h('p', {}, h('b', {}, 'Repair the copy  /  '), 'Bring all checks back into service. Only the changed controls are shown.'),
      editor.el, buttons(test, again), note, key, live);
  }
  prompt(0);
  return panel;
}
