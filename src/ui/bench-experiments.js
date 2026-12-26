// A small experiment printed on the working order. A prediction is
// optional. Neither an answer nor the automatic demonstration is evidence.
import { h, clear } from './dom.js';
import { tag, button, buttons } from './field-instruments.js';
import { experiment, trialsFor } from '../field/experiments.js';

export function experimentCard(m, job, apply) {
  const trials = trialsFor(m.id);
  const el = h('aside', { class: 'fd-trial', 'aria-live': 'polite', 'aria-atomic': 'true', tabindex: '-1' });
  let custom = false;
  const move = () => el.focus({ preventScroll: true });
  const reset = index => {
    apply();
    prompt(index);
    move();
  };
  function prompt(index) {
    custom = false;
    const trial = trials[index];
    const run = guess => {
      const { config, report, observed: t, why } = experiment(job, trial);
      apply(config, report);
      const next = index + 1;
      const label = guess == null ? 'Observed' : guess === t.ok ? 'As predicted' : 'Different result';
      clear(el).append(tag(label + '  /  ' + next + ' of ' + trials.length),
        h('b', { class: 'fd-observed' }, (t.ok ? '✓ Pass  ·  ' : '× Fail  ·  ') + t.label),
        h('samp', {}, t.reading),
        h('p', {}, why),
        buttons(next < trials.length && button('Compare another change →', () => reset(next), 'small'),
          button(next < trials.length ? 'Try again' : 'Restart both', () => reset(next < trials.length ? index : 0), 'small ghost')));
      move();
    };
    clear(el).append(tag('Predict  /  ' + (index + 1) + ' of ' + trials.length),
      h('b', {}, trial[2]),
      buttons(button('Yes', () => run(true), 'small'), button('No', () => run(false), 'small'),
        button('Show me', () => run(null), 'small ghost')));
  }
  prompt(0);
  return {
    el,
    restart: () => prompt(0),
    // Never let an explanation for a past measurement describe a new edit.
    manual() {
      if (custom) return;
      custom = true;
      clear(el).append(tag('Free practice'), m.experiment,
        buttons(button('Restart experiments', () => reset(0), 'small')));
    },
  };
}
