// Line icons on an 18 x 18 grid, drawn with the same square pen as the labels in the world. Decorative by default:
// the control that carries one also carries its name (aria-label or text).
const D = {
  check: ['M3 9.5l4 4L15 4.5'],
  alert: ['M9 3v7.5', 'M9 13.5v2'],
  close: ['M4 4l10 10', 'M14 4L4 14'],
  map: ['M6.5 2h5v4h-5z', 'M2 12h5v4H2z', 'M11 12h5v4h-5z', 'M9 6v3', 'M4.5 12V9h9v3'],
  guide: ['M9 4.5C7 3.2 4.5 3 2 3.5V14c2.5-.5 5-.3 7 1 2-1.3 4.5-1.5 7-1V3.5C13.5 3 11 3.2 9 4.5z', 'M9 4.5V15'],
  menu: ['M3 4.5h12', 'M3 9h12', 'M3 13.5h12'],
  radio: ['M9 8V16','M6.5 16H11.5','M7.8 7a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0',
    'M5.8 3.8a4.5 4.5 0 0 0 0 6.4','M12.2 3.8a4.5 4.5 0 0 1 0 6.4',
    'M3.5 1.5a7.8 7.8 0 0 0 0 11','M14.5 1.5a7.8 7.8 0 0 1 0 11'],
  warp: ['M3 4l5 5-5 5', 'M10 4l5 5-5 5'],
  enter: ['M14 4v6H5', 'M8 7l-3 3 3 3'],
  go: ['M3 9h11', 'M10 5l4 4-4 4'],
  lock: ['M4.5 8h9v7h-9z', 'M6.5 8V6a2.5 2.5 0 0 1 5 0v2'],
  play: ['M5 3.5l9 5.5-9 5.5z'],
  pause: ['M6 4v10', 'M12 4v10'],
  prev: ['M12 4L6 9l6 5'],
  next: ['M6 4l6 5-6 5'],
  replay: ['M4 9a5 5 0 1 0 1.8-3.8', 'M4 3v3.5h3.5'],
};
const NS = 'http://www.w3.org/2000/svg';

export function icon(name, size = 18) {
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 18 18', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'square', 'aria-hidden': 'true', class: `icon i-${name}` })) svg.setAttribute(k, v);
  for (const d of D[name] || []) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); svg.append(p); }
  return svg;
}
