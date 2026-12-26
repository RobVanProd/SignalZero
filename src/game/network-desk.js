// A network operator can work from a station list as well as in the room.
// This view reads the district's current links. It never sends a probe or
// changes routing, timers, learned addresses or the evidence for a repair.
const directions = {
  map: 'Choose Network table or press M. Follow the lines between the devices. Close the map to come back to the desk.',
  'open-sw': 'Select ACCESS-SW in Rack B to open its console. Use the station name, or Tab to it and press Enter.',
  'go-patch': 'Close the console. Choose Patch panel in Rack C to check where both permanent runs end.',
  'open-pc': 'Select DISPATCH-01 on the operations floor. This is the desk that reported the fault.',
  'open-srv': 'Close the dispatch console and choose CORE-SRV in Rack D. This server runs the address service.',
  'open-rtr': 'Choose EDGE-RTR in Rack A to open the router console.',
};

export function deskSteps(steps) {
  return steps?.filter(s=>!['look','walk'].includes(s.id)).map(step=>{
    if (step.id.startsWith('walk-')) return { ...step,
      how:'Choose Survey at this station. Check the receiver location, then take a sample. Moving alone does not record it.' };
    return Object.hasOwn(directions,step.id) ? {...step,how:directions[step.id]} : step;
  });
}

export function deskTarget(step) {
  if (step?.open === 'map:ipam') return { station:'HOLO', tab:'ipam', action:'Open IPAM & docs' };
  if (step?.open === 'map') return { station:'HOLO', action:'Open network map' };
  if (step?.id.startsWith('walk-')) return { station:step.where, tab:'wireless', action:'Survey ' + (step.where==='WALL'?'the wall':'dispatch') };
  if (step?.where) return { station:step.where };
}

// Report both endpoints in the order the learner chose. A duplex mismatch
// can have carrier at BOTH ends, and a missing patch cord has no link at all.
export function linkInventory(eng) {
  const rows = new Map();
  const storms = new Set();
  for (const [,ids] of eng.storms()) for(const id of ids) storms.add(id);
  for (const link of Object.values(eng.s.links)) {
    const a = eng.s.devices[link.a.dev], b = eng.s.devices[link.b.dev];
    // Like the topology, show only the part of the district with power.
    if (!a || !b || a.powered===false || b.powered===false) continue;
    const live=eng.linkStatus(link.id);
    const storm=storms.has(link.id);
    const state=!live.up?(live.fault==='admin'?'shut':'down'):storm?'storm':live.mismatch?'mismatch':'up';
    function add(here,there,local,remote) {
      if(!rows.has(here.dev)) rows.set(here.dev,[]);
      rows.get(here.dev).push({
        id:link.id, port:here.port, peer:there.dev, other:there.port, local, remote,
        state, up:live.up, media:link.media, speed:live.speed,
      });
    }
    add(link.a,link.b,live.duplexA,live.duplexB);
    add(link.b,link.a,live.duplexB,live.duplexA);
  }
  for (const ports of rows.values())
    ports.sort((a,b)=>a.port.localeCompare(b.port,'en',{numeric:true}));
  return {rows,storms};
}

export function portReading(row) {
  const media=row.media==='wifi'?'Radio':row.media==='vpn'?'Tunnel':'Link';
  if(row.state==='shut')return 'Admin down';
  if(!row.up) return media+' down';
  if(row.state==='storm') return 'Link up · Storm';
  if(row.state==='mismatch') return 'Link up · '+row.local+' / '+row.remote;
  if(media!=='Link' || !Number.isFinite(row.speed))return media+' up';
  return row.speed+' Mb/s'+(row.local?' · '+row.local:'');
}
