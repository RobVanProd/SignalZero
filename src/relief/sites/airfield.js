// R61–R65. Channel plan, Antenna, Roaming, Control plane.
import { siteLab } from '../field.js';

export function airfield(n) {
  const { pick, rotated, read, plan } = siteLab(n);
  const blocks=[36,44,149,157], clear=blocks[n%4], width=pick([20,40,20]);
  const df=52, allowed=[...blocks,df].map(String);
  const bearing=30+20*n, floor=-92+n%3, p2p=n%2===0, pattern=p2p?'Panel':'Omni', tx=5+n%4;
  const antennas=['Omni','Panel','Dish'];
  const level=(c,degrees)=>{
    const half={Omni:180,Panel:30,Dish:6}[c.pattern],gain={Omni:3,Panel:11,Dish:17}[c.pattern];
    const delta=Math.abs((p2p?c.setting:0)-degrees)%360;
    const angle=Math.min(delta,360-delta);
    return (p2p?12:c.setting)+gain-(angle>half?30:0)-(p2p?88:tx+3-floor-20);
  };
  const names=rotated(['Halden-Staff','Hall-West','Visitor'],n);
  const radios=rotated(['A4','C6','E8'],n+1);
  const cell=s=>'02:11:00:00:03:'+s;
  const limit=-68+n%8, controller=n%2===1, tag=40+n;
  const aps=['Autonomous','Lightweight'];
  const site=plan('Dispatch','Bring up the roof radios',`Radio permit ${90+n}`,
    'The crew changes floors','Open the assigned channels, test both endpoints of the antenna pattern and carry a handset across the hall. Keep the visitor network separate.',
    ['Controller','Access point','Air link','Handset'],[
      {
        title:'The radar notice',points:'2.3.width 2.3.reg 2.3.g5 2.3.overlap 1.5.wifi 3.1.survey 5.5.wifi',
        caller:'The 5 GHz access point has to leave a DFS block. Fit the assigned channel into the remaining clear spectrum.',
        contract:`This site’s permit lists five possible block starts. The survey marks only ${clear} and ${clear+4} clear. Use ${width} MHz as agreed with the neighboring floor. DFS channel 52 is under a radar hold. Keep DFS active.`,
        idea:'A wider channel bonds adjacent 20 MHz slices. It may collide with neighbors even when its primary channel is clear. DFS is the 802.11h mechanism for detecting and avoiding radar where required.',
        walk:'Read all occupied slices. A 40 MHz assignment from the lower primary also uses the next channel four numbers up. Use only the local approved plan. Regulations vary by location.',
        fields:[['primary','Lowest 5 GHz channel',String(clear),String(df),allowed],['width','Channel width · MHz',String(width),'80',['20','40','80']]],
        tests:[
          read('Radar and occupancy','Survey · 802.11ac deployment','A cleared primary with no radar hold',c=>[Number(c.primary)===clear,
            [...blocks,df].map(k=>`${k} · ${k===clear?'clear pair':k===df?'radar detected, do not use':'occupied'}${+c.primary===k?' ← primary':''}`).join('\n'),
            'A radar hold rules out the affected channels even if no other access point appears there.']),
          read('Bonded slices','Spectrum mask','Match the signed bandwidth',c=>{
            // At 80 MHz, 44 and 157 sit inside a block rather than at its lower edge.
            const channel=Number(c.primary),mhz=Number(c.width);
            const base=mhz===80&&[44,157].includes(channel)?channel-8:channel;
            const slices=Array.from({length:mhz/20},(_,j)=>base+4*j).join(' + ');
            const mask=base===channel?slices:`${channel} cannot start this block\nContaining block ${slices}`;
            return [mhz===width&&base===channel,`${mhz} MHz · ${mask}\nAllocation ${width} MHz`,
              'Bonding uses fixed channel blocks. Check the assigned width, the lowest channel and the survey for each occupied slice.'];
          }),
        ],
        sketch:(c,{box,bar})=>box('Channel width',bar('Allocated',width,80,'MHz')+bar('Bonded',+c.width,80,'MHz',2)),
      },
      {
        title:'Aiming over the platforms',points:'2.3.antenna 2.3.p2p 2.3.infra 5.4.cover 5.4.wsig',
        caller:p2p?'Aim the directional bridge. The remote receiver moves between two survey points in one narrow sector.':'The service desk needs coverage in all directions without a directional null.',
        contract:`${p2p?`Receivers span ±30° from ${bearing}°. Need at least 8 dBi gain. Transmit power 12 dBm.`:`Clients surround the AP. Use the lowest transmit power that meets the target with an omni.`} Target SNR ≥ 20 dB. Site loss ${p2p?88:tx+3-floor-20} dB. The training pattern drops 30 dB outside the beam.`,
        idea:'A directional antenna concentrates gain into a narrower angle. An omni covers clients around a mast. Signal-to-noise ratio is the received level minus the noise level, both in dBm.',
        walk:'Check the service angles and compare half-width with required spread. The panel covers ±30°, the dish ±6°. Received level equals transmit power plus antenna gain minus losses. Check both extremes and keep power low enough to avoid unnecessary spill.',
        fields:[['pattern','Antenna',pattern,'Dish',antennas],p2p?['setting','Antenna bearing',bearing,bearing+55,0,359,'°']:['setting','Transmit power',tx,tx-3,1,20,'dBm']],
        tests:[
          read('Beam pattern','Antenna data card','Cover the intended angular spread and gain',c=>[c.pattern===pattern,
            `Omni 3 dBi · 360°\nPanel 11 dBi · 60°\nDish 17 dBi · 12°\nFitted ${c.pattern}`,
            'A high peak gain cannot compensate for a receiver outside the beam.']),
          read('Survey marks','Two extreme readings',p2p?'Both SNRs ≥20 dB':'Both SNRs ≥20 dB at minimum omni power',c=>{
            const d=p2p?30:90, center=p2p?bearing:0, levels=[level(c,center-d),level(c,center+d)];
            return [(p2p||c.setting===tx) && levels.every(db=>db-floor>=20),
              `${p2p?`Bearing ${c.setting}° · survey ${bearing}°`:`Power ${c.setting} dBm · site loss ${tx+3-floor-20} dB`}\nNoise ${floor} dBm\n`+levels.map((db,j)=>`${j?'East':'West'} ${db} dBm · SNR ${db-floor} dB`).join('\n'),
              'The omni has no preferred bearing in this model. The panel must face the sector. More power cannot widen a beam.'];
          }),
        ],
      },
      {
        title:'The moving handset',points:'2.3.bssid 2.3.essid 2.3.steer 2.3.g24 2.3.g5 5.4.roam',
        caller:'A handset leaves one radio cell and stops at the doorway. Carry the same authorized service into the next cell and steer only when 5 GHz can carry the call.',
        contract:`Keep the shared service name ${names[0]} and identical authentication. Entry radio ${cell(radios[0])}. Neighbor radio ${cell(radios[1])}. The new cell must use its own BSSID. Measured 5 GHz levels are ${limit} and ${limit-3} dBm. Steer the stronger sample only.`,
        idea:'A service name can span an extended service set. Each basic service set has its own BSSID. Steering encourages a client toward a band, but the client decides. The lab handset honors the request at or above your threshold.',
        walk:'Match the shared name across cells. Identify radios by BSSID. Choose a cutoff no higher than the first measurement and higher than the second. More negative dBm means weaker.',
        fields:[['ess','Service name on the neighbor',names[0],names[1],['Halden-Staff','Hall-West','Visitor']],['cut','Steer at or above',limit,limit-8,-85,-35,'dBm']],
        tests:[
          read('Roaming trace','Beacon comparison','Same authorized ESS and distinct BSSIDs',c=>[c.ess===names[0],
            `${cell(radios[0])} · ${names[0]}\n${cell(radios[1])} · ${c.ess}\n${c.ess===names[0]?'Service continues':'Service name changed'}`,
            'The two radio identifiers should differ. Copy the authorized service name and security profile across them.']),
          read('Band decision','Two recorded survey points','First uses 5 GHz, second stays at 2.4 GHz',c=>[c.cut<=limit&&c.cut>limit-3,
            [limit,limit-3].map(db=>`${db} dBm → ${db>=c.cut?'5 GHz':'2.4 GHz'}`).join('\n')+`\nRequest threshold ${c.cut} dBm`,
            'The client must have a usable uplink in either band. A threshold alone cannot guarantee a real roam.']),
        ],
      },
      {
        title:'Who provisions this radio?',points:'2.3.aptype 2.3.infra 1.5.wifi 2.2.dot1q',
        caller:'The replacement access point has power. Its advertised service still does not reach the staff network.',
        contract:`${controller?'A wireless controller must adopt the access point and own its profile.':'There is no controller or cloud service. A local administrator must maintain the profile on the radio.'} Staff tag ${tag}. 802.11ax clients join the AP in infrastructure mode.`,
        idea:'A lightweight AP depends on its controller for policy in this installation. An autonomous AP keeps the configuration locally. Client association and wired VLAN assignment need separate tests.',
        walk:'Inspect which control path is available. Match the AP type to that path. Trace an associated client’s service into the uplink VLAN.',
        fields:[['ap','Radio type',aps[+controller],aps[1-Number(controller)],aps],['map','Staff VLAN',tag,tag+1,1,4094]],
        tests:[
          read('Adoption state','Management profile','A supported manager owns the profile',c=>[c.ap===aps[+controller],
            `${c.ap} · ${controller?'controller policy required':'local configuration only'}\n${c.ap===aps[+controller]?'Profile installed':'No approved profile'}`,
            'The site’s management model determines where to change a profile.']),
          read('Client bridge','Test station and wired capture','Staff traffic enters assigned VLAN',c=>[c.map===tag,
            `Client associates · test frame has VLAN ${c.map}\nStaff service listens on ${tag}`,
            'An association confirms the radio exchange. Forwarding into the intended service still needs a matching VLAN.']),
        ],
      },
    ]);
  site.radioPlot={bridge:p2p,center:bearing,noise:floor,readPower:level};
  return site;
}
