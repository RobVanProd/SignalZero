# Morning Market · Act XII

Outside Central Station a new market needs its first network. Open **M → Market** or use the service wall. The installation carries forward through the five jobs. A router chosen for the tills in M66 changes the gateway shown in M67 and can move the scale’s reservation in M68.

## Run the commission

| Order | Try on the wall | What to verify |
|---|---|---|
| M66 · Room for Every Stall | Enter each network in CIDR form and give it a router. Compare the draft ruler with the reserved block. | All three groups fit their smallest LANs. Every client gets a distinct address and the signal crew keeps its space. |
| M67 · A Light on the Counter | Follow a lit outlet to its switch and gateway. Compare a health response with the basket returned at dispatch. | The till receives the two-item order over HTTPS. |
| M68 · The Borrowed Scale | Match both offer timelines with the inventory. Set the reservation, apply the switch settings and renew the devices. | The scale and printer hold the correct leases. One approved source can supply new ones. All three leads stay in service. |
| M69 · Neighbors at the Market | Change the local switch ports and the routed permit list independently. | All six directions between stalls are blocked. The two shared services still work and every permit stays inside the agreement. |
| M70 · Raise the Shutters | Design the annex, choose an independent circuit and adjust the preview load. Compare the two rows as the load rises. | The full population gets fresh leases and 29 receipts in one second, including during the Canal duct cut. Booths remain isolated. |

The address preview shows usable endpoints and the client slots left after reserving a router. Several layouts and router addresses can work. Apply the draft before testing. Each sign-off needs two fresh wall readings and a readable HTTPS response from the specified **in-game console**. A change to the installation clears earlier proof. The preview slider never records evidence or changes the required load.

## How the model works

The market uses the game’s IPv4 math. Each client LAN reserves its network and broadcast addresses. A routed filter instead matches every address in its prefix. A two-address match can therefore be valid in the permit list. On this switch, two private ports cannot exchange local frames directly. Their shared uplink remains available.

The clients accept the first admitted DHCP offer. Filtering a source affects future exchanges. The old leases stay installed until the operator requests replacements. The named server, timings and hardware identifiers belong to the exercise.

The game models the outlet, switch and gateway locally. Counter requests then use dispatch and the district’s simulated DNS, TCP, certificate and HTTP checks. The public bulletin exposes service totals. The annex drill models a one-second transaction budget for each route and checks the basket endpoint. Removing a duct takes down every route sharing it. The simulator sends no traffic to a real market.

[Station model](../../src/engine/market.js) · [Service checks](../../src/engine/market-checks.js) · [Operator actions](../../src/game/market.js) · [Work orders](../../src/content/market.js)

Run `node --test tests/unit/market.test.js` for the model and save checks. After building the HTML, run `node tests/browser/ui.mjs market` for the playthrough from a completed M65 save.
