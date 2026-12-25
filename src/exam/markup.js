// The small language manual pages and questions are written in. Inline: **strong**, `machine text`, [[1.5]] or
// [[1.5|the page on cables]] for another objective, [[M03]] for an incident. In console text {{…}} marks what matters.

const INLINE = /\*\*(.+?)\*\*|`([^`]+)`|\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;

/** @returns {{t:'text'|'b'|'code'|'ref', v:string, to?:string}[]} */
export function inline(text) {
  const out = [];
  let at = 0;
  for (const m of String(text).matchAll(INLINE)) {
    if (m.index > at) out.push({ t: 'text', v: text.slice(at, m.index) });
    if (m[1] !== undefined) out.push({ t: 'b', v: m[1] });
    else if (m[2] !== undefined) out.push({ t: 'code', v: m[2] });
    else out.push({ t: 'ref', v: m[4] || m[3], to: m[3] });
    at = m.index + m[0].length;
  }
  if (at < String(text).length) out.push({ t: 'text', v: String(text).slice(at) });
  return out;
}

/** The words only, for screen reader labels, searches and length checks. */
export const plain = text => inline(text).map(x => x.v).join('');

/** Console text cut into marked and unmarked runs. */
export function marked(text) {
  return String(text).split(/(\{\{[\s\S]*?\}\})/).filter(Boolean).map(s => (s.startsWith('{{') ? { hit: true, v: s.slice(2, -2) } : { hit: false, v: s }));
}
export const unmarked = text => String(text).replace(/\{\{([\s\S]*?)\}\}/g, '$1');

/** Every string of a block or a list of blocks, with a word for where it stands. Used by the checks and the search. */
export function* texts(block) {
  if (block === null || block === undefined) return;
  if (typeof block === 'string') { yield { in: 'p', v: block }; return; }
  if (Array.isArray(block)) { for (const b of block) yield* texts(b); return; }
  for (const k of ['h', 'trap', 'rule', 'text', 'ask', 'a', 'cap', 'note', 'title']) if (typeof block[k] === 'string') yield { in: k, v: block[k] };
  for (const k of ['ul', 'ol']) for (const v of block[k] || []) yield { in: k, v };
  if (block.table) { for (const v of block.table.cols) yield { in: 'th', v }; for (const r of block.table.rows) for (const v of r) yield { in: 'td', v: String(v) }; if (block.table.note) yield { in: 'note', v: block.table.note }; }
  if (block.term) yield { in: 'term', v: block.term };
}

export const BLOCKS = ['h', 'ul', 'ol', 'table', 'term', 'fig', 'svg', 'trap', 'rule', 'game', 'ask'];
