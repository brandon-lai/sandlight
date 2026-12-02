# Sandlight

Sand pours from the top of a black screen through a spotlight, bounces where it lands and settles into the shape you pick. The first shape is a Christmas tree with gold garlands and small warm lights.

- **Live:** https://sandlight.vercel.app
- **Design direction and tokens:** [DESIGN.md](DESIGN.md)

The brief, word for word:

> website with almost like sand or light particles falling from top center of screen onto a black background, spotlighted onto the particles to make it look like one of those waterfalls illuminated by light, as the parrticles hit the "ground" they bounce a bit off the ground, and they settle into a shape of the user's choosing. Lets try a christmas tree with decorations (classy garlands + simple lights).

## What it does

1. **Black background.** The stage is #090807, a warm near-black. It reads as black next to lit sand. The reason it isn't #000 is under Decisions.
2. **The stream.** Up to 80,000 grains leave a narrow mouth at the top centre and fall as one stream. They fray at the edges, with a little spray.
3. **The light.** A follow spot hangs above the mouth.
   - Its cone lights the falling grains. Most sit in their own shadow; a few catch the beam and streak like water lit at night.
   - Haze drifts in the cone, and a pool of light lies on the floor.
   - Outside the cone everything falls away to dark.
4. **The landing.** Each grain meets the floor, or the pile where the pile is when it arrives. It makes one or two small hops and slides to rest. The bounces are livelier on the bare floor and damped once there is sand to land in.
5. **The shape.** The grains fill an invisible mould from the ground up, the way sand fills a shaped glass. There are four shapes: **Tree** (the default), **Ornament**, **Candle** and **Cottage**.
6. **The tree.**
   - Gold garlands drape in swags across the branches.
   - Thirty-odd small warm-white bulbs come to rest and then light up, one after another.
   - A warm bulb sits at the top.
   - When the tree is complete, the spot dims to a resting level so the lights carry the scene.

Changing the shape, or pressing **Pour again**, opens the floor: the resting sand drains through it and a new stream starts. Nothing cuts.

## Decisions

Each decision is listed with the reason it won.

### Name: Sandlight

It comes from two of the brief's own words: the sand, and the light on it.

### Stack: Vite, React, TypeScript, shadcn on Base UI, Tailwind 4, and raw WebGL2

The build skill defaults to Next.js and Postgres. That doesn't fit here: this is one full-screen page with no data, no accounts and no server work, so a server runtime and a router would add weight and cold starts for nothing. Vite builds a static site that Vercel serves from its CDN.

- **React and shadcn on Base UI for the controls.** Base UI gives the toolbar, toggle group and buttons real keyboard behaviour (one Tab stop, arrow keys, `aria-pressed`) without hand-rolling it.
- **Raw WebGL2, not three.js.** The scene is one instanced quad per grain, drawn by a custom vertex shader, plus two full-screen passes (the haze and the light field). three.js would add about 150 KB to the bundle and give nothing this uses.
- **Mona Sans, self-hosted through Fontsource,** so the page makes no third-party requests.

### The physics: closed-form paths, not a step-by-step simulation

Every grain gets its own path, computed once in a Web Worker. It falls from the mouth under gravity and meets the pile at that moment's height. Then it makes one or two hops with a sand-like restitution (0.2–0.34 on the floor, 0.07–0.24 on sand), and slides along its own layer to rest. The vertex shader evaluates that path at the current time.

**Why not a per-frame GPU simulation?** Sand and particle simulations either can't promise that the pile ends as a recognisable tree with its garlands in the right place, or they get there with forces that pull grains to targets. The second option is the generic particle morph the brief has to avoid.

Closed-form paths give real ballistics and a pile that grows at the angle of repose (about 32°). They also bring:
- an exact final shape;
- the same cost at second 1 and second 15;
- the same result on every device;
- no floating-point render targets, which some phones lack.

`src/engine/build.ts` has a CPU twin of the shader path, `sampleAt`, and the tests use it to check the physics.

### The settling: an invisible mould that fills from the ground up

The brief says the grains settle into a shape. The reading that stays physical is a mould: grains land on the current surface (the floor first, then the growing pile) and come to rest on it.

- Cells are filled in order of their slope height, so every grain rests after the grains beneath it. The pile visibly climbs.
- The flow eases where a layer is narrow (the trunk, the wick), so narrow parts rise at a steady pace instead of shooting up.
- Cells the stream can't reach from the centre without passing outside the mould are left out: under 0.1% per shape, and a test holds it under 2%. That rule decided the topper (see below).

### Decorations emerge as the fill passes them

- **Garlands:** the gold grains are just grains with a different colour, so they come to rest along their swags as the pile rises through them.
- **Lights:** the bulb grains rest first. Each light comes on a moment after the last grain of its bulb arrives, with a little random delay, so they come on one by one up the tree.

### The topper is a warm bulb, not a star

