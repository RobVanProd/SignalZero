// Practicals for objective 1.2
import { SPOT, SPOT_W } from '../figures/f12.js';

const FIRMS = [
  { who: 'A ferry company', page: 'the booking page', far: 'overseas', call: 'the booking office' }, { who: 'A maker of violins', page: 'the shop', far: 'in Japan and Brazil', call: 'the workshop' },
  { who: 'A museum', page: 'the ticket page', far: 'on other continents', call: 'the ticket desk' }, { who: 'A seed dealer', page: 'the catalog', far: 'in New Zealand and Canada', call: 'the order desk' },
];
const BOXES = ['Nothing', 'Access point', 'Firewall', 'Forward proxy', 'IDS', 'IPS', 'Layer 2 switch', 'Layer 3 switch', 'Load balancer', 'NAS', 'Reverse proxy', 'Router', 'SAN', 'Wireless controller'];

// The line from the internet: place 1, place 2, and beside it place 3. [boxes, wishes]
const LINES = {
  ips: [['Firewall', 'IPS', 'Nothing'], ['fwfirst', 'ips']],
  ids: [['Firewall', 'Nothing', 'IDS'], ['fwfirst', 'ids']],
  rtr: [['Router', 'Firewall', 'Nothing'], ['rtr', 'fw']],
  all: [['Router', 'Firewall', 'IDS'], ['rtr', 'fw', 'ids']],
};
const WISH = {
  fwfirst: f => `From outside, only ${f.page} may be reached. Answers to our own connections must come back. This check comes first, directly at the line of the provider.`,
  fw: f => `From outside, only ${f.page} may be reached. Answers to our own connections must come back.`,
  rtr: () => 'The provider brings a WAN line with an IP network of its own and a plug that is not Ethernet. The first box only has to find the way between it and us. The rules come behind it.',
  ips: () => 'Attacks inside allowed traffic have to be stopped at once, also at night, when nobody looks at alarms.',
  ids: () => 'Attacks inside allowed traffic have to be reported. The box for it must never be able to hold up the traffic.',
  lb: f => `Two servers offer ${f.page}. If one of them fails, visitors should go to the other without noticing.`,
  rp: f => `One server offers ${f.page}. Visitors must never talk to it directly, and their encryption should end before it.`,
  l3: () => 'Offices, servers and Wi-Fi are three VLANs. Traffic between them should be routed in the middle, at the speed of the cable.',
  l2: () => 'All machines inside are in one IP network, and that stays so. In the middle they only need enough ports.',
  nas: () => 'Everyone needs one shared folder and opens files in it by name, over the network that is there.',
  san: () => 'The two database servers need more disk. It should look like a disk that is built in.',
  ap: () => 'Visitors in the meeting room bring laptops and phones. There is a wall socket, but no Wi-Fi yet.',
  wlc: () => 'Forty access points hang in the building. They should get their settings from one place.',
  fp: () => 'Web pages for the staff should be fetched by one machine. It refuses some kinds of websites and writes a log.',
};
const BOX = { lb: 'Load balancer', rp: 'Reverse proxy', l3: 'Layer 3 switch', l2: 'Layer 2 switch', nas: 'NAS', san: 'SAN', ap: 'Access point', wlc: 'Wireless controller', fp: 'Forward proxy' };
const WHY = {
  'Firewall': 'Who may reach what from outside is a question for rules, and a firewall also lets the answers come back.',
  'Router': 'Two IP networks meet here, and nothing is to be filtered yet. Finding the way is the work of a router. A layer 3 switch could do that too, but it usually has Ethernet ports only.',
  'IPS': 'Stopping an attack needs a box in the line that reads the content. Rules for ports let allowed traffic through. If the traffic is encrypted, the box has to decrypt it first.',
  'IDS': 'It gets a copy, so it can report an attack and can never hold up the traffic.',
  'Load balancer': 'It spreads visitors over both servers and leaves out one that does not answer.',
  'Reverse proxy': 'It answers in place of the server and ends the encryption. There is only one server, so there is nothing to spread.',
  'Layer 3 switch': 'It connects the machines and routes between the VLANs itself. A layer 2 switch keeps them apart.',
  'Layer 2 switch': 'One network, only ports are needed. Nothing has to be routed here.',
  'NAS': 'A shared folder over the common network: files, by name.',
  'SAN': 'It should look like a built-in disk, and it has lines of its own in the drawing: blocks, not files.',
  'Access point': 'Laptops and phones need radio. A controller has none.',
  'Wireless controller': 'The radio is there already. What is missing is one place for the settings.',
  'Forward proxy': 'One machine asks for the pages in its own name, for the people inside.',
};
const NOTHING = { p2: 'Every box in this line can hold up the traffic, and no wish asks for a second one here.', p3: 'This place only gets a copy. No wish asks for a box that looks on and reports.' };

