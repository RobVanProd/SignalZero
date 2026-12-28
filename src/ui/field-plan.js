// Plan by objective without combining unlike evidence into one percentage.
import { h, clear } from './dom.js';
import { tag, button, letterhead, buttons } from './field-instruments.js';
import { REVIEW_KEY } from '../field/review.js';
import { practiceCSV } from '../field/record.js';
import { practicePlan } from '../field/plan.js';
import { reviewLink } from './field-review.js';
import { saveCSV } from './save-csv.js';

function detailsFor(o, desk, expanded, records) {
  const open = (m,solo) => { desk.fromPlan = o.id; desk.open(m,solo); };
  const district = (id,startAt) => desk.exit('district',{id,plan:o.id,startAt});
  const study = (view,args = {}) => desk.exit(view,{...args,objective:o.id,plan:o.id});
  const check = { new:'Try', seen:'Try again', once:'Passed once', held:'Held' };
  const { next, jobs, missions } = o;
  const labels = (item, launch = false) => {
    const s = item.status, id = item.m.id;
    const state = s.active ? 'Resume' : s.due ? 'Recheck' : launch ? s.done ? 'Solo' : 'Learn' : s.label;
    return button(id + '  ·  ' + item.m.title + '  /  ' + state,
      () => open(item.m, launch && s.done), launch ? 'primary' : 'small',
      { 'data-order': id });
  };
  const sources = p => jobs.filter(j => j[o.applied.includes(p) ? 'applied' : 'points'].includes(p));
  const tips = o.review.map(p => h('li', {}, p.text,
    h('small', {}, (p.state === 'seen' ? 'Missed or unsure' : 'Review due') + '  /  ' +
      (o.applied.includes(p) ? 'Use ' : 'Background in ') + sources(p).map(j => j.m.id).join(', '))));
  const points = (title, group, note) => group.length ? h('details', { class: 'fp-points' },
    h('summary', {}, title + '  ·  ' + group.length), h('p', {}, note),
    h('ul', {}, group.map(p => h('li', { 'data-point': p.id }, p.text, h('div', {},
      sources(p).map(({m}) => button(m.id, () => open(m), 'small ghost',
        { title: m.action, 'aria-label': m.id + ' · ' + m.title }))))))) : null;
  const held = o.n.held;
  const page = h('details', { class: 'fp-row', open: expanded, 'data-obj': o.id },
    h('summary', {},
      h('span', { class: 'fp-num' }, o.id), h('span', { class: 'fp-name' }, h('b', {}, o.title),
        h('small', {}, o.solo + '/' + jobs.length + ' solo  ·  ' + o.rechecked + ' rechecked  ·  ' + held + '/' + o.total + ' course points held')),
      o.due || o.review.length || o.next.finding ? h('span', { class: 'fp-due' }, o.due ? 'Recheck' : 'Review') : null),
    h('div', { class: 'fp-inside' },
      tag(o.reason),
      next.finding && !next.status.active && !next.status.due ?
        h('p',{class:'fp-finding'},next.finding.concern) :
        next.review[0] && h('p', {}, next.review[0].text),
      h('p', { class: 'fp-action' }, next.m.action),
      buttons(labels(next, true),
        desk.host.room && button('Guided and solo set', () => desk.exit('sets', {topic:o.id}), 'small ghost', {'data-set-topic':o.id}),
        next.finding && button('Read review  /  Round '+next.finding.id,
        ()=>desk.review(next.finding.id,next.finding.index),'small ghost',{'data-finding':next.m.id})),
      tips.length ? h('details', {}, h('summary', {}, 'Course review  ·  ' + tips.length + ' points'), h('ul', {}, tips)) : null,
      jobs.length > 1 && h('details', {}, h('summary', {}, 'All linked field missions  ·  ' + jobs.length), buttons(...jobs.map(j => labels(j)))),
      o.lessons.length && (desk.host.room || desk.host.lessons) ? h('details',{class:'fp-labs'},
        h('summary',{},'Console lessons  ·  '+o.lessons.filter(l=>l.done).length+' / '+o.lessons.length+' completed'),
        buttons(...o.lessons.map(l=>button(l.id+'  /  '+l.title+'  ·  '+(l.active?'Resume':l.done?'Replay':'Start'),
          ()=>district(l.id),'small ghost',{'data-lab':l.id}))),
        o.lessons.some(l=>l.done && !l.active) && h('div',{},
          h('p',{},'Try the final case alone. Repair a new site without help and identify the cause. Repeat after 24 hours for a recheck.'),
          buttons(...o.lessons.filter(l=>l.done && !l.active).map(l=>button(
            l.id+'  /  Final case  ·  '+(l.due?'Recheck due':l.rechecked?'Rechecked':l.solo?'Solved solo':'Try solo'),
            ()=>district(l.id,'transfer'),'small'+(l.due?'':' ghost'),{'data-repeat':l.id}))))) : null,
      h('details',{class:'fp-calls'},h('summary',{},'Dispatch calls  ·  '+o.calls.filter(c=>records[c.id].completed).length+' / '+o.calls.length+' closed'),
        h('p',{},'Use three instruments in each call. An instrument linked to this objective could be healthy. Decide from the readings.'),
        buttons(...o.calls.map(c=>button(c.id+'  /  '+c.title+'  ·  '+(records[c.id].active?'Resume':records[c.id].completed?'Report':'Take call'),
          ()=>{desk.fromPlan=o.id; desk.calls(c);},'small ghost',{'data-call':c.id})))),
      desk.host.course && h('details',{class:'fp-course'},
        h('summary',{},'Course practicals  ·  '+o.practicals.filter(t=>t.state==='held').length+' / '+o.practicals.length+' held'),
        h('p',{},'Do a separate practical with new numbers. Two unaided passes at least 20 hours apart count as held.'),
        buttons(...o.practicals.map(t=>button(t.title+'  /  '+check[t.state],()=>study('practical',{id:t.id}),
          'small ghost',{'data-practical':t.id})))),
      h('details', {}, h('summary', {}, 'Night incidents  ·  ' + missions.filter(t => t.done).length + ' / ' + missions.length + ' solved'),
        desk.host.room ? buttons(...missions.map(t=>button(t.id+'  /  '+t.title+'  ·  '+(t.done?'Solved':'Practice'),
          ()=>district(t.id),'small ghost',{'data-room':t.id}))) :
          h('ul', {}, missions.map(t => h('li', {}, t.id, '  ·  ', t.title, h('small', {}, t.done ? 'Solved' : 'On the night shift'))))),
      h('details', { class:'fp-night' }, h('summary', {}, 'Night challenge  ·  ' + (o.night.delayed ? 'Rechecked' :
        o.night.unguided ? 'Solved without hints' : 'Try without hints')),
        h('p', {}, 'Solve a new ticket involving ' + o.id + ' without hints. A hint-free success at least 24 hours after your first successful night repair on that objective counts as delayed practice.'),
        desk.host.room ? buttons(button('Draw a ticket for ' + o.id, () => desk.exit('ticket', {topic:o.id}),
          'small ghost', { 'data-night':o.id })) : h('p', {}, 'Open Night Shift challenge on the main title screen and select ' + o.id + ' under Practice focus.')),
      points('Field decisions and readings', o.applied,
        'These jobs use the topic in a choice or a measurement. Closing a job earns no course points.'),
      points('Background for separate study', o.context,
        'These topics give context to the listed jobs. Use the course to study and check them separately.'),
      desk.host.course && buttons(button('Read ' + o.id, () => study('manual'), 'small'),
        button('Practice questions', () => study('practice', { size: 12, news: true, start: true }), 'small ghost'))));
  return page;
}

