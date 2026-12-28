import {serviceMission,deskTest} from './service-wall.js';
import {AUDIO_URL,measurements} from '../engine/platform-voices.js';
import {beginAudio,deployAudio} from '../game/platform-voices.js';

const kiosk='GUEST-KIOSK',desk='DISPATCH-01';
const check=(...args)=>deskTest('audio-test',...args);
const transcript=(where,family,line='04')=>({
  where,cmd:'curl -'+family+' -i '+AUDIO_URL,
  how:'Read the passenger transcript over IPv'+family+'. Check line '+line+', three receivers in each hall and captions.',
  match:e=>e.type==='http' && e.host===where && !e.insecure && e.url===AUDIO_URL &&
    (e.family??4)===family && e.status===200 && e.transcript && e.board?.region==='PORTAL' &&
    e.board.audio?.line===line && e.board.audio.east===3 && e.board.audio.west===3 && e.board.audio.captions,
});
const lobby=transcript(kiosk,4),dispatch=transcript(desk,6);
const live={label:'The live transcript confirms three speakers per hall',check:e=>e.s.flowState.announcements.transcript};
const goal=(label,...keys)=>({label,check:e=>{
  const r=measurements(e.s.announcements);
  return keys.every(k=>r[k].ok);
}});
const speakers=check('speakers','Sample six speakers','Compare the six decoders with the two caption displays.');

