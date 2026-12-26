import { evaluateRadio, SURVEY } from '../engine/wireless.js';
import { disconnectSite } from '../field/remote.js';
import { lobbyCell, deployRadio } from '../game/wlan.js';
import { cli } from './faults.js';

const kiosk = 'GUEST-KIOSK', sw = 'ACCESS-SW';
export const ADAPTER = 'netsh wlan show interfaces';
export const PORTAL = 'curl https://portal.example.net/';

export const AIRWAVES = [
  {
    title: 'THE NAME ON THE GLASS', code: 'SSID · ASSOCIATION', primer: 'F19', objectives: ['1.2', '2.3', '4.1', '5.3'],
    brief: 'The installer has handed over the lobby access point. Its light is on. The kiosk reports disconnected and visitors cannot join the network advertised on the door.',
    task: 'Restore the advertised network. Let the managed kiosk use its saved WPA2 profile and keep WPA3 available to newer clients.',
    prompt: 'A powered access point can advertise a different network from the one a client remembers. Which connection has to exist before the kiosk can ask for an IP address?',
    failure: 'The controller advertised the setup network and required WPA3. The managed kiosk has a saved WPA2 profile for HMN-Guest.',
    observation: 'The wireless interface was disconnected. After joining the intended service, the kiosk can request a lease and make an HTTPS request.',
    why: 'A service set identifier (SSID) names the wireless network. A client must also agree on a security mode and authenticate. Transition mode allows an older WPA2 client and a newer WPA3 client on this network. The kiosk profile and keys are already provisioned.',
    experiment: 'Change the network name alone. Does the kiosk associate? Check the reason before changing the security mode.',
    fix: 'Select HMN-Guest and WPA2/WPA3 on the controller. Apply the settings.',
    repair: {},
    win: 'The name on the sign works again. The first visitors have joined.',
  },
  {
    title: 'FIVE BARS, NO SEATS', code: '2.4 GHz · AIRTIME', primer: 'F16', objectives: ['1.5', '2.3', '5.4', '5.5'],
    brief: 'The café and ticket office opened their shutters. Guests see a strong signal but the portal slows to a crawl. The old kiosk profile is still restricted to 2.4 GHz.',
    task: 'Find a clear channel. Keep the kiosk above 35 Mb/s of estimated payload with no more than 35% busy airtime.',
    prompt: 'A signal bar measures received power. What else would you need to know to predict how long a station waits to transmit?',
    failure: 'The guest AP and ticketing radio both used channel 1. Strong signals can still compete for a limited amount of time on the same channel.',
    observation: 'The kiosk stayed associated. The channel survey showed competing airtime on 1 and a second occupied block around 11.',
    why: 'Clients share airtime on the same channel. Partly overlapping channels can also damage transmissions and force retries. In this channel plan, 1, 6 and 11 give separate 20 MHz choices. A wider block can take in someone else’s radio.',
    experiment: 'Try channel 3 at 20 MHz and compare partial overlap with a clear 20 MHz channel. Watch the measured signal as well as the load.',
    fix: 'Use channel 6 with a 20 MHz width. Check busy airtime and usable payload after applying.',
    repair: { channel: 6, width: 20 },
    win: 'Guests are through. The café and the ticket office kept their radios.',
  },
  {
    title: 'THE WIDEST LANE', code: '5 GHz · BONDING', primer: 'F17', objectives: ['2.3', '5.4', '5.5'],
    brief: 'The new kiosk policy allows 5 GHz. The adapter reports a fast connection but clinic imaging is using part of the same spectrum. The public download fails its capacity check.',
    task: 'Deliver at least 100 Mb/s of estimated payload with no more than 35% busy airtime. Imaging must keep its channel.',
    prompt: 'Bonding combines neighboring channels. If the primary is clear but a secondary channel is occupied, what happens to an 80 MHz transfer?',
    failure: 'An 80 MHz channel occupied all four approved 5 GHz slots, including the live imaging channel. Changing just the primary left the same occupied block.',
    observation: 'The adapter reported the negotiated radio rate. The controller accounted for overhead, occupied airtime and retries. A single clear 20 MHz channel was too narrow here.',
    why: 'On this controller, 36 and 40 make one 40 MHz pair and 44 and 48 make the other. The primary tells a client where to start. Width determines the rest of the block. Usable application throughput can rise when the negotiated rate falls.',
    experiment: 'Compare 20, 40 and 80 MHz on the same primary. Which is the smallest clear block that can carry this load?',
    fix: 'Set a primary of 36 or 40 with a 40 MHz width. Both choices use the lower pair.',
    repair: { channel: 36, width: 40 },
    win: 'Imaging and the kiosk are both moving data.',
  },
  {
    title: 'HEAR ME BACK', code: 'SURVEY · POWER', primer: 'F18', objectives: ['2.3', '3.1', '5.4', '5.5'],
    brief: 'People queuing in the lobby can open the portal. The queue now reaches dispatch, past the glass. Test the return path as you walk. The street monitor must stay below its limit.',
    task: 'Set the AP power for two-way coverage. Record a live sample at the wall and at dispatch after applying the repair.',
    prompt: 'A phone transmits at 14 dBm here. Turning up the access point helps a phone hear it. Will that make the phone louder at the access point?',
    failure: 'Low AP transmit power left the far end of the queue outside the target. Maximum power would exceed the street limit and leave the return signal unchanged.',
    observation: 'At the desk the glass and distance reduced received power. Compare the two directions in dBm. The more negative number is the weaker signal.',
    why: 'A working conversation needs both directions. Transmit power minus path loss gives the received level in this model. A 3 dB increase roughly doubles power. Extra AP output cannot increase client output. The coverage thresholds belong to this site.',
    experiment: 'Preview the highest power. Compare the desk uplink and downlink, then check the street. Look for the lowest setting that passes all three.',
    fix: 'Use 14 dBm and retain a clear 40 MHz block. Take a reading at the wall and the dispatch desk. Use Quick travel if needed.',
    repair: { channel: 36, width: 40, power: 14 },
    payoff: { view: 'desk', title: 'The signal reaches dispatch both ways' },
    win: 'Dispatch can hear the queue. The street monitor remains within the agreed limit.',
  },
  {
    title: 'ON AIR, OFF LINE', code: 'RADIO · SWITCH · APPLICATION', primer: 'F07', objectives: ['1.1', '2.2', '2.3', '5.2', '5.4'],
    brief: 'A mobile clinic has set up next door. The kiosk is associated, yet the portal is gone. A switch handover happened at the same time. Clear the radio and wired path before opening the building.',
    task: 'Find the new clear 40 MHz pair. Check the separately powered AP’s wired port on ACCESS-SW. Repeat both walk readings and prove that the guest portal works without access to private services.',
    prompt: 'The wireless adapter can remain connected to a powered AP that has lost its Ethernet uplink. What would you check on each side of that bridge?',
    failure: 'The mobile clinic now occupies channel 36. The independently powered guest AP is still advertising, but its switch port was left administratively down.',
    observation: 'The Windows association report and the switch port status described different links. The clear bonded pair also moved with the neighboring radio.',
    why: 'The AP bridges wireless clients onto its wired network. A successful association proves a local radio relationship. The VLAN, lease, routed path, DNS and web service still have to work. Retest the application after the last change.',
    experiment: 'Compare the radio’s association state with the AP uplink reading. A channel change can never enable a disabled Ethernet port.',
    fix: 'On ACCESS-SW use enable, configure terminal, interface g0/6, no shutdown, end. On the controller use 44 or 48 at 40 MHz and 14 dBm. Repeat both readings, inspect the kiosk adapter and request the portal.',
    repair: { channel: 44, width: 40, power: 14 }, wired: true,
    win: 'Both sides of the bridge are carrying traffic. The lobby is open for the day.',
  },
].map((data, phase) => ({ ...data, phase, id: 'M' + (31 + phase), walk: phase >= 3 }));

