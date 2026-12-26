// Change rehearsal, responsibility boundaries and service protection.
// Each order describes its own organization's release policy.
import { walk, note } from './signals.js';
import { check, number, pick, toggle, records, table } from './instruments.js';

function merge(n) {
  const trunk = 60 + n, office = 90 + n, staff = 140 + n;
  const version = 210 + n, revision = version + 2;
  const limits = 62 + 2 * n;
  const choose = [trunk, office, staff, 1];
  return {
    ticket: 'Two reviewed branches changed the same access template. Merge the approved intent, keep the new alert limit and make the change reproducible from the shared repository.',
    facts: [['Production', 'Central revision ' + revision + '. The monitoring change landed after the two branches were cut. Preserve its threshold.'],
      ['Approved change','Use the cabinet’s new staff network. Retain the special phone network. The branch proposing the office VLAN on all ports is out of date.'],
      ['Release','Inspect the three versions. Resolve the conflicting fields in the shared template. Use the common playbook to render the device configurations.']],
    fields: [
      pick('source','Release from',['Local copy','Shared repository'],'Local copy','Shared repository'),
      pick('data','Untagged VLAN',choose,office,staff),pick('voice','Phone VLAN',choose,office,trunk),
      number('alert','Utilization alert',40,99,90,limits,'%'),
      pick('build','Render method',['Hand edit devices','Common playbook'],'Hand edit devices','Common playbook')],
    read(c) {
      const roles = c.data === staff && c.voice === trunk;
      const controlled = c.source === 'Shared repository' && c.build === 'Common playbook';
      return {
        get follow() {
          return walk(this.tests,
            ['Merge',
              note('Common base','Revision '+version,'Central '+revision,'Compare data, voice and monitoring separately',
                'A branch records an earlier state plus a change. Replacing the whole central template with either branch could discard later work.'),
              [0,'Data '+c.data,'Voice '+c.voice,'Read the approved intent for each field. The computer sends untagged traffic and the phone signals with its own tag.'],
              [1,'Production','Candidate '+c.alert+'%','The alert change landed after both branches began. Preserve the current monitoring setting even if neither branch contains it.'],
              [2,c.source,c.build,'A shared source records what was reviewed. A common playbook applies the same rendering process to every target.']]
          );
        },
        diagram: records('Template history · approved change',
          ['Main','Central revision ' + revision, 'data: ' + office,'phone: ' + trunk,'alert: ' + limits + '%'],
          ['Staff branch','Based on ' + version, 'data: ' + staff, 'phone: ' + trunk,'alert: 90%'],
          ['Office branch','Based on ' + version,'data: ' + office,'phone: ' + office,'alert: 90%'],
          ['Candidate',c.source,'data: ' + c.data,'phone: ' + c.voice,'alert: ' + c.alert + '%', c.build]),
        tests: [
          check('Resolve both network roles',roles,'Untagged ' + c.data + ' · phone ' + c.voice,'Open Main and both branches. Take the approved staff network while preserving the dedicated phone tag.'),
          check('Preserve recent change',c.alert === limits,c.alert + '% utilization','A branch can still carry the old value of a field that another maintainer changed later. Read the latest main revision.'),
          check('Repeatable build',controlled,c.source + ' · ' + c.build,'Use the reviewed repository as the source of truth and the common playbook for rendering. A one-off edit creates drift.'),
        ],
      };
    },
  };
}

