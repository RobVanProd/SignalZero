// Application behavior on private training networks. All accounts,
// trust choices and file transfers are simulated inside the instrument.
import { walk, note } from './signals.js';
import { check, number, pick, toggle, records, table } from './instruments.js';

function archive(n) {
  const archive = 'store-' + (n + 4), local = 'boot-' + (n + 12);
  const services = [['SFTP',22,'TCP'],['FTP',21,'TCP'],['TFTP',69,'UDP'],['HTTP',80,'TCP'],['SSH',22,'TCP'],['Telnet',23,'TCP']];
  const pin = 30 + n;
  const ingress = services.map(([name,,]) => name);
  return {
    ticket: 'Move the nightly records backup to encrypted file transfer. Preserve the isolated boot service and secure the management channel on the replacement appliance.',
    facts: [['Archive',archive + ' runs an SFTP subsystem over SSH on its standard port. The old active FTP server used TCP 21 for control and TCP 20 as its data source.'],
      ['Boot',local + ' requests an initial read using TFTP. Limit the listener to staging VLAN ' + pin + '. The return flow is managed separately.'],
      ['Administration','Only encrypted interactive management is approved. Replace factory sign-in and enroll the site-managed credential before handover.'],
      ['Defaults','HTTP uses TCP 80 and Telnet uses TCP 23. Neither supplies confidentiality here. SSH and SFTP share TCP 22. TFTP starts at UDP 69.']],
    fields: [pick('transfer','Archive client',ingress,'FTP','SFTP'),
      number('port','Archive destination TCP',1,65535,21,22),
      pick('boot','Boot listener',['TCP 20','TCP 21','UDP 69','TCP 69'],'TCP 69','UDP 69'),
      number('vlan','Boot VLAN',1,4094,1,pin),
      pick('admin','Management service',['HTTP','Telnet','SSH'],'Telnet','SSH'),
      pick('enroll','Sign-in policy',['Factory defaults','Shared password','Managed identity and rotated key'],'Factory defaults','Managed identity and rotated key')],
    read(c) {
      const file = c.transfer === 'SFTP' && c.port === 22;
      const control = c.admin === 'SSH';
      return {
        get follow() {
          return walk(this.tests,
            ['Transfers',
              [0,'Archive',archive,'SFTP transfers files through an SSH subsystem. This archive uses the SSH listener on TCP 22. Legacy FTP has a separate control connection.'],
              [1,local,'VLAN '+c.vlan,'The isolated loader requires an initial TFTP request to UDP 69. Restrict this exception to the staging segment. It has no place on the records path.']],
            ['Administration',
              [2,'Operator',c.admin,'Use an encrypted shell for interactive management. A reachable plaintext login prompt fails the confidentiality requirement.'],
              [3,'Factory identity','Site handover','Transport protection and credential ownership are separate checks. Enroll the managed identity before releasing the appliance.']]
          );
        },
        diagram: table(['Path','Request','Result'],[[archive,c.transfer + ' · ' + c.port,file ? 'File received':'No secure upload'],
          [local,c.boot,'VLAN ' + c.vlan],['Admin',c.admin + ' · TCP ' + services.find(s => s[0] === c.admin)[1],control ? 'Encrypted':'Clear']]),
        tests: [
          check('Protected archive',file,c.transfer + ' → TCP ' + c.port, 'SFTP is a file transfer subsystem of SSH. Moving FTP to a different port does not give it that protection.'),
          check('Bootstrap', c.boot === 'UDP 69' && c.vlan === pin,c.boot + ' on VLAN ' + c.vlan,'Match the initial UDP request and limit the service to the staging network. TFTP has no built-in authentication.'),
          check('Management transport',control,c.admin,'Pick the encrypted shell. A plaintext login exposes administrative traffic even on a nonstandard port.'),
          check('Account handover',c.enroll === 'Managed identity and rotated key',c.enroll,'Retire factory credentials. Use the approved identity store and manage the lifecycle of the replacement key.'),
        ],
      };
    },
  };
}

