import { evaluateRadio } from '../../engine/wireless.js';
import { clientReadings,branchReadings } from '../../engine/vpn.js';
import { cutDrill } from '../../game/tunnels.js';
import { result, carrier } from '../relief/tools.js';
import { point, probe, guest } from './probes.js';

const air = (name,why,read) => point(name,'Wireless  /  Lobby cell',why,e=>read(evaluateRadio(e.s.wlan),e.s.wlan));
const association = air('Join the advertised network',
  'Association means the kiosk and access point agreed to communicate. It says nothing yet about available airtime or the cable beyond the radio.',
  r=>result(r.link.up,'Associated',r.link.reason));
const radioCable = probe(carrier('Detect the wired uplink','ACCESS-SW','Gi0/6'),'ACCESS-SW  /  Gi0/6',
  'The access point has separate power. A client can still see its signal when the Ethernet port that carries the traffic is down.');
const airtime = air('Keep the channel available',
  'A station defers while its channel is busy. This site allows at most 35% busy time. Compare the other cells using this channel before adjusting power.',
  r=>result(r.link.air.busy<=35,r.link.air.busy+'% busy'));
const payload = air('Meet the payload target',
  'The rate advertised by a radio leaves out overhead and waiting for airtime. Compare useful data per second with the site’s minimum.',
  (r,cell)=>result(r.link.effective>=cell.minimum,r.link.effective+' Mb/s estimated · '+cell.minimum+' required'));
const signal = (label,index) => air(label,
  'Each end transmits at its own power. Look at the weaker direction. Both readings need to be at least −67 dBm at this stop.',
  r=>{
    const s=r.checkpoints[index];
    return result(s.worst>=-67,'Down '+s.down+' · up '+s.up+' dBm');
  });
const vpn = (name,why,read) => point(name,'Tunnels  /  Profile checks',why,e=>{
  const reading=read(e);
  return result(reading.ok,reading.value);
});
const privateName = vpn('Resolve the private record',
  'The laptop has two possible exits. A request to the clinic resolver must take the private one. A public server does not know this private record.',
  e=>clientReadings(e).name);
const health = vpn('Fetch the home nurse’s charts',
  'The chart link needs the right answer from DNS, a route through the tunnel to that address and a working reply.',
  e=>clientReadings(e).health);
const service = vpn('Check both directions between sites',
  'Branch staff open charts at the clinic. Dispatch opens a share at the branch. Both requests and their replies must make the trip.',
  e=>branchReadings(e).service);
const upload = vpn('Send a full image segment',
  'Add 40 bytes for the IPv4 and TCP headers in this exercise. The resulting packet must fit the inner path after subtracting tunnel overhead.',
  e=>branchReadings(e).upload);

export const REMOTE = {
  M31:[radioCable,association,guest],
  M32:[association,airtime,payload],
  M33:[payload,association,airtime],
  M34:[signal('Measure at the wall',0),signal('Measure at dispatch',1),
    air('Limit spill onto the street','The street receiver must see −77 dBm or less. A stronger transmission can fix a weak downlink inside and still breach this limit.',
      r=>result(r.edge.down<=-77,r.edge.down+' dBm outside'))],
  M35:[association,radioCable,airtime],
  M36:[privateName,vpn('Keep video on the home line',
    'Split tunneling forwards selected networks into the tunnel. The public video provider should still see the home connection’s public address.',
    e=>clientReadings(e).egress),health],
  M37:[health,vpn('Use the supervised public exit',
    'The new policy requires public video to leave through the clinic. Follow the translated source address all the way to the provider.',
    e=>clientReadings(e).egress),vpn('Keep management out of reach',
    'A managed client can use records but has no right to administer the resolver. Require a specific refusal by the access list.',
    e=>clientReadings(e).guard)],
  M38:[health,service,point('Use the managed site tunnel','Tunnels  /  Route selection',
    'A row for the branch subnet on one router covers only half the exchange. Trace the selected exit on each router and verify both services use the tunnel.',e=>{
      const r=branchReadings(e);
      return result(r.site,r.outward+' · '+r.back);
    })],
  M39:[upload,service,point('Confirm which path carried it','Tunnels  /  Route selection',
    'Packet size limits depend on the links a packet crosses. On this contract the VPN wraps each packet in an extra 80 bytes.',e=>{
      const r=branchReadings(e);
      return result(r.site,r.site?'Site tunnel':'Check both paths');
    })],
  M40:[service,point('Prefer the metro route','Tunnels  /  Route selection',
    'For equal prefixes on the same router, a smaller administrative distance wins. Look for O on both ends when this district prefers OSPF.',e=>{
      const r=branchReadings(e);
      return result(r.metro,r.outward+' · '+r.back);
    }),vpn('Send an image after a carrier cut',
    'The standby agreement has a different payload limit. Rehearse the cut on a copy, then verify the large request as well as ordinary sessions.',cutDrill)],
};
