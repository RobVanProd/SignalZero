import { parseIp } from '../engine/ipv4.js';
import { BENCH } from './bench.js';
import { healthUrl } from './service-bench.js';
import { changePlan, changeReading, WINDOW_FAULTS, windowReport } from './change-bench.js';
import { change, enable, end, fresh, ladder, line, question, reading, rotateCase } from './lesson-prompts.js';

const cmd=(text,...words)=>line('R1',text,...words);
const lists=cmd('show access-lists',['access-lists','Read which source each numbered list permits. Anything else is denied at the end of the list.']);
const show = config => cmd('show '+config+'-config | section line vty',
  [config+'-config',config==='running'?'Settings in force right now.':'Saved settings used at the next start.'],
  ['| section','Print the selected heading and its indented lines.'],['line vty','The virtual terminals for remote sessions.']);
const running=show('running'),saved=show('startup');
const save=cmd('copy running-config startup-config',['copy','Copy the whole configuration. Check the source first.'],
  ['running-config','From the current settings'],['startup-config','To the saved startup file']);
const vty=cmd('line vty 0 4',['line vty','Select the remote terminal lines. You are working over a separate local console.'],['0 4','The five lines on this router.']);
const source=n=>cmd('access-class '+n+' in',['access-class','Enforce an existing list on remote terminal connections.'],
  [n,'List permitting the new operator’s address.'],['in','Check sessions coming in to this router.']);
const service=site=>{
  const {clerk}=changePlan(site);
  return line(clerk,'curl -i '+healthUrl(BENCH[site]),['-i','Show HTTP status as well as the page.'],
    [clerk,'This desk still needs normal application traffic even without management rights.']);
};
const plan=site=>{
  const {ticket,operator,clerk}=changePlan(site), v=BENCH[site];
  return [
    [ticket,'Change remote access on R1 ('+v['R1-lan']+') using its local console. Only line vty 0 4 is in scope.'],
    ['Operator',operator+' · '+v[operator]+' · Allow SSH only. Use the existing source list for this address.'],
    ['Clinic desk',clerk+' · '+v[clerk]+' · Refuse this source at the remote lines. Keep the health page working.'],
    ['Service',healthUrl(v)],['Handover','Test the live router. Save only the tested policy. Rehearse startup on a copy.'],
  ];
};
const current=(c,type,key,value,boot=false)=>c.events.findLast(e=>e.type===type && e[key]===value &&
  e.changeSeq===c.eng.s.changeSeq && (!boot || e.saves===c.eng.s.changeOrder.saves));
const read=(c,what)=>current(c,'window-read','what',what,what==='saved');
const action=(c,what)=>current(c,'window-action','action',what,what==='boot');
const oldDesk=e=>e?.calls?.['PC-A']==='offered' && e.calls['PC-B']==='filtered';
function page(c) {
  const {clerk}=changePlan(c.eng.s.bench);
  return reading(c,'Health page · HTTP 200',clerk,'http',e=>e.url===healthUrl(c.v),
    e=>e.status===200 && e.ip===parseIp(c.v.SRV) && !e.insecure,
    'Use the clinic URL on the desk that must lose management access. Check that the page has a valid service identity.');
}

