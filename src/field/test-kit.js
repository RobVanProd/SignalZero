// A site-specific test kit. Commands select modeled, read-only observations.
// The same job data drives the transcript, changes and acceptance readings.
import { walk, note } from './signals.js';
import { check, number, pick, records, toggle } from './instruments.js';

function kit(...views) {
  return { ...records('Read-only test kit  /  Simulated', ...views.map(([name, command, why, ...text]) =>
    [name, '> ' + command, ...text])), commands: views.map(([,command,why]) => [command,why]) };
}

function desks(n) {
  const subnet = '10.' + (120 + n) + '.17.';
  const units = ['Oak', 'Elm', 'Ash'];
  const offline = units[n % 3], copied = units[(n + 1) % 3], good = units[(n + 2) % 3];
  const routers = [1, 2, 254].map(i => subnet + i);
  const mac = i => '02-a6-02-00-17-0' + (i + 1);
  const active = (n + 1) % 3;
  const other = routers[(active + 1) % 3];
  return {
    ticket: 'Two carts lost records access. One DHCP reservation was disabled and a different cart kept a static address from another ward. The third cart must stay on its fixed address. Use its ARP cache to select the gateway for the two leases.',
    facts: [['Ward', subnet + '0/24. The DHCP server has no open pool. It leases only to carts with an active reservation. Only the assigned router forwards traffic to records.'],
      ['Route label', 'Router MAC ' + mac(active) + '. The other two neighbors are local appliances.'],
      ['Shift log', 'Original client snapshots survive deployment. The live test pings 10.42.10.20 from each cart.']],
    fields: [
      pick('lease', 'Enable reservation for', units, good, offline),
      pick('auto', 'Remove old static IP from', units, offline, copied),
      pick('router', 'Router offered with lease', routers, other, routers[active]),
    ],
    read(c) {
      const home = units.indexOf(good);
      const retained = c.auto !== good && c.lease !== good;
      const count = +(c.lease === offline) + +(c.auto === copied);
      const ping = count * +(c.router === routers[active]);
      const snapshot = units.map((u,i) => [u + '   DHCP ' + (u === offline ? 'Yes' : 'No'),
        '  IPv4 ' + (u === offline ? '169.254.41.9/16' : u === copied ? '10.77.90.22/24' : subnet + (60 + i) + '/24')]);
      return {
        get follow() {
          return walk(this.tests,
            ['Client records',
              note('Read ipconfig',offline,copied,'169.254.41.9 / 10.77.90.22',
                'Compare DHCP status on both carts. A link-local fallback with DHCP enabled points to a missing lease. A static address from the old site calls for a different change.'),
              [0,'Reservation '+c.lease,'Automatic '+c.auto,'Enable the missing reservation for the first client. Return the other client to automatic configuration so it can use the local service.'],
              [1,good,'Control station','A correct static address in the ward does not need either change. Verify that the unaffected profile stayed intact.']],
            ['Next hop',
              note('Read arp -a',mac(active),routers[active],'Match the assigned router label',
                'Several appliances can answer on this LAN. Map the known gateway hardware address to the correct local IP before advertising it.'),
              [2,c.router,'10.42.10.20','Use the new lease settings for both probes. Receiving a lease says nothing about whether the offered neighbor can route to records.']]
          );
        },
        diagram: kit(
          ['Address log', 'ipconfig /all', 'A self-assigned 169.254 address can appear when a DHCP client has no usable lease. A static address from a different subnet is a different problem.',
            'Original carts', ...snapshot.flat()],
          ['Neighbor log', 'arp -a', 'Read across from the router hardware address on the work order. The ARP table lists neighbors. It does not say which of them is the gateway.',
            good + ' · original cache · ' + subnet + (60 + home), 'Internet Address    Physical Address', routers.map((r,i) => r.padEnd(20) + mac(i))],
          ['Probe records', 'ping 10.42.10.20', 'An ICMP reply proves this small exchange made the round trip. The charts application also needs an application check.',
            'Live echo test', units.map(u => u + '   ' + (u === good ? (retained ? 'Reply' : 'Address changed') :
              (u === offline ? c.lease === offline : c.auto === copied) && c.router === routers[active] ? 'Reply' : 'No response'))]),
        tests: [
          check('Two leases', count === 2, count + ' of 2 carts on local leases', 'Restore the reservation for the self-assigned cart. The static cart still needs its profile reset to automatic.'),
          check('Fixed station', retained, good + (retained ? ' remains static' : ' profile changed'), 'Do not include the correctly addressed static cart in either change.'),
          check('Routed echoes', ping === 2, ping + ' of 2 new clients received replies', 'Compare the hardware address in the label with the ARP cache. Use the neighboring IP on the same row.'),
        ],
      };
    },
  };
}

