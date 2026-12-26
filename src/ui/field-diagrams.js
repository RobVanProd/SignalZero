// Field drawings. Keep every measured value available in text. The direction
// of traffic, failed paths and device placement also have explicit labels.
import { h, clear } from './dom.js';

export function rackElevation(d) {
  return h('figure', { class: 'fd-rack' },
    h('figcaption', {}, 'Rack elevation · 14U'),
    ...d.rows.map(([u, free, shelf]) => h('div', { class: shelf ? (free ? 'placed' : 'collision') : free ? 'empty' : '' },
      h('b', {}, 'U' + u), h('span', {}, shelf ? (free ? 'Proposed shelf' : 'Conflict · occupied') : free ? 'Available' : 'In service'),
      h('i', { 'aria-hidden': 'true' }), h('i', { 'aria-hidden': 'true' }))));
}

// Read-only transcripts from the bench. Selecting a source inspects an
// existing observation. It sends no commands and earns no credit.
export function recordsPanel(d) {
  const output = h('pre', { 'aria-live': 'polite' });
  const help = h('p', { class: 'fd-sub' });
  const error = h('div', { role: 'status', class: 'fd-kit-msg' });
  const choose = i => {
    views.forEach((view, n) => view.setAttribute('aria-pressed', String(i === n)));
    output.textContent = d.pages[i][1];
    if (d.commands) help.textContent = d.commands[i][1];
    error.textContent = '';
  };
  const views = d.pages.map(([name],i) => h('button', { class: 'btn small', type: 'button', onclick: () => choose(i) }, name));
  choose(0);
  // This is a local selector for a fixed collection of readings. No input
  // is passed to the device consoles, the system shell or the network.
  let kit;
  if (d.commands) {
    const normalize = s => s.toLowerCase().trim().replace(/\s+/g, ' ');
    const input = h('input', { type: 'text', 'aria-label': 'Test kit command', placeholder: 'Command or tool name',
      autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const run = e => {
      e.preventDefault();
      const i = d.commands.findIndex(([cmd]) => normalize(cmd) === normalize(input.value));
      if (i < 0) {
        error.textContent = 'No matching reading. Select a tool above or use a line from the command list.';
        input.select();
        return;
      }
      choose(i);
      input.value = '';
    };
    kit = h('form', { class: 'fd-kit', onsubmit: run },
      h('div', { class: 'fd-kit-line' }, input, h('button', { type: 'submit', class: 'btn small' }, 'Read')),
      error, h('details', {}, h('summary', {}, 'Command list'),
        h('p', {}, 'Type a listed command or choose a reading above. This kit works only with the simulated equipment on this order.'),
        d.commands.map(([cmd]) => h('samp', {}, cmd))));
  }
  return h('div', { class: 'fd-records' }, h('div', { class: 'fd-tag' }, d.title || 'Bench observations'),
    h('div', { class: 'fd-buttons' }, views), kit, output, d.commands && help);
}

function draw(kind, attrs, text) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', kind);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text != null) el.textContent = text;
  return el;
}

function device(type) {
  const g = draw('svg', { viewBox: '0 0 52 40', width: 52, height: 40, 'aria-hidden': 'true', fill: 'none',
    stroke: 'currentColor', 'stroke-linejoin': 'round', 'stroke-width': 1.8 });
  if (type === 'pc') {
    g.append(draw('path', { d: 'M7 4h38v24H7z M26 28v7 M16 35h20 M8 23h36 M13 12l3 3-3 3 M19 18h6' }));
  } else if (type === 'server') {
    for (const y of [5, 16, 27]) {
      g.append(draw('rect', { x: 7, y, width: 38, height: 9, rx: 1 }),
        draw('path', { d: 'M11 ' + (y + 4.5) + 'h3m3 0h3m7 0h14' }));
    }
  } else {
    g.append(draw('path', { d: 'M6 11a20 7 0 0 1 40 0v17a20 7 0 0 1-40 0z M6 11a20 7 0 0 0 40 0 M14 11h24 M33 8l5 3-5 3 M19 8l-5 3 5 3 M14 24v4m5-3v4m5-3v4m7-2h7' }));
  }
  return g;
}

export function packetWalk(d) {
  const track = h('div', { class: 'fd-track', 'aria-label': 'Packet path' });
  const readout = h('div', { class: 'fd-headers', 'aria-live': 'polite' });
  const firstStop = d.rows.findIndex(r => !r.present);
  const last = (firstStop === -1 ? d.rows.length : firstStop) - 1;
  const complete = firstStop < 0;
  let index = 0;
  const step = (label, advance) => h('button', { class: 'btn small', type: 'button', onclick: () => show(index + advance) }, label);
  const prev = step('← Back', -1), next = step('Next hop →', 1);
  const position = h('b', {});
  for (const [i, r] of d.rows.entries()) {
    track.append(h('button', { type: 'button', disabled: !r.present, onclick: () => show(i),
      'aria-label': 'Outgoing frame at ' + r.name }, device(!i ? 'pc' : 'router'), h('span', {}, i ? 'R' + i : 'Desk')));
  }
  track.append(h('div', { class: complete ? 'arrived' : 'absent' }, device('server'), h('span', {}, complete ? 'Server' : 'No data')));
  function show(n) {
    index = Math.max(0, Math.min(last, n));
    const r = d.rows[index];
    [...track.querySelectorAll('button')].forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i === index));
      b.classList.toggle('walked', i < index);
    });
    prev.disabled = index === 0;
    next.disabled = index === last;
    position.textContent = r.name + '  /  ' + (index + 1) + ' of ' + (last + 1);
    const ends = (a, b) => h('div', { class: 'fd-ends' }, h('span', {}, a), h('b', { 'aria-label': 'to' }, '→'), h('span', {}, b));
    clear(readout).append(h('div', { class: 'fd-tag' }, 'Ethernet frame  /  ' + r.name), ends(r.src, r.dst),
      h('div', { class: 'fd-ip' }, h('div', { class: 'fd-tag' }, 'IP packet', h('b', {}, 'TTL ' + r.ttl)), ends(d.from, d.to)),
      h('p', {}, index === last ? complete ? 'Last wire. The server receives this frame.' : 'No frame continues. Check the service readings.' :
        index === 0 ? 'First wire. Find the local router’s hardware address.' : 'New frame. Same IP addresses. The router reduced the TTL by one.'));
  }
  show(0);
  return h('div', { class: 'fd-walk' }, track, readout, h('div', { class: 'fd-buttons' }, prev, position, next));
}