// A change to running config expires all samples. A save without a live
// change expires only evidence which depends on the file it replaced.
export function changeProof(c) {
  const report=windowReport(c.eng);
  const check=(label,type,key,value,ok,tip,boot=false)=>{
    const row=reading(c,label,'R1',type,e=>e[key]===value,ok,tip);
    if (boot && !current(c,type,key,value,true) && row.state!=='pending') return {...row,state:'stale',detail:null};
    return row;
  };
  const lookup=(label,what,ok,tip)=>check(label,'window-read','what',what,()=>ok,tip,what==='saved');
  const scope='The change includes settings outside the approved lines. Reverse those edits or reset the bench.';
  return [
    lookup('Both source lists','lists',report.inScope,scope),
    lookup('Live VTY section','running',report.liveOK,report.inScope?'Compare the permitted address and input transports with the ticket.':scope),
    check('Call both desks','window-action','action','call',e=>e.ok,'Only the operator should reach the sign-in prompt. The other source needs an explicit policy check.'),
    page(c),
    lookup('Saved VTY section','saved',report.bootOK,report.savedScope?'Read the settings used after a restart. Compare them with the approved policy.':scope),
    check('Rehearse startup','window-action','action','boot',e=>e.ok && report.bootOK && report.liveOK,
      report.inScope && report.savedScope?'The live and saved policy must both meet the ticket. Compare the two sets of desk calls.':scope,true),
  ];
}
const ready=c=>changeProof(c).every(x=>x.state==='pass');
export function releaseNotes(c) {
  const review=c.eng.s.changeOrder.release;
  if (!review) return [];
  const missing=[
    !review.captured && 'capture a rollback copy before the first edit',
    !review.policy && 'inspect the approved live VTY lines',
    !review.calls && 'verify both remote connections',
    !review.service && 'test the clinic desk’s page',
  ].filter(Boolean);
  return [missing.length ? 'The repair works. On the next change, do these checks before the first save. '+missing
    .map(text=>text[0].toUpperCase()+text.slice(1)+'.').join(' ') :
    'Before saving, you kept a rollback copy, checked the live lines, tested both remote connections and confirmed the clinic still had service.'];
}
const verification=site=>'Read both access lists and the live and saved VTY sections. In Change window call both desks and rehearse startup. On '+changePlan(site).clerk+' run curl -i '+healthUrl(BENCH[site])+'.';
const reasons={
  'old-list':'The live filter still let the retiring desk reach SSH. Its number referred to the old address.',
  'both-desks':'Both sources reached SSH. An unattached list does nothing, even if its rules look correct.',
  'ssh-off':'Neither source could reach the SSH service. Disabling the transport affected management while normal forwarding continued.',
  'left-open':'An SSH test alone could not expose the additional Telnet setting. The allowed input list included another protocol.',
  'boot-only':'The live transfer had already worked. The saved section named the old source, so the change would disappear on restart.',
};
function reveal(site,fault) {
  const {approved}=changePlan(site);
  return reasons[fault]+' On R1 use enable and show access-lists. '+
    (fault==='boot-only'?'Leave the live settings in place. ':'Use configure terminal, line vty 0 4, '+
      (['old-list','both-desks'].includes(fault)?'access-class '+approved+' in':'transport input ssh')+' and end. ')+
    'Read show running-config | section line vty. Check both desks and the page. Use copy running-config startup-config, press Enter at the file name, then use show startup-config | section line vty. '+verification(site);
}
function makeTransfer(site,fault) {
  return {
    id:'transfer',kind:'task',support:'independent',diagram:'docs',fresh:fresh(site,'transfer'),focus:'R1',
    title:'Release the console at '+BENCH[site].name,
    ticket:'A second shift took over remote management. Audit found one discrepancy. Reconcile it before the morning restart.',
    body:['A local console is available. Use the existing lists. Compare both desks and the saved policy before deciding what to change.'],
    goal:verification(site),proof:changeProof,done:ready,review:releaseNotes,
    learned:['You verified the authorized source, rejection of the other desk, normal forwarding and the policy for the next start.'],
    explain:{q:'Which observation revealed the discrepancy? Explain why a working SSH session alone could have given you false confidence.'},
    check:{q:'What was wrong when you arrived?',options:Object.entries(WINDOW_FAULTS).map(([id,text])=>({text:text+'.',fault:id,why:reasons[fault]}))},
    reveal:{[fault]:reveal(site,fault)},
  };
}

