// Field desk models have no DOM or game clock. Each work order supplies a plant to
// operate, a commissioned setup (for the demonstration and regression tests), and
// service measurements. Only the measurements can close a job.
import { parseIp, parseCidr, networkOf } from '../engine/ipv4.js';
import { parseCidr6, prefix6 } from '../engine/ipv6.js';

export const pick = (id, label, options, start, ref, note) => ({
  id, label, start, ref, note, kind: 'pick',
  options: options.map(o => Array.isArray(o) ? o : [o, String(o)]),
});
export const toggle = (id, label, start, ref, note) => pick(id, label, [[false, 'Off'], [true, 'On']], start, ref, note);
export const number = (id, label, min, max, start, ref, unit = '', note) => ({ id, label, start, ref, note, kind: 'number', min, max, unit });
export const address = (id, label, start, ref, note) => ({ id, label, start, ref, note, kind: 'ip' });
export const prefix = (id, label, start, ref, note) => ({ id, label, start, ref, note, kind: 'cidr' });

export const v6prefix = (id, label, start, ref) => ({ id, label, start, ref, kind: 'cidr6' });
export const settings = (job, version = 'start') => Object.fromEntries(job.fields.map(f => [f.id, f[version]]));
export const display = (f, value) => f.options?.find(([v]) => v === value)?.[1] ?? String(value) + (f.unit ? ' ' + f.unit : '');

// Accept input as typed until deployment. Invalid fields never enter the model.
export function validate(f, value) {
  if (f.kind === 'pick') return f.options.some(([v]) => v === value) ? null : 'Choose an available setting.';
  if (typeof value !== 'string' && !(f.kind === 'number' && typeof value === 'number')) return 'Enter a value.';
  if (f.kind === 'number') {
    if (!/^\d+$/.test(String(value)) || +value < f.min || +value > f.max) return `Enter a whole number from ${f.min} to ${f.max}.`;
  }
  if (f.kind === 'ip' && parseIp(value) === null) return 'Enter four decimal octets, for example 192.0.2.7.';
  if (f.kind === 'cidr6') {
    const subnet = parseCidr6(value.trim());
    if (!subnet || prefix6(subnet.addr, subnet.len) !== subnet.addr) return 'Enter an IPv6 network such as 2001:db8:4:1::/64 with the host bits clear.';
  }
  if (f.kind === 'cidr') {
    const subnet = parseCidr(value);
    if (!subnet || !/\/(0|[1-9]\d?)$/.test(value.trim())) return 'Enter a network and prefix, for example 192.0.2.0/26.';
    if (networkOf(subnet.ip, subnet.len) !== subnet.ip) return 'This address has host bits set. Start at a network boundary.';
  }
  return null;
}

export function configure(job, draft) {
  const errors = {}, config = {};
  for (const f of job.fields) {
    const v = draft[f.id], error = validate(f, v);
    if (error) errors[f.id] = error;
    else config[f.id] = f.kind === 'number' ? +v : f.kind === 'pick' ? v : v.trim();
  }
  return { config, errors };
}

export const check = (label, ok, reading, tip) => ({ label, ok: !!ok, reading: String(reading), tip });
export const healthy = result => result.tests.length > 0 && result.tests.every(t => t.ok);
export const path = (...nodes) => ({ type: 'path', nodes });
export const bars = (unit, rows) => ({ type: 'bars', unit, rows });
export const table = (columns, rows) => ({ type: 'table', columns, rows });
export const records = (title, ...pages) => ({ type: 'records', title, pages: pages.map(([name, ...lines]) => [name, lines.flat().join('\n')]) });
export const sum = xs => xs.reduce((a, b) => a + b, 0);
export const round = n => Math.round(n * 10) / 10;
export const rate = n => n >= 1000 ? round(n / 1000) + ' Gb/s' : round(n) + ' Mb/s';
export const time = minutes => minutes < 60 ? round(minutes) + ' min' : Math.floor(minutes / 60) + ' h ' + round(minutes % 60) + ' min';
export const ipOf = (net, host) => net + '.' + host;
