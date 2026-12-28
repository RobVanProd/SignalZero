import { BENCH } from './bench.js';
import { identityKit,identityRead,clinicRoles } from './identity-bench.js';
import { fresh,line,ladder,question,reading } from './lesson-prompts.js';
import { assignment,current,passed } from './workshop-case.js';
import { ROTA,ROUNDS,badgeChecks } from '../engine/badges.js';

const url=(site,path)=>'https://'+clinicRoles(site).name+path;
const a=clinicRoles('A');
const visit=(host,path)=>line(host,'curl -4 -i '+url('A',path),['curl','Use the managed session of '+host+'.'],['-4','Use IPv4.'],
  ['-i','Include the HTTP status.'],[path,path===ROTA?'See the rota. Both groups need this.':'See ward rounds. Only the ward desk needs this.']);
const journal=line('AUTH','journalctl -u freeradius',['journalctl','Read events on the accounting server.'],
  ['-u freeradius','Restrict the output to the RADIUS service. Check the client, action, decision and current revision.']);
const site=c=>c.eng.s.badges.site;
const trial=(c,key)=>current(c,'access-test',e=>e.test===key);
const request=(c,host,path)=>current(c,'http',e=>e.host===host && e.url===url(c.eng.s.bench,path) && !e.insecure);
const rota=c=>request(c,site(c).staff,ROTA);
const receipt=c=>current(c,'receipt-read')?.seq>rota(c)?.seq;
const signed=c=>rota(c)?.status===200 && rota(c).access?.logged && receipt(c);
const plan=variant=>{
  const r=clinicRoles(variant);
  return [
    ['Portal',r.name+' on SRV '+BENCH[variant].SRV+' · District CA, valid dates, exact name or matching one-label wildcard.'],
    ['Reception',r.staff+' · /rota only. The employee’s old kit is missing. Revoke its badge and close its session. Keep the replacement active with two distinct factor types.'],
    ['Ward',r.nurse+' · /rota and /rounds. Neither desk may publish. Keep all denials in the accounting log.'],
    ['Identity','SRV sends RADIUS requests to AUTH '+r.addr+'. Authentication on UDP 1812. Accounting on UDP 1813.'],
    ['Requests',r.staff+' opens '+url(variant,ROTA)+'. Both desks try '+url(variant,ROUNDS)+'. Keep certificate checks enabled.'],
  ];
};
function status(c,host,path,code){
  return reading(c,path+' · '+code,host,'http',e=>e.url===url(c.eng.s.bench,path),
    e=>e.status===code && !e.insecure && e.access?.logged,
    'Check the secure name, managed session, role and accounting receipt.');
}
export function identityProof(c) {
  const {staff,nurse}=site(c);
  const evidence=(key,label,why)=>reading(c,label,'AUTH','access-test',e=>e.test===key,e=>e.ok,why);
  return [
    evidence('chain','Certificate and service name','Compare dates, trusted issuer and exactly which names the certificate covers.'),
    evidence('revoke','Old and replacement kits','Check both revocation settings and the factor types.'),
    evidence('matrix','Six decisions with receipts','Read the expected grants and denials for both roles.'),
    status(c,staff,ROTA,200),status(c,staff,ROUNDS,403),status(c,nurse,ROUNDS,200),
    reading(c,'Current reception receipt','AUTH','receipt-read',()=>true,()=>receipt(c),
      'Read the current FreeRADIUS journal after the reception desk requests its rota.'),
  ];
}
const done=c=>passed(identityProof)(c) && badgeChecks(c.eng).ok;
const goal=variant=>{
  const {staff,nurse}=clinicRoles(variant);
  return 'In Access desk verify certificate, both kits and permissions. On '+staff+' request '+url(variant,ROTA)+'. On '+staff+' and '+nurse+' request '+url(variant,ROUNDS)+'. Read the accounting journal on AUTH.';
};
const failures={
  silent:['The accounting request went to the login port.','A user can be allowed in without an accounting record. Authentication and accounting use different UDP ports.'],
  login:['Sign-in was sent to the accounting port.','A listener on UDP 1813 cannot process a RADIUS access request. Check authentication separately.'],
  swapped:['Reception and ward roles were reversed.','Both sessions can be authentic while the two sets of permissions belong to the wrong desks.'],
  lead:['The ward desk could publish.','A lead can publish. This desk only needs rota and rounds. Test prohibited actions too.'],
  pin:['Both checks were knowledge factors.','A password and a PIN are both things you know. The replacement needs two factor types.'],
  open:['The previous session was still active.','Revocation prevents reuse of a badge. It may leave an existing session running.'],
  lockout:['The replacement was revoked too.','Removing both kits denies the missing kit but also interrupts the legitimate user.'],
  expired:['The service certificate had expired.','A correct name and a known issuer are insufficient once validity ends.'],
  trust:['The clients did not trust the issuer.','A certificate for the correct name still needs to be issued by a trusted authority.'],
  name:['The wildcard did not match this many labels.','A single wildcard replaces one label only. It cannot replace two labels before the suffix.'],
  review:['The certificate expired and reception had ward access.','A certificate failure can hide a permission error. Test allowed and forbidden actions after service returns.'],
  handover:['Accounting and old-session closure were both missing.','The journal and the session review cover independent obligations.'],
};
const fixRole='Give the reception desk Reception and the ward desk Ward reader.';
const fixKit='Revoke and close the missing kit only. Use PIN + badge or password + hardware key on the replacement.';
const fixCert='Choose a current District CA certificate covering the clinic name, D or E.';
const fixAuth='Set authentication to 1812 and accounting to 1813.';
const finals=assignment(failures,(variant,cause)=>{
  const fix={
    silent:fixAuth,login:fixAuth,swapped:fixRole,lead:fixRole,pin:fixKit,open:fixKit,lockout:fixKit,
    expired:fixCert,trust:fixCert,name:fixCert,review:fixCert+' '+fixRole,handover:fixAuth+' '+fixKit,
  };
  return {
    title:'The access review at '+BENCH[variant].name,ticket:'A lost kit has been replaced. Review the managed logins and prove effective privileges before the clinic opens.',
    body:['One or two controls are out of policy. Find them using both desk sessions. You can read the service plan throughout.'],
    goal:goal(variant),done,proof:identityProof,learned:['Both desks can do their jobs. Denials are recorded. The replacement works and the previous kit is retired.'],
    explain:'What failed, and how did you distinguish an identity, permission, accounting or trust failure? Cite one allowed action and one required refusal.',
    q:'Which finding accounts for the original results?',reveal:failures[cause][1]+' '+fix[cause]+' Apply settings. '+goal(variant)+' Use curl -4 -i with the URLs, then journalctl -u freeradius on AUTH.',
  };
});

