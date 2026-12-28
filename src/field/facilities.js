import { walk, note } from './signals.js';
import { check, pick, number, toggle, records, table, path } from './instruments.js';

function closets(n) {
  const rooms = ['North','South','West'];
  const destination = rooms[(n+1)%3], other = rooms[n%3];
  const u = 8+n;
  const label = room => room + '-' + (n+21);
  const gap = room => room === destination ? u : room === other ? u-2 : u+2;
  const rack = room => [label(room), 'IDF  /  ' + room + '  /  rack elevation',
    ...Array.from({ length: 7 }, (_,i) => {
      const pos = u + 3 - i;
      return 'U' + String(pos).padStart(2,'0') + '    ' +
        ([gap(room),gap(room)+1].includes(pos) ? 'free' : pos === u+3 ? 'patch panel' : 'occupied');
    })];
  return {
    ticket: 'Install a two-unit distribution tray for the new reader bank. It belongs in the serving closet. Keep the main equipment room untouched and lock the exposed rack. File the drawing by the shape of the whole network.',
    facts: [['Service tag', 'Reader bank ' + (n+1) + ' terminates at ' + label(destination) + '. The tray occupies its base and the unit above.'],
      ['Drawing', n%2 ? 'One central switch connects every rack and each end device directly. No other links.' :
        'Three distribution switches are linked in a ring. Each serves a star of readers.'],
      ['Access', 'Each floor closet is shared with maintenance staff. The main distribution frame (MDF) is behind a separate security door.']],
    fields: [
      pick('room','Installation location',['MDF',...rooms],'MDF',destination),
      number('slot','Base position',1,18,1,u,'U'),
      toggle('lock','Secure the rack after testing',false,true),
      pick('shape','Whole drawing',['Star','Ring','Hybrid'],'Ring',n%2 ? 'Star' : 'Hybrid'),
    ],
    read(c) {
      const placed = c.room === destination, fits = c.room !== 'MDF' && c.slot === gap(c.room);
      const shape = c.shape === (n%2 ? 'Star' : 'Hybrid');
      return {
        get follow() {
          return walk(this.tests,
            ['Tray',
              [0,label(destination),c.room,'Find the reader bank’s service tag in the termination register before comparing free rack space. A vacant unit in another room serves a different cable.'],
              [1,'U'+c.slot,'U'+(c.slot+1),'The tray occupies its mounting unit and the unit above it. Check both against the existing rack elevation.'],
              [2,'Shared room','Cabinet','Room access includes maintenance staff. The cabinet latch adds a physical boundary around the network equipment.']],
            ['Drawing',
              note('Read the links','Readers','Distribution',n%2?'One central switch':'Stars joined by a ring',
                'Trace the reader links and the connections between switches separately before classifying the whole drawing.'),
              [3,c.shape,'Drawing index','Direct spokes around one center form a star. Combining that arrangement with a ring creates a hybrid topology.']]
          );
        },
        diagram: records('As built  /  Equipment locations',
          ['Main room','MDF   carrier handoff   backbone panels','     → ' + rooms.map(label).join('  /  '),
            'Readers ' + (n+1) + '  →  ' + label(destination) + '  →  MDF'],
          ...rooms.map(rack)),
        tests: [
          check('Termination', placed, 'Reader bank → ' + destination + ' · tray in ' + c.room, 'Read the service tag and find the matching IDF. The carrier terminates at the MDF.'),
          check('Rack elevation', placed && fits, c.room + ' · U' + c.slot + '–' + (c.slot+1) + (placed && fits ? ' clear in serving rack' : ' unavailable for this bank'), 'Read unit labels from the bottom up. The base is the lower of two adjacent free units in the serving rack.'),
          check('Physical access', c.lock, c.lock ? 'Latch locked' : 'Equipment exposed', 'A shared closet requires a locked cabinet even if the main room is secured.'),
          check('Drawing index', shape, c.shape + (shape ? ' · matches plan' : ' · incomplete'), 'Classify the entire drawing. A star attached to a different topology produces a hybrid.'),
        ],
      };
    },
  };
}