export const PLATFORM_VOICES=[
  {
    title:'SIX SPEAKERS, ONE LINE',code:'UNICAST · BROADCAST · MULTICAST',primer:'F43',objectives:['1.4','1.7','5.4'],
    brief:'The first train is on the board. A porter hears the Data Quay call break up in both halls. Each speaker sounded fine when tested alone.',
    task:'Deliver line 04 to all six speakers on the 10 Mb/s trunk. Keep captions working and audio packets off both ticket desks.',
    prompt:'Six decoders need the same 2 Mb/s call. Which method sends one copy down the shared link and lets the switch forward it only to subscribers?',
    inspect:[kiosk,lobby.cmd,'Read the passenger transcript'],
    observation:'The caption text arrived, but none of the six decoders received a complete announcement.',
    problem:'The encoder sent six individual streams. Its multicast preset pointed at a different service and used the control port for audio.',
    why:'Unicast sends a separate copy to each listener. Broadcast reaches every port in the local VLAN. The 239.0.0.0/8 range is for administratively scoped IPv4 multicast. IGMP snooping lets a switch learn which ports need each group. Each decoder still expects audio on a specific UDP port.',
    fixTitle:'Trace one announcement',
    walkthrough:'Compare trunk demand with the limit. Try a delivery method that sends one copy. Match the group in the register. If frames arrive but playback fails, compare the UDP ports. Check both ticket desks.',
    adjust:'Use Multicast to 239.42.2.4 on UDP 5004 for Data Quay. One 2 Mb/s program plus 1 Mb/s of captions fits the trunk.',
    tryIt:'Compare Broadcast and Multicast at the desk ports. Both can give passengers a complete call, but only the subscribed group keeps the desks quiet.',
    real:'Compare the encoder destination, group reports and switch egress counters. Check a port that has no listener as well as the receiver.',
    goals:[goal('All six decoders play, both desk taps stay quiet','speakers','taps'),live],
    tests:[speakers,check('taps','Read both desk taps','Check for unwanted copies while the program is playing.'),lobby],
    win:'The porter hears the entire call for Data Quay. Neither ticket desk received the stream.',
  },
  {
    title:'THE WEST HALL',code:'ACCESS VLAN · TAGGED TRUNK',primer:'F07',objectives:['2.2','5.3'],
    brief:'A contractor moved speaker W3 and replaced the West switch. The caption strip still shows track two. Passengers in West can see the call but cannot hear it.',
    task:'Restore audio in West, including the moved decoder. Carry captions across the same cable and keep the workshop VLAN local.',
    prompt:'A caption frame crossed the trunk on VLAN 12. Does that tell you whether the same cable carries tagged audio on VLAN 42?',
    inspect:[desk,dispatch.cmd,'Compare East and West receiver counts'],
    observation:'East still heard the call. The West caption strip worked, but no West speaker received audio.',
    problem:'The West trunk carried only VLAN 12. W3 also used an access port in the workshop VLAN.',
    why:'A trunk can carry several VLANs over one cable. Its allowed list filters each tag separately. At the edge, an access port presents one VLAN to an untagged decoder. A working trunk cannot correct the VLAN at the final port.',
    fixTitle:'Separate the shared path from W3',
    walkthrough:'Trace the two approved tags through West. Read the individual decoder results after changing the trunk. Check the access VLAN on any remaining silent port.',
    adjust:'Permit 12 and 42 on the West trunk. Assign W3 to access VLAN 42. Keep the workshop tag 99 off that link.',
    tryIt:'Repair only the trunk and sample the speakers. If W1 and W2 return, follow W3 from the last switch to its jack.',
    real:'Check both ends of a trunk and the mapped access ports. Send an approved test frame and confirm that an excluded VLAN stays outside the link.',
    goals:[goal('Only tags 12 and 42 cross and W3 hears the call','tags','speakers'),live],
    tests:[check('tags','Probe three tags','Send tagged test frames and read the far end of the West trunk.'),speakers,dispatch],
    win:'The last speaker above the West doors joins the call. Workshop traffic stays in the workshop.',
  },
  {
    title:'AFTER THE CHIME',code:'IGMP · MEMBERSHIP AGING',primer:'F35',objectives:['1.4','3.2','5.3'],
    brief:'The opening chime reaches every platform. Later the calls disappear. Switching off W3 for cleaning also silences the two working speakers beside it.',
    task:'Keep valid memberships fresh. When W3 leaves, keep the other five speakers playing and both ticket desks clear.',
    prompt:'A leave message arrives on a switch uplink shared by three receivers. What must the switch find out before removing that uplink from the group?',
    inspect:[kiosk,lobby.cmd,'Take an opening sample'],
    observation:'All six receivers heard the opening sample. It says nothing about what happens after memberships expire or a listener leaves.',
    problem:'No querier refreshed the audio VLAN. Immediate leave removed a shared uplink while two listeners still needed it.',
    why:'The Internet Group Management Protocol (IGMP) lets IPv4 listeners report which groups they want. A querier solicits fresh reports. A snooping switch learns from those messages. Removing an entire uplink on one leave can strand other receivers behind it.',
    fixTitle:'Watch two changes over time',
    walkthrough:'Compare the group table just after startup with a later sample. Then watch a single receiver leave. Test group forwarding at a desk with no listener.',
    adjust:'Run the querier on VLAN 42, select Snoop, and use Check group before pruning West. The remaining listeners answer the membership check.',
    tryIt:'Run the aging test and the leave test separately. Flooding may restore sound, so check the desk copies on each result.',
    real:'Check the querier address, VLAN, report timers and membership table. Use immediate leave only where an individual port cannot hide another listener.',
    goals:[goal('Memberships survive aging and a shared-port leave','age','leave'),live],
    tests:[check('age','Advance to 95 s','On a copy, keep every speaker joined. Look beyond the initial 90-second lifetime.'),
      check('leave','Disconnect W3','On a fresh copy, W3 leaves at 15 seconds. Check both halls one second later.'),lobby],
    win:'W3 goes quiet for the cleaner. The remaining five speakers carry the call past the next chime.',
  },
  {
    title:'EVERY WORD COUNTS',code:'QUEUEING · BURST LOSS',primer:'F33',objectives:['1.2','3.2','5.4'],
    brief:'An accessibility volunteer reports that the caption strip falls behind the voice whenever the station backs up a recording. The one-second average is below the line rate.',
    task:'Keep every voice and caption packet inside its 10 ms window. Deliver all 600 archive packets in the one-second rush test.',
    prompt:'The circuit averages 9 Mb/s on a 10 Mb/s link. Can a brief burst still force a caption to wait?',
    inspect:[desk,dispatch.cmd,'Sample the quiet line'],
    observation:'A quiet sample returned a complete announcement. It left the burst intervals untested.',
    problem:'The backup arrived in bursts ahead of the live traffic. The queue delayed time-sensitive packets and ran out of room.',
    why:'A shaper holds traffic at its source to smooth bursts. A priority queue chooses what crosses a busy link first. Neither adds bandwidth. Give both time-sensitive classes a place at the front and check how much of the archive actually arrived.',
    fixTitle:'Compare delay with throughput',
    walkthrough:'Inspect one burst and the backlog it leaves. Protect the two live classes and try a lower archive rate. Check the archive total after every change.',
    adjust:'Serve Audio + captions first. An archive shaper of 8 or 9 Mb/s fits the buffer while delivering all 600 packets. A 4 Mb/s limit misses the deadline.',
    tryIt:'Protect audio alone and read the caption count. Then lower the archive rate one step at a time and compare dropped packets with packets still at the sender.',
    real:'Use interval counters and queue statistics under representative load. Check end-to-end timing for each live class and throughput for the competing transfer.',
    goals:[goal('Zero late or missing live packets and all 600 archive packets','rush','archive'),live],
    tests:[check('rush','Time the live traffic','Read the late and dropped counters for both live classes during a burst.'),
      check('archive','Count backup packets','Check the entire second. A small queue can mean the transfer never left the source.'),dispatch],
    win:'The platform change appears as it is spoken. The archive has the whole recording.',
  },
  {
    title:'ONE VOICE ON TRACK THREE',code:'ACTIVE / STANDBY · FAILOVER',primer:'F46',objectives:['1.6','2.2','3.3','5.4'],
    brief:'The River Clinic train has moved to track three. A radio check lit both encoder lamps. Morning shift wants proof the next call will reach the nurses on the platform exactly once.',
    task:'Protect line 07 against a main encoder failure. Ignore one missed heartbeat. Restore voice and captions within four seconds of a real cut, with the workshop isolated.',
    prompt:'One heartbeat went missing while the main encoder kept sending audio. What would happen if a second encoder began the same announcement immediately?',
    inspect:[desk,'curl -6 -i https://board.example.net/departures','Confirm the current platform'],
    observation:'The board places the River Clinic service on track three. The live board alone cannot certify the standby path.',
    problem:'One missed heartbeat could start a second sender. The reserve used the previous group, the control port and a trunk that carried captions alone.',
    why:'A single delayed heartbeat can resemble failure. Promoting too early can put two senders on air. Waiting too long consumes the recovery window. After takeover, the reserve needs a complete path to the same listeners as the original encoder.',
    fixTitle:'Commission the reserve',
    walkthrough:'Use the two rehearsals to distinguish a missed heartbeat from a failed source. Account for every second and follow the reserve call through to both halls.',
    adjust:'Use group 239.42.3.7 on UDP 5004, allow tags 12 and 42, and wait for two or three missed heartbeats. Startup adds one second. Verify both drills before handing over.',
    tryIt:'Compare the active sender count during a transient gap with the first complete service after a cut. Check both the program and the caption path.',
    real:'Run approved tests for false takeover and genuine loss. Measure from the last good service to a usable receiver response and check for duplicate senders.',
    goals:[goal('One sender after a missed heartbeat and full recovery within 4 s','gap','cut'),live],
    tests:[check('gap','Miss one heartbeat','Keep the primary sending and drop one heartbeat on the copy. Check active senders.'),
      check('cut','Cut the main encoder','On another copy, remove the primary. Time the first usable call and check both halls.'),
      transcript(desk,6,'07')],
    win:'One voice calls the River Clinic train to track three. The nurse boards, the doors close, and morning shift takes the desk.',
  },
].map((t,phase)=>({...t,phase,id:'M'+(61+phase)}));

// Used for the comparison copy, canonical replays and tests. Never called
// by the wall controls, which accept the learner's own valid alternatives.
export function repairAudio(eng) {
  const plans=[
    {mode:'Multicast',group:'239.42.2.4',port:5004},
    {westTags:'12,42',westVlan:42},
    {querier:'VLAN 42',forward:'Snoop',leave:'Check group'},
    {priority:'Audio + captions',limit:8},
    {spareGroup:'239.42.3.7',sparePort:5004,spareTags:'12,42',misses:2},
  ];
  return deployAudio(eng,plans[eng.s.announcements.phase]);
}
export const announcementMission=serviceMission('announcements','Audio',11,beginAudio,repairAudio);
