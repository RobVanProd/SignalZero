// The practice floor uses the district's one-stream radio model. SW1 and
// the access point share a chassis. PC-B stays on copper for comparisons.
import { lobbyCell, pendingRadio } from '../game/wlan.js';
import { evaluateRadio, SURVEY } from '../engine/wireless.js';

export const CLINIC_SSID = 'HMN-Clinic';
export const CALLS = {
  profile:'PC-A and the access point had no security mode in common',
  name:'The AP was advertising a different network name',
  overlap:'The AP shared a busy block with another radio',
  weak:'The AP was too quiet at dispatch',
  spill:'The AP signal at the street exceeded the site limit',
  'dns-off':'Both desks lost their name service',
};
export const surveyPoints = [
  {id:'desk',name:'PC-A'}, {id:'wall',name:SURVEY[0].name},
  {id:'dispatch',name:SURVEY[1].name},{id:'street',name:'Street'},
];
export function radioKit(eng,fault) {
  const site = eng.s.bench, low = site==='A';
  const lowerBusy = site==='C' || site==='P';
  const good = {ssid:CLINIC_SSID,mode:'WPA2/WPA3',channel:low?6:lowerBusy?44:36,width:low?20:40,power:14};
  const issue = {
    profile:{mode:'WPA3'},name:{ssid:'HMN-Setup'},crowded:{channel:1},
    overlap:{width:80},weak:{power:6},spill:{power:22},
  };
  const cell = lobbyCell(low?1:lowerBusy?4:3,{...good,...issue[fault]});
  eng.s.wlan = {...cell,profile:CLINIC_SSID,linkId:'pca'};
}

// A survey reading describes the deployed AP at this instant. A drawing
// of a possible edit is never a measurement. Keep older rounds available
// for comparison but mark the revision so they cannot close a new ticket.
export function sampleFloor(eng,point) {
  const cell=eng.s.wlan;
  const index=surveyPoints.findIndex(p=>p.id===point);
  if (!cell?.profile || pendingRadio(cell) || index<0 || (!cell.walk && index!==0)) return;
  const r=evaluateRadio(cell);
  const rf = [r.link.rf,...r.checkpoints,r.edge][index];
  const ok = point==='desk' ? r.capacity && r.identity : point==='street' ? rf.down<=-77 : r.link.up && rf.worst>=-67;
  return eng.event({
    type:'floor-reading',host:'Survey',point,ok,revision:cell.revision,
    power:cell.config.power,channel:cell.config.channel,width:cell.config.width,
    down:rf.down,up:point==='street'?null:rf.up,busy:r.link.air.busy,
    phy:r.link.phy,payload:r.link.effective,associated:r.link.up,
  });
}