// wishes that no box of the drawing meets
const MORE = {
  vpn: [() => 'Sales people work in hotels and need the shared files. Nobody on the way may read along.', 'A VPN', 'An encrypted tunnel through a network one does not trust.'],
  qos: [f => `When large files go over the line of the provider, the calls of ${f.call} must not stutter.`, 'Quality of service', 'The line is shared. Voice has to go first when it is full.'],
  cdn: [f => `Customers ${f.far} wait long for the films, although our servers have little to do.`, 'A content delivery network', 'The way is too long. Copies near the customers make it short.'],
  dns: [f => `Next month ${f.page} moves to a new address. Old answers should be gone within five minutes.`, 'A low TTL in the DNS record', 'The TTL of a record says how long an answer is kept. It has to be lowered before the move.'],
};
const EXTRA = ['A VPN', 'Quality of service', 'A content delivery network', 'A low TTL in the DNS record', 'A low TTL in the packets', 'A second layer 2 switch'];

function make(rng) {
  const f = rng.pick(FIRMS), line = rng.pick([...Object.keys(LINES), 'rtr']);
  // a box that looks for attacks belongs behind the point where the encryption ends, and here it stands in front of it
  const pick = { web: line === 'rtr' ? rng.pick(['lb', 'rp', 'rp']) : 'lb', core: rng.pick(['l3', 'l2']), store: rng.pick(['nas', 'san']), radio: rng.pick(['ap', 'wlc']), staff: 'fp' };
  if (pick.core === 'l2' && pick.radio === 'wlc' && rng.chance(0.5)) pick.core = 'l3';
  const asked = rng.some(Object.keys(pick), rng.int(3, 4));
  const more = rng.some(Object.keys(MORE), 2);
  const wishes = rng.shuffle([...LINES[line][1], ...asked.map(k => pick[k])]);
  return { f, line, asked: ['web', 'core', 'store', 'radio', 'staff'].filter(k => asked.includes(k)), pick, more, wishes };
}
const spotOf = (d, k) => (k === 'store' ? d.pick.store : k);
/** place id -> number on the drawing, from the outside to the inside */
const numbers = d => Object.fromEntries(['p1', 'p2', 'p3', ...d.asked.map(k => spotOf(d, k))].map((id, i) => [id, i + 1]));
const boxes = d => ({ ...Object.fromEntries(LINES[d.line][0].map((b, i) => [`p${i + 1}`, b])), ...Object.fromEntries(d.asked.map(k => [spotOf(d, k), BOX[d.pick[k]]])) });

export default [
  {
    id: 'place-devices', title: 'A network with empty places', on: ['router', 'switch', 'firewall', 'ids', 'lb', 'proxy', 'nas', 'san', 'ap', 'wlc', 'vpn', 'qos', 'cdn', 'ttl'], minutes: 8, exam: true,
    make,
    brief: d => [`${d.f.who} plans its network. The cables are drawn, and at the numbered places the boxes are still missing. The list "What the owners want" is in no particular order.`, 'Choose what belongs in each place. Every wish is met by one box, and none is bought without need. If a place stays empty, choose "Nothing".'],
    shows: d => [{ title: 'What the owners want', body: [{ ul: d.wishes.map(w => WISH[w](d.f)) }] }, { title: 'Two more wishes', body: ['No box in the drawing meets these.', { ol: d.more.map(m => MORE[m][0](d.f)) }] }],
    form: d => {
      const no = numbers(d);
      return [
        { fig: 'appliance-place', args: { web: d.asked.includes('web') ? d.pick.web : null, core: d.asked.includes('core'), store: d.asked.includes('store') ? d.pick.store : null, radio: d.asked.includes('radio') ? d.pick.radio : null, staff: d.asked.includes('staff'), no },
          spots: Object.keys(no).map(id => ({ key: id, label: `Place ${no[id]}`, x: SPOT[id][0], y: SPOT[id][1], w: SPOT_W, pick: BOXES })) },
        ...d.more.map((m, i) => ({ key: `more${i + 1}`, label: `What meets wish ${i + 1} under "Two more wishes"?`, pick: EXTRA })),
      ];
    },
    key: d => ({ ...boxes(d), ...Object.fromEntries(d.more.map((m, i) => [`more${i + 1}`, MORE[m][1]])) }),
    why: d => ({ ...Object.fromEntries(Object.entries(boxes(d)).map(([id, b]) => [id, b === 'Nothing' ? NOTHING[id] : WHY[b]])), ...Object.fromEntries(d.more.map((m, i) => [`more${i + 1}`, MORE[m][2]])) }),
  },
];
