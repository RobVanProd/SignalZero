// How exam questions are worded: the words that decide what is wanted, and the general language around the technical
// terms. The terms of each objective stand in its chapter (`terms`) and at the end of its page. Texts are our own.
export const ASKS = [
  { id: 'decides', title: 'The word that decides', note: 'It is in the last sentence, often in capitals. Read that sentence twice.', rows: [
    ['FIRST', 'the step before all others; the other options may be right, but later'],
    ['NEXT', 'the step after what has already been done in the story'],
    ['BEST', 'more than one option would work, but only one fits every fact of the story'],
    ['MOST likely', 'several causes are possible, but one explains all the symptoms'],
    ['LEAST, MINIMUM', 'the smallest that still meets every requirement'],
    ['NOT, EXCEPT', 'three options are true, and the question asks for the false one'],
    ['(Choose two.)', 'mark exactly two options'],
  ] },
  { id: 'limits', title: 'What the answer has to satisfy', rows: [
    ['meet the requirements', 'satisfy every condition in the story, not only the main one'],
    ['cost-effective', 'the cheapest that still meets every requirement'],
    ['with the least administrative effort', 'the least work for those who run it, now and later'],
    ['with minimal downtime', 'users are without the service for as short a time as possible'],
    ['scalable', 'it can grow without being rebuilt'],
    ['existing infrastructure', 'the cables and devices that are already there and stay in use'],
    ['securely', 'encrypted in transit, and open only to those who have permission'],
    ['compliance, compliant', 'following a law, a standard or a company policy'],
  ] },
  { id: 'people', title: 'Who and where', rows: [
    ['network administrator, network engineer, network technician', 'the person in the story who has to act; the job title does not matter'],
    ['help desk', 'the people users call first'],
    ['end user', 'someone who uses a system but does not manage it'],
    ['stakeholder', 'anyone who is affected by a decision or has a say in it'],
    ['organization, enterprise', 'the company in the story; an enterprise is a large one'],
    ['corporate', 'belonging to the company, as in corporate network'],
    ['headquarters, branch office', 'the main office; a smaller one somewhere else'],
    ['remote site', 'any location away from the main one'],
    ['on-premises', 'in the company\'s own building, not in the cloud'],
    ['vendor', 'the company that makes or sells a product'],
    ['third party', 'another company, not part of your own'],
    ['service provider, ISP', 'the company that sells the connection to the internet'],
    ['workstation, endpoint', 'a computer that someone works at; any device at the edge of a network, including phones and printers'],
    ['host, node', 'a device with an IP address; any device on a network, including routers and switches'],
  ] },
  { id: 'trouble', title: 'What is wrong', rows: [
    ['connectivity', 'being able to reach something over the network'],
    ['intermittent', 'it comes and goes'],
    ['unresponsive, unreachable', 'it does not answer; no packet gets there'],
    ['degraded performance', 'slower than it should be, but not down'],
    ['outage', 'a time when a service or a line does not work at all'],
    ['is unable to, fails to', 'cannot'],
    ['misconfigured, misconfiguration', 'someone set it up wrong'],
    ['faulty, defective', 'broken'],
    ['incorrect, invalid', 'wrong; not accepted at all'],
    ['excessive', 'far too much or far too many'],
    ['unauthorized', 'without permission'],
    ['malicious', 'meant to do harm'],
    ['compromised', 'an attacker controls it or, if it is a password, knows it'],
    ['legacy', 'old, but still in use'],
  ] },
  { id: 'actions', title: 'What someone does', rows: [
    ['configure', 'change the settings of a device or a service'],
    ['implement, deploy', 'put into service, often on many devices at once'],
    ['provision', 'prepare a device, a line or an account so that it can be used'],
    ['troubleshoot', 'look for the cause of a problem and fix it'],
    ['identify, determine', 'find out'],
    ['verify, validate', 'check that it works; check that it does what was asked for'],
    ['isolate', 'narrow a problem down to one place, or cut a device off from the others'],
    ['mitigate', 'make an attack or a failure less likely or less harmful'],
    ['remediate', 'repair, or fix a weakness'],
    ['restrict', 'allow only some people or devices'],
    ['ensure', 'make sure'],
    ['enforce', 'make everyone follow a rule, by technical means'],
    ['segment', 'divide a network into parts that are kept apart'],
    ['allocate, assign', 'set aside for someone; give to someone'],
    ['obtain', 'get, as in obtain an IP address'],
    ['escalate', 'hand a problem to someone who knows more or is allowed to do more'],
    ['decommission', 'take out of service for good'],
    ['roll back', 'return to the version before the change'],
  ] },
];

const say = m => `${m[0].toUpperCase()}${m.slice(1)}`;
/** A word that stands in more meanings than this ("network", "device") tells nothing about the one asked for. */
const COMMON = 12;
const root = w => w.toLowerCase().replace(/(ies|y)$/, '').replace(/(ing|ed|es|s|e|ion|ions)$/, '');
/**
 * The general words and the `terms` of all pages as one deck. `gap`: some meanings show the word in use ("get, as in
 * obtain an IP address"). That would give the answer away, so there the word is left out, and only the meaning is asked for.
 */
export function termsOf(asks, contents) {
  const deck = [...asks.map(g => [g.id, null, g.rows]), ...contents.map(c => [c.id, c.id, c.terms || []])].flatMap(([g, page, rows]) => rows.map(([t, m]) => ({ id: `term/${t}`, g, page, t, m })));
  const often = new Map();
  for (const w of deck) for (const r of new Set(w.m.split(/[^\w-]+/).map(root))) often.set(r, (often.get(r) || 0) + 1);
  for (const w of deck) {
    const own = new Set(w.t.split(/[^\w-]+/).filter(x => x.length > 3).map(root).filter(r => (often.get(r) || 0) <= COMMON));
    const gap = w.m.replace(/[\w-]+/g, x => (own.has(root(x)) ? '…' : x)).replace(/…( …)+/g, '…');
    if (gap !== w.m) w.gap = gap;
  }
  return deck;
}
/** A question about one of these words, from one of two sides. The wrong answers come from the same group first. */
export function askTerm(w, all, rng) {
  const toWord = !!w.gap || rng.chance(0.5);
  const others = rng.shuffle(all.filter(x => x.id !== w.id && (toWord || !x.gap)));
  const pick = [...others.filter(x => x.g === w.g), ...others.filter(x => x.g !== w.g)].slice(0, 3);
  const why = `**${say(w.t)}**: ${w.m}.`;
  if (toWord) return { q: `Which words would an exam question use for this? "${say(w.gap || w.m)}."`, a: w.t, x: pick.map(p => [p.t, `${say(p.m)}.`]), why };
  return { q: `An exam question says "**${w.t}**". What does that mean?`, a: say(w.m), x: pick.map(p => [say(p.m), `That is "${p.t}".`]), why };
}
