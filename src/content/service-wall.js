// Later acts put a field instrument on the same service wall as the
// switch, phone and workstations. A ticket belongs to its live district.
export function serviceMission(key,label,act,begin,repair,state=key) {
  return order => {
    const { id,title,code,brief,task,goals,tests,adjust,tryIt,problem,observation,why } = order;
    return {
      id,title,code,brief,[key]:order,wall:{key,label,state,phase:order.phase},goals,act,station:'map',radioStart:brief,radioWin:order.win,
      task:task + ' Use M → ' + label + ' or the service wall.',objectives:[...order.objectives,'5.1'],
      setup:eng => begin(eng,order.phase),
      constraints:[{label:'Keep other district services online',check:e => e.s[state].baseline.every(id => e.s.flowState[id]?.ok)}],
      evidence:tests.map(t => ({label:t.cmd ? t.where + ' · ' + t.cmd : t.title,match:t.match})),
      hints:[order.prompt,tryIt,adjust + ' Repeat the checks after your last change.'],
      debrief:{failure:problem,evidence:observation,fix:adjust,why,real:[order.real,
        ...(order.inspect ? [order.inspect[1]] : []),...tests.filter(t => t.cmd).map(t => t.cmd)],pitfalls:[tryIt]},
      reference(eng) { repair(eng); eng.advance(3); },
    };
  };
}

export const deskTest = (type,test,title,how) => ({test,title,how,where:'WALL',
  match:e => e.type === type && e.test === test && e.ok});
