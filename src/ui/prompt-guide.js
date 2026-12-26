import { h, overlay } from './dom.js';
import { promptMap } from '../content/prompt-map.js';
import { prompt } from '../cli/index.js';

// A link on the current prompt, with a more conspicuous cue after a syntax
// error. Neither changes the input, the transcript nor the CLI session.
export class PromptGuide {
  constructor() {
    this.label = h('span', { class:'pr' });
    this.open = h('button', { type:'button', class:'pg-open', onclick:()=>this.show() });
    this.issue = h('button', { type:'button', class:'pg-issue', hidden:true, onclick:()=>this.show() });
  }
  refresh(eng, session, lines, allowed) {
    const map = this.map = allowed && promptMap(eng,session,lines);
    this.issue.hidden = !map?.issue;
    if (!map) {
      this.label.textContent = prompt(eng, session);
      return;
    }
    if (this.label.firstChild !== this.open) this.label.replaceChildren(this.open);
    this.open.textContent = map.label;
    this.open.title = 'Explain this prompt · ' + map.current;
    this.open.setAttribute('aria-label', 'Explain this prompt · ' + map.label + ' · ' + map.current);
    if (map.issue) this.issue.textContent = map.issue[0] + '  /  See why →';
  }
  show() {
    const m = this.map;
    if (this.ov || !m) return;
    const box = h('div', { class:'card glass pg-window' },
      h('div', { class:'hd' },
        h('div', { class:'eyebrow' }, m.os, '  /  ', m.remote ? 'Remote device  /  ' : 'Local console  /  ', m.id),
        h('h2', {}, 'Read the prompt')),
      h('div', { class:'bd' },
        h('div', { class:'pg-location' }, h('samp',{},m.label), h('b',{},m.current)),
        m.remote && h('p',{},'You are working in a remote session. Commands affect the remote device.'),
        m.issue && h('section',{class:'pg-stop'},h('b',{},m.issue[0]),h('p',{},m.issue[1])),
        h('h3',{},m.os==='IOS'?'Move between modes':'Read the network from here'),
        h('ol',{},m.rows.map(row=>h('li',{'aria-current':row.here?'step':null},
          h('samp',{},row.mark),h('div',{},h('b',{},row.name),h('p',{},row.note))))),
        h('p',{class:'pg-foot'},m.footer)),
      h('div', { class:'ft' }, h('button', { class:'btn primary small', type:'button', onclick:()=>this.close() }, 'Back to console')));
    this.ov = overlay(box, { cls:'pg-ov', onClose:()=>this.close() });
  }
  close() {
    this.ov?.remove();
    this.ov = null;
  }
}
