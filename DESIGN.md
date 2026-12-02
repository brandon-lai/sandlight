---
version: alpha
name: Sandlight
description: Sand poured through a follow spot on a night stage. One warm near-black ramp, one lamp-gold accent, Mona Sans in two widths, and a single floating toolbar.
colors:
  primary: "#e8b45e"
  primary-hover: "#f7d198"
  on-primary: "#090807"
  background: "#090807"
  foreground: "#f0ece7"
  quiet: "#b1aba6"
  card: "#100f0d"
  accent: "#191714"
  selected: "#23201d"
  selected-hover: "#33302c"
  on-selected: "#f7d198"
  disabled: "#595450"
  divider: "#33302c"
  ring: "#e8b45e"
  selection: "#62481b"
  underline: "#b98935"
typography:
  wordmark:
    fontFamily: Mona Sans Variable
    fontSize: 1.25rem
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: -0.02em
    fontVariation: "'wdth' 125"
  caption:
    fontFamily: Mona Sans Variable
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.5
  control:
    fontFamily: Mona Sans Variable
    fontSize: 0.875rem
    fontWeight: 500
    lineHeight: 1.25rem
rounded:
  control: 10px
  bar: 14px
spacing:
  bar-padding: 4px
  edge: 20px
  edge-wide: 32px
  floor-gap: 28px
  hit: 44px
motion:
  press:
    duration: 150ms
    timingFunction: ease-out
  swap:
    duration: 300ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  reveal:
    duration: 900ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
components:
  wordmark:
    textColor: "{colors.foreground}"
    backgroundColor: "{colors.background}"
    typography: "{typography.wordmark}"
  caption:
    textColor: "{colors.quiet}"
    backgroundColor: "{colors.background}"
    typography: "{typography.caption}"
  toolbar:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.bar}"
    padding: 4px
  toolbar-separator:
    backgroundColor: "{colors.divider}"
    width: 1px
    height: 24px
  toggle:
    backgroundColor: "{colors.card}"
    textColor: "{colors.quiet}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    height: 44px
  toggle-hover:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.foreground}"
  toggle-selected:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.on-selected}"
  toggle-selected-hover:
    backgroundColor: "{colors.selected-hover}"
    textColor: "{colors.on-selected}"
  toggle-disabled:
    textColor: "{colors.disabled}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    height: 44px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.on-primary}"
  text-selection:
    backgroundColor: "{colors.selection}"
    textColor: "{colors.foreground}"
  focus-ring:
    backgroundColor: "{colors.ring}"
    width: 2px
  link:
    textColor: "{colors.foreground}"
    backgroundColor: "{colors.background}"
  link-underline:
    backgroundColor: "{colors.underline}"
    height: 1px
---

# Sandlight design

## Overview

**What it is.** A stream of sand pours from the top centre of a black stage through a spotlight. The grains bounce where they land and come to rest, filling a shape the visitor picks. The first shape is a Christmas tree with gold garlands and small warm lights.

**Mode: Experience.** The pour is the product. The interface is a wordmark, one line of caption and one quiet toolbar.

**Scene.** Someone opens a link on a laptop or phone in the evening, in December, with the room lights low. They watch for twenty seconds, maybe pick another shape, maybe send it on. The brief pins a black background, so the page is dark because the brief says so, not because of the category.

**World: a follow spot on a dark stage.** I weighed these things from the audience's world:
- a theatre follow spot on an empty stage;
- the sand in an hourglass;
- a waterfall lit at night;
- the tinsel and glass of tree decorations;
- brass stage lamps;
- a snow globe;
- the pile under a sand timer.

They span light, granular matter, glass and metal. The follow spot wins because it carries the mechanism: light picks matter out of darkness. Every atom follows from it:
- the neutrals carry the warmth of a tungsten lamp;
- the one accent is the lamp's colour;
- nothing glows that isn't lit;
- the 404 page is the same stage with the spot on and nothing in it. Its message sits top-left under the wordmark, where the app's caption sits, and "Back to the pour" sits at the bottom centre, where the controls sit. That keeps every word off the lit floor at any width.

**Signature: the pour.** Grains fall through the beam as glinting streaks. They hit the floor or the pile, bounce a little and lie still. The shape fills from the ground up, the way sand fills a tree-shaped glass. As the fill passes them, the gold grains of the garlands come to rest along their swags. The bulbs come to rest first and then light up. When the shape is complete, the spot dims to a resting level. This is the hour-later memory, and it comes straight from the brief's core sentence.

