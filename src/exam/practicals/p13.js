// Practicals for objective 1.3
import { TARGET } from '../figures/f13.js';

const FIRMS = [
  { who: 'A ferry company', what: 'its booking system' }, { who: 'A seed dealer', what: 'its online store' }, { who: 'A theater', what: 'its ticketing system' }, { who: 'A bicycle manufacturer', what: 'its ordering system' }, { who: 'A city museum', what: 'its online catalog' },
];
const DBS = [['MySQL', 3306], ['PostgreSQL', 5432], ['Microsoft SQL Server', 1433]];
const SUBNETS = ['web', 'app', 'db'];
const NAME = { web: 'WEB', app: 'APP', db: 'DB' }, CALL = { web: 'web servers', app: 'app servers', db: 'databases' };
const TARGETS = Object.values(TARGET);
const SOURCES = ['Anywhere', 'Headquarters', 'Group WEB', 'Group APP', 'Group DB', 'Nobody'];

const link = d => TARGET[d.link];
/** The right target of a route. A list: more than one is right, because the default route already covers headquarters. */
function route(d, sub, to) {
  if (to === 'inet') {
    if (sub === 'web') return d.web === 'public' ? TARGET.igw : TARGET.nat;
    return { nat: TARGET.nat, none: TARGET.none, filter: link(d) }[d[sub]];
  }
  const needed = d.admin === sub || (sub === 'web' && d.web === 'staff');
  if (sub === 'app' && d.app === 'filter') return needed ? [link(d), TARGET.none] : [TARGET.none, link(d)];
  return needed ? link(d) : TARGET.none;
}
const source = (d, rule) => (rule === 'ssh' ? 'Headquarters' : rule === 'web' ? (d.web === 'public' ? 'Anywhere' : 'Headquarters') : rule === 'app' ? 'Group WEB' : 'Group APP');
const RULES = ['web', 'app', 'db', 'ssh'];

function make(rng) {
  const d = {
    f: rng.pick(FIRMS), net: `10.${rng.int(60, 99)}`, office: `172.${rng.int(16, 31)}.0.0/16`, web: rng.pick(['public', 'public', 'staff']), app: rng.pick(['nat', 'none', 'filter']), db: rng.pick(['none', 'none', 'nat']),
    admin: rng.pick(['app', 'db', 'db', 'web']), link: rng.pick(['vpn', 'line']), port: rng.pick([8443, 8080, 9000]), dbms: rng.pick(DBS), stateless: rng.chance(0.6),
  };
  // what is there today: at least three routes and two rules are wrong, the rest is right
  const routes = rng.shuffle(SUBNETS.flatMap(s => ['inet', 'office'].map(to => [s, to]))), rules = rng.shuffle(RULES), nr = rng.int(3, 5), nu = rng.int(2, 3);
  const wrong = (list, right) => rng.pick(list.filter(x => ![right].flat().includes(x)));
  const SLIPS = { web: ['Nobody', 'Anywhere', 'Headquarters'], app: ['Anywhere', 'Nobody', 'Group DB'], db: ['Anywhere', 'Group WEB', 'Nobody'], ssh: ['Anywhere', 'Anywhere', 'Nobody'] };
  d.today = {
    ...Object.fromEntries(routes.map(([s, to], i) => { const right = route(d, s, to); return [`${s}-${to}`, i < nr ? wrong(to === 'inet' ? ['Internet gateway', 'Internet gateway', 'NAT gateway', 'No route'] : [TARGET.none, TARGET.vpn, TARGET.line], right) : [right].flat()[0]]; })),
    ...Object.fromEntries(rules.map((r, i) => [`rule-${r}`, i < nu ? wrong(SLIPS[r], source(d, r)) : source(d, r)])),
  };
  d.order = rng.shuffle(['web', 'app', 'db', 'admin', 'link', 'talk']);
  return d;
}

const UPDATES = who => `${who} have only private addresses. They download updates directly from the internet, and nobody on the internet may initiate a connection to them.`;
const WISH = {
  web: d => (d.web === 'public' ? 'Customers access the website from anywhere on the internet over HTTPS. The web servers have public addresses.' : `Only employees at headquarters may access the website, over HTTPS. ${UPDATES('The web servers')}`),
  app: d => ({ nat: UPDATES('The app servers'), none: 'The app servers must not communicate with the internet in either direction.', filter: 'Everything the app servers request from the internet has to pass through the content filter at headquarters first.' }[d.app]),
  db: d => (d.db === 'nat' ? UPDATES(`The databases (${d.dbms[0]})`) : `The databases (${d.dbms[0]}) must not communicate with the internet in either direction.`),
  admin: d => `Administrators use SSH to sign in to the ${CALL[d.admin]}, only from headquarters and only over private addresses.`,
  link: d => (d.link === 'vpn' ? 'The connection between the cloud and headquarters must encrypt all traffic by itself.' : 'The connection between the cloud and headquarters requires consistent latency. Encryption is not required.'),
  talk: d => `Only the web servers connect to the app servers, on TCP port ${d.port}. Only the app servers connect to the databases, on TCP port ${d.dbms[1]}.`,
};
const PORT = (d, r) => ({ web: 443, app: d.port, db: d.dbms[1], ssh: 22 })[r];
const GROUP = (d, r) => NAME[r === 'ssh' ? d.admin : r];

