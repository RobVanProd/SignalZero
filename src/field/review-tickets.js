// A change reviewer predicts specific observable consequences. The answers
// come from the field instrument at the assigned site, never this catalog.
// Test indices refer to that instrument's acceptance list.
const ticket=(field,topic,i,a,j,b)=>({field:'F'+field,topic,checks:[{i,q:a},{i:j,q:b}]});

export const TRAYS=[
  [
    ticket('41','1.1',0,'Does the first frame get to the router?',2,'Does the records request reach the server before its TTL runs out?'),
    ticket('22','1.2',0,'Does the probe get a ready response?',1,'Can the surviving zone serve the full peak if A goes offline?'),
    ticket('21','1.3',1,'Will the worker reach the vendor from the approved address?',2,'Is the worker free of any direct public mapping?'),
    ticket('43','1.4',0,'Does traffic fit the shared uplink?',2,'Do unrelated access ports stay free of the announcement?'),
    ticket('13','1.5',1,'Does the far transmitter feed the local receiver?',2,'Are the connectors clean and receive power within the operating window?'),
    ticket('46','1.6',1,'Can all three clinics communicate after losing the hub?',2,'Does the cost of the spare lines fit the limit?'),
    ticket('02','1.7',1,'Can the desk deliver a frame directly to the printer?',3,'Can it fetch the chart from beyond the router?'),
    ticket('10','1.8',0,'Will the terminal learn an IPv6 default router?',2,'Will it get its IPv6 address by the required method?'),
  ],[
    ticket('08','2.1',0,'Does OSPF carry the branch traffic in normal service?',1,'Does the backup cover the entire branch when OSPF fails?'),
    ticket('39','2.1',1,'Will West take over and serve the desk following the uplink failure?',2,'After a handover to West, will East be active and serve the desk again?'),
    ticket('07','2.2',0,'Can the desk complete a round trip on its assigned network?',1,'Can the phone complete its own round trip?'),
    ticket('09','2.2',0,'Does the nominated switch win the root election as required?',2,'Does service return within the time limit after a cut?'),
    ticket('16','2.3',1,'Is the lobby clear of audible conflicts?',2,'Is the platform clear of audible conflicts?'),
    ticket('17','2.3',1,'Is the bonded block aligned and permitted?',3,'Does the cart get the required useful rate?'),
    ticket('14','2.4',1,'Can a single radio port supply the requested class?',2,'Can all requested equipment start with the required power left over?'),
    ticket('15','2.4',0,'Will both power strips stay within their ratings?',1,'Will the UPS cover the outage with the minimum number of packs?'),
  ],[
    ticket('34','3.1',1,'Can the original site settings be restored?',2,'Can the batches finish on time with enough switches serving?'),
    ticket('31','3.2',0,'Can the monitor poll the correct uplink counter?',2,'Will the link-down trap reach the manager?'),
    ticket('32','3.2',0,'Will the switch clock match the reference?',1,'Will the collector receive exactly the required switch events?'),
    ticket('36','3.3',0,'Is the potential loss of records within the target?',1,'Will the service be usable in time, including validation?'),
    ticket('38','3.3',0,'Will the primary stay active after one missed probe?',2,'Will even the last client meet the recovery deadline?'),
    ticket('03','3.4',2,'Can every cart get a lease?',3,'Can at least one cart get a lease and reach the records subnet?'),
    ticket('04','3.4',0,'Will the secondary load the zone?',2,'Will the desk open the current site in time?'),
    ticket('30','3.5',1,'Does the approved jump source allow only the operator role?',2,'Can an operator reach the edge console during the cut?'),
  ],[
    ticket('56','4.1',0,'Will the collector receive new readings?',2,'Will the controllers remain isolated?'),
    ticket('59','4.1',0,'Can the technician work at both ends of the window?',2,'Are both location and second factor checks enforced?'),
    ticket('89','4.1',0,'Does the export meet the payment contract?',2,'Does the youngest batch expire on its scheduled day?'),
    ticket('29','4.2',0,'Will the unauthorized issuer be isolated?',2,'Will the affected desk actually have a correct lease?'),
    ticket('58','4.2',0,'Will the unapproved radio lose its connection?',1,'Will all registered radios remain online?'),
    ticket('60','4.2',0,'Will the bookmark preserve the right camera and minute?',3,'Will staff still be able to enter and leave as required?'),
    ticket('28','4.3',1,'Can a managed staff laptop use the internal application?',3,'Is a new client confined to enrollment during an identity outage?'),
    ticket('57','4.3',1,'Can every approved device use its assignment?',2,'Will an extra device be isolated while the approved set stays online?'),
  ],[
    ticket('67','5.1',1,'Does the repeat test isolate the moved desk?',3,'Is the shared symptom captured in a separate case?'),
    ticket('11','5.2',0,'Does the encoder meet its rate in both directions?',1,'Does the recorder meet its rate in both directions?'),
    ticket('12','5.2',1,'Do the two ends make a straight-through run?',2,'Can the line pass certification under load?'),
    ticket('91','5.3',0,'Do both affected carts receive a lease on this ward?',1,'Does the fixed station keep its original settings?'),
    ticket('94','5.3',1,'Can the terminal use the right VLAN on the untagged port?',2,'Is the nurse call port preserved?'),
    ticket('18','5.4',0,'Does each bay have enough signal in both directions?',2,'Will the street reading stay within the limit?'),
    ticket('66','5.5',0,'Is this the edge port the handset uses?',2,'Does the plan target the approved port and preserve its data VLAN?'),
    ticket('68','5.5',0,'Will the private lookup return the server address?',2,'Will the attached trace contain the client exchange?'),
  ],
];
export const reviewTicket=id=>TRAYS.flat().find(t=>t.field===id);
