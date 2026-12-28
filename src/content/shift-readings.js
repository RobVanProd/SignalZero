// One discriminating observation per Night Shift fault. Only called on
// copies of the operator's original ticket. CLI excerpts run the same
// parser and simulated hosts as a command typed in the room.
import { createSession, execute } from '../cli/index.js';
import { net } from './district.js';
import { evaluateRadio } from '../engine/wireless.js';
import { fiberReport, batteryReport } from '../engine/plant.js';
import { badgeChecks, FACTORS, ROLES, SCOPES, BUNDLES } from '../engine/badges.js';
import { pool, recovery } from '../engine/station-cloud.js';
import { radioInventory } from '../game/badges.js';
import { fmtIp } from '../engine/ipv4.js';
import { circuitRate, pollReport, POLL } from '../engine/operations.js';

const sw = 'DIST-SW-B', edge = 'EDGE-RTR', core = 'CORE-SRV', app = 'CLINIC-APP';
const ospf = 'show running-config | section router ospf';
const lease = /IPv4 Address|Autoconfiguration IPv4|Default Gateway|DHCP Server/;
const status = /Service:|Active:|^●/;
const port = /^Port\s|^Gi0\/2\s/;
const inside = /interface Gigabit|encapsulation|ip address|ip helper|ip nat inside|ipv6 address|ipv6 nd/;
const state = ok => ok ? 'yes' : 'no';

function consoleReading(e, device, line, keep) {
  const session = createSession(e,device);
  if (session.os==='ios') execute(e,session,'enable');
  const {lines} = execute(e,session,line);
  const text = lines.filter(l=>typeof l==='string' && l.trim() && (!keep || keep.test(l)))
    .map(l=>l.trim().replace(/ +/g,' ')).join('\n');
  return { instrument:device+'  /  '+line, text };
}

function consoleTest(e,f) {
  const {params:p} = e.s;
  const vlan = p.vlans.clinic;
  const clinic = net(p,'clinic',1);
  if (f.id === 'server-mask') {
    const staff = fmtIp(e.s.clinicPlan.staff);
    return {...consoleReading(e,app,'ip route get '+staff),
      prompt:'The staff laptop is on a different VLAN. Does this reply go through '+clinic+' or does the server expect a neighbor on its own link?'};
  }
  const iface = 'show running-config interface g0/1.';
  const tests = {
    'port-shut':[sw,'show interfaces g0/2',/^Gigabit|line protocol|duplex,/i,
      'Is this port waiting for a signal, or did an operator disable it? Read the first line.'],
    'wrong-access-vlan':[sw,'show interfaces status',port,
      'The ward is in the clinic network. Does the port place untagged frames in VLAN '+vlan+'?'],
    'trunk-pruned':[sw,'show interfaces trunk',null,
      'Find VLAN '+vlan+' in the allowed list on both uplinks. Can the ward use the spare if the forwarding path fails?'],
    'helper-missing':[edge,iface+p.vlans.staff,inside,
      'A new staff lease must come from '+net(p,'clinic',10)+'. Which line here forwards the broadcast off this LAN?'],
    'dhcp-stopped':[core,'systemctl status isc-dhcp-server',status,
      'Which line tells you whether the DHCP server can answer a new client right now?'],
    'dhcp-bad-router':['STAFF-LAPTOP','ipconfig /all',lease,
      'The staff router is '+net(p,'staff',1)+'. Did the server give the laptop the correct next hop?'],
    'dns-stale':['DISPATCH-01','nslookup clinic.ops.example',null,
      'The resolver address appears first. Does the answer point to the clinic server at '+net(p,'clinic',20)+'?'],
    'named-stopped':[core,'systemctl status named',status,
      'A host can be reachable with its resolver stopped. Is the name service running?'],
    'default-route':[edge,'show ip route 0.0.0.0',null,
      'The provider gateway is 198.51.100.1. Does the forwarding table contain a usable default?'],
    'nat-inside-missing':[edge,iface+vlan,inside,
      'What tells this router to translate a clinic source when it crosses the public edge?'],
    'acl-dns':[edge,'show ip access-lists GUEST-IN',null,
      'Read the lines in order. Which one matches a UDP request to '+net(p,'clinic',10)+' on port 53 first?'],
    'stp-off':[sw,'show spanning-tree vlan '+vlan,/spanning tree|Gi0\/2[34]|instance|VLAN/i,
      'Is there a spanning tree for this VLAN? Which redundant path can stay blocked until needed?'],
    'duplex':[f.ctx.where?.[0],'show running-config interface '+f.ctx.where?.[1],/interface Gigabit|speed |duplex |description/i,
      'The peer auto-negotiates. Does this end force a speed and duplex? This console omits default settings from the running configuration.'],
    'nginx-stopped':[app,'systemctl status nginx',status,
      'Which line explains why a successful ping can be followed by a refused web request?'],
    'server-gateway':[app,'ip route',null,
      'Replies to remote staff should go via '+clinic+'. Follow the default route back from the server.'],
    'ra-suppressed':[edge,iface+vlan,inside,
      'Can a new dispatch client learn a default router and prefix through router advertisements?'],
    'ipv6-default-route':[edge,'show ipv6 route',/::\/0|FFFF:1::/i,
      'What address follows the IPv6 default? Compare it to the provider in IPAM. A route can point at a silent neighbor.'],
    'ipv6-acl-nd':[edge,'show ipv6 access-list',null,
      'Can neighbor advertisements and solicitations reach the edge before the explicit deny? Keep unsolicited web connections out.'],
    'ospf-area-mismatch':['BRANCH-RTR',ospf,null,
      'The other end of this WAN is in area 0. Does the line matching the /30 link put both neighbors in the same area?'],
    'ospf-passive-wan':[edge,ospf,null,
      'The private WAN is Gi0/3. Find the exception that lets this link send OSPF hellos while ordinary LANs stay passive.'],
    'ospf-stale-static':[edge,'show ip route',/^(O|S)\s/,
      'Read the first letter beside the branch prefix. Did a temporary static route win over the learned route?'],
    'ospf-network-gap':[edge,ospf,null,
      'Which network statement matches the clinic interface '+clinic+' so the branch can learn a return path?'],
    'management-console':[edge,'show startup-config | include transport input',null,
      'What remote transport will still be available after a reboot? Use the local console while the remote path is down.'],
  };
  const spec = tests[f.id];
  if (!spec) return;
  const [d,line,keep,prompt] = spec;
  return {...consoleReading(e,d,line,keep),prompt};
}