function hop(n) {
  const path = n % 2 ? 'IPv6' : 'IPv4', families = ['IPv4','IPv6'];
  const dest = ['10.37.' + (n+1) + '.50', '2001:db8:37:' + (n+1) + '::50'];
  const networks = [dest[0].slice(0,-2) + '0/24', dest[1].slice(0,-2) + '/64'];
  const ports = ['Gi0/1','Gi0/2','Gi0/3'];
  const reserve = ports[(n+2)%3], dead = ports[n%3];
  return {
    ticket: 'On a dual-stack path, one destination stops replying. Both traces show a silent intermediate hop. Find the family with a real end-to-end failure. Float its backup route behind OSPF and keep it useful during a cut.',
    facts: [['Endpoint', dest.join('  /  ') + '. The two protocol families use separate tables.'],
      ['Primary', 'Both families learn the same destination prefixes via OSPF at distance 110 on Gi0/0.'],
      ['Reserve', 'Standby circuit ' + reserve + '. ' + dead + ' is up, but its circuit no longer reaches the destination. Use administrative distance above 110 and below 255. Do not edit the other family.']],
    fields: [pick('family','Table to edit',families, path === 'IPv4' ? 'IPv6' : 'IPv4',path),
      pick('port','Standby circuit',ports,dead,reserve),
      number('ad','Static route distance',1,255,1,200)],
    read(c) {
      const fixed = path === c.family, preferred = fixed && c.ad > 110;
      const usable = fixed && c.port === reserve && c.ad < 255;
      const views = families.map((family,i) => {
        const incident = path === family, selected = c.family === family;
        const ad = selected ? c.ad : incident ? 1 : 200;
        const port = selected ? c.port : incident ? dead : reserve;
        const learned = ad > 110;
        const reply = learned || port === reserve;
        const original = incident ? '  3   *  *  *   No destination reply' : '  3   8 ms   ' + dest[i];
        return { family, cmd: 'tracert ' + (i ? '-6 ' : '-4 ') + dest[i],
          first: incident ? 'S   ' + networks[i] + '  [1/0]  ' + dead : 'O   ' + networks[i] + '  [110/30]  Gi0/0',
          route: (learned ? 'O   ' : 'S   ') + networks[i] + '  [' + (learned ? '110/30' : ad + '/0') + ']  ' + (learned ? 'Gi0/0' : port),
          trace: ['Before change', '  1   1 ms   Local gateway', '  2   *  *  *   Request timed out.', original, 'Live destination',
            reply ? '  3   8 ms   ' + dest[i] : '  3   *  *  *   No destination reply'] };
      });
      return {
        get follow() {
          return walk(this.tests,
            ['Compare traces',
              note('Hop two','IPv4','IPv6','Both intermediate hops are silent',
                'A router can forward a probe without sending a trace response. Compare the last hop in the two original traces before locating the failed family.'),
              [0,c.family,'Original reports','IPv4 and IPv6 use independent routing tables. Change only the table whose final destination stopped replying.'],
              [1,'Static '+c.ad,'OSPF 110','For equal prefixes in the selected family a lower administrative distance wins. Keep the backup farther away than the learned route.']],
            ['Cut',
              note('Withdraw','Gi0/0',c.port,'Reserve circuit · '+reserve,
                'Remove the learned candidate in a separate drill. A floating route that is invisible during normal operation must now be usable.'),
              [2,'Distance '+c.ad,'Backup circuit','A distance of 255 prevents installation. The alternate must use the designated working interface as well as an eligible distance.']]
          );
        },
        diagram: kit(...views.map(v => [v.family + ' trace', v.cmd, 'Check the destination row. A router may forward packets without answering an expired hop-limit probe.', ...v.trace]),
          ...views.map((v,i) => [v.family + ' table', 'show ' + (i ? 'ipv6' : 'ip') + ' route', 'A leading O marks OSPF. S means static. Inside the brackets, the first number is distance and the second is metric.', 'Before change', v.first, 'Live', v.route])),
        tests: [
          check('Right table', fixed, fixed ? path + ' incident selected' : 'Other family changed',
            'Look at both destination replies and both installed routes. The undesired static entry gives away the affected family.'),
          check('Primary route', preferred, views[path === 'IPv4' ? 0 : 1].route.replace(/ +/g,' '), 'Pick a distance higher than 110 for the identical prefix. Distance 110 is a tie and does not meet the preference rule.'),
          check('Backup cut test', usable, usable ? 'Destination replies via ' + reserve : 'No usable standby for ' + path,
            'Compare the standby port with the order. A route at distance 255 cannot be installed.'),
        ],
      };
    },
  };
}

