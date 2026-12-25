// Practicals for objective 1.5.
import { PLUGS, TRAY } from '../figures/f15.js';

// ------------------------------------------------------------------ link-parts: from the survey to the order
// The three lists as the store keeps them, cheapest first. What each part can do is not on the list: that is the skill.
const CABLES = ['phone cable', 'coax RG-6', 'Cat 5e', 'Cat 6', 'Cat 6a', 'Cat 6a, shielded', 'DAC, 3 m', 'multimode fiber, OM3', 'single-mode fiber, OS2'];
const MODULES = ['no module', 'fixed to the cable', '1000BASE-SX (SFP)', '1000BASE-LX (SFP)', '10GBASE-SR (SFP+)', '10GBASE-LR (SFP+)', '16G Fibre Channel (SFP+)', '40GBASE-SR4 (QSFP+)', '100GBASE-SR4 (QSFP28)'];
const ENDS = ['fixed to the cable', 'RJ45', 'RJ11', 'F-type', 'BNC', 'LC', 'SC', 'MPO'];

const SITES = [
  { name: 'The hospital', main: 'Main building', far: ['Laundry', 'Laboratory', 'Staff housing'], desk: ['Admissions desk', 'Pharmacy desk'], cam: 'Garage camera', noise: 'the elevator motors' },
  { name: 'The tram depot', main: 'Depot office', far: ['Substation', 'Wash hall', 'Signal box'], desk: ['Dispatch desk', 'Ticket office'], cam: 'Workshop camera', noise: 'the welding machines' },
  { name: 'The harbor', main: 'Harbor office', far: ['Crane hall', 'Customs house', 'Lighthouse'], desk: ['Customs desk', 'Berth office'], cam: 'Quay camera', noise: 'the crane motors' },
  { name: 'The waterworks', main: 'Control building', far: ['Pump house', 'Reservoir', 'Filter hall'], desk: ['Shift desk', 'Lab desk'], cam: 'Pump camera', noise: 'the pump motors' },
  { name: 'The city library', main: 'Main library', far: ['City archive', 'Book store', 'East branch'], desk: ['Loan desk', 'Reading room'], cam: 'Dock camera', noise: 'the conveyor motors' },
];
const DUCTED = 'above the ceiling; the air has its own duct';
const AIR = 'through the return air space above the ceiling';
const km = m => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);
const end = (dev, name, port) => ({ dev, name, port });
const closet = (r, port) => end('switch', `Closet, floor ${r.int(1, 4)}`, port);
const twisted = { mod: 'Both ends have a copper port. The connector goes straight in.', plug: 'Four twisted pairs end in RJ45.' };
const glass = { plug: 'SFP and SFP+ modules for fiber take a pair of LC connectors.' };
const flat = { plug: 'SR4 means four lanes, so eight fibers. They come together in one MPO connector.' };

