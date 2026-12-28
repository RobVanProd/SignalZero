import { TRAINING, FOLLOW_UP } from '../content/training.js';

const day = 86400000;

// Read only a summary of each receipt. These signals choose assignments and award no exam points.
export function trainingReceipt(id, progress, field) {
  if (id.startsWith('C')) {
    const item = progress.callouts?.[id];
    return { closed: !!item?.closed, first: item?.firstSolo?.at || 0, later: !!item?.later };
  }
  const row = field?.[0] === 1 && field[1]?.[Number(id.slice(1)) - 1];
  if (!Array.isArray(row) || row.length !== 9 || !(row[0] > 0)) return { closed: false, first: 0, later: false };
  const first = row[2] > 0 && Number.isSafeInteger(row[3]?.[2]) ? row[3][2] : 0;
  return { closed: true, first, later: !!(first && row[2] > 1 && Number.isSafeInteger(row[4]) && row[4] >= first + day) };
}

export function routeProgress(course, progress, field, now = Date.now()) {
  const receipt = id => trainingReceipt(id, progress, field);
  return TRAINING.map(topic => {
    const part = course.all.find(o => o.id === topic.id);
    const job = part?.jobs?.find(j => j.id === topic.practical);
    const focus = receipt(topic.focus), solo = receipt(topic.solo);
    const done = [focus.closed, !!solo.first, job?.state === 'once' || job?.state === 'held'];
    const due = solo.first && now - solo.first >= day && !solo.later;
    const more = topic.more.map(([id, task]) => ({ id, task, ...receipt(id) }));
    const next = done.indexOf(false);
    return { topic, part, job, focus, solo, more, done, next, due: !!due, complete: next < 0 };
  });
}

export function trainingSummary(rows) {
  // One repair can be relevant to several objectives. Count the file just once.
  const unique = new Map();
  for (const row of rows) {
    unique.set(row.topic.focus, row.focus);
    unique.set(row.topic.solo, row.solo);
    for (const item of row.more) unique.set(item.id, item);
  }
  const files = [...unique.values()];
  return {
    total: files.length,
    closed: files.filter(r => r.closed).length,
    independent: files.filter(r => r.first).length,
    delayed: files.filter(r => r.later).length,
    completed: rows.filter(r => r.complete).length,
  };
}

// A hint is a reason to offer practice, never a penalty. Prefer the oldest
// outstanding recheck. Otherwise revisit helped work before the latest job.
export function afterShift(results, progress, field, now = Date.now()) {
  let due, helped, fresh;
  for (const result of results) {
    const next = FOLLOW_UP[result.id];
    if (!next) continue;
    const record = trainingReceipt(next.order, progress, field);
    if (record.later) continue;
    if (record.first) {
      if (now - record.first >= day && (!due || record.first < due.first)) {
        due = { result, reason: 'due', first: record.first };
      }
      continue;
    }
    if (result.hints > 0 && (!helped || result.hints >= helped.result.hints)) {
      helped = { result, reason: 'hints' };
    }
    fresh = { result, reason: record.closed ? 'guided' : 'fresh' };
  }
  return due || helped || fresh || null;
}

export function suggestTopic(rows, pinned = '') {
  const opened = rows.find(r => r.topic.id === pinned);
  if (opened && !opened.complete) return opened;
  return rows.find(r => r.due) || rows.find(r => !r.complete) || opened || rows[0];
}