function wireless(cell) {
  const c = cell.config, {link} = evaluateRadio(cell);
  return { instrument:'M → Wireless  /  Kiosk',
    text:[c.ssid+' · '+c.mode, 'Channel '+c.channel+' · '+c.width+' MHz',
      link.reason || 'Associated', link.air.busy+'% busy · '+link.effective+' Mb/s payload'].join('\n'),
    prompt:'The kiosk needs HMN-Guest with WPA2. New clients need WPA3. Can it join, and if so is busy time at or below 35%?',
    apply:'On the Wireless controller set '+c.ssid+', '+c.mode+', channel '+c.channel+' at '+c.width+' MHz. Apply, then repeat the client and portal checks.' };
}

function plant(e,f) {
  const {fiber,outlets} = e.s.plant;
  if (f.id==='handset') {
    const power = consoleReading(e,sw,'show power inline',/^Interface\s+Admin|^Gi0\/6\s/);
    const data = consoleReading(e,sw,'show interfaces g0/6',/line protocol/);
    return {instrument:power.instrument+'  +  show interfaces g0/6',text:power.text+'\n'+data.text,
      prompt:'Look for both power delivery and a live data circuit. Which one is missing on the handset port?'};
  }
  if(f.id==='reserve-load') {
    const r = batteryReport(e,outlets);
    return {instrument:'M → Plant  /  UPS',prompt:'Which critical load is on mains? Check peak watts and VA against 200 W and 300 VA, then check for 30 minutes of runtime.',
      text:['Off battery · '+(r.missing.map(m=>m.name).join(', ')||'no critical loads'),
        'Peak · '+r.peakW+' W / '+r.peakVA+' VA','Steady load estimate · '+r.minutes+' min'].join('\n')};
  }
  const {outward:a,inward:b} = fiberReport(fiber);
  const margin = d => d.margin===null ? 'no reading' : d.margin+' dB spare';
  return {instrument:'M → Plant  /  Fiber meter',
    prompt:'This is a '+fiber.strands+'-strand OS2 circuit. Does each transmitter face a compatible receiver with at least 3 dB to spare?',
    text:[a.src.type+' → '+a.dst.type, 'Rack to carrier · '+margin(a),'Return · '+margin(b), a.issue || b.issue || 'Both directions within limits'].join('\n')};
}

