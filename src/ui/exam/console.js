// Consoles inside a practical: the same shells as in the game, on a network of their own.
import { h, clear, outLine, cmdLine, Transcript } from '../dom.js';
import { createSession, execute, complete, saveFile, prompt as promptOf } from '../../cli/index.js';
import { openEditor } from '../editor.js';

const OS = { ios: 'IOS', windows: 'Windows', linux: 'Linux' };

export class ConsolePane {
  /** devs: device ids; onRun(dev, line, result) after every command */
  constructor(eng, devs, { host, onRun = () => {} }) {
    Object.assign(this, { eng, devs, host, onRun, dev: devs[0] });
    this.state = Object.fromEntries(devs.map(d => [d, { lines: [{ t: 'note', sim: true, text: `${d}: ${OS[eng.s.devices[d].os]}. ${eng.s.devices[d].os === 'ios' ? 'Start with "enable"; "?" lists what can come next, Tab completes.' : 'Type "help" for the commands this console knows.'}` }], hist: [], sess: createSession(eng, d) }]));
    this.el = h('div', { class: 'x-con' });
    this.render();
  }

  /** Has anything been typed on any of them? */
  get used() { return Object.values(this.state).some(c => c.hist.length > 0); }

  /** Another device gets a new console; the same one only gets what is new. */
  render(focus) {
    const c = this.state[this.dev];
    if (this.shown !== this.dev) this.build(c);
    this.log.show(c.lines);
    this.promptEl.textContent = promptOf(this.eng, c.sess);
    this.input.value = '';
    this.hist = c.hist.length;
    if (focus && !this.host.touch) this.input.focus({ preventScroll: true });
  }

  build(c) {
    this.shown = this.dev;
    this.log = new Transcript(`os-${this.eng.s.devices[this.dev].os}`, l => (l.t === 'cmd' ? cmdLine(l) : l.t === 'note' ? h('span', { class: `note ${l.sim ? 'sim' : ''}` }, l.text) : outLine(l.text)), 300);
    this.log.el.tabIndex = 0;
    this.log.show(c.lines); // before it is on the page: what was printed earlier is not announced again
    this.promptEl = h('span', { class: 'pr' });
    this.input = h('input', { spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', 'aria-label': `Command on ${this.dev}`, placeholder: 'type a command', onkeydown: e => this.key(e) });
    clear(this.el).append(
      h('div', { class: 'bn-devtabs', role: 'group', 'aria-label': 'Consoles' }, this.devs.map(id => h('button', { class: `bn-devtab ${id === this.dev ? 'on' : ''}`, type: 'button', 'aria-pressed': String(id === this.dev), onclick: () => { this.dev = id; this.render(true); } }, id, h('small', {}, ` ${OS[this.eng.s.devices[id].os]}`)))),
      this.log.el,
      h('form', { class: 'cmdline', onsubmit: e => { e.preventDefault(); this.submit(this.input.value); } }, this.promptEl, this.input, h('button', { class: 'btn small', type: 'submit' }, 'RUN ↵')));
  }

  submit(line) {
    const c = this.state[this.dev];
    c.lines.push({ t: 'cmd', prompt: promptOf(this.eng, c.sess), text: line });
    if (line.trim()) c.hist.push(line);
    let r;
    try { r = execute(this.eng, c.sess, line); } catch (e) { console.error(e); r = { lines: [`% internal simulator error: ${e.message}`] }; }
    if (r.clear) c.lines = [];
    for (const l of r.lines || []) c.lines.push(typeof l === 'string' ? { t: 'out', text: l } : { t: 'note', text: l.text, sim: true });
    this.render(true);
    if (r.keep) this.input.value = r.keep;
    if (r.editor) openEditor({ saveFile: (dev, path, text) => { saveFile(this.eng, dev, path, text); this.onRun(dev, 'edit', r); }, focusTerminal: () => this.input.focus() }, r.editor, () => this.render(true));
    this.onRun(this.dev, line, r);
  }

  key(e) {
    const c = this.state[this.dev];
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); this.hist = Math.max(0, Math.min(c.hist.length, this.hist + (e.key === 'ArrowUp' ? -1 : 1))); this.input.value = c.hist[this.hist] ?? ''; return; }
    if (e.key === 'Tab' && !e.shiftKey && this.input.value) { e.preventDefault(); const done = complete(this.eng, c.sess, this.input.value); if (done) this.input.value = done; return; }
    if (e.key === '?' && c.sess.os === 'ios') { e.preventDefault(); this.submit(`${this.input.value}?`); return; }
    if (e.key === 'z' && e.ctrlKey && c.sess.os === 'ios') { e.preventDefault(); this.submit('end'); return; }
    if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); c.lines = []; this.render(true); }
  }
}
