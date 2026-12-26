// Regenerate the printed work orders and the per-topic crosswalk from the
// same registry the day desk reads. Run with node scripts/field-guide.mjs.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { CALLS } from '../src/field/calls.js';
import { CHAPTERS, FIELD_MISSIONS } from '../src/field/index.js';
import { ROUTE } from '../src/field/route.js';
import { POINTS, SYLLABUS, objective } from '../src/exam/syllabus.js';
import { bank } from '../src/exam/index.js';
import { LESSONS } from '../src/content/lessons.js';
import { primaryFaults } from '../src/content/challenges.js';
import { MISSIONS } from '../src/content/missions.js';

const trials = new Set(FIELD_MISSIONS.flatMap(m => m.applied));
const source = new URL('../docs/', import.meta.url);
const cell = value => '"' + String(value).replaceAll('"', '""') + '"';
const practicals = bank.practicals();
const forObjective = (items,id) => items.filter(it => it.objectives.includes(id));
const ids = items => items.map(it => it.id).join(' ');

export function crosswalk() {
  const rows = [['N10-009 objective', 'Objective title', 'Course ID', 'Course study point', 'Scope', 'Used in a decision or reading',
    'Field jobs using this point', 'Field jobs giving background', 'Dispatch calls using these field instruments',
    'Course practicals linked to this point', 'Console lessons for the broad objective',
    'Night incidents for the broad objective', 'Randomized fault types for the broad objective']];
  for (const p of POINTS.values()) {
    const jobs = FIELD_MISSIONS.filter(m => m.on.includes(p.id));
    const direct = jobs.filter(m => m.applied.includes(p.id));
    const background = jobs.filter(m => !m.applied.includes(p.id));
    const calls = CALLS.filter(c => c.stations.some(s => direct.some(m => m.id === s.field)));
    const linked = practicals.filter(job=>job.on.includes(p.id));
    rows.push([p.objective, objective(p.objective).title, p.id, p.text, p.extra ? 'Supplement' : 'Course',
      direct.length ? 'Yes' : 'Background only', ids(direct), ids(background), ids(calls), ids(linked),
      ids(forObjective(LESSONS,p.objective)), ids(forObjective(MISSIONS,p.objective)), ids(primaryFaults(p.objective))]);
  }
  return rows.map(row => row.map(cell).join(',')).join('\n') + '\n';
}

