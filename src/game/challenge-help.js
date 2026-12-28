// The duty engineer isolates a fault on a copy of the original incident.
// Build the reference changes from the actions used to prove solvability.
// Generated commands are never sent to the player's sessions.
import { Engine } from '../engine/engine.js';
import { ALL_FAULTS } from '../content/challenges.js';
import { dutyAdvice } from '../content/duty-faults.js';
import { ticketReading } from '../content/shift-readings.js';
import { readingQuestion } from '../content/shift-questions.js';
import { REVIEWS } from '../content/challenge-review.js';

const edits = {
  'server-mask': ['CLINIC-APP','/etc/netplan/01-netcfg.yaml'],
  'server-gateway': ['CLINIC-APP','/etc/netplan/01-netcfg.yaml'],
  'dns-stale': ['CORE-SRV','/etc/bind/db.ops.example'],
  'dhcp-bad-router': ['CORE-SRV','/etc/dhcp/dhcpd.conf'],
};
const readFile = (eng,[id,name]) => eng.s.devices[id].files[name].split('\n');
const repair = (eng,f) => ALL_FAULTS.find(x=>x.id===f.id).fix(eng,f.ctx);

export function walkthrough(run, index) {
  const {faults} = run.ch;
  const f = faults[index];
  const fresh = () => {
    const eng = new Engine(JSON.parse(run.arrival));
    eng.ensure();
    return eng;
  };
  const broken = fresh();
  faults.forEach((other,i)=>{ if (index!==i) repair(broken,other); });
  if (faults.length>1) broken.advance(3);
  const {prompt,instrument,text:before} = ticketReading(broken,f);
  const question=readingQuestion(broken,f,run.ch.seed);
  // Use the same order as the ticket generator. A stopped service may
  // otherwise conceal a configuration change or be restarted incidentally.
  const fixed = fresh();
  const instructions = [];
  for (const trouble of faults) {
    if (trouble!==f) { repair(fixed,trouble); continue; }
    const start = fixed.s.eventSeq;
    const file = edits[f.id], original = file && readFile(fixed,file);
    repair(fixed,f);
    if (file) {
      const lines = readFile(fixed,file);
      const changes = lines.flatMap((line,i) => original[i]===line ? [] :
        ['− '+original[i],'+ '+line]);
      instructions.push({ host:file[0],edit:true, lines:['nano '+file[1],...changes] });
    }
    for (const e of fixed.s.events) {
      if (e.seq<=start || e.type!=='command' || e.secret || e.unsimulated || e.unknown) continue;
      if (instructions.at(-1)?.host!==e.host || instructions.at(-1).edit)
        instructions.push({host:e.host,lines:[]});
      instructions.at(-1).lines.push(e.line);
    }
  }
  fixed.advance(3);
  const {text:after,apply} = ticketReading(fixed,f);
  const [job,reason] = REVIEWS[f.id];
  return {title:f.title,job,reason,prompt,instrument,before,after,question,instructions,
    adjustment:apply || dutyAdvice(f.id), verify:run.checks.map(t=>t.label)};
}
