// Practicals for objective 1.6.
import { WAN } from '../figures/f16.js';

// ------------------------------------------------------------------ topology-sites: three networks for one customer
const ORGS = [['The tram company', 'depots'], ['The city library', 'branches'], ['The savings bank', 'branch offices'], ['The harbor authority', 'offices'], ['The waterworks', 'stations'], ['The bakery chain', 'stores']];
const PLANS = ['A: hub and spoke', 'B: partial mesh', 'C: full mesh'];
const NEEDS = [
  'If a link fails, the site behind it can wait for the repair.',
  'If any one link fails, every site must stay connected.',
  'Even if any two links fail at the same time, every site must stay connected.',
];
const DESIGNS = ['three-tier model', 'collapsed core', 'spine and leaf'];
const NORTH = [['A passenger loads the timetable on a phone', 'the phone is outside'], ['An employee at home opens the time sheet', 'their laptop is outside'], ['The mail server delivers an email to another company', 'the other mail server is outside'], ['The update server downloads files from the vendor', 'the vendor\'s server is outside'], ['A card terminal in a store contacts the payment server', 'the store is outside'], ['A backup is uploaded to a cloud provider', 'the provider is outside']];
const EAST = [['The web server queries the database', 'both servers are in the data center'], ['The database is replicated to a server in the next rack', 'both servers are in the data center'], ['A virtual machine moves to another host in the cluster', 'both hosts are in the data center'], ['The file server sends its nightly backup to the backup server', 'both servers are in the data center'], ['The portal verifies a password with the login server', 'both servers are in the data center'], ['A host writes to the storage system', 'host and storage are in the data center']];
const cap = s => s[0].toUpperCase() + s.slice(1);

