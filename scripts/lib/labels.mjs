// Where the words of a drawing are. Reads the SVG text of src/exam/figures/kit.js and reports labels that run off the
// drawing, cover each other or do not fit their box, with the real widths of the embedded fonts (measured in Chromium
// at 100 px, characters 32 to 126), so a figure can be judged without a browser.
const REG = [21, 26, 38, 64, 54, 84, 63, 22, 30, 30, 41, 54, 25, 36, 25, 35, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 26, 26, 54, 54, 54, 43, 80, 58, 59, 56, 61, 53, 50, 63, 64, 36, 46, 57, 45, 73, 64, 64, 55, 64, 58, 52, 52, 61, 55, 81, 55, 53, 52, 29, 35, 29, 54, 51, 54, 48, 52, 45, 52, 49, 29, 48, 51, 23, 23, 48, 25, 79, 51, 50, 52, 52, 33, 44, 32, 51, 44, 70, 46, 45, 42, 31, 29, 31, 54];
const BOLD = [21, 28, 43, 58, 53, 87, 64, 23, 30, 30, 51, 54, 27, 36, 27, 40, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 28, 28, 54, 54, 54, 45, 81, 61, 60, 58, 62, 54, 52, 64, 65, 39, 49, 61, 47, 74, 65, 64, 58, 64, 60, 55, 52, 62, 58, 86, 59, 57, 54, 30, 40, 30, 54, 50, 54, 51, 54, 46, 54, 50, 33, 49, 53, 25, 25, 51, 27, 80, 53, 51, 54, 54, 36, 45, 33, 53, 48, 74, 49, 48, 45, 33, 35, 33, 54];

export function textWidth(s, size, { bold = false, mono = false } = {}) {
  if (mono) return s.length * 0.6 * size;
  const t = bold ? BOLD : REG;
  return [...s].reduce((a, ch) => a + (t[ch.charCodeAt(0) - 32] ?? 52), 0) * size / 100;
}

const attr = (s, k) => new RegExp(`(?:^|\\s)${k}="([^"]*)"`).exec(s)?.[1];
const plain = s => s.replace(/&(amp|lt|gt|quot);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"' }[e]));

/** @returns {{ w:number, h:number, labels:{s,x0,x1,y0,y1}[], rects:{x0,x1,y0,y1,zone}[] }} positions in drawing units */
export function layout(markup) {
  const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(markup) || [0, 0, 0];
  const labels = [], rects = [];
  const stack = [{ x: 0, y: 0, ok: true }];
  const top = () => stack[stack.length - 1];
  for (const m of markup.matchAll(/<g([^>]*)>|(<\/g>)|<rect([^>]*?)\/>|<text([^>]*)>([^<]*)<\/text>/g)) {
    if (m[2]) { stack.pop(); continue; }
    if (m[1] !== undefined) {
      const t = attr(m[1], 'transform');
      const mv = /^translate\((-?[\d.]+)[ ,]+(-?[\d.]+)\)$/.exec(t || '');
      stack.push({ x: top().x + Number(mv?.[1] || 0), y: top().y + Number(mv?.[2] || 0), ok: top().ok && (!t || !!mv) });
      continue;
    }
    if (!top().ok) continue; // turned or scaled: cannot be judged here
    const a = m[3] ?? m[4], x = top().x + Number(attr(a, 'x') || 0), y = top().y + Number(attr(a, 'y') || 0), cls = (attr(a, 'class') || '').split(' ');
    if (m[3] !== undefined) { rects.push({ x0: x, y0: y, x1: x + Number(attr(a, 'width')), y1: y + Number(attr(a, 'height')), zone: cls.includes('z') }); continue; }
    if (/transform=/.test(a)) continue;
    const s = plain(m[5]), size = Number(attr(a, 'font-size') || 13), wide = textWidth(s, size, { bold: cls.includes('b'), mono: cls.includes('m') });
    const anchor = attr(a, 'text-anchor') || 'start';
    const x0 = anchor === 'middle' ? x - wide / 2 : anchor === 'end' ? x - wide : x;
    if (s.trim()) labels.push({ s, x0, x1: x0 + wide, y0: y - size * 0.72, y1: y + size * 0.2 });
  }
  return { w: Number(w), h: Number(h), labels, rects };
}

/** What a reader would trip over, in words. */
export function layoutFaults(markup) {
  const { w, h, labels, rects } = layout(markup);
  const out = [];
  labels.forEach((a, i) => {
    if (a.x0 < -2 || a.x1 > w + 2 || a.y0 < -2 || a.y1 > h + 2) out.push(`"${a.s}" runs off the drawing (${Math.round(a.x0)} to ${Math.round(a.x1)} of ${w} wide, ${Math.round(a.y0)} to ${Math.round(a.y1)} of ${h} high)`);
    for (const b of labels.slice(i + 1)) if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 2 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 2) out.push(`"${a.s}" and "${b.s}" cover each other`);
    const cx = (a.x0 + a.x1) / 2, cy = (a.y0 + a.y1) / 2;
    const home = rects.filter(r => !r.zone && cx > r.x0 && cx < r.x1 && cy > r.y0 && cy < r.y1).sort((p, q) => (p.x1 - p.x0) - (q.x1 - q.x0))[0];
    if (home && a.x1 - a.x0 > home.x1 - home.x0 + 1) out.push(`"${a.s}" is ${Math.round(a.x1 - a.x0)} wide, its box ${Math.round(home.x1 - home.x0)}`);
  });
  return out;
}
