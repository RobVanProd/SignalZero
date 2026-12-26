import { scenario,test,result,flow,ios } from './tools.js';
import { remoteRun,deploySite } from '../../field/remote.js';
import { deployRadio } from '../../game/wlan.js';
import { evaluateRadio } from '../../engine/wireless.js';
import { deployVpn,cutDrill } from '../../game/tunnels.js';
import { VPN,branchReadings,clientReadings } from '../../engine/vpn.js';

function remote(changes) {
  return e=>{
    const r=remoteRun(e);
    r.state.draft={...r.state.config,...(typeof changes==='function' ? changes(r.state.config) : changes)};
    deploySite(e,r);
  };
}
const measure = (name,i) => test(name,e=>{
  const t=remoteRun(e).live.tests[i];
  return result(t.ok,t.reading);
});
const tune = config => e=>deployRadio(e,{...e.s.wlan.config,...config});
const radio = (name,read) => test(name,e=>read(evaluateRadio(e.s.wlan),e.s.wlan));
const associated = radio('Kiosk association',r=>result(r.link.up,'Associated',r.link.reason));
const portal = flow('Guest portal','guest');
const profile = config => e=>deployVpn(e,{...e.s.vpn.config,...config});
const read = (name,fn) => test(name,e=>{
  const r=fn(e);
  return result(r.ok,r.value);
});
const nurse = read('On-call records page',e=>clientReadings(e).health);
const exit = read('Approved public source',e=>clientReadings(e).egress);
const branch = read('Branch charts and share',e=>branchReadings(e).service);
const upload = read('Branch upload',e=>branchReadings(e).upload);

