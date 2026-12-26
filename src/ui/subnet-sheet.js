import { h, clear, overlay } from './dom.js';
import { sheet } from './forms.js';
import { fmtMask, networkOf, prefixToMask } from '../engine/ipv4.js';
import { SUBNET_LABEL, SUBNET_FIELDS, allocation, networkRow, readOctet } from '../content/subnet-plans.js';

const keys = ['lan','far'];
const bitValues = [128,64,32,16,8,4,2,1];
const pct = n => n / 256 * 100 + '%';

function preview(row) {
  const start = readOctet(row.start), len = readOctet(row.len);
  if (start === null || len < 24 || len > 30) return null;
  const net = networkOf(start, len);
  const size = 2 ** (32 - len);
  return { net, len, size, end: net + size - 1, start };
}

function ruler(drafts, offset) {
  const rows = Object.entries(drafts).map(([key,row]) => [key,preview(row)]);
  return h('section', { class: 'bn-ruler' },
    h('div', { class: 'bn-scale', 'aria-hidden': 'true' }, ...[0,64,128,192,255].map(n => h('span', {}, '.' + n))),
    rows.map(([key,block]) => h('div', { class: 'bn-band ' + key },
      h('div', { class: 'bn-track', 'aria-hidden': 'true' },
        offset > 0 && h('i', { style: { width: pct(offset) } }),
        block && h('b', { style: { left: pct(block.net), width: pct(block.size) } })),
      h('span', {}, SUBNET_LABEL[key], block ? '  /  .' + block.net + ' – .' + block.end : '  /  enter network and prefix'))));
}

function calculator(key, row) {
  const b = preview(row);
  if (!b) return h('p', {}, 'Enter a final network octet and a prefix from 24 to 30 to try a block.');
  const { net, start, len, size, end } = b;
  const mask = prefixToMask(len);
  return h('section', { class: 'bn-binary', 'aria-live': 'polite' },
    h('strong', {}, SUBNET_LABEL[key] + '  /  ' + fmtMask(len)),
    h('div', { class: 'bn-bits' }, bitValues.map(value =>
      h('b', { class: mask & value ? 'set' : '' }, h('small', {}, value), mask & value ? '1' : '0'))),
    h('p', {}, 'Last mask octet  ·  ' + (bitValues.filter(v => mask & v).join(' + ') || '0') + ' = ' + (mask & 255) + '.'),
    h('p', {}, '32 − ' + len + ' = ' + (32 - len) + ' host bits. ' + size + ' addresses, ' + (size - 2) + ' usable.'),
    h('p', {}, 'Network .' + net + '  ·  Hosts .' + (net + 1) + ' – .' + (end - 1) + '  ·  Broadcast .' + end),
    start !== net && h('p', { class: 'bad' }, 'Clearing the host bits of .' + start + ' gives .' + net + '. A network must start there.'));
}

export function addressPlan(run) {
  const count = run.eng.s.approvedBlocks || 0;
  return count ? h('details', { class: 'bn-plan', open: run.step?.support !== 'guided' },
    h('summary', {}, 'Approved addresses  /  ' + run.v.name),
    h('dl', {}, keys.slice(0,count).map(key => [h('dt', {}, SUBNET_LABEL[key]), h('dd', {}, allocation(run.v,key))]))) : null;
}

export function addressSheet(run, saved) {
  let ov;
  const { v, step, eng } = run;
  const fields = {}, approved = eng.s.approvedBlocks || 0, guided = step.support === 'guided';
  const drafts = run.flags.worksheet ||= {};
  const page = h('div', { class: 'bn-worksheet' });
  const visual = h('div');
  const error = h('p', { class: 'bn-sheet-error', role: 'alert' });
  const draw = () => {
    if (!guided) return;
    const active = keys[step.allocation - 1];
    clear(visual).append(ruler(drafts, v.offset), calculator(active,drafts[active]));
  };
  const close = () => ov.remove();
  const submit = () => {
    const result = run.submitAllocation(drafts);
    if (result.ok) {
      close();
      saved();
      return;
    }
    error.textContent = result.reason;
    const target = fields[result.key]?.[result.field];
    if (target) {
      target.setAttribute('aria-invalid', 'true');
      target.focus();
      target.select();
    }
  };
  page.append(h('p', {}, 'Start at .' + v.offset + '. Use the smallest blocks, desks first, with no gap.'),
    h('p', { class: 'small' }, 'Enter the final octet of ' + v.parent + '.x and a prefix length from 24 to 30.'));
  for (const [i,key] of keys.slice(0,step.allocation).entries()) {
    const name = SUBNET_LABEL[key], fixed = approved > i;
    const values = drafts[key] ||= fixed ? networkRow(v,key) : guided ? { start: key === 'lan' ? '0' : '64', len: key === 'lan' ? '27' : '28' } : {};
    if (fixed) {
      page.append(h('div', { class: 'bn-approved' }, name + ' approved  /  ' + v[key].net + '/' + v[key].len + '  ·  Broadcast .' + v[key].end));
      continue;
    }
    fields[key] = {};
    page.append(h('fieldset', {},
      h('legend', {}, name + '  /  ' + v[key].count + ' devices + 1 gateway'),
      h('div', { class: 'bn-block' }, Object.entries(SUBNET_FIELDS).map(([k,title]) => {
        const field = h('input', { inputmode: 'numeric', autocomplete: 'off', maxlength: 3, 'aria-label': name + ' ' + title,
          value: values[k] ?? '', 'data-block': key + '-' + k,
          oninput: () => {
            field.removeAttribute('aria-invalid');
            values[k] = field.value;
            error.textContent = '';
            draw();
          },
          onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } },
        });
        fields[key][k] = field;
        return h('label', {}, title,field);
      }))));
  }
  draw();
  page.append(visual);
  const form = sheet({ form: 'subnet', title: v.name + '  /  ' + v.parent + '.0/24', width: 620 },
    page, [error,h('button', { class: 'btn ghost', onclick: close }, 'Back'),
      h('button', { class: 'btn primary', onclick: submit }, 'Check plan')]);
  form.classList.add('bn-sheet');
  ov = overlay(form,{ onClose: close });
  return ov;
}
