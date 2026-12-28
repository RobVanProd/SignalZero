// Access records read through the same gateway as the simulated clients.
// The desk uses synthetic signed-in sessions. No passwords are collected.
import { fmtIp } from '../engine/ipv4.js';
import { h } from './dom.js';
import { IncidentPanel } from './incident-panel.js';
import { button,buttons,tag } from './field-instruments.js';
import { APP,STAFF,ROTA,SCOPES,ROLES,FACTORS,BUNDLES,covers,badgeChecks } from '../engine/badges.js';
import { accessTest,configureBadges,collectRadio,radioInventory,permission,matrix,BADGE_CONTROLS } from '../game/badges.js';

const note = text => h('p',{class:'fd-sub'},text);
const sheets = s => [
  [
    ['Gateway',`CLINIC-APP sends RADIUS messages to CORE-SRV at ${fmtIp(s.devices['CORE-SRV'].ipcfg.static.addr)}. A managed desktop session supplies the identity in this exercise.`],
    ['Directory','UDP 1812 receives access requests. UDP 1813 receives accounting records. UDP 514 is a different collector.'],
    ['Test','STAFF-LAPTOP needs the rota and the server needs its accounting record. The general health page requires no sign-in.'],
  ],
  [
    ['Reception','STAFF-LAPTOP needs the rota only.'],
    ['Ward','NURSE-STATION needs the rota and rounds. Neither desk may publish. The test simulates a permission check without publishing anything.'],
    ['Roles','Reception can read the rota. Ward reader adds rounds. Ward lead adds publishing. Each desk has its own managed test session.'],
  ],
  [
    ['Loss report','WK-14 · tablet and badge reported missing. Revoke only the affected badge and end its old session.'],
    ['Replacement','WK-28 · replacement already registered at STAFF-LAPTOP. Require two different types of evidence for sign-in.'],
    ['Scope','Each deployment sets the policy for these two test kits. A real revoked credential must be replaced by the issuing team.'],
  ],
  [
    ['Approved',`HM-21 is the only authorized radio for ${s.wlan.config.ssid}. Check the physical inspection below against the guest VLAN ${s.params.vlans.guest} switch table.`],
    ['Evidence','BSSID identifies the radio here. Match its tag to the crew’s wired MAC before locating that address on ACCESS-SW.'],
    ['Response','Keep the authorized installation online. Isolate the spare at its switch port. Only the crew can collect the spare, which has its own power.'],
  ],
  [
    ['Request','https://clinic.ops.example/rota · the gateway is CLINIC-APP. Confirm DNS and TCP reachability before checking the identity.'],
    ['Policy','Accept a current certificate from District CA. A staging issuer is outside the approved trust list.'],
    ['Names','The subject alternative name must cover the requested hostname. A leading *. can replace one label on the left.'],
  ],
];
const labels = {auth:'Authentication · UDP',acct:'Accounting · UDP',staff:'STAFF-LAPTOP',nurse:'NURSE-STATION',
  revoked:'Revoke badge',closed:'End session',factors:'Replacement factors',bundle:'Certificate bundle'};
const choices = {staff:ROLES,nurse:ROLES,revoked:SCOPES,closed:SCOPES,factors:FACTORS};
const titles = ['Access gateway','Permission check','Session registry','Lobby survey','Service identity'];
const lane = (title,ok,value,why) => h('div',{class:'pl-lane ' + (ok?'ok':'bad')},
  h('b',{},title),h('samp',{},value),why && h('small',{},why));

function radiusDesk(eng) {
  const b = badgeChecks(eng), status = permission(eng,STAFF,ROTA).status;
  return [
    tag('Managed request  /  STAFF-LAPTOP'),
    lane('01   Authentication',b.login,b.login?'Identity accepted':'No valid reply'),
    lane('02   Authorization',status===200,status ? 'Rota · HTTP ' + status : 'Unavailable',
      !b.login && 'The gateway needs an identity before it can evaluate a role.'),
    lane('03   Accounting',b.account,b.account?'Collector ready':'No receipt'),
    note('A reply from an open socket still has to match the type of message. Compare the two destination ports.'),
  ];
}

function roleDesk(eng) {
  return [tag('Live requests  /  Read the HTTP status'),
    matrix(eng).map(row=>h('section',{class:'ac-grid'},h('b',{},row.who),
      h('div',{},row.results.map((result,i)=>h('span',{class:result.status===row.expect[i] && result.logged ? 'ok':'bad'},
        ['Rota','Rounds','Publish'][i],h('samp',{},result.status || '—'),h('small',{},'Need ' + row.expect[i])))))),
    note('200 allowed · 401 sign-in needed · 403 forbidden · 503 unavailable. A dash means no HTTP status arrived.')];
}