function forward(n) {
  const zone = ['ward','hall','front'][n%3] + '.ops.example', name = 'list' + n + '.' + zone;
  const base = '10.31.' + (20+n) + '.', addr = base + (50+n), wrong = base + (40+n);
  const resolver = base + '10', master = base + '11';
  const probe = n%2 ? 'Old zone' : 'Forged reply';
  const stored = n%2 ? wrong : addr;
  return {
    ticket: 'One chart name opens the wrong destination. Compare the saved answers with the source of record. A trusted incident report identifies whether a reply was forged or a zone was left stale. Restore the named forward record, protect answers and clear stale resolver data.',
    facts: [['Owner register', name + ' should return ' + addr + '. Leave unrelated names and reverse records alone.'],
      ['Servers', 'Authorized primary ' + master + '  /  recursive resolver ' + resolver + '.'],
      ['Incident report', n%2 ? 'The signed primary still lists the retired address. All clients got that signed answer.' :
        'The primary data is correct. Security confirmed a forged answer at the recursive resolver.']],
    fields: [
      pick('response','Record for handover',['Forged reply','Old zone','Reverse lookup error'],'Reverse lookup error',probe),
      pick('zone','Publication target',[zone, 'in-addr.arpa', 'portal.example'], 'in-addr.arpa',zone),
      pick('a','Publish A value',[wrong,addr,master],wrong,addr),
      toggle('secure','Validate signed answers',false,true),
      toggle('reset','Refresh resolver cache',false,true),
    ],
    read(c) {
      const rightZone = c.zone === zone;
      const primary = rightZone ? c.a : stored;
      const answer = c.reset ? primary : wrong;
      const label = c.response === probe;
      const lookup = (server, r) => ['Server   ' + server, 'Name     ' + name, 'Address  ' + r];
      return {
        get follow() {
          return walk(this.tests,
            ['Compare answers',
              note('Original records','Primary','Resolver',stored+' / '+wrong,
                'Query each server directly. If both serve the retired value, check the publication. If they disagree, use the supplied integrity report to distinguish stale data from an invalid reply.'),
              [0,'Report',c.response,'Use the independent report when recording the cause. A disagreement between two addresses alone cannot establish forgery.'],
              [1,c.zone,'A record','Change only the forward zone that owns this name. A reverse record maps an address back to a name.']],
            ['Verify',
              [2,'Signed test','Resolver','The supplied invalid record must be rejected. A valid signature alone cannot make an outdated address current.'],
              [3,resolver,'Client','Refresh the cached result after verifying publication. Check that a new lookup agrees with the owner register.',
                'Primary now · '+primary]]
          );
        },
        diagram: kit(
          ['Primary log', 'nslookup ' + name + ' ' + master, 'Read the server and the answer separately. A direct query here shows the owner’s published data before the change.', 'Original', lookup(master, stored)],
          ['Resolver log','nslookup ' + name + ' ' + resolver,'The recursive resolver can hold an older or invalid answer. Compare the original record with the independent incident report.', 'Original', lookup(resolver,wrong)],
          ['Client now','nslookup ' + name,'This fresh lookup uses the configured resolver and reports the currently served answer.', 'Live',lookup(resolver,answer)]),
        tests: [
          check('Cause documented', label, label ? 'Agrees with the independent report' : 'Contradicts independent report', 'A wrong result alone cannot establish spoofing. Use the primary data and confirmed incident report.'),
          check('Publication scope', rightZone && primary === addr, c.zone + ' · A ' + c.a, 'Find the forward zone ending the client name. A maps the name to its required IPv4 address.'),
          check('Forged response test', c.secure, c.secure ? 'Bogus signed fixture rejected' : 'Bogus signed fixture accepted', 'Validation checks signed data. It cannot repair an obsolete record signed by the owner.'),
          check('Client lookup', answer === addr, 'Resolver returns ' + answer, 'After publication, refresh the stale cache and repeat the client query.'),
        ],
      };
    },
  };
}