export const IDENTITY_LESSON={
  id:'L21',code:'APPRENTICESHIP · LESSON 21',service:'identity',short:'Access',title:'Who signed the rota?',
  subtitle:'Separate sign-in, permissions and accounting',minutes:32,prepares:['M22','M51','M52','M53','M55'],
  objectives:['1.4','3.2','4.1','4.2','4.3','5.3','5.5'],objectiveNotes:{
    '1.4':'Separate requests to RADIUS authentication and accounting','3.2':'Find a matching access event in a remote journal',
    '4.1':'Authentication, authorization, accounting, roles and trust','4.2':'Respond to a missing badge and signed-in device',
    '4.3':'Two distinct factor types, least privilege and session termination','5.3':'Separate sign-in and policy faults from transport failures',
    '5.5':'Test HTTPS from the requester and inspect decisions at AUTH',
  },
  scope:'The two desktops represent different pre-enrolled sessions. The gateway on SRV consults AUTH over simulated UDP. Its policy and responses are examples for this clinic. Real RADIUS clients and web applications have different session and logging behavior. AUTH lists accounting events in its journal. A real FreeRADIUS server usually writes them to its own detail files. The certificate check uses stored name, issuer and validity metadata. No real credentials, certificate material or user records are present.',
  consoles:['AUTH','R1'],plan,kit:identityKit,read:identityRead,...finals,
  steps:[
    {
      id:'intro',kind:'explain',title:'A refusal worth keeping',fresh:fresh('A'),
      body:['Reception needs to see who is on duty. The ward desk also needs clinical rounds. Neither should be able to publish changes.',
        'Authentication establishes who is making the request. Authorization decides what they may do. Accounting records the outcome. These are the three parts of AAA.',
        'In this practice clinic the application on SRV contacts a RADIUS service on AUTH. Each desk already has a managed sign-in. The role assigned to it sets its permissions.'],
    },
    {
      id:'first',kind:'task',title:'Read a grant and a denial',support:'guided',
      body:['Ask for the rota and the rounds from reception. HTTP 200 means the request succeeded. Here a 403 is a refusal by the role policy. Compare the two decisions in the AUTH journal.'],
      predict:question('What should the receptionist see for ward rounds?','403. Reception does not need this permission.','200. An authenticated user should get every page.','Least privilege means giving this person the permissions needed for the job.'),
      commands:[visit(a.staff,ROTA),visit(a.staff,ROUNDS),journal],
      goal:'Read the rota and try the rounds from PC-A. Inspect the two decisions on AUTH.',
      done:c=>signed(c) && request(c,a.staff,ROUNDS)?.status===403 && current(c,'receipt-read')?.seq>request(c,a.staff,ROUNDS)?.seq,
      learned:['The same authenticated person got different answers for different actions. Both were recorded.'],
    },
    {
      id:'missing',kind:'task',title:'A missing receipt',support:'guided',fresh:fresh('A','silent'),
      body:['SRV sends authentication to UDP 1812 and accounting to UDP 1813. These are different conversations. A response on one port does not complete the other task.',
        'Try the allowed action again. Look for the new record before you touch any settings.'],
      predict:question('Can a user get HTTP 200 without a receipt?','No. Every application waits for accounting.','Yes, this clinic can grant access even if accounting fails.','The application’s decision and the accounting exchange have different results here.',1),
      commands:[visit(a.staff,ROTA),journal],goal:'Request the rota on PC-A. Read the accounting journal.',
      done:c=>rota(c)?.status===200 && !rota(c).access?.logged && current(c,'empty-journal')?.seq>rota(c).seq,
      learned:['The page arrived, but the journal had no record. The configured accounting port points at authentication.'],
    },
    {
      id:'audit',kind:'task',title:'Restore the audit trail',support:'guided',
      body:['Open Access desk. Keep Authentication on 1812 and change Accounting to 1813. Apply. Check sign-in, then make your own request and read AUTH.'],
      commands:[visit(a.staff,ROTA),journal],
      goal:'Correct the accounting destination. Use Test sign-in, request the rota and find the latest reception receipt.',
      done:c=>trial(c,'audit')?.ok && signed(c),
      learned:['The record names the desk, action, decision and current policy revision. A fresh record is better evidence than an old successful response.'],
    },
    {
      id:'positions',kind:'task',title:'A promotion by mistake',support:'guided',fresh:fresh('A','swapped'),
      body:['A role groups permissions for a job. Test both accounts against all three actions. The table checks rota, rounds and a harmless publish permission check. It never changes medical records.'],
      goal:'Use Test permissions in Access desk. Identify which desk gained a privilege it should lack.',
      done:c=>trial(c,'matrix')?.ok===false,learned:['Both desks can view the rota. Reception now has rounds while the ward cannot see them. Checking only the home page would have missed both errors.'],
    },
    {
      id:'roles',kind:'task',title:'Verify least privilege',support:'guided',
      body:['In Access desk set PC-A to Reception and PC-B to Ward reader. Apply and retest all permissions. Then compare the rounds page on both consoles.'],
      commands:[visit(a.staff,ROUNDS),visit(a.nurse,ROUNDS)],goal:'Correct both roles, repeat Test permissions and check rounds from each desk.',
      done:c=>trial(c,'matrix')?.ok && request(c,a.staff,ROUNDS)?.status===403 && request(c,a.nurse,ROUNDS)?.status===200,
      learned:['The ward role allows reading but prevents publishing. Giving both users the lead role would have granted too much.'],
    },
    {
      id:'kit',kind:'task',title:'The lost satchel',support:'guided',fresh:fresh('A','lost'),
      body:['An employee reported a missing badge and a signed-in tablet. Revoking the badge blocks its future use. An open session on the tablet is a separate concern.'],
      goal:'Check both kits in Access desk. Leave the current settings in place.',
      done:c=>trial(c,'revoke')?.ok===false,learned:['The old badge is valid and the session is active. The replacement alone cannot retire either one.'],
    },
    {
      id:'replace',kind:'task',title:'Keep the replacement working',support:'guided',
      body:['Revoke the missing badge and close the missing kit’s session. Keep the new kit active. Use two different factor types, such as a PIN you know and a badge you have.'],
      predict:question('Would a password and a PIN meet a two-factor requirement?','No. Both are things you know.','Yes. Two prompts are always two factors.','A second factor comes from a different category, such as possession of a registered device.'),
      goal:'Select Missing kit only in both scope fields. Use PIN + badge, apply and check both kits.',
      done:c=>trial(c,'revoke')?.ok,learned:['The old badge and session are retired. The authorized employee can still work with two different factor types.'],
    },
    {
      id:'seal',kind:'task',title:'The name before the login',support:'guided',fresh:fresh('A','name'),
      body:['During HTTPS setup the client checks the service certificate before sending the page request. A certificate must cover the name, be current and chain to a trusted issuer.',
        'Read the client error and inspect the certificate at Access desk. A wildcard covers a single label. *.example covers bench.example but leaves records.bench.example unmatched.'],
      commands:[visit(a.staff,ROTA)],goal:'Check the certificate in Access desk and try the rota from PC-A with normal verification.',
      done:c=>trial(c,'chain')?.ok===false && rota(c)?.stage==='tls',
      learned:['The connection stopped before an HTTP response. The error is about the service name, so changing user permissions would not help.'],
    },
    {
      id:'names',kind:'task',title:'Choose a valid certificate',support:'guided',
      body:['Open the inventory. Choose D, issued for the exact name, or E, a wildcard for one label before bench.example. Both come from District CA. Apply and verify the service again.'],
      commands:[visit(a.staff,ROTA)],goal:'Check the replacement certificate and request the rota with verification enabled.',
      done:c=>trial(c,'chain')?.ok && rota(c)?.status===200,
      learned:['The service now proves its name to the desktop. The client can continue to the application and its access policy.'],
    },
    {
      id:'retire',kind:'task',title:'Move the rota to a new site',support:'supported',fresh:fresh('P','rehearsal'),proof:identityProof,
      body:['Check the roster before working. The desk roles have moved. Retire the missing kit, restore a two-factor sign-in and check the identity of the service.'],
      goal:goal('P'),done,
      hints:ladder('A failed certificate can mask a sign-in problem. Check them separately.','PC-B now belongs to reception. Two knowledge checks are still just one factor.',fixCert+' '+fixKit+' Apply and run the three checks. Use curl -4 -i for each URL, then journalctl -u freeradius on AUTH.'),
      learned:['A trusted service, the right sessions and a working journal all contributed to this release.'],
    },
    finals.makeTransfer('C','handover'),
  ],
  summary:['Prove identity, permissions and accounting independently. A refusal can be the intended outcome.',
    'Separate old credentials from old sessions. Keep the authorized replacement usable.',
    'Verify the service name, issuer and dates before interpreting a web response.'],
};
