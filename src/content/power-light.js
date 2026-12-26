import { cli } from './faults.js';
import { parseIp } from '../engine/ipv4.js';
import { fiberReport } from '../engine/plant.js';
import { beginPlant, changePlant, handsetReady } from '../game/plant.js';

const backup = 'curl -6 https://backup6.example.net/health';
const sw = 'DIST-SW-B', inline = 'show power inline';
const door = 'ping 10.42.40.70';
export const RESTORE_POE = ['interface g0/6','power inline auto','end'];

const measure = (title, test, how) => ({ title, test, where:'PATCH', how,
  match: e => e.type === 'plant-test' && e.ok && e.test === test });
const meter = measure('Measure both ends','meter','Read the spare margin at both receivers. Each needs 3 dB.');
const trace = measure('Take a new trace','trace','No connector should lose more than 0.5 dB on this run.');
const upload = { title:'Upload from CORE-SRV', where:'CORE-SRV', cmd:backup,
  how:'Check the offsite health endpoint over IPv6. Look for uploads accepted.',
  match:e => e.type === 'http' && e.host === 'CORE-SRV' && e.url === backup.slice(8) && e.status === 200 };
const call = { title:'Place a test call', where:'VOIP-PHONE', how:'At the Ward B dispatch phone, press Test call. Listen for a clear connection with a score of 4 or higher.',
  match:e => e.type === 'voip-test' && e.mos >= 4 };
const poe = { title:'Check the 7 W allocation', where:sw, cmd:inline, how:'Look for auto, on and 7.0 W on Gi0/6.',
  match:e => e.type === 'show' && e.host === sw && e.what === 'power' };
const echo = { title:'Test the door from dispatch', where:'DISPATCH-01', cmd:door, how:'Ping the door controller from dispatch. This checks its present path on mains.',
  match:e => e.type === 'ping' && e.host === 'DISPATCH-01' && e.ip === parseIp('10.42.40.70') && e.ok };
const drill = measure('Rehearse mains loss','mains','Check the camera count, call and door on the rehearsal copy as well as the runtime estimate.');
const carrier = { label:'Light reaches both receivers and the WAN handoff is up', check:e => e.linkStatus('wan').up };
const margin = { label:'Both directions have at least 3 dB spare', check:e => fiberReport(e.s.plant.fiber).ok };
const service = { label:'Clinic backup works over IPv6', check:e => e.s.flowState.backup.ok };
const speech = { label:'Ward B can reach dispatch with clear audio', check:e => e.s.flowState.voice.metric?.mos >= 4 };
const phone = { label:'Ward B phone has power and a data link', check:handsetReady };

