// The clinic's local HTTPS proxy balances intake requests across two
// provider zones. Only the workers and replica are abstracted. Clients
// still need a working route, DNS, HTTPS listener and matching hostname.
import { RPS, ZONES, workerFor } from './station-cloud.js';

export function intakePool(site) {
  const {config:c,cut}=site;
  const lanes=ZONES.map(zone=>{
    const present=zone!==cut && cut!=='region';
    const active=present ? c[zone] : 0;
    // One extra worker is starting during the rollout. Its listener is up
    // but it cannot serve a query. It is outside the steady-state budget.
    const warming=present && zone==='east' ? 1 : 0;
    const serving=c.catalog==='Private route'?active:0;
    const picked=c.probe==='/ready'?serving:active+warming;
    return {zone,present,active,warming,serving,picked,capacity:serving*RPS};
  });
  const sum=key=>lanes.reduce((n,l)=>n+l[key],0);
  return {lanes,capacity:sum('capacity'),serving:sum('serving'),picked:sum('picked'),peak:site.order.peak};
}

// Requests arrive at a stable proxy on the bench. It can keep answering
// /health during failure of an entire provider region.
export function intakeResponse(site,sport) {
  const response=(status,body)=>({status,intake:body,body:JSON.stringify(body)});
  const failed=why=>response(503,{reason:why});
  if(site.cut==='region'){
    if(!site.promoted) return failed('Primary unavailable');
    return response(200,{region:'reserve',through:site.through});
  }
  const p=intakePool(site);
  const worker=workerFor(p,sport);
  if(!worker) return failed('No targets passed the probe');
  if(!worker.ready) return failed('Worker unavailable');
  if(p.capacity<p.peak) return failed('Peak demand exceeds capacity');
  return response(200,{region:'primary',zone:worker.zone,worker:worker.index+1});
}
