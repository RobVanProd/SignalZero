// Practicals for objective 3.5: ways into the network, and the path of a packet with split and with full tunnel
import { fmtIp, inSubnet, parseIp } from '../../engine/ipv4.js';

// ---- the ways in, and the requests that lead to them ----------------------------------------------------------------
const WAYS = {
  s2s: 'Site-to-site VPN', split: 'Client-to-site VPN, split tunnel', full: 'Client-to-site VPN, full tunnel', clientless: 'Clientless VPN',
  jump: 'Jump host', console: 'Console port', oob: 'Console server with modem', api: 'API',
};
const REASON = {
  s2s: 'A whole site needs access to the city network, and nothing changes on its devices. The two gateways build the tunnel for everyone behind them.',
  split: 'One person on a city laptop needs the city\'s programs, so the laptop gets a VPN client. Traffic to the internet has to stay out of the tunnel.',
  full: 'One person on a city laptop needs the city\'s programs, so the laptop gets a VPN client. Here the traffic to the internet has to go through the tunnel too.',
  clientless: 'Nothing may be installed, and web applications are all that is needed. A login in the browser is enough.',
  jump: 'Everyone has to go through one hardened machine, and the devices accept logins from nowhere else. That is a jump host.',
  console: 'The device has no address at which it can be reached, but you have physical access to it. The console port needs a cable and no network.',
  oob: 'Everything that uses the site\'s line fails together with this line. Only a separate path to the console port still works.',
  api: 'A program does the work, on many devices and without a person. It needs an interface for programs.',
};
const ASK = {
  s2s: [
    ['Harbor office', 'The harbor office is moving. In the new building, 25 PCs, some phones and a printer need access to the network at city hall day and night, over the building\'s own internet connection. Nobody should have to install or start anything.'],
    ['Tram depot', 'The ticket machines in the tram depot report to a server at city hall, over the depot\'s internet connection. No software can be installed on them.'],
    ['Second library', 'The second library has an internet connection. All its devices should use the servers of the main library as if they were in the same building. Nobody should have to log in for the connection.'],
  ],
  split: [
    ['Planner at home', 'A planner works at home on a city laptop. Their drawing program needs the file server at city hall. Their video calls with other companies must not put load on the city\'s internet line.'],
    ['Clerk at home', 'A clerk works at home on a city laptop. They need the booking program, which has a port of its own. Websites should open directly from home, as fast as they do now.'],
  ],
  full: [
    ['Inspector in hotels', 'An inspector works in hotels on a city laptop and needs every program that they use in the office. Every website that this laptop opens has to pass through the city\'s filter.'],
    ['Auditor on trains', 'An auditor works on trains and in cafés on a city laptop and needs programs that run from the file server. The owners of the Wi-Fi networks there must not see which websites the auditor opens.'],
  ],
  clientless: [
    ['Outside architect', 'An architect from another company needs one of the city\'s web applications for three weeks. The PC belongs to that company, and nothing may be installed on it.'],
    ['Council member', 'A council member wants to read the council\'s internal web pages on borrowed PCs, after a login. Nothing may be installed on these PCs.'],
  ],
  jump: [
    ['Server room', 'Six administrators manage the servers at city hall. The servers should accept logins from a single machine only, and this machine should record each session.'],
    ['Isolated network', 'The management interfaces of the switches and routers are on an isolated network. Administrators should log in to one hardened machine first and connect to the devices from there.'],
  ],
  console: [
    ['New switch', 'A new switch is on the workbench in front of you. It has no address yet and needs its initial configuration.'],
    ['Router next door', 'Someone has given the router in the next room an incorrect address. It can no longer be reached over the network. You can go there with a laptop.'],
  ],
  oob: [
    ['Pumping station', 'The pumping station on the island has one internet line, and nobody works there. When this line is down, you still need command-line access to the router.'],
    ['Radio tower', 'The router at the radio tower is an hour up the hill and has one line. If a wrong command cuts off this line, you want to repair it from your desk.'],
  ],
  api: [
    ['Port counters', 'Every night a program has to read the port counters of 140 switches and write them to a database. No person is involved.'],
    ['Guest password', 'Every Monday the guest Wi-Fi gets a new password on 60 access points. A script should configure it everywhere and verify the result.'],
  ],
};