export function trainingPlan(desk, status, requested, records) {
  const { domains, pages } = practicePlan(desk.store, status, Date.now(), desk.volatile.get(REVIEW_KEY));
  const target = pages.find(o => o.id === requested) || pages.find(o => o.next.status.active) ||
    pages.find(o => o.due) || pages.find(o => o.next.finding) || pages.find(o => o.review.length) || pages.find(o => !o.solo) || pages[0];
  const rail = h('nav', { class: 'fd-rail fp-domains', 'aria-label': 'Exam domains' });
  const box = h('div', { class: 'fd-list fp-list glass' });
  const choose = (d, first, scroll) => {
    [...rail.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.domain === d.id)));
    clear(box).append(h('div', { class: 'fd-led' }, tag('Domain ' + d.id + '  /  ' + d.weight + '% of exam content'),
      h('h3', {}, d.name)), ...d.pages.map(o => detailsFor(o, desk, o.id === first, records)));
    if (scroll && matchMedia('(max-width: 760px)').matches) box.scrollIntoView({ block: 'start' });
  };
  for (const d of domains) rail.append(button(d.name, () => choose(d, d.pages[0].id, true), '', { 'data-domain': d.id }));
  choose(domains.find(d => d.pages.includes(target)), target.id, false);
  return h('div', { class: 'fp-layout' },
    h('div', { class: 'fp-left' }, h('section', { class: 'slip holes canary' }, letterhead('field'),
      h('h2', {}, 'Practice plan'), h('p', {}, 'Choose an objective to find a field job, review a missed point or see which incident uses it. Some jobs serve several objectives.'),
      h('p', {}, 'Solo means no field coach. Rechecked means another solo repair a day later. Held means the course has recent correct answers on separate days. Each record stands on its own.'),
      buttons(reviewLink(desk)),
      h('details',{class:'fp-download'},h('summary',{},'Save a practice record'),
        h('p',{},'One row per objective. Some activities appear in several rows. The file omits notes, answers and commands. It stays on this device.'),
        buttons(button('Download CSV',()=>saveCSV('practice',practiceCSV(pages)),'small',{'data-download':'practice'})))),
    rail), box);
}
