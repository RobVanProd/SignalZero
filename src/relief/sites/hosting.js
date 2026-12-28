// R76–R80. Virtual edge, Data boundary, Service model, Elastic pool.
import { siteLab } from '../field.js';

export function hosting(n) {
  const { pick, read, plan, next }=siteLab(n);
  const edge=['Chassis','Virtual appliance','Hosted proxy'];
  const vm=n%2===0, kind=vm?edge[1]:edge[0];
  const through=vm?250:600, units=2+n%5, peak=through*(units-1)+50+n*8;
  const locations=['Private','Public'], models=['Private','Public','Hybrid'];
  const assignment=pick(models), db=assignment==='Public'?locations[1]:locations[0];
  const portal=assignment==='Private'?locations[0]:locations[1];
  const loan=11+n, session=5+n%4;
  const menu=['SaaS','PaaS','IaaS'], delivery=pick(menu,2);
  const work=['Subscribe to a finished scheduler. The clinic manages users, data and settings. No code or OS maintenance.',
    'Publish our own scheduling code. The provider must patch both the runtime and operating system.',
    'Install our licensed application on a custom operating system with a clinic-managed driver.'];
  const duties=['Users and settings','App releases','Guest OS and app'];
  const weekly=[1,3,7], index=menu.indexOf(delivery);
  const demand=90+11*n, low=29+3*n, size=24+2*(n%3);
  const few=Math.ceil(low/size), many=Math.ceil(demand/size), quota=many+3;
  return plan('Data Quay','Open a cloud clinic',`Intake center ${304+n}`,
    'A second shift at the quay','Seat the new clinic without touching its neighbor’s quota. Check the service boundary, responsibility for updates and resource use at both ends of the shift.',
    ['Clinic edge','Web tier','Patient records','Worker pool'],[
      {
        title:'A home for the firewall',points:'1.2.virtual 1.2.firewall 1.3.nfv 1.3.scale 5.4.thru',
        caller:'Decide where the branch firewall can run, then provision enough forwarding capacity for the busiest minute.',
        contract:`${vm?'There is approved compute capacity and no spare rack. Security must run as software here.':'There is a fitted hardware bay and no authorized virtual host. Use local hardware.'} Peak ${peak} Mb/s. The dispatcher shares traffic evenly. Allocate the fewest whole units that carry the peak.`,
        idea:'Network functions virtualization can put firewall software on general-purpose compute. A physical appliance needs a hardware slot. Hosting location and forwarding capacity are separate design choices.',
        walk:'Check what the site can run. Divide peak throughput by the per-unit figure for that type, then round up. Retest the peak and try one fewer unit in the draft.',
        fields:[['edge','Local enforcement',kind,vm?edge[0]:edge[1],edge],['units','Forwarding units',units,units-1,1,12]],
        tests:[
          read('Placement check','Rack and hypervisor inventory','Supported local firewall',c=>[c.edge===kind,
            `Hardware bay ${vm?'full':'ready'} · VM host ${vm?'ready':'absent'}\nPlan ${c.edge}\nChassis 600 Mb/s · virtual instance 250 Mb/s · proxy handles web only`,
            'A hosted web proxy alone cannot provide the required local network firewall.']),
          read('Forwarding replay','Target platform · balanced traffic','Meet the peak with the minimum unit count',c=>[c.units*through>=peak&&(c.units-1)*through<peak,
            `Target ${kind} · ${through} Mb/s each\n${c.units} units → ${c.units*through} Mb/s\nOne fewer → ${(c.units-1)*through} Mb/s\nPeak ${peak} Mb/s`,
            'Fractional appliances cannot be deployed. Leave headroom if the design asks for it.']),
        ],
        sketch:(c,{box,bar})=>box('Target platform',bar('Peak',peak,through*7,'Mb/s')+bar('Provisioned',c.units*through,through*7,'Mb/s',2)),
      },
      {
        title:'Where the records live',points:'1.3.public 1.3.private 1.3.hybrid 4.1.local',
        caller:'Place the portal and database, then size the private interconnect only if requests must cross providers.',
        contract:`The ${portal==='Public'?'shared provider runs the elastic portal':'dedicated clinic cloud runs the internal portal'}. ${db==='Private'?'Keep records on dedicated clinic infrastructure.':'The records service contract is with the shared provider.'} Across clouds, reserve ${loan} concurrent requests of ${session} Mb/s each. Inside one cloud release all interconnect bandwidth.`,
        idea:'A private cloud serves a single organization. A public cloud offers services to customers on provider infrastructure. Integrating both forms a hybrid cloud. Public cloud placement alone gives no public access to records.',
        walk:'Follow each service’s ownership requirement. Inspect the resulting path. If it crosses the cloud boundary, multiply the simultaneous flows by the rate of each. Otherwise a local route needs no interconnect reservation.',
        fields:[['portal','Portal placement',portal,next(locations,portal),locations],['db','Records placement',db,next(locations,db),locations],['capacity','Interconnect reservation',assignment==='Hybrid'?loan*session:0,assignment==='Hybrid'?0:loan*session,0,200,'Mb/s']],
        tests:[
          read('Portal ownership','Service placement','Portal on contracted platform',c=>[c.portal===portal,
            `${c.portal} cloud · portal\nContract · ${portal==='Public'?'shared provider':'dedicated clinic cloud'}`,
            'A public-facing service can still have a private database. Follow the actual platform requirement.']),
          read('Storage location','Data residency inventory','Records on contracted platform',c=>[c.db===db,
            `${c.db} cloud · records\nContract · ${db==='Public'?'shared provider':'dedicated clinic cloud'}`,
            'Check backup copies as well when applying a real residency policy.']),
          read('Boundary load','Two-tier flow replay','Reserve exactly the cross-cloud load',c=>{
            const crossed=c.db!==c.portal, requested=crossed?loan*session:0;
            return [c.capacity===requested,`${crossed?'Hybrid':c.portal} · ${crossed?loan:0} crossings × ${session} Mb/s\nDemand ${requested} Mb/s · reservation ${c.capacity} Mb/s`,
              'Moving one tier can introduce a new bottleneck. Recheck the boundary after both placements are settled.'];
          }),
        ],
        sketch:(c,{signal})=>signal('Application path',[['Web',c.portal],['Link',c.portal===c.db?'Local':c.capacity+' Mb/s'],['Data',c.db]]),
      },
      {
        title:'The unowned update',points:'1.3.saas 1.3.paas 1.3.iaas 3.1.patch 3.1.os',
        caller:'The maintenance queue has an unassigned item. Match the purchase to the software team’s needs and book the correct support shift.',
        contract:`${work[index]} In this contract a finished subscription takes 1 staff-hour per site, an app on a managed runtime takes 3 and a clinic-managed guest OS takes 7. Reserve exactly enough time for ${n+2} sites.`,
        idea:'SaaS delivers an application. PaaS runs your code on a managed platform. IaaS lets you manage a guest operating system. Even a fully hosted application leaves account, data and configuration decisions to the customer.',
        walk:'Find who must deploy code and patch the OS. Read the responsibility record for your purchase. Multiply the contracted local effort by the number of sites in scope.',
        fields:[['model','Service purchase',delivery,next(menu,delivery),menu],['hours','Clinic shift',weekly[index]*(n+2),weekly[index]*(n+2)+2,0,100,'h']],
        tests:[
          read('Patch queue','Responsibility handoff','Customer controls exactly the required layers',c=>[c.model===delivery,
            `${c.model} · customer handles ${duties[menu.indexOf(c.model)]} plus data\nOS patches → ${c.model==='IaaS'?'clinic':'provider'}\nApplication release → ${c.model==='SaaS'?'provider':'clinic'}\nRequest · ${work[index]}`,
            'Confirm the contract for a specific product. These packages use the standard responsibility split.']),
          read('Staff calendar','Signed scope · required package','No open hours or excess booking',c=>[c.hours===weekly[index]*(n+2),
            `${n+2} sites · ${weekly[index]} h each\nBooked ${c.hours} h · balance ${c.hours-weekly[index]*(n+2)} h`,
            'The work remaining with your team drives its maintenance calendar.']),
        ],
      },
      {
        title:'The burst that stayed all night',points:'1.3.scale 1.3.elastic 1.3.tenant 5.4.bottle',
        caller:'Protect the neighboring tenant and let the clinic return unused workers after the evening peak.',
        contract:`One worker handles ${size} visits per minute. Quiet ${low}, peak ${demand}. ${quota} shared workers, 3 promised to another tenant at all times. Set the smallest floor for quiet demand and the smallest ceiling for peak demand. The lab scales immediately.`,
        idea:'Scalability is the ability to handle growth. Elasticity adds and releases resources as demand changes. On shared infrastructure an overgenerous ceiling can remove capacity guaranteed to a neighbor.',
        walk:'Divide each demand by one worker’s capacity and round up separately. Compare the peak ceiling with the shared pool minus the other tenant’s guarantee. Verify that workers are released after the peak.',
        fields:[['floor','Worker floor',few,few+2,0,14],['ceiling','Worker ceiling',many,many+2,1,14]],
        tests:[
          read('Quiet replay','Minimum capacity test','Enough for quiet demand with no idle worker',c=>[c.floor===few,
            `Floor ${c.floor} × ${size} → ${c.floor*size} visits/min\nQuiet ${low} · one fewer would carry ${Math.max(0,c.floor-1)*size}`,
            'A high floor keeps workers allocated long after the surge ends.']),
          read('Tenant replay','Maximum allocation stress test','Peak fits while neighbor keeps 3 workers',c=>[c.ceiling*size>=demand&&quota-c.ceiling>=3,
            `Peak ${demand} · capacity ${c.ceiling*size} visits/min\nShared pool ${quota} · maximum allocation ${c.ceiling}\nRemaining ${quota-c.ceiling} · protected 3`,
            'Check guarantees under simultaneous demand. A neighboring tenant may claim its full reservation.']),
        ],
        sketch:(c,{box,bar})=>box('Worker reservation',bar('Quiet floor',c.floor,quota,'workers')+bar('Peak ceiling',c.ceiling,quota,'workers',2)+bar('Neighbor',3,quota,'workers')),
      },
    ]);
}