export function fieldGuide() {
  const lines = [], line = text => lines.push(text);
  line('# Field missions\n');
  line('Open **Field missions** from the title screen or a paused shift. The field desk also runs without the 3D room. Add `?field` to the game URL for the board or `?field=F18` for the roaming walk test. Progress stays in this browser. Returning to the room restores the paused shift.\n');
  line('The **Network+ practice plan** (`?field=plan`) connects each of the 25 objectives to exercises, night incidents and course pages. Try `?field=plan-2.3` for wireless. An open job or due recheck takes priority. A missed question can suggest a related instrument. Expand the lists of decisions and background topics to go straight to the relevant jobs.\n');
  line('1. **Start with working equipment.** Open **How to read this** for definitions. Predict the result of two changes or choose **Show me**. In F01–F10 open **Follow the signal** to see where a path stops. From F11 on, **Walk the checks** explains the readings and shows the math behind decisions. Choose **First stop** to jump to a failure. Compare the readings with the original. Experiment freely and restore the example.');
  line('2. **Take a guided job.** Read its site plan. Inspect the failed service and follow the coach to a setting. Try a draft on a copy, then deploy. Some settings need to change together to keep a service running. If a reading gets worse, roll back. Then verify from the user side.');
  line('3. **Try a new site alone.** Settings that worked on the last order will fail at the new site. Requesting coaching makes the current attempt guided. The receipt shows the changes, their consequences and a related course practical.');
  line('4. **Repeat later.** Return at least 24 hours after your first solo repair. Start a fresh solo assignment on different equipment where that first plan will fail. Recheck credit is recorded per mission.\n');
  line('Try the read-only **test kit** in F91–F95. Select a tool or type a line from its command list. The output comes from the current simulated site. Compare the original observations with the live results. Reading a record changes no device and gives no credit.\n');
  line('After sign-off, **Undo one change on a copy** invites you to predict which tests would fail. **Try three questions** draws from the regular Network+ practice bank. These checks have no effect on your repair record. Exit the course to return to the receipt.\n');
  line('## Training route\n');
  line('Open **Training route** from the board. A direct link such as `?field=route-3` selects a stage. Follow the recommended step to alternate between new skills, solo repairs and calls that require three instruments. The next step comes from your saved orders, so you can move between the route and the subject chapters. Every step is available immediately.\n');
  line('Open **Night shift practice** here to try an incident on a separate copy of the district. Finishing or leaving returns you to the route. Your ongoing campaign keeps its own save. A direct link or a browser without WebGL opens the network desk. Enter from the 3D title screen to practice in the room.\n');
  line('| Stage | What to practice | Suggested order |\n|---|---|---|');
  for (const s of ROUTE) line('| ' + (s.index + 1) + ' · ' + s.name + ' | ' + s.goal + ' | ' + s.steps.map(t => t.id).join(' → ') + ' |');
  line('\n## Starting points by objective\n');
  line('Open **Training route** and pick the console lesson. Then try a field order with a working example. Find the practical in **Network+ practice plan**. In **Night Shift challenge**, use **Practice focus** to practice that heading on a changed network. The last column counts possible primary fault types. These are starting points within an objective. A single repair cannot assess an entire heading.\n');
  line('The [spreadsheet](FIELD_CROSSWALK.csv) lists field decisions and course practicals by study point. Its last three columns apply to the wider heading. The randomized fault names can give away a diagnosis.\n');
  line('| Objective | First console lesson | Field orders | Course practicals | Night fault types |\n|---|---|---|---|---|');
  for (const {id,title} of SYLLABUS) {
    const first=forObjective(LESSONS,id)[0];
    const skill=first.objectiveNotes[id].replaceAll('; ',', ');
    const tasks=practicals.filter(j=>j.obj===id).map(j=>j.title).join('<br>');
    const field=FIELD_MISSIONS.filter(m=>m.applied.some(k=>POINTS.get(k).objective===id));
    line('| '+[id+' · '+title,first.id+' · '+skill,ids(field),tasks,primaryFaults(id).length].join(' | ')+' |');
  }
  line('\n## Chapters\n');
  line('There are ' + FIELD_MISSIONS.length + ' different instruments with a worked installation and seven job variants apiece. Field decisions and readings use ' +
    trials.size + ' of the course’s ' + POINTS.size + ' study points. The other ' + (POINTS.size - trials.size) +
    ' provide background. See the [point-by-point crosswalk](FIELD_CROSSWALK.csv). A work order can use several concepts at once and cannot grade each one independently. The night column identifies live remote installations in the campaign.\n');
  for (const ch of CHAPTERS) {
    line('## ' + ch.no + ' · ' + ch.title + '\n\n' + ch.blurb + '\n');
    line('| Job | Skill | Instrument | Try this on the working example | Objectives | Night shift |\n|---|---|---|---|---|---|');
    for (const m of ch.jobs) {
      const night = MISSIONS.find(t => t.response?.field === m.id)?.id || '—';
      line('| ' + [m.id + ' · ' + m.title, m.action, m.tool, m.experiment, m.objectives.join(', '), night].join(' | ') + ' |');
    }
    line('');
  }
  line('## Dispatch calls\n');
  line('Open **Dispatch calls** on the board or use `?field=dispatch`. For an individual call, try `?field=D06`. These ' + CALLS.length + ' calls combine existing instruments. The caller describes the required outcome. One or two stations have problems. Choose a local test and compare the current values with the site requirements and the last good reading. A change may still be within limits. Flag the measurement you suspect. Your first lead stays on the report, even when it is healthy.\n');
  line('A healthy station is read-only. On a failing station, deploy the repair, then test it locally. **Call back** repeats all three checks. Closing a call records its result separately, without field, shift or exam credit. Replaying changes both the affected stations and the installations.\n');
  line('| Call | A | B | C |\n|---|---|---|---|');
  for (const c of CALLS) line('| ' + c.id + ' · ' + c.title + ' | ' + c.stations.map(s => s.field + ' · ' + s.label).join(' | ') + ' |');
  line('');
  line('## What the measurements mean\n');
  line('Each instrument models the equipment and thresholds printed on that order. A local channel plan, signal target, loss allowance, failover delay or traffic rate is specific to that scenario. Use the course pages for the wider objective and a separate supervised lab to check transfer to actual equipment.');
  return lines.join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL('FIELD_MISSIONS.md', source), fieldGuide());
  writeFileSync(new URL('FIELD_CROSSWALK.csv', source), crosswalk());
}