// Show the planned and surviving network from the same set of edges.
// A crossed path has failed. An absent path was never provisioned.
export function linkPlan(d) {
  const board = draw('svg', { viewBox: '0 0 430 224', 'aria-hidden': 'true' });
  const legend = h('div', { class: 'fd-linkinfo', role: 'status' });
  const tabs = h('div', { class: 'fd-buttons', role: 'group', 'aria-label': 'Outage simulation' });
  const layout = d.nodes.map(([name,x,y]) => ({ name, x: x * 4.3, y: y * 2.24 }));
  const states = d.views.map(v => h('button', { class: 'btn small', type: 'button', onclick: () => show(v) }, v.name));
  tabs.append(...states);
  function show(view) {
    states.forEach((b, i) => b.setAttribute('aria-pressed', String(view === d.views[i])));
    clear(board);
    const names = [], cut = [];
    for (const [a,b,up,broken] of view.links) {
      if (!up) continue;
      const l = layout[a], r = layout[b];
      const x = .64 * l.x + .36 * r.x, y = .64 * l.y + .36 * r.y;
      (broken ? cut : names).push(l.name + '–' + r.name);
      const path = draw('line', { x1: l.x, x2: r.x, y1: l.y, y2: r.y,
        class: broken ? 'cut' : 'live', 'stroke-width': 3 });
      board.append(path);
      if (broken) board.append(draw('path', { class: 'cut', d: 'M' + (x-5) + ' ' + (y-5) + 'l10 10m0 -10l-10 10',
        'stroke-width': 3, fill: 'none' }));
    }
    layout.forEach(({x,y,name}, i) => {
      const lost = view.lost === i, isolated = !view.links.some(([a,b,up,broken]) => up && !broken && [a,b].includes(i));
      const g = draw('g', { transform: 'translate(' + x + ' ' + y + ')', class: lost || isolated ? 'absent' : '' });
      g.append(draw('rect', { x: -47, y: -21, width: 94, height: 42, 'stroke-width': 1.8 }),
        draw('text', { y: 5, 'text-anchor': 'middle' }, lost ? '× ' + name : name));
      board.append(g);
    });
    clear(legend).append(h('div', {}, h('b', {}, 'Live  /  '), names.join(', ') || 'None'));
    if (cut.length) legend.append(h('div', { class: 'lost' }, h('b', {}, 'Cut  /  '), cut.join(', ')));
  }
  show(d.views[0]);
  return h('div', { class: 'fd-network' }, tabs, board, legend);
}
