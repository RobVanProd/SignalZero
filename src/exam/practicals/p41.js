// Practicals for objective 4.1
const NEEDS = {
  RADIUS: [
    ['Everyone joins the Wi-Fi with a personal account. The access points ask a central server, and its reply also contains the right VLAN.', 'Wi-Fi with personal accounts', 'Users connect to the network, and one reply brings both the decision and the VLAN. That is RADIUS.'],
    ['Remote workers open the VPN with a personal account. The gateway can send its requests only to UDP 1812.', 'Login to the VPN', 'UDP 1812 is the port of RADIUS, and a VPN is a way onto the network.'],
    ['The wall jacks in the meeting rooms stay blocked until a central server knows who has plugged in (802.1X).', 'Wall jacks that ask first', 'Switches with 802.1X ask a RADIUS server before they open a port.'],
  ],
  'TACACS+': [
    ['Administrators log in to the switches. Every single command is checked against a central list before it runs.', 'Administrators on the switches', 'Permissions down to single commands, on network devices: TACACS+.'],
    ['The trainee may use show commands on routers and switches, nothing else. One server keeps this rule for all of them.', 'The trainee on routers and switches', 'Only TACACS+ lets a server authorize each command of an administrator.'],
    ['The auditor wants to know who typed which command on the routers. Someone who captures the traffic must not be able to read the commands.', 'A record of commands on the routers', 'Administrators on network devices, and everything after the header encrypted: TACACS+.'],
  ],
  LDAPS: [
    ['The printer looks up email addresses in the list of employees. Nobody logs in for this, but the traffic must be encrypted.', 'Address book of the printer', 'It only looks something up in the directory. LDAPS does that inside TLS.'],
    ['The scheduling program asks the directory which group a person is in. The firewall permits TCP 636 for it.', 'Groups for the scheduling program', 'A query to the directory on TCP 636 is LDAPS.'],
    ['Every night the door system checks whether all badge holders are still in the list of employees. The list is a directory, and the traffic must be encrypted.', 'Nightly check of the badge holders', 'It sends an encrypted query to the directory: LDAPS.'],
  ],
  SAML: [
    ['Everyone takes online courses from another company. Its website should trust our own login page and never see a password.', 'Website with online courses', 'A website of another company trusts a signed statement from our login page: SAML.'],
    ['The pay stubs are on the website of a payroll company. Employees should not need another password for it.', 'Website with the pay stubs', 'Our login page vouches for employees to a website of another company: SAML.'],
    ['The travel agency offers: "Send us a signed statement about who is booking, and we need no accounts of our own."', 'Website of the travel agency', 'A signed statement about a person, for a website: that is SAML.'],
  ],
};

const FACTORS = ['A PIN', 'A security question', 'An authenticator app', 'A smart card', 'A fingerprint'];
// [who, what is special about them, why only this factor fits]
const GROUPS = {
  'A smart card': [['The cleaning crew', 'They wear gloves all day, and their phones stay in the locker.', 'Gloves rule out the fingerprint, the locker rules out the phone. A PIN and a security question are something you know, like the password.'], ['The kitchen staff', 'Their hands are wet or covered in flour, and phones are not allowed near the food.', 'Such fingers cannot be scanned, and there is no phone. A PIN and a security question are something you know, like the password.']],
  'An authenticator app': [['The night watch', 'All of them carry a company phone. There is no budget for cards or readers.', 'No cards, no readers, but a phone in every pocket. A PIN and a security question are something you know, like the password.'], ['The on-call technicians', 'They log in from anywhere, often on a borrowed computer without any reader. All of them have a company phone.', 'A borrowed computer reads neither cards nor fingers. A PIN and a security question are something you know, like the password.']],
  'A fingerprint': [['The machine room crew', 'Because of the machines, they may not carry anything in their pockets, no card and no phone. Their hands are bare and clean.', 'With empty pockets, only something they are is left. A PIN and a security question are something you know, like the password.'], ['The interns', 'They stay for only two weeks and get neither a card nor a phone. The computer at their desk has a fingerprint reader.', 'No card and no phone, but a reader: what is left is something they are. A PIN and a security question are something you know, like the password.']],
};

