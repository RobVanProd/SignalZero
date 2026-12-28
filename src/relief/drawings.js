// Field instruments and Halden’s seven-district receipt. SVG and HTML stay local to the workbench.

export function reliefMarkup(){
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const badge=text=>`<span class="rz-token">${esc(text)}</span>`;
  const button=(name,doWhat,value='',type='',disabled=false,attr='')=>
    `<button type="button" class="btn${type?' btn-'+type:''}" data-do="${doWhat}" data-v="${esc(value)}"${disabled?' disabled':''} ${attr}>${esc(name)}</button>`;
  const stack=(...a)=>`<div class="rz-stack">${a.filter(Boolean).join('')}</div>`;
  const row=(...a)=>`<div class="viz-row">${a.filter(Boolean).join('')}</div>`;
  const tag=(text,extra='')=>`<div class="rz-micro ${extra}">${esc(text)}</div>`;
  const lead=text=>`<div class="rz-key">${esc(text)}</div>`;
  const para=text=>`<p>${esc(text)}</p>`;
  const chip=(text,ok)=>`<span class="rz-${ok?'good':'bad'}">${esc(text)}</span>`;
  const detail=(title,body,open=false,name='')=>`<details ${open?'open':''} ${name?'data-fold="'+name+'"':''}><summary>${esc(title)}</summary><div class="rz-stack">${body}</div></details>`;
  const pre=s=>`<pre class="rz-tape">${esc(s)}</pre>`;
  const pad=k=>String(k).padStart(2,'0');
  return {esc,badge,button,stack,row,tag,lead,para,chip,detail,pre,pad};
}

export function reliefFormat(){
  const {esc,button,tag,para,stack,lead,pre,row,chip,detail,pad,badge}=reliefMarkup();
  const names=['Measure','Change','Verify','Predict','Handover'];
  const phase=s=>['survey','change','verify','forecast','report'].indexOf(s.phase);
  const head=(name,level=2)=>`<h${level}>${esc(name)}</h${level}>`;
  const region=(id,body,extra='')=>`<section data-section="${id}" class="rz-stack ${extra}">${body}</section>`;
  const value=(field,v)=>v+(field.unit?' '+field.unit:'');
  const pair=(left,right)=>`<div class="rz-pair"><div class="rz-stack">${left}</div><div class="rz-stack">${right}</div></div>`;
  const strip=(m,g)=>tag(m.labels[g],'rz-label')+para(m.site.contract[g]);
  const changeList=(m,a,b,indices=m.all.map((f,j)=>j))=>pre(indices.filter(j=>a[j]!==b[j]).map(j=>{
    const f=m.all[j];return f.name+'   '+value(f,a[j])+' → '+value(f,b[j]);
  }).join('\n')||'No changes.');
  const comparison=(m,t,before,after,prior='Before',later='After')=>pair(tag(prior)+pre(m.read(before,t.k).value),tag(later)+pre(m.read(after,t.k).value));
  const note=(txt,issue=false)=>txt?`<div class="rz-alert ${issue?'rz-caution':''}" ${issue?'role="alert"':'role="status"'}>${esc(txt)}</div>`:'';
  const result=(r,t)=>row(chip(r.ok?'✓ Meets target':'× Outside target',r.ok),lead(t.title))+para('Target · '+t.target);
  const area=(m,s)=>m.mixed?[...new Set(s.flags.map(k=>m.tests[k].g))]:[m.group];
  const sub=(t)=>`<div class="rz-sub">${esc(t)}</div>`;
  const ids=a=>Array.from(new Set(a));
  const picked=(s,k)=>s.flags.includes(k)||s.safe.includes(k);
  return {esc,button,tag,para,stack,lead,pre,row,chip,detail,pad,badge,names,phase,head,region,value,pair,strip,changeList,comparison,note,result,area,sub,ids,picked};
}

