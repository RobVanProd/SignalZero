// A choice field. Browsers cut a long choice off inside the closed field, so what was chosen would not be readable any
// more; where that happens the text stands in full below the field.
import { h } from '../dom.js';

let pen = null;
const EXTRA = 22; // the browser's own arrow

/** @returns {HTMLElement[]} the field and the line below it */
export function choice({ list, value, label, empty = 'choose', disabled = false, change }) {
  const full = h('span', { class: 'x-full', 'aria-hidden': 'true', hidden: true });
  const sel = h('select', { class: 'x-sel', 'aria-label': label, disabled, onchange: e => { look(); change(e.target.value); } },
    h('option', { value: '' }, empty), list.map(o => h('option', { value: o, selected: o === value }, o)));
  function look() {
    const text = sel.value;
    const cs = getComputedStyle(sel);
    pen ||= document.createElement('canvas').getContext('2d');
    pen.font = cs.font;
    full.hidden = !text || !sel.clientWidth || pen.measureText(text).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + EXTRA <= sel.clientWidth;
    full.textContent = full.hidden ? '' : text;
  }
  new ResizeObserver(look).observe(sel);
  return [sel, full];
}

/** Roughly how wide a choice is drawn, in pixels: capitals and digits take more room than small letters. */
const wide = s => [...String(s)].reduce((n, c) => n + (/[A-Z0-9%@]/.test(c) ? 8 : /[iljtfr.,:;()' ]/.test(c) ? 4.4 : 6.7), 0);

/**
 * How wide the columns of a table with fields should be: enough for the longest choice, and if that is too much for
 * the page, each its share. `cols` is the number of columns, `rows` the rows with their fields. Per column a CSS width or null.
 */
export function columnWidths(cols, rows) {
  const need = cols.map((_, i) => Math.max(0, ...rows.map(r => (r[i]?.pick ? 40 + Math.max(...r[i].pick.map(wide)) : r[i]?.key ? 112 : 0))));
  const sum = need.reduce((a, b) => a + b, 0);
  const words = need.filter(n => !n).length;
  const room = 100 - Math.min(52, 25 * words);
  return need.map(n => (n ? `min(${Math.round(n)}px, ${((n / sum) * room).toFixed(1)}cqw)` : null));
}