A star's arms point sideways and down. A central stream can't fill those cells without leaving the mould, so a star topper would come out ragged. A single larger warm bulb fills cleanly and fits "simple lights".

### Colour in the air, colour at rest

While falling, a grain is lit only by the beam, as sand in a waterfall of light. Once it lands, its own colour shows: green, gold, red, wax.

This is a deliberate reading of the mould: the sand is light until the shape holds it. When the floor opens, a grain keeps its colour until it is visibly falling, then rejoins the light. So the tree drops in its own colours before it streams away.

### Black is #090807, not #000

The brief pins black, and #090807 reads as black. It isn't pure black for three reasons:
- the craft floor bans a pure #000 surface;
- its slight warmth comes from the same lamp as the beam, so the haze fades into it instead of turning grey;
- pure black smears on OLED phones when bright grains move across it.

### Four curated shapes, not a drawing tool

The brief asks for "a shape of the user's choosing". I offer four chosen shapes: tree, ornament, candle and cottage. A free drawing tool was the other option, and I rejected it for three reasons:

- Every mould must be fillable from one central stream at the angle of repose. Overhangs, sideways arms and disconnected pieces can't be filled physically. A drawing would either fail visibly or need the fill rules bent until the result was a morph again.
- The brief's standard is "classy". A curated shape can be lit, painted and tested at 390 and 1440 wide; a doodle can't be.
- All four stay in the brief's December register, so the choice feels like part of one piece rather than a gallery.

| Shape | Default | Grains on desktop | Details |
| --- | --- | --- | --- |
| Tree | Yes | 80,021 | Gold garlands, warm lights |
| Ornament | | 74,287 | Glass ornament, deep red with bands of gold |
| Candle | | 38,029 | Candle whose flame lights last |
| Cottage | | 79,801 | Cottage with snow on the roof and lit windows |

### Replay and shape changes are physical too

Choosing a shape, or pressing Pour again, opens the floor. The resting grains fall through it, bottom first, with a little sideways scatter, and drop out of the light. The new stream starts 0.35 s later. Nothing ever jumps or cuts.

### The spotlight does the work

- **The beam:** a soft-edged cone from above the mouth, in a warm tungsten white. It falls off with distance.
- **Haze:** drifting smoke in the cone, so the beam is visible even before the first grain arrives.
- **Grains:** each grain is lit by where it is in the cone. Grains facing the lamp catch small glints. Gold grains take the beam's colour in their glints, like metal, and shaded grains don't sparkle.
- **Floor:** a pool of light lies where the cone meets it.
- **Outside the cone:** nothing is lit, so the edges of the tree fall into darkness the way a lit stage does.
- **At rest:** when the shape is complete, the beam dims to a resting level set per shape (the tree rests at half), so the lights lead.

### Controls: an Experience surface, so the pour leads

There is a wordmark, one line of caption and one toolbar at the bottom: the shapes, Pour again, and Pause or Resume.

- They are shadcn components on Base UI.
- The toolbar is a single Tab stop and the arrow keys move inside it. Every control has a name.
- Targets are at least 44 px, and 48 px on touch screens.
- The status of the pour is announced through a polite live region: "Pouring the tree.", "The tree has settled." and "Paused."

### Performance

| Device class | Grains | Rule |
| --- | --- | --- |
| Desktop | 80,000 | Default |
| Phone (coarse pointer) or width under 700 px | 36,000 | Coarse pointer or narrow layout |
| Four or fewer CPU cores | 28,000 | `hardwareConcurrency` of 4 or fewer |

- **Pixel ratio:** capped at 2. A governor drops the render scale in quarter steps if the median frame runs over 21 ms, and never raises it again during the visit.
- **The frame loop stops** when the tab is hidden, when the canvas is off-screen (IntersectionObserver), while paused, and once nothing is moving.
- **Resizing:** a big resize rebuilds the resting shape at the new size and cross-fades to it.

