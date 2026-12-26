// Shared lesson cards. Each console button carries its own plain-language explanation.
export const line = (dev, text, ...words) => ({ dev, text, words });
export const pc = (text, ...words) => line('PC-A', text, ...words);
export const question = (q, a, b, why, right = 0, misconception) => ({
  q, options: [a, b].map((text, i) => ({ text, why, correct: i === right, misconception: i === right ? null : misconception })),
});
export const ladder = (...parts) => parts.map((text, i) => ({ kind: ['concept','evidence','action'][i], text }));
export const fresh = (variant, fault, released) => ({ variant, fault, released });
export const saw = (c, type, host, test = () => true) => c.events.some(e => e.type === type && e.host === host && test(e));
export const echo = (dev, ip) => line(dev, 'ping -n 1 ' + ip, ['ping', 'Ask for an ICMP echo reply.'], ['-n 1', 'Send one request.'], [ip, 'Target address. No name lookup needed.']);
export const enable = dev => line(dev, 'enable', ['enable', 'Move from the > prompt to the privileged # prompt.']);
export const configure = dev => line(dev, 'configure terminal', ['configure terminal', 'Make live changes from this console. Look for (config)#.']);
export const end = dev => line(dev, 'end', ['end', 'Leave configuration mode. You can now run show commands.']);
export const change = dev => [enable(dev), configure(dev)];
export const port = (dev, name, meaning) => line(dev, 'interface ' + name, ['interface', 'Select one port to change.'], [name, meaning]);

// Replay a different plan and a different failure. The saved selection is
// independent of how many times the learner resets a particular step.
export function rotateCase(sites, faults) {
  return (seed, previous) => {
    const avoid = (values,first,last) => {
      const options=values.filter(v=>v!==first);
      return options.length>1 ? options.filter(v=>v!==last) : options;
    };
    const pool = avoid(sites,previous?.transferSite,previous?.recentSite);
    const choices = avoid(Object.keys(faults),previous?.transferFault,previous?.recentFault);
    return { transferSite: pool[Math.floor(seed / choices.length) % pool.length], transferFault: choices[seed % choices.length] };
  };
}

// Only real, learner-initiated readings belong on the acceptance list.
// "Pending" must give away nothing about a broken or a working service.
export function reading(c, label, host, type, match, ok, fail) {
  const e = c.events.findLast(e => e.host === host && e.type === type && match(e));
  const state = !e ? 'pending' : e.changeSeq !== c.eng.s.changeSeq ? 'stale' : ok(e) ? 'pass' : 'fail';
  return { label, host, state, detail: state === 'fail' ? (typeof fail === 'function' ? fail(e) : fail) : null };
}

// The first foundation case keeps Bench B and the faults taught in the
// walkthrough. Come back to another plan with a different cause. Saved
// pre-rotation tickets still use the original plan.
export function foundation(variation, faults, additional = []) {
  const rechecks = [...faults, ...additional];
  const later = rotateCase(['C','D'],Object.fromEntries(rechecks.map(f=>[f,true])));
  return {
    faults, rechecks,
    makeTransfer(site='P',fault) {
      const base=this.steps.at(-1);
      return { ...base, fresh:{ ...base.fresh, variant:site }, ...variation(site,fault,base) };
    },
    draw(seed, previous) {
      return previous?.transferSite ? later(seed, previous) :
        {transferSite:'P',transferFault:faults[seed % faults.length]};
    },
  };
}
