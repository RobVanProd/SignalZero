// Practicals for objective 3.1: judge and plan changes, and check four lists against what really answers.
const two = n => String(n).padStart(2, '0');
const clock = min => `${two(Math.floor(min / 60) % 24)}:${two(min % 60)}`;
/** Every way people write a time of day. */
const timeForms = min => { const t = clock(min); return [...new Set([t, t.replace(/^0/, ''), t.replace(':', ''), t.replace(':', '.')])]; };

// ------------------------------------------------------------------ change-request
const ENTRIES = ['Reason', 'Scope', 'Impact', 'Rollback plan', 'Test', 'Schedule', 'Responsibilities'];
// what the board wants to read, in the same order: every poor text below misses its line
const WANTED = [
  'The fault it fixes or the benefit it brings, so that you can check it', 'Which device or service, and what will be different', 'Who is affected, and how. If nobody, why not', 'How to return to the old state, and in how many minutes',
  'What is tested afterward. It has to be what the change is for', 'Day and hours, and when everyone affected is notified', 'One person does the work, another one approves it first',
];
// for each case and entry: the text one can work with, the text one cannot, and what is missing in the second
const DRAFTS = [
  { place: 'harbor office', what: 'New firmware for the core switch', rows: [
    ['Release 9.3 fixes the vulnerability that the vendor reported on October 2', 'The software should be up to date', 'it names no fault and no benefit'],
    ['HARBOR-CORE-1, from release 9.1 to release 9.3', 'The switches in the main building', 'nobody knows which switch and which release'],
    ['Offices and phones in building 2: no network for about 10 minutes', 'Hopefully none', 'hope warns nobody'],
    ['Release 9.1 stays on the switch. Select it and restart: 15 minutes', 'Not needed, the vendor has tested the release', 'the vendor has not tested it in this network'],
    ['The switch reports release 9.3. A phone call and the booking system work', 'See whether everything works', 'nobody can tell when the test is passed'],
    ['Sunday, 02:00 to 04:00. All teams are notified on Friday', 'As soon as someone has time', 'nobody can prepare for that'],
    ['J. Okafor does the work, M. Lindqvist approves it', 'J. Okafor does the work and approves it', 'nobody but the author has reviewed it'],
  ] },
  { place: 'hospital', what: 'Phones on floor 3 move to a VLAN of their own', rows: [
    ['Calls break up during large file transfers. In their own VLAN the phones get priority', 'It is more modern that way', 'it names no problem that would be solved'],
    ['FLOOR3-SW, ports 1 to 24: voice VLAN 60 instead of VLAN 20', 'Phone settings on floor 3', 'device, ports and VLAN are missing'],
    ['Floor 3: every phone restarts once, about 3 minutes without calls', 'The users will tell us', 'a ward has to know before its phones go silent'],
    ['Restore last night\'s backup of FLOOR3-SW: 10 minutes', 'We will undo it if there is trouble', 'it says neither how nor how long'],
    ['From three rooms: an internal and an external call, during a large file transfer', 'The displays of the phones light up', 'a lit display is not a call'],
    ['Tuesday, 21:00 to 22:00. The ward is notified on Friday', 'Some evening this week', 'it names no day and no hour'],
    ['A. Moreau does the work, T. Brandt approves it', 'Whoever is on duty', 'nobody is responsible'],
  ] },
  { place: 'waterworks', what: 'Remote access for the pump vendor', rows: [
    ['The vendor has to read the pump sensors once a week, contract 2207', 'Someone asked for it on the phone', 'nobody can check who needs it, and what for'],
    ['One rule on FW-WEST: permit 203.0.113.80 to PUMP-GW on TCP 443', 'Open the firewall for the pump vendor', 'source, destination and port are missing'],
    ['None. Existing connections continue while the rule is loaded', 'No idea, it is only a firewall', 'this is what has to be found out first'],
    ['Restore the saved rule set number 41: 5 minutes', 'If there is trouble, we turn the firewall off', 'that opens the waterworks to everyone'],
    ['The vendor can log in, and a login from another address fails', 'The vendor will call if it does not work', 'nobody checks that others are blocked'],
    ['Monday, 18:00 to 19:00. The control room is notified on Friday', 'At once', 'nobody can be notified in advance'],
    ['S. Haddad does the work, K. Virtanen approves it', 'The pump vendor does it', 'none of our own people is responsible'],
  ] },
  { place: 'tram depot', what: 'The DNS server is replaced', rows: [
    ['Vendor support for the old system ends on December 31', 'The server is old', 'age alone is no reason'],
    ['DNS for depot.example moves from 10.60.1.10 to 10.60.1.20', 'New server', 'service and addresses are missing'],
    ['None if it works. If not, the whole depot has no web and no email', 'None', 'it leaves out what happens if it fails'],
    ['The old server keeps running for two weeks. Change the DHCP option back, restart the computers: 20 minutes', 'None: the old server is erased the same night', 'a failure could not be undone'],
    ['Resolve ten names, internal and external, from three networks', 'Ping the new server', 'a ping reply says nothing about name resolution'],
    ['Saturday, 23:00 to 01:00. The whole depot is notified on Friday', 'Tonight, unless someone objects', 'silence is not an announcement'],
    ['P. Costa does the work, R. Nowak approves it', 'P. Costa does the work, approval will follow', 'the work would begin before anyone has approved it'],
  ] },
];
const KINDS = ['Service request', 'Standard', 'Normal', 'Emergency'];
const TICKETS = [
  ['A new colleague starts on Monday and needs an account and a laptop from stock', 0, 'An order from the list. The network stays as it is.'],
  ['I have forgotten my password. Please reset it', 0, 'An everyday request. Nothing in the network changes.'],
  ['Which printer is closest to room 214, and how do I add it?', 0, 'A question. Nothing in the network changes.'],
  ['The access point in the cafeteria is dead. The same model is on the shelf', 1, 'Replacing a device with the same model is on the list of routine work.'],
  ['Desk 31 moves from accounting to sales. Both VLANs exist', 1, 'Moving a port between existing VLANs is on the list of routine work.'],
  ['The certificate of the intranet page expires in 20 days. The name stays the same', 1, 'Renewing a certificate under the same name is on the list of routine work.'],
  ['The access point in the cafeteria is dead. There is only a newer model on the shelf', 2, 'Another model is not on the list of routine work, and a cafeteria without Wi-Fi can wait until Thursday.'],
  ['VERY URGENT: the director wants a guest network for the party on Saturday', 2, 'Nothing is down, and nothing is getting worse. A hurry does not make an emergency.'],
  ['A supplier wants remote access to our heating system as soon as possible', 2, 'A new way in from outside has to be assessed. Nothing is down.'],
  ['The vendor warns of a vulnerability in the print server. No attacks are known, and it can only be reached from inside', 2, 'It has to be patched, but nobody is exploiting it. The board can decide on Thursday.'],
  ['Since 09:40 attackers have been logging in to the VPN gateway through a vulnerability. A patch is out', 3, 'The vulnerability is being exploited, and every hour makes it worse.'],
  ['An excavator has cut the fiber to building 3. A spare fiber has to go to another switch port', 3, 'A whole building is offline until it is done.'],
  ['One camera floods the network, and calls on all floors break up. Its port has to be shut down', 3, 'A service is failing for everyone, and waiting makes it worse.'],
  ['The DHCP server has crashed. Every hour more computers lose their address. It has to be moved to the spare server', 3, 'The damage grows by the hour.'],
];
const PAIRS = [
  ['New firmware for the core switch', 'Enable the new link aggregation', 'the new firmware'],
  ['Create VLAN 60 on both switches', 'Move the door locks to VLAN 60', 'VLAN 60'],
  ['Load the new rules on the firewall', 'Connect the new branch', 'the new rules'],
  ['Second power supply for the core switch', 'Move the core switch to the new power circuit', 'the second power supply'],
];
const SINGLES = ['New version of the DNS server', 'New certificate for the booking page', 'Replace the switch on floor 2', 'New route to the provider', 'Replace the wireless controller'];