function extension(n) {
  const first = 16000 + 50 * n, count = 3 + n % 4;
  const last = first + 2 * count - 1, secure = n % 2 === 0;
  const sip = secure ? 'TLS · 5061' : 'UDP · 5060';
  return {
    ticket: 'Connect the dispatch phones to the assigned call server. Operators also need the records database through their application and remote desktop from the support network. Keep the media opening tight.',
    facts: [['Registrar',secure ? 'Use SIP over TLS on TCP 5061.' : 'The isolated lab registrar here uses ordinary SIP on UDP 5060.'],
      ['Audio','Reserve a consecutive UDP pair for RTP and RTCP for each of ' + count + ' simultaneous calls. Start at ' + first + '. Open exactly those ports.'],
      ['Records','Only the application can open Microsoft SQL Server on default TCP 1433.'],
      ['Support','Only authorized support can use Remote Desktop on TCP 3389. The two source policies are already attached.']],
    fields: [
      pick('sip','Call signaling',['UDP · 5060','TLS · 5061','TCP · 443'],'TCP · 443',sip),
      number('low','Media first UDP',1024,65535,10000,first),
      number('high','Media last UDP',1024,65535,10001,last),
      number('db','Application to database · TCP',1,65535,3389,1433),
      number('rdp','Support to desktop · TCP',1,65535,1433,3389)],
    read(c) {
      const reg = c.sip === sip;
      const rows = Array.from({length:count},(_,i) => {
        const p = first + 2 * i;
        return ['Call ' + (i+1),p + '–' + (p+1),!reg ? 'No session' : c.low<=p && c.high>p ? 'Audio' : 'Silent'];
      });
      const audible = rows.filter(r => r[2] === 'Audio').length;
      return {
        get follow() {
          return walk(this.tests,
            ['Calls',
              [0,'Phone','Registrar','SIP sets up a session using the registrar’s approved transport. The audio is a separate flow.'],
              note('Media pairs','Audio','Control',rows.map(r=>r[1]).join(' · '),
                'This deployment reserves consecutive UDP ports for media and its control reports. In each pair both ports must fit inside the opening.'),
              [1,c.low+'–'+c.high,count+' calls','Compare each pair with the configured interval. A partial range can let the first caller speak and leave later callers silent.'],
              [2,first+' first',last+' last','Count both endpoints. An opening wider than the assignment can pass every audio test but allow unrelated traffic.',
                first+' + 2 × '+count+' − 1 = '+last]],
            ['Other sessions',
              [3,'Application','TCP '+c.db,'The application’s records search needs the database listener. Its source restriction is already attached.'],
              [4,'Support','TCP '+c.rdp,'Remote Desktop is a separate, authorized support path. Test it without changing call signaling or database access.']]
          );
        },
        diagram: table(['Trial','Media ports','Result'],rows),
        tests: [
          check('Registration',reg,c.sip, 'Use the registrar’s signaling transport and port. A SIP response sets up the call. It does not carry the conversation.'),
          check('Audio',audible === count, audible + ' of ' + count + ' calls audible', 'The media stream uses separate UDP ports. Check both ports for the last call.'),
          check('Minimum opening',c.low === first && c.high === last,c.low + '–' + c.high,'With inclusive endpoints the last port is the first plus twice the number of calls minus one.'),
          check('Records search',c.db === 1433,'Application → TCP ' + c.db,'Use the database listener. Remote desktop serves a different application.'),
          check('Support session',c.rdp === 3389,'Support → TCP ' + c.rdp,'Use the approved RDP service on the support path only.'),
        ],
      };
    },
  };
}