export function tuneLobby(eng, item) {
  const good = lobbyCell(item.phase, item.repair);
  return deployRadio(eng, good.config);
}

const service = eng => {
  eng.evaluateFlows({ record: false });
  const f = eng.s.flowState;
  return !!(f.guest?.ok && !f.guest.degraded && f.isolation?.ok);
};
export function wirelessMission(item) {
  const { id, title, code, brief, task, prompt, why, failure, observation, experiment, fix, win } = item;
  return {
    id, title, code, brief, act: 5, station: 'map', radioStart: brief, radioWin: win, wireless: item, payoff: item.payoff,
    objectives: [...item.objectives, '5.1'],
    task: task + ' Use M → Wireless or the service wall. Check the adapter and the portal from GUEST-KIOSK after the repair.',
    setup(eng) {
      disconnectSite(eng);
      eng.evaluateFlows({ record: false });
      const cell = eng.s.wlan = lobbyCell(item.phase);
      cell.baseline = eng.s.flows.filter(f => eng.s.flowState[f.id]?.ok).map(f => f.id);
      if (item.wired) cli(eng)(sw, 'enable', 'configure terminal', 'interface g0/6', 'shutdown', 'end');
      eng.mutated('Commission lobby radio · ' + code, 'incident');
      eng.evaluateFlows({ record: false });
    },
    goals: [
      { label: 'Kiosk associates and modern clients retain WPA3', check: eng => evaluateRadio(eng.s.wlan).identity },
      { label: 'Airtime and payload meet the service limits', check: eng => evaluateRadio(eng.s.wlan).capacity },
      ...(item.walk ? [{ label: 'Two-way coverage, street limit respected', check: eng => evaluateRadio(eng.s.wlan).coverage }] : []),
      { label: 'Guest portal works and private services stay isolated', check: service },
    ],
    constraints: [{ label: 'Keep district services online', check: eng => eng.s.wlan.baseline.every(k => eng.s.flowState[k]?.ok) }],
    evidence: [
      ...(item.walk ? SURVEY.map(p => ({ label: 'Wireless · take a sample at ' + p.name, match: e => e.type === 'wlan-sample' && e.at === p.id && e.ok })) : []),
      { label: kiosk + ' · ' + ADAPTER, match: e => e.type === 'wlan-status' && e.host === kiosk },
      { label: kiosk + ' · ' + PORTAL, match: e => e.type === 'http' && !e.insecure && e.host === kiosk && e.status === 200 && /^https:\/\/portal\.example\.net\/?$/i.test(e.url) },
    ],
    hints: ['On the kiosk, run ' + ADAPTER + '. Compare the result with M → Wireless. ' + prompt, experiment + ' ' + observation,
      fix + ' At GUEST-KIOSK run ' + ADAPTER + ' and ' + PORTAL + '.'],
    debrief: { failure, evidence: observation, fix, why, real: [ADAPTER, 'ipconfig /all', PORTAL], pitfalls: [experiment] },
    reference(eng) {
      if (item.wired) cli(eng)(sw, 'enable', 'configure terminal', 'interface g0/6', 'no shutdown', 'end');
      tuneLobby(eng, item);
      eng.advance(4);
    },
  };
}