export default [
  {
    id: 'topology-sites', title: 'Three networks for one customer', on: ['star', 'mesh', 'collapsed', 'tier3', 'spine', 'flows'], minutes: 11, exam: true,
    make(rng) {
      const [org, word] = rng.pick(ORGS);
      const n = rng.int(5, 8), need = rng.int(0, 2), price = rng.int(12, 24) * 20;
      const lines = [WAN.star(n).length, WAN.twin(n).length, WAN.mesh(n).length];
      const cost = lines[need] * price, fits = rng.chance(0.6);
      const gap = rng.int(1, 4) * 50 + rng.int(0, 1) * 25;
      const many = rng.chance(0.5);
      const flows = rng.shuffle([...rng.some(NORTH, 2), ...rng.some(EAST, 2)]);
      return { org, word, n, need, price, lines, budget: fits ? cost + gap : cost - gap, buildings: many ? rng.int(3, 6) : 1, access: many ? rng.int(3, 7) : rng.int(4, 9), spines: rng.int(2, 5), leaves: rng.int(6, 15), flows };
    },
    brief: d => [`${d.org} is leasing new links between its sites, buying new switches for its offices and equipping a data center. The documents say what is required.`, 'For the sites and for the offices, choose the **most cost-effective design that meets the requirements**. Count the links in all three networks. Then sort the traffic of the data center by direction.'],
    shows: d => [
      { title: 'Between the sites', body: [
        { fig: 'wan-shapes', args: { names: ['HQ', 'DC', ...Array.from({ length: d.n - 2 }, (_, i) => String(i + 1))] }, cap: `HQ is headquarters, DC the data center, the numbers are the ${d.word}.` },
        { ul: [`${d.n} sites in all. One link costs $${d.price} a month, whatever its length.`, `The budget for links is $${d.budget.toLocaleString('en-US')} a month.`, NEEDS[d.need]] },
      ] },
      { title: 'Offices', body: [d.buildings > 1 ? `${d.buildings} buildings with ${d.access} access switches in each. Every building has its own VLANs and its own inter-VLAN routing. Each access switch gets an uplink to both switches above it.` : `One building with ${d.access} access switches. No expansion to other buildings is planned. Each access switch gets an uplink to both switches above it.`] },
      { title: 'Data center', body: [`${d.leaves} racks with a leaf switch in each, connected by ${d.spines} spines.`] },
    ],
    form: d => [
      { grid: { cols: ['Between the sites', 'Number of links'], rows: PLANS.map((p, i) => [p, { key: `lines-${'ABC'[i]}`, type: 'number', hint: 'links' }]) } },
      { key: 'plan', label: 'Which of the three meets the requirement at the lowest cost?', pick: PLANS },
      { key: 'cost', label: 'What do its links cost per month, in dollars?', type: 'number', hint: 'for example 1200' },
      { key: 'fits', label: 'Does the budget cover that?', pick: ['yes', 'no'] },
      { key: 'design', label: 'Which design suits the offices?', pick: DESIGNS },
      { key: 'up', label: 'How many uplinks do all access switches have in total?', type: 'number', hint: 'links' },
      { key: 'fabric', label: 'How many links connect the spines and the leaves?', type: 'number', hint: 'links' },
      { key: 'more', label: 'One more rack with its leaf is added. How many new links?', type: 'number', hint: 'links' },
      { grid: { cols: ['Traffic of the data center', 'Direction'], rows: d.flows.map(([t], i) => [t, { key: `flow-${i + 1}`, pick: ['north-south', 'east-west'] }]) } },
    ],
    key: d => ({
      ...Object.fromEntries(d.lines.map((l, i) => [`lines-${'ABC'[i]}`, String(l)])), plan: PLANS[d.need],
      cost: { test: s => Number(s.replace(/[$,\s]/g, '')) === d.lines[d.need] * d.price, show: String(d.lines[d.need] * d.price) }, fits: d.budget >= d.lines[d.need] * d.price ? 'yes' : 'no',
      design: d.buildings > 1 ? 'three-tier model' : 'collapsed core', up: String(2 * d.buildings * d.access), fabric: String(d.spines * d.leaves), more: String(d.spines),
      ...Object.fromEntries(d.flows.map(([t], i) => [`flow-${i + 1}`, NORTH.some(f => f[0] === t) ? 'north-south' : 'east-west'])),
    }),
    why: d => {
      const [a, b, c] = d.lines, m = d.n - 2, total = d.lines[d.need] * d.price;
      return {
        'lines-A': `Every site except the hub has one link: ${d.n} - 1.`, 'lines-B': `${m} ${d.word} with 2 links each, and 1 link between HQ and DC: 2 x ${m} + 1.`, 'lines-C': `n(n - 1) / 2: ${d.n} times ${d.n - 1} is ${d.n * (d.n - 1)}, and half of that is ${c}.`,
        plan: [`A site may wait for the repair, so one link for each is enough. ${a} links are the fewest that reach everyone.`, `With one link for each site, a single fault cuts one off. In B every site has a redundant path. C offers that too, but with ${c} links instead of ${b}.`, `In A and B two faults are enough to cut a site off, because it has only one or two links. In C each site has ${d.n - 1}.`][d.need],
        cost: `${d.lines[d.need]} links at $${d.price}.`, fits: `$${total.toLocaleString('en-US')} against a budget of $${d.budget.toLocaleString('en-US')}.`,
        design: d.buildings > 1 ? 'Several buildings, each with its own VLANs: distribution switches in every building, and a core that connects them. Spine and leaf is made for servers.' : 'One building: a separate core would have nothing to connect. One pair of switches does both jobs. Spine and leaf is made for servers.',
        up: `2 uplinks from each access switch: 2 x ${d.buildings > 1 ? `${d.buildings} x ` : ''}${d.access}.`, fabric: `Every leaf to every spine: ${d.leaves} x ${d.spines}.`, more: `One to each of the ${d.spines} spines, and none to the other leaves.`,
        ...Object.fromEntries(d.flows.map(([t, w], i) => [`flow-${i + 1}`, `${cap(w)}: ${NORTH.some(f => f[0] === t) ? 'north-south' : 'east-west'}.`])),
      };
    },
  },
];
