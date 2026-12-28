// The counter connects through dispatch after the local link and gateway
// have been commissioned. It shares the district's actual simulated DNS,
// transport, TLS and HTTP path. The inspection never issues player proof.
import {httpRequest} from './services.js';
import {fmtIp} from './ipv4.js';
import {MARKET,marketUrl,counterLink,allocate,installedLeases,policy,opening} from './market.js';

function request(eng,url) {
  const rng=eng.s.rngState;
  try {
    return httpRequest(eng,eng.s.devices['DISPATCH-01'],url,{family:4,noCache:true,record:false,sport:53280});
  } finally {
    eng.s.rngState=rng;
  }
}

export function counterProbe(eng) {
  const c=eng.s.market.config,link=counterLink(c);
  if (!link.local) return {...link,ok:false};
  const result=request(eng,'https://'+MARKET+':'+c.tcp+c.path);
  const socket=result.stage==='tls' || result.stage==='http';
  const secure=!!result.status;
  const ok=result.status===200 && result.market?.path==='/basket' && result.market?.items===2;
  const resultText=result.status?'HTTP '+result.status+' · '+(result.market?.reading || 'No receipt') :
    result.stage==='resolve'?'Name lookup failed':result.stage==='tls'?'Certificate rejected':'No HTTPS response';
  return {...link,socket,secure,ok,resultText};
}

export function openingSample(eng,cut,demand) {
  const r=opening(eng.s.market.config,cut,demand);
  // The private trial reuses the real market counter. A reachable circuit
  // cannot deliver a batch if the named endpoint no longer serves baskets.
  const sample=r.receipts.length && request(eng,marketUrl(1));
  const live=!!sample && sample.status===200 && sample.market?.items===2;
  const count=live?r.receipts.length:0;
  const detail=!r.plan.ok?'Check the address plan':!r.up?'Shared duct down':
    !r.authorized?'No trusted relay':!live?'Check the basket service':
    !r.privacy.ok?'Booths can reach neighbors':!r.complete?'Route at capacity':'Booths isolated';
  return {...r,live,count,detail,ok:live && r.ok};
}

export function marketChecks(eng) {
  const site=eng.s.market,c=site.config;
  if (site.phase===0) {
    const r=allocate(c);
    const failed=r.rows.find(row=>row.issue),conflict=r.rows.find(row=>row.conflict);
    return {
      size:{ok:r.addresses,value:failed?failed.name+' · '+failed.issue:'Three right-sized LANs · routers usable'},
      register:{ok:r.ok,value:conflict?conflict.name+' overlaps '+conflict.conflict :
        r.unique+' / '+r.required+' distinct leases · '+(r.ok?'signal crew clear':'review ranges')},
    };
  }
  if (site.phase===1) {
    const r=counterProbe(eng);
    return {
      local:{ok:r.local,value:!r.link?'No carrier':r.port.neighbor+' · VLAN '+r.port.vlan+' · '+
        fmtIp(r.gateway)+(r.local?' replied':' unreachable')},
      basket:{ok:r.ok,value:r.local?'TCP '+c.tcp+' · '+r.resultText:'No path to the counter'},
    };
  }
  if (site.phase===2) {
    const r=installedLeases(site),n=r.next;
    return {
      sources:{ok:n.ok,value:'Server ports '+(n.trusted.join(', ') || 'none')+' · '+
        (!n.links?'service disconnected':!n.authorized?'check offers':!n.bound?'check reservation':n.ok?'one approved source':'extra trust')},
      renewals:{ok:r.ok,value:'Scale '+(r.scale?'on reservation':'check address')+' · label printer '+(r.label?'ready':'check lease')},
    };
  }
  if (site.phase===3) {
    const r=policy(c);
    return {
      neighbors:{ok:r.local.ok,value:r.local.leaks.length+' / '+r.local.attempts.length+' local paths exposed'},
      routed:{ok:r.routed,value:r.reached+' / 2 services · '+(!r.valid?'check network boundaries':
        !r.exact?'extra destinations admitted':'other destinations blocked')},
    };
  }
  const inspect=cut=>{
    const r=openingSample(eng,cut);
    return {ok:r.ok,value:(cut?'Canal cut':'All ducts')+' · '+r.count+' / '+r.plan.required+' receipts · '+r.detail};
  };
  return {normal:inspect(false),duct:inspect(true)};
}

export function marketFlow(eng) {
  const site=eng.s.market;
  const fail=Object.values(marketChecks(eng)).find(r=>!r.ok);
  const page=request(eng,marketUrl(site.phase));
  const posted=page.status===200 && page.market?.phase===site.phase;
  return {ok:!fail && posted,posted,detail:fail?.value || (posted?page.market.reading:'Check the market bulletin')};
}
