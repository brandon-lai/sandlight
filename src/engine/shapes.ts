import { oklch, type RGB } from "./color"

/** How a grain answers light. Matches the KIND_* constants in the shader. */
export const KIND = { matte: 0, metal: 1, bulb: 2, flame: 3, window: 4, snow: 5, glass: 6 } as const

export interface Material {
  albedo: RGB
  /** Second tone; each grain mixes toward it by a random amount up to `vary`. */
  alt: RGB
  vary: number
  kind: number
  /** Emitted light once lit, in linear HDR units. */
  glow?: RGB
}

/** Roughly 2400 K in linear sRGB, the colour of a warm incandescent bulb. */
export const WARM: RGB = [1, 0.45, 0.13]
const warm = (k: number): RGB => [WARM[0] * k, WARM[1] * k, WARM[2] * k]

export const MAT = {
  needle: 0,
  needleLight: 1,
  bark: 2,
  gold: 3,
  bulb: 4,
  glass: 5,
  glassLight: 6,
  wax: 7,
  wick: 8,
  flame: 9,
  flameCore: 10,
  flameBase: 11,
  snow: 12,
  timber: 13,
  timberDark: 14,
  trim: 15,
  pane: 16,
  waxLight: 17,
} as const

export const MATERIALS: Material[] = [
  { albedo: oklch(0.39, 0.068, 160), alt: oklch(0.29, 0.056, 166), vary: 0.75, kind: KIND.matte },
  { albedo: oklch(0.46, 0.072, 150), alt: oklch(0.4, 0.066, 156), vary: 0.6, kind: KIND.matte },
  { albedo: oklch(0.38, 0.05, 55), alt: oklch(0.28, 0.04, 50), vary: 0.7, kind: KIND.matte },
  { albedo: oklch(0.68, 0.105, 80), alt: oklch(0.47, 0.085, 70), vary: 0.85, kind: KIND.metal },
  { albedo: oklch(0.9, 0.04, 85), alt: oklch(0.84, 0.05, 80), vary: 0.3, kind: KIND.bulb, glow: warm(2.3) },
  { albedo: oklch(0.43, 0.15, 24), alt: oklch(0.34, 0.125, 22), vary: 0.6, kind: KIND.glass },
  { albedo: oklch(0.66, 0.12, 30), alt: oklch(0.58, 0.13, 27), vary: 0.5, kind: KIND.glass },
  { albedo: oklch(0.92, 0.03, 88), alt: oklch(0.86, 0.035, 80), vary: 0.55, kind: KIND.matte },
  { albedo: oklch(0.24, 0.012, 60), alt: oklch(0.18, 0.01, 60), vary: 0.6, kind: KIND.matte },
  { albedo: oklch(0.9, 0.05, 82), alt: oklch(0.86, 0.06, 75), vary: 0.4, kind: KIND.flame, glow: [3.1, 1.25, 0.3] },
  { albedo: oklch(0.95, 0.03, 90), alt: oklch(0.92, 0.04, 85), vary: 0.3, kind: KIND.flame, glow: [5.2, 3.6, 1.9] },
  { albedo: oklch(0.8, 0.03, 250), alt: oklch(0.75, 0.04, 250), vary: 0.3, kind: KIND.flame, glow: [0.16, 0.22, 0.75] },
  { albedo: oklch(0.95, 0.008, 250), alt: oklch(0.88, 0.012, 240), vary: 0.6, kind: KIND.snow },
  { albedo: oklch(0.45, 0.065, 52), alt: oklch(0.38, 0.055, 48), vary: 0.7, kind: KIND.matte },
  { albedo: oklch(0.29, 0.035, 50), alt: oklch(0.23, 0.03, 48), vary: 0.6, kind: KIND.matte },
  { albedo: oklch(0.86, 0.025, 85), alt: oklch(0.8, 0.03, 80), vary: 0.5, kind: KIND.matte },
  { albedo: oklch(0.5, 0.03, 80), alt: oklch(0.44, 0.03, 78), vary: 0.4, kind: KIND.window, glow: warm(3.4) },
  { albedo: oklch(0.96, 0.025, 90), alt: oklch(0.93, 0.03, 88), vary: 0.4, kind: KIND.matte },
]

export type ShapeId = "tree" | "ornament" | "candle" | "cottage"

