// A single clinic per call. Each pair changes two independent pieces of
// equipment or configuration. Site and fault selection are independent.
export const REHEARSALS = {
  handoff: { floor: 'pruned', server: 'web-off' },
  strip: { wire: 'missing-cord', floor: 'detached' },
  cutover: { route: 'bad-default', lease: 'stopped' },
};

export const CLINIC_CASES = {
  A1: { wire: 'missing-cord', server: 'web-off' },
  A2: { wire: 'forced', route: 'return-route' },
  A3: { wire: 'disabled', server: 'old-zone' },
  A4: { lease: 'no-helper', floor: 'detached' },
  A5: { lease: 'stopped', floor: 'pruned' },
  A6: { route: 'bad-default', floor: 'first-match' },
  A7: { floor: 'wrong-floor', server: 'dns-off' },
  A8: { route: 'guest-return', server: 'web-off' },
  A9: { wire: 'serial', lease: 'stopped' },
  B1: { wire: 'forced', lease: 'no-helper' },
};

export const CLINIC_SITES = ['C','D'];

// An immediate repeat changes plans. A delayed recheck changes plans
// relative to the first solo and avoids faults from both attempts.
export function clinicDraw(seed, previous = {}) {
  const old = [previous.transferFault,previous.recentFault].flatMap(id=>Object.values(CLINIC_CASES[id] || {}));
  const available = Object.keys(CLINIC_CASES).filter(id => !Object.values(CLINIC_CASES[id]).some(f => old.includes(f)));
  const site = CLINIC_SITES.find(k => k === previous.transferSite);
  return {
    transferSite: site ? CLINIC_SITES.find(k => k !== site) : CLINIC_SITES[Math.floor(seed / available.length) % CLINIC_SITES.length],
    transferFault: available[seed % available.length],
  };
}