export const POWER_LIGHT = [
  {
    title:'THE OTHER END', code:'MEDIA · OPTICAL REACH', primer:'F61', objectives:['1.1','1.5','2.4','5.2','5.5'],
    brief:'Records still open inside the clinic. The backup and the public line went dark together during a change at the provider handoff.',
    task:'Restore the gigabit circuit over 2.5 km of OS2. Check both receive levels, then prove the clinic can upload.',
    prompt:'EDGE-RTR plugs into a media converter with a short copper lead. Which specification would explain why replacing a module at the converter took down more than one service?',
    inspect:['EDGE-RTR','show interfaces g0/0','Read the handoff at the router'],
    observation:'The Ethernet port is down. These converters pass an optical fault to the copper side. Read the plug-in modules before changing routes.',
    problem:'A short-range multimode SX unit faced a single-mode LX unit across an OS2 run.',
    why:'A small form-factor pluggable (SFP) module converts between electrical and optical signals. Check line rate, fiber type, light wavelength and supported distance at both ends. A matching connector alone tells you very little.',
    adjust:'Fit 1000BASE-LX in both the rack and the carrier converter. Keep the existing crossed pair.',
    tryIt:'Compare the module cards with the cable record, then read transmit and receive power in both directions.',
    goals:[carrier,margin,service], tests:[meter,upload], win:'Offsite storage is accepting the backlog again.',
  },
  {
    title:'THE DIM STRAND', code:'POLARITY · OPTICAL LOSS', primer:'F13', objectives:['1.5','2.4','5.2','5.5'],
    brief:'The new duplex jumper fits. The converters still report no signal. A crew also found an uncapped connector near the first cabinet.',
    task:'Recover both directions. Find the excessive loss event and leave at least 3 dB spare at each receiver.',
    prompt:'A duplex link needs a transmitter facing a receiver. If reversing the strands brings up both lights, what would still reveal a marginal connection?',
    observation:'The rack transmitter faced the carrier transmitter. Once crossed, the rack-to-carrier path lost 10.4 dB. The return path lost only 3.4 dB.',
    problem:'The two strands were reversed and the outgoing connector at 30 m had excess loss.',
    why:'A meter reports received power in dBm. Subtract the receiver sensitivity in dBm for the remaining margin in dB. An optical time-domain reflectometer (OTDR) locates changes in loss by distance. A link near its limit can work today and fail after another small loss.',
    adjust:'Cross the pair. Take a trace from Rack C. Ask the crew to isolate and clean the connection at 30 m. Measure and trace again.',
    tryIt:'Compare the signal after crossing with the minimum and the 3 dB site allowance. Find the largest step on the trace.',
    goals:[carrier,margin,service], tests:[trace,meter,upload], win:'The splice crew can leave. The connector is clean and both receivers have headroom.',
  },
  {
    title:'ONE STRAND LEFT', code:'WAVELENGTH DIVISION', primer:'F50', objectives:['1.5','1.6','2.4','5.2'],
    brief:'Street work has left one usable strand to the exchange. A technician fitted two identical single-fiber modules. The dispatch phone lost its outside line.',
    task:'Build a bidirectional gigabit link on one OS2 strand and test the dispatch call.',
    prompt:'Both single-fiber units can transmit. What has to match for light sent at 1310 nm to be useful at the other end?',
    observation:'Both modules transmitted at 1310 nm and listened at 1490 nm. Neither receiver could read the other transmitter.',
    problem:'Two upstream modules were installed instead of one complementary pair.',
    why:'Bidirectional optics separate directions by wavelength on one strand. Compare the transmit wavelength at each end with the other end’s receive wavelength. On this run one BX10-U and one BX10-D work in either orientation.',
    adjust:'Leave BX10-U in the rack and fit BX10-D at the carrier, or reverse both roles.',
    tryIt:'Follow the two wavelength arrows. Check the receiving filter at the end of each arrow.',
    goals:[carrier,margin,speech], tests:[meter,call], win:'The desk has clear two-way audio on a single strand.',
  },
  {
    title:'A DARK HANDSET', code:'POWER OVER ETHERNET', primer:'F14', objectives:['1.2','2.2','2.4','5.2','5.5'],
    brief:'The nurse station is online. The desk phone next to it has no display. It gets both data and power over one cable.',
    task:'Restore power on DIST-SW-B Gi0/6. Check how much the switch allocates and make a call.',
    prompt:'The data port is enabled. Which reading distinguishes a cable fault from a switch that was told never to supply power?',
    inspect:[sw,inline,'Read the inline power table'],
    observation:'The Admin column said never. The switch had watts to spare but never offered power on Gi0/6.',
    problem:'An old port policy disabled power to the desk phone.',
    why:'With Power over Ethernet (PoE), the switch detects a compatible powered device before supplying power. The switch reserves 7 W for this class 2 phone. That figure includes cable allowance and can differ from the power the phone draws.',
    adjust:'At DIST-SW-B use enable, configure terminal, interface g0/6, power inline auto and end.',
    tryIt:'Compare show interfaces status with show power inline. Look at Admin, Oper, Class and the switch budget.',
    goals:[phone,speech], tests:[poe,call], win:'The phone has power. Dispatch heard the whole call.',
  },
  {
    title:'THIRTY MINUTES', code:'UPS · TRANSFER DRILL', primer:'F15', objectives:['2.4','3.1','3.3','5.4'],
    brief:'The building will transfer to emergency power this morning. The door controller is still on a wall outlet, and a printer shares the Ward B battery.',
    task:'Protect the sector switch, camera aggregator and door for 30 minutes. Stay under both UPS limits on startup. Prove it on a rehearsal copy.',
    prompt:'The uninterruptible power supply (UPS) can run the steady load. Why check watts and volt-amperes again at transfer?',
    observation:'A printer requested 405 VA on startup. Even without the printer, the display used energy the door and cameras needed.',
    problem:'The protected outlets omitted the door and carried avoidable startup and continuous loads.',
    why:'Watts measure real power. Volt-amperes measure apparent power. Stay below both ratings, even at startup. Usable watt-hours divided by steady watts gives hours in this exercise. Real UPS runtime also depends on load, temperature and battery condition.',
    adjust:'Protect the switch, camera aggregator and door. Leave the printer and display on mains. The clock is optional if the runtime still meets the target.',
    tryIt:'Move the printer first. Compare the new peak with the new runtime. Check which equipment still has no emergency supply.',
    goals:[{ label:'All critical devices protected for 30 minutes within both ratings', check:e => e.s.flowState.reserve?.ok }, phone, speech],
    tests:[drill,echo], win:'Door control, cameras and dispatch passed the transfer rehearsal.',
  },
].map((item, phase) => ({ ...item, phase, id:'M' + (41 + phase) }));

