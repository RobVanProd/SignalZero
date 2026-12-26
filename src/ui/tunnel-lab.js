import { h } from './dom.js';
import { grid,tag,buttons } from './field-instruments.js';
import { settingsPanel,workshop,instrumentButton } from './workshop.js';
import { profile,updateProfile,testProfile } from '../content/tunnel-bench.js';

function packet(mss,envelope){
  const total=mss+40+envelope;
  return h('div',{class:'wp-block'},tag('On the wire  /  IPv4 and TCP'),
    h('div',{class:'wp-packet','aria-hidden':'true'},[envelope,40,mss].map((v,i)=>
      h('span',{style:{flexGrow:v}},['VPN','IP + TCP','Data'][i]))),
    h('samp',{class:'wp-size '+(total>1500?'miss':'pass')},
      envelope+' + 40 + '+mss+' = '+total+' B / 1,500 B'));
}
export function tunnelLab(bench){
  const {eng,step}=bench.run,p=profile(eng.s.bench),vpn=eng.s.vpn;
  const fields=[
    ['peer','Remote gateway',[p.office,p.wrongPeer].sort()],
    ['route','Send these destinations through VPN',[p.full,p.split,p.half]],
    ['dns','Private name server',[p.dns,p.wrongDNS].sort()],
    ['mss','Client TCP MSS',{min:576,max:1460,required:true},'B'],
  ];
  const lock=['base','boundary','small','compare'].includes(step.id);
  return workshop(bench,{
    title:'Remote gateway',subtitle:'R1  /  R2  /  '+p.envelope+' B envelope',cls:'tunnel-lab',
    message:lock?'Reading the original profile.':'Applying a profile updates R1 and both clients.',
    paint(act){
      const r=vpn.readings.trial;
      const status=(ok,text)=>h('span',{class:ok?'pass':'miss'},text);
      const pulse=vpn.pulse.west && vpn.pulse.east;
      return [
        h('p',{},'Public handoff ',p.home,' ⇄ ',p.office,' · ',status(pulse,pulse?'Peers reachable':'Check carrier')),
        buttons(instrumentButton(act,'trial','Run path tests',true)),
        r && h('div',{class:'wp-block'},tag(r.changeSeq===eng.s.changeSeq?'Latest tests':'Retest after profile change'),
          grid(['Service','Path','Observed'],[
            ['Peer','ISP',status(r.up,r.up?'Tunnel up':'Tunnel down')],
            ['Private DNS',r.viaDNS,status(r.dns,r.dns?'Name resolved':'No private answer')],
            ['Portal',r.viaPage,status(r.page,r.page?'HTTP 200':'No verified page')],
            ['Video',r.path,status(r.exit,r.source?'Source '+r.source:'No session')],
            ['Upload','Tunnel',status(r.copy.ok && r.page,r.page?r.copy.value:'Waiting for service')],
          ])),
        packet(vpn.config.mss,p.envelope),
        lock?grid(['Profile','Current'],fields.map(([key,title])=>[title,vpn.config[key]])):settingsPanel(vpn.config,fields,act),
        h('details',{},h('summary',{},'What stays outside?'),
          h('p',{},'R1 keeps a host route to the public address of R2 through the provider. Even a full default must leave this transport path usable. A full profile sends the rest of the remote traffic through the office.')),
      ];
    },
    act(key,data){
      if(key==='apply')return updateProfile(eng,data)?'Profile applied. Repeat your tests.':'Profile unchanged.';
      const e=testProfile(eng);
      const note=e.ok?'The profile meets the handoff order.':
        !e.up?'Check the peer and its public route.':!e.dns?'Compare the route to DNS with the address on each PC.':
          !e.page?'Check the private service path.':!e.exit?'The public source differs from the order.':
            !e.copy.ok?e.copy.value:'Check the profile prefix.';
      return {ok:e.ok,text:note};
    },
  });
}