function proxy(n) {
  const outside = n%2 === 0;
  const target = (outside ? 'opening' : 'weather') + (n+1) + '.example';
  const port = 8100+n;
  const frontend = outside ? 'Reverse proxy' : 'Forward proxy';
  return {
    ticket: 'The digital signs must load one public information feed. Keep the unencrypted HTTP feed inside its isolated test network. Route the request through the approved intermediary and open only that listener in the lab firewall.',
    facts: [['Requester', outside ? 'The external signs address a published service. The application servers must remain hidden.' :
      'These employee signs use a configured intermediary for outbound requests. The destination is a supplier feed.'],
      ['Service', outside ? target + ' uses HTTP on its standard TCP port at the proxy. The internal adapter behind it listens on TCP ' + port + '.' :
        'The signs send HTTP requests to the proxy on its standard TCP port. They ask for http://' + target + ':' + port + ', the adapter of the supplier.'],
      ['Boundary', 'Block a direct request to the adapter. Other listeners are outside this order. No private information is carried.']],
    fields: [
      pick('role','Intermediary',['Forward proxy','Reverse proxy','Plain router'],'Plain router',frontend),
      pick('port','HTTP listener',[80,443,port],443,80),
      number('upstream','Adapter destination port',1,65535,8080,port),
      pick('firewall','Firewall permit',['Adapter only','Both endpoints','Proxy listener only'],'Both endpoints','Proxy listener only'),
    ],
    read(c) {
      const first = c.firewall !== 'Adapter only' && c.port === 80;
      const direct = c.firewall !== 'Proxy listener only';
      const correct = c.role === frontend, backend = c.upstream === port;
      const result = !first ? 'No TCP session' : !correct ? 'Wrong request role' : !backend ? 'HTTP 502 from proxy' : 'HTTP 200 · feed delivered';
      return {
        get follow() {
          return walk(this.tests,
            ['Published feed',
              [0,'Signs','TCP '+c.port,'The first connection ends at the proxy. Its listener and the firewall must both accept the HTTP request.'],
              [1,outside?'Outside signs':'Employee signs',c.role,'A reverse proxy represents a published service. A forward proxy acts for internal clients making outbound requests. Follow who chose the intermediary.'],
              [2,'Proxy',target,'The proxy makes a second connection. A 502 can come from the proxy even though the signs reached its listener.',
                'Upstream '+c.upstream+' · adapter '+port]],
            ['Boundary',
              note('Separate route','Sign','Adapter',c.firewall,
                'The feed may load through the proxy while another rule exposes the adapter. Test the direct path independently.'),
              [3,'Bypass test','Adapter','The approved listener is the only entry point. A direct application connection must be refused even when the proxy works.']]
          );
        },
        diagram: path(outside ? 'Supplier signs' : 'Employee signs', 'Firewall', c.role + ' · ' + c.port, 'Adapter · ' + c.upstream),
        tests: [
          check('Proxy HTTP', first, 'TCP 80 · ' + (first ? 'connected' : 'no listener through filter'), 'The standard HTTP listener uses TCP 80. Distinguish the port the signs contact from the upstream port.'),
          check('Request direction', correct, c.role + (correct ? ' · accepts this client role' : ' · cannot serve this request'), 'A reverse proxy represents a published service. A forward proxy represents clients making outbound requests.'),
          check('Feed response', first && correct && backend, result, 'Compare the adapter port with the site sheet. A 502 here means the proxy could not reach its upstream.'),
          check('Direct request', !direct, direct ? 'Adapter reachable directly' : 'Firewall dropped direct request', 'Only the proxy listener should admit the signs. Verify a direct adapter request stays blocked.'),
        ],
      };
    },
  };
}

