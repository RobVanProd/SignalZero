import { h } from './dom.js';

export function saveCSV(name,text) {
  const url=URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/csv;charset=utf-8'}));
  const link=h('a',{href:url,download:'signal-zero-'+name+'-'+new Date().toISOString().slice(0,10)+'.csv'});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
