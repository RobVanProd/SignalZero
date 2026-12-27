// Small constructors used by the ten sites. The seed selects the installed plant, not a score.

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
