// Compare two local "Download round CSV" exports. A summary cannot establish
// who played, the exact delay or whether the player worked without help.
import { readFileSync } from 'node:fs';
import { isMain } from './lib/main.mjs';
import { reviewTicket } from '../src/field/review-tickets.js';
import { SITE_COUNT } from '../src/field/run.js';

const header = ['Round','Repeats','At least 24 hours later','Domain','Objective','Field instrument','Site',
  'Forecasts correct of 2','Unsure','Filed plan','All requirements met'];
const yesNo = value => value === 'Yes' || value === 'No';
const number = value => /^[1-9]\d*$/.test(value) && Number.isSafeInteger(+value);
const requireThat = (ok, why) => { if (!ok) throw new Error(why); };

// Accept the game's exact quoted columns. There are no free text fields,
// embedded commas or newlines in these exports. Never echo file contents.
export function parseRound(text) {
  const lines = text.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/);
  requireThat(lines.length===6 && lines.shift()==='"'+header.join('","')+'"',
    'Expected a Change review download with five tickets. Use the original exported CSV.');
  let meta;
  const tickets = [];
  for (const line of lines) {
    requireThat(/^"[^,"\r\n]*"(,"[^,"\r\n]*"){10}$/.test(line), 'Malformed CSV row.');
    const [id, repeat, later, domain, topic, field, site, right, unsure, plan, met] = line.slice(1,-1).split('","');
    requireThat(number(id) && (repeat ? number(repeat) && +repeat===+id-1 && (!later || yesNo(later)) : !later),
      'Invalid round number or repeat marker.');
    meta ||= { id, repeat, later };
    requireThat(id===meta.id && repeat===meta.repeat && later===meta.later, 'The five rows must belong to the same round.');
    const spec = reviewTicket(field);
    requireThat(spec && spec.topic===topic && topic[0]===domain && number(site) && +site<SITE_COUNT, 'Unknown ticket, objective or site.');
    requireThat(!tickets.some(t=>t.domain===domain), 'Expected exactly one ticket per domain.');
    requireThat(/^[012]$/.test(right) && /^[012]$/.test(unsure) && +right + +unsure<=2, 'Invalid forecast counts.');
    requireThat(plan==='Returned' ? !met : ['Approved','Amended'].includes(plan) && yesNo(met), 'Invalid release decision.');
    tickets.push({ domain, topic, field, site, right:+right, unsure:+unsure, plan, met });
  }
  return { ...meta, tickets:tickets.sort((a,b)=>a.domain-b.domain) };
}

function totals({tickets, id}) {
  const sum = get => tickets.reduce((total,t)=>total+get(t),0);
  return 'Round '+id+'   '+sum(t=>t.right)+'/10 correct forecasts   '+sum(t=>t.unsure)+' unsure   '+
    sum(t=>t.met==='Yes')+'/5 working plans   '+sum(t=>t.plan==='Returned')+' returned';
}

export function compareRounds(first, next) {
  const a=parseRound(first), b=parseRound(next);
  requireThat(b.repeat===a.id && yesNo(b.later), 'The second file must be a repeat of the first. Choose Same skills, new sites.');
  const result=t=>t.plan==='Returned'?'Returned':t.met==='Yes'?'Ready':'Needs work';
  const rows=a.tickets.map((t,i)=>{
    const u=b.tickets[i];
    requireThat(t.field===u.field && t.site!==u.site, 'A repeat must use the same five instruments on different sites.');
    return [t.topic,t.field,t.site+' → '+u.site,t.right+' → '+u.right,t.unsure+' → '+u.unsure,result(t)+' → '+result(u)].join('   ');
  });
  return [
    b.later==='Yes'?'Delayed repeat · at least 24 hours':'Early repeat · less than 24 hours',
    totals(a),totals(b),'',
    'Objective / Job / Site / Correct of 2 / Unsure / Release',
    ...rows,'',
    'Check the participant code and elapsed time separately. These five tasks cannot predict an exam score.'
  ].join('\n');
}

if (isMain(import.meta)) {
  try {
    const files=process.argv.slice(2);
    requireThat(files.length===2,'Usage: node scripts/review-report.mjs first.csv repeat.csv');
    console.log(compareRounds(...files.map(path=>readFileSync(path,'utf8'))));
  } catch (e) {
    console.error(e.code?'Could not read the two CSV files.':e.message);
    process.exitCode=1;
  }
}