function exchange(n) {
  const active = n%2 === 0, requested = 41000 + n*10;
  const streams = n + 3;
  const live = '172.24.' + (10+n) + '.8', translated = '192.0.2.' + (30+n);
  const client = 'Data client → file server', server = 'File server → client mapping';
  const states = [{service:'control', from:live + ':52000',to:'198.51.100.15:21'}];
  return {
    ticket: 'Replay a retired file import in the isolated archive. Login reaches the server, but the data connection fails. Rebuild the translation and firewall plan from a saved, anonymous trace. The files are test patterns.',
    facts: [['Analyzer', 'The saved packet details include the transfer mode. This legacy server uses TCP 20 as the source of active data. Passive mode uses a separately announced high port.'],
      ['PAT capacity', 'The private client shares ' + translated + '. One control session fetches ' + streams + ' files in turn. A finished data mapping stays until its timeout, so all ' + streams + ' and the control mapping exist together. Reserve only the required slots.'],
      ['Provider', 'A managed helper has already created any needed active-mode return mapping. Select the direction and destination allowed for data. All other sessions stay closed.']],
    fields: [
      pick('control','Control destination',[20,21,22],21,21),
      pick('direction','First data packet',[client,server],active ? client : server,active ? server : client),
      number('dest','Data destination',1,65535,20,requested),
      number('slots','Total reserved translations',1,24,streams,streams + 1),
    ],
    read(c) {
      const ready = c.control === 21, first = (c.direction === server) === active;
      const pair = first && c.dest === requested;
      const count = ready && pair ? Math.min(streams,c.slots-1) : 0;
      const amount = c.slots === streams + 1;
      return {
        get follow() {
          return walk(this.tests,
            ['Recorded FTP',
              [0,'Archive client','TCP '+c.control,'In this isolated legacy recording the control channel carries login and transfer instructions. It does not carry the file blocks.'],
              note('Recorded mode',active?'Active':'Passive','Data channel','Negotiated destination '+requested,
                active?'Here the server initiated data from port 20 to the recorded client mapping. Distinguish that source from the destination.':'Here the client opened data to a separate server port named in the passive reply. The original control connection stayed open.'),
              [1,c.direction,'TCP '+c.dest,'Use the recorded direction and negotiated destination together. A control-channel success cannot establish which side initiated data.']],
            ['Translations',
              [2,translated,c.slots+' slots','Each connection takes its own translation, and a closed one keeps it until the timeout. Keep the control session in the total.',
                '1 control + '+streams+' data = '+(streams+1)],
              [3,'Archive','File blocks','Check every block in the replay. An undersized translation pool can allow login and some data while losing the last transfers.']]
          );
        },
        diagram: records('Retired installation  /  Synthetic trace',
          ['Protocol analyzer', 'Session 01   TCP control   ' + states[0].from + ' → ' + states[0].to,
            active ? 'Mode: ACTIVE   endpoint requested by client' : 'Mode: PASSIVE   listener announced by server',
            'First data packet required by contract', active ? '198.51.100.15:20 → ' + translated + ':' + requested :
              live + ':52001 → 198.51.100.15:' + requested],
          ['Translation table', translated + '  /  shared address', 'Private             Outside port',
            ready ? live + ':52000      40000  control' : 'No control mapping',
            ...Array.from({length:count}, (_,i) => live + ':' + (52001+i) + '      ' + (active ? requested+i : 40001+i) + '  data')],
          ['File server','Control port TCP 21', 'Replay slots used  ' + (count + +ready), 'Received blocks  ' + count + '/' + streams]),
        tests: [
          check('FTP control', ready, 'TCP ' + c.control + (ready ? ' · login reached' : ' · no control session'), 'Inspect the control session. The well-known control destination is TCP 21.'),
          check('First data flow', pair, c.direction + ' · TCP ' + c.dest + (pair ? ' matches capture' : ' blocked'), 'Read the direction of the first data packet and its destination. The server’s active source port is not the destination.'),
          check('PAT reservation', amount, c.slots + ' slots for ' + (streams+1) + ' mappings', 'Count one translation for every data connection and one for control. Reserve the contracted count.'),
          check('Import', count === streams, count + ' of ' + streams + ' blocks received', 'Verify both TCP sessions and translation capacity. Control alone cannot move a file.'),
        ],
      };
    },
  };
}