export interface Paint {
  mat: number
  /** Form and occlusion, 0..1, multiplies the light the grain receives. */
  shade: number
  /** Horizontal tilt of the surface normal, -1..1, for glints and rim light. */
  nx: number
  /** Index into `emitters`, or -1. */
  group: number
}

export interface Emitter {
  x: number
  y: number
  /** Radius of the glowing part, in shape units. */
  r: number
  /** How far its light reaches on nearby sand, in shape units. */
  reach: number
  /** Seconds after its last grain settles before it lights. */
  delay: number
  /** Seconds the light takes to come up. */
  ramp: number
  glow: RGB
}

export interface Shape {
  id: ShapeId
  label: string
  /** One sentence that says what the settled picture shows. */
  caption: string
  /** Used in status messages: "Pouring the tree." */
  noun: string
  /** Widest |x| in shape units (the shape is one unit tall). */
  halfWidth: number
  /** Share of the space above the floor the shape may take. */
  heightFrac: number
  /** Beam level once everything has settled and the lights lead. */
  dimTo: number
  inside(x: number, y: number): boolean
  paint(x: number, y: number): Paint
  emitters: Emitter[]
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (u: number) => u * u * (3 - 2 * u)

// ---------------------------------------------------------------- Tree

interface Tier {
  yb: number
  hw: number
  apex: number
  droop: number
  /** Garland: height where the swag meets the tier's edges, and how far it sags. */
  ga: number
  gs: number
}

const TIERS: Tier[] = [
  { yb: 0.075, hw: 0.355, apex: 0.56, droop: 0.045, ga: 0.245, gs: 0.07 },
  { yb: 0.3, hw: 0.285, apex: 0.745, droop: 0.04, ga: 0.465, gs: 0.06 },
  { yb: 0.505, hw: 0.21, apex: 0.89, droop: 0.034, ga: 0.655, gs: 0.05 },
  { yb: 0.69, hw: 0.135, apex: 1, droop: 0.028, ga: 0.835, gs: 0.036 },
]
const TRUNK_HW = 0.042
const TRUNK_TOP = 0.14

const tierHalfWidth = (t: Tier, y: number) => {
  const u = (t.apex - y) / (t.apex - t.yb)
  return u <= 0 ? 0 : t.hw * Math.pow(Math.min(u, 1), 1.12)
}
const tierBottom = (t: Tier, x: number) => {
  const q = Math.min(1, Math.abs(x) / t.hw)
  return t.yb + t.droop * (1 - q * q)
}
const inTier = (t: Tier, x: number, y: number) =>
  y >= tierBottom(t, x) && y <= t.apex && Math.abs(x) <= tierHalfWidth(t, y)

/** Topmost tier that contains the point, which is the one you see. */
const tierAt = (x: number, y: number) => {
  for (let i = TIERS.length - 1; i >= 0; i--) if (inTier(TIERS[i], x, y)) return i
  return -1
}

const garlandWidth = (t: Tier) => tierHalfWidth(t, t.ga)
const garlandDistance = (t: Tier, x: number, y: number) => {
  const w = garlandWidth(t)
  if (Math.abs(x) > w) return Infinity
  const q = x / w
  const gy = t.ga - t.gs * (1 - q * q)
  const slope = (2 * t.gs * x) / (w * w)
  return Math.abs(y - gy) / Math.sqrt(1 + slope * slope)
}
const GARLAND_HALF = 0.0039

function treeInside(x: number, y: number) {
  if (y < 0 || y > 1) return false
  if (Math.abs(x) <= TRUNK_HW && y <= TRUNK_TOP) return true
  return tierAt(x, y) >= 0
}

/** Poisson-disc lights on the visible needles, away from garlands and edges. Fixed seed: the design. */
function placeTreeLights(): Emitter[] {
  let s = 20241224
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
  const pts: Emitter[] = []
  const minD = 0.062
  const margin = 0.026
  for (let attempt = 0; attempt < 6000 && pts.length < 46; attempt++) {
    const y = 0.15 + rand() * 0.76
    const x = (rand() * 2 - 1) * 0.36
    const ti = tierAt(x, y)
    if (ti < 0) continue
    // keep clear of the edges in eight directions
    let clear = true
    for (let k = 0; k < 8 && clear; k++) {
      const a = (k / 8) * Math.PI * 2
      if (!treeInside(x + Math.cos(a) * margin, y + Math.sin(a) * margin)) clear = false
    }
    if (!clear) continue
    // and clear of every garland and the tier above's shadow line
    if (TIERS.some((t) => garlandDistance(t, x, y) < 0.03)) continue
    if (ti < TIERS.length - 1) {
      const up = TIERS[ti + 1]
      if (Math.abs(x) < up.hw && tierBottom(up, x) - y < 0.024) continue
    }
    if (pts.some((p) => Math.hypot(p.x - x, p.y - y) < minD)) continue
    pts.push({ x, y, r: 0.0056, reach: 0.055, delay: 0.32 + rand() * 0.3, ramp: 0.26, glow: warm(1) })
  }
  pts.push({ x: 0, y: 0.968, r: 0.0088, reach: 0.08, delay: 0.75, ramp: 0.45, glow: warm(1.25) })
  return pts
}

const TREE_LIGHTS = placeTreeLights()

function bulbAt(emitters: Emitter[], x: number, y: number) {
  for (let i = 0; i < emitters.length; i++) {
    const e = emitters[i]
    const dx = x - e.x
    const dy = y - e.y
    if (dx * dx + dy * dy <= e.r * e.r) return i
  }
  return -1
}

function treePaint(x: number, y: number): Paint {
  const ti = tierAt(x, y)
  if (ti < 0) {
    // trunk below the canopy: round bark, darker under the lowest tier
    const u = x / TRUNK_HW
    const under = 1 - 0.55 * Math.exp(-(tierBottom(TIERS[0], x) - y) / 0.035)
    const streak = 0.9 + 0.1 * Math.sin(x * 420 + Math.sin(y * 60) * 2)
    return { mat: MAT.bark, shade: (0.62 + 0.38 * Math.sqrt(clamp01(1 - u * u))) * under * streak, nx: u * 0.8, group: -1 }
  }
  const t = TIERS[ti]
  const w = Math.max(1e-4, tierHalfWidth(t, y))
  const u = Math.max(-1, Math.min(1, x / w))
  let shade = 1 - 0.3 * u * u
  // shadow from the tier above
  if (ti < TIERS.length - 1) {
    const up = TIERS[ti + 1]
    if (Math.abs(x) < up.hw * 1.04) {
      const dy = tierBottom(up, x) - y
      if (dy > 0) shade *= 1 - 0.5 * Math.exp(-dy / 0.03)
    }
  }
  // the tier's lower fringe catches the light from above and in front
  const fringe = y - tierBottom(t, x)
  shade *= 0.9 + 0.16 * Math.exp(-fringe / 0.045)

  const b = bulbAt(TREE_LIGHTS, x, y)
  if (b >= 0) return { mat: MAT.bulb, shade: 1, nx: u * 0.5, group: b }

  const gd = garlandDistance(t, x, y)
  if (gd <= GARLAND_HALF) {
    const bead = 0.5 + 0.5 * Math.cos((x * Math.PI * 2) / 0.0095)
    return { mat: MAT.gold, shade: shade * (0.5 + 0.62 * bead), nx: u * 0.7, group: -1 }
  }
  // needles: branch streaks running down and out from the trunk
  const streak = Math.sin((y + Math.abs(x) * 0.95) * 230 + Math.sin(x * 37) * 1.3 + Math.sin(y * 71 + x * 13) * 1.6)
  const mat = streak > 0.7 ? MAT.needleLight : MAT.needle
  return { mat, shade, nx: u * 0.75, group: -1 }
}

// ---------------------------------------------------------------- Ornament

const OR = 0.33
const O_PHI = (48 * Math.PI) / 180
const O_YT = OR + OR * Math.sin(O_PHI)
const O_WT = OR * Math.cos(O_PHI)
const O_YN = 0.8
const O_WN = 0.048
const CAP_TOP = 0.875
const CAP_W = 0.062
const CAP_PEAK = 0.93
const STEM_W = 0.011

function ornamentBodyHalfWidth(y: number) {
  if (y < 0 || y > O_YN) return -1
  if (y <= O_YT) {
    const d = y - OR
    return Math.sqrt(Math.max(0, OR * OR - d * d))
  }
  const dy = O_YN - O_YT
  const u = (y - O_YT) / dy
  const m0 = -Math.tan(O_PHI)
  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1
  const h10 = u ** 3 - 2 * u ** 2 + u
  const h01 = -2 * u ** 3 + 3 * u ** 2
  return h00 * O_WT + h10 * dy * m0 + h01 * O_WN
}

function ornamentHalfWidth(y: number) {
  if (y < 0 || y > 1) return -1
  if (y <= O_YN) return ornamentBodyHalfWidth(y)
  if (y <= CAP_TOP) return CAP_W
  if (y <= CAP_PEAK) return CAP_W - ((y - CAP_TOP) / (CAP_PEAK - CAP_TOP)) * (CAP_W - 0.016)
  return STEM_W
}

function ornamentPaint(x: number, y: number): Paint {
  if (y > O_YN) {
    const flute = Math.cos((x * Math.PI * 2) / 0.019)
    const rim = y < O_YN + 0.013 ? 0.72 : 1
    const w = ornamentHalfWidth(y)
    const u = x / Math.max(1e-4, w)
    return { mat: MAT.gold, shade: (0.7 + 0.3 * flute * flute) * rim * (1 - 0.25 * u * u), nx: u * 0.8, group: -1 }
  }
  const w = Math.max(1e-4, ornamentBodyHalfWidth(y))
  // sphere normal for the bulb, a softened one for the onion top
  let nx: number
  let ny: number
  if (y <= O_YT) {
    nx = x / OR
    ny = (y - OR) / OR
  } else {
    nx = (x / w) * 0.8
    ny = 0.55
  }
  const nz = Math.sqrt(clamp01(1 - nx * nx - ny * ny))
  // light from above, a little left and in front
  const L = [-0.22, 0.72, 0.66]
  const len = Math.hypot(L[0], L[1], L[2])
  const lambert = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / len)
  const shade = 0.22 + 0.86 * lambert
  const dy = y - OR
  const band = Math.abs(dy) <= 0.028
  const line = Math.abs(Math.abs(dy) - 0.068) <= 0.0058
  if (band || line) return { mat: MAT.gold, shade: shade * (band ? 1 : 0.92), nx, group: -1 }
  // a soft highlight, the reflection of the spot on glass
  const hx = x + 0.135
  const hy = y - 0.47
  const ca = Math.cos(0.6)
  const sa = Math.sin(0.6)
  const rx = hx * ca - hy * sa
  const ry = hx * sa + hy * ca
  if ((rx / 0.034) ** 2 + (ry / 0.082) ** 2 <= 1) return { mat: MAT.glassLight, shade: Math.max(shade, 0.85), nx, group: -1 }
  return { mat: MAT.glass, shade, nx, group: -1 }
}