/** Every kind of link: what the survey says about it, what to order, and why. `air`: may run where air returns. */
const LINKS = {
  desk: (r, s) => { const m = r.int(12, 19) * 5; return { a: closet(r, 'copper'), b: end('pc', r.pick(s.desk), 'copper'), m, speed: '1 Gbps', where: r.pick(['behind the wall panels', DUCTED]), air: true, want: ['Cat 5e', 'no module', 'RJ45'], why: { cable: `Cat 5e carries 1 Gbps up to 100 m. Here it is ${m} m, so nothing better is needed.`, ...twisted } }; },
  apfar: r => { const m = r.int(13, 19) * 5; return { a: closet(r, 'copper, PoE'), b: end('ap', 'Access point', 'copper, PoE'), m, speed: '10 Gbps', where: r.pick(['in an open cable tray', DUCTED]), air: true, want: ['Cat 6a', 'no module', 'RJ45'], why: { cable: `10 Gbps over ${m} m: Cat 6 is limited to 55 m, Cat 6a reaches 100 m. The access point also gets its power over the cable, which rules out fiber.`, ...twisted } }; },
  apnear: r => { const m = r.int(3, 7) * 5; return { a: closet(r, 'copper, PoE'), b: end('ap', 'Access point', 'copper, PoE'), m, speed: '10 Gbps', where: r.pick(['in an open cable tray', DUCTED]), air: true, want: ['Cat 6', 'no module', 'RJ45'], why: { cable: `Up to 55 m Cat 6 carries 10 Gbps, and this is ${m} m. Cat 6a works too, but it comes later on the list.`, ...twisted } }; },
  noisy: (r, s) => { const m = r.int(7, 16) * 5; return { a: closet(r, 'copper, PoE'), b: end('camera', s.cam, 'copper, PoE'), m, speed: '1 Gbps', where: `right past ${s.noise}`, want: ['Cat 6a, shielded', 'no module', 'RJ45'], why: { cable: `Motors and welding machines cause interference in copper. Fiber would be immune, but the camera gets its power over the cable. So: copper with shielding.`, ...twisted } }; },
  street10: (r, s) => { const m = r.int(6, 90) * 100; return { a: end('switch', s.main, 'SFP+ slot'), b: end('switch', r.pick(s.far), 'SFP+ slot'), m, speed: '10 Gbps', where: 'in a duct under the street', want: ['single-mode fiber, OS2', '10GBASE-LR (SFP+)', 'LC'], why: { cable: `At 10 Gbps multimode ends at 300 to 400 m. Over ${km(m)} it has to be single-mode.`, mod: '10 Gbps over single-mode is LR, up to 10 km. SR sends light for multimode.', ...glass } }; },
  street1: (r, s) => { const m = r.int(7, 45) * 100; return { a: end('switch', s.main, 'SFP slot'), b: end('switch', r.pick(s.far), 'SFP slot'), m, speed: '1 Gbps', where: 'in a duct under the street', want: ['single-mode fiber, OS2', '1000BASE-LX (SFP)', 'LC'], why: { cable: `At 1 Gbps multimode ends at 550 m. Over ${km(m)} it has to be single-mode.`, mod: 'The slots are SFP, so 1 Gbps. Over single-mode that is LX, up to 5 km.', ...glass } }; },
  shaft10: r => { const m = r.int(13, 28) * 10; return { a: end('switch', 'Main room', 'SFP+ slot'), b: closet(r, 'SFP+ slot'), m, speed: '10 Gbps', where: r.pick(['up the shaft, then along the corridor', DUCTED]), air: true, want: ['multimode fiber, OM3', '10GBASE-SR (SFP+)', 'LC'], why: { cable: `${m} m is too far for copper and easy for multimode, which carries 10 Gbps up to 300 m on OM3. Single-mode works too, but it comes later on the list.`, mod: '10 Gbps over multimode is SR.', ...glass } }; },
  shaft1: r => { const m = r.int(13, 48) * 10; return { a: end('switch', 'Main room', 'SFP slot'), b: closet(r, 'SFP slot'), m, speed: '1 Gbps', where: r.pick(['up the shaft, then along the corridor', DUCTED]), air: true, want: ['multimode fiber, OM3', '1000BASE-SX (SFP)', 'LC'], why: { cable: `${m} m is too far for copper. At 1 Gbps multimode reaches 550 m.`, mod: 'The slots are SFP, so 1 Gbps. Over multimode that is SX.', ...glass } }; },
  rack: r => ({ a: end('switch', 'Rack switch', 'SFP+ slot'), b: end('server', 'Server', 'SFP+ slot'), m: r.int(1, 3), speed: '10 Gbps', where: 'inside one rack', want: ['DAC, 3 m', 'fixed to the cable', 'fixed to the cable'], why: { cable: 'A few meters between two SFP+ slots: a direct attach cable, the first part on the list that fits these slots.', mod: 'A DAC already has a module at each end.', plug: 'The ends of a DAC go into the slots. There is no other connector.' } }),
  storage: r => { const m = r.int(3, 12) * 5; return { a: end('server', 'Database', 'FC, SFP+ slot'), b: end('storage', 'Storage switch', 'FC, SFP+ slot'), m, speed: '16 Gbps Fibre Channel', where: 'in the server room, from row to row', air: true, want: ['multimode fiber, OM3', '16G Fibre Channel (SFP+)', 'LC'], why: { cable: `${m} m is too far for the 3 m DAC. Multimode is the first fiber on the list, and enough.`, mod: 'Both devices use Fibre Channel. An Ethernet module would fit into the slot, but it is incompatible, and no link would come up.', ...glass } }; },
  quad40: r => { const m = r.int(4, 16) * 5; return { a: end('switch', 'Row A', 'QSFP+ slot'), b: end('switch', 'Row F', 'QSFP+ slot'), m, speed: '40 Gbps', where: 'in the server room, from row to row', air: true, want: ['multimode fiber, OM3', '40GBASE-SR4 (QSFP+)', 'MPO'], why: { cable: `${m} m is too far for the 3 m DAC. Multimode is the first fiber on the list, and SR4 reaches 100 m on it.`, mod: 'QSFP+ is 40 Gbps: four lanes of 10.', ...flat } }; },
  quad100: r => { const m = r.int(3, 12) * 5; return { a: end('switch', 'Row A', 'QSFP28 slot'), b: end('switch', 'Row D', 'QSFP28 slot'), m, speed: '100 Gbps', where: 'in the server room, from row to row', air: true, want: ['multimode fiber, OM3', '100GBASE-SR4 (QSFP28)', 'MPO'], why: { cable: `${m} m is too far for the 3 m DAC. Multimode is the first fiber on the list, and SR4 reaches 70 m on it.`, mod: 'QSFP28 is 100 Gbps: four lanes of 25.', ...flat } }; },
  modem: r => ({ a: end('building', 'Cable TV outlet', 'coax'), b: end('router', 'Cable modem', 'coax'), m: r.int(4, 18), speed: 'internet access', where: 'along the wall of the office', air: true, want: ['coax RG-6', 'no module', 'F-type'], why: { cable: 'The cable TV company delivers over coax.', mod: 'Outlet and modem both have a coax jack. The connector goes straight on.', plug: 'TV and cable modem: the coax connector that is screwed on.' } }),
  dsl: r => ({ a: end('phone', 'Phone jack', 'phone line'), b: end('router', 'DSL modem', 'phone line'), m: r.int(3, 12), speed: 'internet access', where: 'along the wall of the office', air: true, want: ['phone cable', 'no module', 'RJ11'], why: { cable: 'DSL comes over the phone line, so phone cable is right, and the cheapest.', mod: 'The wall and the modem both have a phone jack. The connector goes straight in.', plug: 'Phone wire ends in RJ11, the narrow relative of RJ45.' } }),
  analog: r => ({ a: end('camera', 'Old camera', 'coax'), b: end('server', 'Video recorder', 'coax'), m: r.int(4, 16) * 5, speed: 'analog video', where: 'in a conduit along the outer wall', air: true, want: ['coax RG-6', 'no module', 'BNC'], why: { cable: 'An analog camera sends its picture over coax.', mod: 'Camera and recorder both have a coax jack. The connector goes straight on.', plug: 'Video coax locks with a quarter turn: BNC. F-type is for television and cable modems.' } }),
};
const GROUPS = [['desk', 'apfar', 'apnear', 'noisy'], ['street10', 'street1', 'shaft10', 'shaft1'], ['rack', 'storage', 'quad40', 'quad100'], ['modem', 'dsl', 'analog']];
const PART = ['cable', 'mod', 'plug'];

