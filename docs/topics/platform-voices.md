# Platform Voices · Act XI

The board at Central Station is back online after [The First Train](../CURRICULUM.md). Now the call for Data Quay breaks up. Six speakers, two caption strips and a recording archive share station equipment. The final order switches the program to River Clinic and introduces a reserve encoder.

## Run a shift

Open the service wall or press **M → Audio**. The yellow order lists the approved program, limits and exceptions. Change one setting, apply it and compare the monitor with your prediction. Select a speaker to see its access VLAN and whether frames reached the decoder. A pending form leaves the live readings alone.

| Order | Try this on the station monitor | What the comparison reveals |
|---|---|---|
| M61 · Six Speakers, One Line | Count streams at the source, then inspect a receiver and an unrelated desk. | A complete call needs enough capacity, the right listeners and the correct UDP destination. A quiet desk proves little if the call never played. |
| M62 · The West Hall | Compare East with West, then compare W3 with its neighbors. | A trunk filters tags for the whole hall. An untagged decoder depends on its own access VLAN. Test an excluded tag too. |
| M63 · After the Chime | Compare startup, 95 seconds and the moment after W3 leaves. | A fresh membership can expire. Removing a shared uplink can silence other listeners. A flooded VLAN can hide either fault. |
| M64 · Every Word Counts | Compare the first ten queue samples with the full second of delivery counters. | A low average can hide a burst. A small queue can also mean the sender is holding the recording back. Count late, dropped and held packets separately. |
| M65 · One Voice on Track Three | Inspect the main encoder, then rehearse a single missed heartbeat and a sustained loss. | Two active senders are a fault even if a wrong group hides the second voice. A timely takeover also needs a usable path for audio and captions. |

The preview buttons work on copies. Use the **Sign-off** buttons to record both requested measurements. Read the passenger transcript from the workstation and IP family on the order using the **in-game console**. A successful transcript describes one ordinary call. The wall checks cover conditions outside that sample. Repeat the evidence after any further change and keep other district services running.

Each incident has a field warm-up, a prediction before you start, a guided route, optional hints and a comparison after completion. For independent practice, work from the order and describe the expected receiver reading before each deployment.

## What the simulator measures

- **Delivery.** The 10 Mb/s shared line carries captions at 1 Mb/s and each audio copy at 2 Mb/s. The station models overload as gaps across the competing copies. These decoders accept direct, broadcast and subscribed audio. Their multicast groups are in the administratively scoped IPv4 block `239.0.0.0/8`. The program and control traffic use different UDP ports.
- **Switching.** Audio uses VLAN 42 and captions use VLAN 12. The workshop stays on VLAN 99. The switch learns IPv4 listeners from Internet Group Management Protocol (IGMP) reports and drops unregistered groups when snooping. These are site settings. Other switches may flood unknown multicast or use different timers.
- **Membership.** The station seeds the group table at startup. A querier on the audio VLAN solicits reports every 30 seconds. An entry expires after 90 seconds. The leave rehearsal samples at 16 seconds, one second after W3 leaves and before a periodic query can restore the group.
- **Timing.** Each of the 100 windows lasts 10 ms. Ten 1,250-byte packets fit in one window. The archive offers 12 per window for the first half of each 100 ms cycle. Its shaper holds excess at the sender. The switch sends priority traffic first, preserves order within a class and drops traffic beyond 15 waiting packets. A late voice or caption packet misses playback even if it arrives.
- **Continuity.** The reserve counts one heartbeat per second and takes one additional second to start. Once promoted it stays active through the rehearsal. A single missed heartbeat leaves the main audio intact. A real cut stops the main. The operator must check both drills.

These are deterministic station exercises. The game models frame delivery, listener state and queueing within the station. It does not emit network traffic or play real announcements. The passenger transcript goes through the simulated district DNS, connection, TLS and departure board worker. A failed public listener can still block sign-off after a successful local repair.

## Implementation and checks

The station model lives in [the engine](../../src/engine/platform-voices.js). [Operator actions](../../src/game/platform-voices.js) validate settings and record evidence on the active revision. [Incident definitions](../../src/content/platform-voices.js) and [the service wall](../../src/ui/platform-voices.js) use the same measurements.

Run `node --test tests/unit/platform-voices.test.js` for the model, repairs, failure cases and saved progress. After `npm run build`, run `node tests/browser/ui.mjs announcements` for the complete route from a finished M60 shift.