// ---------------------------------------------------------------- Candle

const CW = 0.082
const C_SH = 0.655
const C_TIP = 0.73
const C_WTIP = 0.016
const WICK_HW = 0.0068
const WICK_TOP = 0.8
const F_BASE = 0.765
const F_H = 1 - F_BASE
const F_W = 0.046
const F_NORM = 0.357

function waxHalfWidth(y: number) {
  if (y < 0 || y > C_TIP) return -1
  if (y <= C_SH) return CW
  return CW - (CW - C_WTIP) * smooth((y - C_SH) / (C_TIP - C_SH))
}
function flameHalfWidth(y: number) {
  if (y < F_BASE || y > 1) return -1
  const u = (y - F_BASE) / F_H
  return (F_W * Math.sqrt(u) * Math.pow(1 - u, 1.2)) / F_NORM
}

function candleInside(x: number, y: number) {
  const ax = Math.abs(x)
  if (ax <= waxHalfWidth(y)) return true
  if (y >= C_TIP - 0.012 && y <= WICK_TOP && ax <= WICK_HW) return true
  return ax <= flameHalfWidth(y)
}

const CANDLE_FLAME: Emitter[] = [{ x: 0, y: 0.86, r: 0.03, reach: 0.42, delay: 0.55, ramp: 1.1, glow: [1, 0.58, 0.24] }]