function kits(eng) {
  const b = eng.s.badges.config;
  const kit = (id,label,key) => {
    const gone = key === 'previous', revoked = covers(b.revoked,key), closed = covers(b.closed,key);
    return h('article',{class:'pl-slot'},
      tag(id),h('b',{},label),h('samp',{class:gone===revoked?'ok':'bad'},revoked?'Badge revoked':'Badge valid'),
      h('samp',{class:gone===closed?'ok':'bad'},closed?'Session closed':'Session active'));
  };
  const active = badgeChecks(eng).active;
  return [h('div',{class:'pl-slots ac-kits'},kit('WK-14','Loss report','previous'),kit('WK-28','Replacement','current')),
    lane('Fresh sign-in',active,active?'Accepted':'Rejected'),
    note('A password and a PIN both test knowledge. A badge and a hardware key both test possession. Check the factor types alongside the kit numbers.')];
}

function radios(eng,act) {
  const state = badgeChecks(eng);
  const rows = radioInventory(eng);
  return [
    tag('Survey  /  same network name'),
    rows.map(row => h('article',{class:'op-policy'},
      h('b',{},row.name + ' · ' + (row.air?'On air':'Recovered')),
      h('samp',{},'BSSID   ' + row.bssid))),
    tag('Physical check  /  facilities'),
    rows.map(row => h('article',{class:'ac-radio'},
      h('strong',{},row.tag),
      h('div',{},h('samp',{},'Radio   ' + row.bssid),h('samp',{},'Wired   ' + row.uplink)),
      button('Collect ' + row.tag,()=>act('collect',row.tag),'small',{'data-pl':row.tag,disabled:!row.air}))),
    note(state.isolated ? 'The spare’s switch port is disabled. Check the air again.' :
      'Match the tag to the Ethernet address. Use show mac address-table dynamic vlan ' + eng.s.params.vlans.guest + ' at ACCESS-SW to find its port.'),
  ];
}

function certificates(eng) {
  const error = badgeChecks(eng).error;
  const active = eng.s.badges.config.bundle;
  const errors = {name:'Hostname mismatch',expired:'Validity period ended',untrusted:'Untrusted issuer'};
  return [lane('In service · ' + active,!error,errors[error] || 'Identity accepted'),
    tag('Sealed service bundles'),
    h('div',{class:'ac-bundles'},Object.entries(BUNDLES).map(([code,b])=>
      h('div',{class:active===code?'selected':''},h('strong',{},code),
        h('samp',{},b.name),h('span',{},b.issuer),h('span',{},b.expired?'Expired':'Current')))),
    note('Compare the requested name from the ticket with each certificate. Installing a bundle changes the service for everyone.')];
}

export class BadgePanel extends IncidentPanel {
  constructor(app) {
    super(app,'badges',app.eng.s.badges);
    this.paint();
  }

  facts() {
    const s = this.app.eng.s;
    return sheets(s)[this.p.phase];
  }

  instrument() {
    const {app,p:b} = this,eng = app.eng;
    const fields = Object.entries(BADGE_CONTROLS[b.phase]).map(([key,values]) => [
      key,labels[key],h('select',{id:'op-'+key},values.map(value=>h('option',{value,selected:b.config[key]===value},
        key==='bundle' ? 'Bundle ' + value + ' · ' + BUNDLES[value].name : choices[key]?.[value] || value)))]);
    const desk = [radiusDesk,roleDesk,kits,radios,certificates][b.phase];
    return [
      h('div',{class:'fd-meterhead'},h('h3',{},titles[b.phase]),tag('Live  /  ' + (b.phase===3?'Lobby':APP))),
      desk(eng,(k,v)=>this.act(k,v)),
      fields.length ? this.settings(b.config,fields) :
        buttons(button('Go to ACCESS-SW',()=>this.go('ACCESS-SW'),'small',{'data-pl':'switch'})),
    ];
  }

  act(key,value) {
    const {app} = this;
    if (app.scene || app.campaign?.st.phase === 'complete') return;
    let message;
    if (key === 'collect') {
      if (!collectRadio(app.eng,value)) {
        this.note.textContent = value==='HM-21' ?
          'Crew check stopped the request. HM-21 is on the active installation order.' :
          'Isolate the confirmed wired port before the crew collects this unit.';
        return;
      }
      message = 'The crew has signed in the spare. Repeat the survey.';
    } else if (key === 'apply') {
      if (!configureBadges(app.eng,this.draft())) { this.note.textContent = 'Settings already active.'; return; }
      message = 'Policy applied. Read the live results and repeat the checks.';
    } else {
      if (this.pending?.()) { this.note.textContent = 'Apply or reset the form before checking the policy.'; return; }
      const result = accessTest(app.eng,key);
      if (!result) return;
      message = result.value;
    }
    app.touchedNetwork();
    app.evaluate('action');
    if (!app.scene) this.paint(message);
  }

  live() {
    const flow = this.app.eng.s.flowState.badges;
    return {text:'Access   /   ' + flow.detail,up:flow.ok};
  }
}