// ------------------------------------------------------------------ connector-tray: what is this, and what is it for?
const JOBS = { // where the connector goes; none of these says "fiber" or "copper", because the form asks for that
  sc: ['a provider\'s wall box with square ports', 'an old single-mode panel with square ports'], lc: ['an SFP+ module with two small ports', 'a 1000BASE-SX module'], st: ['an old multimode panel with round ports'],
  mpo: ['a 40GBASE-SR4 module', 'a 100GBASE-SR4 module'], rj45: ['an access point that is powered by the switch', 'a desk PC at 1 Gbps', 'the console port of a router'], rj11: ['a DSL modem, on the phone line side', 'an analog fax machine'],
  f: ['a cable modem, on the cable TV side', 'a television set'], bnc: ['an analog video camera', 'an oscilloscope in the workshop'],
};
const HOW = { sc: 'square, with a wide body and one white tip', lc: 'small, with a latch, here two side by side', st: 'round, with a slot for the quarter turn and a long white tip', mpo: 'flat, with a row of fibers between two pins', rj45: 'eight contacts in a row', rj11: 'four contacts in a narrower plug', f: 'a six-sided nut, and the bare wire of the cable as the pin', bnc: 'a wide collar with a curved slot, on coax' };
const letter = i => 'ABCDEF'[i];

