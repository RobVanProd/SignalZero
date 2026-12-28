// R11–R15. Optical margin, duct diversity, power and cooling.
import { fieldTools } from '../field.js';

export function riser(n) {
  const {pick,rotated,num,choose,meter,job,show,station}=fieldTools(n);
  const rack='B'+(11+n), media=pick(['OS2','OM4']), span=media==='OM4'?170+n*10:1200+n*175;
  const optic=media==='OS2'?'LR':'SR', light=media==='OS2'?-1:-2, sensitivity=media==='OS2'?-14.4:-9.9;
  const pair=pick(['Blue','Green','Gold']), strands=rotated(['Blue','Green','Gold'],n*5+1);
  const losses=Object.fromEntries(strands.map((s,i)=>[s,s===pair?[2.8+n*.1,3.4+n*.15]:[3.2,Math.abs(sensitivity)+1+i]]));
  const opticReading=(c,end)=>{
    const loss=losses[c.pair][end], tx=light-end*.5, rx=tx-loss, margin=rx-sensitivity;
    const ok=c.module===optic;
    return {ok:ok&&margin>=2,value:ok?`TX ${tx.toFixed(1)} dBm − ${loss.toFixed(1)} dB\nRX ${rx.toFixed(1)} dBm · reserve ${margin.toFixed(1)} dB`:`No supported link · ${c.module} on ${media}`};
  };
  const ducts=['Stairs','Yard','Canal','Roof'], common=pick(ducts), backup=pick(ducts,2);
  const routes=rotated(['Violet','Grey','Red'],n), routeData={[routes[0]]:[common,14],[routes[1]]:[backup,23+n],[routes[2]]:[pick(ducts,1),65+n]};
  const feeds=['A','B','C'], feed=pick(feeds), other=pick(feeds,1), cams=3+n%3, fixed=62+2*n;
  const demand=fixed+cams*18;
  const power=c=>({draw:f=>demand+(c.feed===f?60:0),burst:c.class==='at'?30:15.4});
  const rating=f=>demand+(f===other?80:f===feed?40:25);
  const cabinet=650+30*n, air=pick([19,21,23]), need=Math.ceil(cabinet/(.57*(34-air))/10)*10;
  const exhaust=(c,down)=>air+cabinet/(.57*c.speed*(down?1:2))+(c.panels==='Gap'?5:0);
  const cost=c=>2*(c.speed/100)**3;
  return station('Ward B','Protect the last run',`Equipment room ${rack}`,
    'The night electrician','The theatre link must keep its picture during maintenance. Check both directions and each failure domain separately.',
    [`Paired 10 Gb/s optics. Plant ${media} · ${span} m. Use SR for OM4 up to 400 m or LR for OS2 up to 10 km here. The fitted receiver needs ${sensitivity} dBm plus 2 dB reserve. Rated transmit power for this plant is ${light} dBm to the recorder and ${light-.5} dBm back. Record both strands.`,
     `The primary uses the ${common} duct. One spare run may cost up to 40 credits. Route survey · `+Object.entries(routeData).map(([k,[d,cost]])=>`${k} via ${d} (${cost})`).join(' · ')+'.',
     `Three panels each carry ${fixed} W plus ${cams} cameras at 18 W each. Ratings · ${feeds.map(f=>f+' '+rating(f)+' W').join(' / ')}. Add one 60 W recorder. Each camera needs 24 W at the switch port to start. Limits here are 15.4 W on 802.3af and 30 W on 802.3at. Start one at a time.`,
     `Heat load ${cabinet} W. Two equal fans, room ${air} °C. Exhaust limit 34 °C even on one fan. Airflow in cubic feet per minute (CFM). Exhaust in °C equals room temperature + watts ÷ (0.57 × total CFM). An open slot adds 5 °C. Fan energy index may not exceed ${(2*((need+5)/100)**3).toFixed(2)}.`],
    ['Theatre','Fiber tray','Panel '+rack,'Recorder'],
    [
    job('A picture in one direction','1.5 2.4 5.2','The theatre link cannot hold a picture. Check the optics and measure light in both directions.',
      'OS2 is single-mode fiber. OM4 is multimode. Match the optic and distance to the installed fiber. Duplex fiber uses separate strands for each direction. Subtract the path loss in decibels (dB) from launch power in dBm. Subtract receiver sensitivity from that result to find spare margin.',
      `Match the paired optics to the plant. Compare the losses for each path below. A transmitter at −2 dBm crossing 4 dB gives −6 dBm. With a −10 dBm receiver that leaves 4 dB.`,
      [choose('module','Optics at both ends',optic,n%3?optic:optic==='LR'?'SR':'LR',['SR','LR']),
       choose('pair','Fiber pair',pair,pick(['Blue','Green','Gold'],1),strands)],
      ['Theatre to recorder','Recorder to theatre'].map((name,i)=>meter(name,'Optical power meter · '+(i?'theatre':'recorder'),`RX at least ${(sensitivity+2).toFixed(1)} dBm`,c=>{
        const r=opticReading(c,i);
        return show(r.ok,`${media} · ${span} m · 10GBASE-${c.module}\n${r.value}\nSurvey in dB · ${strands.map(s=>s+' '+losses[s][i].toFixed(1)).join(' / ')}`,
          'One good receiver says nothing about the return strand. This meter uses the measured path loss, including connectors.');
      }))),
    job('Two lines through one wall','1.6 2.4 3.3','Both links are up. A contractor is about to cut through one duct.',
      'Two logical routes can share one physical failure. Separate ducts remove that shared risk. A physical route survey and a cable label answer different questions.',
      `Read the primary duct, then cross off any spare that shares it. Check the work order limit on the remaining routes. Pull each duct once in the rehearsal.`,
      [choose('spare','Spare cable route',routes[1],n%2?routes[0]:routes[2],routes)],
      [meter('Tray inspection','Route register · trace labels','Install a spare costing at most 40 credits',c=>{
        const [duct,fee]=routeData[c.spare];
        return show(fee<=40,`Primary → ${common}\n${c.spare} → ${duct} · ${fee} credits`, 'Cable names alone do not show whether two paths share a duct.');
      }),meter('Duct cut','Isolated drill · cut each duct once','At least one route left after every single cut',c=>{
        const spare=routeData[c.spare][0], tests=ducts.map(d=>[d,Number(common!==d)+Number(spare!==d)]);
        return show(tests.every(([,live])=>live>0),tests.map(([d,live])=>`${d} out · ${live} routes left`).join('\n'),'The test applies one cut at a time and restores it before the next cut. It checks physical diversity only.');
      })]),
    job('A dark camera bank','2.4 3.1 5.2','Power returns. The switch is running but the picture wall stays dark.',
      'An Ethernet port can have a working data path and still lack power. Check the per-port Power over Ethernet (PoE) allowance separately from the combined panel rating.',
      `Compare 24 W with each port limit. Then calculate each panel’s continuous load. Each one already carries ${fixed} + ${cams} × 18 W before the recorder.`,
      [choose('class','Camera port setting','at',n%2?'af':'at',['af','at']),choose('feed','Recorder panel',other,feed,feeds)],
      [meter('Camera start','PSE port log · all cameras, one at a time','Every port can supply a 24 W start',c=>{
        const w=power(c).burst;
        return show(w>=24,`802.3${c.class} · ${w} W per port at switch\n24 W request · ${w>=24?'power granted':'power denied'}`,
          'The switch is the power sourcing equipment (PSE). The stated demand includes cable loss. Compare power on the same side.');
      }),meter('Load test','Panel meters · continuous draw','All three panels stay within their ratings',c=>{
        const w=power(c);
        return show(feeds.every(f=>w.draw(f)<=rating(f)),feeds.map(f=>f+' · '+w.draw(f)+' of '+rating(f)+' W').join('\n'),'Separate the recorder from the panel with less spare capacity. Each port limit applies at startup and in steady use. This meter only adds up the panel load.');
      })]),
    job('When a fan stops','2.4 3.2 5.4','Both fans spin now. One has to come out for a bearing change.',
      'Every watt of electrical heat needs an exit. Blank panels limit hot air returning to the rack inlet. More airflow cools the rack but costs energy.',
      `Use the rack estimate ${air} + ${cabinet} ÷ (0.57 × total CFM). An empty slot adds 5 °C. Round airflow up to a multiple of 10, then compare the energy index.`,
      [num('speed','Airflow per fan',need,need-20,20,250,'CFM'),choose('panels','Spare rack units','Blanked','Gap',['Blanked','Gap'])],
      [meter('Fan controller','Normal duty · two fans',`Exhaust ≤34 °C and energy ≤${(2*((need+5)/100)**3).toFixed(2)} at steps of 10 CFM`,c=>{
        const t=exhaust(c,false), energy=cost(c);
        return show(c.speed%10===0 && t<=34 && energy<=Number((2*((need+5)/100)**3).toFixed(2)),`Total ${2*c.speed} CFM · ${t.toFixed(2)} °C\nEnergy 2 × (${c.speed}/100)³ = ${energy.toFixed(3)}\n${c.speed%10?'Controller rejects this step':'Step accepted'}`,
          'Each fan has the same setting. The energy index for these linked fans grows with the cube of their speed.');
      }),meter('Fan removal','Maintenance drill · one fan isolated','Exhaust stays at or below 34 °C',c=>{
        const t=exhaust(c,true);
        return show(t<=34,`${c.speed} CFM · return air adds ${c.panels==='Gap'?5:0} °C\nExhaust ${t.toFixed(2)} °C`,'Only the remaining fan moves air during maintenance. Seal a gap before increasing speed.');
      })])
    ]);
}
