# Practicing address assignment and name resolution

Open **Practice lessons** on the title screen or **Field missions → Training route**. The latter also works without WebGL at `?field=route`. Begin with Next hop if local delivery, ARP or the default gateway is unfamiliar.

Each lesson starts with a working network. Make a prediction, run the commands and compare the output with **Network**. The command buttons fill the prompt. Press Enter or Run to send the command. On a phone, use the Lesson, Network and Console tabs. The final case hides the command suggestions and trainer notes. Choosing **Show me** records the help and explains a repair. You still need to restore service.

Leaving and returning starts the current step over. The saved record includes the selected case, predictions, hints, explanation and use of help. Edits on the practice server affect that bench alone. The training route, campaign and exam keep their own records.

| Lesson | First observation | Change to investigate | Apply it in the district |
|---|---|---|---|
| L02 · The borrowed address | A fresh DHCP lease needs four messages. A normal renewal can use two. | A host with a current lease can keep working while a new client on the same LAN falls back to a link-local address. | M02, M07, M10 |
| L03 · A name on the move | A direct DNS query and a successful health request answer different questions. | An application can keep trying a retired address even while a direct lookup returns the current one. | M03, M15, M16 |

## What the bench models

PC-A and PC-B are Windows clients. R1 faces them on Gi0/0. Gi0/1 faces SRV, the Ubuntu server on the other network. The two bench plans change the subnet, gateway and server addresses. Lesson 2 uses DHCP and a relay. Lesson 3 uses fixed client settings, a single authoritative BIND zone, application caching and an HTTPS health endpoint.

- **L02** follows discovery, renewal, lease lifetime, APIPA, interface helpers and server logs. An edit in nano lets the player compare a failed startup with a service that starts and issues a lease. The final test requires a successful request on the affected client, usable settings, a working path for new leases and a fresh ping after the last change.
- **L03** follows A records, TTLs, direct and cached lookups, zone edits, serial numbers and application status. A successful test at another path or on another desk cannot satisfy the health check. The live DNS publication must be correct even if a client can use a cached answer. A changed publication also needs a higher serial to meet the operating procedure.

The exchange view uses the simulator’s observations. DHCP shows the client side. The router relays to the server separately. TCP setup and application results are summarized. The DNS server has no secondary and a serial change alone cannot expire an existing client cache. Windows and IOS output have not been validated against physical machines. The Linux comparison in [Lesson 1](VALIDATION.md) has a narrower scope.

## A facilitator’s check for transfer

Use a separate browser profile for each participant. Tell the learner which service should work, then let them choose what to measure. Keep notes on any missing controls or unclear instructions. The following direct links select a specific final case, restart that lesson and omit the rest of the course. Keep the fault parameter out of view while the learner works.

| After studying | One final case | Different case 48–72 hours later |
|---|---|---|
| DHCP | `?lesson=L02&start=transfer&fault=stopped` | `?lesson=L02&start=transfer&fault=no-helper` |
| DNS | `?lesson=L03&start=transfer&fault=old-cache` | `?lesson=L03&start=transfer&fault=old-zone` |

Alternate the order for half of the group. On each case, record whether the learner asked for help. Before showing the multiple-choice explanation, let them answer in their own words. Give one point for each observable part.

1. The explanation places the fault on the correct device and service.
2. It cites a reading that distinguishes the cause from a plausible alternative.
3. It explains the mechanism and uses the affected client’s final result to support the repair.

Keep the explanation, independent repair and later repair as separate outcomes. A learner who recovered the service by trying several changes can still need help explaining the mechanism. A learner who could explain it but could not find the editor needs different support. Repeat in an authorized lab on different addresses and tools before drawing any conclusion about real-world transfer.

This is a proposed exercise. No learner results have been collected for these lessons. The original [Lesson 1 protocol](PLAYTEST.md) still measures only L01.
