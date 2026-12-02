import { MATERIALS, SHAPES, type ShapeId } from "./shapes"
import { rng } from "./rng"

/**
 * The pour builder. Every grain gets a closed-form path: it falls from the top
 * centre, lands on the pile where the pile is when it arrives, makes one or two
 * small hops down the slope, then slides along its own layer to rest. The GPU
 * evaluates the same formulas each frame, so nothing is simulated step by step
 * and the result is the same on every device.
 *
 * Units are CSS pixels: x from the canvas centre, y up from the ground line.
 */

/** Floats per grain: six vec4 attributes. */
export const STRIDE = 24
/** Floats per emitter (a bulb, the flame, a window). */
export const EMITTER_STRIDE = 12
/** Slope of a resting sand pile, about 32 degrees (the angle of repose). */
export const SLOPE = 0.63
/** Seconds a grain takes to fall the full height. */
const FALL_SECONDS = 1.2
/** Half-width of the opening the stream pours from, world px. */
const MOUTH = 8

const POUR_SECONDS: Record<ShapeId, number> = { tree: 10, ornament: 9, candle: 6.5, cottage: 9 }

export interface Frame {
  /** Canvas width in CSS px. */
  width: number
  /** Distance from the canvas top to the ground line, CSS px. */
  floor: number
  /** Grains to aim for on this device. */
  grains: number
}

export interface PourParams {
  g: number
  y0: number
  vy0: number
  k: number
  /** Lattice spacing, px. */
  s: number
  /** Drawn grain radius, px. */
  radius: number
  /** Shape height, px. */
  H: number
  /** Widest half-width of the shape, px. */
  hw: number
}

