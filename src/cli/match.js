/** Interface token in canonical short form: g0/1, gi0/1, GigabitEthernet0/1 -> g0/1. */
function ifTok(t) {
  const m = /^([a-z]+)-?(\d+(?:\/\d+)*(?:\.\d+)?)$/i.exec(t);
  return m ? m[1][0].toLowerCase() + m[2] : null;
}

/**
 * True when an IOS command line is the target command, allowing IOS unique-prefix abbreviations
 * ("sh int stat"), interface short names, a leading "do", and anything after a pipe.
 */
export function iosIs(line, target) {
  const clean = String(line).toLowerCase().split('|')[0].trim().replace(/^do\s+/, '').replace(/\b([a-z]+)\s+(\d+\/\d+)/g, '$1$2');
  const a = clean.split(/\s+/).filter(Boolean);
  const b = target.toLowerCase().split('|')[0].trim().split(/\s+/);
  if (a.length < b.length) return false;
  return b.every((w, i) => (/\d/.test(w) ? a[i] === w || (ifTok(w) !== null && ifTok(a[i]) === ifTok(w)) : a[i].length >= Math.min(2, w.length) && w.startsWith(a[i])));
}
