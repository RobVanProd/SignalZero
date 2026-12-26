import { h, clear, addChildren } from './dom.js';
import { linePractice, nextLine } from '../content/line-practice.js';

const modes = [['all','All lines'], ['one','One at a time'], ['recall','From memory']];

// A command guide never sends a command. Its position is disposable, and
// the learner can always browse past a line or type a different solution.
export class LinePractice {
  constructor(screen, step) {
    this.screen = screen;
    this.run = screen.run;
    this.commands = step.commands;
    this.el = h('div', { class:'bn-cmds' });
    this.list = h('div', { class:'lp-lines' });
    this.index = nextLine(this.run.flags,this.commands);
    this.seen = this.tried.length;
    if (screen.app.courseOn) {
      this.select = h('select', { 'aria-label':'Command guide',
        onchange:()=> {
          this.run.st.commandView = this.select.value;
          this.show(nextLine(this.run.flags,this.commands));
          screen.remember();
        } }, modes.map(([value,label])=>h('option',{value,selected:this.run.st.commandView===value},label)));
      const first = !this.run.st.completed.some(id=>screen.lesson.steps.find(s=>s.id===id)?.commands?.length);
      this.el.append(h('label',{class:'lp-style'},'Command guide',this.select));
      if (first) {
        this.hint = h('p',{class:'small'});
        this.el.append(this.hint);
      }
    }
    this.el.append(this.list);
    this.render();
  }
  get tried() { return this.run.flags.tried || []; }
  get single() { return !!this.select && this.select.value!=='all'; }
  show(index) {
    this.index=index;
    this.revealed=false;
    this.render();
    this.screen.updateGuideLink();
  }
  update() {
    if (this.seen===this.tried.length) return;
    this.seen=this.tried.length;
    if (this.single) {
      if (this.tried.includes(this.index)) this.show(nextLine(this.run.flags,this.commands));
    } else {
      this.list.querySelectorAll('.bn-cmd').forEach((el,i)=>el.classList.toggle('tried',this.tried.includes(i)));
    }
  }
  row(cmd,i) {
    return h('div', { class:'bn-cmd' + (this.tried.includes(i)?' tried':'') },
      h('button', { type:'button', class:'chip go', title:'Put this in ' + cmd.dev + '’s console',
        onclick:()=>this.screen.fill(cmd.dev,cmd.text) }, h('span',{class:'muted'},cmd.dev+'  '),cmd.text),
      cmd.words.length>0 && h('table',{class:'bn-words'},h('tbody',{},cmd.words.map(([word,meaning])=>
        h('tr',{},h('td',{class:'mono'},word),h('td',{},meaning))))));
  }
  render() {
    const list = clear(this.list), n = this.commands.length;
    if (this.hint) this.hint.textContent = (this.select.value === 'recall' ?
      'Read the clues, open the console and try typing the command. Show line reveals it.' :
      'Choose a line to fill the console. Press Run or Enter to send it.') +
      (this.screen.app.settings.trainerNotes !== false ? ' Select the underlined prompt for help.' : '');
    if (!this.single) {
      list.append(...this.commands.map((cmd,i)=>this.row(cmd,i)));
      return;
    }
    const i = this.index, cmd=this.commands[i], { kind,clues,values }=linePractice(cmd);
    const covered = this.select.value==='recall' && !this.revealed;
    const browse = (label,j) => h('button',{type:'button',class:'btn small ghost',disabled:j<0||j>=n,
      onclick:()=>{this.show(j);this.focus();}},label);
    addChildren(list,
      h('div',{class:'lp-heading',tabindex:-1,'aria-live':'polite'},'Line '+(i+1)+' / '+n+'  ·  '+cmd.dev,
        h('b',{},kind, this.tried.includes(i)?' · Tried':'')),
      covered ? h('div',{class:'lp-recall'},
        h('ul',{},clues.map(t=>h('li',{},t))),
        values.length>0 && h('samp',{},values.join('  ·  ')),
        h('div',{class:'lp-actions'},
          h('button',{class:'btn small',type:'button',onclick:()=>{
            if (this.screen.dev!==cmd.dev) this.screen.fill(cmd.dev,'');
            else {
              this.screen.setTab('console');
              if (!this.screen.app.touch) this.screen.input.focus();
            }
          }},'Type on '+cmd.dev),
          h('button',{class:'btn small ghost',type:'button',onclick:()=>{
            this.revealed=true;
            this.render();
            this.list.querySelector('.chip').focus();
          }},'Show line'))) : this.row(cmd,i),
      n>1 && h('div',{class:'lp-actions'},browse('← Previous',i-1),browse('Next line →',i+1)),
      h('p',{class:'small'}, this.tried.length===n ? 'All examples tried. Check the goal and the live results.' :
        'The guide follows the example. Use Next line if you used a different command.'));
  }
  focus() {
    const heading=this.list.querySelector('.lp-heading');
    if (!heading) return;
    heading.focus({preventScroll:true});
    this.el.scrollIntoView({block:'nearest'});
  }
}