export interface Pour {
  shape: ShapeId
  count: number
  data: Float32Array
  emitters: Float32Array
  emitterCount: number
  params: PourParams
  /** First grain leaves the top. */
  start: number
  /** Last grain leaves the top. */
  streamEnd: number
  /** Last grain comes to rest. */
  settled: number
  /** Last light is fully on. */
  lit: number
  /** The beam starts to dim here so the lights lead. */
  dimAt: number
  dimTo: number
  /** Cells the stream cannot reach without leaving the mould. */
  dropped: number
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const smooth = (u: number) => u * u * (3 - 2 * u)

export function layoutFor(shape: ShapeId, frame: Frame) {
  const sh = SHAPES[shape]
  const byHeight = sh.heightFrac * frame.floor
  const byWidth = (0.86 * frame.width) / (2 * sh.halfWidth)
  const H = Math.max(80, Math.min(byHeight, byWidth))
  return { H, hw: sh.halfWidth * H }
}

/** The mould as a bitmap, so path checks are lookups rather than geometry. */
function rasterise(shape: ShapeId, H: number, res: number) {
  const sh = SHAPES[shape]
  const hw = sh.halfWidth * H + 2 * res
  const nx = Math.ceil((2 * hw) / res) + 1
  const ny = Math.ceil(H / res) + 2
  const grid = new Uint8Array(nx * ny)
  let filled = 0
  for (let j = 0; j < ny; j++) {
    const y = j * res
    for (let i = 0; i < nx; i++) {
      if (sh.inside((-hw + i * res) / H, y / H)) {
        grid[j * nx + i] = 1
        filled++
      }
    }
  }
  const at = (x: number, y: number) => {
    const i = Math.round((x + hw) / res)
    const j = Math.round(y / res)
    if (i < 0 || j < 0 || i >= nx || j >= ny) return false
    return grid[j * nx + i] === 1
  }
  /** Half-width of the open run around the centre column at height y. */
  const run = (y: number) => {
    if (!at(0, y)) return 0
    let x = 0
    while (at(x + res, y) && x < hw) x += res
    return x
  }
  return { at, run, area: filled * res * res }
}

export function buildPour(shape: ShapeId, frame: Frame, seed = 1): Pour {
  const sh = SHAPES[shape]
  const r = rng(seed * 7919 + shape.length * 104729)
  const { H, hw } = layoutFor(shape, frame)
  const yTop = frame.floor
  const k = SLOPE

  // Lattice spacing from the area, so every shape gets about the same grain count.
  const coarse = rasterise(shape, H, Math.max(1, H / 300))
  const s = clamp(Math.sqrt(coarse.area / (0.866 * frame.grains)), 1.15, 2.4)
  const mould = rasterise(shape, H, s / 2)
  const rowH = 0.866 * s

  // ---- cells on a hex lattice, painted
  interface Cell {
    x: number
    y: number
    key: number
    mat: number
    shade: number
    nx: number
    group: number
  }
  const cells: Cell[] = []
  let dropped = 0
  const nRows = Math.ceil(H / rowH)
  const nCols = Math.ceil(hw / s) + 1
  for (let j = 0; j < nRows; j++) {
    const yc = (j + 0.5) * rowH
    const off = j & 1 ? 0.5 : 0
    for (let i = -nCols; i <= nCols; i++) {
      const xc = (i + off) * s
      if (!sh.inside(xc / H, yc / H)) continue
      // jitter the target so the lattice never reads as a grid
      let x = xc + r.range(-0.12, 0.12) * s
      let y = yc + r.range(-0.12, 0.12) * s
      if (!sh.inside(x / H, y / H)) {
        x = xc
        y = yc
      }
      // reachable: the slope line from the centre column to the cell stays inside
      const K = y + k * Math.abs(x)
      let ok = mould.at(0, K)
      const step = s / 2
      for (let d = step; ok && d < Math.abs(x) - step; d += step) ok = mould.at(Math.sign(x) * d, K - k * d)
      if (!ok) {
        dropped++
        continue
      }
      const p = sh.paint(x / H, y / H)
      cells.push({ x, y, key: K + r.range(-0.35, 0.35) * s, mat: p.mat, shade: p.shade, nx: p.nx, group: p.group })
    }
  }
  cells.sort((a, b) => a.key - b.key)
  const N = cells.length

  // ---- arrival schedule, in key order, so every grain rests after the grains
  // under it. The flow eases off where a layer is short, so narrow parts (a
  // trunk, a wick) rise at a steady pace instead of shooting up.
  const m = Math.max(8, Math.min(160, Math.floor(N / 60)))
  const wCrit = 0.32 * H
  const interval = new Float64Array(N)
  let sum = 0
  for (let i = 0; i < N; i++) {
    const lo = Math.max(0, i - m)
    const hi = Math.min(N - 1, i + m)
    const dK = Math.max(1e-3, cells[hi].key - cells[lo].key)
    const width = ((hi - lo) * 0.866 * s * s) / dK
    interval[i] = 1 / Math.min(1, width / wCrit)
    sum += interval[i]
  }
  const perUnit = POUR_SECONDS[shape] / sum
  const p1 = r.range(0, 6.28)
  const p2 = r.range(0, 6.28)
  const tRest = new Float64Array(N)
  let t = 0
  for (let i = 0; i < N; i++) {
    tRest[i] = t
    const rampUp = 0.08 + 0.92 * smooth(clamp(t / 1.1, 0, 1))
    const remain = (N - i) / N
    const taper = remain < 0.045 ? 0.28 + 0.72 * (remain / 0.045) : 1
    const wobble = 1 + 0.17 * Math.sin(t * 2.3 + p1) * Math.sin(t * 0.83 + p2)
    t += (interval[i] * perUnit) / (rampUp * taper * wobble)
  }

  // ---- physics, timed from each grain's own release, then placed on the schedule
  const y0 = yTop + 12
  const g = (2 * y0) / (FALL_SECONDS * FALL_SECONDS)
  const vy0 = -40
  const vSlide = 0.42 * yTop

  const data = new Float32Array(N * STRIDE)
  let firstRelease = Infinity

  for (let i = 0; i < N; i++) {
    const c = cells[i]
    const o = i * STRIDE
    const xT = c.x
    const yT = c.y
    const KT = yT + k * Math.abs(xT)

    // where the grain meets the pile: its own layer, a little under the newest grains
    const Ks = KT - s * r.range(0.3, 1.6)
    const spray = r.next() < 0.07
    let vx0 = spray ? clamp(r.gauss() * 15, -32, 32) : clamp(r.gauss() * 6.5, -15, 15)
    let xE = clamp(r.gauss() * 3, -MOUTH, MOUTH)
    let tf = (vy0 + Math.sqrt(vy0 * vy0 + 2 * g * (y0 - Math.max(0, Ks)))) / g
    let xI = xE + vx0 * tf
    let yI = Math.max(0, Ks - k * Math.abs(xI))
    // aim through narrow parts: the stream lands inside the open run at that height
    const run = Math.max(0, mould.run(yI) - 0.6 * s)
    if (Math.abs(xI) > run) {
      xI = Math.sign(xI) * run
      yI = Math.max(0, Ks - k * Math.abs(xI))
    }
    tf = (vy0 + Math.sqrt(vy0 * vy0 + 2 * g * (y0 - yI))) / g
    xE = xI - vx0 * tf
    if (Math.abs(xE) > MOUTH) {
      xE = Math.sign(xE) * MOUTH
      vx0 = (xI - xE) / tf
    }
    const tI = tf
    const vImpact = Math.abs(vy0 - g * tf)

    // bounce: livelier on the bare ground and a young pile, damped by sand
    const ground = 1 - smooth(clamp(yI / (12 * s), 0, 1))
    const e = ground * r.range(0.2, 0.34) + (1 - ground) * r.range(0.07, 0.24)
    const cap = (0.028 + 0.03 * ground) * yTop
    let h1 = clamp((e * e * vImpact * vImpact) / (2 * g), 0.4 * s, cap)

    // hop 1: toward the target, landing on the target's layer
    const D1 = xT - xI
    const f1 = r.range(0.25, 0.6)
    let xB1 = xI + Math.sign(D1) * Math.min(Math.abs(D1) * f1, 3 * h1 + 4 * s)
    if (xB1 * xT < 0) xB1 = 0
    const yB1 = Math.max(0, KT - k * Math.abs(xB1))
    h1 = Math.max(h1, yB1 - yI + 0.5 * s)
    const vy1 = Math.sqrt(2 * g * h1)
    const th1 = (vy1 + Math.sqrt(Math.max(0, vy1 * vy1 - 2 * g * (yB1 - yI)))) / g
    const vx1 = (xB1 - xI) / th1
    const t1 = tI + th1

    // hop 2: smaller, and only some grains take it
    let vx2 = vx1
    let vy2 = 0
    let t2 = t1
    let xB2 = xB1
    if (ground > 0.3 || r.next() < 0.42) {
      const h2 = Math.max(0.3 * s, h1 * r.range(0.1, 0.3))
      const D2 = xT - xB1
      xB2 = xB1 + Math.sign(D2) * Math.min(Math.abs(D2) * r.range(0.2, 0.5), 3 * h2 + 3 * s)
      const yB2 = Math.max(0, KT - k * Math.abs(xB2))
      const hh = Math.max(h2, yB2 - yB1 + 0.3 * s)
      vy2 = Math.sqrt(2 * g * hh)
      const th2 = (vy2 + Math.sqrt(Math.max(0, vy2 * vy2 - 2 * g * (yB2 - yB1)))) / g
      vx2 = (xB2 - xB1) / th2
      t2 = t1 + th2
    }

    // slide along the layer to rest, slowing to a stop without overshooting
    const dx = xT - xB2
    const vf = vSlide * r.range(0.75, 1.3)
    const Ds = Math.max(0.06, Math.abs(dx) / vf + 0.05)
    let m0 = vx2 * Ds
    if (m0 * dx <= 0) m0 = 0
    else m0 = Math.sign(dx) * Math.min(Math.abs(m0), 2.2 * Math.abs(dx))
    const tA = t2 + Ds
    // released early enough to come to rest on schedule
    const tE = tRest[i] - tA
    if (tE < firstRelease) firstRelease = tE

    const mat = MATERIALS[c.mat]
    const glowing = mat.glow !== undefined
    const v = r.next() * mat.vary
    const lum = 0.92 + 0.16 * r.next()
    const base = glowing ? mat.glow! : mat.albedo
    const alt = glowing ? mat.glow! : mat.alt
    data[o + 0] = tE
    data[o + 1] = xE
    data[o + 2] = vx0
    data[o + 3] = tE + tI
    data[o + 4] = xI
    data[o + 5] = yI
    data[o + 6] = vx1
    data[o + 7] = vy1
    data[o + 8] = tE + t1
    data[o + 9] = vx2
    data[o + 10] = vy2
    data[o + 11] = tE + t2
    data[o + 12] = xT
    data[o + 13] = yT
    data[o + 14] = tRest[i]
    data[o + 15] = m0
    data[o + 16] = (base[0] + (alt[0] - base[0]) * v) * lum
    data[o + 17] = (base[1] + (alt[1] - base[1]) * v) * lum
    data[o + 18] = (base[2] + (alt[2] - base[2]) * v) * lum
    data[o + 19] = mat.kind
    data[o + 20] = c.nx
    data[o + 21] = c.shade
    data[o + 22] = r.next()
    data[o + 23] = -1
  }

  // ---- start the clock at the first release
  let settled = 0
  let streamEnd = 0
  for (let i = 0; i < N; i++) {
    const o = i * STRIDE
    for (const f of [0, 3, 8, 11, 14]) data[o + f] -= firstRelease
    streamEnd = Math.max(streamEnd, data[o])
    settled = Math.max(settled, data[o + 14])
  }

  // ---- lights: each comes on a moment after its last grain rests
  const groupDone = new Float64Array(sh.emitters.length)
  for (let i = 0; i < N; i++) {
    const gi = cells[i].group
    const tA = data[i * STRIDE + 14]
    if (gi >= 0 && tA > groupDone[gi]) groupDone[gi] = tA
  }
  const emitters = new Float32Array(sh.emitters.length * EMITTER_STRIDE)
  let lit = 0
  sh.emitters.forEach((em, gi) => {
    const tOn = (groupDone[gi] || settled) + em.delay
    lit = Math.max(lit, tOn + em.ramp)
    const o = gi * EMITTER_STRIDE
    emitters[o + 0] = em.x * H
    emitters[o + 1] = em.y * H
    emitters[o + 2] = em.r * H
    emitters[o + 3] = em.reach * H
    emitters[o + 4] = tOn
    emitters[o + 5] = em.ramp
    emitters[o + 8] = em.glow[0]
    emitters[o + 9] = em.glow[1]
    emitters[o + 10] = em.glow[2]
  })
  for (let i = 0; i < N; i++) {
    const gi = cells[i].group
    if (gi >= 0) data[i * STRIDE + 23] = emitters[gi * EMITTER_STRIDE + 4]
  }

  const dimAt = Math.max(settled, lit) + 0.35
  return {
    shape,
    count: N,
    data,
    emitters,
    emitterCount: sh.emitters.length,
    params: { g, y0, vy0, k, s, radius: 0.62 * s, H, hw },
    start: 0,
    streamEnd,
    settled,
    lit,
    dimAt,
    dimTo: sh.dimTo,
    dropped,
  }
}

export interface Sample {
  x: number
  y: number
  /** -1 not yet poured, 0 falling, 1 first hop, 2 second hop, 3 sliding, 4 at rest. */
  phase: number
}

/** CPU twin of the vertex shader's path, for tests and checks. Keep them in step. */
export function sampleAt(p: Pour, i: number, t: number): Sample {
  const d = p.data
  const o = i * STRIDE
  const { g, y0, vy0, k, s } = p.params
  const tE = d[o]
  if (t < tE) return { x: d[o + 1], y: y0, phase: -1 }
  const tI = d[o + 3]
  if (t < tI) {
    const u = t - tE
    return { x: d[o + 1] + d[o + 2] * u, y: y0 + vy0 * u - 0.5 * g * u * u, phase: 0 }
  }
  const xI = d[o + 4]
  const yI = d[o + 5]
  const t1 = d[o + 8]
  if (t < t1) {
    const u = t - tI
    return { x: xI + d[o + 6] * u, y: yI + d[o + 7] * u - 0.5 * g * u * u, phase: 1 }
  }
  const h1 = t1 - tI
  const x1 = xI + d[o + 6] * h1
  const y1 = yI + d[o + 7] * h1 - 0.5 * g * h1 * h1
  const t2 = d[o + 11]
  if (t < t2) {
    const u = t - t1
    return { x: x1 + d[o + 9] * u, y: y1 + d[o + 10] * u - 0.5 * g * u * u, phase: 2 }
  }
  const h2 = t2 - t1
  const x2 = x1 + d[o + 9] * h2
  const xT = d[o + 12]
  const yT = d[o + 13]
  const tA = d[o + 14]
  if (t < tA) {
    const u = (t - t2) / (tA - t2)
    const u2 = u * u
    const u3 = u2 * u
    const dx = xT - x2
    const x = x2 + (u3 - 2 * u2 + u) * d[o + 15] + (-2 * u3 + 3 * u2) * dx
    const KT = yT + k * Math.abs(xT)
    const bumps = Math.min(6, Math.floor(Math.abs(dx) / (10 * s)))
    const bump = 0.8 * s * Math.pow(1 - u, 1.5) * Math.abs(Math.sin(Math.PI * bumps * u))
    return { x, y: Math.max(0, KT - k * Math.abs(x)) + bump, phase: 3 }
  }
  return { x: xT, y: yT, phase: 4 }
}
