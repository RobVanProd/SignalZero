// Practicals for objective 3.3
const HOUR = 60, DAY = 1440, WEEK = 7 * DAY;
const NEEDS = { // what a department says -> minutes; grouped by the slowest offer that is still good enough
  copy: { night: [['2 days', 2 * DAY], ['3 days', 3 * DAY]], hours: [['12 hours', 12 * HOUR], ['10 hours', 10 * HOUR]], minutes: [['30 minutes', 30], ['1 hour', HOUR], ['2 hours', 2 * HOUR]], live: [['nothing', 0]] },
  site: { cold: [['5 weeks', 5 * WEEK], ['6 weeks', 6 * WEEK], ['2 months', 60 * DAY]], warm: [['1 day', DAY], ['2 days', 2 * DAY], ['3 days', 3 * DAY]], hot: [['15 minutes', 15], ['30 minutes', 30], ['1 hour', HOUR], ['4 hours', 4 * HOUR]] },
};
const ORDER = { copy: ['night', 'hours', 'minutes', 'live'], site: ['cold', 'warm', 'hot'] };
// what each service can sensibly ask for
const SERVICES = [
  { n: 'Emergency calls', copy: ['minutes', 'live'], site: ['hot'] }, { n: 'Patient records', copy: ['minutes', 'live'], site: ['warm', 'hot'] }, { n: 'Land register', copy: ['minutes', 'live'], site: ['cold', 'warm'] },
  { n: 'Ticket shop', copy: ['minutes', 'live'], site: ['warm', 'hot'] }, { n: 'Tram timetable', copy: ['night', 'hours'], site: ['hot'] }, { n: 'Library catalog', copy: ['night', 'hours'], site: ['cold', 'warm'] },
  { n: 'City archive', copy: ['night'], site: ['cold'] }, { n: 'Water readings', copy: ['hours', 'minutes'], site: ['cold', 'warm'] }, { n: 'Building permits', copy: ['hours', 'minutes'], site: ['cold', 'warm'] }, { n: 'Museum shop', copy: ['night', 'hours'], site: ['warm'] },
];
const BOTH = ['Both servers must do useful work every day. Nobody here pays for a machine that stands idle.', 'At noon one server alone is too slow, so two have to share the work. If one fails, slow is still better than nothing.', 'We want the users spread over two servers. If one of them fails, the other goes on alone.'];
const ONE = ['The program must never run twice at the same time. If its server fails, the other one has to start it by itself.', 'The license allows one running copy. A second server may step in only when the first is gone.', 'The vendor supports only one working server at a time. The other one has to wait and watch.'];
const PAST = [[990, 10, 2], [990, 10, 5], [1990, 10, 5], [1950, 50, 5], [485, 15, 5], [2970, 30, 3], [796, 4, 2], [2976, 24, 6], [588, 12, 3], [768, 32, 4], [2490, 10, 5], [1470, 30, 6], [1592, 8, 4]]; // worked, repaired, failures
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const stamp = m => `${DAYS[Math.floor(m / DAY) % 7]} ${String(Math.floor((m % DAY) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const say = m => (m >= 2 * DAY ? `${Math.floor(m / DAY)} days${Math.round((m % DAY) / 60) ? ` and ${Math.round((m % DAY) / 60)} hours` : ''}` : m >= 2 * HOUR ? `${Math.round(m / 6) / 10} hours` : `${m} minutes`);
const low = s => s[0].toLowerCase() + s.slice(1);

export default [
  {
    id: 'dr-plan', title: 'A recovery plan for four services', on: ['rpo', 'rto', 'cold', 'warm', 'hot', 'aa', 'ap', 'mtbf', 'mttr'], minutes: 10, exam: true,
    make(rng) {
      const h = rng.pick([4, 6, 8]), q = rng.pick([10, 15, 20]), warm = rng.pick([8, 10, 12, 18]), hot = rng.pick([5, 10]), cold = rng.pick([2, 3, 4]);
      const offer = {
        copy: { night: { n: 'Every night', every: DAY, cost: 10 * rng.int(2, 4) }, hours: { n: `Every ${h} hours`, every: h * HOUR, cost: 10 * rng.int(8, 11) }, minutes: { n: `Every ${q} minutes`, every: q, cost: 10 * rng.int(15, 20) }, live: { n: 'Every change at once', every: 0, cost: 10 * rng.int(38, 52) } },
        site: { cold: { n: 'Cold site', after: cold * WEEK, say: `${cold} weeks`, cost: 10 * rng.int(4, 8) }, warm: { n: 'Warm site', after: warm * HOUR, say: `${warm} hours`, cost: 10 * rng.int(24, 34) }, hot: { n: 'Hot site', after: hot, say: `${hot} minutes`, cost: 10 * rng.int(105, 140) } },
      };
      let list; // four services that together need all three sites and at least three kinds of copies
      do { list = rng.some(SERVICES, 4).map(s => ({ n: s.n, copy: rng.pick(s.copy), site: rng.pick(s.site) })); } while (new Set(list.map(s => s.site)).size < 3 || new Set(list.map(s => s.copy)).size < 3);
      const now = WEEK + rng.int(3, 5) * DAY + rng.int(8, 11) * HOUR;
      const late = rng.int(0, 3);
      list.forEach((s, i) => {
        [s.lose, s.rpo] = rng.pick(NEEDS.copy[s.copy].filter(([, m]) => m === 0 || m > offer.copy[s.copy].every));
        [s.wait, s.rto] = rng.pick(NEEDS.site[s.site]);
        const live = s.copy === 'live', nights = k => Math.floor(now / DAY) * DAY - 2 * HOUR - k * DAY; // copies at 22:00
        // a nightly copy that is missing means a failed run; the others may run on time and still be too far apart
        const back = i === late ? s.rpo / DAY : rng.int(0, 1), some = i === late ? rng.int(13, 26) : rng.int(3, 8);
        if (live) [s.last, s.note] = i === late ? [now - 5 * rng.int(5, 40), 'link down'] : [now, 'in sync'];
        else if (s.copy === 'night') [s.last, s.note] = [nights(back), back ? `${back === 1 ? 'last run' : `last ${back} runs`} failed` : 'ok'];
        else [s.last, s.note] = [now - 5 * Math.max(1, Math.round((s.rpo * some) / 50)), rng.pick(['ok', 'last run failed'])];
      });
      const [pa, pb] = rng.some(list.filter(s => s.site !== 'cold').length > 1 ? list.filter(s => s.site !== 'cold') : list, 2);
      const kinds = rng.shuffle(['aa', 'ap']);
      const past = rng.pick(PAST), total = list.reduce((a, s) => a + offer.copy[s.copy].cost + offer.site[s.site].cost, 0);
      return { offer, list, now, late, spare: 5 * rng.int(1, 5), total, past, pastOf: rng.pick(list).n, pairs: [{ n: pa.n, k: kinds[0], t: rng.pick(kinds[0] === 'aa' ? BOTH : ONE) }, { n: pb.n, k: kinds[1], t: rng.pick(kinds[1] === 'aa' ? BOTH : ONE) }] };
    },
    brief: () => ['The council of Halden wants a disaster recovery plan for four services. The departments have said how much downtime and data loss they can tolerate, and a service provider has sent its prices.', 'For each service, choose **the cheapest backups and the cheapest site that meet its targets**. Then check the budget, decide how two pairs of servers share their work, and read this morning\'s report about the backups.'],
    shows: d => [
      { title: 'What the departments can tolerate', body: [{ table: { cols: ['Service', 'May lose', 'Must work again within'], rows: d.list.map(s => [s.n, s.lose === 'nothing' ? 'nothing' : `${s.lose} of work`, s.wait]) } }] },
      { title: 'The provider\'s offer, per service and month', body: [
        { table: { cols: ['Backups', 'Price'], rows: ORDER.copy.map(k => [d.offer.copy[k].n, String(d.offer.copy[k].cost)]) } },
        { table: { cols: ['Recovery site', 'Works after', 'Price'], rows: ORDER.site.map(k => [d.offer.site[k].n, d.offer.site[k].say, String(d.offer.site[k].cost)]) } }] },
      { title: 'Two departments get a second server', body: [{ ul: d.pairs.map(p => `**${p.n}**: "${p.t}"`) }] },
      { title: `Backups today, report of ${stamp(d.now)}`, body: [{ table: { cols: ['Service', 'Newest good backup', 'State'], rows: d.list.map(s => [s.n, stamp(s.last), s.note]) } }] },
      { title: `The old server: ${low(d.pastOf)}`, body: [{ term: `worked        ${d.past[0]} h\nfailures      ${d.past[2]}\nunder repair  ${d.past[1]} h in total` }] },
    ],
    form: d => [
      { grid: { cols: ['Service', 'Backups', 'Site'], rows: d.list.map((s, i) => [s.n, { key: `copy-${i}`, pick: ORDER.copy.map(k => d.offer.copy[k].n) }, { key: `site-${i}`, pick: ORDER.site.map(k => d.offer.site[k].n) }]) } },
      { key: 'left', label: `The council has budgeted ${d.total + d.spare} a month for all four services. How much of that does your plan leave unspent?`, type: 'number', hint: 'per month' },
      ...d.pairs.map((p, i) => ({ key: `pair-${i}`, label: `Two servers for the ${low(p.n)}: how do they share the work?`, pick: ['Active-active', 'Active-passive'] })),
      { key: 'late', label: 'If all four services failed at the time of the report, which one would lose more work than its limit allows?', pick: d.list.map(s => s.n) },
      { key: 'avail', label: `What was the availability of the old server (${low(d.pastOf)})?`, type: 'number', hint: 'percent' },
    ],
    key: d => ({
      ...Object.fromEntries(d.list.flatMap((s, i) => [[`copy-${i}`, d.offer.copy[s.copy].n], [`site-${i}`, d.offer.site[s.site].n]])),
      left: { test: x => Number(x.replace(/[^\d.-]/g, '')) === d.spare && /\d/.test(x), show: String(d.spare) },
      ...Object.fromEntries(d.pairs.map((p, i) => [`pair-${i}`, p.k === 'aa' ? 'Active-active' : 'Active-passive'])),
      late: d.list[d.late].n,
      avail: { test: x => Math.abs(parseFloat(x.replace(',', '.')) - (100 * d.past[0]) / (d.past[0] + d.past[1])) < 0.051, show: `${Math.round((10000 * d.past[0]) / (d.past[0] + d.past[1])) / 100}` },
    }),
    why: d => {
      const before = (kind, k) => ORDER[kind][ORDER[kind].indexOf(k) - 1];
      const c = d.offer.copy, t = d.offer.site, L = d.list[d.late], [up, rep, n] = d.past;
      return {
        ...Object.fromEntries(d.list.flatMap((s, i) => {
          const pc = before('copy', s.copy), ps = before('site', s.site);
          return [[`copy-${i}`, `${s.lose === 'nothing' ? 'Nothing may be lost, so there must be no gap between two backups.' : `The RPO is ${s.lose}, so the backups must not be further apart than that.`} ${pc ? `The next cheaper offer, "${low(c[pc].n)}", can lose up to ${say(c[pc].every)}.` : 'The cheapest offer is good enough.'}`],
            [`site-${i}`, `The RTO is ${s.wait}. The ${low(t[s.site].n)} works after ${t[s.site].say}. ${ps ? `The ${low(t[ps].n)} is cheaper but needs ${t[ps].say}.` : 'Nothing faster is needed.'}`]];
        })),
        left: `${d.list.map(s => `${c[s.copy].cost} + ${t[s.site].cost}`).join(', ')}: together ${d.total}. ${d.total + d.spare} minus ${d.total} leaves ${d.spare}. A more expensive choice than necessary does not fit.`,
        ...Object.fromEntries(d.pairs.map((p, i) => [`pair-${i}`, p.k === 'aa' ? 'Both work at the same time, and each can go on alone. That is active-active.' : 'Only one may work. The other watches it and takes over. That is active-passive.'])),
        late: `The newest good backup of the ${low(L.n)} is ${say(d.now - L.last)} old, and ${L.lose === 'nothing' ? 'nothing' : `no more than ${L.lose}`} may be lost. A failed run alone is no problem as long as the backup before it is recent enough.`,
        avail: `It worked ${up} of ${up + rep} hours. Or by way of the averages: MTBF ${up / n} hours, MTTR ${rep / n} hours, and ${up / n} / (${up / n} + ${rep / n}).`,
      };
    },
  },
];
