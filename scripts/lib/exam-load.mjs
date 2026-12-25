// Loads single chapters of the exam course, so that a mistake in one file does not stop work on another.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Bank } from '../../src/exam/bank.js';
import { WORDS } from '../../src/exam/words.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../src/exam');
export const FILE = /src[\\/]exam[\\/](content|practicals|figures)[\\/]([opf])(\d)(\d)\.js$/;
const get = async (folder, name) => (await import(pathToFileURL(join(dir, folder, name)).href)).default;

/** A bank with the given objectives only. Figures of other chapters are included where they load. */
export async function loadBank(only) {
  const contents = [], practicals = {};
  let figures = {};
  for (const f of readdirSync(join(dir, 'figures')).filter(n => /^f\d\d\.js$/.test(n))) {
    const own = only.includes(`${f[1]}.${f[2]}`);
    try { figures = { ...figures, ...(await get('figures', f)) }; } catch (e) { if (own) throw e; }
  }
  for (const id of only) {
    const n = id.replace('.', '');
    contents.push(await get('content', `o${n}.js`));
    practicals[id] = await get('practicals', `p${n}.js`);
  }
  return new Bank({ contents, practicals, figures, words: WORDS });
}

/** The objective a drill belongs to; `gen/port:ssh` and `gen/port` are the drill `port`. */
export async function drillIs(name) {
  const [id, part] = name.replace(/^gen\//, '').split(':');
  for (const f of readdirSync(join(dir, 'content'))) {
    const m = /^o(\d)(\d)\.js$/.exec(f);
    try { if (m && (await get('content', f)).drills?.some(d => d.id === id && (!part || !d.each || part in d.each))) return `${m[1]}.${m[2]}`; } catch { /* a chapter that does not load has no say */ }
  }
  return null;
}

/** The objective whose files define this practical (`id: 'name'`) or, failing that, mention this figure by name. */
export function whereIs(name) {
  const own = new RegExp(`\\bid: *['"]${name}['"]`);
  for (const f of readdirSync(join(dir, 'practicals'))) { const m = /^p(\d)(\d)\.js$/.exec(f); if (m && own.test(readFileSync(join(dir, 'practicals', f), 'utf8'))) return `${m[1]}.${m[2]}`; }
  for (const folder of ['practicals', 'figures']) for (const f of readdirSync(join(dir, folder))) {
    const m = /^[pf](\d)(\d)\.js$/.exec(f);
    if (m && new RegExp(`(^|[{,])\\s*['"]?${name}['"]?\\s*[:(]`, 'm').test(readFileSync(join(dir, folder, f), 'utf8'))) return `${m[1]}.${m[2]}`;
  }
  return null;
}