export function reliefSketch(m,g,fields) {
  const {esc,tag}=reliefMarkup();
  const c=Object.fromEntries(m.all.map((f,j)=>[f.id,fields[j]]));
  const flow=parts=>`<div class="rz-flow">${parts.map(([a,b],j)=>`<div class="rz-hop">${tag((j?'→ ':'')+a)}<b>${esc(b)}</b></div>`).join('')}</div>`;
  const bar=(nm,val,max,unit,series=1)=>`<div class="rz-bar"><div>${esc(nm)} <b>${esc(val+' '+unit)}</b></div><div class="rz-track"><i style="width:${Math.max(0,Math.min(100,val*100/max))}%;background:var(--viz-series-${series})"></i></div></div>`;
  const box=(title,markup)=>`<div class="rz-drawing">${tag(title)}${markup}</div>`;
  const span=(name,low,high,scale,caption,i)=>`<div class="rz-bar">${esc(name)} <b>${esc(caption)}</b><div class="rz-track"><i style="margin-left:${100*low/scale}%;width:${Math.max(0,100*(Math.min(high,scale)-low)/scale)}%;background:var(--viz-series-${i})"></i></div></div>`;
  const signal=(title,list)=>box(title,flow(list));
  if(m.work[g].sketch)return m.work[g].sketch(c,{signal,box,flow,bar,span});
  if(m.sector===0&&g===0) {
    const fixed=['01','02','03','04'][(m.n+3)%4];
    const outs=m.all[0].choices.slice().sort(),a=outs.indexOf(c.records),b=outs.indexOf(c.guest);
    const row=(xs,k)=>`<div class="rz-patch" style="grid-template-columns:repeat(${xs.length},minmax(0,1fr))">${xs.map((x,j)=>`<div><b>${esc(x)}</b><span>${esc(k[j])}</span></div>`).join('')}</div>`;
    const wire=(x,t,idx)=>`<g stroke="var(--viz-series-${idx})" fill="none" stroke-width="3"><path vector-effect="non-scaling-stroke" d="M${x} 0 C${x} 56 ${t} 24 ${t} 80" ${idx===2?'stroke-dasharray="7 4"':''}/></g>`;
    return box('Patch panel  /  wall to switch',row([m.all[0].name.split(' ')[0],m.all[1].name.split(' ')[0]],['Records','Visitors'])+
      `<svg class="rz-wires" role="img" aria-label="Records on ${esc(c.records)}, visitor on ${esc(c.guest)}" viewBox="0 0 300 80" preserveAspectRatio="none">${wire(75,37.5+75*a,1)}${wire(225,37.5+75*b,2)}</svg>`+
      row(outs.map(x=>'Port '+x),outs.map((p,j)=>p===fixed?(a===j||b===j?'Printer out':'Printer'):a===j&&b===j?'Two plugs':a===j?'Records':b===j?'Visitors':'Empty')));
  }
  if(m.sector===0&&g===2)return signal('Ingress classification',[['Device','PC'],['Untagged','VLAN '+c.data],['Phone',c.lldp==='Send'?'Tag '+c.voice:'Untagged']]);
  if(m.sector===0&&g===3)return signal('Forwarding group',[['Member',c.member],['LACP',c.bundle],['Permit','VLAN '+c.tag]]);
  if(m.sector===1&&g<=1){
    const wide=2**(32-c.bits),end=c.start+wide-1;
    return box('Address space  /  0–255',span('Subnet',c.start,end+1,256,'.'+c.start+'–.'+end,1)+span('Lease pool',c.lo,c.hi+1,256,'.'+c.lo+'–.'+c.hi,2)+span('Already assigned',128,256,256,'.128–.255',3));
  }
  if(m.sector===1&&g===2)return signal('First hop',[['Desk','/'+c.mask],['Gateway','.'+c.via],['Target','Label or partner']]);
  if(m.sector===1&&g===3)return signal('Return path',[['Prefix','10.64.'+c.third+'.0/'+c.prefix],['Width',2**(24-c.prefix)+' × /24']]);
  if(m.sector===2&&g===0)return signal('Fiber circuit',[['Rack',c.module],['Pair',c.pair],['Carrier',c.module]]);
  if(m.sector===2&&g===2)return signal('Power feeds',[['Switch','802.3'+c.class],['Cameras','18 W each'],['Recorder','Panel '+c.feed]]);
  if(m.sector===2&&g===3)return box('Rack airflow',bar('Both fans',2*c.speed,500,'CFM')+bar('One remaining',c.speed,500,'CFM',2));
  if(m.sector===3&&g<3)return signal('Configuration at the floor',[['RA','/'+c.len+' · A '+c.flag],['Allowed',c.guard],['DHCPv6',c.mode],['Relay','VLAN '+c.vlan]]);
  if(m.sector===3&&g===3)return signal('Zone rehearsal',[['Old TTL',c.cache+' s'],['Cutover','T+0'],['New host','::'+c.record]]);
  if(m.sector===4&&g===0){
    const channels=[1,6,11].filter(x=>x!==[1,6,11][m.n%3]);
    return box('Channel centers  /  2.4 GHz',[c.ch,...channels].map((k,j)=>span(['West','East','Hall'][j],k-1,k+3,14,`Ch ${k} · ${2407+5*k} MHz`,1+j)).join(''));
  }
  if(m.sector===4&&g===1)return signal('Air link',[['Access point',c.mount],['Downlink',c.watts+' dBm TX'],['Reply','11 dBm TX']]);
  if(m.sector===4&&g===2)return signal('Trust profile',[['Issuer',c.trust],['Peer',c.server]]);
  if(m.sector===5&&g===0)return signal('Two directions',[['Source',c.out+' out'],['Peer',c.back+' back']]);
  if(m.sector===5&&g===1)return signal('Decapsulation',[['Outer','UDP 4789'],['VXLAN','VNI '+c.vni],['Local','VLAN '+c.vlan]]);
  if(m.sector===5&&g===2){
    const extra=50+4*(m.n%2);
    return box('Bytes on each path',bar('TCP data',c.mss,1700,'B')+bar('Encapsulated',c.mss+40+extra,1700,'B',2));
  }
  if(m.sector===6&&g===0)return box('Subnet request',span('Worker VPC',c.start,c.start+2**(32-c.len),256,'.'+c.start+'/'+c.len,1));
  if(m.sector===6&&g===1)return signal('Office view',[['DNS',c.view],['Route',c.view==='Public'?'Default':c.route]]);
  if(m.sector===6&&g>=2)return signal('Backend session',[['Source group',c.allow],['TCP listener',c.port],['Reply ports',c.first+'–'+c.last]]);
  if(m.sector===7&&g===2)return box('Maintenance clock',span('UTC minutes',c.from,c.to,1440,c.from+'–'+c.to,1));
  if(m.sector===7&&g!==1)return signal('Remote service',[['VPN',c.gateway],['Source',c.jump],['Role',c.role]]);
  if(m.sector===7&&g===1)return box('Tunnel coverage',span('Destination',c.net,c.net+2**(32-c.mask),256,'.'+c.net+'/'+c.mask,1));
  if(m.sector===8&&g===0)return signal('Management path',[['Team',c.role],['Via',c.access],['Jack',c.line]]);
  if(m.sector===8&&g===2)return signal('Rate policy',[['Source',c.shape],['Ceiling',c.rate+' Mb/s']]);
  if(m.sector===8&&g===3)return signal('WAN voice policy',[['Preferred',c.uplink],['Probe',c.sensor],['Alternate',c.standby]]);
  if(m.sector===9&&g===0)return signal('Log normalization',[['Edge',c.edge+' s'],['Replica',c.replica+' s']]);
  if(m.sector===9&&g===1)return signal('Replay chain',[['Source','Copy '+c.image],['Apply',c.logs+' segments']]);
  if(m.sector===9&&g===2)return signal('Service gate',[['Pool',c.pool],['Probe',c.path],['Cache',c.wait+' s']]);
  if(m.sector===9&&g===3)return signal('Write authority',c.steps.split(' → ').map((x,j)=>['Step '+(j+1),x]));
  return signal(m.labels[g],m.all.flatMap((f,j)=>f.g===g?[[f.name,fields[j]+(f.unit?' '+f.unit:'')]]:[]));
}

