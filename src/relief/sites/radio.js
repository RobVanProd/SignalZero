// R21–R25. Spectrum, a bidirectional survey, authentication and radio inventory.
import { fieldTools } from '../field.js';

export function radio(n) {
  const {pick,rotated,num,choose,meter,job,show,station}=fieldTools(n);
  const good=pick([1,6,11]), occupied=[1,6,11].filter(x=>x!==good), clutter=(n*2)%5;
  const aisle=pick(['Lift','Mural','Booth'],1), order=rotated(['Lift','Mural','Booth'],n+1);
  const power=12+clutter, rxEast= -63, paths={[order[0]]:[75+clutter,94+clutter],[order[1]]:[89+clutter,98+clutter],[order[2]]:[72+clutter,83+clutter]};
  const walk=c=>{
    const [loss,street]=paths[c.mount];
    return {down:c.watts-loss,up:11-loss,outside:c.watts-street,gap:Math.abs(c.watts-loss-rxEast)};
  };
  const servers=['ops.city.example','radio.city.example','voice.city.example'], realm=pick(servers,2);
  const issuers=['HMN-North','HMN-South','HMN-Depot'], ca=pick(issuers,1), alt=pick(servers);
  const portLabels=['F3','F5','F7','F9'], [rogue,west,east,desk]=rotated(portLabels,n*3+1);
  const prefix=`02:40:${(24+n).toString(16)}:09:`;
  const records=Object.fromEntries(portLabels.map((p,i)=>[p,prefix+'5'+i+':'+(22+n)]));
  const same='HMN-Call', normal=[west,east,desk], isolated=c=>c.close===rogue;
  const freq=ch=>2407+ch*5;
  const overlap=c=>occupied.filter(ch=>ch===c.ch);
  const trusted=c=>c.trust===ca && (c.server===realm||c.server==='Any');
  const site=station('Dispatch tower','Hear both sides',`Talk group ${40+n} · ${aisle} corridor`,
    'A call at the doors','A dispatcher walks from the west radio to the east radio during a call. Protect both directions and keep the walkway open.',
    [`2.4 GHz · 20 MHz radios on channels 1–11. Keep five channel numbers from each busy neighbor. East is ${occupied[0]}, the hall is ${occupied[1]}.`,
     `At the handoff the east AP reads −63 dBm. Keep west within 5 dB of east and at least −67 dBm at the handset. Hear the handset at −70 dBm or better. At the pavement allow no more than −80 dBm.`,
     `Approved authentication server ${realm} · issuer ${ca}. Match both. The peer ${alt} has a valid certificate from the same authority but has no approval here.`,
     `Inventory · west ${west}, east ${east}, dispatcher ${desk}. Match the radio identifier to the switch log. Disconnect the extra managed jack only. Public radios nearby are outside this network.`],
    ['Handset','West AP','Access switch','Call desk'],
    [
    job('Five numbers apart','2.3 5.4 5.5','At rush hour the new west cell and two neighboring cells compete for airtime.',
      'Channel numbers are 5 MHz apart here. A 20 MHz radio uses a band on both sides of the center frequency. This site adds separation for the channel edges. Two radios using exactly the same channel also share airtime.',
      'Draw the three centers at 1, 6 and 11. Put the two busy cells on that line first. Compare the nearest separation in MHz, including both neighbors.',
      [num('ch','West channel',good,n%2?occupied[0]:occupied[0]===11?10:occupied[0]+1,1,11)],
      [meter('Spectrum walk','Spectrum analyzer · three cells at 20 MHz','At least 25 MHz between the west center and each neighbor',c=>{
        const distances=occupied.map(k=>Math.abs(freq(k)-freq(c.ch)));
        return show(distances.every(d=>d>=25),`West ${freq(c.ch)} MHz\n`+occupied.map((k,i)=>`Ch ${k} · ${freq(k)} MHz · gap ${distances[i]}`).join('\n'),
          'The nearest channel number is insufficient. Check separation from both cells, including the one across the hall.');
      }),meter('Rush hour','Airtime recorder · simultaneous calls','West shares no congested channel with either neighbor',c=>{
        const near=overlap(c);
        return show(!near.length,`West · ch ${c.ch}\n`+occupied.map(ch=>`Ch ${ch} · ${ch===c.ch?'same busy channel':'different channel'}`).join('\n'),
          'Using a different channel removes this co-channel conflict. Adjacent channels can still overlap. Read the separation on the spectrum analyzer too.');
      })]),
    job('The handset speaks softly','2.3 5.4','The handset hears the access point. The dispatcher loses the answer at the doors.',
      'Signal at the receiver equals transmit level minus path loss. A louder access point (AP) helps a handset hear it. Only the handset transmits the reply. Moving an AP can help both directions.',
      'Subtract each route loss from the handset’s fixed 11 dBm. Choose a mounting point with enough reply signal, then set the AP output for the overlap and the pavement limit.',
      [choose('mount','AP mounting point',aisle,order[1],order),num('watts','AP transmit level',power,21,4,23,'dBm')],
      [meter('Walk the seam','Two-way survey · handset transmits at 11 dBm','West ≥ −67 · reply ≥ −70 · difference to east ≤ 5 dB',c=>{
        const w=walk(c);
        return show(w.down>=-67 && w.up>=-70 && w.gap<=5,`West ${w.down} dBm · reply ${w.up} dBm\nEast ${rxEast} dBm · gap ${w.gap} dB\nLoss to seam · `+order.map(k=>k+' '+paths[k][0]).join(' / ')+' dB',
          'A more negative level is weaker. Compare the reply separately, then check the difference between the two APs.');
      }),meter('Street survey','RF meter · outside the entrance','West at or below −80 dBm outside',c=>
        show(walk(c).outside<=-80,`${walk(c).outside} dBm on pavement\nLoss to street · `+order.map(k=>k+' '+paths[k][1]).join(' / ')+' dB',
          'Meeting the outside signal limit is a building requirement. Access control still needs authentication.'))]),
    job('Who answered the radio?','2.3 4.1 4.3','A managed handset must reach the right authentication server and reject an unrelated server with a valid certificate.',
      'During enterprise Wi-Fi authentication a client checks the certificate chain and the server identity. Trusting an issuer alone can allow another valid server with a different name.',
      'Read the approved issuer and full server name. Test the real service and the recorded alternate service. Denying both connections leaves the phones offline.',
      [choose('trust','Managed trust profile',ca,pick(issuers,n%2?0:1),issuers),choose('server','Allowed server name',realm,'Any',['Any',...servers])],
      [meter('Handset association','EAP-TLS client · approved test cell','Client accepts the approved server',c=>
        show(trusted(c),`${ca} · ${realm}\n${trusted(c)?'Server accepted':'Peer validation failed'}`,
          'The handset already has its own valid identity. This check isolates how it validates the server.')),
       meter('Name mismatch','Offline replay · other valid service','Client refuses the other service before joining',c=>{
         const admitted=c.trust===ca && (c.server==='Any'||c.server===alt);
         return show(!admitted,`${ca} · ${alt}\n${admitted?'Server accepted':'Identity refused'}`,
           'A rule for the exact approved name distinguishes the two services even when both chain to the same authority.');
       })]),
    job('One more radio than ordered','3.1 4.2 4.3 5.5','A walk log captured four signals near the call desk. The incident notes say someone tried to isolate a jack. Check which services are still active.',
      'The SSID is a network name. The BSSID identifies an individual radio. Use the on-site asset log to connect that identifier to a known wired switch port. A nearby transmitter may belong to somebody else.',
      'Match each radio on the survey to the port register. Leave the two approved APs and the call desk online. This rack records the radio identifier and the wired port together.',
      [choose('close','Isolate access jack',rogue,pick(['None',desk,'All']),['None',...portLabels,'All'])],
      [meter('Radio walk','Controller reconciliation · unknown assets','No unapproved transmitter attached to a live city port',c=>{
        const off=isolated(c)||c.close==='All';
        return show(off,`Survey before isolation\n${same} · ${records[west]}\n${same} · ${records[east]}\n${same} · ${records[rogue]} · ${off?'isolated':'unregistered and live'}\nCafe · ${prefix}fe:12 · off site`,
          'Correlate the radio identifier with the port register before changing anything. The café does not appear on the local wiring sheet.');
      }),meter('Wiring register','Asset survey · approved radios and dispatcher','Two approved APs and the call desk remain up',c=>{
        const off=p=>c.close===p||c.close==='All';
        return show(normal.every(p=>!off(p)),portLabels.map(p=>`${p} · ${p===desk?'dispatcher':records[p]} · ${off(p)?'off':'on'}`).join('\n'),
          'Blocking every jack also takes down the dispatcher. Keep the approved traffic flowing.');
      })])
    ]);
  site.neighbors=occupied;
  return site;
}
