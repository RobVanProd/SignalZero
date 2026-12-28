import { fmtMask, parseIp as ip } from '../engine/ipv4.js';
import { SUBNET_BENCHES, SUBNET_SITES, SUBNET_FAULTS, allocation } from './subnet-plans.js';
import { healthUrl, webReady } from './service-bench.js';
import { change, echo, end, fresh, ladder, line, pc, port, question, reading, rotateCase } from './lesson-prompts.js';

const { N0: elm, N1: town } = SUBNET_BENCHES;
const show = line('R1','show ip route', ['C','The connected network and its prefix.'], ['L','A /32 route for the router’s own address.']);
const address = (v,key) => line('R1', 'ip address ' + v[key].first + ' ' + fmtMask(v[key].len),
  [v[key].first, 'First usable address. This interface will be the gateway.'], [fmtMask(v[key].len), 'The /' + v[key].len + ' mask in dotted decimal.']);
const near = port('R1', 'g0/0', 'The desk network on the left.');
const far = port('R1', 'g0/1', 'The server network on the right.');
const apply = (v, keys) => [...change('R1'), ...keys.flatMap(key => [key === 'lan' ? near : far, address(v,key)]), end('R1')];
const echoes = v => [echo('PC-A',v.SRV), echo('PC-B',v.SRV)];
const tests = v => [show, ...echoes(v), pc('curl -i ' + healthUrl(v),
  ['-i','Check for HTTP 200 from the named page. This also needs a working DNS answer.'])];
const routeRead = e => !e.unknown && /^sh(?:o|ow)?\s+ip\s+r(?:o|ou|out|oute)?\s*$/i.test(e.line.trim());
function matches(c,key) {
  const iface = c.eng.s.devices.R1.ports[key === 'lan' ? 'Gi0/0' : 'Gi0/1'];
  return iface.ip?.addr === ip(c.v[key].first) && iface.ip.len === c.v[key].len && c.eng.linkStatus('r1-' + key).up;
}

function addressed(c,id) {
  const a = c.eng.s.devices[id].ipcfg.static, b = id === 'SRV' ? c.v.far : c.v.lan;
  return a?.addr === ip(c.v[id]) && a.len === b.len && a.gw === ip(b.first);
}

export function subnetProof(c) {
  const { v, eng } = c;
  return [
    { label: 'Two allocations approved', host: 'Plan', state: eng.s.approvedBlocks === 2 ? 'pass' : 'pending' },
    reading(c, 'show ip route', 'R1', 'command', routeRead,
      () => matches(c,'lan') && matches(c,'far'),
      'Compare both C and L entries to the approved sheet. Check the port addresses, masks and link state.'),
    ...['PC-A','PC-B'].map(id => reading(c, 'Ping ' + v.SRV, id, 'ping', e => e.ip === ip(v.SRV),
      e => e.ok && addressed(c,id) && addressed(c,'SRV') && c.reaches(id,'SRV'),
      'Check the path out and the route back. Keep the original endpoint addresses, masks and gateways.')),
    reading(c, 'HTTP 200', 'PC-A', 'http', e => e.url === healthUrl(v),
      e => e.status === 200 && webReady(c), 'Check name resolution and the web service from PC-A.'),
  ];
}
const signed = c => subnetProof(c).every(r => r.state === 'pass');
const verify = v => 'After the last edit, run show ip route on R1, ping ' + v.SRV + ' from both PCs and use curl -i ' + healthUrl(v) + ' on PC-A.';
const brief = v => 'Split ' + v.parent + '.0/24 from .' + v.offset + ' for ' + v.lan.count + ' desks, then ' + v.far.count +
  ' servers. Add a gateway to each. Use the smallest blocks in order, with no gap. R1 takes the first usable address in each.';