function provision(n) {
  const needed = 12 + n * 3, concurrent = 2 + n % 4, version = '9.' + (2+n) + '.4';
  const held = 8 + n, newSeats = needed - held;
  const names = ['All devices','Out of service','New branch switches'];
  return {
    ticket: 'Commission a shipment of branch switches with zero-touch provisioning. Assign licenses, stage the approved operating system and stop the rollout when a health check fails.',
    facts: [['Inventory','New branch switches · ' + needed + '. Exclude the 5 retired chassis and all existing production equipment.'],
      ['Entitlement',held + ' transferable device licenses. Buy exactly the shortfall, one license per deployed switch.'],
      ['Release','Use the enrolled provisioning service and approved OS ' + version + '. Set the largest safe wave. At least ' + (needed - concurrent) + ' switches must remain available during each wave.'],
      ['Stop condition','The test injects one bad health check in wave two. No later wave may start.']],
    fields: [
      pick('group','Dynamic inventory',names,names[0],names[2]),
      number('seats','Additional licenses',0,60,0,newSeats),
      pick('image','OS image',['Factory','Latest unchecked',version],'Factory',version),
      toggle('ztp','Enroll by serial at first boot',false,true),
      number('wave','Parallel upgrades',1,60,needed,concurrent),
      pick('stop','Failed check',['Keep going','Halt and roll back'],'Keep going','Halt and roll back')],
    read(c) {
      const correct = c.group === names[2], ready = c.ztp && c.image === version;
      const waves = Math.ceil(needed / c.wave);
      const pause = c.stop === 'Halt and roll back';
      return {
        get follow() {
          return walk(this.tests,
            ['Order',
              [0,c.group,needed+' switches','Use the current shipment as the selection boundary. Retired and production devices have different change approvals.'],
              [1,held+' held',c.seats+' new','Apply transferable licenses first and buy the shortfall only.',
                needed+' − '+held+' = '+newSeats+' new licenses'],
              [2,'Zero touch',c.image,'An enrolled first boot fetches the sanctioned release. A matching image selected without enrollment does not automate provisioning.']],
            ['Deployment',
              [3,c.wave+' at a time',(needed-concurrent)+' must stay up','Subtract the minimum online count from the fleet size. This contract asks for the largest safe batch.',
                needed+' ÷ '+c.wave+' rounds up to '+waves+' waves'],
              [4,'Wave two',c.stop,'Each wave creates a point to test before expanding the change. A failed health check must prevent all remaining waves and restore the previous configuration.']]
          );
        },
        diagram: table(['Dry run','Result'],[['First boot',ready ? 'Provisioned':'Pending'],['Update waves',waves],
          ['Minimum available',Math.max(0,needed-c.wave)],['Wave 2 fault',waves < 2 ? 'No second wave' : pause ? 'Stopped':'Continued']]),
        tests: [
          check('Selection',correct,c.group,'Use the live inventory group for newly received branch switches. Filter out retired and already running devices.'),
          check('Entitlement',c.seats === newSeats,(held+c.seats) + ' licenses for ' + needed + ' switches','Subtract reusable seats from the number to commission.'),
          check('First boot',ready,(c.ztp ? 'Enrolled' : 'Unenrolled') + ' · ' + c.image,'Match the serial number to the approved provisioning service and the exact reviewed operating system release.'),
          check('Wave limit',c.wave === concurrent,c.wave + ' updating · ' + Math.max(0,needed - c.wave) + ' remain','Subtract the required minimum from the inventory. A large wave shortens the schedule but takes more equipment out at once.'),
          check('Contain the failure',pause && waves>=2,waves < 2 ? 'Single wave · no checkpoint' : pause ? 'Wave 2 rolled back':'Failed wave accepted',
            'A health check only protects later devices if the workflow actually stops and recovers the failed group.'),
        ],
      };
    },
  };
}

