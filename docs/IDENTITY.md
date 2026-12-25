# Identity

What SIGNAL//ZERO looks, reads and sounds like, and why. How the 3D picture is made is in [`ART_DIRECTION.md`](ART_DIRECTION.md). The values are not repeated here: they live in `src/brand/`, and `tests/unit/identity.test.js` checks them.

![The social card: a dark city, and the line under the name broken by two orange strokes](brand/social-card.jpg)

## Two ideas

**The break in the line.** A drafter who has to interrupt a line draws two short strokes across it: `//`. That is the name, the mark and the plot. An incident is an open line. It closes when somebody has found the break, repaired it, and proved it from where the users are.

**The second ink.** The world is printed from two plates. The blue plate is the drawing, and it is always there. The sodium plate is the light of a working city, and it prints only where something works. A repair does not unlock colour as a reward; it puts back the light of the service that was repaired.

Everything below follows from these two. If a new element needs a third idea, it is probably decoration.

## The mark

The mark is the zero of the name. Open, the ring is cut and the two strokes stand in the gap. Closed, the strokes have come together and the ring is whole.

| | |
|---|---|
| Open | the normal state: title, forms, favicon, room signs, social card |
| Closed | only on what is finished and proven: the incident report, the ticket closure, the end of the shift |
| Heavy cut | at 32 px and below (`heavy`, chosen by size): thicker ring and strokes, wider gap |
| On ink | ring in paper, strokes in sodium |
| On paper | ring in type ink, strokes in rust (sodium has too little contrast on paper) |

One function draws it for page, sign and icon: `markSvg()` in `src/brand/mark.js`. Do not redraw it, tilt it, outline it, or close it for looks. In the wordmark the strokes are part of the text, `SIGNAL//ZERO`, in capitals and without spaces. The rule under it is solid to the break and dashed after it; it fills up with sodium as districts come back.

## Inks

| Ink | Means | Not for |
|---|---|---|
| ink, night, slate, haze, paper | the drawing, shadow to light | meaning |
| sodium | the light of a working city; in the interface: this needs you | decoration |
| phosphor | healthy, proven | "success" in general |
| fault | failed | emphasis |
| data | traffic, what a machine measured | links in prose |
| pencil | a person's note in the margin: trainer notes, analogies | anything a machine says |

A colour never carries a meaning alone: a lamp has a word beside it, a wrong answer has a cross, a dark district is listed by name.

## Two materials

**People speak on paper, machines speak in light.** What one person wrote to another is a numbered municipal form: flat stock, punched edge, typed values, a rubber stamp. What a machine says stays light on ink: consoles, maps, captures, instruments. The rule is useful, not only pretty: paper is what someone claims, light is what can be measured, and several incidents turn on the difference between the two.

Forms keep their number wherever they appear (`FORMS` in `src/ui/forms.js`): work order HMN-04, incident report HMN-07, trouble ticket HMN-01, closure HMN-02, and HMN-20 to HMN-26 for the exam course. White stock is for reading, canary for work to be done, pink for a complaint.

## Type

Big Shoulders Display for names and headings, as on a street sign. IBM Plex Mono for whatever a device prints and for typed form values. IBM Plex Sans Condensed for sentences. All three are embedded, so nothing is loaded from elsewhere. The embedded files hold Latin and a few signs (↑ ↓ − ∕ … • ×, but not → or ✓); anything else falls back to a system font, so check a new character before using it, or draw it with `icon()`. Characters that some phones draw as colored pictures (↔ ▶ ◀ and all others with an emoji form) are not used.

## Voice

The city's network office, at night, to a colleague.

- Say what happened, then what to do. "The switch port is shut. Open it and test from the clinic PC."
- Short sentences, present tense, the reader's words before the trade's. A term is explained where it first appears.
- No praise, no exclamation marks, no countdown pressure. A repair is praised by the light coming back.
- Never claim more than the simulator knows. "Not simulated here" is a sentence the game says often, and it says who found something out: a device, a person, or nobody yet.
- An error message names the thing that is wrong, not the player.
- American spelling, because the exam and the consoles have it: neighbor, center, behavior. What a real tool prints stays as the tool prints it.

## The city

Halden has seven districts. Each is lit by the services it depends on, and by nothing else.

| District | Hangs on | Its voice |
|---|---|---|
| Data Quay | off-site backup, IPv6 | D |
| City Clinic | the patient records app | A |
| Ward B | nurse station, staff laptops | E |
| Central Station | public Wi-Fi | A |
| The Watch | cameras, separation of the guest network | B |
| The dispatch tower | calls | E |
| The branch clinic | the link to the branch | F♯ |

The same seven silhouettes stand outside the window, on the skyline strip of a form, and on the title. A district nobody watches yet is drawn in outline: unknown is not the same as dark. The room itself hangs on the network as well: without the uplink it has emergency light only, and a switching loop browns it out.

## Sound

There is no music. A healthy city hums a chord (D 6/9), one voice per district. An outage is a missing note, a poor service wavers. The name as a sound is two taps, then a fifth that closes. Everything is synthesised (`src/game/score.js`, `audio.js`).

## Motion

A win is the only long movement: the camera turns to the window, the district comes back window by window, its voice joins, then the report. Any key skips it. Everything else is short and has a cause. With reduced motion (system setting or the game's own) states change and nothing travels: river, traffic, rain and the hologram rest, a port light that would flicker changes once a second, and a packet the player sends shows as its lit path, with a red mark where it was lost.

## Checked, and not known

Checked by tests: the contrast of all 60 colour pairs and of every text on every screen as it is rendered (`npm run test:ui contrast`; the title is measured against the pixels behind it with the whole city lit), one source for colours and names, the geometry of the mark, the districts against the engine's services, the chord, the words of a win, and that the adaptive picture settles.

Not known: whether players notice that light means "works", whether they read a missing note as an outage, whether the halftone tires the eyes over a full shift, and how the sound comes across on real speakers. Nobody outside the project has seen it yet. The first question belongs in the playtest: ask after the first win what changed in the city, before explaining anything.