function signIn(n) {
  const unit = ['Records','Pharmacy','Transport','Laboratory'][n % 4];
  const audience = 'hmn-' + unit.toLowerCase() + '-' + (12 + n);
  const others = ['hmn-test','hmn-legacy'];
  return {
    ticket: 'Restore single sign-on to a staff application. Keep the identity provider’s directory connection private and record each administrative command at the network devices.',
    facts: [['Identity','The browser uses a SAML assertion for ' + audience + '. A different audience must be refused.'],
      ['Directory','The identity provider reads staff groups over LDAPS on TCP 636. Ordinary LDAP on 389 has no StartTLS on this site.'],
      ['Trust','The replacement certificate must match the directory name and chain to the enrolled clinic CA. An unregistered self-signed leaf arrived with the appliance.'],
      ['Network operators','Switches require the approved per-command authorization and accounting service over TCP 49.']],
    fields: [
      pick('dir','Directory',['LDAP · 389','LDAPS · 636','HTTP · 80'],'LDAP · 389','LDAPS · 636'),
      pick('cert','Directory certificate',['Unregistered self-signed','Wrong hostname','Clinic CA · correct name'],'Unregistered self-signed','Clinic CA · correct name'),
      pick('web','Web federation',['Local users','SAML','TACACS+'],'Local users','SAML'),
      pick('audience','Service provider audience',[others[0],audience,others[1]],others[1],audience),
      pick('aaa','Device administration',['Local','SAML','TACACS+'],'Local','TACACS+')],
    read(c) {
      const transport = c.dir === 'LDAPS · 636', trusted = c.cert === 'Clinic CA · correct name';
      const federation = c.web === 'SAML' && c.audience === audience;
      const identity = transport && trusted;
      return {
        get follow() {
          return walk(this.tests,
            ['Staff access',
              [0,'Identity provider',c.dir,'Check transport and peer identity together. The directory certificate needs the correct host name and the approved trust chain.'],
              [1,c.web,c.audience,'A SAML assertion names the application intended to receive it. A valid identity for a different audience cannot create this session.',
                'Audience for '+unit+' · '+audience],
              [2,'Verified group',unit,'The application needs both a successful group lookup and an assertion meant for this service.']],
            ['Device access',
              note('Separate service','Switch','Command policy','TCP 49 required',
                'Device administration has a different client and purpose from the browser login. The operator must be accountable for each command.'),
              [3,c.aaa,'Audit log','TACACS+ supplies the per-command authorization and accounting used by these switches. The web federation setting cannot supply that log.']]
          );
        },
        diagram: records('Enrollment test', ['Directory','Test contact · ' + c.dir, c.cert, identity ? 'Group returned · ' + unit : 'Lookup refused'],
          ['Browser','Expected audience · ' + audience,'Received · ' + c.audience, !identity ? 'Identity provider has no staff group' : federation ? 'Session granted' : 'No accepted assertion'],
          ['Switch','Command authorization · ' + c.aaa,c.aaa === 'TACACS+' ? 'TCP 49 · event filed' : 'No central event']),
        tests: [
          check('Private group lookup',identity,c.dir + ' · ' + c.cert,'An encrypted directory connection still needs a trusted certificate and a matching hostname.'),
          check('Audience',federation,c.web + ' · ' + c.audience,'An assertion is issued to a specific service provider. Check its intended audience as well as the federation protocol.'),
          check('Staff session',identity && federation,!identity ? 'Group missing' : !federation ? 'No accepted assertion' : 'Single sign-on accepted',
            'The provider first retrieves group information. The application then evaluates the identity assertion.'),
          check('Administrative record',c.aaa === 'TACACS+', c.aaa,'Use the approved network AAA service. A browser assertion by itself does not authorize individual switch commands.'),
        ],
      };
    },
  };
}

