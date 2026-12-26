import { clear, h } from './dom.js';
import { notesFor } from '../field/notes.js';

function subnetRuler() {
  // Deliberately disconnected from any site. Show how moving the prefix
  // boundary changes block size and network membership in one /24.
  const output = h('div', { class: 'fd-math', role: 'status' });
  const bits = h('select', { 'aria-label': 'Practice prefix', onchange: draw },
    [24, 25, 26, 27, 28, 29, 30].map(n => h('option', { value: n, selected: n === 26 }, '/' + n)));
  const address = h('input', { 'aria-label': 'Practice address last octet', type: 'range', min: 0, max: 255, step: 1, value: 69, oninput: draw });
  function draw() {
    const last = +address.value, hosts = 32 - +bits.value;
    const size = 2 ** hosts, low = Math.floor(last / size) * size, high = low + size - 1;
    const kind = last === low ? 'Network' : last === high ? 'Broadcast' : 'Host';
    clear(output).append(
      h('b', {}, '192.0.2.' + last + '/' + bits.value + '  ·  ' + kind),
      h('div', { class: 'fd-octet', 'aria-label': 'Last octet in binary' },
        last.toString(2).padStart(8, '0').split('').map((digit, i) => h('b', { class: i < 8 - hosts ? 'network' : 'host' }, digit))),
      h('div', {}, 8 - hosts, ' network bits  /  ', hosts, ' host bits in this octet'),
      h('p', {}, '2', h('sup', {}, hosts), ' = ', size, ' addresses. Network .', low, ' to broadcast .', high, '. ',
        size - 2, ' usable, from .', low + 1, ' to .', high - 1, '.'));
  }
  draw();
  return h('section', { class: 'fd-ruler', 'aria-label': 'IPv4 practice' },
    h('b', {}, 'Try a prefix'), h('p', {}, 'Slide the last octet across a boundary. The first 24 bits stay fixed.'),
    h('div', {}, bits, address), output);
}

export function fieldNotes(spec) {
  const { text, terms } = notesFor(spec.id);
  return h('details', { class: 'fd-notes' },
    h('summary', {}, 'How to read this  ·  ' + terms.map(w => w.a).join(' / ')),
    h('p', {}, text),
    ['F02', 'F03', 'F06', 'F08'].includes(spec.id) && subnetRuler(),
    h('dl', { class: 'fd-facts' }, terms.map(w => h('div', {}, h('dt', {}, w.a),
      h('dd', {}, h('b', {}, w.t), h('br'), w.m)))));
}
