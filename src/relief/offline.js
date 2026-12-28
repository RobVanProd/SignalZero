// The same modules run in Node tests and as a self-contained browser game. Only functions in reliefProgram enter the offline copy.
import { fieldTools, siteLab } from './field.js';
import { patchbay } from './sites/patchbay.js';
import { concourse } from './sites/concourse.js';
import { riser } from './sites/riser.js';
import { v6ward } from './sites/v6ward.js';
import { radio } from './sites/radio.js';
import { fabric } from './sites/fabric.js';
import { quay } from './sites/quay.js';
import { remote } from './sites/remote.js';
import { dispatch } from './sites/dispatch.js';
import { recovery } from './sites/recovery.js';
import { junction } from './sites/junction.js';
import { paging } from './sites/paging.js';
import { airfield } from './sites/airfield.js';
import { crossing } from './sites/crossing.js';
import { plant } from './sites/plant.js';
import { hosting } from './sites/hosting.js';
import { rollout } from './sites/rollout.js';
import { observer } from './sites/observer.js';
import { clockroom } from './sites/clockroom.js';
import { registry } from './sites/registry.js';
import { foundry } from './sites/foundry.js';
import { witness } from './sites/witness.js';
import { continuity } from './sites/continuity.js';
import { opening } from './sites/opening.js';
import { district, reliefEngine } from './engine.js';
import { reliefProgress, reliefController } from './progress.js';
import { reliefMarkup, reliefFormat, reliefSketch, reliefHands, reliefTools, reliefSkyline } from './drawings.js';
import { reliefExamples } from './pocket.js';
import { reliefPocket, reliefTicket, reliefEvidenced, reliefRead, reliefChange, reliefBench, reliefDelta, reliefSign, reliefReport, reliefBoard, reliefView } from './views.js';
import { reliefStyles } from './styles.js';
import { UI } from '../brand/inks.js';
import { PLACE } from '../brand/halden.js';