const orders = xs => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map(r => [x, ...r])));
/** Does every change of this order still have its way back inside the window? */
const fits = (order, jobs, length) => { let t = 0; return order.every(i => { t += jobs[i].work; return t + jobs[i].back <= length; }); };

// ------------------------------------------------------------------ asset-audit
const DAY = 86400000;
const iso = d => new Date(d * DAY).toISOString().slice(0, 10);
const ACTS = { replace: 'Plan its replacement', firmware: 'Install the newer firmware', contract: 'Renew its contract', remove: 'Finish decommissioning it', none: 'Nothing for now' };
const ROLES = [['FW', 'F-90', 'Firewall'], ['RTR', 'R-400', 'Router'], ['CORE', 'S-48X', 'Core switch'], ['SW-2', 'S-24P', 'Switch, floor 2'], ['NVR', 'V-16', 'Video recorder'], ['FILES', 'N-8', 'File server'], ['DOORS', 'D-4', 'Door controller'], ['WLC', 'W-50', 'Wireless controller']];
const PLACES = [['HARBOR', 'harbor office', '10.61.1'], ['DEPOT', 'tram depot', '10.60.1'], ['LIBRARY', 'library', '10.64.1'], ['WATER', 'waterworks', '10.66.1']];
const mirror = n => Number(String(n).split('').reverse().join(''));
const swap = (s, i) => s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2);