// ---- three packets of a laptop at home ------------------------------------------------------------------------------
const PATHS = ['Path A', 'Path B', 'Path C'];
const CITY = ['records server', 'file server', 'server for the booking program', 'time server'];
const WORLD = ['map service', 'railway website', 'weather page', 'news site', 'store for spare parts'];
const PORTAL = 'power company portal';
const net = (a, len) => `${fmtIp(a)}/${len}`;
const ENDS = (a, len) => `.${a & 255} to .${(a & 255) + 2 ** (32 - len) - 1}`;

export default [{
  id: 'remote-access', title: 'Five ways in, three packets', on: ['s2s', 'c2s', 'clientless', 'split', 'jump', 'console', 'oob', 'api'], minutes: 10, exam: true,
  make(rng) {
    const kinds = rng.shuffle([rng.pick(['split', 'full']), ...rng.some(['s2s', 'clientless', 'jump', 'console', 'oob', 'api'], 4)]);
    // the second kind of client-to-site VPN joins now and then, in the place of another request
    if (rng.chance(0.5)) { const has = kinds.includes('split') ? 'full' : 'split'; kinds[kinds.findIndex(k => k !== 'split' && k !== 'full')] = has; }
    const asks = kinds.map(k => { const [t, q] = rng.pick(ASK[k]); return { k, t, q }; });
    const [outA, outB, far] = rng.shuffle(['198.51.100.0', '203.0.113.0', '192.0.2.0']).map(parseIp);
    const homeNet = parseIp(`192.168.${rng.pick([0, 1, 2, 8, 50, 178])}.0`), lap = homeNet + rng.int(20, 120), vpn = parseIp('10.42.200.0') + rng.int(5, 120);
    const home = outA + rng.int(4, 120), gw = outB + rng.int(3, 120);
    const len = rng.pick([26, 27, 28]), size = 2 ** (32 - len), list = far + size * rng.int(1, 256 / size - 2);
    const servers = rng.some(CITY, 3), pages = rng.some(WORLD, 3);
    const at = {
      in: () => ({ a: parseIp('10.42.10.0') + rng.int(11, 90), n: servers[0] }),
      list: () => ({ a: list + rng.int(1, size - 2), n: pages[0] }),
      near: () => ({ a: rng.chance(0.5) ? list + size + rng.int(1, Math.min(12, size - 2)) : list - rng.int(2, Math.min(12, size - 2)), n: pages[1] }),
      far: () => ({ a: rng.pick([outA, outB]) + rng.int(130, 250), n: pages[2] }),
    };
    const three = rng.shuffle([...rng.pick([['in', 'list', 'near'], ['in', 'list', 'far'], ['in', 'near', 'far'], ['list', 'near', 'far']])]).map(w => ({ w, ...at[w]() }));
    const inside = three.find(p => p.w === 'in'), last = inside && rng.chance(0.4) ? 'same' : 'portal';
    const portal = rng.pick(three.filter(p => p.w === 'near' || p.w === 'far'));
    portal.n = PORTAL;
    return { asks, lap, vpn, home, gw, homeNet, len, list, three, inside, last, portal, guest: parseIp('10.42.10.0') + rng.int(100, 200) };
  },
  brief: () => ['Five requests are on the desk of the network office. Choose the BEST access method for each of them.', 'Then look at a laptop at home. Until yesterday its VPN was a full tunnel. As of today it is a split tunnel. Follow three packets, first with the new setting and then with the old one.'],
  shows: d => [
    { title: 'Requests', body: [{ ol: d.asks.map(a => `**${a.t}.** ${a.q}`) }] },
    { title: 'The laptop at home and three paths', body: [{ fig: 'vpn-paths', args: { lap: fmtIp(d.lap), vpn: fmtIp(d.vpn), home: fmtIp(d.home), gw: fmtIp(d.gw) } }] },
    { title: 'As of today: networks through the tunnel', body: [{ term: `10.42.0.0/16\n${net(d.list, d.len)}`, title: 'VPN client, split tunnel' }] },
    { title: 'Three packets from the laptop', body: [{ table: { cols: ['To', 'What is there'], mono: [0], rows: d.three.map(p => [fmtIp(p.a), p.n]) } }] },
  ],
  form: d => [
    { grid: { cols: ['Request', 'Access method'], rows: d.asks.map((a, i) => [`${i + 1}. ${a.t}`, { key: `way-${i + 1}`, pick: Object.values(WAYS) }]) } },
    'A, B and C are the three paths in the picture. Which one does each packet take?',
    { grid: { cols: ['Packet to', 'Split tunnel', 'Full tunnel'], rows: d.three.map((p, i) => [fmtIp(p.a), { key: `split-${i + 1}`, pick: PATHS }, { key: `full-${i + 1}`, pick: PATHS }]) } },
    `Which source address does the ${PORTAL} (\`${fmtIp(d.portal.a)}\`) see?`,
    { grid: { cols: ['', 'Split tunnel', 'Full tunnel'], rows: [['Source', ...['split', 'full'].map(k => ({ key: `from-${k}`, pick: [d.lap, d.vpn, d.home, d.gw].map(fmtIp) }))]] } },
    d.last === 'portal'
      ? { key: 'last', label: `The ${PORTAL} accepts only the source address \`${fmtIp(d.gw)}\`. Today it blocks the laptop. The split tunnel has to stay. What do you do?`, pick: [
        `Send ${fmtIp(d.portal.a)} through the tunnel`, 'Take 10.42.0.0/16 out of the tunnel', `Send ${net(d.homeNet, 24)} through the tunnel`, `Set the address ${fmtIp(d.gw)} on the laptop`] }
      : { key: 'last', label: `At a friend's home the laptop gets the address \`${fmtIp(d.guest)}/24\`. The split tunnel is up, but \`${fmtIp(d.inside.a)}\` does not respond. What is the MOST likely cause?`, pick: [
        'The friend\'s network uses the same addresses', 'The friend\'s router has no VPN client', 'A split tunnel does not reach the city\'s servers', 'The VPN address has expired'] },
  ],
  key: d => ({
    ...Object.fromEntries(d.asks.map((a, i) => [`way-${i + 1}`, WAYS[a.k]])),
    ...Object.fromEntries(d.three.flatMap((p, i) => {
      const city = inSubnet(p.a, parseIp('10.42.0.0'), 16);
      return [[`split-${i + 1}`, city ? PATHS[0] : inSubnet(p.a, d.list, d.len) ? PATHS[1] : PATHS[2]], [`full-${i + 1}`, city ? PATHS[0] : PATHS[1]]];
    })),
    'from-split': fmtIp(d.home), 'from-full': fmtIp(d.gw),
    last: d.last === 'portal' ? `Send ${fmtIp(d.portal.a)} through the tunnel` : 'The friend\'s network uses the same addresses',
  }),
  why: d => ({
    ...Object.fromEntries(d.asks.map((a, i) => [`way-${i + 1}`, REASON[a.k]])),
    ...Object.fromEntries(d.three.flatMap((p, i) => [
      [`split-${i + 1}`, {
        in: `${fmtIp(p.a)} is in 10.42.0.0/16, so the packet takes the tunnel. The server is on the city network, so the path ends there.`,
        list: `${net(d.list, d.len)} covers ${ENDS(d.list, d.len)}, so the packet to ${fmtIp(p.a)} takes the tunnel. But this address is not on the city network. From the gateway the packet goes out to the internet.`,
        near: `${net(d.list, d.len)} covers only ${ENDS(d.list, d.len)}. ${fmtIp(p.a)} is outside it, so the packet stays out of the tunnel.`,
        far: `${fmtIp(p.a)} is in neither of the two networks, so the packet stays out of the tunnel.`,
      }[p.w]],
      [`full-${i + 1}`, p.w === 'in' ? 'With a full tunnel everything goes to the city. This packet has reached its destination there.' : 'With a full tunnel everything goes to the city first. This address is on the internet, so the gateway sends the packet out again.'],
    ])),
    'from-split': `The packet takes path C. The home router sends it out and replaces the source address with its own, ${fmtIp(d.home)}.`,
    'from-full': `The packet takes path B. The city's gateway sends it out and replaces the source address with its own, ${fmtIp(d.gw)}.`,
    last: d.last === 'portal'
      ? `The portal accepts only the address of the city's gateway. So the packets to the portal have to take path B. A route for this one address does that. Everything else stays as it is.`
      : `The friend uses 10.42.10.0/24, and the server has an address from the same range. The laptop looks for it on the friend's network and never sends the packet into the tunnel: /24 is more specific than /16.`,
  }),
}];
