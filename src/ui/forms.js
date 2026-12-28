// Printed forms. The rule of the interface: people speak on paper, machines speak in light. Anything a person wrote
// to another person (a work order, a report, a ticket, the field guide) is a numbered municipal form; what the
// machines say (consoles, maps, captures, controls) stays light on ink. See docs/IDENTITY.md.
import { h } from './dom.js';
import { markSvg, skylineSvg } from '../brand/mark.js';
import { PLACE } from '../brand/halden.js';
import { INKS, UI } from '../brand/inks.js';

/** Form numbers. One place, so a form keeps its number wherever it is shown. */
export const FORMS = {
  ticket: ['HMN-01', 'Trouble ticket'],
  closure: ['HMN-02', 'Ticket closure'],
  workOrder: ['HMN-04', 'Work order'],
  report: ['HMN-07', 'Incident report'],
  shift: ['HMN-09', 'Shift report'],
  archive: ['HMN-10', 'Incident archive'],
  request: ['HMN-11', 'Shift request'],
  practice: ['HMN-12', 'Record of practice'],
  guide: ['HMN-15', 'Field guide'],
  scope: ['HMN-16', 'Statement of scope'],
  placement: ['HMN-17', 'Placement check'],
  qualification: ['HMN-20', 'Record of qualification'],
  manual: ['HMN-21', 'Field manual'],
  drill: ['HMN-22', 'Practice sheet'],
  practical: ['HMN-23', 'Practical examination'],
  words: ['HMN-24', 'Word list'],
  paper: ['HMN-25', 'Mock exam'],
  result: ['HMN-26', 'Examination report'],
  field: ['HMN-27', 'Field order'],
  fieldDone: ['HMN-28', 'Service receipt'],
  subnet: ['HMN-29', 'Address sheet'],
  engineer: ['HMN-30', 'Repair walkthrough'],
};
export const formName = key => `Form ${FORMS[key][0]} · ${FORMS[key][1]}`;

/** The mark on paper: ring in type ink, strokes in rust. */
export const paperMark = (size, closed = 0) => h('span', { class: 'mk', html: markSvg({ size, closed, heavy: true, ring: UI.type, stroke: UI.rust }) });
/** The mark on ink. */
export const lightMark = (size, closed = 0) => h('span', { class: 'mk', html: markSvg({ size, closed, ring: INKS.paper, stroke: INKS.sodium }) });
export const skyline = states => h('div', { class: 'sky', html: skylineSvg(states) });

/** Label/value pairs: the label is printed, the value is typed in by a machine. */
export const fields = list => h('dl', { class: 'fields' }, list.filter(Boolean).map(([k, v, cls]) => h('div', { class: cls || '' }, h('dt', {}, k), h('dd', {}, v))));

export const stamp = (text, sub, bad) => h('div', { class: `stamp ${bad ? 'bad' : ''}` }, text, h('small', {}, sub));

/**
 * One printed form: { form: key of FORMS, tone: '' | 'canary' | 'pink', eyebrow, title, info: field pairs,
 * side: element at the right of the head, stamp, width, compact: condense navigation on phones }, then the body and the buttons.
 */
export function sheet({ form, tone = '', eyebrow, title, info, side, stamp: st, width, compact = false }, body, foot) {
  return h('div', { class: `card sheet holes ${tone}${compact ? ' compact' : ''}`, style: width ? { width: `min(${width}px,96vw)` } : null },
    h('div', { class: 'hd' },
      h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(18, st ? 1 : 0), PLACE.org), h('span', {}, formName(form))),
      st || null,
      eyebrow ? h('div', { class: 'eyebrow' }, eyebrow) : null, h('h2', {}, title),
      info || side ? h('div', { class: 'fr' }, info ? fields(info) : null, side || null) : null),
    h('div', { class: 'bd' }, body),
    foot ? h('div', { class: 'ft' }, foot) : null);
}