function badges(e) {
  const {config:c,phase} = e.s.badges;
  const b = badgeChecks(e), cert=BUNDLES[c.bundle];
  const read = (prompt,...lines) => ({ instrument:'M → Access  /  Audit', prompt, text:lines.join('\n') });
  if (phase===0) return read('Does each RADIUS message reach its own listener?',
    'Authentication · UDP '+c.auth+' · reply '+state(b.login),'Accounting · UDP '+c.acct+' · receipt '+state(b.account));
  if (phase===1) return read('Reception needs only the rota. Ward staff need rounds too. Who has excess or missing access?',
    'STAFF-LAPTOP · '+ROLES[c.staff],'NURSE-STATION · '+ROLES[c.nurse],b.detail);
  if (phase===2) return read('Can the missing badge or its existing session still work? Are both replacement factors of different types?',
    'Revoke · '+SCOPES[c.revoked],'End session · '+SCOPES[c.closed],FACTORS[c.factors],b.detail);
  if (phase===3) {
    const radio=radioInventory(e)[1];
    return read('Only HM-21 belongs here. Match the spare’s wired address to the switch table. Will cutting the uplink also stop this separately powered radio?',
      radio.tag+' · '+radio.uplink,'ACCESS-SW · '+radio.port,'Isolated · '+state(b.isolated),'On air · '+state(radio.air));
  }
  return read('Does the current bundle cover clinic.ops.example, chain to District CA and remain within its validity period?',
    c.bundle+' · '+cert.name,cert.issuer,cert.expired?'Expired':'Within dates',b.error||'Trusted for this name');
}

function cloud(site) {
  const c = site.config, p = pool(site), r = recovery(c);
  const read = (prompt,...lines) => ({ instrument:'M → Cloud  /  Service check', prompt,text:lines.join('\n') });
  if (site.phase===0) return read('How many selected workers can serve real requests? Check the readiness probe separately from the request port.',
    'Probe · '+c.probe+' '+c.path,'Requests · '+c.target, p.serving+' of '+p.picked+' admitted workers serving');
  if (site.phase===1) return read('Can private workers use the vendor-approved source 198.51.100.42 while keeping inbound public access off?',
    c.privateRoute+' → '+c.publicRoute, 'Vendor sees · '+(p.source.source || 'no request'), 'Worker · '+c.mapWorker);
  if (site.phase===2) return read('Only 10.62.16.0/24 and 10.62.17.0/24 need the catalog. Which addresses and destination ports do the replies need?',
    c.peer+' · '+c.grant,'Reply ports · '+c.reply,'Both workers · '+state(p.peer.east.ok && p.peer.west.ok),'Adjacent prefix included · '+state(p.peer.adjacent.route));
  if (site.phase===3) return read('Can either hall serve 250 requests/s on its own with at most seven workers in total?',
    c.east+' east + '+c.west+' west', 'East alone · '+pool(site,'west').capacity+' requests/s',
    'West alone · '+pool(site,'east').capacity+' requests/s');
  return read('Can every client recover in 120 seconds with at most five minutes of lost work? Consider a transfer just before the next copy.',
    c.standby+' · '+c.records, 'Promotion · '+r.promotion+' s', 'Cache · '+c.ttl+' s', 'Moved families · '+r.seconds+' s maximum','Copy interval · '+c.interval+' min');
}

function monitoring(e) {
  const o = e.s.ops, {samples,traps,rate,threshold,ok} = pollReport(e);
  const capacity = circuitRate(o);
  const count = n => n.toLocaleString('en-US');
  return {
    instrument:'M → Operations  /  Interface monitor',
    prompt:'The alert belongs at 85% of the contract. Which part of this reading can you trust for an outbound traffic report?',
    text:['Poll · UDP '+o.port+' · '+o.counter,
      samples ? samples.map(count).join(' → ')+' octets in '+POLL+' s' : 'No poll reply',
      'Trap · UDP 162 · '+(traps ? 'received' : 'missing'),
      'Contract · '+capacity+' Mb/s · alarm at '+o.threshold+' Mb/s'].join('\n'),
    apply:ok ? 'On Operations select UDP 161 and ifHCOutOctets. Set the alarm to '+capacity+' × 0.85 = '+threshold+
      ' Mb/s. Apply and poll again. Here the counter rose by '+count(samples[1]-samples[0])+
      ' octets. Multiply by 8, then divide by '+POLL+' seconds and 1,000,000. File '+rate+' Mb/s and test a trap separately.' : '',
  };
}

export function ticketReading(e,f) {
  const reading = consoleTest(e,f);
  if (reading) return reading;
  if (f.id === 'snmp-poll') return monitoring(e);
  if (f.id.startsWith('wifi-')) return wireless(e.s.wlan);
  if (e.s.plant) return plant(e,f);
  if (e.s.badges) return badges(e);
  if (e.s.cloud) return cloud(e.s.cloud);
  throw new Error('Missing Night Shift reading for '+f.id);
}
