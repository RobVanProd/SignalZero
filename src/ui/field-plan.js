// Plan by objective without combining unlike evidence into one percentage.
import { h, clear } from './dom.js';
import { tag, button, letterhead, buttons } from './field-instruments.js';
import { practicePlan } from '../field/plan.js';

function detailsFor(o, desk, expanded) {
  const { next, jobs, missions } = o;
  const labels = (item, launch = false) => {
    const s = item.status, id = item.m.id;
    const state = s.active ? 'Resume' : s.due ? 'Recheck' : launch ? s.done ? 'Solo' : 'Learn' : s.label;
    return button(id + '  ·  ' + item.m.title + '  /  ' + state,
      () => desk.open(item.m, launch && s.done), launch ? 'primary' : 'small',
      { 'data-order': id });
  };
  const tips = o.review.map(p => h('li', {}, p.text,
    h('small', {}, (p.state === 'seen' ? 'Missed or unsure' : 'Review due') + '  /  ' +
      (jobs.filter(j => j.points.includes(p)).map(j => j.m.id).join(', ') || 'Course'))));
  const held = o.n.held;
  const page = h('details', { class: 'fp-row', open: expanded, 'data-obj': o.id },
    h('summary', {},
      h('span', { class: 'fp-num' }, o.id), h('span', { class: 'fp-name' }, h('b', {}, o.title),
        h('small', {}, o.solo + '/' + jobs.length + ' solo  ·  ' + o.rechecked + ' rechecked  ·  ' + held + '/' + o.total + ' course points held')),
      o.due || o.review.length ? h('span', { class: 'fp-due' }, o.due ? 'Recheck' : 'Review') : null),
    h('div', { class: 'fp-inside' },
      tag(o.reason), next.review[0] && h('p', {}, next.review[0].text),
      buttons(labels(next, true)),
      tips.length ? h('details', {}, h('summary', {}, 'Course review  ·  ' + tips.length + ' points'), h('ul', {}, tips)) : null,
      jobs.length > 1 && h('details', {}, h('summary', {}, 'All linked field missions  ·  ' + jobs.length), buttons(...jobs.map(j => labels(j)))),
      h('details', {}, h('summary', {}, 'Night incidents  ·  ' + missions.filter(t => t.done).length + ' / ' + missions.length + ' solved'),
        h('ul', {}, missions.map(t => h('li', {}, t.id, '  ·  ', t.title, h('small', {}, t.done ? 'Solved' : 'On the night shift'))))),
      h('details', {}, h('summary', {}, 'What the field jobs leave out  ·  ' + o.outside.length + ' points'),
        o.outside.length ? h('ul', {}, o.outside.map(p => h('li', {}, p.text))) : h('p', {}, 'Every point links to a field mission. The course still checks them separately.')),
      desk.host.course && buttons(button('Read ' + o.id, () => desk.exit('manual', { objective: o.id }), 'small'),
        button('Practice questions', () => desk.exit('practice', { objective: o.id, size: 12, news: true, start: true }), 'small ghost'))));
  return page;
}

export function trainingPlan(desk, status, requested) {
  const { domains, pages } = practicePlan(desk.store, status);
  const target = pages.find(o => o.id === requested) || pages.find(o => o.next.status.active) ||
    pages.find(o => o.due) || pages.find(o => o.review.length) || pages.find(o => !o.solo) || pages[0];
  const rail = h('nav', { class: 'fd-rail fp-domains', 'aria-label': 'Exam domains' });
  const box = h('div', { class: 'fd-list fp-list glass' });
  const choose = (d, first, scroll) => {
    [...rail.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.domain === d.id)));
    clear(box).append(h('div', { class: 'fd-led' }, tag('Domain ' + d.id + '  /  ' + d.weight + '% of exam content'),
      h('h3', {}, d.name)), ...d.pages.map(o => detailsFor(o, desk, o.id === first)));
    if (scroll && matchMedia('(max-width: 760px)').matches) box.scrollIntoView({ block: 'start' });
  };
  for (const d of domains) rail.append(button(d.name, () => choose(d, d.pages[0].id, true), '', { 'data-domain': d.id }));
  choose(domains.find(d => d.pages.includes(target)), target.id, false);
  return h('div', { class: 'fp-layout' },
    h('div', { class: 'fp-left' }, h('section', { class: 'slip holes canary' }, letterhead('field'),
      h('h2', {}, 'Practice plan'), h('p', {}, 'Choose an objective to find a field job, review a missed point or see which incident uses it. Some jobs serve several objectives.'),
      h('p', {}, 'Solo means no field coach. Rechecked means another solo repair a day later. Held means the course has recent correct answers on separate days. Each record stands on its own.')),
    rail), box);
}