function moved(n) {
  const vlan = 112 + n, dormant = vlan + 21, gateway = '10.45.' + vlan + '.1';
  const ports = ['Gi0/2','Gi0/3','Gi0/4'], jack = ports[n%3];
  const other = ports[(n+1)%3];
  const access = 'ACCESS-' + (n+1), route = 'DIST-' + (n+1);
  return {
    ticket: 'An access switch was replaced. Bring one terminal onto the existing routed network. Keep the nurse call port in service. The new switch forwards frames. Only the distribution switch can route between networks.',
    facts: [['Layer 1', 'Outlet J' + (n+8) + ' → ' + access + ' ' + jack + '. ' + other + ' carries live calls.'],
      ['Layer 2', 'Terminal VLAN ' + vlan + '. The existing trunk carries it. Check the VLAN database and the untagged port.'],
      ['Layer 3', 'The gateway is ' + gateway + ' on the distribution switch. Leave the workstation address unchanged.']],
    fields: [
      pick('at','Add VLAN on',[access,route],route,access),
      number('tag','Create VLAN',11,4094,dormant,vlan),
      pick('port','Untagged port',ports,other,jack),
      pick('gateway','Route at',[access,route],access,route),
    ],
    read(c) {
      const created = c.at === access && c.tag === vlan;
      const edge = c.port === jack && created;
      const l3 = c.gateway === route;
      const port = p => p === c.port ? vlan : p === other ? 10 : 1;
      const listed = tag => ports.filter(p => port(p) === tag).join(' ') || '—';
      return {
        get follow() {
          return walk(this.tests,
            ['Access',
              note('Cable register','J'+(n+8),access,'Terminal on '+jack,
                'Match the outlet to its actual local port first. A port with the same number on another switch is a different interface.'),
              [0,c.at,'VLAN '+c.tag,'The trunk already permits this tag. Look for the VLAN in the replacement switch’s own database.'],
              [1,'Terminal',c.port,'The access switch classifies incoming untagged frames by their port. Confirm that the mapped terminal port belongs to the active VLAN.']],
            ['Preserve service',
              [2,other,'Nurse call','Check the neighboring live jack against its earlier VLAN. Moving that jack can interrupt calls while leaving the terminal untouched.'],
              [3,c.gateway,gateway,'Follow the VLAN over the existing trunk to the switch virtual interface. Inter-network forwarding happens at the distribution switch.']]
          );
        },
        diagram: kit(
          ['VLAN list','show vlan brief','Each VLAN must exist on the switch that uses it. Assigning a port to an absent VLAN leaves that port inactive on this teaching switch.',
            access, 'VLAN  Name        Status  Ports',
            '1     default     active  ' + listed(1), '10    CALL        active  ' + listed(10),
            c.at === access ? String(c.tag).padEnd(6) + 'ADDED       active  ' + listed(c.tag) : 'No additional VLANs'],
          ['Access port','show interfaces ' + jack + ' switchport','The access VLAN handles untagged frames arriving at this physical port. Check whether the VLAN is active in the local database.',
            access + ' · ' + jack, 'Operational Mode: static access', 'Access Mode VLAN: ' + port(jack) + (port(jack) === vlan && !created ? ' (inactive)' : ' (active)')],
          ['Uplink','show interfaces trunk','A trunk can allow a tag that is missing from the local VLAN database. Check the active list separately.',
            'Port  Allowed VLANs','Gi0/24  1,10,' + vlan, 'Allowed and active', 'Gi0/24  1,10' + (created ? ',' + vlan : '')],
          ['Gateway','show ip interface brief','A switch virtual interface (SVI) can be the default gateway on a switch with routing enabled. Compare the device name with the physical diagram.',
            route + ' · IP routing enabled','Vlan' + vlan + '   ' + gateway + '   up/up', access + ' · layer 2 only']),
        tests: [
          check('Database', created, c.at + ' · VLAN ' + c.tag + (created ? ' active at access' : ' missing at access'),
            'Look up the expected VLAN in the access switch list. A routing interface on a different switch cannot create the local VLAN.'),
          check('Untagged frame', edge, jack + ' · VLAN ' + port(jack) + (edge ? ' forwarding' : ' outside terminal service'), 'Match the wall jack to the untagged port. Check the trunk active list after adding the VLAN.'),
          check('Nurse call', c.port !== other, other + ' · VLAN ' + port(other), 'Compare the fixed patch schedule with the port list. Calls must remain in VLAN 10.'),
          check('Routing point', l3, c.gateway + (l3 ? ' · gateway SVI present' : ' · forwarding only'), 'Inspect the gateway list. Only the layer 3 switch can route this traffic.'),
        ],
      };
    },
  };
}