function tenancy(n) {
  const mode = n % 3, platforms = ['IaaS','PaaS','SaaS'];
  const jobs = ['Bring the clinic’s own OS image and application. The team patches the guest OS.',
    'Deploy only the clinic’s application code. The provider patches the OS and language runtime.',
    'Use the provider’s finished application. The clinic manages users, data and tenant settings.'];
  const blocks = n + 3, traffic = 20 + 10 * blocks;
  const units = Math.ceil(traffic / 30);
  const customer = ['Guest OS and code','Application code','Tenant settings'];
  return {
    ticket: 'Assign a hosting contract and a change owner for the new records service. Put a filtering function in the existing virtual edge cluster. Keep operating after losing one worker.',
    facts: [['Service request',jobs[mode]],
      ['Owner','Assign the deepest software layer the clinic must maintain. The provider handles facilities and physical hosts.'],
      ['Edge','Existing general-purpose servers, no spare physical rack space. Use network functions virtualization. One virtual firewall instance processes 30 Mb/s.'],
      ['Failover','Carry ' + traffic + ' Mb/s with any one instance unavailable. Buy the fewest instances that meet the contract.']],
    fields: [pick('platform','Service model',platforms,platforms[(mode+1)%3],platforms[mode]),
      pick('owner','Clinic maintains',customer,customer[(mode+2)%3],customer[mode]),
      pick('appliance','Edge implementation',['Hardware chassis','Virtual firewall'],'Hardware chassis','Virtual firewall'),
      number('units','Firewall instances',1,20,1,units + 1)],
    read(c) {
      const virtual = c.appliance === 'Virtual firewall';
      const model = c.platform === platforms[mode];
      const capacity = (c.units - 1) * 30;
      return {
        get follow() {
          return walk(this.tests,
            ['Contract',
              [0,'Clinic',c.platform,'Compare what the clinic brings with what the provider runs. IaaS allows your own operating system. PaaS hosts your application. SaaS delivers the application.'],
              [1,'Clinic team',c.owner,'Assign responsibility at the deepest layer still controlled by the clinic. Provider-managed infrastructure still leaves tenant settings to the customer.']],
            ['Hosting',
              [2,'Server capacity',c.appliance,'Virtualizing the firewall lets it use the existing compute hosts. Check the physical rack limit separately.'],
              [3,c.units+' instances',traffic+' Mb/s','Remove one instance before measuring available throughput. Compare the remaining whole instances with demand, then check for excess spending.',
                '('+c.units+' − 1) × 30 = '+capacity+' Mb/s']]
          );
        },
        diagram: table(['Responsibility','Candidate'],[['Provider contract',c.platform],['Clinic change queue',c.owner],
          ['Normal edge',c.units*30 + ' Mb/s'],['One instance down',capacity + ' Mb/s']]),
        tests: [
          check('Hosting fit',model,c.platform,'Choose infrastructure for your own OS, a platform for your own application on their runtime, or a finished software service.'),
          check('Patch owner',c.owner === customer[mode],c.owner,'Follow the boundary described by the request. The tenant always retains responsibilities for access and data.'),
          check('Equipment room',virtual,c.appliance,'A virtualized network function runs on the existing compute pool. A new dedicated box needs physical space.'),
          check('Spare capacity',c.units===units+1,capacity + ' Mb/s left for ' + traffic + ' Mb/s','Round up the normal demand to whole instances and reserve one additional instance for loss.'),
        ],
      };
    },
  };
}

function broker(n) {
  const wan = n % 2 === 1, branch = 'unit-' + (50 + n);
  const site = 'https://portal.hmn.test/' + branch;
  const scope = ['All internal sites', 'All portal paths', 'Only /' + branch];
  const suite = wan ? 'SASE' : 'SSE';
  return {
    ticket: 'A visiting team needs one browser application from unmanaged tablets. Keep other applications and exports of sensitive reports unavailable. Meet the branch connectivity contract.',
    facts: [['Tablets','No software installation or network tunnel. Use the clientless portal for the named web application.'],
      ['Allowed URL',site + ' only. Adjacent departments use other paths on the same host.'],
      ['Content','Allow ordinary visit instructions. Block files bearing the confidential records label, even on an approved page.'],
      ['Branch contract',wan ? 'Procure WAN connectivity and cloud-delivered security together.' : 'Keep the existing WAN. Procure only the cloud-delivered security functions.']],
    fields: [
      pick('access','Access method',['Full client VPN','Clientless web portal','Public link'],'Full client VPN','Clientless web portal'),
      pick('path','URL policy',scope,scope[0],scope[2]),
      pick('content','Download policy',['Allow all','Deny all','Deny confidential'],'Allow all','Deny confidential'),
      pick('suite','Contract',['SASE','SSE'],wan ? 'SSE':'SASE',suite)],
    read(c) {
      const ready = c.access === 'Clientless web portal', narrow = c.path === scope[2];
      const basic = ready && c.content !== 'Deny all';
      const privateFile = ready && c.content === 'Allow all';
      return {
        get follow() {
          return walk(this.tests,
            ['Tablet',
              [0,'Browser',c.access,'A clientless portal can mediate access to a supported web application without installing a client on a visiting tablet.'],
              [1,'Portal',c.path,'The same host serves several departments. Compare the entire requested path with the work order.',
                '/'+branch+' only'],
              [2,'Visit page',c.content,'A page can contain both ordinary instructions and a confidential attachment. Check content labels after confirming the allowed path.']],
            ['Contract',
              note('Connectivity','Branch','WAN',wan?'New WAN included':'Existing WAN retained',
                'Determine which team supplies wide area connectivity before selecting the security service contract.'),
              [3,c.suite,'Branch agreement','Security service edge (SSE) provides the security functions. Secure access service edge (SASE) combines them with WAN connectivity.']]
          );
        },
        diagram: table(['Request','Policy result'],[['Visit instructions',basic ? 'Displayed':'Unavailable'],
          ['Other branch',!ready ? 'No session': narrow?'Denied':'Allowed'],
          ['Confidential file',!ready ? 'No session':privateFile?'Allowed':'Denied']]),
        tests: [
          check('Tablet session',ready,c.access,'A clientless VPN portal can present a supported web application without giving the tablet a general network client.'),
          check('URL boundary',narrow,c.path,'Limit the permitted path. One hostname can serve several independent departments.'),
          check('Download decision',basic && !privateFile,!ready ? 'No session' : c.content,'URL policy controls where the request goes. Content policy can evaluate the returned data. Allow ordinary instructions while restricting confidential material.'),
          check('Connectivity contract',c.suite===suite,c.suite,'SSE supplies a set of security services. SASE combines the security edge with WAN capabilities. Check who owns the connection.'),
        ],
      };
    },
  };
}

