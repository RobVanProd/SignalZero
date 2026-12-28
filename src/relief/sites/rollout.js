// R81–R85. First boot, Inventory, Version history, Maintenance.
import { siteLab } from '../field.js';

export function rollout(n) {
  const { pick, next, read, plan, rotated }=siteLab(n);
  const serial=940+n, roles=['Desk','Transit','Storage'], place=pick(roles);
  const ids=rotated(['Z17','Z24','Z38'],Math.floor(n/3)+1);
  const profiles=roles.map((r,i)=>`${r} → ${ids[i]}`).join('\n');
  const intent=31+n, groups=['North','West','South'], group=pick(groups,2);
  const tier=pick(['Access','Spine','Border'],Math.floor(n/3));
  const nodes=Array.from({length:6},(_,j)=>({name:`Q${10+n+j}`,area:j===0||j===3||j===4?group:next(groups,group),
    layer:j===4?next(['Access','Spine','Border'],tier):tier,phase:j===3?'Hold':'Ready'}));
  const selectors=['Area','Area + role','Role + ready','Area + ready','Area + role + ready'];
  const apply=(s,d)=>(!s.startsWith('Area')||d.area===group)&&(!s.toLowerCase().includes('role')||d.layer===tier)&&(!s.includes('ready')||d.phase==='Ready');
  const old=120+n, current=old+1, change='CH-'+(100+n);
  const branches=['main','local copy','review/'+change,'review/CH-'+(99+n)];
  const files=['Golden','Production backup','Vendor defaults'];
  const code=60+n, newest=code+1;
  const request=pick(['Patch','OS release']), programs=['Patch','OS release','Reinstall'];
  const hours=request==='Patch'?8:23, total=2+n%4, parallel=1+n%2;
  const minimum=hours*Math.ceil(total/parallel), window=minimum+5;
  return plan('Data Quay','Stage a controlled rollout',`Change ${change}`,
    'No surprises at first boot','Bring the replacement switch online under central policy. Limit the rollout to approved equipment. Leave a reviewable change, a recovery path and a feasible maintenance window.',
    ['Asset register','Controller','Review branch','Production'],[
      {
        title:'An unclaimed switch',points:'1.8.sdn 1.8.ztp 1.8.policy 1.8.playbook 3.2.cfgmon',
        caller:'The new switch can reach the controller. Bind the correct profile and restore the service intent on first boot.',
        contract:`Serial ${serial} is a ${place} node. Select its enrollment profile from the controller catalog. The site template sets the service tag to 100 plus site number ${intent}. Central policy is authoritative.`,
        idea:'Zero-touch provisioning uses an approved identity and template to configure a new device. Software-defined networking separates central control decisions from packet forwarding on devices. A local edit may disappear on reconciliation.',
        walk:'Match the serial to its role and follow that role to a profile. Evaluate the template with the site number. Preview the next sync and confirm the tag in the simulated data plane.',
        fields:[['profile','Enrollment profile',ids[roles.indexOf(place)],ids[(roles.indexOf(place)+1)%3],ids],['intent','Central service VLAN',100+intent,100+intent+1,1,4094]],
        tests:[
          read('Bootstrap replay','Serial and approved catalog','First boot resolves the registered role',c=>[c.profile===ids[roles.indexOf(place)],
            `${serial} · ${place}\n${profiles}\nSelected ${c.profile} → ${roles[ids.indexOf(c.profile)]}`,
            'A controller can be reachable even when its registration maps a device to the wrong template.']),
          read('Reconciliation','Central policy and forwarding sample','No drift after controller sync',c=>[c.intent===100+intent,
            `Site ${intent} · template 100 + site\nController pushes ${c.intent} · next observed tag ${c.intent}\nService expects ${100+intent}`,
            'Check the resulting forwarding behavior after policy synchronization.']),
        ],
      },
      {
        title:'An extra switch in the run',points:'1.8.inventory 1.8.playbook 1.8.iac 3.2.cfgmon 3.1.change',
        caller:'Generate the live rollout list from inventory. A switch on hold and an identical switch across town must both remain unchanged.',
        contract:`Change ${change} covers ready ${tier} nodes in ${group} only. The reusable task renders a management VLAN by adding 20 to site code ${code}. Select the inventory filter and set the rendered line.`,
        idea:'Dynamic inventory resolves device attributes at run time. A playbook applies reusable tasks. Limiting its scope prevents a correct template from changing the wrong systems.',
        walk:'Read the area, role and status on every row. Compare the proposed run list with the approved scope. Render the template with this site’s value and check the diff before deployment.',
        fields:[['selector','Target predicates',selectors[4],pick(selectors.slice(0,4)),selectors],['render','Management VLAN',code+20,code-1,1,4094]],
        tests:[
          read('Dry run','Live inventory and selected nodes','Only ready nodes in the approved area and role',c=>{
            const list=nodes.filter(d=>apply(c.selector,d));
            return [list.length===1&&list[0]===nodes[0],`${group} · ${tier} · Ready\n`+nodes.map(d=>`${list.includes(d)?'+':'–'} ${d.name} ${d.area} ${d.layer} ${d.phase}`).join('\n')+`\n+ means targeted · ${c.selector}`,
              'A hold matters even when a device matches the site and role. Inspect the full set, including exclusions.'];
          }),
          read('Rendered change','Template output','Rendered tag equals site code plus 20',c=>[c.render===code+20,
            `${nodes[0].name} · site code ${code}\nDesired expression 20 + site\nProposed management VLAN ${c.render}\nDrift ${c.render-(code+20)}`,
            'A repeated run should leave a compliant device unchanged.']),
        ],
        sketch:(c,{box,bar})=>box('Scope',bar('Targeted',nodes.filter(d=>apply(c.selector,d)).length,nodes.length,'switches')+bar('Approved',1,nodes.length,'switch',2)),
      },
      {
        title:'The late change',points:'1.8.vcs 1.8.repo 1.8.branch 1.8.conflict 3.1.prod 3.1.backup 3.1.golden 3.1.change',
        caller:'Another operator updated the shared baseline. Keep that update, submit your own change for review, and save a way back to the site-specific production settings.',
        contract:`Central repository main advanced from ${old} to ${current}. Reapply the proposed change on the current base. Only the central review branch named for ${change} is authorized. Preserve the running site override, VLAN ${code}, for rollback. The approved golden template uses ${newest}.`,
        idea:'A central version history records shared work. A review branch isolates a proposal until approval. The golden template is a standard starting point. A backup records the actual production settings at a point in time.',
        walk:'Compare your base with main to catch the late change. Match the review branch to the ticket. Replay the rollback candidate and check that the production override survives.',
        fields:[['branch','Submission destination',branches[2],branches[n%2],branches],['base','Parent revision',current,old,1,500],['restore','Rollback source',files[1],files[0],files]],
        tests:[
          read('Change trail','Repository and approval log','Review branch in the central repository for this ticket',c=>[c.branch===branches[2],
            `Ticket ${change} · destination ${c.branch}\n`+(c.branch==='main'?'Direct edit to production history':c.branch==='local copy'?'No central review':`Review for ${c.branch.slice(7)}`),
            'A central branch keeps the proposal visible to reviewers without changing main.']),
          read('Merge preview','Compare parent with current main','Include the newly approved change',c=>[c.base===current,
            `Current main ${current} · selected parent ${c.base}\n${c.base<current?'Would omit approved revision':c.base>current?'Unknown revision':'Current base retained'}`,
            'Reapply and review the diff on an up-to-date base. Revisions here are sequential labels.']),
          read('Rollback replay','Isolated configuration restore','Actual production VLAN after rollback',c=>[c.restore===files[1],
            `Production ${code} · golden ${newest}\n${c.restore} restores VLAN ${[newest,code,1][files.indexOf(c.restore)]}`,
            'An approved exception can differ from the baseline. Test what the saved copy would restore.']),
        ],
      },
      {
        title:'Window before the ferry',points:'1.8.upgrade 3.1.lic 3.1.os 3.1.patch 3.1.change 3.1.sw',
        caller:'Schedule the maintenance run. Keep a forwarding peer online, use licensed capacity and finish before the next ferry arrives.',
        contract:`${request==='Patch'?'Only a maintenance fix on the current OS branch is approved.':'The required feature is available only in the next major operating system.'} ${total} nodes, each with a separate standby peer. ${parallel} concurrent licenses. Patch 8 min per batch, OS release 23 min. Book the shortest whole run within ${window} min. Each batch includes verification.`,
        idea:'A patch corrects issues on a release. A major OS upgrade can change features and compatibility. A rolling deployment limits simultaneous interruption. License and redundancy constraints both limit batch size.',
        walk:'Select the approved package. Start with the licensed concurrency, count full and partial batches, and multiply by time per batch. Test the last partial batch and protect the standby peers.',
        fields:[['package','Update track',request,request==='Patch'?'OS release':'Patch',programs],['parallel','Nodes per batch',parallel,parallel+1,1,8],['book','Reserved time',minimum,window,1,160,'min']],
        tests:[
          read('Package manifest','Release notes','Approved change type only',c=>[c.package===request,
            `${request==='Patch'?'Current branch fix only':'Next major feature required'}\n${c.package} → ${['maintenance fix','major version change','full replacement'][programs.indexOf(c.package)]}`,
            'Use the approved change scope. A larger release brings additional testing and rollback needs.']),
          read('License scheduler','Batch planner · target package','No excess licenses and all batches fit',c=>[c.parallel<=parallel&&Math.ceil(total/c.parallel)*hours<=window,
            `Group size ${c.parallel} · concurrency entitlement ${parallel}\n${total} targets · ${Math.ceil(total/c.parallel)} batches × ${hours} min\nWindow ${window} min · standbys excluded`,
            'Include a final partial group. The standby peers belong to a separate maintenance run.']),
          read('Booking','Window calendar · authorized package and batch limit','Reserve the duration of the shortest compliant run',c=>[c.book===minimum,
            `Approved capacity ${parallel} · ${total} targets · ${hours} min per batch\nAvailable ${window} min · reserved ${c.book} min`,
            'Completing each verification is part of the scheduled work.']),
        ],
      },
    ]);
}