const fix = (v, keys) => 'On R1 use ' + apply(v, keys).map(cmd => cmd.text).join(', ') + '. ' + verify(v);
function makeTransfer(site, fault) {
  const v = SUBNET_BENCHES[site], key = fault.startsWith('desk') ? 'lan' : 'far';
  const reasons = {
    'desk-mask': 'A more specific desk route still covered PC-A but missed PC-B on the way back.',
    'server-mask': 'The route out to SRV ended below its address. Neither desk could reach it.',
    'desk-gateway': 'Both desks tried to resolve a gateway that nobody owned. Their frames could not leave the LAN.',
    'server-gateway': 'Requests made it to SRV. The server could not resolve the gateway for its reply.',
  };
  return {
    id: 'transfer', kind: 'task', title: 'Reopen ' + v.name, support: 'independent', focus: 'R1', diagram: 'docs',
    fresh: fresh(site,'transfer'), allocation: 2, proof: subnetProof,
    ticket: 'One setting on R1 drifted from the plan. Keep all endpoint settings in place.',
    body: [brief(v), 'Complete the address sheet. Compare R1 Gi0/0 (desks) and Gi0/1 (servers) with the plan. Test from both ends of the desk range before you repair the router.'],
    goal: verify(v), done: signed, learned: ['Both ends of the desk range can reach SRV. The named health page is serving requests again.'],
    explain: { q: 'Which address or mask differed from the plan? Use a boundary and a reading to explain where traffic stopped.' },
    check: { q: 'Which single router setting caused the original failure?', options: Object.entries(SUBNET_FAULTS).map(([id,text]) =>
      ({ text: text.charAt(0).toUpperCase() + text.slice(1) + '.', fault: id, why: reasons[fault] })) },
    reveal: { [fault]: 'Desks use ' + allocation(v,'lan') + '. Servers use ' + allocation(v,'far') + '. ' + reasons[fault] + ' ' + fix(v,[key]) },
  };
}

export const SUBNET_REMEDIES = {
  'subnet-count': { title: 'A gateway uses a host address', body: [
    'For these LANs, start with the number of endpoints. Add one for the router, one for the network and one for broadcast. Round up to a power of two.',
    'A group of 30 endpoints needs 33 slots. A /27 has 32 total. A /26 has 64 total, with 62 usable addresses. A /31 point-to-point link is a different case.',
  ] },
  'subnet-edge': { title: 'Which addresses does the route cover?', body: [
    'In the last octet a /27 has five host bits. Clear them for the network. Set all five for broadcast. The possible starts are 0, 32, 64 and so on.',
    'An interface at .1/27 installs the connected network .0 through .31. Hosts at .32 and above need a different matching route for replies to get home.',
  ] },
};