function whyRoute(d, s, to) {
  if (to === 'inet') {
    if (s === 'web' && d.web === 'public') return 'Customers initiate the connection from outside. Only the internet gateway works in both directions.';
    if (s === 'app' && d.app === 'filter') return `All traffic for the internet has to go to headquarters first. So the default route points there: ${link(d)}.`;
    if (route(d, s, to) === TARGET.nat) return 'Out for updates, nobody in: that is what a NAT gateway does. An internet gateway works in both directions and needs machines with public addresses.';
    return 'No requirement calls for a route to the internet. Without a route nothing leaves the subnet, not even a reply.';
  }
  const how = d.link === 'vpn' ? 'The connection has to encrypt by itself, and the private line does not.' : 'The connection requires consistent latency, and a tunnel over the internet does not provide it.';
  if (s === 'app' && d.app === 'filter') return `The default route already points to headquarters. A separate route does no harm, but it is not needed.`;
  if (route(d, s, to) === TARGET.none) return `Nobody at headquarters works with the ${CALL[s]} directly, so they need no route there.`;
  return `${d.admin === s ? 'The administrators' : 'The employees'} at headquarters need access to these machines, and the replies need a route back. ${how}`;
}
const WHYRULE = {
  web: d => (d.web === 'public' ? 'The website is for everyone, so the source is anywhere.' : 'The website is for employees at headquarters, so only addresses from there are permitted.'),
  app: () => 'Only the web servers connect to the app servers. The group follows them, even when a new one is added.',
  db: () => 'Only the app servers connect to the databases. The web servers do not, and neither does the internet.',
  ssh: () => 'Administrators sign in from headquarters. Port 22 is never open to the whole internet.',
};
const BACK = d => ['Outbound: TCP 1024 to 65535 to the APP subnet', `Outbound: TCP ${d.dbms[1]} to the APP subnet`, 'Inbound: TCP 1024 to 65535 from the APP subnet', 'Nothing, replies are permitted automatically'];
const keyOf = text => Object.keys(TARGET).find(k => TARGET[k] === text);

export default [
  {
    id: 'cloud-vpc', title: 'Routes and rules for a cloud network', on: ['vpc', 'igw', 'natgw', 'nsg', 'nsl', 'vpn', 'direct'], minutes: 10, exam: true,
    make,
    brief: d => [`${d.f.who} runs ${d.f.what} in a public cloud. The virtual private cloud (VPC) is only half configured: some routes and rules are incorrect, and others are missing.`, 'Configure every route and every rule so that all requirements are met. A subnet gets a route out only if a requirement calls for it. The drawing follows your routes.'],
    live: (d, answers) => ({ fig: 'cloud-routes', args: { net: d.net, office: d.office, ...Object.fromEntries(SUBNETS.map(s => [s, { inet: keyOf(answers[`${s}-inet`]), office: keyOf(answers[`${s}-office`]) }])) }, cap: 'Where each subnet sends its packets, with the routes you have chosen so far.' }),
    shows: d => ({ title: 'Requirements', body: [{ ul: d.order.map(w => WISH[w](d)) }] }),
    form: d => [
      { grid: { cols: ['Route', 'Current', 'Set it to'], rows: SUBNETS.flatMap(s => [[`${NAME[s]} to the internet (0.0.0.0/0)`, d.today[`${s}-inet`], { key: `${s}-inet`, pick: TARGETS }], [`${NAME[s]} to headquarters (${d.office})`, d.today[`${s}-office`], { key: `${s}-office`, pick: TARGETS }]]) } },
      { grid: { cols: ['Rule of the group', 'Current source', 'Allow from'], rows: RULES.map(r => [`${GROUP(d, r)}, inbound, TCP port ${PORT(d, r)}`, d.today[`rule-${r}`], { key: `rule-${r}`, pick: SOURCES }]) } },
      { key: 'back', label: `The DB subnet also has a security list, and in this cloud these lists are ${d.stateless ? 'stateless' : 'stateful'}. It permits inbound TCP port ${d.dbms[1]} from the APP subnet. What else does it need so that the app servers receive replies?`, pick: BACK(d) },
    ],
    key: d => ({ ...Object.fromEntries(SUBNETS.flatMap(s => ['inet', 'office'].map(to => [`${s}-${to}`, route(d, s, to)]))), ...Object.fromEntries(RULES.map(r => [`rule-${r}`, source(d, r)])), back: BACK(d)[d.stateless ? 0 : 3] }),
    why: d => ({ ...Object.fromEntries(SUBNETS.flatMap(s => ['inet', 'office'].map(to => [`${s}-${to}`, whyRoute(d, s, to)]))), ...Object.fromEntries(RULES.map(r => [`rule-${r}`, WHYRULE[r](d)])),
      back: d.stateless ? 'A stateless list does not remember the request. The replies go out to the high port on which the app server waits, and they need a rule of their own.' : 'A stateful list remembers the connection it permitted and lets the replies out.' }),
  },
];