export function reliefMount(root,joined=false) {
  const engine=reliefEngine(), key='signalzero.relief.v1';
  const book=joined?window.frameElement?.szReliefBook:null;
  const link=joined?window.frameElement?.szReliefReturn:null;
  const el=root.querySelector('[data-work]'),status=root.querySelector('[data-save]');
  const warn=str=>{status.textContent=str;};
  const cant='Progress is kept in this window only. Choose Progress files → Save progress before closing or reloading.';
  const read=()=>JSON.parse((book?book.read():window.localStorage.getItem(key))||'null');
  const local=()=>{
    try {
      const value=read();
      if(book?.temporary)warn(cant);
      return value;
    }
    catch{warn(cant);return null;}
  };
  const saved=local();
  let latest=JSON.stringify(saved);
  let controller=reliefController(engine,saved);
  const invalid=new Map();
  const state=()=>controller.state();
  function save(){
    const serialized=JSON.stringify(controller.snapshot());
    if(latest===serialized)return;
    try{
      // A stale tab must never silently replace work saved on another shift.
      if(latest!==null&&JSON.stringify(read())!==latest){
        warn('Progress changed in another window. Save a progress file here or return to the newer copy.');return;
      }
      if(book)book.write(serialized);
      else window.localStorage.setItem(key,serialized);
      latest=serialized;warn(book?.temporary?cant:'');
    }catch{warn(cant);}
  }
  const edited=save;
  function render(move='',keep=false){
    const cur=state(),v=cur.v;
    const folded=new Map();
    if(keep)for(const d of el.querySelectorAll('details[data-fold]'))folded.set(d.dataset.fold,d.open);
    const returnTo=link?.order===cur.e.code(cur.m.i)?link.label:null;
    el.innerHTML=reliefView({...cur,returnTo});
    invalid.clear();
    if(keep)for(const d of el.querySelectorAll('details[data-fold]')){
      if(folded.has(d.dataset.fold)&&!(move==='trial'&&d.dataset.fold==='test'))d.open=folded.get(d.dataset.fold);
    }
    if(!move)return;
    const target=move.startsWith('choice')?el.querySelector(`[data-choice="${move.slice(6)}"]`):el.querySelector(`[data-section="${move}"]`);
    if(!target)return;
    const action=target.matches('button')?target:target.querySelector('[data-area],button:not(:disabled),select,input');
    if(action&&!action.closest('details:not([open])'))action.focus({preventScroll:true});
    if(!move.startsWith('choice'))target.scrollIntoView?.({behavior:'instant',block:'nearest'});
  }
  function replace(raw){
    const res=reliefProgress(engine).decode(JSON.parse(JSON.stringify(raw)));
    if(!res||res.invalid||Object.keys(res.log).length!==Object.keys(raw[1]||{}).length)throw Error('Choose an intact Relief shift progress file.');
    controller=reliefController(engine,raw);
    render('ticket');
    latest=null;save();
  }
  function edit(input) {
    const j=Number(input.dataset.field),{m,s,e}=state();
    const good=controller.entry(j,input.value);
    const f=m.all[j];
    if(!good)invalid.set(j,f.name+' needs '+(f.choices?'one of the listed options.':'a whole number from '+f.lo+' to '+f.hi+'.'));
    else invalid.delete(j);
    input.setAttribute('aria-invalid',String(!good));
    const changed=e.dirty(s);
    const ok=changed&&!invalid.size;
    const warning=el.querySelector('[data-warning]');
    warning.textContent=[...invalid.values()].join(' ');
    el.querySelector('[data-do="deploy"]').disabled=!ok;
    el.querySelector('[data-do="discard"]').disabled=!changed&&!invalid.size;
    for(const btn of el.querySelectorAll('[data-do="try"]'))btn.disabled=!ok;
    const trial=el.querySelector('[data-section="trial"]');
    if(trial)trial.textContent='';
    const bench=el.querySelector('[data-bench]');
    if(bench)bench.textContent='';
    const hint=el.querySelector('[data-section="status"]');
    if(hint)hint.textContent='';
    el.querySelector('[data-delta]').innerHTML=ok?reliefDelta(state()):'';
    for(const box of el.querySelectorAll('[data-sketch]'))box.innerHTML=invalid.size?'':reliefTools(m,Number(box.dataset.sketch),s,state().v);
    if(good)edited();
  }
  function step(doWhat,value){
    if(doWhat==='return'){link?.close();return;}
    if(doWhat==='csv'){reliefDownload('signal-zero-relief.csv',controller.csv(),'text/csv');return;}
    if(invalid.size&&!['discard','back','board'].includes(doWhat)){
      el.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    // A stepper replaces its own markup. Keep keyboard focus on the same
    // button position so repeated adjustments do not switch direction.
    const adjustButtons=()=>Array.from(el.querySelectorAll('button[data-do="'+doWhat+'"]'));
    const index=doWhat==='adjust'||doWhat==='dial'?adjustButtons().findIndex(b=>b.dataset.v===value):-1;
    const before=state(),oldPhase=before.s.phase;
    controller.act(doWhat,value);
    const {v,s,m}=state();
    let destination=v.focus||'';
    if(destination==='status'&&!v.notice)destination='';
    render(destination,before.s===s&&oldPhase===s.phase&&!['board','resume'].includes(doWhat));
    const next=index<0?null:adjustButtons()[index];
    if(next&&!next.disabled&&!next.closest('details:not([open])'))next.focus({preventScroll:true});
    save();
  }
  el.addEventListener('click',ev=>{
    const b=ev.target.closest('button[data-do]');
    if(b&&!b.disabled)step(b.dataset.do,b.dataset.v);
  });
  el.addEventListener('input',ev=>{
    const f=ev.target;
    if(f.hasAttribute('data-notes')){controller.memo(f.value);edited();}
    else if(f.hasAttribute('data-field')&&f.tagName==='INPUT')edit(f);
  });
  el.addEventListener('change',ev=>{
    const f=ev.target;
    if(f.hasAttribute('data-area'))step('area',f.value);
    else if(f.hasAttribute('data-field')&&f.tagName==='SELECT')edit(f);
  });
  render();
  reliefFiles(root,()=>controller,replace,joined);
  return {state,step,save,replace};
}

export function reliefDownload(name,contents,format){
  const url=URL.createObjectURL(new Blob([contents],{type:format+';charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;a.download=name;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export function reliefHost(documentText){
  const params=new URLSearchParams(location.search);
  if(params.has('playtest')||params.has('lesson'))return;
  const fonts=document.getElementById('sz-fonts')?.textContent;
  if(fonts)documentText=documentText.replace('<style>',()=>'<style>'+fonts);
  const marker='data-relief-launch';
  // A srcdoc frame can have different storage permissions from the downloaded game.
  // Use the game's origin, and keep a private copy for this tab if saving fails.
  // A reload or reset discards the temporary copy. Never copy it back automatically.
  const book={
    temporary:false,latest:null,
    read(){
      if(!this.temporary){
        try{ this.latest=document.defaultView.localStorage.getItem('signalzero.relief.v1'); }
        catch{this.temporary=true;}
      }
      return this.latest;
    },
    write(raw){
      if(!this.temporary){
        try{document.defaultView.localStorage.setItem('signalzero.relief.v1',raw);}
        catch{this.temporary=true;}
      }
      this.latest=raw;
    },
  };
  document.szReliefBook=book;
  let onScreen=false;
  function launch(source,request=null){
    if(onScreen)return;
    const dialog=document.createElement('dialog'),frame=document.createElement('iframe');
    const bar=document.createElement('div'),exit=document.createElement('button');
    dialog.setAttribute('aria-label','Relief shift');
    dialog.style.cssText='box-sizing:border-box;position:fixed;inset:0;margin:auto;padding:0;border:0;background:var(--bg);color:var(--paper);width:100%;max-width:100%;height:100%;max-height:100%;z-index:2147483646;pointer-events:auto';
    bar.style.cssText='height:54px;display:flex;align-items:center;padding:0 1em;border-bottom:1px solid var(--rule2)';
    exit.type='button';exit.className='btn ghost';exit.textContent='← Return to SIGNAL//ZERO';
    exit.style.cssText='pointer-events:auto;min-height:44px;color:var(--paper)';
    frame.szReliefBook=book;
    frame.setAttribute('title','Relief shift work orders');
    frame.style.cssText='display:block;width:100%;height:calc(100% - 54px);border:0;pointer-events:auto';
    // Only a board link or an order number and a known play mode can enter the iframe.
    const target=request?.board?'board':request?request.order+'-'+request.mode:'';
    frame.srcdoc=target?documentText.replace('data-relief-app="joined"','data-relief-app="joined" data-relief-open="'+target+'"'):documentText;
    bar.appendChild(exit);dialog.append(bar,frame);
    const leave=(fromReceipt=false)=>{
      if(!onScreen)return;
      onScreen=false;
      if(dialog.open&&dialog.close)dialog.close();
      dialog.remove();
      if(source?.isConnected)source.focus();
      request?.after?.(fromReceipt===true);
    };
    // Only the set or incident that opened this work order owns its return link.
    if(request?.order&&typeof request.returnTo==='string'){
      frame.szReliefReturn={order:request.order,label:request.returnTo,close:()=>leave(true)};
    }
    exit.addEventListener('click',leave);
    dialog.addEventListener('cancel',event=>{event.preventDefault();leave();});
    dialog.addEventListener('keydown',event=>event.stopPropagation());
    document.body.appendChild(dialog);
    onScreen=true;
    if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
    exit.focus();
  }
  function attach(){
    const menu=document.querySelector('#title .tt-menu')||document.querySelector('#loading .instead')||
      document.querySelector('#loading.day [data-day="course"]')?.parentElement;
    if(!menu||menu.querySelector('['+marker+']'))return;
    const b=document.createElement('button'),s=document.createElement('small');
    b.type='button';b.className='btn';b.setAttribute(marker,'');
    b.append('Relief shift');s.textContent='120 practical calls';b.appendChild(s);
    b.addEventListener('click',()=>launch(b));
    if(menu.lastElementChild&&menu.closest?.('#title'))menu.insertBefore(b,menu.lastElementChild);
    else menu.appendChild(b);
  }
  document.addEventListener('sz-relief-order',event=>{
    const request=event.detail;
    if(onScreen||!(request?.board===true||(
      typeof request?.order==='string'&&/^R[0-9]{2,3}$/.test(request.order)&&['guide','solo'].includes(request.mode))))return;
    event.preventDefault();
    launch(document.activeElement,request);
  });
  // Only the title container and the fallback screen can create a launcher.
  const ui=document.getElementById('ui'),loading=document.getElementById('loading');
  // Older offline copies have no practice menu. Give just those builds a direct title button.
  if(!ui?.hasAttribute('data-practice-sets')){
    const watcher=new MutationObserver(changes=>{
      for(const item of changes)if(item.addedNodes.length){attach();break;}
    });
    if(ui)watcher.observe(ui,{childList:true});
    if(loading)watcher.observe(loading,{childList:true,subtree:true});
    attach();
  }
  if(params.has('relief'))launch();
}

export function reliefInstall(base,doc){
  if(typeof base!=='string'||!/^\s*<!doctype\s+html\b/i.test(base)||
    !/<title[^>]*>\s*SIGNAL\s*\/\/\s*ZERO\b/i.test(base)||
    !/\bid=["']loading["']/.test(base)||!/\bid=["']ui["']/.test(base))throw Error('Select a built SIGNAL//ZERO game with its loading screen and interface.');
  if(/data-sz-relief=["']1["']/.test(base))throw Error('This copy already includes Relief shift. Use the original game to build another copy.');
  const matches=Array.from(base.matchAll(/<\/body\s*>/gi));
  const at=matches.length?matches[matches.length-1].index:-1;
  if(at<0||!/<\/html>/i.test(base.slice(at)))throw Error('The game file is incomplete.');
  if(!doc.includes('data-relief-app="joined"'))throw Error('Missing Relief shift content.');
  const arg=JSON.stringify(doc).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  const ready='<script data-sz-relief="1">\n('+reliefHost.toString()+')('+arg+');\n<'+'/script>\n';
  return base.slice(0,at)+ready+base.slice(at);
}

export function reliefFiles(root,get,replace,joined) {
  const {button,lead,detail,row,sub,para}=reliefFormat();
  const el=root.querySelector('[data-files]');
  const select=(what,text,accept)=>`<label class="form-label">${text}<input type="file" class="form-control" data-select="${what}" accept="${accept}"></label>`;
  const progress=detail('Progress files',para('Use a backup to carry your work to another browser or to a combined copy. Your notes are included in the backup. The CSV contains practice results only.')+
    row(button('Save progress','backup'),button('Export results','results'))+
    select('load','Restore a backup','.json,application/json')+
    `<div data-restore hidden>${para('Loading replaces the current Relief shift progress in this browser.')}${row(button('Use this backup','load'),button('Cancel','dismiss'))}</div>`);
  const bind=joined?'':detail('Add to a copy of SIGNAL//ZERO',para('Choose your built signal-zero.html. The browser creates a separate file with Relief shift on the title menu. The original stays untouched. Only use a copy of the game you trust.')+
    select('host','Original game','.html,text/html')+
    row(button('Save combined game','combine','','',true))+
    sub('Progress is stored separately from the campaign. Save a backup first to carry it to the combined file.'));
  el.innerHTML=progress+bind+`<div role="status" data-feedback></div>`+
    sub('Simulated equipment · No real network connection. Unofficial Network+ practice for N10-009.');
  const message=t=>{el.querySelector('[data-feedback]').textContent=t;};
  let host=null,backup=null;
  const accept=el.querySelector('[data-restore]');
  el.addEventListener('change',event=>{
    const f=event.target,file=f.files?.[0]||null;
    if(f.dataset.select==='host'){
      host=file;
      el.querySelector('[data-do="combine"]').disabled=!host;
    }
    if(f.dataset.select==='load'){backup=file;accept.hidden=!file;}
    message('');
  });
  function clear(){
    backup=null;accept.hidden=true;
    el.querySelector('[data-select="load"]').value='';
  }
  el.addEventListener('click',async ev=>{
    const b=ev.target.closest('button[data-do]');if(!b||b.disabled)return;
    message('');
    try{
      switch(b.dataset.do){
        case 'results':reliefDownload('relief-results.csv',get().csv(),'text/csv');break;
        case 'backup':reliefDownload('relief-progress.json',JSON.stringify(get().snapshot()),'application/json');break;
        case 'load':
          if(!backup||backup.size>200000)throw Error('Select a Relief shift backup.');
          replace(JSON.parse(await backup.text()));
          clear();message('Progress loaded.');return;
        case 'dismiss':clear();return;
        case 'combine':
          if(!host||host.size>120000000)throw Error('Choose a built game under 120 MB.');
          const base=await host.text();
          const out=reliefInstall(base,reliefDocument(true));
          reliefDownload('signal-zero-relief.html',out,'text/html');
          message('Open signal-zero-relief.html and choose Relief shift on the title menu.');return;
      }
      message('Download requested.');
    }catch(err){message(err instanceof SyntaxError?'This backup is unreadable.':err.message);}
  });
}

export function reliefRoot(){
  return `<div id="sz-relief">
  <div class="rz-sub" data-save role="status"></div>
  <div data-work>Preparing the ticket hall…</div>
  <div data-files class="rz-files"></div>
</div>`;
}

export function reliefStart(){
  const root=document.getElementById('sz-relief');
  const mode=document.documentElement.getAttribute('data-relief-app');
  const desk=reliefMount(root,mode==='joined');
  const target=document.documentElement.getAttribute('data-relief-open');
  if(mode==='joined'&&target==='board')return desk.step('board');
  const request=/^R([0-9]{2,3})-(guide|solo)$/.exec(target||'');
  if(mode!=='joined'||!request)return;
  const i=Number(request[1])-1,{e,s}=desk.state();
  if(i<0||i>=e.count)return;
  if(s.i===i&&s.phase!=='report'&&s.coach===(request[2]==='guide'))desk.step('resume');
  else {
    // Use the normal board confirmation when another order has unfinished work.
    desk.step('board');
    desk.step(request[2],i);
  }
}

export function reliefDocument(joined=false,fonts=''){
  const script=reliefProgram().replace(/<\/script/gi,'<\\/script');
  return `<!doctype html>
<html lang="en" data-relief-app="${joined?'joined':'standalone'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>SIGNAL//ZERO · Relief shift</title>
<style>${fonts}${reliefStyles()}</style></head>
<body>
${reliefRoot()}
<noscript>Enable JavaScript to operate the simulated instruments.</noscript>
<script>${script}<\/script>
</body></html>`;
}

export function reliefProgram(){
  const parts=[
    fieldTools,
    siteLab,
    junction,
    paging,
    airfield,
    crossing,
    plant,
    hosting,
    rollout,
    observer,
    clockroom,
    registry,
    foundry,
    witness,
    continuity,
    opening,
    concourse,
    riser,
    v6ward,
    radio,
    fabric,
    quay,
    dispatch,
    recovery,
    district,
    reliefEngine,
    patchbay,
    remote,
    reliefProgress,
    reliefController,
    reliefMarkup,
    reliefSketch,
    reliefHands,
    reliefTools,
    reliefFormat,
    reliefExamples,
    reliefPocket,
    reliefTicket,
    reliefEvidenced,
    reliefRead,
    reliefChange,
    reliefBench,
    reliefSign,
    reliefReport,
    reliefBoard,
    reliefView,
    reliefSkyline,
    reliefStyles,
    reliefMount,
    reliefDownload,
    reliefHost,
    reliefInstall,
    reliefFiles,
    reliefRoot,
    reliefStart,
    reliefDocument,
    reliefDelta,
    reliefProgram
  ];
  const brand='const PLACE='+JSON.stringify(PLACE)+', UI='+JSON.stringify(UI)+';\n';
  return '(function(){\n"use strict";\n'+brand+parts.map(fn=>fn.toString()).join('\n\n')+'\nreliefStart();\n})();';
}
