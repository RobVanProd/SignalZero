# Art direction: "Night Ink"

How the 3D picture is made. What it stands for (the mark, the two inks, paper and light, the city, the voice) is in [`IDENTITY.md`](IDENTITY.md).

## Thesis

**Signal is light.** The district is an ink drawing. Nothing in it glows unless it is live signal: link LEDs, packets in flight, screens, the windows of districts whose services work. A broken network is a dark drawing, and fixing it puts the light back.

The rule is also diagnostic. Every glow means something, so state can be read from the scene: a dark district, an amber LED, a red pulse on a cable in a storm, a terminal still lit on a dead floor.

## Rules

1. **Only signal emits.** Reflected light is capped at paper white (`PAPER_MAX`, 0.62 in linear light, in `src/world/style.js`). Emitted light has to clear the signal threshold, which fades in between 0.75 and 1.25, to keep its own colour and to bloom. A brightly lit surface can therefore not be mistaken for a lamp. Lamps and signs that are not signal stay below the cap.
2. **Two plates.** Every pixel that is not signal becomes one of five tones, and a plate: blue by default, sodium where the light that falls there is warm (city light), fault where it is an alarm lamp's. Both plates have the same five steps of light, so a lit city is the same drawing under another light, not another picture. The ramps are `PLATES` in `src/brand/inks.js`.
3. **Four inks for meaning.** Phosphor healthy, sodium attention, fault failure, data traffic: the same in the world, on screens in the world, and in the interface.
4. **Scratchboard line.** Every silhouette and crease has a line. In shadow it is scratched out in a light ink, in light it is drawn in dark ink. Lines fade with distance so the skyline stays clean.
5. **Halftone, not gradients.** Between two tones there is a dot screen, at 30° for the tone and 75° for the second plate, as on a press.
6. **The room is lit by the network.** Its ceiling lamps hang on the clinic switch: no uplink means emergency light, a loop browns them out. The city's light comes in through the window from below and grows with the districts that are lit.

## How it is rendered

Scene (cel-shaded, paper-capped) → **ink pass** (line, tone, plate, signal passes through) → bloom on medium and high (only signal can bloom) → **print pass** (plate register, paper grain, vignette, shoulder for bright signal) → sRGB → FXAA on medium and high.

- **Lines** are the screen-space Laplacian of 1/z from the depth buffer. On any plane 1/z is affine in screen space, so the Laplacian is zero there and fires only at silhouettes and creases. No normal buffer and no second scene render are needed. The ink pass reads the depth nine times and the colour once per pixel.
- **Room light** (`roomlight.js`) is one formula computed from the floor plan: ceiling lamps, moonlight through the window with the shadows of mullions and furniture, and the city's light on the ceiling. It replaces ten point lights and costs the same on every surface.
- **The city** (`city.js`) is one mesh for all buildings. A district's level is the share of its windows that are lit, so it comes back window by window, spreading out from its landmark.
- **Quality** has three tiers with the same style. Within a tier the picture adapts by itself (`governor.js`): it gives up resolution, then bloom, then FXAA, takes them back when there is time again, and stops trying what has proved too expensive.

## Measured, and not known

Measured in Chromium with a software renderer (SwiftShader, four processor cores, 1440×900, `?q=low`), before and after the rebuild of December 2026. These numbers compare the two versions; they say nothing about a real graphics card.

| View | draw calls before | after | frames per second before | after |
|---|---|---|---|---|
| Title | 468 | 80 | 2.7 | 5.5 |
| Start of a shift | 412 | 138 | 2.5 | 3.4 |
| Racks | 142 | 86 | 2.2 | 2.6 |
| Window | 92 | 74 | 2.6 | 5.4 |
| Lesson (2D; the world used to be drawn behind it) | – | – | 2.8 | 60 |

- **Not measured:** frame rate, heat and battery on real graphics cards and phones.
- **Not known:** whether players find the style readable over a full shift, and whether "a glow means signal" helps them to diagnose. Both belong in the playtest. Watch for halftone being read as noise, and for tired eyes.

## Adding to the world

- A new status light uses one of the four meaning inks, scaled above the threshold: `ink(INK.phosphor, 1.7)`.
- A new lamp or sign that is not signal stays below the paper cap: emissive ≤ 0.6.
- A new screen draws light glyphs on `SCR.bg` with `FONT.*` from `src/world/screens.js`.
- Colours come from `src/brand/inks.js`. A new one needs its row in `UI_PAIRS` and a reason.
