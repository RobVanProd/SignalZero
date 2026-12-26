// The three circuits of the handover are independently configurable.
// Use named components in the case key so saved tickets survive additions.
export const ARRIVALS = {
  morning:{radio:'name',v6:'forwarding',cloud:'interval'},
  relief:{radio:'overlap',v6:'silent',cloud:'west'},
};
const radio=['profile','name','overlap','weak','spill'];
const v6=['silent','length','unrouted','forwarding'];
const cloud=['probe','catalog','east','west','standby','interval','budget'];

export const DAYBREAK_CASES=Object.fromEntries(radio.flatMap(a=>v6.flatMap(b=>cloud.map(c=>
  [a+'-'+b+'-'+c,{radio:a,v6:b,cloud:c}]))));

export function drawDaybreak(seed, previous) {
  const avoid=[previous?.transferFault,previous?.recentFault].map(id=>DAYBREAK_CASES[id]).filter(Boolean);
  const choices=Object.keys(DAYBREAK_CASES).filter(id=>
    avoid.every(prev=>Object.keys(prev).every(key=>prev[key]!==DAYBREAK_CASES[id][key])));
  const sites=['C','D'].filter(site=>site!==previous?.transferSite);
  return {transferFault:choices[seed%choices.length],transferSite:sites[Math.floor(seed/choices.length)%sites.length]};
}
