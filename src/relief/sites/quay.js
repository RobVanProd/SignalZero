// R31–R35. Cloud allocations, private resolution, state and return ports.
import { fieldTools } from '../field.js';

export function quay(n) {
  const {pick,rotated,num,choose,meter,job,show,station}=fieldTools(n);
  const addr=`10.48.${n+20}.`, free=(n%4)*64, split=rotated([0,64,128,192],n+1);
  const zone=pick(['West','East','South']),lb='edge-'+(20+n),admin='ops-'+(n+9),service=pick([8443,443,9443,7443]);
  const word=pick(['audit','feed','status','notices']), fqdn=word+'.quay.example';
  const publicIP=`203.0.113.${40+n}`, privateIP=`172.20.${n+2}.9`;
  const low=49152+n*32,high=low+15, gateway=pick(['Link A','Link B','Link C']);
  const peer=`172.20.${n+2}.0/24`,paths=['Link A','Link B','Link C'];
  const order=[`${addr}${split[0]}/26 storage`,`${addr}${split[1]}/26 office`,`${addr}${split[2]}/26 partner`];
  const segment=c=>{
    const width=2**(32-c.len);
    const valid=c.start%width===0 && c.start+width<=256;
    const busy=split.slice(0,3).filter(x=>c.start<x+64 && c.start+width>x);
    return {width,valid,busy,route:valid && !busy.length && width===64};
  };
  const internal=c=>c.view==='Private' && c.route===gateway;
  const worker=c=>(c.allow===lb||c.allow==='All') && c.port===service;
  const replies=c=>c.first<=low && c.last>=high;
  const site=station('The Watch','Private cloud crossing',`${zone} landing · ${fqdn}`,
    'One public door','Deliver public notices through a load balancer. The municipal feed behind it must stay on a private connection. A successful request is only half the test.',
    [`New worker VPC needs 50 interfaces. Use the smallest whole block in ${addr}0/24. Five addresses per subnet are reserved by this provider. Existing allocations · ${order.join(', ')}.`,
     `The private endpoint for ${fqdn} is ${privateIP}. It lives in ${peer} on ${gateway}. Public DNS returns ${publicIP}. Keep the office’s feed off the internet.`,
     `Allow only the load balancer group ${lb} to initiate TCP to workers on ${service}. The operations group ${admin} has its own management path. The stateful group tracks replies.`,
     `A separate stateless subnet filter must let worker replies reach exactly the balancer’s source ports ${low}–${high}. Traffic outside that window is reserved for other services.`],
    ['Office','Private link','Balancer','Worker VPC'],
    [
    job('A collision in the cloud','1.3 1.7 3.1','The provider rejects a peer connection. Two local networks look usable when inspected one at a time.',
      'A virtual private cloud (VPC) has its own address plan. Direct peering here requires non-overlapping routes. This provider reserves five addresses per subnet, including network and broadcast.',
      'Use 50 plus five addresses, then find the smallest power of two. Mark the occupied blocks before choosing the start. The partner prefix matters even when it is not locally attached.',
      [num('start','Worker subnet start',free,split[0],0,255,'last octet'),num('len','Subnet prefix',26,n%2?26:27,24,29,'bits')],
      [meter('Provider capacity','Subnet calculator · allocation request','Smallest aligned subnet for 50 interfaces',c=>{
        const s=segment(c);
        return show(s.valid&&s.width===64,`${addr}${c.start}/${c.len} · ${s.valid?'aligned':'boundary rejected'}\n${s.width} total − 5 reserved = ${s.width-5} interfaces`,
          'Use this provider’s reservation policy. Count each reserved address once.');
      }),meter('Peering preflight','Route comparison · all joined networks','No overlap with office, partner or storage',c=>{
        const s=segment(c);
        const base=c.start-c.start%s.width;
        if(!s.valid)return show(false,`Requested .${c.start}/${c.len} · boundary rejected\nContaining block .${base}–.${base+s.width-1}`,
          'Start on a subnet boundary before comparing the block with the other networks.');
        return show(!s.busy.length,`Requested .${c.start} through .${c.start+s.width-1}\n`+(s.busy.length?'Conflicts with '+s.busy.map(k=>order[split.indexOf(k)]).join(' and '):'No intersections'),
          'A seemingly free local prefix can already be in use on the other side of a peer.');
      })]),
    job('The public shortcut','1.3 2.1 3.4 4.1','The office has a private connection. Check the reply its resolver returns and the route the browser actually takes.',
      'Split-horizon DNS can answer one name differently for internal and external clients. A private response also needs a route to its address. A successful public response can violate the signed path.',
      `Resolve the feed from the office. Compare the answer with the private endpoint, then trace the matching route. Keep the public listener available to the public.`,
      [choose('view','Office DNS view','Private',n%2?'Private':'Public',['Private','Public']),choose('route',peer+' next hop',gateway,pick(paths,1),paths.concat('NAT'))],
      [meter('Two DNS views','Look up '+fqdn,'Private result inside, public result outside',c=>
        show(c.view==='Private',`Office · ${c.view==='Private'?privateIP:publicIP}\nStreet · ${publicIP}`,
          'A split view changes the address returned to the office. It does not create the route.')),
       meter('Trace the feed','Office HTTPS · inspect egress','Reach the private endpoint without a public hop',c=>
        show(internal(c),c.view==='Public'?`Default → NAT → ${publicIP}\nHTTP 200 · public egress`:`${peer} → ${c.route}\n${internal(c)?'Private endpoint · HTTP 200':'No path to endpoint'}`,
        'Use the observed next hop, even when an HTTP request returned 200.'))]),
    job('A wide worker rule','1.3 1.4 4.1 4.3','The service must accept a connection through the load balancer and refuse the same request from a management desk.',
      'A stateful security group can refer to another group as a source. Once it admits a connection it tracks the return traffic. A group containing every source grants more access than a listener needs.',
      'Match the approved group and the worker’s destination port. Inject a single request at the group boundary from each source. The management desk should remain unable to start this connection.',
      [choose('allow','Inbound source group',lb,n%2?'All':admin,[admin,lb,'All','None']),num('port','Worker TCP port',service,n%3?service:80,1,65535)],
      [meter('Approved request','Security group · SYN from '+lb,`Admit the new TCP ${service} connection`,c=>
        show(worker(c),`${lb} → worker:${service}\n${worker(c)?'Admitted · reply state created':'Dropped · no state'}`,
          'The balancer opens a new backend connection. Check the source the worker sees.')),
       meter('Other source','Security group · replay from '+admin,'No application rule for management hosts',c=>{
         const wide=c.allow==='All'||c.allow===admin;
         return show(!wide,`${admin} → worker:${c.port}\n${wide?'Rule admits an extra source':'No matching allow'}`,
           'The authorization check applies even when nothing happens to be listening at that instant.');
       }),meter('Unassigned worker','Policy simulation · unrelated group','No new session from an unrelated group',c=>
          show(c.allow!=='All',`sandbox → worker:${c.port}\n${c.allow==='All'?'New session allowed':'No matching allow'}`,
            'A broader rule can admit the load balancer while admitting unrelated workers. Check a source that is neither the balancer nor the administrator.'))]),
    job('The first request works','1.3 1.4 4.3 5.3','The first backend connection works after a restart. Check how the return filter handles all later sockets and the two adjacent ports.',
      'A stateless network access list evaluates each packet independently. The client’s temporary source port becomes the reply destination. The server’s listening port is now the reply source.',
      `Read the first and last approved client ports. Configure the inclusive destination interval for replies. Check the ports immediately outside both ends and then run the entire path.`,
      [num('first','Reply destination from',low,n%2?low:low-4,1,65535),num('last','Reply destination through',high,n%2?low+3:high+4,1,65535)],
      [meter('Socket sweep','Stateless filter · all 16 sockets plus boundaries','All 16 replies admitted and both neighbors denied',c=>{
        const count=Math.max(0,Math.min(c.last,high)-Math.max(c.first,low)+1);
        const extra=Math.max(0,c.last-c.first+1-count);
        return show(count===16&&!extra,`Request ${lb}:${low} → worker:${service}\nReply worker:${service} → ${lb}:${low}\n${count}/16 pass · ${extra} extra ports open`,
          'The filter does not remember a matching inbound request. A connection that works once is an incomplete sample.');
      }),meter('Full publication','Office test · rotate worker connections','Every notice delivered through the private path',c=>{
        const gates=[segment(c).route,internal(c),worker(c),replies(c)];
        const i=gates.indexOf(false);
        return show(i<0,i<0?'16 of 16 notices · private path · HTTP 200':'First stop · '+['worker allocation','office route or DNS','worker group','reply interval'][i],
          'An availability test cannot prove least privilege. The negative tests remain part of the order.');
      })])
    ]);
  site.block={id:'len',start:null,held:5,base:addr};
  return site;
}
