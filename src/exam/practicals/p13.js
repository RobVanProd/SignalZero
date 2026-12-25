// Practicals for objective 1.3
import { TARGET } from '../figures/f13.js';

const FIRMS = [
  { who: 'A ferry company', what: 'its booking program' }, { who: 'A seed dealer', what: 'its shop' }, { who: 'A theater', what: 'its ticket program' }, { who: 'A maker of bicycles', what: 'its order program' }, { who: 'A city museum', what: 'its catalog' },
];
const DBS = [['MySQL', 3306], ['PostgreSQL', 5432], ['Microsoft SQL Server', 1433]];
const SUBNETS = ['web', 'app', 'db'];
const NAME = { web: 'WEB', app: 'APP', db: 'DB' }, CALL = { web: 'web servers', app: 'app servers', db: 'databases' };
const TARGETS = Object.values(TARGET);
const SOURCES = ['Anywhere', 'Head office', 'Group WEB', 'Group APP', 'Group DB', 'Nobody'];

const link = d => TARGET[d.link];
/** The right target of a route. A list: more than one is right, because the default route already covers the head office. */
function route(d, sub, to) {
  if (to === 'inet') {
    if (sub === 'web') return d.web === 'public' ? TARGET.igw : TARGET.nat;
    return { nat: TARGET.nat, none: TARGET.none, filter: link(d) }[d[sub]];
  }
  const needed = d.admin === sub || (sub === 'web' && d.web === 'staff');
  if (sub === 'app' && d.app === 'filter') return needed ? [link(d), TARGET.none] : [TARGET.none, link(d)];
  return needed ? link(d) : TARGET.none;
}
const source = (d, rule) => (rule === 'ssh' ? 'Head office' : rule === 'web' ? (d.web === 'public' ? 'Anywhere' : 'Head office') : rule === 'app' ? 'Group WEB' : 'Group APP');
const RULES = ['web', 'app', 'db', 'ssh'];

function make(rng) {
  const d = {
    f: rng.pick(FIRMS), net: `10.${rng.int(60, 99)}`, office: `172.${rng.int(16, 31)}.0.0/16`, web: rng.pick(['public', 'public', 'staff']), app: rng.pick(['nat', 'none', 'filter']), db: rng.pick(['none', 'none', 'nat']),
    admin: rng.pick(['app', 'db', 'db', 'web']), link: rng.pick(['vpn', 'line']), port: rng.pick([8443, 8080, 9000]), dbms: rng.pick(DBS), stateless: rng.chance(0.6),
  };
  // what is there today: at least three routes and two rules are wrong, the rest is right
  const routes = rng.shuffle(SUBNETS.flatMap(s => ['inet', 'office'].map(to => [s, to]))), rules = rng.shuffle(RULES), nr = rng.int(3, 5), nu = rng.int(2, 3);
  const wrong = (list, right) => rng.pick(list.filter(x => ![right].flat().includes(x)));
  const SLIPS = { web: ['Nobody', 'Anywhere', 'Head office'], app: ['Anywhere', 'Nobody', 'Group DB'], db: ['Anywhere', 'Group WEB', 'Nobody'], ssh: ['Anywhere', 'Anywhere', 'Nobody'] };
  d.today = {
    ...Object.fromEntries(routes.map(([s, to], i) => { const right = route(d, s, to); return [`${s}-${to}`, i < nr ? wrong(to === 'inet' ? ['Internet gateway', 'Internet gateway', 'NAT gateway', 'No route'] : [TARGET.none, TARGET.vpn, TARGET.line], right) : [right].flat()[0]]; })),
    ...Object.fromEntries(rules.map((r, i) => [`rule-${r}`, i < nu ? wrong(SLIPS[r], source(d, r)) : source(d, r)])),
  };
  d.order = rng.shuffle(['web', 'app', 'db', 'admin', 'link', 'talk']);
  return d;
}

const UPDATES = who => `${who} have only private addresses. They fetch updates directly from the internet, and nobody out there may start a connection to them.`;
const WISH = {
  web: d => (d.web === 'public' ? 'Customers open the pages from anywhere on the internet, with HTTPS. The web servers have public addresses.' : `Only the staff at the head office open the pages, with HTTPS. ${UPDATES('The web servers')}`),
  app: d => ({ nat: UPDATES('The app servers'), none: 'The app servers have nothing to do with the internet, neither in nor out.', filter: 'Whatever the app servers want from the internet has to go through the filter at the head office first.' }[d.app]),
  db: d => (d.db === 'nat' ? UPDATES(`The databases (${d.dbms[0]})`) : `The databases (${d.dbms[0]}) have nothing to do with the internet, neither in nor out.`),
  admin: d => `Administrators sign in to the ${CALL[d.admin]} with SSH, only from the head office and over private addresses.`,
  link: d => (d.link === 'vpn' ? 'The connection between the cloud and the head office has to encrypt everything by itself.' : 'The connection between the cloud and the head office needs a steady delay. It does not have to encrypt.'),
  talk: d => `Only the web servers talk to the app servers, on TCP ${d.port}. Only the app servers talk to the databases, on TCP ${d.dbms[1]}.`,
};
const PORT = (d, r) => ({ web: 443, app: d.port, db: d.dbms[1], ssh: 22 })[r];
const GROUP = (d, r) => NAME[r === 'ssh' ? d.admin : r];

