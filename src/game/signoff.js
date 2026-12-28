// Only actual, current measurements may sign off a repair. Keep the
// debrief small and independent of the rotating event log. Never persist a
// raw command, login, clipboard value or unrecognized field here.
import { fmtAddr } from '../engine/ipv6.js';
import { hostAddr } from '../engine/routing.js';

export function observed(eng, req, since) {
  if (since == null) return;
  const { events,changeSeq } = eng.s;
  return events.findLast(e => e.seq > since && e.changeSeq === changeSeq &&
    !e.unknown && !e.unsimulated && !e.secret && !e.insecure && req.match(e));
}

const shown = {
  power:'Inline power table', ntp:'Clock status', startup:'Saved configuration',
  logging:'Logging settings', peers:'Time peers',
};

function reading(eng,e) {
  const from = e.host;
  const address = x => x == null ? '' : fmtAddr(x);
  switch (e.type) {
    case 'http':
      if (e.bulletin && e.market) {
        const m=e.market;
        const count=m.clients ?? m.items ?? m.devices ?? m.reachable ?? m.receipts;
        return [from,e.url,'IPv'+(e.family || 4)+' · HTTP '+e.status+' · '+m.reading+
          (count==null?'':' · '+count)];
      }
      if (e.transcript && e.board?.audio) {
        const r=e.board.audio;
        return [from,e.url,'IPv'+(e.family || 4)+' · HTTP '+e.status+' · line '+r.line+
          ' · East '+r.east+' · West '+r.west+' · captions '+(r.captions?'live':'missing')];
      }
      return [from,e.url,'IPv' + (e.family || 4) + ' · ' +
        (e.status ? 'HTTP '+e.status : e.code===28 ? 'Connection timed out' : 'Connection failed')];
    case 'ping':
      return [from,'Echo to '+address(e.ip)+(e.df ? ' · '+e.size+' B payload · DF' : ''),
        e.tooBig ? 'Fragmentation needed' : e.ok ? 'Reply' : 'No echo reply'];
    case 'pathping': return [from,'Path to '+address(e.ip),e.loss+'% loss'];
    case 'voip-test': return [from || 'VOIP-PHONE','Test call','MOS '+Number(e.mos).toFixed(2)];
    case 'dhcp': return [from,'Lease from '+address(e.server),address(e.addr)];
    case 'command':
      if (e.linksUp) return [from,'Gi0/1','Link up'];
      if (e.leasesShown) return [from,'Camera leases',e.leasesShown.CAMERAS+' listed'];
      return [from,'IPv4 settings',address(hostAddr(eng,eng.s.devices[from]).addr)];
    case 'view': return ['CCTV','Camera feeds',e.live+' streaming'];
    case 'wlan-status': return [from,'Adapter','Channel '+e.channel];
    case 'wlan-sample': return [e.at,'Downlink / uplink',e.down+' / '+e.up+' dBm'];
    case 'site-test': return ['Remote site','Site and district connection','Passed'];
    case 'show': return [from,shown[e.what] || 'Device report','Reviewed'];
    case 'journal': return [from,'Collector journal','Both events visible'];
    default:
      return [{ 'station-test':'Cloud','audio-test':'Audio','market-test':'Market','ops-test':'Operations','access-test':'Access',
        'vpn-test':'Tunnels','plant-test':'Plant' }[e.type] || 'Service wall',
        null,e.value];
  }
}

export function signoff(eng,mission,st) {
  const list = [];
  for (const req of mission.evidence || []) {
    const event = observed(eng,req,st.okSince);
    if (!event) continue;
    const [at,test,result] = reading(eng,event);
    list.push({at,test:test || req.label,result,seq:event.seq,seconds:Math.max(0,Math.round(event.t-st.startT))});
  }
  return list.sort((a,b)=>a.seq-b.seq);
}

// Explain why a plausible measurement did not answer the ticket. This is
// optional coaching, never credit. Evaluate just the current command so a
// failed earlier request cannot color a later success.
export function checkFeedback(campaign) {
  const {st,mission:m,eng,evBefore} = campaign;
  if (st.phase!=='main' || st.okSince==null || evBefore==null) return;
  const events=eng.s.events.filter(e=>e.seq>evBefore);
  const cmd=events.findLast(e=>e.type==='command');
  if (!cmd || cmd.unknown || cmd.unsimulated || cmd.secret) return;
  if (m.evidence?.some(req=>observed(eng,req,evBefore))) return {accepted:true};
  const line=cmd.line, http=events.find(e=>e.type==='http');
  const tip = text => ({text});
  if (http?.insecure)
    return tip('This test skipped certificate validation. Repeat the normal HTTPS request so the client also checks the service name and trust.');
  if (m.id==='M01' && /^(?:do\s+)?sh(?:o|ow)?\s/i.test(line))
    return tip('Check the repaired port itself. Look for Gi0/1 connected on ACCESS-SW or up/up on EDGE-RTR. A cable test can still show the last stored reading.');
  if (m.id==='M02' && /^ipconfig/i.test(line))
    return tip('Check the address and the server that issued it with ipconfig /all. A DNS cache entry only shows a name lookup.');
  if (m.id==='M05' && http?.stage==='resolve')
    return tip('The kiosk could not get an address. That request never reached the policy test. Check DNS first, then try the records page again.');
  if (m.id==='M08' && /^(sudo\s+)?(journalctl|dhcp-lease-list)/.test(line))
    return tip('A log entry or part of the lease table cannot account for every camera. Check all 50 camera rows in dhcp-lease-list or open the CCTV wall.');
  if (m.id==='M09' && events.some(e=>e.type==='pathping' && e.ok && !e.links?.includes('patch:P01-P04')))
    return tip('This path missed the uplink. From dispatch, choose a destination beyond the router so the packets cross both ends of the repaired link.');
  if (m.id==='M12' && events.some(e=>e.type==='ping' && e.host==='BRANCH-RTR'))
    return tip('A ping from a router normally uses its outgoing interface address. Source this one on the branch LAN and reach the clinic server to check the return route.');
  if (http?.status===200) {
    if (m.id==='M56' && http.url.endsWith('/health'))
      return tip('That response came from the listener. Request /departures to test a worker and its data.');
    if (m.market && http.market)
      return tip('Read the body of the market page. Match the path, workstation and IP family with the order. A health page alone cannot verify the service.');
    if (m.announcements && http.board)
      return tip('Fetch /announcements with the body visible. Check the line number and both hall counts from the workstation and IP family on the order.');
    if (m.cloud && http.board)
      return tip('That page works. Match the workstation and IP family on the order. IPv4 and IPv6 use independent addresses and routes.');
    return tip('That page answered. Compare the workstation, name and exact path with the open checks. Different pages can reach different services.');
  }
  if (events.some(e=>e.type==='ping' && e.ok) && m.evidence?.some(r=>/curl /.test(r.label)))
    return tip('An echo reply proves IP reachability. An HTTPS request also checks the connection, server identity and application response.');
}
