// A line that a device would take, for a command as the lists of the Cisco consoles write it.
import { BEHIND, variants } from '../../src/cli/ios-behind.js';

const SAMPLE = {
  NUM: '10', IF: 'g0/2', IP: '10.0.0.1', MASK: '255.255.255.0', SUBNET: '255.255.255.0', WILD: '0.0.0.255', NH: '10.42.10.9', AREA: '1', VLAN: '10', VLIST: '10', LIST: '10', WORD: 'X', LINE: 'X', SIF: 'Dialer1',
  IP6: '2001:db8::1', PFX6: '2001:db8::/64', NH6: 'g0/2', PFX: '10.0.0.0/8', LEN: '/24', HEX: '0x2102', PCT: '20.00', MONTH: 'Dec', HMS: '10:00:00', FILE: 'flash:x',
};
/** Every argument replaced by a value that fits; a range by its lower end. */
export const fill = t => t.replace(/<(-?\d+)-(-?\d+)>/g, '$1').replace(/<([A-Z0-9]+)(:\w+)?>/g, (_, k) => SAMPLE[k] ?? assertKnown(k));
const assertKnown = k => { throw new Error(`no sample for <${k}>`); };

/** The row of ios-behind.js for a command whose last argument is free, or undefined. group: as in the lists; "show" commands are typed at the EXEC prompt. */
export function rowFor(kind, group, template) {
  const path = template.replace(/^no /, '').replace(/ \S+$/, '').replace(/<(\w+):\w+>/g, '<$1>');
  return BEHIND[kind][group]?.[path] ?? BEHIND.both[group]?.[path];
}

/** The lines: what follows the words are the possibilities of its table, or any word. A * is an argument here. */
export function linesFor(kind, group, template) {
  const t = (group === 'show' ? 'show ' : '') + template.replace(/ \*$/, ' <LINE:rest>'), row = /<(LINE|WORD)(:\w+)?>$/.test(t) && rowFor(kind, group === 'show' ? 'exec' : group, t);
  return row ? variants(row).map(v => fill(t.replace(/\S+$/, v)).trim()) : [fill(t)];
}
export const lineFor = (...a) => linesFor(...a)[0];