export function reliefSkyline({m,log}){
  const {esc}=reliefMarkup();
  // West to east, using the same seven districts as Halden's main skyline.
  const city=[
    ['Data Quay',[5,15,16],48,128,54],['City Clinic',[3,18,19],193,104,42],['Ward B',[2,14,20],323,94,63],
    ['Central Station',[0,1,9,10,23],434,181,40],['The Watch',[6,7,17,21],630,99,61],
    ['Dispatch',[4,11,12],761,79,36],['Branch clinic',[8,13,22],865,111,48]
  ];
  const blue='var(--viz-series-1)',lamp='var(--orange)',night='var(--background)';
  const closed=i=>!!log[i*5+4]?.count;
  const area=city.find(r=>r[1].includes(m.sector));
  // Keep the original district lamps earned by an earlier save. The new areas add a roof light.
  const lit=list=>list.filter(i=>i<10).every(closed);
  const covered=list=>list.some(i=>i>=10)&&list.filter(i=>i>=10).every(closed);
  const complete=city.filter(r=>lit(r[1]));
  const extended=city.filter(r=>covered(r[1]));
  const stars=Array.from({length:36},(_,i)=>`<circle cx="${i*191%998}" cy="${(i*31+7)%57}" r="1" fill="${blue}" opacity=".4"/>`).join('');
  const huts=city.map(([name,list,x,w,h],i)=>{
    const live=lit(list),color=live?lamp:blue,center=w/2;
    const roof=[
      '<path d="M9 0v-16h21v16M39 0v-12h22v12M70 0v-16h21v16M100 0v-12h18v12"/>',
      '<path d="M36 0v-30h32V0M52-24v18M43-15h18"/>',
      '<path d="M7 0v-7h48V0M67 0v-20h14V0"/>',
      '<path d="M3 0Q90-52 178 0"/><circle cx="90" cy="-16" r="16"/><path d="M90-28v12l9 5"/>',
      '<path d="M15 0v-17h67V0M30-17v-9M40-17v-13"/>',
      '<path d="M26 0L39-50 52 0 M22-22h35M28-35h22 M28-22l22 18M50-22L28-4"/><circle cx="39" cy="-50" r="3"/>',
      '<path d="M18 0v-12h73V0M26-8h10m7 0h10m7 0h10"/>'
    ][i];
    const cols=Math.floor(w/17);
    const panes=Array.from({length:cols*Math.floor(h/11)},(_,k)=>{
      const row=Math.floor(k/cols),col=k%cols;
      const region=list[col%list.length],lit=closed(region)||log[region*5+row%4]?.count;
      return `<rect x="${7+col*16}" y="${6+row*11}" width="10" height="5" opacity="${lit?1:.25}" fill="${lit?lamp:blue}"/>`;
    }).join('');
    const beacon=covered(list)?`<circle cx="${center}" cy="-5" r="5" fill="${lamp}" stroke="${night}" stroke-width="1.5"/>`:'';
    return `<g transform="translate(${x} ${92-h})"><g fill="${night}" stroke="${color}" stroke-width="2">${roof}<rect width="${w}" height="${h}"/></g>${panes}${beacon}</g>`+
      (list.includes(m.sector)?`<path d="M${x+1} 100h${w-2}" stroke="${color}" stroke-width="4"/>`:'');
  }).join('');
  const label=[complete.length?'Restored · '+complete.map(r=>r[0]).join(', '):'Close the first ten mixed calls to light districts.',
    extended.length?'Roof lights · '+extended.map(r=>r[0]).join(', '):'Later mixed calls switch on roof lights.'].join('   /   ');
  return `<div class="rz-city"><svg role="img" aria-label="${esc(label)}" viewBox="0 0 1000 106">${stars}<path d="M0 93H1000" stroke="${blue}"/>${huts}</svg>`+
    `<div class="rz-micro">${esc(area[0])}   /   ${complete.length} of 7 districts lit   /   ${extended.length} of 7 roof lights</div>`+
    `<div class="rz-sub">${esc(label)}</div></div>`;
}

