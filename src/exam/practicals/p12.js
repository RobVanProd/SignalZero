// Practicals for objective 1.2
import { SPOT, SPOT_W } from '../figures/f12.js';

const FIRMS = [
  { who: 'A ferry company', page: 'the booking page', far: 'overseas', call: 'the booking office' }, { who: 'A violin maker', page: 'the online store', far: 'in Japan and Brazil', call: 'the workshop' },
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
  fwfirst: f => `From the internet, only ${f.page} may be reached. Return traffic for our own connections must be allowed. This check comes first, directly on the link to the provider.`,
  fw: f => `From the internet, only ${f.page} may be reached. Return traffic for our own connections must be allowed.`,
  rtr: () => 'The provider delivers a WAN circuit with an IP network of its own and a connector that is not Ethernet. The first device only has to forward packets between that network and ours. Filtering is done behind it.',
  ips: () => 'Attacks inside allowed traffic must be blocked at once, even at night, when nobody monitors the alerts.',
  ids: () => 'Attacks inside allowed traffic must be reported. The device for this must never be able to hold up the traffic.',
  lb: f => `Two servers host ${f.page}. If one of them fails, visitors should be sent to the other one without noticing.`,
  rp: f => `One server hosts ${f.page}. Visitors must never connect to it directly, and their encryption should end in front of it.`,
  l3: () => 'Offices, servers and Wi-Fi are three VLANs. Traffic between them should be routed in the middle, at the full speed of the cable.',
  l2: () => 'All hosts inside are in one IP network, and it stays that way. In the middle they only need enough ports.',
  nas: () => 'Everyone needs one shared folder and opens files in it by name, over the existing network.',
  san: () => 'The two database servers need more disk space. It should look like a built-in disk.',
  ap: () => 'Visitors in the meeting room bring laptops and phones. There is a wall jack, but no Wi-Fi yet.',
  wlc: () => 'Forty access points are installed in the building. They should get their settings from one place.',
  fp: () => 'Web pages for the staff should be requested by one device. It blocks some kinds of websites and writes a log.',
};
const BOX = { lb: 'Load balancer', rp: 'Reverse proxy', l3: 'Layer 3 switch', l2: 'Layer 2 switch', nas: 'NAS', san: 'SAN', ap: 'Access point', wlc: 'Wireless controller', fp: 'Forward proxy' };
const WHY = {
  'Firewall': 'Who may reach what from the outside is a question for rules, and a stateful firewall also allows the return traffic.',
  'Router': 'Two IP networks meet here, and nothing is to be filtered yet. Forwarding packets between networks is the job of a router. A layer 3 switch could do that too, but it usually has Ethernet ports only.',
  'IPS': 'Blocking an attack needs an inline device that inspects the content. Rules for ports let allowed traffic through. If the traffic is encrypted, the device has to decrypt it first.',
  'IDS': 'It gets a copy, so it can report an attack and can never hold up the traffic.',
  'Load balancer': 'It distributes requests to both servers and leaves out one that fails its health check.',
  'Reverse proxy': 'It replies in place of the server and ends the encryption. There is only one server, so there is no load to distribute.',
  'Layer 3 switch': 'It connects the hosts and routes between the VLANs itself. A layer 2 switch keeps them apart.',
  'Layer 2 switch': 'One network, only ports are needed. Nothing has to be routed here.',
  'NAS': 'A shared folder over the normal network: files, by name.',
  'SAN': 'It should look like a built-in disk, and it has dedicated links in the drawing: blocks, not files.',
  'Access point': 'Laptops and phones need radio. A controller has none.',
  'Wireless controller': 'The radio is there already. What is missing is centralized management.',
  'Forward proxy': 'One device requests the pages in its own name, for the people inside.',
};
const NOTHING = { p2: 'Every inline device can hold up the traffic, and no requirement asks for a second one here.', p3: 'This place only gets a copy. No requirement asks for a device that watches and reports.' };

// wishes that no box of the drawing meets
const MORE = {
  vpn: [() => 'Sales representatives work in hotels and need the shared files. Nobody on the way may read the traffic.', 'A VPN', 'An encrypted tunnel through an untrusted network.'],
  qos: [f => `When large files are sent over the link to the provider, the calls of ${f.call} must not break up.`, 'Quality of service', 'The link is shared. Voice has to go first when it is full.'],
  cdn: [f => `Customers ${f.far} wait a long time for the videos, although our servers have little to do.`, 'A content delivery network', 'The distance is the problem. Cached copies near the customers make the path short.'],
  dns: [f => `Next month ${f.page} moves to a new IP address. Old answers should be gone from every cache within five minutes.`, 'A low TTL in the DNS record', 'The TTL of a record says how long an answer is cached. It has to be lowered before the move.'],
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
    brief: d => [`${d.f.who} is planning its network. The cables are drawn, but the devices at the numbered places are still missing. The requirements are in no particular order.`, 'Choose what belongs in each place. Every requirement is met by one device, and nothing unnecessary is bought. If a place stays empty, choose "Nothing".'],
    shows: d => [{ title: 'Requirements', body: [{ ul: d.wishes.map(w => WISH[w](d.f)) }] }, { title: 'Two more requirements', body: ['No device in the drawing meets these.', { ol: d.more.map(m => MORE[m][0](d.f)) }] }],
    form: d => {
      const no = numbers(d);
      return [
        { fig: 'appliance-place', args: { web: d.asked.includes('web') ? d.pick.web : null, core: d.asked.includes('core'), store: d.asked.includes('store') ? d.pick.store : null, radio: d.asked.includes('radio') ? d.pick.radio : null, staff: d.asked.includes('staff'), no },
          spots: Object.keys(no).map(id => ({ key: id, label: `Place ${no[id]}`, x: SPOT[id][0], y: SPOT[id][1], w: SPOT_W, pick: BOXES })) },
        ...d.more.map((m, i) => ({ key: `more${i + 1}`, label: `What meets requirement ${i + 1} under "Two more requirements"?`, pick: EXTRA })),
      ];
    },
    key: d => ({ ...boxes(d), ...Object.fromEntries(d.more.map((m, i) => [`more${i + 1}`, MORE[m][1]])) }),
    why: d => ({ ...Object.fromEntries(Object.entries(boxes(d)).map(([id, b]) => [id, b === 'Nothing' ? NOTHING[id] : WHY[b]])), ...Object.fromEntries(d.more.map((m, i) => [`more${i + 1}`, MORE[m][2]])) }),
  },
];