export const REMOTE_TESTS = {
  M21:scenario('Set both ticket hall radios to channel 1. Keep the district gateway settings.',
    remote({lobby:1,platform:1}),portal,measure('Clear platform channel',2),
    'The district portal check measures the carrier service. The two station radios still need to share airtime if they use the same channel.'),

  M22:scenario('Send authentication to UDP 1813. Try an enrolled workstation and a new arrival.',
    remote({udp:1813}),measure('Staff application',1),measure('New client reaches enrollment',2),
    'The server expects authentication on 1812. Port 1813 is for accounting. The restricted enrollment network can be available even when authentication times out.'),

  M23:scenario('Power the displays through the switch as well as the cameras and radios.',
    remote({displays:'PoE'}),measure('Switch cold-start budget',2),measure('Radio port class',1),
    'One port may negotiate the correct power class while the combined cold-start load exceeds the switch budget. Check the chassis as well as the port.'),

  M24:scenario('Raise the copy cap to 150 Mb/s. Keep the call reservation. Can the other two workloads still meet their targets?',
    remote({cap:150}),measure('Chart download rate',1),measure('Stable copy queue',2),
    'The call reservation only protects the classified traffic. An oversized copy competes with charts in the remaining capacity and can build a queue.'),

  M25:scenario('Point both voice policies at the primary circuit. Try a call now and another after losing that circuit.',
    remote(c=>({spare:c.primary})),measure('Normal call',0),measure('Call after cut',2),
    'A policy can name two paths to the same circuit. The second entry buys no protection from a failure of the shared circuit.'),

  M26:{...scenario('Give the worker a public mapping, keeping its existing route through the translator. Check the two outside requests.',
    remote({expose:true}),measure('Public status page',0),measure('Registered outbound address',1),
    'Both requests can succeed with the extra mapping in place. Neither checks whether the worker is still private. Inspect the inbound boundary separately.'),
    extra:measure('Private boundary',2)},

  M27:scenario('Send link notifications to UDP 161, the port used for queries to the agent.',
    remote({trap:161}),measure('Link event at collector',2),measure('Uplink counter poll',0),
    'The manager sends queries to the agent on UDP 161. The receiver listens on 162 for unsolicited notifications. A good poll says little about that reverse delivery.'),

  M28:scenario('Set both ends of the return port range to 8443. Keep the server’s inbound rule.',
    remote({low:8443,high:8443}),measure('Incoming SYNs',0),measure('Returning SYN/ACKs',1),
    'The server replies from 8443 to each client’s temporary port. A stateless rule for destination 8443 in both directions loses the replies.'),

  M29:scenario('Wait until the outage to lower the DNS lifetime. Keep the standby address correct.',
    remote({when:'On failure'}),measure('Authoritative standby answer',1),measure('Worst client within target',2),
    'A new lifetime only reaches resolvers that ask again. A client with the old answer can keep using its original longer lifetime.'),

  M30:scenario('Take a copy once per hour. Keep the recovery site and restore procedure.',
    remote({interval:60}),measure('Maximum data loss',0),measure('Time to usable service',1),
    'A hot site can get back online quickly with old data. The copy schedule determines the loss window in this exercise.'),

  M31:scenario('Offer only WPA2 instead of the transition mode. Compare the old kiosk with the new client requirement.',
    tune({mode:'WPA2'}),associated,radio('WPA3 remains available',(_,cell)=>
      result(cell.config.mode!=='WPA2',cell.config.mode)),
    'The older kiosk supports WPA2. Its successful connection alone cannot show that new clients still have WPA3 available.'),

  M32:scenario('Move to channel 3 at 20 MHz between the neighboring cells. Keep the profile.',
    tune({channel:3,width:20}),radio('At most 35% busy',r=>result(r.link.air.busy<=35,r.link.air.busy+'% busy')),associated,
    'Channel numbers are closer together than the width of the signal in this band. Part of the channel overlaps a busy neighbor even though the kiosk can associate.'),

  M33:scenario('Narrow the channel to 20 MHz on channel 36. Keep the 100 Mb/s payload target.',
    tune({channel:36,width:20}),
    radio('At most 35% busy',r=>result(r.link.air.busy<=35,r.link.air.busy+'% busy')),
    radio('100 Mb/s usable payload',r=>result(r.link.effective>=100,r.link.effective+' Mb/s')),
    'An idle channel has little competition. Its width, radio capabilities and overhead still limit how much user traffic it can carry.'),

  M34:scenario('Raise access point power to 22 dBm. Check coverage at dispatch and spill beyond the station.',
    tune({power:22}),
    radio('Street at or below −77 dBm',r=>result(r.edge.down<=-77,r.edge.down+' dBm')),
    radio('Dispatch both ways ≥ −67 dBm',r=>result(r.checkpoints[1].worst>=-67,r.checkpoints[1].worst+' dBm')),
    'More transmitter power raises the signal reaching the street as well as the client. It cannot raise the client’s own transmit power.'),

  M35:scenario('Shut the Ethernet uplink on the separately powered lobby AP. Leave the radio alone.',
    ios('ACCESS-SW','int g0/6','shutdown'),associated,portal,
    'The kiosk can remain associated over the air. Its portal request needs the wired path from the access point into the district.'),

  M36:scenario('Send all IPv4 destinations through the tunnel. The nurse still needs public calls to leave from home.',
    profile({route:VPN.full}),nurse,exit,
    'A full tunnel changes which public address the remote service sees. The private page can continue to work while public calls take the wrong exit.'),

  M37:scenario('Keep full tunneling and switch to a public DNS server. Test private records and the public exit separately.',
    profile({dns:'203.0.113.53'}),nurse,exit,
    'The clinic name belongs to a private zone. The route for public traffic and the server chosen to resolve a private name are different decisions.'),

  M38:scenario('Point the branch peer at an unused public address. Leave the home worker’s endpoint in place.',
    profile({peer:'198.51.100.9'}),branch,nurse,
    'The branch uses a site-to-site handoff. The home worker has a separate remote access tunnel. Check the affected pair of endpoints before changing both profiles.'),

  M39:scenario('Set the branch TCP maximum segment size to 1460 bytes. Leave 80 bytes reserved for the tunnel.',
    profile({mss:1460}),branch,upload,
    'A short request fits inside the tunnel. A 1460-byte TCP payload plus 40 bytes of IPv4 and TCP headers fills the whole 1500-byte link before the tunnel adds its own overhead.'),

  M40:scenario('Reuse the earlier 1380-byte segment size. Try the upload on the normal route and rehearse a carrier cut.',
    profile({mss:1380}),upload,read('All services after cut',cutDrill),
    'The primary circuit can carry the upload. This standby reserves 100 bytes for the tunnel. Its 1400-byte inner limit leaves 1360 for TCP data with 40 bytes of headers.'),
};
