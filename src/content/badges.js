import { cli } from './faults.js';
import { serviceMission, deskTest } from './service-wall.js';
import { CLINIC, ROTA, ROUNDS, STAFF, NURSE, badgeChecks } from '../engine/badges.js';
import { beginBadges, configureBadges, collectRadio, matrix } from '../game/badges.js';

const check = (...args) => deskTest('access-test',...args);
const url = path => 'https://' + CLINIC + path;
const request = (where,path,status,how) => ({where,cmd:'curl -i ' + url(path),how,
  match:e => e.type === 'http' && e.host === where && e.url === url(path) && !e.insecure && e.access?.logged && e.status === status});
const rota = request(STAFF,ROTA,200,'Read the HTTP status line. A new staff request should return 200 and produce a record.');
const rounds = request(NURSE,ROUNDS,200,'From the nurse station, confirm HTTP 200 for rounds.');
const protectedService = {label:'Clinic policy and staff access both work',check:e => e.s.flowState.badges.ok};
const sw = 'ACCESS-SW';
export const ISOLATE = ['interface g0/11','shutdown','end'];

export const BADGES = [
  {
    title:'THE MISSING RECEIPT',code:'RADIUS · ACCOUNTING',primer:'F28',objectives:['1.4','3.2','4.1','4.3','5.3'],
    brief:'The clinic health page loads. The staff rota reports that sign-in is unavailable. The access desk also stopped receiving records after the gateway was replaced.',
    task:'Reconnect the clinic access gateway to the identity and accounting services. Prove both a staff request and its receipt.',
    prompt:'A sign-in succeeds but there is no record of the session. Which part of authentication, authorization and accounting should you check first?',
    inspect:[STAFF,rota.cmd,'Compare the rota with the public health check'],
    observation:'The gateway reported an unavailable identity service. Authentication requests went to the accounting port and accounting records went to the authentication port.',
    problem:'The gateway had the two RADIUS destination ports reversed.',
    why:'Authentication checks identity. Authorization decides what an identity can do. Accounting records what happened. The gateway here acts as a RADIUS client on behalf of a managed session. A successful login does not guarantee an accounting record arrived.',
    fixTitle:'Reconnect both RADIUS services',
    walkthrough:'Match the gateway functions to the server sockets. Apply one change, check whether a user can sign in, then look for an accounting receipt.',
    adjust:'At the access gateway set authentication to UDP 1812 and accounting to UDP 1813. Apply both settings.',
    tryIt:'Fix only authentication first. Compare the HTTP response with the accounting result. On CORE-SRV, ss -ulnp lists the sockets.',
    goals:[protectedService],
    tests:[rota,check('audit','Check accounting','Send a managed request and check for its grant in the server journal.')],
    real:'Use a managed test identity. Verify an authorization decision and its accounting record at the receiver.',
    win:'The roster opens again and the server recorded the visit.',
  },
  {
    title:'TWO DESKS, TWO KEYS',code:'ROLE-BASED ACCESS',primer:'F59',objectives:['4.1','4.3','5.3','5.5'],
    brief:'The ward cannot read its rounds. Reception sees a page it should never have seen. Both desks need access to the staff rota.',
    task:'Assign the smallest suitable roles. Let the ward read rounds, keep reception out and allow neither desk to publish.',
    prompt:'The nurse gets HTTP 403 from the correct application. What does that tell you about the path to the server?',
    inspect:[NURSE,rounds.cmd,'Read the response from the protected page'],
    observation:'The nurse signed in but received HTTP 403. Reception was allowed to read rounds and had publishing rights.',
    problem:'The ward had the reception role and reception had inherited a lead role.',
    why:'Role-based access control assigns permissions by job. Give each worker only the rights the job requires. A 403 response from this gateway means sign-in succeeded and policy refused the action. A connection failure cannot prove that policy made the right decision.',
    fixTitle:'Restore the access matrix',
    walkthrough:'Read each row of the permission table. Choose the smallest roles that meet the ticket. Apply the change. Read the actual HTTP codes in all six cells.',
    adjust:'Give STAFF-LAPTOP the Reception role and NURSE-STATION the Ward reader role. Neither desk needs Ward lead.',
    tryIt:'Compare rounds with the rota. An unavailable sign-in or a blocked connection would hide a permission error.',
    goals:[{label:'All six role decisions match the access request',check:e => badgeChecks(e).roles && matrix(e).every(r=>r.ok)},protectedService],
    tests:[rounds,request(STAFF,ROUNDS,403,'From reception, expect HTTP 403. A timeout or failed sign-in does not establish a role denial.'),
      check('matrix','Test six decisions','Confirm the allowed and denied actions on both managed sessions.')],
    real:'Test a read, a restricted action and an account with fewer privileges. Match each response to the expected permission and the audit trail.',
    win:'The ward can read rounds. Reception and the publishing control remain separate.',
  },
  {
    title:'THE LOST SATCHEL',code:'MFA · SESSION REVOCATION',primer:'F73',objectives:['3.1','4.1','4.2','4.3'],
    brief:'A staff member reported a missing kit with a badge and a signed-in tablet. A replacement kit arrived. The help desk set up two secrets and called that two factors.',
    task:'Revoke the missing badge and close its active session. Keep the replacement signed in using two different factor types.',
    prompt:'A badge can no longer start a new sign-in. What else needs checking if a tablet in the same missing kit was already signed in?',
    inspect:[STAFF,rota.cmd,'Check the replacement session'],
    observation:'The replacement failed with 401. Two secrets were both knowledge factors. The registry still showed the missing badge and its earlier session as valid.',
    problem:'The previous kit retained access and the replacement did not meet the two-factor requirement.',
    why:'A secret is something you know. A registered device is something you have. Two secrets are one factor type. Revoking a badge can stop new sign-ins while an existing session remains usable until it expires or is ended. Check both records.',
    fixTitle:'Retire the missing kit',
    walkthrough:'Match the serial on the loss report to the active session. Limit both actions to the affected kit. Choose independent factor types for its replacement.',
    adjust:'Choose Missing kit only for revocation and session closure. Pair a password with a hardware key, or a PIN with a badge.',
    tryIt:'Revoke only the missing badge. Read the session column and consider how much access remains. Test the replacement separately.',
    goals:[{label:'Only the missing kit has lost both badge and session access',check:e => badgeChecks(e).lost && badgeChecks(e).active},protectedService],
    tests:[check('revoke','Check the registry','Look for a closed old session and revoked badge with a working replacement.'),rota],
    real:'Follow the loss reporting procedure, preserve session identifiers and revoke affected access. Validate replacement enrollment and review recent use.',
    win:'The missing kit has no active access. The replacement opens the staff rota.',
  },
  {
    title:'THE SECOND ANTENNA',code:'RADIO INVENTORY · CONTAINMENT',primer:'F58',objectives:['2.3','3.1','4.2','4.3','5.5'],
    brief:'The lobby survey shows two radios using the guest network name. Only one has an active installation order. A spare was plugged into the wall after a demonstration.',
    task:'Match the unapproved radio to its wired port. Disable that jack and have the facilities crew recover the unit. Keep the guest portal available.',
    prompt:'Two transmitters advertise the same network name. What evidence could distinguish an approved second access point from a rogue one?',
    inspect:[sw,'show mac address-table dynamic vlan 30','Locate the wired address on the guest VLAN'],
    observation:'The crew recorded an extra transmitter and its wired MAC on ST-19. The switch learned that wired address on Gi0/11. The unit had a separate power supply.',
    problem:'A demonstration access point remained connected without approval.',
    why:'The SSID is the network name. A BSSID identifies a radio interface in this survey. The Ethernet interface uses a different MAC. Match both using the inventory and physical inspection. An unauthorized AP is a risk even when there is no evidence of malicious intent.',
    fixTitle:'Isolate the confirmed port',
    walkthrough:'Read the address pair from the crew sheet. Find the wired address in the switch table. Disable just that access port, then request collection of the unapproved unit.',
    adjust:'At ACCESS-SW enter configuration mode, interface g0/11, shutdown and end. Request collection of ST-19. Check the survey and guest page again.',
    tryIt:'After shutting the Ethernet port, repeat the survey. Independent power can keep the radio advertising.',
    goals:[{label:'The unapproved wired port is administratively isolated',check:e=>badgeChecks(e).isolated},
      {label:'The spare is recovered and the authorized portal is online',check:e=>badgeChecks(e).air && e.s.flowState.guest.ok},protectedService],
    tests:[check('survey','Repeat survey','Confirm one authorized radio still advertises the guest name.'),
      {where:'GUEST-KIOSK',cmd:'curl https://portal.example.net/',how:'Request the public page from the authorized wireless kiosk.',
        match:e=>e.type==='http' && e.host==='GUEST-KIOSK' && e.url==='https://portal.example.net/' && e.status===200 && !e.insecure}],
    real:'Correlate approved inventory, a site survey, switch records and physical inspection before isolating a port. Preserve the record of the equipment recovered.',
    win:'The spare is back with facilities and the lobby stayed online.',
  },
  {
    title:'THE NAME ON THE SEAL',code:'HTTPS · SERVICE IDENTITY',primer:'F05',objectives:['1.4','4.1','4.3','5.3','5.5'],
    brief:'The correct address answers. Every desk still stops before the clinic page loads. The service team changed the certificate bundle overnight.',
    task:'Choose a current, trusted bundle covering the clinic hostname. Verify the replacement from a managed desk and the identity monitor.',
    prompt:'TCP connects to the correct address, then the client reports a certificate name mismatch. What should you compare with the name in the URL?',
    inspect:[STAFF,'curl -v ' + url(ROTA),'Find the last successful step'],
    observation:'The TCP connection succeeded. The certificate covered *.example, which is one label short of clinic.ops.example.',
    problem:'The clinic offered a certificate for a different name pattern.',
    why:'A TLS client checks the requested host against the certificate’s subject alternative names. A wildcard covers one leftmost label in this model. The validity period and trust path must also pass. A record in DNS and an open TCP port cannot establish the identity of an HTTPS service.',
    fixTitle:'Match the approved service',
    walkthrough:'Compare the labels in the hostname with each subject alternative name. Rule out an expired bundle and a staging issuer. Deploy one suitable bundle.',
    adjust:'Use bundle D for the exact name or E for the one-label wildcard under ops.example. Keep validation enabled.',
    tryIt:'Compare the name error with the errors a staging issuer and an expired bundle produce. All three happen before an HTTP status.',
    goals:[{label:'Service identity matches the clinic name, date and issuer',check:e=>!badgeChecks(e).error},protectedService],
    tests:[check('chain','Check identity','Run the trust checks and a fresh protected request.'),rota],
    real:'Confirm the full hostname and time. Ask the authorized service owner to check the names, issuer path, validity and renewal record.',
    win:'Every clinic desk recognizes the service again.',
  },
].map((t,phase)=>({...t,phase,id:'M'+(51+phase)}));

export function repairBadges(eng) {
  switch (eng.s.badges.phase) {
    case 0: return configureBadges(eng,{auth:1812,acct:1813});
    case 1: return configureBadges(eng,{staff:'front',nurse:'ward'});
    case 2: return configureBadges(eng,{revoked:'previous',closed:'previous',factors:'key'});
    case 3:
      cli(eng)(sw,'enable','conf t','interface '+eng.s.links['lobby-extra'].a.port,'shutdown','end');
      return collectRadio(eng,'ST-19');
    case 4: return configureBadges(eng,{bundle:'D'});
  }
}

export const badgeMission = serviceMission('badges','Access',9,beginBadges,repairBadges);