// Manipulable instruments are limited to the draft. Measurements stay read-only.
export function reliefHands(m,g,fields,v,guided) {
  const {esc,button,tag,lead,row,sub}=reliefFormat();
  const c=Object.fromEntries(m.all.map((f,j)=>[f.id,fields[j]]));
  const set=(id,value,label,pressed=null,disabled=false)=>{
    const j=m.all.findIndex(f=>f.id===id&&f.g===g);
    if(j<0)return '';
    const f=m.all[j],off=disabled||(!f.choices&&(value<f.lo||value>f.hi));
    const active=pressed===null?'':`aria-pressed="${pressed}"`;
    const command=f.choices?'dial':'adjust',data=f.choices?f.choices.indexOf(value):value;
    return button(label,command,j+'|'+data,'',off,active+` aria-label="${esc(f.name+' · '+label)}"`);
  };
  const live=(content)=>`<div role="status" class="rz-sub">${esc(content)}</div>`;
  const panel=(title,content)=>`<div class="rz-drawing rz-hands" data-section="gear${g}">${tag(title)}${content}</div>`;
  if(m.sector===0&&g===0){
    const armed=v.cord===0||v.cord===1,ports=m.all[0].choices.slice().sort();
    const point=j=>37.5+75*ports.indexOf(fields[j]);
    const fixed=ports[(m.n+3)%4],a=fields[0],b=fields[1];
    const name=j=>j===0?'Records':'Visitor';
    const source=j=>button(name(j)+' · '+m.all[j].name.split(' ')[0],'cord',j,'',false,
      `aria-pressed="${v.cord===j}" aria-label="${esc(name(j)+' cord, currently connected to port '+fields[j])}"`);
    const wire=(j,x)=>`<path vector-effect="non-scaling-stroke" stroke-width="${v.cord===j?5:3}" stroke="var(--viz-series-${j+1})" fill="none" ${j?'stroke-dasharray="7 4"':''} d="M${x} 0 C${x} 52 ${point(j)} 28 ${point(j)} 80"/>`;
    const state=p=>p===a&&p===b?'Two plugs':p===a?'Records':p===b?'Visitor':p===fixed?'Printer':'Empty';
    const socket=p=>button(p,'socket',p,'',!armed,`aria-label="${esc((armed?'Connect '+name(v.cord)+' to ':'')+'port '+p+' · '+state(p))}"`);
    const problem=a===b?'Two cords share a socket. Move one cord before deployment.':
      a===fixed||b===fixed?'This draft disconnects the printer. Check its service before deploying.':'';
    const tip=armed?name(v.cord)+' cord selected. Choose a port below.':'Choose a desk cord, then a port. The dashed cord belongs to the visitor.';
    return panel('Patch the draft',live(tip)+`<div class="rz-leads" data-section="leads">${source(0)}${source(1)}</div>`+
      `<svg class="rz-wires" role="img" aria-label="Records to port ${esc(a)}, visitor to port ${esc(b)}" viewBox="0 0 300 80" preserveAspectRatio="none">${wire(0,75)}${wire(1,225)}</svg>`+
      `<div class="rz-sockets" data-section="sockets">${ports.map(p=>`<div>${socket(p)}<small>${esc(state(p))}</small></div>`).join('')}</div>`+
      live(`Printer fixed on ${fixed}. Records → ${a}. Visitor → ${b}.`)+(problem?`<div class="rz-bad">${esc(problem)}</div>`:''));
  }
  if(g===0&&m.site.block){
    const {id,start,held,base}=m.site.block;
    const len=c[id],count=2**(32-len),mask=256-count;
    const addr=start===null?c.start:start,top=addr+count-1,offset=addr%count;
    const aligned=offset===0&&top<=255;
    const bits=Array.from({length:8},(_,j)=>`<span class="rz-bit ${j<len-24?'net':'host'}">${j<len-24?'1':'0'}</span>`).join('');
    const down=offset?addr-offset:addr-count,up=addr-offset+count;
    const pick=start===null?row(set('start',down,'Previous boundary'),set('start',up,'Next boundary')):'';
    const range=aligned?`${base}${addr}/${len}  ·  .${addr} through .${top}`:
      `.${addr} is ${offset} past a /${len} boundary. Block starts repeat every ${count} addresses.`;
    const note=guided&&aligned&&held===2?live(`Network .${addr}  ·  hosts .${addr+1}–.${top-1}  ·  broadcast .${top}`):'';
    return panel('Size the subnet',row(set(id,len-1,'Merge to /'+(len-1)),set(id,len+1,'Split to /'+(len+1)))+
      `<div class="rz-binary" role="img" aria-label="${esc('Final mask octet in binary '+mask.toString(2).padStart(8,'0'))}">${bits}</div>`+
      live(`Mask 255.255.255.${mask}  ·  ${32-len} host bits  ·  ${count} addresses`)+
      (guided?live(`${count} total − ${held} ${held===2?'network and broadcast':'provider reservations'} = ${count-held} usable`):'')+
      lead(guided?range:`${base}${addr}/${len}`)+note+pick+sub('Ones are network bits. Zeros are host bits. Split halves the block and Merge doubles it. The starting address stays in place.'));
  }
  if(m.sector===4&&g===0){
    const channels=m.site.neighbors;
    const gap=Math.min(...channels.map(x=>Math.abs(x-c.ch)));
    return panel('Tune the west radio',
      `<div class="rz-dial">${Array.from({length:11},(_,j)=>set('ch',j+1,String(j+1),c.ch===j+1)).join('')}</div>`+
      live(`West ${c.ch} · closest busy center ${gap*5} MHz away · ${gap} channel step${gap===1?'':'s'}`)+
      sub('On this band, steps are 5 MHz apart. Each radio uses 20 MHz. The work order includes a guard band.'));
  }
  if(m.sector===14&&g===3){
    const low=m.site.rack,keep=low+4,top=c.mount+2;
    const unit=j=>{
      const state=j===keep?'Air':j>=low&&j<keep?'Free':'Live';
      const selected=j>=c.mount&&j<=top;
      return `<div class="${state==='Free'?'open ':''}${selected?'placed':''}"><b>U${j}</b> ${state}${selected?' · new':''}</div>`;
    };
    const conflicts=Array.from({length:3},(_,j)=>c.mount+j).filter(u=>u<low||u>=keep);
    return panel('Rack elevation · U24–13 and U12–1',
      row(set('mount',c.mount+1,'Move up 1U'),set('mount',c.mount-1,'Move down 1U'))+
      `<div class="rz-elevation">${Array.from({length:24},(_,j)=>unit(24-j)).join('')}</div>`+
      live(`Chassis U${c.mount}–U${top}. `+(conflicts.length?'Conflict at '+conflicts.map(x=>'U'+x).join(', '):'Three free units.'))+
      sub('Live equipment and the air path stay in place. Rows marked “new” belong to the draft.'));
  }
  if(g===1&&m.site.radioPlot){
    const {bridge,center,noise,readPower}=m.site.radioPlot;
    const aim=bridge?c.setting:0, radius=78, half={Omni:180,Panel:30,Dish:6}[c.pattern];
    const xy=deg=>[Math.round(radius*Math.sin(deg*Math.PI/180)*10)/10,Math.round(-radius*Math.cos(deg*Math.PI/180)*10)/10];
    const cone=c.pattern==='Omni'?'<circle r="78"/>':
      `<path d="M0 0 L${xy(aim-half).join(' ')} A78 78 0 0 1 ${xy(aim+half).join(' ')} Z"/>`;
    const pts=bridge?[center-30,center+30]:[-90,90];
    const readings=pts.map(d=>readPower(c,d));
    const points=pts.map((d,i)=>{
      const [x,y]=xy(d);
      return `<circle cx="${x}" cy="${y}" r="5" stroke="var(--background)" fill="var(--viz-series-${i+2})"/><text x="${x*.8}" y="${y*.8+3}" font-size="10">${i?'B':'A'}</text>`;
    }).join('');
    const caption=bridge?`Bearing ${aim}°. Target center ${center}°. Receiver spread 60°.`:`Transmit power ${c.setting} dBm. Clients surround the mast.`;
    const adj=bridge?row(set('setting',(aim+355)%360,'Turn 5° left'),set('setting',(aim+5)%360,'Turn 5° right')):
      row(set('setting',c.setting-1,'Lower by 1 dB'),set('setting',c.setting+1,'Raise by 1 dB'));
    const results=readings.map((v,j)=>(j?'B':'A')+' · '+v+' dBm'+(guided?' · SNR '+(v-noise)+' dB':'')).join('   /   ');
    return panel('Antenna pattern',row(...['Omni','Panel','Dish'].map(x=>set('pattern',x,x,x===c.pattern)))+
      `<svg viewBox="-100 -106 200 202" class="rz-polar" role="img" aria-label="${esc(caption+' '+results)}">
        <g stroke="var(--rz-line)" fill="none"><circle r="78"/><circle r="39"/><path d="M-86 0H86 M0 -86V86"/></g>
        <g fill="var(--viz-series-1)" fill-opacity=".28" stroke="var(--viz-series-1)">${cone}</g>
        <g fill="var(--foreground)" text-anchor="middle" font-family="monospace"><text y="-92" font-size="9">0°</text>${points}</g>
        <circle r="4" fill="var(--foreground)"/>
      </svg>`+live(caption)+adj+live(results)+sub('Noise '+noise+' dBm. Shaded sector shows beam width. Range is fixed in this model.'));
  }
  if(g===0&&m.site.capture){
    const {records,ports,destination}=m.site.capture;
    const lines=records(c);
    return panel('Preview the mirror',sub('Pick the switch port to copy to '+destination+'. Direction is relative to the switch.')+
      row(...ports.map(p=>set('source',p,p,p===c.source)))+
      row(...['Ingress','Egress','Both'].map(d=>set('dir',d,d,d===c.dir)))+
      '<div role="status"><pre class="rz-tape">'+esc(lines.join('\n')||'No frames')+'</pre></div>'+
      row(set('mark',c.mark-1,'Marker −1 ms'),set('mark',c.mark+1,'Marker +1 ms'))+
      live('Timeline marker at +'+c.mark+' ms'));
  }
  return '';
}

export function reliefTools(m,g,s,v){
  const interactive=reliefHands(m,g,s.draft,v,s.coach);
  if(m.sector===0&&g===0)return interactive;
  return interactive+reliefSketch(m,g,s.draft);
}