function candlePaint(x: number, y: number): Paint {
  const ax = Math.abs(x)
  const fw = flameHalfWidth(y)
  const inWick = y >= C_TIP - 0.012 && y <= WICK_TOP && ax <= WICK_HW
  if (inWick && !(y > WICK_TOP - 0.012 && fw > 0)) return { mat: MAT.wick, shade: 0.8, nx: 0, group: -1 }
  if (fw > 0 && ax <= fw && y > F_BASE) {
    const u = (y - F_BASE) / F_H
    const r = ax / Math.max(1e-4, fw)
    if (u < 0.15) return { mat: MAT.flameBase, shade: 1, nx: 0, group: 0 }
    if (r < 0.5 && u < 0.62) return { mat: MAT.flameCore, shade: 1, nx: 0, group: 0 }
    return { mat: MAT.flame, shade: 1, nx: 0, group: 0 }
  }
  const w = waxHalfWidth(y)
  const u = x / Math.max(1e-4, w)
  let shade = 0.5 + 0.5 * Math.sqrt(clamp01(1 - u * u))
  if (y > C_SH) shade = Math.min(1.05, shade + 0.12 * ((y - C_SH) / (C_TIP - C_SH)))
  // two drips of wax running down from the shoulder
  const drip = (cx: number, end: number, hw: number) => {
    if (y > C_SH + 0.01 || y < end) return false
    const taper = y < end + hw ? Math.sqrt(clamp01(1 - ((end + hw - y) / hw) ** 2)) : 1
    return Math.abs(x - cx) <= hw * taper
  }
  if (drip(-0.046, 0.5, 0.011) || drip(0.029, 0.575, 0.0095)) return { mat: MAT.waxLight, shade: shade * 1.02, nx: u, group: -1 }
  return { mat: MAT.wax, shade, nx: u, group: -1 }
}