export const CHANGE_REMEDIES = {
  'window-scope':{title:'Who is the destination?',body:[
    'A remote console session ends on the router. A clinic request goes through the router to SRV. A VTY access-class checks the source of a remote session. It leaves forwarded traffic alone.',
    'Test an expected acceptance and an expected refusal. Either one by itself can be misleading.',
  ]},
  'window-copy':{title:'Which copy was tested?',body:[
    'Running configuration is the policy operating now. Startup configuration is the saved policy loaded later. They can disagree even when the service works.',
    'Keep a rollback copy. Test live, save the approved change, then read and rehearse the saved policy.',
  ]},
};
export const CHANGE_LESSON={
  id:'L12',code:'APPRENTICESHIP · LESSON 12',service:'change',short:'Changes',title:'Keys for the morning',
  subtitle:'Plan, reverse and verify a change to remote management',minutes:25,prepares:['M12','M50','M52'],
  objectives:['3.1','3.5','4.3','5.1'],objectiveNotes:{
    '3.1':'Scope, rollback, running and startup configuration','3.5':'Local console and in-band SSH',
    '4.3':'Apply a source filter to management only','5.1':'Verify permissions and check for collateral outages',
  },
  plan,read:changeReading,faults:Object.keys(WINDOW_FAULTS),cases:WINDOW_FAULTS,draw:rotateCase(['C','D'],WINDOW_FAULTS),makeTransfer,
  steps:[
    {
      id:'intro',kind:'explain',title:'Two jobs for one router',fresh:fresh('A'),
      body:['R1 carries clinic requests between networks. It also accepts remote administration over Secure Shell (SSH). Those requests end on R1 itself. A technician starting an SSH session sees a sign-in prompt only if the service and source policy allow it.',
        'The operator is moving from PC-A to PC-B. Your change order covers only R1’s virtual terminal lines (VTY). You have a separate local console on R1. It stays available even if the remote service fails.',
        'First establish who can connect. Preserve a way back, try the change, test both desks and make sure tomorrow’s router starts with the same protection.'],
    },
    {
      id:'baseline',kind:'task',title:'Read the existing permissions',support:'guided',focus:'R1',
      body:['A standard access control list (ACL) checks the source IPv4 address. A permit for one desk is followed by an implicit denial of unmatched sources. The access-class line chooses which list to apply.',
        'Find PC-A in the lists. Look for its list number in both configurations. Running is live now. Startup is the saved copy. The desk test makes two fresh connections and stops before requesting credentials.'],
      commands:[enable('R1'),lists,running,saved],
      goal:'On R1 read both lists and both VTY sections. In Change window use Call both desks. Look for one SSH prompt and one policy refusal.',
      done:c=>read(c,'lists') && read(c,'running') && read(c,'saved') && windowReport(c.eng).original && oldDesk(action(c,'call')),
      learned:['List 23 permits the source 192.168.10.11. List 36 exists, but its desk cannot get in while the VTY lines still name 23.'],
    },
    {
      id:'capture',kind:'task',title:'Keep the way back',support:'guided',
      body:['Before a change, agree on the scope and a reason to roll back. During this rehearsal, if neither desk reaches SSH, stop and restore the captured lines from the local console.',
        'This exercise captures just the lines you can change. In production, use an approved configuration archive and a recovery path you have already tested.'],
      goal:'Open Change window and capture the current VTY section. Check the list number in the rollback copy.',
      done:c=>action(c,'capture')?.ok && c.eng.s.changeOrder.checkpoint?.acl==='23' && windowReport(c.eng).original,
      learned:['The checkpoint is separate from both live and startup settings. Saving a later change cannot overwrite this copy.'],
    },
    {
      id:'stop',kind:'task',title:'Rehearse losing remote access',support:'guided',
      body:['On this practice router only, disable incoming VTY transports. Leave the startup file alone. If all remote access fails, the rollback condition has been met.'],
      predict:question('What should happen to the clinic page on PC-A?','It should still work.','It should stop because SSH stopped.',
        'The web traffic is forwarded to SRV. The transport command governs connections that end on R1’s virtual lines.',0,'window-scope'),
      commands:[...change('R1'),vty,cmd('transport input none',['transport input','Choose allowed remote protocols.'],['none','Close remote lines for this rollback exercise.']),end('R1'),service('A')],
      goal:'Disable incoming VTY transports. Test the clinic page on PC-A. In Change window call both desks again.',
      done:c=>action(c,'call')?.calls['PC-A']==='refused' && action(c,'call')?.calls['PC-B']==='refused' && page(c).state==='pass',
      learned:['Both SSH calls failed. The page still returned HTTP 200. A working application says very little about who can manage the router.'],
    },
    {
      id:'reverse',kind:'task',title:'Act on the rollback condition',support:'guided',
      body:['Use the independent local console. Roll back only the live VTY section. A fresh call from each desk tells you whether the original policy is working again.'],
      goal:'In Change window choose Restore checkpoint, then Call both desks.',
      done:c=>action(c,'rollback') && windowReport(c.eng).original && oldDesk(action(c,'call')),
      learned:['PC-A can reach the sign-in prompt again. PC-B is refused by policy. You can now try the approved transfer.'],
    },
    {
      id:'switch',kind:'task',title:'Move management to PC-B',support:'guided',
      body:['List 36 already permits the new desk at 192.168.10.12. Apply it on the remote lines. Keep SSH as the only transport. The former operator still needs the clinic page.'],
      predict:question('If PC-B reaches the sign-in prompt, what else should you check?','Nothing. PC-B was the new operator.','PC-A must lose remote access and keep the clinic page.',
        'PC-B would also succeed with no source filter. Check both sides of the permission boundary and confirm normal service.',1,'window-scope'),
      commands:[...change('R1'),vty,source('36'),end('R1'),running,service('A')],
      goal:'Apply list 36. Read the live lines. Call both desks in Change window and check PC-A’s health page. Hold off on saving.',
      done:c=>windowReport(c.eng).liveOK && !windowReport(c.eng).bootOK && read(c,'running') && action(c,'call')?.ok && page(c).state==='pass',
      learned:['Changing the VTY source rule moved management to PC-B without taking ordinary access away from PC-A. Only the live router changed.'],
    },
    {
      id:'restart',kind:'task',title:'Look past the end of the shift',support:'guided',
      body:['A restart normally loads startup-config. The rehearsal loads just its VTY section on an isolated copy, with the other configuration checked against the order. It then repeats both desk calls.'],
      predict:question('Who reaches SSH if the router restarts now?','PC-A, the previous operator.','PC-B, the current operator.',
        'The saved VTY section still selects list 23. A live test cannot prove that the saved configuration is current.',0,'window-copy'),
      goal:'Read the saved lines. In Change window choose Rehearse startup and compare the two rows. Do not save yet.',
      commands:[saved],done:c=>read(c,'saved') && oldDesk(action(c,'boot')) && windowReport(c.eng).liveOK,
      learned:['The copy returned management to PC-A. The live router still accepts only PC-B. Treat disagreement like this as a fault even when no one has complained.'],
    },
    {
      id:'commit',kind:'task',title:'Save the tested change',support:'guided',
      body:['Copying the running configuration replaces the whole startup file. The copy asks for a file name. Press Enter to take startup-config. Confirm that your changes are within scope first. Read back the saved section and repeat the rehearsal.'],
      commands:[save,saved],goal:'Save on R1. Check the new startup section, then rehearse it on a copy in Change window.',
      done:c=>read(c,'saved') && windowReport(c.eng).liveOK && windowReport(c.eng).bootOK && action(c,'boot')?.ok,
      learned:['The saved file names list 36. A fresh test using that policy agrees with the live desk calls. The handover can go ahead.'],
    },
    {
      id:'audit',kind:'task',title:'One success too many',support:'supported',fresh:fresh('P','both-desks'),
      ticket:'The next clinic reports that its operator can get in. Check whether anyone else can.',
      body:['The operator and list numbers differ at this site. Compare the plan, both lists and the active lines. Prove the problem before editing.'],
      goal:'Read both access lists and the active VTY section on R1. In Change window call both desks before making changes.',
      hints:ladder('An access list has to be applied to do its job.','Look for an access-class under line vty 0 4.',
        'On R1 use enable, show access-lists and show running-config | section line vty. In Change window call both desks.'),
      done:c=>read(c,'lists') && read(c,'running') && Object.values(action(c,'call')?.calls || {}).filter(s=>s==='offered').length===2,
      learned:['Both desks reached SSH. Two access lists were present, but neither one was attached to the lines.'],
    },
    {
      id:'secure',kind:'task',title:'Close the extra path',support:'supported',proof:changeProof,review:releaseNotes,
      body:['Capture the current lines for recovery. Restore the approved source filter using the plan. Verify the live service before saving. Read back the file and rehearse the saved policy.'],
      goal:verification('P'),hints:ladder('Match the permitted source to the operator’s IP address.','List 54 permits PC-A. Apply it only to incoming remote sessions.',reveal('P','both-desks')),
      done:ready,learned:['PC-B retains access to the health page. Only PC-A can start remote management before and after the rehearsal.'],
    },
    makeTransfer('C','boot-only'),
  ],
  summary:['Check the approved source and the transport. Test what should be denied as well as what should work.',
    'Keep independent console access and a rollback point. Identify the condition that triggers recovery before starting.',
    'Verify live, review the whole change, then save. Repeat the tests against the saved policy.'],
};