function ceiling(n) {
  const choices = [1,6,11], clean = choices[n%3], blocked = choices[(n+1)%3];
  const ports = ['Gi0/9','Gi0/10','Gi0/11'], port = ports[(n+1)%3];
  const managed = !(n%2), units = ['Ad hoc pair','Autonomous AP','Lightweight AP'];
  const model = units[managed ? 2 : 1];
  const busy = ch => ch === clean ? 10+n : ch === blocked ? 77 : 63;
  const power = 18 + n;
  return {
    ticket: 'The ceiling radio was replaced by a temporary cart. Return the handhelds to an infrastructure network and prove useful throughput. Keep the camera on. This site only permits 20 MHz channels 1, 6 and 11.',
    facts: [['Equipment', 'New radio draws ' + power + ' W. Only one port has a denied request for that amount. Reserve that port.'],
      ['Control', managed ? 'City controller reachable. A lightweight AP must take the profile from it.' : 'No controller at this site. The AP must store and run its local profile.'],
      ['Survey', 'The handheld has a 50 Mb/s payload ceiling before neighboring airtime. Test target ≥ 40 Mb/s. A battery-powered analyzer measures each channel even with the AP off.']],
    fields: [pick('port','Enable 30 W on',ports,ports[n%3],port),
      pick('mode','Network device',units,'Ad hoc pair',model),
      pick('ch','Channel',choices,blocked,clean)],
    read(c) {
      const on = c.port === port, infra = c.mode !== units[0], ready = on && c.mode === model;
      const speed = ready ? Math.floor(50 * (1 - busy(c.ch)/100)) : 0;
      return {
        get follow() {
          return walk(this.tests,
            ['Radio',
              [0,c.port,power+' W request','Match the denied power request in the switch report with the installed radio. A neighboring port receiving extra power cannot start this AP.'],
              [1,c.mode,managed?'Controller':'Local settings','A lightweight AP depends on an available controller here. An autonomous AP can hold its own configuration. A peer pair supplies neither infrastructure service.'],
              note('Survey','Channel '+c.ch,'Available airtime','100% − '+busy(c.ch)+'% = '+(100-busy(c.ch))+'%',
                'The independent analyzer still works before the replacement AP comes online. Neighbors on this channel consume part of the available time.'),
              [2,'Handheld','40 Mb/s target','Apply the available time fraction to the local payload ceiling. This tests the radio service independently of the external circuit.',
                '50 × '+(100-busy(c.ch))+'% · whole Mb/s']]
          );
        },
        diagram: kit(
          ['Power','show power inline','Match the denied requested watts to the radio label. A powered camera is a live user on a different port.',
            'Initial denial  ' + port + '  ' + power + ' W', 'Live', 'Port    State  Requested  Limit', ports.map(p => (p + '  ').padEnd(8) +
              (p === port ? (on ? 'on    ' : 'deny  ') + power + ' W' : p === ports[n%3] ? 'on    7 W ' : 'off   0 W ') +
              '       ' + (p === c.port ? '30 W' : '15.4 W'))],
          ['Channels','Wi-Fi analyzer','Read the proportion of airtime already used on each legal channel. A lower number leaves more opportunities to send.',
            '2.4 GHz  ·  20 MHz', choices.map(i => 'Ch ' + i + '   busy ' + busy(i) + '%')],
          ['Transfer','Speed tester','The local test server removes the internet provider from this measurement. The remaining airtime limits the useful payload.',
            'Local payload · 30 s', ready ? speed + ' Mb/s' : 'No client session', 'Wired control 940 Mb/s']),
        tests: [
          check('Power negotiation', on, port + (on ? ' · ' + power + ' W delivered' : ' · request denied'), 'Find the requested wattage and port in the switch power table.'),
          check('Managed profile', c.mode === model, infra ? c.mode + (c.mode === model ? ' · profile available' : ' · no matching configuration') : 'Ad hoc · no infrastructure AP',
            'A direct peer link offers no AP. A lightweight AP needs a controller here. An autonomous one can hold a local configuration.'),
          check('Local speed', speed >= 40, speed + ' Mb/s · ' + busy(c.ch) + '% neighboring airtime', 'Choose the least busy permitted channel. Multiply the available fraction by 50 and round down.'),
        ],
      };
    },
  };
}

