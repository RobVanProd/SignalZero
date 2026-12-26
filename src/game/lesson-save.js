// Most of the devices in a working copy are identical to the reset point.
// Fresh tasks can rebuild that point from the site and case, continuing
// tasks already keep it in the save. Store just the differences. Use the
// same JSON representation as localStorage, including omitted undefineds.
const copy = x => JSON.parse(JSON.stringify(x));
const object = x => x !== null && typeof x === 'object';

// An inexpensive cache key. Don't apply a working copy against a reset
// point from a different build if the original network has changed.
function key(data) {
  const text = JSON.stringify(data);
  let n = 0;
  for (let i = 0; i < text.length; i++) n = (Math.imul(n,31) + text.charCodeAt(i)) | 0;
  return text.length + '/' + n;
}

// Missing key = keep, [] = remove, [value] = replace, object = recurse.
// Replace a changed array as a unit so order and timing stay exact.
function delta(a,b) {
  if (a === b) return;
  if (!object(a) || !object(b)) return [b];
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a) === JSON.stringify(b) ? undefined : [b];
  const diff = Object.create(null);
  let count = 0;
  for (const k of Object.keys(a)) {
    if (!Object.hasOwn(b,k)) { diff[k] = []; count++; }
  }
  for (const k of Object.keys(b)) {
    const change = delta(Object.hasOwn(a,k) ? a[k] : undefined,b[k]);
    if (change !== undefined) { diff[k] = change; count++; }
  }
  return count ? diff : undefined;
}

function apply(a,changes) {
  if (!object(a) || !object(changes) || Array.isArray(changes)) throw Error('Missing saved device');
  for (const [k,change] of Object.entries(changes)) {
    // Only descend through the cloned engine's own properties. Defining
    // a field as data also keeps unusual device names harmless.
    if (!Array.isArray(change)) {
      if (!Object.hasOwn(a,k)) throw Error('Missing reset point');
      apply(a[k],change);
    } else if (change.length === 0) delete a[k];
    else if (change.length === 1) Object.defineProperty(a,k,{ value:change[0], enumerable:true, writable:true, configurable:true });
    else throw Error('Invalid saved field');
  }
}

export function packNetwork(reset,working) {
  const engine = copy(working);
  const changes = delta(reset,engine) || {};
  return JSON.stringify(changes).length + 50 < JSON.stringify(engine).length ?
    { version:2, base:key(reset), changes } : { version:1, engine };
}

export function unpackNetwork(reset,work) {
  if (work.version === 1) return work.engine ? copy(work.engine) : null;
  if (work.version !== 2 || work.base !== key(reset)) return null;
  try {
    const saved = copy(reset);
    apply(saved,copy(work.changes));
    return saved;
  } catch {
    return null; // malformed or stale local data, use the reset point
  }
}