export default [
  {
    id: 'change-request', title: 'One draft, four tickets, one night', on: ['change'], minutes: 10, exam: true,
    make(rng) {
      const draft = rng.int(0, DRAFTS.length - 1);
      const poor = rng.some([0, 1, 2, 3, 4, 5, 6], 3).sort((a, b) => a - b);
      const of = k => rng.pick(TICKETS.map((_, i) => i).filter(i => TICKETS[i][1] === k));
      const three = [of(1), of(2), of(3)];
      const more = rng.pick([0, 0, 1, 2, 3]);
      const tickets = rng.shuffle([...three, rng.pick(TICKETS.map((_, i) => i).filter(i => TICKETS[i][1] === more && !three.includes(i)))]);
      const [first, then, need] = rng.pick(PAIRS), names = [first, then, ...rng.some(SINGLES, 2)];
      for (;;) {
        const jobs = names.map(name => ({ name, work: rng.pick([10, 15, 20, 25, 30, 35, 40]), back: rng.pick([5, 10, 15, 20, 25, 30, 40, 50, 60]) }));
        const length = rng.pick([120, 150, 180]);
        const all = orders([0, 1, 2, 3]).filter(o => fits(o, jobs, length)), good = all.filter(o => o.indexOf(0) < o.indexOf(1));
        // the times alone leave a few orders, what needs what leaves one
        if (good.length !== 1 || all.length < 2 || all.length > 5 || new Set(jobs.map(j => j.back)).size < 3) continue;
        const start = rng.pick([22, 23, 0, 1, 2]) * 60;
        const ask = rng.some([0, 1, 2, 3], 2);
        if (jobs[ask[0]].back === jobs[ask[1]].back) continue;
        return { draft, poor, tickets, jobs, need, start, length, order: good[0], ask, shown: rng.shuffle([0, 1, 2, 3]) };
      }
    },
    brief: d => [
      `You are preparing Thursday's meeting of the change advisory board. First review the draft of a change request from the ${DRAFTS[d.draft].place}. The board has written down what each entry must say. **Exactly three entries do not say it.**`,
      'Then sort four tickets by the change policy, and put four approved changes in order for the night. They are done one after the other, without a break. The board has one condition: **a change is started only if its work and its whole rollback fit into the maintenance window.**',
    ],
    shows: d => {
      const c = DRAFTS[d.draft], end = d.start + d.length;
      return [
        { title: 'The draft', body: [{ table: { title: c.what, cols: ['Entry', 'Text'], rows: ENTRIES.map((e, i) => [e, c.rows[i][d.poor.includes(i) ? 1 : 0]]) } }] },
        { title: 'What the board wants to read', body: [{ table: { cols: ['Entry', 'It must say'], rows: ENTRIES.map((e, i) => [e, WANTED[i]]) } }] },
        { title: 'Change policy', body: [{ table: { cols: ['Type', 'When'], rows: [
          ['Service request', 'An order or a question: account, device from stock, information. The network stays as it is.'],
          ['Standard change', 'Routine work from the approved list: same model for a broken device, a port moved to an existing VLAN, a certificate renewed.'],
          ['Emergency change', 'A service is down or a vulnerability is being exploited, and waiting makes it worse. The manager on duty approves by phone.'],
          ['Normal change', 'Every other change to the network. The board decides on Thursday.'],
        ] } }] },
        { title: `The night: maintenance window from ${clock(d.start)} to ${clock(end)}`, body: [{ table: { cols: ['', 'Change', 'Work and test', 'Rollback'], rows: d.shown.map((i, n) => ['ABCD'[n], `${d.jobs[i].name}${i === 1 ? `. Needs ${d.need} first` : ''}`, `${d.jobs[i].work}\u00a0min`, `${d.jobs[i].back}\u00a0min`]) } }] },
      ];
    },
    form: d => [
      { key: 'poor', label: 'Which three entries of the draft go back to the author?', many: ENTRIES },
      { grid: { cols: ['Ticket', 'Type'], rows: d.tickets.map((t, i) => [TICKETS[t][0], { key: `t${i}`, pick: KINDS }]) } },
      { key: 'order', label: 'The four changes of the night, first one on top', order: d.shown.map(i => d.jobs[i].name) },
      'If a test fails, you troubleshoot only as long as the rollback still fits into the window.',
      ...d.ask.map((i, n) => ({ key: `back${n}`, label: `"${d.jobs[i].name}" fails. What is the latest time the rollback can begin?`, type: 'text', hint: 'a time, such as 01:20' })),
    ],
    key: d => ({
      poor: d.poor.map(i => ENTRIES[i]),
      ...Object.fromEntries(d.tickets.map((t, i) => [`t${i}`, KINDS[TICKETS[t][1]]])),
      order: d.order.map(i => d.jobs[i].name),
      ...Object.fromEntries(d.ask.map((i, n) => [`back${n}`, timeForms(d.start + d.length - d.jobs[i].back)])),
    }),
    why: d => {
      const c = DRAFTS[d.draft], end = d.start + d.length;
      const last = i => clock(end - d.jobs[i].back - d.jobs[i].work);
      const begins = d.order.map((_, n) => clock(d.start + d.order.slice(0, n).reduce((t, i) => t + d.jobs[i].work, 0)));
      return {
        poor: `${d.poor.map(i => `${ENTRIES[i]}: ${c.rows[i][2]}`).join('. ')}.`,
        ...Object.fromEntries(d.tickets.map((t, i) => [`t${i}`, TICKETS[t][2]])),
        order: `Latest start = ${clock(end)} minus rollback minus work: ${d.order.map(i => `${last(i)} for "${d.jobs[i].name}"`).join(', ')}. In this order they start at ${begins.join(', ')}. In any other order one starts too late or lacks ${d.need}.`,
        ...Object.fromEntries(d.ask.map((i, n) => [`back${n}`, `The window ends at ${clock(end)}, and the rollback takes ${d.jobs[i].back} minutes. After ${clock(end - d.jobs[i].back)} it would end too late.`])),
      };
    },
  },

  {
    id: 'asset-audit', title: 'Four lists and what really answers', on: ['hw', 'sw', 'warranty', 'ipam', 'eol', 'eos', 'fw', 'decom'], minutes: 11, exam: true,
    make(rng) {
      const [tag, place, net] = rng.pick(PLACES);
      const today = Date.UTC(2026, 9, 15) / DAY + rng.int(0, 420);
      const kinds = rng.some(['replace', 'firmware', 'contract', 'remove'], 3).concat('none');
      kinds.push(rng.pick(kinds.filter(k => k !== 'remove')));
      // last numbers of two different digits, never one and its mirror image: a swapped address must belong to nobody
      const hosts = [];
      for (const n of rng.shuffle(Array.from({ length: 80 }, (_, i) => i + 12))) if (n % 11 && n % 10 && !hosts.includes(mirror(n))) hosts.push(n);
      const roles = rng.some(ROLES, 5);
      const dev = rng.shuffle(kinds).map((kind, i) => {
        const [r, model, does] = roles[i];
        const major = rng.int(4, 9), minor = rng.int(3, 8), good = `${major}.${minor}`;
        const support = kind === 'replace' ? today + rng.int(-90, 300) : today + rng.int(500, 1500);
        return {
          kind, name: `${tag}-${r}`, model, does, good,
          version: kind === 'firmware' ? `${major}.${minor - rng.int(1, 2)}` : good,
          serial: `${rng.pick('BCDFGHKLMN'.split(''))}${rng.pick('PRSTVWXZ'.split(''))}${rng.some('123456789'.split(''), 5).join('')}`,
          sold: kind === 'replace' ? support - rng.int(1000, 1500) : rng.chance(0.5) ? today - rng.int(60, 400) : today + rng.int(200, 700), support,
          contract: kind === 'contract' ? today + rng.int(-20, 50) : today + rng.int(150, 700),
          removed: kind === 'remove' ? today - rng.int(20, 120) : 0,
          ip: `${net}.${hosts[i]}`,
        };
      });
      // the one wrong entry: where it stands decides how one finds it
      const where = rng.pick(['Inventory', 'Contracts', 'IPAM']);
      const could = dev.map((_, i) => i).filter(i => dev[i].kind !== 'remove' && (where !== 'Inventory' || dev[i].kind === 'firmware' || dev[i].kind === 'none'));
      const bad = rng.pick(could), b = dev[bad];
      const wrong = where === 'Inventory' ? (b.kind === 'firmware' ? b.good : `${b.good.split('.')[0]}.${b.good.split('.')[1] - 1}`)
        : where === 'Contracts' ? swap(b.serial, rng.int(2, 5)) : `${net}.${mirror(b.ip.split('.').pop())}`;
      const ghost = `${net}.${hosts[5]}`;
      return { place, today, dev, where, bad, wrong, ghost, contracts: rng.shuffle(dev.map((_, i) => i)), makers: rng.shuffle(dev.map((_, i) => i)) };
    },
    brief: d => [
      `Nobody at the ${d.place} has compared the lists for a long time. Today is **${iso(d.today)}**. Decide for each device what has to be done. The policy: plan a replacement if vendor support has ended or ends **within 12 months**. Renew a contract that has ended or ends **within 60 days**. Install the firmware that the vendor recommends. What was removed on paper has to be gone from the network too. Each device needs one thing at most.`,
      'Exactly **one number in the lists is wrong**: a version, a serial number or an address. Where a list and a device disagree, believe the device. And one device that answered is not on any list.',
    ],
    shows: d => {
      const inv = (x, i) => (d.where === 'Inventory' && i === d.bad ? d.wrong : x.version);
      const ser = i => (d.where === 'Contracts' && i === d.bad ? d.wrong : d.dev[i].serial);
      const adr = i => (d.where === 'IPAM' && i === d.bad ? d.wrong : d.dev[i].ip);
      const num = ip => Number(ip.split('.').pop());
      const scan = [...d.dev.map(x => [x.ip, x.name, x.serial, x.version]), [d.ghost, 'no name', '?', '?']].sort((a, b) => num(a[0]) - num(b[0]));
      const ipam = d.dev.map((x, i) => [adr(i), x.name, x.removed ? `free since ${iso(x.removed)}` : 'in use']).sort((a, b) => num(a[0]) - num(b[0]));
      return [
        { title: 'Inventory', body: [{ table: { cols: ['Name', 'Model, serial', 'Firmware', 'Status'], rows: d.dev.map((x, i) => [x.name, `${x.model}, ${x.serial}`, inv(x, i), x.removed ? `removed ${iso(x.removed)}` : 'in use']) } }] },
        { title: 'What the vendors say', body: [{ table: { cols: ['Model', 'Sold until', 'Support until', 'Firmware to run'], mono: [0, 3], rows: d.makers.map(i => [d.dev[i].model, iso(d.dev[i].sold), iso(d.dev[i].support), d.dev[i].good]) } }] },
        { title: 'Support contracts', body: [{ table: { cols: ['Serial', 'Covers', 'Until'], mono: [0], rows: d.contracts.map(i => [ser(i), d.dev[i].does, iso(d.dev[i].contract)]) } }] },
        { title: 'IPAM', body: [{ table: { cols: ['Address', 'Name', 'Status'], mono: [0], rows: ipam } }] },
        { title: 'Last night\'s scan: which devices answered, and what they report', body: [{ table: { cols: ['Address', 'Name', 'Serial', 'Firmware'], mono: [0], rows: scan } }] },
      ];
    },
    form: d => [
      { grid: { cols: ['Device', 'What has to be done?'], rows: d.dev.map((x, i) => [x.name, { key: `act${i}`, pick: Object.values(ACTS) }]) } },
      { key: 'badname', label: 'For which device is an entry wrong?', pick: d.dev.map(x => x.name) },
      { key: 'badlist', label: 'Which list contains the wrong entry?', pick: ['Inventory', 'Contracts', 'IPAM'] },
      { key: 'right', label: 'What should this entry say?', type: 'text', hint: 'version, serial or address' },
      { key: 'ghost', label: 'Which address belongs to the device that is not on any list?', type: 'text', hint: 'an IPv4 address' },
    ],
    key: d => ({
      ...Object.fromEntries(d.dev.map((x, i) => [`act${i}`, ACTS[x.kind]])),
      badname: d.dev[d.bad].name, badlist: d.where,
      right: { Inventory: d.dev[d.bad].version, Contracts: d.dev[d.bad].serial, IPAM: d.dev[d.bad].ip }[d.where],
      ghost: d.ghost,
    }),
    why: d => {
      const b = d.dev[d.bad];
      return {
        ...Object.fromEntries(d.dev.map((x, i) => [`act${i}`, {
          replace: `Vendor support for ${x.model} ${x.support < d.today ? 'ended' : 'ends'} on ${iso(x.support)}. ${x.support < d.today ? 'New vulnerabilities stay open.' : 'That is less than 12 months away.'}`,
          firmware: `The device itself reports ${x.version}, and the vendor recommends ${x.good}. Support and contract are still valid.`,
          contract: `Its contract (${x.serial}) ${x.contract < d.today ? 'ended' : 'ends'} on ${iso(x.contract)}. The vendor supports the model until ${iso(x.support)}, so it is worth renewing.`,
          remove: `Removed on paper on ${iso(x.removed)}, but it answered last night at ${x.ip}. It still has power and a network connection, and its contract is still being paid.`,
          none: `It runs ${x.good} as it should, and contract and support last long enough.${x.sold < d.today ? ` The model has not been sold since ${iso(x.sold)}, but it gets patches until ${iso(x.support)}.` : ''}`,
        }[x.kind]])),
        badname: { Inventory: `The inventory says ${d.wrong}, but ${b.name} reports ${b.version}.`, Contracts: `No device has the serial number ${d.wrong}. ${b.name} reports ${b.serial}.`, IPAM: `No device answers at ${d.wrong}. ${b.name} answered at ${b.ip}.` }[d.where],
        badlist: { Inventory: 'Only the inventory and the scan show the version, and the device is right.', Contracts: 'The inventory and the device show the same serial number. Two digits were swapped in the contract.', IPAM: 'Only IPAM and the scan show the address, and the device is right.' }[d.where],
        right: `The scan shows what the device reports: ${{ Inventory: b.version, Contracts: b.serial, IPAM: b.ip }[d.where]}.`,
        ghost: `${d.ghost} answers without a name, and it is in neither IPAM nor the inventory. The next step: find its MAC address and the switch port it is connected to.`,
      };
    },
  },
];