export const TEST_KIT = [
  {
    id: 'F91', title: 'Three carts', district: 'ward', tool: 'Cart test kit', practical: 'odd-host',
    on: ['1.7.apipa','1.4.icmp','5.3.wrongip','5.5.arp','5.3.gw','3.4.reserve'],
    lesson: 'A PC can choose a link-local IPv4 address when its DHCP request goes unanswered. Another PC may have a perfectly valid address for the wrong floor. Read the DHCP setting and prefix before changing either.',
    experiment: 'Choose another local neighbor as gateway. Compare the lease count with the echo replies.',
    takeaway: 'A lease can be valid even when its gateway is wrong. ARP helps compare a local address with the physical label on the router.',
    notes: ['APIPA ARP ICMP', 'Automatic Private IP Addressing uses 169.254.0.0/16 on this Windows network. It cannot take you through the router. An ICMP echo checks a round trip to a specific host.'],
    trials: [
      [{router:'10.120.17.254'},2,'Select the last local address as the router. Will both new clients get an echo reply from records?', 'That address belongs to a local appliance. It never forwards traffic out of the ward.'],
      [{auto:'Oak'},1,'Change Oak to automatic instead of Elm. Does Ash keep its fixed profile?', 'Ash is outside both edits. Elm still has a static address from the other ward.'],
    ],
    make: desks,
  },
  {
    id: 'F92', title: 'The quiet hop', district: 'branch', tool: 'Dual-stack traces', practical: 'route-pick',
    on: ['1.8.dual','2.1.ospf','5.5.trace','5.5.shroute','2.1.ad','1.4.icmp'],
    lesson: 'The IPv4 and IPv6 tables make separate decisions. A trace asks successive routers for a reply by limiting how far each probe travels. A router can stay silent while forwarding packets to the destination.',
    experiment: 'Give the static route distance 255. Check the primary trace and the cut test separately.',
    takeaway: 'A silent middle hop followed by a reply is evidence of forwarding. Route preference can hide a broken standby until you deliberately remove the primary.',
    notes: ['ICMP OSPF', 'The brackets in the table show administrative distance and metric. OSPF has distance 110 here. A static route with a higher usable distance waits behind an OSPF route to the same prefix.'],
    trials: [
      [{ad:255},2,'Set the static distance to 255. Does a route remain after the primary fails?', 'A distance of 255 makes the route unusable even when no better route exists.'],
      [{port:'Gi0/1'},1,'Point the standby at the circuit that leads nowhere. Does OSPF still carry normal traffic?', 'The static route has higher distance. The primary remains selected until the cut.'],
    ],
    make: hop,
  },
  {
    id: 'F93', title: 'The signed mistake', district: 'clinic', tool: 'Answer comparison', practical: 'dns-zone',
    on: ['3.4.fwd','5.5.nslookup','4.2.dnss','3.4.a','3.4.dnssec'],
    lesson: 'DNS maps a name to an address using a forward zone. A recursive resolver can return cached data. Ask the primary and the resolver separately and compare them with the owner’s register. A mismatch alone does not identify an attack.',
    experiment: 'Change the signed address and refresh the cache. Check whether validation also detects factual mistakes by the owner.',
    takeaway: 'Signed data can still be out of date. A direct lookup, independent records and confirmed evidence distinguish a bad publication from a forged reply.',
    notes: ['DNS DNSSEC', 'Read the queried server first, then the name and address in the answer. A forward A record points to IPv4. A reverse PTR record answers a different question.'],
    trials: [
      [{a:'10.31.20.40'},3,'Publish the retired address with valid signatures. Does the client reach the current destination?', 'The data is authentic but obsolete. Validation does not consult the owner’s register.'],
      [{reset:false},2,'Leave the old answer cached. Does the validator still reject a new forged test answer?', 'Validation still works. Previously stored answers are checked separately by the client test.'],
    ],
    make: forward,
  },
  {
    id: 'F94', title: 'The missing floor', district: 'clinic', tool: 'Switch inspection', practical: 'switch-port',
    on: ['1.2.switch','2.2.db','3.1.layers','5.5.shvlan','5.5.shint','5.3.vlan'],
    lesson: 'Read three views of the same desk. The physical diagram locates its cable. The layer 2 plan identifies its VLAN. The layer 3 plan locates the router that moves traffic between networks.',
    experiment: 'Remove the local VLAN. Compare the port setting with the active trunk list.',
    takeaway: 'A tag permitted across a trunk can still be absent from a switch. Check the database, access port, active list and routing interface separately.',
    notes: ['VLAN LAN IP', 'This access model keeps a port inactive when its assigned VLAN is absent. Some real switch software creates a VLAN automatically. A switched virtual interface is the address of the network on the routing switch.'],
    trials: [
      [{tag:133},1,'Add VLAN 133 instead of 112. Will the terminal’s untagged frames cross the uplink?', 'The terminal is still assigned to 112. The trunk permits it but it is missing from the local database.'],
      [{gateway:'ACCESS-1'},0,'Move the gateway to the layer 2 access switch. Is the terminal VLAN still in its database?', 'The local VLAN remains active. The access switch cannot provide the requested routed service.'],
    ],
    make: moved,
  },
  {
    id: 'F95', title: 'Above the ceiling', district: 'public', tool: 'Radio test kit', practical: 'wifi-complaints',
    on: ['2.3.adhoc','2.3.infra','2.3.aptype','5.5.shpower','5.5.wifi','5.5.speed','5.2.budget'],
    lesson: 'A working wireless network needs power, a compatible access point and time to transmit. A battery-operated analyzer can hear neighbors even when your own radio is dark.',
    experiment: 'Leave only the temporary ad hoc pair. Compare the power report with the local transfer test.',
    takeaway: 'An analyzer measures the channel. A speed test measures an entire path. A wired control and a local destination narrow the part you are measuring.',
    notes: ['AP PoE WLAN', 'Ad hoc peers talk directly. An infrastructure network has an access point. At this site the lightweight radio depends on a controller while an autonomous AP stores its own settings.'],
    trials: [
      [{ch:6},2,'Move to the busiest channel. Will local payload still reach 40 Mb/s?', 'Only 23% of the channel remains. That supports about 11 Mb/s of payload in this model.'],
      [{mode:'Ad hoc pair'},0,'Leave the handhelds in peer mode. Does the powered port still grant the requested watts?', 'The ceiling device still draws power. Peer mode leaves the handhelds without the infrastructure service.'],
    ],
    make: ceiling,
  },
];