export function repairPlant(eng) {
  const { phase, fiber } = eng.s.plant;
  if (phase < 2) {
    if (fiber.rack !== 'LX') changePlant(eng,'rack','LX');
    if (fiber.carrier !== 'LX') changePlant(eng,'carrier','LX');
    if (!fiber.crossed) changePlant(eng,'crossed');
    if (fiber.soiled) changePlant(eng,'clean',30);
  } else if (phase === 2) {
    changePlant(eng,'rack','U');
    changePlant(eng,'carrier','D');
  } else if (phase === 3) cli(eng)(sw,'enable','configure terminal',...RESTORE_POE);
  else for (const key of ['doors','print','screen']) {
    if (eng.s.plant.outlets[key] !== (key === 'doors')) changePlant(eng,key);
  }
}

export function plantMission(plant) {
  const { id,title,code,brief,task,goals,tests,adjust,tryIt,problem,observation,why } = plant;
  return {
    id,title,code,brief,plant,goals,act:7,station:'map',radioStart:brief,radioWin:plant.win,
    task:task + ' Use M → Plant or the service wall.', objectives:[...plant.objectives,'5.1'],
    setup:eng => beginPlant(eng,plant.phase),
    constraints:[{ label:'Keep other district services online', check:e => e.s.plant.baseline.every(id => e.s.flowState[id]?.ok) }],
    evidence:tests.map(t => ({ label:t.cmd ? t.where + ' · ' + t.cmd : t.title, match:t.match })),
    hints:[plant.prompt,tryIt,adjust + ' Repeat the checks after your last change.'],
    debrief: { failure:problem,evidence:observation,fix:adjust,why,real:[
      plant.phase < 3 ? 'Compare the optic data sheets, cable record and receiver readings. Have a qualified crew isolate and verify a dark fiber before opening any connector.' :
        plant.phase === 3 ? 'Check the switch budget, the device class and the power available after cable loss.' :
          'Compare the measured peak load with both inverter ratings. Check the manufacturer’s runtime chart and use an approved maintenance window.',
      ...(plant.inspect ? [plant.inspect[1]] : []),...tests.filter(t => t.cmd).map(t => t.cmd),
    ],pitfalls:[tryIt] },
    reference(eng) { repairPlant(eng); eng.advance(3); },
  };
}
