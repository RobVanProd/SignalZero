import { remoteRun } from '../../field/remote.js';
import { result } from '../relief/tools.js';
import { point, guest, ward, phone, gate, records, observe, branch, b4, b6, wifiLease } from './probes.js';

const site = (name,index,why) => point(name,'Service wall  /  Remote instrument',why,e=>{
  const test=remoteRun(e).live.tests[index];
  return result(test.ok,test.label+' · '+test.reading);
});
const recordsUp=records();
export const RESPONSE = {
  M21:[wifiLease,guest,site('Check lobby airtime',1,
    'Access points that can hear each other on the same channel take turns. A DNS repair cannot remove that competition.')],
  M22:[recordsUp,ward,site('Verify a staff identity',0,
    'An access switch asks a central server before assigning a user role. A timeout means the exchange is incomplete. It tells you nothing about the password.')],
  M23:[gate,observe('Collect the camera feeds','cams',
    'Check what the recorder actually receives. The recorder sits on a different network from the cameras and depends on its assigned switch port.'),
  site('Fit the startup load',2,
    'On a cold start every powered device asks for power. Add the reservations and compare the total with the supply. Each port must also support its own device.')],
  M24:[gate,phone,site('Make a call during the copy',0,
    'Jitter measures variation in packet arrival time. A bulk transfer can fill a shared queue and delay some speech packets more than others.')],
  M25:[gate,observe('Reach the branch share','branch-share',
    'Test the remote host from a clinic desk. Forwarding needs a specific path to the branch and a route back to the clinic.'),
  site('Keep calls after a circuit cut',2,
    'A second circuit only helps when the policy can move a call to it. Test failure under load as well as normal operation.')],
  M26:[b4,b6,site('Let the private worker call out',1,
    'A private cloud worker initiates an outbound connection. Check that its next hop translates the source and can forward toward the internet.')],
  M27:[recordsUp,branch,site('Read a protected counter',0,
    'An SNMP manager needs matching security settings for a poll. Missing data cannot support a conclusion about link usage.')],
  M28:[b4,b6,site('Receive the returning handshake',1,
    'The server sends its reply to the client’s temporary port. A stateless filter checks this packet separately from the original connection request.')],
  M29:[b4,guest,site('Reach standby before timeout',2,
    'A client can reuse an old DNS answer until its cache expires. Measure the slowest client after failure, even if the authoritative answer is already correct.')],
  M30:[recordsUp,branch,site('Demonstrate a restore',3,
    'A discussion can check who is responsible. A timed recovery test proves whether staff can actually recover usable data within the contract.')],
};
