// Dispatch hears from the people responsible for opening a service. A
// callback runs three local checks. Each team tests from its own boundary,
// so loss of a carrier at one site cannot silence the other test rigs.
const call = (title, caller, message, returned, stations) => ({ title, caller, message, returned, stations });
const probe = (field, label, target) => ({ field, label, target });

export const CALLS = [
  call('First patient', 'Admissions · City Clinic',
    'Seven people in the queue and the new desk still has a red tag. I need a certified outlet and a secure visit to the current admissions site before I can open.',
    'Desk released. First patient checked in.', [
      probe('F12', 'Certify the new outlet', 'The permanent link must carry a full load near the lift within the purchase limit.'),
      probe('F04', 'Look up the admissions site', 'Both DNS servers and the desk have to point to the new site within a minute.'),
      probe('F05', 'Open a secure session', 'The public URL must load over HTTPS with the management address kept private.'),
    ]),
  call('Morning rounds', 'Charge nurse · Ward B',
    'We have to sign out the mobile carts in ten minutes. The checkout test stopped. Can every cart get a clear channel, stay on staff Wi-Fi and check in?',
    'All carts signed out. We can start rounds.', [
      probe('F17', 'Send a test scan', 'Use the installed radio and a clear block wide enough for the scanner.'),
      probe('F19', 'Cross the hall as staff', 'Preserve staff access across the hall while keeping signed-in guests separate.'),
      probe('F03', 'Renew the whole fleet', 'Every cart needs a lease and a path to records. Do not lease the fixed equipment addresses.'),
    ]),
  call('A borrowed desk', 'Relief supervisor · The Watch',
    'A relief crew is taking the shared desks. The handover test came back incomplete. Prove both the phone and the computer work, then check what happens with an unknown device.',
    'Handsets and laptops released to the relief crew.', [
      probe('F57', 'Plug in the replacement set', 'Admit the assigned devices. Isolate anything extra and close the spare jack.'),
      probe('F28', 'Present a staff identity', 'Authenticate a managed device, then exercise both an unknown client and a failed identity server.'),
      probe('F07', 'Follow voice and data upstairs', 'The phone, workstation and management paths must all work over the same riser with matching native VLANs.'),
    ]),
  call('Platform change', 'Platform manager · Central',
    'We have to move the express to another platform. The announcement drill failed. I need the powered equipment, ticket radios and display feed ready before I move the crowd.',
    'The change of platform is on the boards. Staff radios are clear.', [
      probe('F14', 'Cold-start the platform switch', 'Keep cameras, phones and both new radios powered simultaneously with a 15 W reserve.'),
      probe('F16', 'Survey the ticket radios', 'Use separate channels for the two local cells and the fixed radio. Include the depot at the platform.'),
      probe('F43', 'Send a platform bulletin', 'One program must reach every subscribed screen without spilling onto other ports or saturating the uplink.'),
    ]),
  call('Stay on the line', 'Duty controller · Dispatch',
    'My acceptance call runs the length of the concourse while the noon copy runs. The circuit also has to survive a cut. We lost clearance for the exercise.',
    'Walk complete. I heard every word through the handover and cut.', [
      probe('F18', 'Walk the concourse', 'A handset needs coverage both ways and an overlap for roaming. Respect the street limit.'),
      probe('F33', 'Start the noon copy', 'Voice and chart traffic must keep their targets while the copy runs at its best sustainable rate.'),
      probe('F25', 'Drop the primary carrier', 'Meet both the normal and fallback call limits while replication continues.'),
    ]),
  call('The last image', 'Radiology · Branch Clinic',
    'The hospitals are holding back a batch of images. Our acceptance test includes the 10 gigabit uplink, the private path and a full-size upload. Which part should I send an engineer to?',
    'The private path passed. Last image received.', [
      probe('F13', 'Measure the optical link', 'The installed optics must exchange 10 Gb/s with usable receive power in both directions.'),
      probe('F27', 'Send between the clinics', 'Protect both complete networks across the tunnel and leave ordinary internet access working.'),
      probe('F42', 'Compare small and bulk uploads', 'Use the largest payload that clears the underlay with the tunnel headers and no fragmentation.'),
    ]),
  call('Open the archive', 'Records custodian · Data Quay',
    'I need the ward to read archived cases during a maintenance cut. The rehearsal came back short. Check the tenant path, replication links and the file and database stores.',
    'Maintenance approved. The ward can still read its cases.', [
      probe('F23', 'Request a record from the ward', 'Connect just the two tenant networks with working routes in both directions.'),
      probe('F48', 'Unplug a replication member', 'Keep the storage trunk and its independent flows moving after one member is lost. Avoid unused capacity purchases.'),
      probe('F49', 'Remove one storage fabric', 'Files and raw blocks use separate services. Preserve the database and keep its volume away from desktops.'),
    ]),
  call('The eight o’clock rush', 'Appointments · Central',
    'Public bookings open at eight. The rehearsal has to handle the rush, lose a zone, then switch to standby. We still have a hold on opening the queue.',
    'The queue is open. Standby and peak-load checks both passed.', [
      probe('F51', 'Replay the morning rush', 'Reach the private database and scale up for the rush, then give back the extra workers.'),
      probe('F22', 'Take each service zone offline', 'Send requests to ready workers only. Survive either zone outage on the smallest sufficient reservation.'),
      probe('F38', 'Promote the standby site', 'Ignore a single missed probe and restore service for even the last caching client in time.'),
    ]),
  call('Permission to cut', 'Street works · Ward B',
    'My crew can’t lift the first duct cover until you release the backup paths. We need separate cut tests on the riser, floor gateway and branch route.',
    'Cut permit signed. We can open the duct.', [
      probe('F09', 'Cut the active riser', 'Keep the nominated root and a loop-free tree. The spare must take over within three seconds.'),
      probe('F39', 'Remove the router uplink', 'Keep one gateway address before, during and after a failure of the preferred path.'),
      probe('F08', 'Withdraw the branch route', 'Prefer learned routes normally and retain backup coverage for the entire branch without moving unrelated networks.'),
    ]),
  call('Work from home', 'Out-of-hours desk · City Clinic',
    'I’m bringing the on-call team online from home. The remote service test failed. Check the nurse’s access, portal policy and the operator’s emergency console separately.',
    'The nurse is on the portal. Operations can still reach the console during a cut.', [
      probe('F26', 'Connect the nurse’s device', 'Use the authorized identity, private lookup path and approved route for video.'),
      probe('F24', 'Open the internal portal', 'All approved clients need both request and reply traffic. Keep all other connections closed.'),
      probe('F30', 'Reach the emergency console', 'Only the approved jump host and operator role may reach the router, even if the production duct is lost.'),
    ]),
  call('Second opinion', 'Duty analyst · The Watch',
    'A few people saw a page they didn’t expect in the hall. Don’t jump to a cause. We need the managed radio list, the address source and the recorded DNS exchange checked before we close this report.',
    'The response file is complete. Approved equipment remains in service.', [
      probe('F58', 'Reconcile the radio inventory', 'Isolate only an unapproved radio. Keep the event record and approved coverage.'),
      probe('F29', 'Compare the address offers', 'Accept leases from the trusted uplink alone. Keep the printer and other desks working.'),
      probe('F35', 'Review the saved exchange', 'Use the scoped reply evidence to decide whether to follow the delivered answer or the application cache.'),
    ]),
  call('The flood drill', 'Continuity office · Branch Clinic',
    'We ran the flood exercise last night. I can’t sign the report until the recovery targets, restored index and dispatch circuit budget all stand up to a repeat.',
    'Exercise closed. The recovery numbers match the restored service.', [
      probe('F36', 'Time an isolated recovery', 'Stay within the data-loss, downtime and cost limits and prove a copy really restores.'),
      probe('F37', 'Open the recovered index', 'Recover the last valid record in order. Validate the service before release.'),
      probe('F40', 'Replay circuit outages', 'Reconcile the reliability figures and fund the lowest-cost option that meets the downtime budget.'),
    ]),
  call('Temperature rounds', 'Facilities · Public hall',
    'Facilities can’t sign the handover for our temperature monitors. The radio capacity, isolation test and cabinet access review are all part of the same permit.',
    'Monitoring back in service. The access review is on file.', [
      probe('F20', 'Run both radio cells at handover', 'Keep legacy devices on 2.4 GHz and preserve at least 20% idle airtime on both bands.'),
      probe('F56', 'Send a reading to the collector', 'Deliver telemetry, keep visitor access available and maintain isolation around the control network.'),
      probe('F60', 'Match badge and camera events', 'Reconcile the clock offsets before preserving the right interval. Protect the rack and keep safe exits clear.'),
    ]),
  call('A missing minute', 'Control room · The Watch',
    'The review team wants a reliable record of the shift change. The wall feed, port alarms and event order have to agree. We failed the replay.',
    'Video, alerts and events are ready for the review team.', [
      probe('F11', 'Replay the video wall feed', 'Run both video links at their agreed full-duplex rates under load.'),
      probe('F31', 'Replay the uplink alerts', 'Report congestion and a link-down event without paging on normal peaks.'),
      probe('F32', 'Align the event records', 'Put the events on a common timeline and preserve the required detail without routine noise.'),
    ]),
  call('Annex addressing', 'Move coordinator · Ward B',
    'The annex teams share a move date. We need three pools for building services, a records desk that prints and a check-in kiosk that keeps its address. Our sign-off is still outstanding.',
    'Annex cleared for the move. The fixed addresses are accounted for.', [
      probe('F06', 'Check the building allocations', 'Use the smallest fitting networks for cameras, readers and phones. Stay inside the assigned block and avoid overlap.'),
      probe('F02', 'Print and retrieve a chart', 'Use the prescribed prefix and next hop. The printer is local and the chart server is beyond the router.'),
      probe('F45', 'Cycle the kiosk and carts', 'Preserve the kiosk binding and static printer while renewing all carts under the lease policy.'),
    ]),
  call('The night electrician', 'Construction office · City Clinic',
    'Before we return the keys, I need the rack powered through an outage, the floor fiber on the right panel and three desks back on their assigned ports. The handover was returned to me.',
    'Equipment room accepted. The electrician can return the keys.', [
      probe('F15', 'Rehearse a power failure', 'Respect strip loads and cooling. Provide the required gateway runtime with the minimum battery order.'),
      probe('F50', 'Trace the floor fiber', 'Match the far optic and installed media. Patch directly to the right floor without adapters.'),
      probe('F01', 'Test the three wall outlets', 'Each desk must reach its assigned service through a different live switch port.'),
    ]),
  call('Two halls, three clinics', 'Expansion team · Data Quay',
    'Tomorrow’s migration joins the server halls and the clinics. The design review still has a red flag. Prove both the normal paths and the failure plan before we commit.',
    'The inter-site design is signed off for the migration.', [
      probe('F47', 'Remove each spine in turn', 'Keep every rack reachable at the cheapest sufficient uplink rate through either outage.'),
      probe('F53', 'Move a full frame between halls', 'Preserve tenant isolation, match the overlay and use the smallest sufficient underlay MTU.'),
      probe('F46', 'Remove the metropolitan hub', 'Keep all three clinics connected to each other after hub loss within the spare circuit budget.'),
    ]),
  call('Two generations', 'Migration desk · Branch Clinic',
    'We are moving to IPv6 in stages. The new terminal, the old routed desk and the IPv6-only floor each have a test. We can’t retire this checklist yet.',
    'The old desk and both stages of the IPv6 rollout have passed.', [
      probe('F10', 'Start the new records terminal', 'Obtain the expected IPv6 addressing and default router while retaining the IPv4 path.'),
      probe('F41', 'Trace the older desk request', 'Deliver a packet through the first-hop router to the final server with the minimum working TTL.'),
      probe('F54', 'Look up the two booking targets', 'Translate the legacy destination and keep native IPv6 traffic on its own route.'),
    ]),
  call('An hour to change', 'Change manager · Ward B',
    'The contractor arrives in an hour. Our change rehearsal stopped. I need the asset list, timed access and a rollback that keeps the floor online.',
    'Change window approved. The rollback is on file.', [
      probe('F55', 'Audit returned and installed units', 'Keep live locations supported and clean returned equipment before release. Stay within the change budget.'),
      probe('F59', 'Try the technician’s access window', 'Allow only the named work from the right place at the right time. Keep audit access read-only.'),
      probe('F34', 'Run a rollout and rollback', 'Use the approved revision, a tested restore point and a safe batch size for the floor.'),
    ]),
  call('Publish the timetable', 'Public information · Central',
    'The new timetable goes live at dawn. The email notice, public cache and private update worker all have to pass their own release checks. We’re holding the announcement.',
    'Publication complete. The public sees the new timetable and private pages stay private.', [
      probe('F44', 'Deliver the staff notice', 'Prove inbound routing, the provider reverse check and authenticated staff submission.'),
      probe('F52', 'Read through both edge sites', 'Keep public content fresh and close to readers during withdrawal without caching account pages.'),
      probe('F21', 'Update the private worker', 'Use the approved public source for updates while keeping the worker private and the status page public.'),
    ]),
].map((c, i) => ({ ...c, id: 'D' + String(i + 1).padStart(2, '0') }));

export const callFor = id => CALLS.find(c => c.id === id);
export const callUsing = field => CALLS.find(c => c.stations.some(s => s.field === field));