export default [
  {
    id: 'link-parts', title: 'Order parts for four links', on: ['speed', 'eth', 'fiber', 'dac', 'coax', 'plenum', 'xproto', 'sfp', 'qsfp', 'lc', 'mpo', 'rj45'], minutes: 9, exam: true,
    make(rng) {
      const site = rng.pick(SITES);
      const links = rng.shuffle(GROUPS.map(g => LINKS[rng.pick(g)](rng, site)));
      const plenum = rng.pick(links.map((l, i) => i).filter(i => links[i].air));
      return { site: site.name, plenum, links: links.map((l, i) => ({ ...l, where: i === plenum ? AIR : l.where })) };
    },
    brief: d => [`${d.site} is getting new links. The survey shows four of them: how long they are, what they have to carry, what they pass along the way, and what the devices at both ends offer.`, 'Order the **cable**, **module** and **connector** for each link. The parts list runs from cheap to expensive. Where several parts would work, choose the first of them. Both ends get the same module and the same connector.'],
    shows: d => [
      { title: 'Survey', body: [{ fig: 'link-survey', args: { links: d.links.map(l => ({ a: l.a, b: l.b, len: km(l.m), speed: l.speed, where: l.where, zone: true })) } }] },
      { title: 'Parts list, cheapest first', body: [{ table: { cols: ['Cable', 'Module', 'Connector'], rows: CABLES.map((c, i) => [c, MODULES[i], ENDS[i] || '']), head: false } }] },
    ],
    form: d => [
      { grid: { cols: ['Link', 'Cable', 'Module', 'Connector'], rows: d.links.map((l, i) => [`${i + 1}: ${l.b.name}`, ...[CABLES, MODULES, ENDS].map((list, k) => ({ key: `${PART[k]}-${i + 1}`, pick: list }))]) } },
      { key: 'plenum', label: 'Which link needs a cable with a plenum-rated jacket?', pick: d.links.map((l, i) => `Link ${i + 1}`) },
    ],
    key: d => ({ ...Object.fromEntries(d.links.flatMap((l, i) => PART.map((p, k) => [`${p}-${i + 1}`, l.want[k]]))), plenum: `Link ${d.plenum + 1}` }),
    why: d => ({ ...Object.fromEntries(d.links.flatMap((l, i) => PART.map(p => [`${p}-${i + 1}`, l.why[p]]))), plenum: `Link ${d.plenum + 1} runs through the return air space. Smoke from an ordinary jacket would reach everyone.${d.links.some(l => l.where === DUCTED) ? ' Where the air has its own duct, the space above the ceiling is not a plenum.' : ''}` }),
  },
  {
    id: 'connector-tray', title: 'Six parts without labels', on: ['sc', 'lc', 'st', 'mpo', 'rj45', 'rj11', 'ftype', 'bnc'], minutes: 5, exam: true,
    make(rng) {
      const all = rng.shuffle(Object.keys(PLUGS));
      // both of the easily confused pairs stay in as often as possible: they are the point of the exercise
      const twins = rng.pick([['st', 'bnc'], ['f', 'bnc'], ['rj11', 'rj45'], ['sc', 'lc']]);
      const kinds = rng.shuffle([...twins, ...all.filter(k => !twins.includes(k)).slice(0, 4)]);
      const jobs = Object.fromEntries(all.map(k => [k, rng.pick(JOBS[k])]));
      return { kinds, jobs, menu: rng.shuffle(Object.values(jobs)) };
    },
    brief: () => ['Six connectors from a drawer of the old network office are on the tray, each drawn twice: with its cable, and from the front, as the jack sees it.', 'Identify each one. Then say which of them carry **light**, and where each one goes. Two of the places on the list are left over.'],
    form: d => [
      { fig: 'connector-tray', args: { kinds: d.kinds }, spots: d.kinds.map((k, i) => ({ key: `name-${letter(i)}`, label: `Part ${letter(i)}`, x: TRAY.at(i).x + 158, y: TRAY.at(i).y + 132, w: 200, pick: ['SC', 'LC', 'ST', 'MPO', 'RJ45', 'RJ11', 'F-type', 'BNC'] })) },
      { key: 'light', label: 'Which parts carry light?', many: d.kinds.map((k, i) => `Part ${letter(i)}`) },
      { grid: { cols: ['Part', 'Goes into'], rows: d.kinds.map((k, i) => [`Part ${letter(i)}`, { key: `job-${letter(i)}`, pick: d.menu }]) } },
    ],
    key: d => ({ ...Object.fromEntries(d.kinds.flatMap((k, i) => [[`name-${letter(i)}`, PLUGS[k].name], [`job-${letter(i)}`, d.jobs[k]]])), light: d.kinds.map((k, i) => (PLUGS[k].kind === 'fiber' ? `Part ${letter(i)}` : null)).filter(Boolean) }),
    why: d => ({
      ...Object.fromEntries(d.kinds.flatMap((k, i) => [[`name-${letter(i)}`, `${PLUGS[k].name}: ${HOW[k]}.`], [`job-${letter(i)}`, `${PLUGS[k].name} is for ${{ sc: 'fiber in wall boxes and older panels', lc: 'fiber in SFP and SFP+ modules', st: 'fiber in old installations: round, pushed on and turned', mpo: 'links with four lanes and eight fibers', rj45: 'everything on twisted pair, and for console ports', rj11: 'phone lines: DSL, fax, analog phones', f: 'television and cable internet on coax', bnc: 'video and test equipment on coax' }[k]}.`]])),
      light: 'A white tip or a row of dots is fiber. Contacts or a single metal pin are copper.',
    }),
  },
];
