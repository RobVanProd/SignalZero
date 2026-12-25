// Where the coach's orange marker stands on the screen, so that it neither covers a card of the HUD nor hides behind
// one. Pure: positions in, position out.
const meets = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const GAP = 10;

/**
 * at      the station on the screen { x, y, edge, angle }; edge: it is out of view, angle points towards it
 * size    the marker with its label { w, h }
 * cards   what has to stay readable [{ x0, y0, x1, y1 }]
 * screen  { w, h }
 * Returns { x, y, how, angle }. how: 'above' or 'below' (the label, seen from the pin) or 'edge' (an arrow).
 */
export function placeMarker(at, size, cards, screen) {
  at = { ...at, x: Math.max(size.w / 2 + 6, Math.min(screen.w - size.w / 2 - 6, at.x)) }; // a long name at the side of the screen
  const around = (x, y) => ({ x0: x - size.w / 2, x1: x + size.w / 2, y0: y - size.h / 2, y1: y + size.h / 2 });
  const free = box => !cards.some(c => meets(box, c));
  if (at.edge) { if (free(around(at.x, at.y))) return { x: at.x, y: at.y, how: 'edge', angle: at.angle || 0 }; }
  else if (free(around(at.x, at.y - size.h / 2))) return { x: at.x, y: at.y, how: 'above', angle: 0 };
  else if (at.y + size.h < screen.h && free(around(at.x, at.y + size.h / 2))) return { x: at.x, y: at.y, how: 'below', angle: 0 };
  // a card lies over the station: stand beside the card and point at it
  const inside = b => b.x0 > 0 && b.y0 > 0 && b.x1 < screen.w && b.y1 < screen.h;
  const far = s => Math.hypot(s.x - at.x, s.y - at.y);
  const [best] = cards.flatMap(c => [
    { x: c.x1 + GAP + size.w / 2, y: at.y }, { x: c.x0 - GAP - size.w / 2, y: at.y },
    { x: at.x, y: c.y1 + GAP + size.h / 2 }, { x: at.x, y: c.y0 - GAP - size.h / 2 },
  ]).filter(s => inside(around(s.x, s.y)) && free(around(s.x, s.y))).sort((a, b) => far(a) - far(b));
  if (!best) return { x: at.x, y: at.y, how: at.edge ? 'edge' : 'above', angle: at.angle || 0 };
  return { ...best, how: 'edge', angle: at.edge ? at.angle || 0 : Math.atan2(at.y - best.y, at.x - best.x) };
}