// ---------------------------------------------------------------- Cottage

const H_WALL = 0.3
const H_EAVE = 0.5
const H_WALL_TOP = 0.53
const H_ROOF = 0.415
const ROOF_NORM = Math.hypot(1 / (1 - H_EAVE), 1 / H_ROOF)
const WINDOWS = [
  { x: -0.175, y: 0.31 },
  { x: 0.175, y: 0.31 },
]
const WIN_HW = 0.062
const WIN_HH = 0.072
const GABLE = { x: 0, y: 0.705, r: 0.052 }

const roofHalfWidth = (y: number) => (y < H_EAVE || y > 1 ? -1 : H_ROOF * (1 - (y - H_EAVE) / (1 - H_EAVE)))

function cottageInside(x: number, y: number) {
  const ax = Math.abs(x)
  if (y >= 0 && y <= H_WALL_TOP && ax <= H_WALL) return true
  return ax <= roofHalfWidth(y)
}

const COTTAGE_LIGHTS: Emitter[] = [
  ...WINDOWS.map((w) => ({ x: w.x, y: w.y, r: 0.05, reach: 0.2, delay: 0.4, ramp: 0.5, glow: [1, 0.56, 0.22] as RGB })),
  { x: GABLE.x, y: GABLE.y, r: 0.045, reach: 0.15, delay: 0.5, ramp: 0.5, glow: [1, 0.56, 0.22] },
]

