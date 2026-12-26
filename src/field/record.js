// Local progress snapshot, not a save file. Only compiled course/field
// labels and counts or flags derived from records enter the download.
// Never include free text, device sessions, answers, seeds or timestamps.
const yes = b => b ? 'Yes' : 'No';
const finished = items => items.filter(t=>t.done).length;
const columns = [
  ['N10-009 objective',o=>o.id],
  ['Title',o=>o.title],
  ['Course points held',o=>o.n.held],
  ['Course points linked',o=>o.total],
  ['Missed or due for review',o=>o.review.length],
  ['Course practicals held',o=>o.practicals.filter(t=>t.state==='held').length],
  ['Course practicals linked',o=>o.practicals.length],
  ['Console lessons completed',o=>finished(o.lessons)],
  ['Final cases solved unaided with matching diagnosis',o=>o.lessons.filter(l=>l.solo).length],
  ['Console lessons rechecked',o=>o.lessons.filter(l=>l.rechecked).length],
  ['Console rechecks due',o=>o.lessons.filter(l=>l.due).length],
  ['Console lessons linked',o=>o.lessons.length],
  ['Field missions completed',o=>o.closed],
  ['Field missions solo',o=>o.solo],
  ['Field missions rechecked',o=>o.rechecked],
  ['Field rechecks due',o=>o.due],
  ['Field missions linked',o=>o.jobs.length],
  ['Night incidents solved',o=>finished(o.missions)],
  ['Night incidents linked',o=>o.missions.length],
  ['Hint-free night ticket',o=>yes(o.night.unguided)],
  ['Delayed night ticket',o=>yes(o.night.delayed)],
  ['Outside lab self-reported',o=>yes(o.night.transfer)],
  ['Next field mission',o=>o.next.m.id],
  ['Mission title',o=>o.next.m.title],
  ['Reason',o=>o.reason],
];

const quote = value => '"'+String(value).replaceAll('"','""')+'"';

export function practiceCSV(pages) {
  const data = [columns.map(([key])=>key),
    ...pages.map(o=>columns.map(([,get])=>get(o)))];
  return data.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}
