// Practicals for objective 1.6.
import { WAN } from '../figures/f16.js';

// ------------------------------------------------------------------ topology-sites: three networks for one customer
const ORGS = [['The tram company', 'depots'], ['The city library', 'branches'], ['The savings bank', 'branches'], ['The harbor authority', 'offices'], ['The waterworks', 'stations'], ['The bakery chain', 'bakeries']];
const PLANS = ['A: hub and spoke', 'B: two hubs', 'C: full mesh'];
const NEEDS = [
  'When a line fails, the site behind it can wait for the repair.',
  'When any one line fails, no site may be cut off.',
  'Even when any two lines fail at the same time, no site may be cut off.',
];
const DESIGNS = ['three tiers', 'collapsed core', 'spine and leaf'];
const NORTH = [['A passenger loads the timetable on a phone', 'the phone is outside'], ['An employee at home opens the time sheet', 'their laptop is outside'], ['The mail server delivers a message to another company', 'the other mail server is outside'], ['The update server fetches files from the maker', 'the maker is outside'], ['A card terminal in a shop asks the payment server', 'the shop is outside'], ['A copy of the backup goes to a cloud provider', 'the provider is outside']];
const EAST = [['The web server asks the database', 'both servers stand in the hall'], ['The database copies itself to a second server', 'both servers stand in the hall'], ['A virtual machine moves to another host', 'both hosts stand in the hall'], ['The file server sends its nightly copy to the backup server', 'both servers stand in the hall'], ['The portal checks a password with the login server', 'both servers stand in the hall'], ['A host writes to the storage system', 'host and storage stand in the hall']];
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
    brief: d => [`${d.org} rents new lines between its sites, gets new switches for its offices and fills a data hall. The papers say what is needed.`, 'For each of the three, choose the **cheapest shape that does what is asked**, and count its lines. Then sort the traffic of the data hall by direction.'],
    shows: d => [
      { title: 'Between the sites', body: [
        { fig: 'wan-shapes', args: { names: ['HQ', 'DC', ...Array.from({ length: d.n - 2 }, (_, i) => String(i + 1))] }, cap: `HQ is headquarters, DC the data center, the numbers are the ${d.word}.` },
        { ul: [`${d.n} sites in all. One line costs $${d.price} a month, whatever its length.`, `The budget for lines is $${d.budget.toLocaleString('en-US')} a month.`, NEEDS[d.need]] },
      ] },
      { title: 'Offices', body: [d.buildings > 1 ? `${d.buildings} buildings with ${d.access} access switches in each. Every building has its own VLANs and routes between them itself. Each access switch gets a line to both switches above it.` : `One building with ${d.access} access switches. No other building is planned. Each access switch gets a line to both switches above it.`] },
      { title: 'Data hall', body: [`${d.leaves} racks with a leaf switch in each, joined by ${d.spines} spines.`] },
    ],
    form: d => [
      { grid: { cols: ['Between the sites', 'Number of lines'], rows: PLANS.map((p, i) => [p, { key: `lines-${'ABC'[i]}`, type: 'number', hint: 'lines' }]) } },
      { key: 'plan', label: 'Which of the three meets the requirement at the lowest price?', pick: PLANS },
      { key: 'cost', label: 'What do its lines cost in a month, in dollars?', type: 'number', hint: 'for example 1200' },
      { key: 'fits', label: 'Does the budget cover that?', pick: ['yes', 'no'] },
      { key: 'design', label: 'Which design suits the offices?', pick: DESIGNS },
      { key: 'up', label: 'How many lines lead up from all access switches together?', type: 'number', hint: 'lines' },
      { key: 'fabric', label: 'How many lines run between the spines and the leaves?', type: 'number', hint: 'lines' },
      { key: 'more', label: 'One more rack with its leaf is added. How many new lines?', type: 'number', hint: 'lines' },
      { grid: { cols: ['Traffic of the data hall', 'Direction'], rows: d.flows.map(([t], i) => [t, { key: `flow-${i + 1}`, pick: ['north-south', 'east-west'] }]) } },
    ],
    key: d => ({
      ...Object.fromEntries(d.lines.map((l, i) => [`lines-${'ABC'[i]}`, String(l)])), plan: PLANS[d.need],
      cost: { test: s => Number(s.replace(/[$,\s]/g, '')) === d.lines[d.need] * d.price, show: String(d.lines[d.need] * d.price) }, fits: d.budget >= d.lines[d.need] * d.price ? 'yes' : 'no',
      design: d.buildings > 1 ? 'three tiers' : 'collapsed core', up: String(2 * d.buildings * d.access), fabric: String(d.spines * d.leaves), more: String(d.spines),
      ...Object.fromEntries(d.flows.map(([t], i) => [`flow-${i + 1}`, NORTH.some(f => f[0] === t) ? 'north-south' : 'east-west'])),
    }),
    why: d => {
      const [a, b, c] = d.lines, m = d.n - 2, total = d.lines[d.need] * d.price;
      return {
        'lines-A': `Every site except the hub has one line: ${d.n} - 1.`, 'lines-B': `${m} ${d.word} with 2 lines each, and 1 line between the hubs: 2 x ${m} + 1.`, 'lines-C': `n(n - 1) / 2: ${d.n} times ${d.n - 1} is ${d.n * (d.n - 1)}, and half of that is ${c}.`,
        plan: [`A site may wait for the repair, so one line for each is enough. ${a} lines are the fewest that reach everyone.`, `With one line for each site, a single fault cuts one off. In B every site has two ways out. C does it as well, but with ${c} lines instead of ${b}.`, `In A and B two faults are enough to cut a site off, because it has only one or two lines. In C each site has ${d.n - 1}.`][d.need],
        cost: `${d.lines[d.need]} lines at $${d.price}.`, fits: `$${total.toLocaleString('en-US')} against a budget of $${d.budget.toLocaleString('en-US')}.`,
        design: d.buildings > 1 ? 'Several buildings, each with its own VLANs: distribution switches in every building, and a core that joins them. Spine and leaf is made for servers.' : 'One building: a separate core would have nothing to join. One pair of switches does both jobs. Spine and leaf is made for servers.',
        up: `2 lines from each access switch: 2 x ${d.buildings > 1 ? `${d.buildings} x ` : ''}${d.access}.`, fabric: `Every leaf to every spine: ${d.leaves} x ${d.spines}.`, more: `One to each of the ${d.spines} spines, and none to the other leaves.`,
        ...Object.fromEntries(d.flows.map(([t, w], i) => [`flow-${i + 1}`, `${cap(w)}: ${NORTH.some(f => f[0] === t) ? 'north-south' : 'east-west'}.`])),
      };
    },
  },
];