function loadGuard(n) {
  const clients = 56 + n * 8, capacity = clients + 25;
  const excess = 350 + 12*n, many = n%2 === 0;
  const system = n % 3 ? 'Isolated honeypot' : 'Isolated honeynet';
  const views = ['No decoy','Isolated honeypot','Isolated honeynet'];
  return {
    ticket: 'Protect the appointment line during a confirmed denial-of-service incident. Apply the provider’s approved mitigation, preserve the report and separate the training decoy from production.',
    facts: [['Operations notice',many ? 'Provider confirmed coordinated unwanted traffic from many independent sources.' : 'Provider confirmed one unwanted source. No evidence of distribution.'],
      ['Capacity',clients + ' approved requests/s at peak. The upstream filter can classify the unwanted load in this drill. The origin can serve ' + capacity + ' requests/s. Reserve exactly the approved peak.'],
      ['Response','Use the approved inline prevention profile. Monitor-only sensors issue alerts. Only authorized traffic should reach the application during the test.'],
      ['Separate training range',system === views[1] ? 'One decoy server on a fully isolated teaching network.' : 'A connected group of decoy systems on a fully isolated teaching network.']],
    fields: [pick('kind','Incident record',['Unclassified','Single-source DoS','Distributed DoS'],'Unclassified',many?'Distributed DoS':'Single-source DoS'),
      pick('mode','Provider profile',['IDS · alert','IPS · approved block'],'IDS · alert','IPS · approved block'),
      number('limit','Reserved legitimate traffic',1,800,10,clients,'req/s'),
      pick('range','Training inventory',views,views[0],system),toggle('report','Retain incident summary',false,true)],
    read(c) {
      const inline = c.mode === 'IPS · approved block';
      const wanted = Math.min(clients,c.limit), load = wanted + (inline ? 0 : excess);
      const delivered = load <= capacity && wanted===clients;
      return {
        get follow() {
          return walk(this.tests,
            ['Availability',
              [0,'Provider notice',c.kind,'Use the confirmed source distribution in the notice. A large load alone cannot establish how many sources were involved.'],
              [1,c.mode,'Origin','Monitoring raises an alert. The approved upstream prevention service removes the classified excess in this drill. Check that the wanted traffic still fits.',
                wanted+' approved + '+(inline?0:excess)+' unwanted / '+capacity+' capacity'],
              [2,c.limit+' reserved',clients+' required','Reserve the authorized peak. Reducing service to legitimate users can lower the load while leaving the incident unresolved.']],
            ['Handover',
              [3,'Isolated exercise',c.range,'A single monitored decoy is a honeypot. A connected group is a honeynet. This teaching range is separate from production.'],
              [4,'Operations','Incident file','Keep the provider finding and the measured service result together so the next shift can review both classification and recovery.']]
          );
        },
        diagram: table(['Traffic','Inbound/s','After controls/s'],[['Approved',clients,wanted],['Unwanted',excess,inline ? 0:excess],['Origin capacity',capacity,load]]),
        tests: [
          check('Classification',c.kind === (many?'Distributed DoS':'Single-source DoS'), c.kind,'Use the confirmed source pattern in the provider report. A slow response alone is insufficient to identify the cause.'),
          check('Service protection',delivered,load + ' at origin · ' + wanted + ' approved','An IDS can notify. An inline IPS can apply an approved block. In production classification can be imperfect, so watch for denied legitimate users.'),
          check('Reservation',c.limit===clients,c.limit + ' req/s reserved','Reserve the stated authorized peak. An unnecessarily tight cap discards valid requests.'),
          check('Isolated range',c.range===system,c.range,'One monitored decoy is a honeypot. A network of decoy systems is a honeynet. Keep it separate from the production incident response.'),
          check('Record',c.report,c.report ? 'Report retained':'Missing report','Preserve the classification, observed demand and effect of the approved mitigation for review.'),
        ],
      };
    },
  };
}