const CONTROLS = {
  Geofencing: [['The tablets must lock themselves as soon as they leave the grounds.', 'Tablets that leave the grounds', 'A boundary on the map: outside it, the tablet locks itself.'], ['The booking program may be opened only on the grounds. The tablets know where they are.', 'Booking program only on the grounds', 'The condition is the location, so geofencing.']],
  'Permitted login times': [['The accounts of the summer staff are needed from 6:00 to 20:00. In July one was used at 2:00.', 'Accounts of the summer staff', 'The condition is the time of day.'], ['Nobody works on Sundays. Still, someone logged in last Sunday with a stolen password.', 'Logins on Sundays', 'On a day without work, no login is needed, so none is accepted.']],
  'A badge lock with a log': [['Only five people may enter the server room, and we want to look up later whose badge opened the door.', 'Door of the server room', 'It keeps everyone else out and records each badge.'], ['A key to the network closet was lost last year, and the lock had to be replaced. That should not happen again.', 'Door of the network closet', 'A lost badge is deactivated in the list. The lock stays.']],
  'A camera': [['Tools disappear from the storeroom, although the door log shows only our own badges. We want to see who carries them out.', 'Tools that disappear', 'The log knows badges. A camera shows people and what they carry.'], ['Someone keeps pushing the emergency button at the entrance for fun. We want to know who.', 'Emergency button at the entrance', 'It is about seeing a person, and nothing has to be locked.']],
  'A honeypot': [['If an intruder is already on the network, we want to find out, without a hundred false alarms a day.', 'Detecting intruders inside', 'A decoy without any work to do: every contact with it is worth a look.']],
};