**Mirror test.** A neighbouring "particle Christmas tree" brief tends to land on the same things:
- pure black with rainbow or neon particles;
- glow halos;
- a script face;
- particles that tween into target points.

Sandlight changes the two biggest decisions:
- The colour is a warm near-black with a single lamp-gold accent and no halos.
- The motion is physical deposition into an invisible mould, never a morph.

The face is a grotesque in two widths, not a script.

## Colors

**Posture: restrained.** One tinted neutral ramp ("night", hue 70) and one accent ramp ("lamp", hue 78). They are generated in OKLCH by `scripts/palette.mjs` with culori. There are no status ramps, because nothing renders a status.

| Primitive | OKLCH | Hex | Role |
| --- | --- | --- | --- |
| night-0 | 0.135 0.004 70 | #090807 | background, the stage |
| night-1 | 0.168 0.005 70 | #100f0d | toolbar surface |
| night-2 | 0.205 0.006 70 | #191714 | hover fill |
| night-3 | 0.245 0.007 70 | #23201d | selected fill |
| night-4 | 0.31 0.008 70 | #33302c | selected hover, divider |
| night-5 | 0.45 0.009 70 | #595450 | disabled text (exempt from contrast) |
| night-7 | 0.745 0.01 70 | #b1aba6 | quiet text: captions, idle controls |
| night-9 | 0.945 0.008 70 | #f0ece7 | foreground, never pure white |
| lamp-3 | 0.42 0.07 78 | #62481b | text selection |
| lamp-5 | 0.66 0.115 78 | #b98935 | link underline |
| lamp-6 | 0.8 0.12 78 | #e8b45e | primary, focus ring, caret |
| lamp-7 | 0.88 0.085 78 | #f7d198 | primary hover, selected text |

**Why #090807 and not #000.** The brief pins black, and #090807 reads as black next to lit sand. It isn't pure black for three reasons:
- the craft floor bans a pure #000 surface;
- the slight warmth belongs to the same lamp as the beam, so the haze fades into the background instead of greying it;
- pure black smears on OLED phones when grains move across it.

**Contrast.** Every pair is measured on the rendered page by `contrast.mjs`, at 1440 and 390, on `/` and the 404 page. The lowest measured pair is quiet text, night-7 #b1aba6. It measures **8.43:1** on the toolbar (night-1). Over the stage, where `contrast.mjs` can't composite a canvas, a pixel pass measured the frame actually painted under each caption with the text hidden. Its worst pixel is **6.19:1**, where the 404 caption crosses the beam haze at 390 wide. The selected label is lamp-7 on night-3; the primary button is night-0 on lamp-6.

**Scene colours** live in `src/engine/shapes.ts` as OKLCH materials, not page tokens, because only the shader reads them:
- needles: two greens at L 0.39 and 0.46;
- garland gold: L 0.68, a metal that takes the spot's colour in its glints;
- bulbs: warm white glowing at a 2.3× HDR warm;
- the bauble's glass red and the cottage's gingerbread brown.

No rainbow lights: the bulbs are one warm white, as the brief asks.

## Typography