function cottagePaint(x: number, y: number): Paint {
  const ax = Math.abs(x)
  const inRoof = y >= H_EAVE && ax <= roofHalfWidth(y) && (y > H_WALL_TOP || ax > H_WALL)
  if (inRoof || (y > H_WALL_TOP && ax <= roofHalfWidth(y))) {
    // distance in from the sloped edge
    const d = (1 - (y - H_EAVE) / (1 - H_EAVE) - ax / H_ROOF) / ROOF_NORM
    const lump = 0.006 * Math.sin(x * 95) + 0.004 * Math.sin(x * 211 + 1)
    if (d < 0.047 + lump) return { mat: MAT.snow, shade: 0.9 + 0.1 * clamp01(d / 0.03), nx: Math.sign(x) * 0.5, group: -1 }
    if (d < 0.067 + lump * 0.5) return { mat: MAT.timberDark, shade: 0.85, nx: Math.sign(x) * 0.4, group: -1 }
    if (y < H_EAVE + 0.018 && ax > H_WALL) return { mat: MAT.timberDark, shade: 0.8, nx: 0, group: -1 }
    const g = Math.hypot(x - GABLE.x, y - GABLE.y)
    if (g <= GABLE.r) {
      if (g > GABLE.r - 0.011 || Math.abs(x) < 0.0055 || Math.abs(y - GABLE.y) < 0.0055) return { mat: MAT.trim, shade: 0.95, nx: 0, group: -1 }
      return { mat: MAT.pane, shade: 1, nx: 0, group: 2 }
    }
    const plank = 0.84 + 0.16 * smooth(clamp01(Math.abs(((x / 0.034) % 1 + 1) % 1 - 0.5) * 6))
    return { mat: MAT.timber, shade: plank * (1 - 0.18 * (ax / H_ROOF) ** 2), nx: x / H_ROOF, group: -1 }
  }
  // walls
  let shade = 1 - 0.2 * (ax / H_WALL) ** 4
  if (y < H_EAVE) shade *= 1 - 0.38 * Math.exp(-(H_EAVE - y) / 0.03)
  const drift = 0.028 + 0.012 * (0.5 + 0.5 * Math.sin(x * 41 + 0.7)) + 0.006 * Math.sin(x * 113)
  if (y < drift && ax > 0.075) return { mat: MAT.snow, shade: 0.95, nx: 0, group: -1 }
  // door with a brass knob
  if (ax <= 0.058 && y <= 0.27) {
    if (Math.hypot(x - 0.034, y - 0.135) <= 0.0095) return { mat: MAT.gold, shade: 1, nx: 0, group: -1 }
    const inset = ax < 0.04 && y > 0.03 && y < 0.24 && (Math.abs(y - 0.135) > 0.008)
    return { mat: MAT.timberDark, shade: inset ? 0.82 : 1, nx: 0, group: -1 }
  }
  for (let i = 0; i < WINDOWS.length; i++) {
    const w = WINDOWS[i]
    const dx = Math.abs(x - w.x)
    const dy = Math.abs(y - w.y)
    if (dx <= WIN_HW && dy <= WIN_HH) {
      if (dx > WIN_HW - 0.013 || dy > WIN_HH - 0.013 || dx < 0.0058 || dy < 0.0058) return { mat: MAT.trim, shade: 0.95, nx: 0, group: -1 }
      return { mat: MAT.pane, shade: 1, nx: 0, group: i }
    }
  }
  const plank = 0.86 + 0.14 * smooth(clamp01(Math.abs(((y / 0.038) % 1 + 1) % 1 - 0.5) * 7))
  return { mat: MAT.timber, shade: shade * plank, nx: x / H_WALL, group: -1 }
}

// ---------------------------------------------------------------- Catalogue

export const SHAPES: Record<ShapeId, Shape> = {
  tree: {
    id: "tree",
    label: "Tree",
    caption: "Sand pours through a spotlight and settles into a Christmas tree, with gold garlands and warm lights.",
    noun: "tree",
    halfWidth: 0.356,
    heightFrac: 0.7,
    dimTo: 0.5,
    inside: treeInside,
    paint: treePaint,
    emitters: TREE_LIGHTS,
  },
  ornament: {
    id: "ornament",
    label: "Ornament",
    caption: "Sand pours through a spotlight and settles into a glass ornament, deep red with bands of gold.",
    noun: "ornament",
    halfWidth: OR,
    heightFrac: 0.6,
    dimTo: 0.9,
    inside: (x, y) => Math.abs(x) <= ornamentHalfWidth(y),
    paint: ornamentPaint,
    emitters: [],
  },
  candle: {
    id: "candle",
    label: "Candle",
    caption: "Sand pours through a spotlight and settles into a candle, and the flame lights last.",
    noun: "candle",
    halfWidth: CW,
    heightFrac: 0.74,
    dimTo: 0.3,
    inside: candleInside,
    paint: candlePaint,
    emitters: CANDLE_FLAME,
  },
  cottage: {
    id: "cottage",
    label: "Cottage",
    caption: "Sand pours through a spotlight and settles into a cottage, with snow on the roof and lit windows.",
    noun: "cottage",
    halfWidth: H_ROOF,
    heightFrac: 0.6,
    dimTo: 0.45,
    inside: cottageInside,
    paint: cottagePaint,
    emitters: COTTAGE_LIGHTS,
  },
}

export const SHAPE_ORDER: ShapeId[] = ["tree", "ornament", "candle", "cottage"]