function whyRoute(d, s, to) {
  if (to === 'inet') {
    if (s === 'web' && d.web === 'public') return 'Customers start the conversation from outside. Only the internet gateway works in both directions.';
    if (s === 'app' && d.app === 'filter') return `Everything for the internet has to go to the head office first. So the default route leads there: ${link(d)}.`;
    if (route(d, s, to) === TARGET.nat) return 'Out for updates, nobody in: that is what a NAT gateway does. An internet gateway works in both directions and needs machines with public addresses.';
    return 'No wish needs a way to the internet. Without a route nothing leaves the subnet, not even an answer.';
  }
  const how = d.link === 'vpn' ? 'It has to encrypt by itself, and the private line does not.' : 'It needs a steady delay, and a tunnel over the internet does not have one.';
  if (s === 'app' && d.app === 'filter') return `The default route already leads to the head office. A route of its own does no harm, but it is not needed.`;
  if (route(d, s, to) === TARGET.none) return `Nobody at the head office works with the ${CALL[s]} directly, so they need no way there.`;
  return `${d.admin === s ? 'The administrators' : 'The staff'} at the head office need these machines, and the answers need a way back. ${how}`;
}
const WHYRULE = {
  web: d => (d.web === 'public' ? 'The pages are for everyone, so the source is anywhere.' : 'The pages are for the staff at the head office, so only its addresses may come in.'),
  app: () => 'Only the web servers talk to the app servers. The group follows them, also when a new one is added.',
  db: () => 'Only the app servers talk to the databases. The web servers do not, and the internet even less.',
  ssh: () => 'Administrators sign in from the head office. Port 22 is never open to the whole internet.',
};
const BACK = d => ['Out: TCP 1024 to 65535 to the subnet APP', `Out: TCP ${d.dbms[1]} to the subnet APP`, 'In: TCP 1024 to 65535 from the subnet APP', 'Nothing, the answers pass by themselves'];
const keyOf = text => Object.keys(TARGET).find(k => TARGET[k] === text);

export default [
  {
    id: 'cloud-vpc', title: 'Routes and rules for a cloud network', on: ['vpc', 'igw', 'natgw', 'nsg', 'nsl', 'vpn', 'direct'], minutes: 10, exam: true,
    make,
    brief: d => [`${d.f.who} runs ${d.f.what} in a public cloud. Whoever set up the virtual private cloud stopped halfway: routes and rules are partly wrong and partly missing.`, 'Set every route and every rule so that all the wishes hold. A subnet gets a way out only if a wish needs it. The drawing follows your routes.'],
    live: (d, answers) => ({ fig: 'cloud-routes', args: { net: d.net, office: d.office, ...Object.fromEntries(SUBNETS.map(s => [s, { inet: keyOf(answers[`${s}-inet`]), office: keyOf(answers[`${s}-office`]) }])) }, cap: 'Where each subnet sends its packets, with the routes you have chosen so far.' }),
    shows: d => ({ title: 'What has to hold in the end', body: [{ ul: d.order.map(w => WISH[w](d)) }] }),
    form: d => [
      { grid: { cols: ['Route', 'Today', 'Set it to'], rows: SUBNETS.flatMap(s => [[`${NAME[s]} to the internet (0.0.0.0/0)`, d.today[`${s}-inet`], { key: `${s}-inet`, pick: TARGETS }], [`${NAME[s]} to the head office (${d.office})`, d.today[`${s}-office`], { key: `${s}-office`, pick: TARGETS }]]) } },
      { grid: { cols: ['Rule of the group', 'From, today', 'Allow from'], rows: RULES.map(r => [`${GROUP(d, r)}, in, TCP ${PORT(d, r)}`, d.today[`rule-${r}`], { key: `rule-${r}`, pick: SOURCES }]) } },
      { key: 'back', label: `The subnet DB also has a security list, and in this cloud these lists are ${d.stateless ? 'stateless' : 'stateful'}. It lets in TCP ${d.dbms[1]} from the subnet APP. What else does it need so that the app servers get their answers?`, pick: BACK(d) },
    ],
    key: d => ({ ...Object.fromEntries(SUBNETS.flatMap(s => ['inet', 'office'].map(to => [`${s}-${to}`, route(d, s, to)]))), ...Object.fromEntries(RULES.map(r => [`rule-${r}`, source(d, r)])), back: BACK(d)[d.stateless ? 0 : 3] }),
    why: d => ({ ...Object.fromEntries(SUBNETS.flatMap(s => ['inet', 'office'].map(to => [`${s}-${to}`, whyRoute(d, s, to)]))), ...Object.fromEntries(RULES.map(r => [`rule-${r}`, WHYRULE[r](d)])),
      back: d.stateless ? 'A stateless list does not remember the question. The answers go out to the high port on which the app server waits, and need a rule of their own.' : 'A stateful list remembers the connection it let in, and lets its answers out.' }),
  },
];