// name, roles: [name, what they do, permissions], one permission too many: [role, permission, why]
const PLACES = [
  { name: 'the waterworks', roles: [['Control room', 'monitors and controls the pumps', ['see pump data', 'control pumps']], ['Meter reader', 'visits houses and enters the readings', ['see addresses', 'enter readings']], ['Billing', 'turns readings into bills', ['see readings', 'create bills']]],
    extra: [['Billing', 'control pumps', 'Bills are based on readings. Nobody in Billing needs to control a pump.'], ['Meter reader', 'create bills', 'Readings are entered in the field, and bills are created in Billing.'], ['Control room', 'create bills', 'Someone who monitors pumps creates no bills.']],
    people: [['Ines will answer alarms at night and start the spare pump', 'Control room'], ['Theo will go from house to house with a tablet', 'Meter reader'], ['Mara will send the bills in spring and fall', 'Billing']] },
  { name: 'the city library', roles: [['Front desk', 'checks books out and back in', ['look up borrowers', 'check out books']], ['Catalog', 'adds new titles and removes old ones', ['add titles', 'delete titles']], ['Purchasing', 'orders and pays for books', ['order books', 'pay suppliers']]],
    extra: [['Front desk', 'delete titles', 'Checking out a book changes who has it, not which titles exist.'], ['Catalog', 'look up borrowers', 'The catalog is about books. Who borrows them is private.'], ['Front desk', 'pay suppliers', 'Paying suppliers is the job of Purchasing.']],
    people: [['Omar will help visitors and check in returned books', 'Front desk'], ['Lena will describe the new arrivals and weed out worn books', 'Catalog'], ['Pavel will compare prices and send the orders', 'Purchasing']] },
  { name: 'the tram depot', roles: [['Driver', 'drives and reports faults on the tram', ['see own shifts', 'report faults']], ['Dispatch', 'decides which tram and driver take which line', ['assign trams', 'change shifts']], ['Workshop', 'repairs trams and clears them for service', ['see fault reports', 'clear trams']]],
    extra: [['Driver', 'change shifts', 'A driver reads the shift schedule. Dispatch changes it.'], ['Driver', 'clear trams', 'The person who reports a fault should not declare it repaired. That is the job of the Workshop.'], ['Workshop', 'change shifts', 'Repairs do not depend on the shifts of the drivers.']],
    people: [['Ines will take line 4 in the mornings', 'Driver'], ['Milan will replace brakes and test them', 'Workshop'], ['Ruth will find a replacement when someone is sick', 'Dispatch']] },
  { name: 'the harbor office', roles: [['Gate', 'registers trucks and prints passes', ['register trucks', 'print passes']], ['Crane team', 'loads and confirms each container', ['see loading list', 'confirm loads']], ['Customs desk', 'checks papers and releases containers', ['see papers', 'release containers']]],
    extra: [['Gate', 'release containers', 'A container leaves only after its papers have been checked, and that is the job of the Customs desk.'], ['Crane team', 'print passes', 'Passes are printed where the trucks arrive, at the Gate.'], ['Gate', 'confirm loads', 'The Gate sees trucks, not what hangs from the crane.']],
    people: [['Dario will greet the truck drivers', 'Gate'], ['Aino will lift containers off the ships', 'Crane team'], ['Sofia will compare papers with seals', 'Customs desk']] },
  { name: 'the school', roles: [['Teacher', 'teaches classes and enters grades', ['see class lists', 'enter grades']], ['Front office', 'keeps addresses up to date and prints report cards', ['change addresses', 'print report cards']], ['Custodian', 'takes care of rooms and repairs', ['see floor plan', 'report damage']]],
    extra: [['Custodian', 'see class lists', 'Repairs need the floor plan. The names of the students are not part of it.'], ['Front office', 'enter grades', 'The office prints report cards. The grades on them come from the teachers.'], ['Teacher', 'change addresses', 'Addresses are kept in one place, the Front office.']],
    people: [['Jonas will teach math in fifth grade', 'Teacher'], ['Greta will answer the phone and update addresses', 'Front office'], ['Emil will replace light bulbs and check the heating', 'Custodian']] },
  { name: 'the town theater', roles: [['Box office', 'sells tickets', ['see free seats', 'sell tickets']], ['Stage crew', 'plans lights and sets', ['see stage plan', 'change stage plan']], ['Bookkeeping', 'checks the daily sales and pays bills', ['see daily sales', 'pay bills']]],
    extra: [['Stage crew', 'see daily sales', 'Lights and sets do not depend on what was sold.'], ['Box office', 'pay bills', 'The person who takes in the money should not pay it out as well.'], ['Box office', 'change stage plan', 'Nobody needs to change the stage plan to sell a ticket.']],
    people: [['Nora will sit at the ticket window on opening nights', 'Box office'], ['Felix will hang the lights for the new play', 'Stage crew'], ['Karim will compare the cash with the sales of the day', 'Bookkeeping']] },
];
const rightOf = (role, right) => `${role}: ${right}`;