function locations(n) {
  const data = 54 + 6*n, duration = 60, margin = 2;
  const need = Math.ceil(data*8/duration) + margin;
  const zone = n%2 ? 'East' : 'West';
  return {
    ticket: 'Run the public status service in shared infrastructure and replicate the confidential archive between two organization-only data centers in its home region. Choose the smallest interconnect that meets the time target.',
    facts: [['Locality', 'Every copy of the confidential archive must stay in ' + zone + ', including replicas. Both regions have public and dedicated private cloud services.'],
      ['Provider', 'The public feed must scale in a shared public cloud. Archive storage requires the private cloud reserved exclusively for this organization.'],
      ['Replication', data + ' GB decimal in ' + duration + ' seconds. Reserve ' + margin + ' Gb/s for live traffic. Ignore overhead. Provision whole Gb/s.']],
    fields: [
      pick('source','Archive location',['East','West'],zone === 'East' ? 'West':'East',zone),
      pick('target','Replica location',['East','West'],zone === 'East' ? 'West':'East',zone),
      pick('cloud','Private cloud workload',['Public feed','Archive and replica','All workloads'],'Public feed','Archive and replica','Other workloads use the public cloud.'),
      number('capacity','Data center interconnect',2,50,5,need,'Gb/s'),
    ],
    read(c) {
      const local = c.source === zone && c.target === zone;
      const archive = c.cloud !== 'Public feed', feed = c.cloud === 'Archive and replica';
      const usable = c.capacity - margin;
      const seconds = usable ? Math.ceil(data*8/usable) : null;
      return {
        get follow() {
          return walk(this.tests,
            ['Placement',
              [0,c.source,c.target,'Check every confidential copy against the approved location. Moving the replica is still a data placement decision.'],
              [1,c.cloud,'Dedicated tenancy','Check who shares the infrastructure separately from the geographic region. This contract requires shared public hosting for the status feed.']],
            ['Replication',
              note('Units',data+' GB',duration+' seconds',data+' × 8 = '+data*8+' gigabits',
                'The file is measured in decimal bytes and the circuit in bits per second. Convert before dividing by the time window.'),
              [2,c.capacity+' Gb/s',usable+' Gb/s usable','Reserve the live traffic first. The remaining capacity must move the whole file within the deadline. Choose the smallest whole circuit that works.',
                usable?data*8+' ÷ '+usable+' · '+seconds+' s rounded up':'No room for replication']]
          );
        },
        diagram: table(['Workload','Region','Cloud'],[['Archive',c.source, archive?'Private':'Public'],['Replica',c.target,archive?'Private':'Public'],['Status','Global',feed?'Public':'Private']]),
        tests: [
          check('Permitted copies', local, c.source + ' → ' + c.target + ' · ' + (+ (c.source === zone) + +(c.target === zone)) + '/2 in ' + zone,
            'Both the original and backup count as copies. Keep each in the required region.'),
          check('Tenancy', archive && feed, (archive ? 'Dedicated' : 'Shared') + ' archive · ' + (feed ? 'shared' : 'dedicated') + ' status',
            'Public and private describe who can use the infrastructure. Placement in a particular region is a separate choice.'),
          check('Smallest working link', c.capacity === need, c.capacity + ' Gb/s · ' + (seconds === null ? 'no free bandwidth' :
            seconds + ' s' + (c.capacity > need ? ' · oversize' : '')), 'Convert GB to gigabits, divide by seconds and round up. Add the live traffic reservation.'),
        ],
      };
    },
  };
}