**One family, two widths: Mona Sans Variable** (OFL, self-hosted through Fontsource, so there's no third-party request).
- The wordmark uses the expanded width (`wdth` 125) at weight 500 and −0.02em tracking. That is the one display moment, so the 404's heading is set at caption size, weight 500, in the foreground colour.
- Captions and controls use the normal width.

One family, because the artifact carries the personality; a second face would compete with it. The wide cut gives the name the proportions of a theatre marquee without importing a costume face.

- Caption: 1rem/1.5, capped at 34ch, or 26ch from 768 to 1279 px so it stays clear of the beam.
- Controls: 0.875rem, weight 500.

## Layout

A full-bleed stage, at least `100dvh` tall. It scrolls only when the screen is too short to hold the shape above the controls, so the shape is never drawn under them.
- **Wordmark:** top left, inset 20px (32px from 640px up, and safe-area aware).
- **Caption:** under the wordmark from 768px up. On narrower screens it sits centred under the shape, above the toolbar, so it never crosses the beam.
- **Toolbar:** centred at the bottom.
- **Floor line:** 28px above the controls (the toolbar, and on narrow screens the caption too), measured from their real position. This keeps the pile from ever sitting under the controls, at any size.
- **Least room:** the stage always keeps 128px from the top to the floor. That holds a 90px tree, which still shows its garlands and lights. A shorter screen grows the page and scrolls instead: a small phone held sideways, or 400% zoom. A phone at 640×360 or wider, held sideways, still fits on one screen.

The engine fits each shape to the space between the top and the floor and scales it to the narrower of height and width.

## Elevation & Depth

Only the toolbar floats. It uses a 1px light ring at 8% (a `box-shadow`, over `border: 1px solid transparent`) plus one soft, low drop shadow tinted with night. Nothing else has a surface. Depth in the scene comes from light: the beam, its haze, the pool on the floor and the falloff outside the cone.

## Shapes

The radii are concentric: a 10px control inside the toolbar's 4px padding gives a 14px bar. Grains are round, and their motion blur stretches them into streaks along their velocity, at a 1/100 s virtual shutter.

## Motion & Micro-interaction

**The pour is the one authored moment.** UI motion stays out of its way:
- **Press:** scale 0.96 over 150ms `ease-out`, under `motion-safe` only and never when disabled.
- **Caption swap:** opacity over 300ms when the shape changes, as a one-shot Web Animation. The caption present at first paint doesn't fade. A CSS entrance (`@starting-style` or `@keyframes`) replays whenever the text is shown again, and a full-page capture caught it at a fifth of its contrast, so text never waits on a fade to be legible.
- **Canvas and still reveal:** opacity over 900ms. This is deliberately slower than UI motion, because it is the light coming up on the stage. It is opacity only, so it holds under reduced motion.
- **Pause and Resume:** the icons cross-fade, with scale and blur under `motion-safe`. The labels are stacked in one cell so the button never changes width.

**The physics.** Each grain's path is computed once, in a worker, as closed-form ballistics:
1. It leaves a narrow mouth at the top centre, with a little spray.
2. It falls under gravity to the current surface: the floor first, then the growing pile.
3. It bounces with lowered restitution and a little sideways scatter.
4. It slides into its resting cell in the mould.

The vertex shader evaluates that path at the current time, so frames cost the same at second 2 and second 15, and the result is deterministic. Changing the shape opens the floor: the resting grains drain through it while the new stream starts. "Pour again" does the same. Nothing cuts.

**Reduced motion.** There is no fall. The settled shape cross-fades in at once, and a shape change is a 0.45s cross-fade. "Pour again" and "Pause" are hidden, because there is nothing left to replay or pause.

**Not running when unseen.** The frame loop stops when the tab is hidden, when the canvas is off-screen and whenever nothing is moving.

## Voice & Content Strategy

Plain and concrete, in sentence case. The copy names what's on the stage, never the technique:
- **Caption:** "Sand pours through a spotlight and settles into a Christmas tree, with gold garlands and warm lights."
- **Controls:** shape names, "Pour again", "Pause" and "Resume".
- **Live region:** "Pouring the tree.", "The tree has settled." and "Paused."
- **No WebGL:** "This browser can’t draw the pour, so you’re seeing the settled shape."
- **404:** "Nothing settled here". There is no page at this address; the sand is pouring on the home page.

There are no marketing lines, no invented numbers and no exclamation marks.

## Components

All controls are shadcn components on Base UI, owned in `src/components/ui` and themed from these tokens:
- `toolbar.tsx`: Base UI Toolbar. It is one Tab stop, and the arrow keys move between items.
- `toggle-group.tsx` / `toggle.tsx`: the shape choice, with `aria-pressed`.
- `button.tsx`: the `quiet` variant inside the toolbar. Its `primary` variant is the 404 page's "Back to the pour", which repeats the same utility classes on a plain link because the 404 is static HTML with no React.

Every control has rest, hover (only on hover-capable devices), instant focus-visible, active, disabled and selected states. A 44px minimum target grows to 48px on coarse pointers.

## Do's and Don'ts

**Do**
- Keep the artifact leading.
- Keep light the only source of glow.
- Let every change of shape travel through the physics.
- Keep the controls quiet until they're needed.

**Don't**
- Glow halos around UI.
- Rainbow or multicolour lights, emoji, gradient text or script faces.
- Tracked-caps eyebrows.
- A card around the stage.
- Sound, accounts or anything else the brief didn't ask for.

**Known lint notes**
- sloplint gate 20 ("no Hallmark stamp") is Hallmark's own bookkeeping and does not apply to this build.
- Any gate 62 finding on Base UI's `[data-starting-style]` selectors is a false positive: those attributes exist only while animating, and no text on the page starts hidden.
- Gate 34 ("no overflow-x: clip on html and body") fires on `404.html` linted alone, because the rule lives in the linked `src/index.css`. The rendered 404 computes `overflow-x: clip` on both.