function consult(n) {
  const duration = 9 + n * 2, idle = 3 + (n % 4), wait = idle * 60;
  const raw = 160 + n * 12, cap = Math.ceil(raw / (n % 2 ? 4 : 2));
  const codes = ['PCM','Compact','Narrow'];
  const quality = n % 2 ? 'Narrow' : 'Compact';
  return {
    ticket: 'Keep a consultation open while the clinician reads a report. Both endpoints accept the three codecs. Select the highest quality one that fits without congestion and protect the stream.',
    facts: [['Session',duration + ' min total. One pause of ' + wait + ' seconds. An idle timer expires at its stated limit. Use the shortest whole-minute timer that survives this pause.'],
      ['Encoding','PCM uses ' + raw + ' kb/s. Compact halves it. Narrow uses one quarter. Prefer less compression when both fit.'],
      ['Path','Available media payload ' + cap + ' kb/s. Header cost already allowed for.'],
      ['Privacy','Encrypted transport and explicit session close are required. A session that times out loses its place.']],
    fields: [number('idle','Idle timeout',1,30,1,idle + 1,'min'),
      pick('mode','Codec',codes,'PCM',quality),
      toggle('secure','Protect media',false,true),toggle('close','Close session on sign-out',false,true)],
    read(c) {
      const rate = raw / (2 ** codes.indexOf(c.mode));
      const keep = c.idle > idle;
      return {
        get follow() {
          return walk(this.tests,
            ['Session',
              [0,wait+' s pause',c.idle+' min timeout','Measure only the quiet period. Expiration occurs at equality, so the shortest whole-minute limit must exceed the pause.',
                c.idle+' × 60 = '+c.idle*60+' s'],
              [3,'Sign out','Release','Surviving an idle period is useful during the consultation. Release the session explicitly once the user signs out.']],
            ['Presentation',
              [1,c.mode,cap+' kb/s','Each encoding represents the same conversation at a different payload rate. Select the least compression that fits the measured capacity.',
                raw+' ÷ '+2**codes.indexOf(c.mode)+' = '+rate+' kb/s'],
              [2,'Media','Other endpoint','Encoding changes the representation and size. Confidentiality requires its own protected transport.']]
          );
        },
        diagram: table(['Event','Session','Payload'],[['Start','Open',rate + ' kb/s'],['After pause',keep ? 'Resumed':'Expired',rate <= cap ? 'Fits':'Congested'],
          ['Sign-out',!keep ? 'Expired' : c.close ? 'Closed':'Still open',c.secure ? 'Encrypted':'Clear']]),
        tests: [
          check('Session timer',c.idle === idle + 1,(keep ? 'Survives' : 'Expires') + ' · ' + c.idle + ' min',
            'A timer equal to the pause expires before the next message. Leave one whole minute beyond the pause and no extra idle time.'),
          check('Presentation format',c.mode === quality,rate + ' kb/s · ' + c.mode,'Divide the uncompressed rate by each codec’s compression ratio. Choose the least compressed stream that fits.'),
          check('Media confidentiality',c.secure,c.secure ? 'Protected stream' : 'Clear stream','Compression saves bandwidth. It does not make a stream private.'),
          check('Session close',keep && c.close,!keep ? 'Timed out' : c.close ? 'Released' : 'Session left open','Check normal teardown after a successful resume. A timeout cannot demonstrate intentional logout.'),
        ],
      };
    },
  };
}

function delegation(n) {
  const zone = 'office' + (12 + n) + '.hmn.test';
  const addr = '192.0.2.' + (81 + n), ns = 'ns' + (n + 1) + '.hmn.test';
  const alias = 'web' + (n + 1) + '.hmn.test';
  const token = 'verify-office-' + (n + 51);
  return {
    ticket: 'Publish the new office website and verify control of the domain. A test desk still has a temporary hosts-file override from staging.',
    facts: [['Parent','Delegate ' + zone + ' to ' + ns + '. The server already hosts this zone.'],
      ['Web alias','www.' + zone + ' must follow ' + alias + '. The target has an A record of ' + addr + '.'],
      ['Ownership','Verification at _check.' + zone + ' must return the literal text ' + token + '.'],
      ['Desktop','The browser consults the hosts file before DNS. Its staging entry points to 192.0.2.7. The test resolver has an empty cache.']],
    fields: [
      pick('server','Parent delegation',['A · ' + addr, 'NS · ns-old.hmn.test', 'NS · ' + ns],'NS · ns-old.hmn.test','NS · ' + ns),
      pick('www','www record',['A · ' + addr,'CNAME · ' + alias,'TXT · ' + alias],'TXT · ' + alias,'CNAME · ' + alias),
      pick('txt','_check record',['TXT · old','CNAME · ' + alias,'TXT · ' + token],'TXT · old','TXT · ' + token),
      toggle('clean','Remove staging override',false,true)],
    read(c) {
      const delegated = c.server === 'NS · ' + ns, text = c.txt === 'TXT · ' + token;
      const follows = c.www === 'CNAME · ' + alias;
      const reply = !delegated ? 'No authority' : follows || c.www === 'A · ' + addr ? addr : 'No address';
      const browser = c.clean ? reply : '192.0.2.7';
      return {
        get follow() {
          return walk(this.tests,
            ['Resolver',
              [0,'Parent',zone,'The parent NS record points to the authoritative name server for the child zone. A web address alone cannot delegate a zone.'],
              [1,'www',alias,'A CNAME follows the provider’s target name through address changes. Copying its current IP into a static A record can work today and fail after a move.'],
              [2,'_check','TXT','The verification service reads a literal value at a separate name. This record proves the requested DNS change and carries no routing information.']],
            ['Browser',
              note('Local lookup','Hosts file',c.clean?'Resolver':'Staging entry',c.clean?'Continue to DNS':'192.0.2.7',
                'This client consults its hosts file first. An old local entry can override a correct public answer.'),
              [3,'Direct query','Browser','Compare the resolver answer with the application destination. A public DNS change leaves local overrides in place.',
                'DNS · '+reply]]
          );
        },
        diagram: records('Fresh name lookups',['DNS','Parent reply · ' + c.server, 'www · ' + (delegated ? c.www : 'No response'), 'Address · ' + reply],
          ['Verifier','Question · _check.' + zone, delegated ? c.txt : 'Delegation failed'],
          ['Desk','Hosts match · ' + (c.clean ? 'None':'192.0.2.7'),'Browser · ' + browser]),
        tests: [
          check('Parent',delegated,c.server,'NS names a server responsible for the child zone. An A record alone does not delegate authority.'),
          check('Follow address changes',delegated && follows,delegated ? c.www : 'No authoritative answer','A direct address can work today but will not follow a changed target. Use an alias at www.'),
          check('Ownership',delegated && text,delegated ? c.txt : 'No verification record','The verifier reads a TXT record at a separate name. A CNAME cannot coexist with other data at its own name.'),
          check('Desk',browser === addr,browser,'Compare the direct DNS result with the desk. A local override wins here even when the authoritative data is correct.'),
        ],
      };
    },
  };
}