export const SUBNET_LESSON = {
  id: 'L08', code: 'APPRENTICESHIP · LESSON 8', service: 'subnets', title: 'Room to grow',
  short: 'Subnetting', subtitle: 'Size two IPv4 networks, install them and test the edges', minutes: 26,
  prepares: ['M08','M66'], objectives: ['1.7','2.1','3.1','5.3','5.5'],
  objectiveNotes: { '1.7': 'CIDR, masks, usable addresses and VLSM', '2.1': 'Connected routes',
    '3.1': 'Document address use', '5.3': 'Find an incorrect mask or gateway', '5.5': 'Ping, client settings and route table' },
  faults: Object.keys(SUBNET_FAULTS), cases: SUBNET_FAULTS, draw: rotateCase(SUBNET_SITES,SUBNET_FAULTS), makeTransfer,
  steps: [
    {
      id: 'intro', kind: 'explain', title: 'Two floors need addresses', fresh: fresh('N0','new'),
      body: ['Elm Street is adding 50 desks and 20 servers. You get 192.168.86.0/24. That is 256 addresses, .0 through .255. The first 24 of the 32 IPv4 bits stay fixed, leaving eight bits to work with.',
        'The two floors share that allocation but sit on separate router ports. Draw a smaller network for each. Then set up R1 and test both floors using the actual consoles.',
        'PC-A and PC-B represent desks near opposite ends of the range. SRV is the highest server. The installers already numbered them. R1 has no addresses yet.'],
    },
    {
      id: 'count', kind: 'task', support: 'guided', title: 'Fit the larger floor first', allocation: 1,
      body: ['Count 50 desk addresses and one router address. On an ordinary LAN, keep the lowest address for the network and the highest for broadcast. That makes 53 slots.',
        'Five host bits give 2⁵ = 32 slots. Six give 2⁶ = 64, enough to fit. Subtract six from 32 to get the prefix /26. The two leading 1s in the last mask octet are worth 128 + 64 = 192.',
        'Start at .0. A block of 64 ends at .63. Host addresses run from .1 to .62. Try changing the prefix on the sheet and watch the boundary move.'],
      predict: question('If another office has exactly 30 desks plus its own router, will /27 fit?', 'Yes', 'No',
        'A /27 has 30 usable addresses. One belongs to the router, leaving space for only 29 desks.', 1, 'subnet-count'),
      goal: 'Open the address sheet. Allocate the smallest block for Elm Street’s 50 desks and gateway. Enter only the last octets and prefix length.',
      done: c => c.eng.s.approvedBlocks === 1,
      learned: ['A /26 has 62 usable addresses. After the gateway and 50 desks, 11 host addresses remain free.'],
      check: question('How many more desks could still fit if every desk were in use?', '11', '12',
        '64 minus the network, broadcast, gateway and 50 desks leaves 11.', 0, 'subnet-count'),
    },
    {
      id: 'vlsm', kind: 'task', support: 'guided', title: 'Find the next boundary', allocation: 2,
      body: ['The desk broadcast is .63, so the first free slot is .64. The server room needs 20 hosts plus a gateway. Add network and broadcast for a total of 23.',
        'A /27 gives 32 slots. It can begin on any multiple of 32, including .64. Different prefix lengths inside one parent block are called variable-length subnet masks (VLSM).'],
      predict: question('Could the new /27 start at .65?', 'No, the host bits would be nonzero', 'Yes, .65 is free',
        'A .65/27 interface belongs to the network beginning at .64. The first host makes a good gateway.', 0, 'subnet-edge'),
      goal: 'Keep the desk block. Add the server block immediately after it. Use the sheet to check both ranges.',
      done: c => c.eng.s.approvedBlocks === 2,
      learned: ['Server hosts occupy .65 through .94. Broadcast is .95. The next free address is .96. The plan is approved, but both router ports are still unnumbered.'],
    },
    {
      id: 'desk', kind: 'task', support: 'guided', title: 'Bring up the first gateway',
      body: ['PC-A lists the mask and gateway it expects in ipconfig. On R1, enter configuration mode. Give Gi0/0 the first usable desk address and mask. Then test the gateway.'],
      goal: 'Read the desk settings, set the router address and ping the gateway from PC-A.',
      commands: [pc('ipconfig /all',['/all','Find the IPv4 address, subnet mask and default gateway.']), ...apply(elm,['lan']), echo('PC-A',elm.lan.first)],
      done: c => c.ran('PC-A', /^ipconfig\s+\/all/i) && matches(c,'lan') && c.verified('PC-A',elm.lan.first),
      learned: ['A reply from .1 proves local access to R1. The router still has no connected route to the server floor.'],
    },
    {
      id: 'servers', kind: 'task', support: 'guided', title: 'Give R1 its second network',
      body: ['Give Gi0/1 the first usable server address. Look in R1’s table for C (the connected range) and L (the router’s own address). A /32 covers one address.',
        'On R1 at the # prompt, enable is already in effect. You can start directly with configure terminal.'],
      predict: question('Will R1 need a static route between the floors?', 'Yes', 'No',
        'Each up, numbered interface installs its own connected route. R1 knows both local networks.', 1),
      goal: 'Install the server gateway and read the full routing table on R1.',
      commands: [...apply(elm,['far']),show],
      done: c => matches(c,'lan') && matches(c,'far') && c.events.some(e => e.type === 'command' && e.host === 'R1' && e.changeSeq === c.eng.s.changeSeq && routeRead(e)),
      learned: ['The /26 ends at .63 and the /27 begins at .64. R1 has a path back to every configured desk.'],
    },
    {
      id: 'test', kind: 'task', support: 'guided', title: 'Sample both ends', proof: subnetProof,
      body: ['PC-A uses .2 and PC-B uses .62. A single ping would leave one end of the range untested. Read the table again so it sits alongside these measurements.'],
      goal: verify(elm), commands: tests(elm), done: signed,
      learned: ['Both samples received replies. The named service also answered. Retesting after each change keeps the evidence tied to the current settings.'],
    },
    {
      id: 'narrow', kind: 'task', support: 'guided', title: 'Half a floor goes quiet',
      body: ['On this practice copy, change just the desk mask on R1. Use /27 (255.255.255.224) in place of /26. Leave the PCs alone. Read the new connected route.'],
      predict: question('Which desks can still ping SRV?', 'Only PC-A at .2', 'Both, since the gateway is still .1',
        'R1’s new route covers .0 through .31. On the return path, .2 still matches. R1 has no route to .62.', 0,'subnet-edge'),
      goal: 'Install the narrower mask. Inspect the table and send the same ping from each desk.',
      commands: [...change('R1'),near,line('R1','ip address ' + elm.lan.first + ' 255.255.255.224',
        ['224','128 + 64 + 32. One extra network bit halves the range.']),end('R1'),show,...echoes(elm)],
      done: c => {
        const a = c.eng.s.devices.R1.ports['Gi0/0'].ip;
        return a?.addr === ip(elm.lan.first) && a.len === 27 && matches(c,'far') && c.verified('PC-A',elm.SRV) &&
          c.events.some(e => e.type === 'ping' && e.host === 'PC-B' && e.ip === ip(elm.SRV) && !e.ok && e.changeSeq === c.eng.s.changeSeq) &&
          c.events.some(e => e.type === 'command' && e.host === 'R1' && e.changeSeq === c.eng.s.changeSeq && routeRead(e));
      },
      learned: ['PC-B still knows R1’s MAC address, so its request can cross R1 and reach SRV. The reply gets as far as R1 and stops. Look at the exchange and find the last device that received it.',
        'A desk that must first ask for that MAC address can fail sooner. A Cisco router ignores ARP requests from a sender outside its own subnet.'],
      check: question('Which address is missing from R1’s connected routes?', 'SRV at .94', 'PC-B at .62',
        'The server route .64/27 still covers .94. The new desk route .0/27 ends at .31.',1,'subnet-edge'),
    },
    {
      id: 'restore', kind: 'task', support: 'guided', title: 'Restore the full floor', proof: subnetProof,
      body: ['Put the /26 back on Gi0/0. Make sure the high desk recovers and the low one still works.'],
      goal: verify(elm), commands: [...apply(elm,['lan']), ...tests(elm)], done: signed,
      learned: ['The wider route brought back replies to .62. The first address and last host in each block are useful test points after any mask change.'],
    },
    {
      id: 'practice', kind: 'task', support: 'supported', title: 'A smaller office', fresh: fresh('N1','new'), focus: 'R1',
      ticket: brief(town), allocation: 2, proof: subnetProof,
      body: ['Complete the address sheet without the live calculator. Install both addresses and masks on R1. Gi0/0 faces desks and Gi0/1 faces servers.'],
      goal: verify(town), done: signed, struggle: 'subnet-count',
      hints: ladder('Add the gateway and two reserved addresses to each floor’s count. Round up to a power of two. The first floor begins at .64.',
        'The desk block needs 32 addresses. The server block needs 16. Count the network itself as the first slot.',
        'Desks use ' + allocation(town,'lan') + '. Servers use ' + allocation(town,'far') + '. ' + fix(town,['lan','far'])),
      learned: ['The first 64 addresses were already in use. Both blocks fit after them, and the two highest host addresses are in service.'],
    },
    makeTransfer('N2','desk-mask'),
  ],
  summary: ['Size IPv4 subnets for endpoints plus a gateway. Reserve network and broadcast addresses.',
    'Place unequal blocks on their proper boundaries, record them and configure their gateways.',
    'Check the connected routes and test a low and high address to catch a partial outage.'],
};