export const ROLLOUT = [
  {
    id: 'F81', title: 'Two marked copies', district: 'data', tool: 'Configuration review', practical: 'config-drift',
    on: ['1.8.iac','1.8.playbook','1.8.repo','1.8.conflict','1.8.branch','1.8.drift','1.8.vcs','3.1.golden'],
    lesson: 'Infrastructure as code keeps the desired configuration in versioned files. A branch starts from a particular revision. Two branches can disagree, and the main copy can change again while they wait for review.',
    experiment: 'Carry over the old alert threshold from the approved staff branch. Compare the alert with the network assignments.',
    takeaway: 'Review the changed fields against the current main version. Use a shared source and reusable playbook so the same approved intent can be reproduced later.',
    notes: ['IaC VLAN', 'A template holds values used on many devices. The playbook renders or applies the steps. Check the common base, both edits and the current version before deciding which value to retain.'],
    trials: [
      [{ alert: 90 }, 1, 'Carry the staff branch’s 90% alert limit into the release. Is the recent monitoring change preserved?', 'The current main version uses 62%. The branch predates that monitoring change.'],
      [{ source: 'Local copy' }, 0, 'Keep only the local file. Can the two network assignments still be correct?', 'They can pass a live check. The shared record and repeatable deployment still need repair.'],
    ],
    make: merge,
  },
  {
    id: 'F82', title: 'No second truck', district: 'branch', tool: 'Provisioning rehearsal', practical: 'asset-audit',
    on: ['1.8.ztp','1.8.inventory','1.8.upgrade','3.1.lic','3.1.os','3.1.patch','3.1.change'],
    lesson: 'Zero-touch provisioning lets an enrolled device retrieve its approved configuration at first boot. A dynamic inventory selects the fleet. Upgrade waves limit how much capacity is at risk before a health check.',
    experiment: 'Update the whole shipment together. Check what remains online if that wave fails.',
    takeaway: 'Validate scope, entitlement, version, parallelism and rollback. A successful download alone cannot establish that an upgrade is safe to continue.',
    notes: ['OS EULA SLA', 'A transferable seat here covers one switch. Wave size caps the simultaneous outage. For 18 switches with 15 required online, update at most three together and validate them before continuing.'],
    trials: [
      [{ wave: 12 }, 4, 'Upgrade all twelve at once. Can a second-wave checkpoint protect the remaining group?', 'No later group remains. The entire shipment is exposed before the first result is known.'],
      [{ seats: 1 }, 2, 'Order only one new seat. Does enrollment still select the right OS image?', 'The enrolled image is correct. Eight reusable licenses plus one new license leave three devices uncovered.'],
    ],
    make: provision,
  },
  {
    id: 'F83', title: 'Who patches the machine?', district: 'data', tool: 'Service responsibility matrix', practical: 'cloud-vpc',
    on: ['1.2.virtual','1.2.firewall','1.3.nfv','1.3.iaas','1.3.paas','1.3.saas','1.3.scale'],
    lesson: 'With IaaS the customer manages a guest OS. With PaaS the provider operates the runtime. With SaaS the provider also operates the application. Hosting a network function on general-purpose compute is a separate decision.',
    experiment: 'Remove the spare virtual firewall and compare normal traffic with the loss of one instance.',
    takeaway: 'Read the service boundary before assigning updates. A virtual appliance consumes real resources, and spare capacity must exist where a failure can occur.',
    notes: ['IaaS PaaS SaaS NFV VM', 'A virtual firewall can be a software instance on an existing host. For 75 Mb/s and 30 Mb/s per instance, three handle normal traffic. Four are needed to tolerate losing one instance.'],
    trials: [
      [{ units: 2 }, 3, 'Keep two instances for the 50 Mb/s site. Will it survive one instance loss?', 'Normal capacity is 60 Mb/s. Only 30 Mb/s remains after a loss.'],
      [{ platform: 'SaaS' }, 2, 'Choose a hosted application for a team that needs its own OS. Can the virtual edge still fit the room?', 'The edge still runs on the existing cluster. The software contract prevents the requested OS control.'],
    ],
    make: tenancy,
  },
  {
    id: 'F84', title: 'Visitors at the gate', district: 'clinic', tool: 'Browser access policy', practical: 'remote-access',
    on: ['1.8.sase','3.5.clientless','4.3.url','4.3.content','4.1.least','4.1.byod'],
    lesson: 'A clientless portal publishes supported applications to a browser. A URL policy restricts which resource is requested. A content policy can also limit which documents may leave through an allowed resource.',
    experiment: 'Keep the correct URL but allow every download. Inspect the request for the confidential report.',
    takeaway: 'Limit what a visitor can reach and what data they can retrieve. Scope the network service separately from the application and data policies.',
    notes: ['SASE SSE VPN URL BYOD', 'Security service edge delivers security functions in the cloud. Secure access service edge combines those functions with wide area networking. A clientless session here exposes the one web application inside the portal.'],
    trials: [
      [{ content: 'Allow all' }, 2, 'Can path filtering alone protect confidential reports served from the same allowed page?', 'The request uses an approved URL. The document label needs an independent decision.'],
      [{ suite: 'SASE' }, 0, 'Bundle a WAN even though this branch already has one. Does the tablet session itself still pass?', 'Access to the application works. The procurement plan includes a service the customer asked to retain separately.'],
    ],
    make: broker,
  },
  {
    id: 'F85', title: 'Hold the appointment line', district: 'security', tool: 'Provider response drill', practical: 'evidence-desk',
    on: ['1.2.ids','4.2.dos','4.1.pot','4.1.net','5.4.cong','5.1.doc'],
    lesson: 'An intrusion detection system can alert on suspicious activity. An inline prevention system can enforce an approved decision. Use the provider’s confirmed incident scope and monitor legitimate traffic throughout the response.',
    experiment: 'Return the provider service to alert-only. Compare the approved request rate with total load at the origin.',
    takeaway: 'Measure service for the intended users, keep incident records and confirm the scope with the provider. A separate decoy environment is for observation and training.',
    notes: ['IDS IPS DoS DDoS', 'A distributed denial-of-service event involves multiple sources. One isolated decoy system is a honeypot. A group of connected decoys is a honeynet. This drill uses preclassified traffic and approved response profiles.'],
    trials: [
      [{ mode: 'IDS · alert' }, 1, 'Leave the sensor in alert-only mode. Does the origin stay within capacity?', 'The unwanted traffic still reaches the application. Detection alone does not remove the load.'],
      [{ range: 'Isolated honeypot' }, 1, 'Mislabel the separate decoy network as one host. Does the protected appointment line still work?', 'The appointment path is independent of the training range. Its inventory still needs correction.'],
    ],
    make: loadGuard,
  },
];
