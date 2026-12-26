// Managed test sessions at the clinic access gateway. All identities,
// badges, observations and certificate records belong to this simulation.
import { CORE } from './operations.js';

export const STAFF = 'STAFF-LAPTOP', NURSE = 'NURSE-STATION', APP = 'CLINIC-APP';
export const CLINIC = 'clinic.ops.example';
export const ROTA = '/rota', ROUNDS = '/rounds', PUBLISH = '/publish-check';
export const POLICY = {
  rota:['front','ward','lead'], rounds:['ward','lead'], 'publish-check':['lead'],
};
export const ROLES = { none:'No role',front:'Reception',ward:'Ward reader',lead:'Ward lead' };
export const FACTORS = {
  words:'Password + PIN', cards:'Badge + hardware key', key:'Password + hardware key', badge:'PIN + badge',
};
export const SCOPES = { none:'Neither',previous:'Missing kit only',current:'Replacement only',all:'Both kits' };
export const BUNDLES = {
  A:{name:'*.example',issuer:'District CA'},
  B:{name:CLINIC,issuer:'District CA',expired:true},
  C:{name:'*.ops.example',issuer:'Staging CA',untrusted:true},
  D:{name:CLINIC,issuer:'District CA'},
  E:{name:'*.ops.example',issuer:'District CA'},
};

const district={staff:STAFF,nurse:NURSE,app:APP,core:CORE,name:CLINIC};
export const accessSite=eng=>eng.s.badges?.site || district;
export function certificates(eng){
  if (!eng.s.badges?.site) return BUNDLES;
  const {name}=accessSite(eng), wildcard='*.'+name.split('.').slice(1).join('.');
  return Object.fromEntries(Object.entries(BUNDLES).map(([id,b])=>[id,{...b,
    name:b.name===CLINIC?name:b.name==='*.ops.example'?wildcard:b.name}]));
}

export const validFactors = choice => ['key','badge'].includes(choice);
export const covers = (scope,which) => scope === 'all' || scope === which;
export function certificateProblem(cert,host) {
  if (cert?.expired) return 'expired';
  if (cert?.untrusted) return 'untrusted';
  const matches = cert?.names?.some(n => n === host || (n.startsWith('*.') &&
    host.endsWith(n.slice(1)) && host.split('.').length === n.split('.').length));
  return matches ? null : 'name';
}

// An authenticated connection comes from the managed desktop session.
// The gateway uses its own source address for RADIUS. A UDP reply alone
// is insufficient if the application sent the wrong kind of message.
export function radius(eng,record=false) {
  const cfg = eng.s.badges.config;
  const {app,core}=accessSite(eng);
  const send = (port,want) => {
    const r = eng.probe({from:app,dst:eng.s.devices[core].ipcfg.static.addr,proto:'udp',sport:41000 + want,dport:port,record});
    return port === want && r.kind === 'udp-reply' && r.fwd.at === core;
  };
  const login = send(cfg.auth,1812);
  const account = login && send(cfg.acct,1813);
  return {login,account};
}

export function canEnter(cfg,client,site=district) {
  if (client === site.staff) return validFactors(cfg.factors) && !covers(cfg.revoked,'current') && !covers(cfg.closed,'current');
  return client === site.nurse;
}

export function protectedRoute(eng,client,u,record) {
  const action = u.path.slice(1);
  if (!Object.hasOwn(POLICY,action)) return null;
  const response = (status,message,logged=false) => ({
    status,body:JSON.stringify({result:message}),managed:true,logged,
  });
  const site=accessSite(eng);
  if (u.scheme !== 'https' || u.host !== site.name) return response(403,'Use the approved secure clinic name');
  const {config} = eng.s.badges;
  const {login,account} = radius(eng,record);
  if (!login) return response(503,'Identity service unavailable');
  if (!canEnter(config,client,site)) return response(401,'Managed sign-in required');
  const role = client === site.staff ? config.staff : config.nurse;
  const allowed = POLICY[action].includes(role);
  if (account && record === true) {
    eng.journal(eng.s.devices[site.core],'freeradius',client + ' ' + u.path + ' · ' + (allowed ? 'granted' : 'denied') +
      ' · ' + ROLES[role] + ' · revision ' + eng.s.changeSeq);
  }
  return allowed ? response(200,action + ' allowed',account) : response(403,'Role does not permit ' + action,account);
}

export function badgeChecks(eng) {
  const {config:c,phase} = eng.s.badges;
  const {login,account} = radius(eng);
  const roles = c.staff === 'front' && c.nurse === 'ward';
  const site=accessSite(eng);
  const active = canEnter(c,site.staff,site);
  const lost = covers(c.revoked,'previous') && covers(c.closed,'previous');
  const extra = eng.s.devices['LOBBY-RADIO'];
  const slot = eng.s.links['lobby-extra']?.a.port;
  const isolated = !extra || (!!slot && !eng.s.devices['ACCESS-SW'].ports[slot].adminUp && !eng.linkStatus('lobby-extra').up);
  const air = !extra || extra.powered === false;
  const cert = eng.s.devices[site.app].services.nginx.sites[0].cert;
  const error = certificateProblem(cert,site.name);
  const detail = !login ? 'RADIUS authentication unavailable' : !account ? 'No accounting receipt' :
    !roles ? 'Role mismatch' : !active ? 'Check replacement sign-in' : !lost ? 'Missing kit still authorized' :
      phase >= 3 && (!isolated || !air) ? !isolated ? 'Unapproved uplink' : 'Unapproved radio still on air' :
        error ? 'Certificate check failed' : 'Policy verified';
  return { login,account,roles,active,lost,isolated,air,error,detail,ok:login && account && roles && active &&
    lost && (phase < 3 || (isolated && air)) && !error };
}