export const APPLICATIONS = [
  {
    id: 'F71', title: 'The night archive', district: 'data', tool: 'Transfer policy', practical: 'harden-switch',
    on: ['1.4.ftp','1.4.sftp','1.4.ssh','1.4.telnet','1.4.tftp','1.4.http','3.5.ssh','4.3.defaults','4.3.keys'],
    lesson: 'A service needs a compatible protocol at each end. A port number identifies the listener. SFTP uses SSH for encrypted transfer. A boot protocol and an administrative login serve different purposes.',
    experiment: 'Ask the FTP client to transfer on TCP 22. Check whether the secure subsystem accepts it.',
    takeaway: 'Read the protocol as well as the port. Constrain legacy services to their intended networks and complete credential handover.',
    notes: ['FTP SFTP TFTP SSH TCP UDP', 'Active FTP normally uses TCP 21 for commands and TCP 20 as the server’s data source. Passive FTP negotiates another port. SFTP runs over SSH. A TFTP transfer begins at UDP 69 and then uses the negotiated transfer identifiers.'],
    trials: [
      [{ transfer: 'FTP' }, 0, 'Move FTP to the SFTP listener on TCP 22. Does the archive accept the transfer?', 'The service expects an SSH session and a file subsystem. The FTP conversation is incompatible.'],
      [{ admin: 'Telnet' }, 1, 'Revert the management service to Telnet. Can the isolated boot request still succeed?', 'The TFTP listener stays available. The management channel now fails the privacy requirement.'],
    ],
    make: archive,
  },
  {
    id: 'F72', title: 'I hear ringing', district: 'voice', tool: 'Voice and application ports', practical: 'firewall-request',
    on: ['1.4.sip','1.4.udp','1.4.sql','1.4.rdp','1.4.tcp','4.1.least'],
    lesson: 'A SIP server handles signaling. Audio follows a different path, often with dynamic UDP ports. This phone system reserves two consecutive ports per call. The application and remote desktop have their own listeners.',
    experiment: 'Remove the final media port and compare the registration with the last audio check.',
    takeaway: 'A connected call can have silent audio. Validate the last stream at full load and keep each rule limited to its approved source and destination.',
    notes: ['SIP RTP VoIP SQL RDP', 'RTP carries media. This installation pairs it with a control port for RTCP. SIP commonly uses 5060, or 5061 with TLS. The database in this exercise is Microsoft SQL Server, and support uses the TCP side of RDP.'],
    trials: [
      [{ high: 16004 }, 0, 'Stop the UDP range one port early. Can the phones still register?', 'The registration uses TLS on 5061 independently. The last call is missing one required media port.'],
      [{ sip: 'UDP · 5060' }, 1, 'Switch signaling to UDP 5060 for the TLS-only registrar. Will all three calls carry audio?', 'No call is established, so even a correctly sized media range is unused.'],
    ],
    make: extension,
  },
  {
    id: 'F73', title: 'One badge, three services', district: 'security', tool: 'Identity handoff', practical: 'access-design',
    on: ['1.4.ldap','1.4.ldaps','4.1.ldap','4.1.saml','4.1.sso','4.1.tacacs','4.1.selfsig','4.1.pki'],
    lesson: 'A directory stores accounts and groups. An identity provider uses that data to issue an assertion for a specific web service. Network devices can use a separate service to authorize and record administrative commands.',
    experiment: 'Point the browser assertion at the retired service. Compare directory, browser and switch results.',
    takeaway: 'Trust, identity and authorization are distinct decisions. Check the certificate, directory lookup, intended service and command log separately.',
    notes: ['LDAP LDAPS SAML SSO TACACS+ CA', 'LDAP commonly uses TCP 389 and can use StartTLS when supported. This directory requires TLS from connection start on 636. A self-signed certificate can be trusted explicitly. The new leaf here is outside the approved trust store.'],
    trials: [
      [{ audience: 'hmn-legacy' }, 2, 'Keep the right group but send an assertion for a retired application. Will the new service grant a session?', 'A receiving application checks whether the assertion was intended for it. The directory can work even when the service refuses the assertion.'],
      [{ cert: 'Wrong hostname' }, 3, 'Give the staff directory a certificate for the wrong host. Does the separate switch command log still arrive?', 'The switch uses a different AAA service. The directory identity check fails independently.'],
    ],
    make: signIn,
  },
  {
    id: 'F74', title: 'Hold the line', district: 'ward', tool: 'Session playback', practical: 'osi-sort',
    on: ['1.1.l5','1.1.l6','4.1.transit','5.4.cong','5.4.thru'],
    lesson: 'The OSI model groups opening, maintaining and closing a conversation under session functions. Encoding, compression and encryption are presentation functions. Real applications often combine them.',
    experiment: 'Set the idle timer to exactly the pause. Compare the session resumption with the media format.',
    takeaway: 'An idle timeout can interrupt a valid stream. Correct compression can solve a capacity problem while leaving confidentiality and session lifetime unchanged.',
    notes: ['OSI TLS', 'A codec changes the representation of the media. Less data per second helps a constrained link. Privacy needs its own mechanism. The timer measures silence, not the total duration of an active consultation.'],
    trials: [
      [{ idle: 3 }, 0, 'Set an idle limit of three minutes. Will a pause of 180 seconds resume the same session?', 'On this service expiry wins at equality. A timer of four minutes is the shortest allowed setting that survives.'],
      [{ mode: 'PCM' }, 2, 'Use the raw codec on this protected call. Does confidentiality remain in place?', 'The encrypted transport is still selected. The raw stream now exceeds the site’s capacity.'],
    ],
    make: consult,
  },
  {
    id: 'F75', title: 'Still in staging', district: 'public', tool: 'DNS delegation trace', practical: 'dns-zone',
    on: ['3.4.ns','3.4.cname','3.4.txt','3.4.hosts','3.4.a','3.4.auth'],
    lesson: 'A parent names the child’s authoritative servers with NS records. A CNAME refers one name to another. A TXT record can prove control. A local hosts file may override the result for one client.',
    experiment: 'Keep the local hosts entry while publishing the correct records. Compare a direct query with the browser destination.',
    takeaway: 'Check the authority chain, the record type and the client’s own resolution path. A good direct query does not guarantee every application will use the answer.',
    notes: ['DNS NS CNAME TXT A', 'A direct A record supplies an IPv4 address. A CNAME follows its target’s current record. The separate TXT at _check avoids attaching other records to the alias itself.'],
    trials: [
      [{ clean: false }, 3, 'Keep the staging entry on the desk. Will its browser reach the newly published address?', 'The hosts file supplies 192.0.2.7 before the browser asks DNS. Other clients can already see the new site.'],
      [{ www: 'A · 192.0.2.81' }, 3, 'Replace the alias with today’s correct A record. Can this browser still reach the site today?', 'The address matches now. A later target change will leave the directly configured A record behind.'],
    ],
    make: delegation,
  },
];