Measured frame times are in [Measured](#measured).

### Fallbacks

- **Reduced motion.** There is no fall. The settled shape cross-fades in, and changing the shape is a 0.45 s cross-fade. Pour again and Pause are hidden, because there's nothing to replay or pause.
- **No WebGL**, or a lost context. The page shows a still of the settled shape (pre-rendered WebP, one per shape), and the caption says so. The shape buttons still switch between the stills.
- **No JavaScript.** A `<noscript>` still of the tree with the wordmark and caption.

### Shader sources

The build skill points to a collection of physically based WebGL studies for light and matter. That repository has no licence, so I learned from its methods and wrote every shader here myself.

### What I didn't build

The brief didn't ask for these, so they aren't here:
- sound;
- accounts;
- sharing;
- saving;
- custom drawings;
- analytics;
- cookies.

## The brief's open questions

- **Sand or light particles?** Both: sand that catches light. In the air the grains are streaks of light in the beam; at rest they are sand you can see the colour of.
- **How much bounce?** A little: one or two hops, less on sand than on the bare floor. Restitution is 0.2–0.34 on the floor and 0.07–0.24 on sand. A hop is capped at about 3–6% of the fall height, so the bounce reads as sand, not rubber balls.
- **Which shapes can visitors choose?** Four curated ones, chosen so each fills physically and looks finished. The reasons are under Decisions.
- **What does "classy" mean for the decorations?**
  - Garlands are fine gold beads draped in swags, darker gold in shadow, glinting where the beam hits.
  - Lights are one warm white, small and evenly scattered, with no colours.
  - The topper is a bulb, not a clip-art star.
- **What happens when the pour ends?** The spot dims to a resting level and the lights carry the scene. The shape stays until the visitor chooses another or pours again.
- **What happens on a phone?** The same piece with fewer grains (36,000). The caption sits under the shape, and the toolbar sits in two rows within thumb reach. A phone held sideways keeps everything on one screen down to about 640×330. A screen shorter than that, such as a small phone held sideways or 400% zoom, scrolls instead of drawing the shape under the controls. The stage always keeps 128px above the floor, enough for a 90px tree that still shows its garlands and lights.

## Measured

**Frame time.** Measured on an Apple-silicon Mac through Chrome's real GPU path (ANGLE on Metal), at the real drawing-buffer size, over a live pour and then 120 frames at four moments: first grains, mid-pour, the last of the fill, and settled. Draw cost is the time to encode and finish one frame on the GPU; the frame interval is the browser's own.

| Viewport | Grains | Drawing buffer | Frame interval, median / p95 | Draw cost, median | Draw cost, p95 |
| --- | --- | --- | --- | --- | --- |
| 1440 × 900 at DPR 2 | 80,021 | 2880 × 1800 | 16.7 / 16.7 ms | 4.5–4.8 ms | ≤ 5.8 ms |
| 768 × 1024 at DPR 2 | 80,021 | 1536 × 2048 | 16.7 / 16.8 ms | 3.1–3.8 ms | ≤ 5.2 ms |
| 390 × 844 at DPR 3, touch | 35,991 | 780 × 1688 (DPR capped at 2) | 16.7 / 16.8 ms | 2.3–2.8 ms | ≤ 3.5 ms |

Every class holds 60 fps. Even at p95, the desktop frame's draw cost stays under half its 16.7 ms budget. The phone row is this Mac's GPU at phone size, not a phone. A real phone hasn't been measured; the governor (see Performance) is the safety net there.

**The pour.** At 1440 × 900, the tree's last grain comes to rest about 14 s into the pour. The spot starts to dim at about 15.5 s, once the last bulb has lit. Every cell of the tree's mould is filled. The ornament leaves 0.03% of its cells empty and the candle 0.05%: a grain can't reach those cells by sliding down from the centre without leaving the shape. A test holds that under 2% for every shape, in a desktop and a phone layout.

**Contrast.**
- `contrast.mjs` composites the real painted background under every text run, at 1440 and 390 on `/` and the 404 page. It reports 0 failures, and the lowest pair is 8.43:1.
- Captions over the stage were also measured against the frame actually painted under them, with the text hidden, at several moments of the pour. The worst pixel is 6.19:1.

**Keyboard and screen reader.**
- One Tab stop for the toolbar; the arrow keys reach all six controls and wrap.
- Enter and Space choose. Every stop shows its ring.
- The names in the accessibility tree are "Pour", "Shape", "Playback", the shape names (pressed or not), "Pour again" and "Pause".

**Fallbacks.** Each was checked on the production build:
- no WebGL shows the still, the notice and the shape buttons;
- no JavaScript shows the noscript still;
- reduced motion shows the settled shape at once and cross-fades between shapes;
- a hidden tab or an off-screen canvas stops the frame loop and freezes the clock, and both resume.

**Lint.** sloplint finds only its known false positives (gates 20 and 34, explained in DESIGN.md). The motion scan scores 100.

## Run it

```sh
npm ci
npm run dev      # http://localhost:5173
npm test         # the physics and shape tests (Vitest)
npm run build    # type-check, then the static site in dist/
```

**Development only:**
- `tools/still.html` renders the no-WebGL stills and the social image: `?shape=tree&w=1200&h=1000&floor=900&dpr=1.5&t=30`, plus `&og=1` for the 1200×630 card.
- In dev, `window.__sandlight` exposes `stats()`, `seek(t)`, `step(dt)` and `bench(n)` for the verification probes. None of these ship.

`scripts/palette.mjs` generates the OKLCH ramps in `src/index.css`.

## Credits

- [Mona Sans](https://github.com/github/mona-sans), SIL Open Font License.
- [Base UI](https://base-ui.com) and [shadcn/ui](https://ui.shadcn.com), MIT.
- [Lucide](https://lucide.dev) icons, ISC.