function badges(n) {
  const device = 'K-' + (72+n), issuer = n%2 ? 'Internal CA' : 'Local self-signed';
  const id = '02-12-40-00-10-' + (41+n);
  const expected = n%2 ? 'Validate internal CA' : 'Use approved device pin';
  const roles = ['Patient lists','Scheduling','Shift log'], role = roles[n%3];
  return {
    ticket: 'Admit a replacement kiosk for one named service. Device admission must be followed by an identity and health check on every new session. Use the recorded trust policy and secure the directory lookup before any credentials are sent.',
    facts: [['Device register', device + '  /  ' + id + '. Remove the retired adapter. The switch enforces a local MAC allowlist.'],
      ['Trust desk', issuer + ' certificate. ' + (n%2 ? 'Only the approved internal authority can issue for this service.' : 'A device-specific trust pin was approved offline. No internal CA issued this certificate.')],
      ['Application', role + ' only. Directory requires LDAP on TCP 389 upgraded with StartTLS. The isolated directory does not listen on 636.']],
    fields: [pick('mac','Only admitted adapter',[id,'02-12-40-00-10-07','Any device'],'Any device',id),
      pick('policy','Session admission',['Trust the VLAN','MAC alone','User and device health'],'MAC alone','User and device health'),
      pick('verify','Directory certificate',['Use approved device pin','Validate internal CA','Skip checks'],'Skip checks',expected),
      pick('directory','Directory connection',['Plain LDAP 389','LDAP 389 with StartTLS','LDAPS 636'],'Plain LDAP 389','LDAP 389 with StartTLS'),
      pick('app','Authorized service',roles,roles[(n+1)%3],role)],
    read(c) {
      const admit = c.mac === id;
      const trust = c.verify === expected;
      const secure = c.directory === 'LDAP 389 with StartTLS';
      const session = c.policy === 'User and device health';
      const service = c.app === role;
      return {
        get follow() {
          return walk(this.tests,
            ['Device and directory',
              [0,device,c.mac,'Match the replacement adapter and retire the old one. The allowlist identifies an interface at the switch, leaving user identity for later checks.'],
              [1,'Directory','TCP 389','This site upgrades its LDAP connection with StartTLS before sending a directory bind. A different protected port may have no listener here.'],
              [2,issuer,c.verify,'Match the trust decision to the enrolled certificate. Use the approved device pin for that specific device or validate the internal authority when it issued the service certificate.']],
            ['Session',
              [3,c.policy,'Health withdrawn','Start with a healthy kiosk, then withdraw its health status. A static port assignment alone cannot reevaluate an existing user session.'],
              [4,c.app,role,'Grant only the named service. A valid identity still needs the appropriate role.']]
          );
        },
        diagram: path(device, 'Switch filter', 'Identity service', c.app),
        tests: [
          check('Adapter pair', admit, admit ? 'New admitted · retired blocked' : c.mac === 'Any device' ? 'Both admitted' : 'New blocked · retired admitted', 'Use the unique registered address. MAC admission is only the first check.'),
          check('Directory privacy', secure, secure ? '389 · TLS before bind' : c.directory === 'LDAPS 636' ? '636 · no listener' : '389 · cleartext rejected',
            'Read the service contract. StartTLS upgrades the connection already open on the LDAP port.'),
          check('Identity check', trust, trust ? issuer + ' · identity verified' : issuer + ' · no approved trust path',
            'A self-signed identity needs an independently approved trust anchor. This site supplies a pin only for that case.'),
          check('Revoked session test', session, session ? 'Device fails health check · session denied' : 'Admitted station bypasses new check', 'A device on the right VLAN still needs a new policy decision.'),
          check('Service policy', service, c.app + (service ? ' · permitted by role' : ' · wrong role'), 'Give the kiosk its assigned application only.'),
        ],
      };
    },
  };
}

