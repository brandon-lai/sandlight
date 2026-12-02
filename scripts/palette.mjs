// Generates the OKLCH ramps used in DESIGN.md and src/index.css, and measures
// the text pairs. Run: node scripts/palette.mjs
import { formatHex, wcagContrast, converter } from "culori"

const toRgb = converter("rgb")
const ramp = (name, hue, steps) =>
  steps.map(([step, l, c]) => ({ name: `${name}-${step}`, l, c, h: hue, css: `oklch(${l} ${c} ${hue})`, hex: formatHex({ mode: "oklch", l, c, h: hue }) }))

// Warm near-black neutral. Hue 70 matches the spotlight so the dark reads as the same room.
export const night = ramp("night", 70, [
  [0, 0.135, 0.004], [1, 0.168, 0.005], [2, 0.205, 0.006], [3, 0.245, 0.007], [4, 0.31, 0.008],
  [5, 0.45, 0.009], [6, 0.6, 0.01], [7, 0.745, 0.01], [8, 0.86, 0.009], [9, 0.945, 0.008],
])
// The one accent: the colour of the follow spot.
export const lamp = ramp("lamp", 78, [
  [3, 0.42, 0.07], [5, 0.66, 0.115], [6, 0.8, 0.12], [7, 0.88, 0.085], [9, 0.955, 0.03],
])
// Artifact primitives, used by the shader and mirrored as tokens.
export const artifact = [
  ["evergreen", 0.4, 0.07, 158], ["evergreen-deep", 0.29, 0.055, 162], ["gold", 0.8, 0.125, 84],
  ["umber", 0.36, 0.05, 55], ["bauble", 0.43, 0.15, 24], ["ivory", 0.92, 0.03, 88],
  ["flame", 0.86, 0.13, 70], ["snow", 0.95, 0.008, 250], ["timber", 0.44, 0.06, 52], ["bulb", 0.9, 0.09, 72],
].map(([name, l, c, h]) => ({ name, l, c, h, css: `oklch(${l} ${c} ${h})`, hex: formatHex({ mode: "oklch", l, c, h }) }))

const all = [...night, ...lamp]
const by = (n) => all.find((x) => x.name === n).hex
const pairs = [
  ["night-9", "night-0"], ["night-7", "night-0"], ["night-7", "night-1"], ["night-7", "night-2"],
  ["night-9", "night-1"], ["night-9", "night-3"], ["lamp-7", "night-3"], ["lamp-6", "night-1"],
  ["lamp-6", "night-0"], ["night-0", "lamp-6"], ["night-5", "night-1"], ["night-6", "night-1"],
]
if (process.argv[1]?.endsWith("palette.mjs")) {
  for (const x of [...all, ...artifact]) console.log(x.name.padEnd(16), x.css.padEnd(26), x.hex)
  for (const [a, b] of pairs) console.log(`${a} on ${b}`.padEnd(24), wcagContrast(by(a), by(b)).toFixed(2))
  for (const x of artifact) { const c = toRgb({ mode: "oklch", l: x.l, c: x.c, h: x.h }); console.log(x.name.padEnd(16), [c.r, c.g, c.b].map((v) => Math.max(0, v).toFixed(4)).join(", ")) }
}
