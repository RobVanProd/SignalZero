// R26–R30. Routed underlay, tenant isolation, overhead and applied policy.
import { fieldTools } from '../field.js';

export function fabric(n) {
  const {pick,rotated,num,choose,meter,job,show,station}=fieldTools(n);
  const tail=40+n, here='192.0.2.'+tail, there='198.51.100.'+(10+n);
  const ports=['Et1','Et2','Et3','Et4','Et5','Et6'];
  const [spineA,spineB,appliance,storage,unused,consolePort]=rotated(ports,n);
  const directions={[spineA]:'spine A',[spineB]:'spine B',[appliance]:'local appliance',[storage]:'local disk shelf',[unused]:'no carrier',[consolePort]:'console server'};
  const reaches=p=>p===spineA||p===spineB;
  const local=110+n, far=240+2*n, other=777, id=25000+13*n, second=id+1;
  const tagged=n%2===1, extra=50+(tagged?4:0), both=1500+n%4*20, fast=both+70;
  const mss=both-extra-40, rev=pick([33,42,58,61])+n, leaves=rotated(['Q1','Q2','Q3'],n);
  const [first,last,standby]=leaves;
  const path=c=>reaches(c.out)&&reaches(c.back);
  const carries=c=>c.vni===id && c.vlan===far;
  const mssFit=c=>c.mss+extra+40;
  const synced=c=>c.generation===rev&&(c.target==='Pair'||c.target===standby);
  return station('Data Quay','Inside the fabric',`Pod ${tail} · rack row Q`,
    'An archive crosses the river','A clinic archive moves to a second rack. Its local VLAN can change on the way. The tenant and the data must survive a leaf restart.',
    [`Tunnel endpoints ${here} and ${there}. Both spines reach the opposite endpoint. The two directions can take different spines. Leaf map · ${ports.map(p=>p+' '+directions[p]).join(' / ')}.`,
     `At ${first}, VLAN ${local} belongs to VXLAN identifier ${id}. At ${last}, the archive is on local VLAN ${far}. Tenant records ${other} and ${second} belong to payroll and must stay separate.`,
     `Inner IPv4 and TCP use 20 bytes each. Add 14 Ethernet, ${tagged?'4 inner tag, ':''}8 VXLAN, 8 UDP and 20 outer IPv4 bytes. Primary IP MTU ${fast}. Detour IP MTU ${both}. No fragmentation. Maximize payload for both paths.`,
     `Controller release ${rev} is signed. ${first} stays at the source. The far pair is ${last} (current) and ${standby} (standby). Reconcile the pair or only the standby. Verify the standby before accepting.`],
    [first,'IP fabric','VXLAN',last+' + '+standby],
    [
    job('Before the tunnel','1.6 1.8 2.1 5.3','The technician changed a tenant mapping. Even a small test between tunnel endpoints is silent.',
      'This data center interconnect (DCI) joins two sites. VXLAN carries an Ethernet frame inside routed IP traffic. The underlay needs to deliver packets between tunnel endpoints. An endpoint needs a return path as well. A local Ethernet segment can remain healthy even when the overlay is unreachable.',
      'Use the two routing tables. Either spine is a valid next hop here. Compare the forwarding direction with the return direction. A packet that arrives without a reply still causes a timeout.',
      [choose('out',first+' exit for '+there,spineA,n%2?appliance:spineB,ports),choose('back',last+' exit for '+here,spineB,pick([storage,unused,consolePort]),ports)],
      [meter('Outbound trace','Underlay · follow an echo request','Request arrives at '+there,c=>
        show(reaches(c.out),`${here} → ${c.out} · ${directions[c.out]}\n${reaches(c.out)?'Spine → '+there:'No path to '+there}`,
          'A one-way trace checks the request only. No tenant frame is involved yet.')),
       meter('Endpoint echo','Underlay · echo reply trace','Return to '+here,c=>
        show(path(c),`${there} → ${c.back} → ${reaches(c.back)?here:directions[c.back]}\nRound trip · ${path(c)?'reply':'timeout'}`,
          'An asymmetric pair of routes can work. Both must lead to the correct endpoint.'))]),
    job('Same tenant, different color','1.8 2.2 4.1 4.3','A frame in one room should emerge on a different local VLAN at the annex. Payroll shares the rack.',
      'A local VLAN number only has meaning on its own switching domain. The virtual network identifier (VNI) carries the tenant identity between VXLAN tunnel endpoints.',
      `At the annex, bind the destination archive’s local VLAN to the source’s VNI. Replay one archive frame and one payroll frame offline. Watch for both loss and leaks.`,
      [num('vlan',last+' local attachment VLAN',far,n%3===0?other:local,1,4094),num('vni','Tunnel identifier',id,n%3===2?second:id,1,16777215)],
      [meter('Archive replay','Annex decapsulator · archive frame',`VNI ${id} exits on VLAN ${far}`,c=>
        show(carries(c),`Source VLAN ${local} → VNI ${id}\n${c.vni===id?'Forward to local VLAN '+c.vlan:'No matching archive attachment'}`,
          'VLAN IDs may differ at each end. VXLAN carries the shared tenant identifier between them.')),
       meter('Tenant barrier','Annex decapsulator · isolation test','No archive/payroll overlap in either direction',c=>{
         const leak=c.vni===second||c.vlan===other;
         return show(!leak,`Reserved VLAN ${other} / VNI ${second}\nProposed VLAN ${c.vlan} / VNI ${c.vni}\n${leak?'Conflicting attachment':'No overlap'}`,
           'A distinct tenant owns both the reserved VLAN and VNI. Uniqueness alone still cannot prove the archive works.');
       })]),
    job('The detour drops large writes','1.1 1.8 5.4 5.5','Small files cross both spines. Check the largest segment the archive can send on either path without a drop or wasted space.',
      'The underlay IP maximum transmission unit (MTU) includes the encapsulation. TCP maximum segment size (MSS) counts only application data. A frame needs room for both its inner headers and its outer wrapper.',
      'Start at the smaller underlay MTU. Subtract the overlay and inner Ethernet overhead, then the inner IP and TCP headers. Account for the tag only when it appears in this pod.',
      [num('mss','Inner TCP segment limit',mss,pick([fast-extra-40,fast-extra-24,mss-30]),1000,1600,'bytes')],
      [meter('Primary write','Encoder · full TCP segment',`No fragmentation at MTU ${fast}`,c=>
        show(mssFit(c)<=fast,`Payload ${c.mss} + TCP/IP 40 + wrapper ${extra}\nOuter packet ${mssFit(c)} B · path ${fast} B`,
          'No extra outer Ethernet header belongs in an outer IP MTU. The inner Ethernet header is part of the encapsulated data.')),
       meter('Detour write','Fail a spine · write again',`Use all ${both} bytes without crossing the detour limit`,c=>
        show(mssFit(c)===both,`Outer packet ${mssFit(c)} B · detour ${both} B\n${mssFit(c)>both?'Dropped with DF set':(both-mssFit(c))+' B unused'}`,
          'Lower values may pass traffic. This signed order also asks for the largest payload that survives a detour.'))]),
    job('The spare missed a release','1.8 3.1 3.3 5.1','The dashboard lists the intended version. The spare leaf is still using an earlier policy.',
      'A controller stores desired state. Hardware forwards using applied state. Reading the version at just the controller cannot prove a redundant device will behave the same way.',
      `Find the stale leaf. Stage the signed policy on that leaf or on the approved pair, then drain ${last} in the test and run an actual archive write.`,
      [num('generation','Signed release to apply',rev,n%3===1?rev:rev-1,1,99),choose('target','Reconcile on',standby,n%3===2?standby:last,[last,standby,'Pair'])],
      [meter('Compare applied policy','Read device revisions after reconciliation',`Both destinations at signed release ${rev}`,c=>{
        const v=c.generation===rev, backup=synced(c);
        return show(backup,`Controller v${rev} · ${v?'signed':'revision refused'}\n${last} v${rev} · ${standby} v${backup?rev:rev-1}`,
          'The controller keeps a previous revision when it cannot apply the requested release.');
      }),meter('Drain the active leaf','Traffic drill · owner change','A full archive write reaches the standby on the detour',c=>{
        const steps=[path(c),carries(c),mssFit(c)<=both,synced(c)],stop=steps.indexOf(false);
        return show(stop<0,`Active ${last} drained · standby ${standby}\n`+(stop<0?'Archive accepted':`Stop at ${['underlay','tenant binding','packet size','standby policy'][stop]}`),
          'Check the whole path after reconciling. A valid controller record cannot carry traffic.');
      }),meter('Release manifest','Change log · compare package with approved revision',`Use approved release ${rev}`,c=>
        show(c.generation===rev,`Approved · ${rev}\nPackage requested · ${c.generation}`,
          'A valid package can still be sent to the wrong device. Compare the approval first, then read which leaf actually received the change.'))])
    ]);
}