export const FACILITIES = [
  {
    id: 'F96', title: 'Behind the service door', district: 'security', tool: 'Facility drawings', practical: 'rack-plan',
    on: ['2.4.mdf','2.4.idf','2.4.lock','3.1.rackd','1.6.hybrid','1.6.star'],
    lesson: 'The main distribution frame connects the building’s backbone. Intermediate frames serve local equipment. Trace the service tag to the floor rack, then read its elevation. Each numbered rack unit is one vertical position.',
    experiment: 'Raise the tray one position. Check the occupied unit above it and the cable destination.',
    takeaway: 'A logical drawing describes connections, a floor plan locates the closet and an elevation tells you where equipment fits. Secure exposed equipment after the test.',
    notes: ['MDF IDF', 'A star connects endpoints to a central device. A ring forms a loop. A hybrid combines shapes. Read the whole building drawing before choosing the label.'],
    trials: [
      [{slot:9},1,'Lift the tray to U9 in the South rack. Can its full height fit?', 'The tray needs U9 and U10. U10 already holds equipment.'],
      [{lock:false},0,'Leave the shared rack open. Does the termination still serve the correct readers?', 'The cable stays connected to the right bank. The physical access check fails separately.'],
    ],
    make: closets,
  },
  {
    id: 'F97', title: 'A sign on each side', district: 'public', tool: 'Proxy boundary', practical: 'place-devices',
    on: ['1.2.proxy','1.2.firewall','1.4.http','1.1.l7'],
    lesson: 'A forward proxy speaks for clients requesting other sites. A reverse proxy accepts requests on behalf of a service. A firewall enforces which endpoints are reachable. The simulated signs use a public test message on an isolated network.',
    experiment: 'Keep the proxy working while allowing a direct request. Look for the exposure that a successful page load cannot show.',
    takeaway: 'Test the permitted route and the forbidden shortcut. Ordinary HTTP has no transport protection. A real deployment carrying private data needs an authenticated, protected channel.',
    notes: ['HTTP TCP', 'The client’s TCP destination port and the proxy’s upstream port can differ. In this installation the proxy returns HTTP 502 if its upstream connection fails.'],
    trials: [
      [{upstream:8101},2,'Move the upstream destination to 8101. Will the sign receive HTTP 200?', 'The proxy can still accept TCP 80. Its own connection to the service now reaches the wrong port.'],
      [{firewall:'Both endpoints'},2,'Permit the adapter and the proxy. Does the approved display still load?', 'A successful display does not detect the new direct path. The negative test reveals it.'],
    ],
    make: proxy,
  },
  {
    id: 'F98', title: 'The empty import', district: 'data', tool: 'Archive replay', practical: 'pat-table',
    on: ['1.4.ftp','2.1.pat','1.2.firewall','5.5.analyzer'],
    lesson: 'Legacy FTP uses a control connection and separate data connections. Follow the source and destination of each captured packet. Port address translation (PAT) keeps simultaneous sessions distinct behind one shared address.',
    experiment: 'Reduce the translation budget by one. Observe the successful login and count the returned blocks.',
    takeaway: 'A successful FTP login proves only the control connection. Inspect the negotiated data direction and translation state. This isolated replay uses no credentials or real transfers.',
    notes: ['FTP PAT TCP', 'FTP control normally goes to TCP 21. In this active-mode capture the server sends data from TCP 20. Passive mode has the client contact a server-selected port. Ordinary FTP lacks transport protection.'],
    trials: [
      [{dest:20},1,'Use port 20 as the data destination for this active trace. Does the replay match?', 'Port 20 is the server source. The negotiated client mapping is the destination.'],
      [{slots:3},0,'Reserve three translations. Will the control session still reach the server?', 'Control uses the first slot. Only two of the three data connections fit afterward.'],
    ],
    make: exchange,
  },
  {
    id: 'F99', title: 'Both copies', district: 'data', tool: 'Placement and interconnect', practical: 'cloud-vpc',
    on: ['1.3.private','1.3.public','1.8.dci','4.1.local','1.3.hybrid'],
    lesson: 'Public and private cloud describe who shares the service. Data locality describes where every copy lives. A data center interconnect carries replication traffic and needs enough capacity left after the live users.',
    experiment: 'Move only the replica to another region. Compare the tenancy reading with the locality check.',
    takeaway: 'Apply the locality rule to replicas as well as primary storage. Size the link in bits per second even if the stored quantity is in bytes.',
    notes: ['DCI SLA', 'For decimal units, one gigabyte is eight gigabits. The exercise assumes constant throughput. A production link needs allowance for overhead, peaks and retransmissions.'],
    trials: [
      [{capacity:9},2,'Reserve 2 Gb/s of a 9 Gb/s link. Can 54 GB cross in 60 seconds?', '432 gigabits divided by 7 Gb/s takes just over 61 seconds.'],
      [{target:'East'},1,'Move the replica to the East region without changing its cloud model. Is the tenancy requirement met?', 'Both archive copies still use the private cloud. The new location violates a different rule.'],
    ],
    make: locations,
  },
  {
    id: 'F100', title: 'One more badge', district: 'security', tool: 'Session policy', practical: 'access-design',
    on: ['1.4.ldap','4.1.selfsig','4.3.macf','1.8.zta','4.1.rbac'],
    lesson: 'An allowlist checks the adapter at the port. It says little about the person or the device’s current health. Zero trust requires a policy decision for the requested resource. First make sure the directory itself can be trusted.',
    experiment: 'Admit the registered address without repeating the user and device check. See how the revoked-session test behaves.',
    takeaway: 'Network location, device identification, certificate trust and permission to open a resource are different decisions. Test each boundary independently.',
    notes: ['LDAP TLS PKI ZTA', 'LDAP on TCP 389 can upgrade to TLS using StartTLS. TLS must succeed before the bind on this site. A self-signed certificate is not automatically trusted. A separately verified pin can establish trust here.'],
    trials: [
      [{policy:'MAC alone'},3,'Use the MAC allowlist as the only admission rule. Will a later failed health check withdraw access?', 'This setting evaluates no session health signal. The previously admitted adapter remains on the list.'],
      [{verify:'Validate internal CA'},1,'Require the internal authority instead of the approved device pin. Is the directory still configured to require TLS before bind?', 'The transport rule still requires TLS. The self-signed identity cannot satisfy the new trust rule, so the session stops.'],
    ],
    make: badges,
  },
];