export default [
  {
    id: 'access-design', title: 'Who gets in, and how', on: ['radius', 'tacacs', 'ldap', 'saml', 'mfa', 'least', 'rbac', 'geo', 'timeauth', 'locks', 'camera'], minutes: 9, exam: true,
    make(rng) {
      const place = rng.int(0, PLACES.length - 1), P = PLACES[place];
      const base = ['RADIUS', 'TACACS+', rng.pick(['LDAPS', 'SAML'])];
      const more = rng.pick(Object.keys(NEEDS));
      const count = {};
      const needs = rng.shuffle([...base, more]).map(p => { count[p] ??= rng.some([0, 1, 2], 3); return [p, count[p].pop()]; });
      const factors = rng.some(Object.keys(GROUPS), 2);
      const people = rng.some([0, 1, 2], 2);
      const controls = rng.some(Object.keys(CONTROLS), 2);
      return { place, needs, groups: factors.map(f => [f, rng.int(0, GROUPS[f].length - 1)]), extra: rng.int(0, P.extra.length - 1), at: rng.int(0, 1), people, greedy: rng.int(0, 1), controls: controls.map(c => [c, rng.int(0, CONTROLS[c].length - 1)]) };
    },
    brief: d => [`New rules for ${PLACES[d.place].name}: who gets in, how they prove who they are, and what they may do. You spoke with the people there yesterday. Your notes are the evidence.`, 'Everyone already has a username and a password. Choose what is missing, and find the one permission that violates least privilege.'],
    shows: d => {
      const P = PLACES[d.place], [exRole, exRight] = P.extra[d.extra];
      const rights = ([name, , list]) => { const l = [...list]; if (name === exRole) l.splice(d.at, 0, exRight); return l; };
      return [
        { title: 'Notes from the interviews', body: [{ ul: d.needs.map(([p, i]) => NEEDS[p][i][0]) }, { ul: d.groups.map(([f, i]) => `**${GROUPS[f][i][0]}**: ${GROUPS[f][i][1]}`) }, { ul: d.controls.map(([c, i]) => CONTROLS[c][i][0]) }] },
        { title: 'Roles as they are today', body: [{ table: { cols: ['Role', 'What these people do', 'Permissions'], rows: P.roles.map(r => [r[0], r[1], rights(r).join(', ')]) } }] },
        { title: 'Starting Monday', body: [{ ul: d.people.map((k, i) => `${P.people[k][0]}.${d.greedy === i ? ' "Administrator privileges would be the easiest," says the boss.' : ''}`) }] },
      ];
    },
    form: d => {
      const P = PLACES[d.place], [exRole, exRight] = P.extra[d.extra];
      const all = P.roles.flatMap(([name, , list]) => { const l = [...list]; if (name === exRole) l.splice(d.at, 0, exRight); return l.map(x => rightOf(name, x)); });
      return [
        { grid: { cols: ['Needed for', 'Protocol'], rows: d.needs.map(([p, i], k) => [NEEDS[p][i][1], { key: `need-${k}`, pick: ['RADIUS', 'TACACS+', 'LDAPS', 'SAML'] }]) } },
        ...d.groups.map(([f, i], k) => ({ key: `factor-${k}`, label: `${GROUPS[f][i][0]}: which factor should they use besides the password?`, pick: FACTORS })),
        ...d.people.map((n, k) => ({ key: `role-${k}`, label: `Which role does ${P.people[n][0].split(' ')[0]} get?`, pick: [...P.roles.map(r => r[0]), 'Administrator'] })),
        { key: 'extra', label: 'Which permission should be removed, because the job does not need it?', pick: all },
        { grid: { cols: ['Problem', 'What helps'], rows: d.controls.map(([c, i], k) => [CONTROLS[c][i][1], { key: `control-${k}`, pick: Object.keys(CONTROLS) }]) } },
      ];
    },
    key: d => {
      const P = PLACES[d.place];
      return { ...Object.fromEntries([...d.needs.map(([p], k) => [`need-${k}`, p]), ...d.groups.map(([f], k) => [`factor-${k}`, f]), ...d.people.map((n, k) => [`role-${k}`, P.people[n][1]]), ...d.controls.map(([c], k) => [`control-${k}`, c])]), extra: rightOf(...P.extra[d.extra].slice(0, 2)) };
    },
    why: d => {
      const P = PLACES[d.place];
      return {
        ...Object.fromEntries([
          ...d.needs.map(([p, i], k) => [`need-${k}`, NEEDS[p][i][2]]),
          ...d.groups.map(([f, i], k) => [`factor-${k}`, GROUPS[f][i][2]]),
          ...d.people.map((n, k) => [`role-${k}`, `The role ${P.people[n][1]} ${P.roles.find(r => r[0] === P.people[n][1])[1]}. That is this job, and it needs no more.`]),
          ...d.controls.map(([c, i], k) => [`control-${k}`, CONTROLS[c][i][2]]),
        ]),
        extra: P.extra[d.extra][2],
      };
    },
  },
];
