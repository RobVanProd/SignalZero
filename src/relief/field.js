// Small constructors used by the field sites. The seed selects the installed plant, not a score.

export function fieldTools(seed) {
  const pick = (a, plus=0) => a[(seed+plus)%a.length];
  const rotated = (a,k=seed) => a.slice(k%a.length).concat(a.slice(0,k%a.length));
  const num = (id,name,normal,broken,lo,hi,unit='') => ({id,name,normal,broken,lo,hi,unit});
  const choose = (id,name,normal,broken,choices) => ({id,name,normal,broken,choices:rotated(choices,seed*3+id.length)});
  const meter = (title,method,target,read) => ({title,method,target,read});
  const job = (title,skills,caller,idea,walk,controls,checks) => ({title,skills:skills.split(' '),caller,idea,walk,controls,checks});
  const show = (ok,value,note,path=[]) => ({ok:!!ok,value:String(value),note,path});
  const yes = (v,a,b) => v?a:b;
  const time = seconds => {
    const t=(seconds%86400+86400)%86400;
    return [Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(n=>String(n).padStart(2,'0')).join(':');
  };
  const range = (lo,hi) => Array.from({length:hi-lo+1},(_,i)=>lo+i);
  const pct = x => Math.round(x*1000)/10+'%';
  const station = (place,topic,site,order,brief,contract,route,work) => ({place,topic,site,order,brief,contract,route,work});
  return {pick,rotated,num,choose,meter,job,show,yes,time,range,pct,station};
}

export function siteLab(n) {
  const { pick, rotated, num, choose, meter, show, station } = fieldTools(n);
  const read = (title, method, target, measure) => meter(title, method, target, data => show(...measure(data)));
  // A change affects one control or several. Each site defines the reference values, measured outputs
  // and acceptance limits. The engine can accept any set of values that passes those limits.
  function plan(place, topic, site, order, brief, route, parts) {
    const work = parts.map((p, g) => {
      const start = (n + 2 * g) % (p.fields.length + 1);
      const controls = p.fields.map(([id, name, normal, off, choices, hi, unit], j) => {
        const changed = start === j || start === p.fields.length;
        const initial = changed ? off : normal;
        return Array.isArray(choices) ? choose(id, name, normal, initial, choices) :
          num(id, name, normal, initial, choices, hi, unit);
      });
      const points = p.points.split(' ');
      const skills = [...new Set(points.map(x => x.split('.').slice(0, 2).join('.')))].sort();
      return { title: p.title, skills, points, caller: p.caller, idea: p.idea, walk: p.walk,
        controls, checks: p.tests, sketch: p.sketch };
    });
    return station(place, topic, site, order, brief, parts.map(p => p.contract), route, work);
  }
  const next = (list, item, step = 1) => list[(list.indexOf(item) + step) % list.length];
  return { pick, rotated, read, plan, next };
}
