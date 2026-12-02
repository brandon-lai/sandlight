import { buildPour, layoutFor, type Frame, type Pour } from "./build"
import { Renderer, TUNE, type GpuPour, type SetState } from "./renderer"
import type { ShapeId } from "./shapes"

export type Phase = "pouring" | "settled"

export interface EngineOptions {
  reduced: boolean
  onPhase?(phase: Phase, shape: ShapeId): void
  onFirstFrame?(): void
  onFail?(reason: string): void
}

interface LiveSet {
  gpu: GpuPour
  shape: ShapeId
  /** Engine clock at the set's time zero. */
  start: number
  /** Engine clock when its floor opens, or Infinity. */
  drainAt: number
  alpha: number
  alphaTarget: number
}

interface Pending {
  id: number
  shape: ShapeId
  /** "pour" plays from the top; "still" fades in already at rest. */
  mode: "pour" | "still"
  notBefore: number
  gpu: GpuPour | null
}

/** Seconds after the floor opens until the last grain has fallen out of frame. */
const DRAIN_CLEAR = 2.6
/** Seconds the beam takes to dim once the lights lead. */
const BEAM_EASE = 2.2
/** A still set starts this far past its finale, so everything is at rest and lit. */
const AT_REST = 3
/** Cross-fade for reduced motion and silent rebuilds. */
const FADE = 0.45
const MAX_DPR = 2

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const smooth = (u: number) => u * u * (3 - 2 * u)
const approach = (v: number, to: number, dt: number, tau: number) => v + (to - v) * (1 - Math.exp(-dt / tau))

/** Enough grains to read as sand, scaled to what the device can carry. */
export function grainBudget(width: number): number {
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches
  let n = coarse || width < 700 ? 36000 : 80000
  const cores = navigator.hardwareConcurrency || 8
  if (cores <= 4) n = Math.min(n, 28000)
  return n
}

export class Engine {
  private r: Renderer
  private canvas: HTMLCanvasElement
  private opts: EngineOptions
  private worker: Worker | null = null
  private sets: LiveSet[] = []
  private pending: Pending | null = null
  private requestId = 0
  private seed = 0
  private now = 0
  private lastTs = 0
  private raf = 0
  private paused = false
  /** Dev only: the clock is driven by step() instead of the frame loop. */
  private manual = false
  private hidden = false
  private offscreen = false
  private dead = false
  private drewFirst = false
  private layout = { width: 0, height: 0, floor: 0 }
  private deviceDpr = 1
  private dprCap = MAX_DPR
  private beam = 0
  private cone: [number, number] = [0.25, 0.5]
  private drift = 0
  private driftSpeed = 0
  private phase: Phase | null = null
  private phaseShape: ShapeId | null = null
  private frameTimes: number[] = []
  private recent: number[] = []
  private io: IntersectionObserver | null = null
  private rebuildTimer = 0

  constructor(canvas: HTMLCanvasElement, opts: EngineOptions) {
    this.canvas = canvas
    this.opts = opts
    this.r = new Renderer(canvas)
    canvas.addEventListener("webglcontextlost", this.onLost)
    document.addEventListener("visibilitychange", this.onVisibility)
    this.hidden = document.hidden
    if (typeof IntersectionObserver === "function") {
      this.io = new IntersectionObserver((entries) => {
        this.offscreen = !entries[entries.length - 1].isIntersecting
        if (!this.offscreen) this.wake()
      })
      this.io.observe(canvas)
    }
    try {
      this.worker = new Worker(new URL("./pour.worker.ts", import.meta.url), { type: "module" })
      this.worker.onmessage = (e: MessageEvent<{ id: number; pour: Pour }>) => this.receive(e.data.id, e.data.pour)
      this.worker.onerror = () => {
        this.worker?.terminate()
        this.worker = null
        if (this.pending && !this.pending.gpu) this.request(this.pending.shape, this.pending.mode)
      }
    } catch {
      this.worker = null
    }
  }

  // ---------------------------------------------------------------- public

  setLayout(width: number, height: number, floor: number, dpr: number) {
    const changed = width !== this.layout.width || height !== this.layout.height || floor !== this.layout.floor
    this.layout = { width, height, floor }
    this.deviceDpr = dpr
    this.applySize()
    if (changed) {
      window.clearTimeout(this.rebuildTimer)
      this.rebuildTimer = window.setTimeout(() => this.considerRebuild(), 350)
    }
    this.wake()
  }

  /** Pour a shape from the top. The shape on stage, if any, drains through the floor first. */
  pour(shape: ShapeId) {
    if (this.dead) return
    this.paused = false
    if (!this.opts.reduced) {
      for (const s of this.sets) if (s.drainAt === Infinity) s.drainAt = this.now
    }
    this.request(shape, this.opts.reduced ? "still" : "pour")
  }

  setPaused(paused: boolean) {
    if (this.paused === paused) return
    this.paused = paused
    this.lastTs = 0
    this.wake()
  }

  setReduced(reduced: boolean) {
    if (this.opts.reduced === reduced) return
    this.opts.reduced = reduced
    if (!reduced) return
    // bring whatever is on stage to rest at once
    this.sets = this.sets.filter((s) => {
      if (s.drainAt !== Infinity) this.r.release(s.gpu)
      return s.drainAt === Infinity
    })
    const top = this.top()
    if (top) top.start = Math.min(top.start, this.now - (top.gpu.pour.dimAt + AT_REST))
    if (this.pending) this.pending.mode = "still"
    this.paused = false
    this.wake()
  }

  /** Numbers for the verification probes. */
  stats() {
    const top = this.top()
    const canvas = this.canvas
    const sorted = [...this.recent].sort((a, b) => a - b)
    return {
      grains: top ? top.gpu.pour.count : 0,
      shape: top ? top.shape : null,
      time: top ? this.now - top.start : 0,
      settledAt: top ? top.gpu.pour.dimAt : 0,
      buffer: [canvas.width, canvas.height],
      dpr: this.dpr(),
      frameMs: sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0,
      frameP95: sorted.length ? sorted[Math.floor(sorted.length * 0.95)] : 0,
      frames: sorted.length,
      paused: this.paused,
      running: this.raf !== 0,
      sets: this.sets.length,
    }
  }

  /** Dev only: hold the newest pour at set time t and draw it. */
  seek(t: number) {
    const top = this.top()
    if (!top) return false
    this.paused = true
    top.start = this.now - t
    this.syncBeam(1)
    this.render()
    return true
  }

  /** Dev only: take the clock off the frame loop and advance it by dt seconds, for frame-exact recordings. */
  step(dt: number) {
    this.manual = true
    this.now += dt
    this.update(dt)
    return this.render()
  }

  /** Dev only: draw n frames back to back, waiting for the GPU after each (as shader-bench does), and time them. */
  bench(n = 60) {
    const gl = this.r.gl
    const px = new Uint8Array(4)
    const times: number[] = []
    for (let i = 0; i < n; i++) {
      const t0 = performance.now()
      this.render()
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      times.push(performance.now() - t0)
    }
    times.sort((a, b) => a - b)
    return { median: times[n >> 1], p95: times[Math.floor(n * 0.95)], buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight] }
  }

  dispose() {
    this.dead = true
    cancelAnimationFrame(this.raf)
    window.clearTimeout(this.rebuildTimer)
    this.raf = 0
    this.worker?.terminate()
    this.io?.disconnect()
    this.canvas.removeEventListener("webglcontextlost", this.onLost)
    document.removeEventListener("visibilitychange", this.onVisibility)
    if (!this.r.gl.isContextLost()) {
      this.sets.forEach((s) => this.r.release(s.gpu))
      if (this.pending?.gpu) this.r.release(this.pending.gpu)
      this.r.dispose()
    }
    this.sets = []
  }

  // ---------------------------------------------------------------- builds

  private frame(): Frame {
    return { width: this.layout.width, floor: this.layout.floor, grains: grainBudget(this.layout.width) }
  }

  private request(shape: ShapeId, mode: Pending["mode"]) {
    if (this.pending?.gpu) this.r.release(this.pending.gpu)
    const id = ++this.requestId
    const seed = ++this.seed
    const frame = this.frame()
    // the old shape gets a moment to start draining before the new stream arrives
    const notBefore = mode === "pour" && this.sets.length ? this.now + 0.35 : this.now
    this.pending = { id, shape, mode, notBefore, gpu: null }
    if (this.worker) this.worker.postMessage({ id, shape, frame, seed })
    else window.setTimeout(() => this.receive(id, buildPour(shape, frame, seed)), 0)
    this.wake()
  }

  private receive(id: number, pour: Pour) {
    if (this.dead || !this.pending || this.pending.id !== id) return
    try {
      this.pending.gpu = this.r.upload(pour)
    } catch (e) {
      this.fail(String(e))
      return
    }
    this.wake()
  }

  /** After a big resize, rebuild the resting shape for the new size and cross-fade to it. */
  private considerRebuild() {
    const top = this.top()
    if (this.dead || this.pending || !top || !this.isAtRest(top)) return
    const scale = this.scaleFor(top)
    if (scale > 0.85 && scale < 1.18) return
    this.request(top.shape, "still")
  }

  // ---------------------------------------------------------------- state

  private top(): LiveSet | null {
    for (let i = this.sets.length - 1; i >= 0; i--) {
      const s = this.sets[i]
      if (s.drainAt === Infinity && s.alphaTarget > 0) return s
    }
    return null
  }

  private isAtRest(s: LiveSet) {
    return s.drainAt === Infinity && this.now - s.start > s.gpu.pour.dimAt + BEAM_EASE
  }

  private scaleFor(s: LiveSet) {
    return layoutFor(s.shape, this.frame()).H / s.gpu.pour.params.H
  }

  private dpr() {
    return Math.min(this.deviceDpr, this.dprCap)
  }

  private applySize() {
    const { width, height } = this.layout
    if (width > 0 && height > 0) this.r.resize(width, height, this.dpr())
  }

  private beamTarget() {
    const top = this.top()
    if (!top) return this.pending ? 1 : this.beam
    const p = top.gpu.pour
    const u = clamp((this.now - top.start - p.dimAt) / BEAM_EASE, 0, 1)
    return 1 - (1 - p.dimTo) * smooth(u)
  }

  private coneTarget(): [number, number] {
    const top = this.top()
    const { floor } = this.layout
    const src = floor * 1.3
    const hw = top ? top.gpu.pour.params.hw * this.scaleFor(top) : 0.3 * floor
    return [Math.max(0.6 * hw, 0.1 * floor) / src, Math.max(1.35 * hw, 0.26 * floor) / src]
  }

  private syncBeam(k: number) {
    const target = this.beamTarget()
    const cone = this.coneTarget()
    this.beam += (target - this.beam) * k
    this.cone = [this.cone[0] + (cone[0] - this.cone[0]) * k, this.cone[1] + (cone[1] - this.cone[1]) * k]
  }

  private moving() {
    if (this.pending) return true
    for (const s of this.sets) {
      if (s.alpha !== s.alphaTarget || !this.isAtRest(s)) return true
    }
    if (Math.abs(this.beam - this.beamTarget()) > 0.002) return true
    return this.driftSpeed > 0.002
  }

  private update(dt: number) {
    // start the next pour once it is built and the old one has had its head start
    const p = this.pending
    if (p?.gpu && this.now >= p.notBefore) {
      this.pending = null
      if (p.mode === "still") {
        for (const s of this.sets) if (s.drainAt === Infinity) s.alphaTarget = 0
        this.sets.push({ gpu: p.gpu, shape: p.shape, start: this.now - (p.gpu.pour.dimAt + AT_REST), drainAt: Infinity, alpha: 0, alphaTarget: 1 })
      } else {
        this.sets.push({ gpu: p.gpu, shape: p.shape, start: this.now, drainAt: Infinity, alpha: 1, alphaTarget: 1 })
      }
    }

    for (const s of this.sets) {
      if (s.alpha < s.alphaTarget) s.alpha = Math.min(s.alphaTarget, s.alpha + dt / FADE)
      else if (s.alpha > s.alphaTarget) s.alpha = Math.max(s.alphaTarget, s.alpha - dt / FADE)
    }
    this.sets = this.sets.filter((s) => {
      const gone = (s.alphaTarget === 0 && s.alpha === 0) || this.now > s.drainAt + DRAIN_CLEAR
      if (gone) this.r.release(s.gpu)
      return !gone
    })

    this.syncBeam(1 - Math.exp(-dt / 0.35))
    const flowing = this.sets.some((s) => !this.isAtRest(s)) || !!this.pending
    this.driftSpeed = approach(this.driftSpeed, flowing && !this.opts.reduced ? 1 : 0, dt, 1.2)
    if (this.driftSpeed < 0.002 && !flowing) this.driftSpeed = 0
    this.drift += dt * this.driftSpeed

    const top = this.top()
    const shape = top ? top.shape : this.pending ? this.pending.shape : null
    if (shape) {
      const phase: Phase = top && !this.pending && this.now - top.start >= top.gpu.pour.dimAt ? "settled" : "pouring"
      if (phase !== this.phase || shape !== this.phaseShape) {
        this.phase = phase
        this.phaseShape = shape
        this.opts.onPhase?.(phase, shape)
      }
    }
  }

  // ---------------------------------------------------------------- loop

  private render() {
    const { width, height, floor } = this.layout
    if (!width || !height) return false
    const states: SetState[] = this.sets.map((s) => ({
      gpu: s.gpu,
      time: this.now - s.start,
      drain: s.drainAt === Infinity ? 1e6 : s.drainAt - s.start,
      scale: this.scaleFor(s),
      alpha: s.alpha,
    }))
    const drew = this.r.draw(states, {
      width,
      height,
      floor,
      dpr: this.r.gl.drawingBufferWidth / width,
      spot: [floor * 1.3, this.cone[0], this.cone[1], this.beam * TUNE.spotPower],
      drift: this.drift,
      haze: TUNE.haze,
    })
    if (drew && !this.drewFirst) {
      this.drewFirst = true
      this.opts.onFirstFrame?.()
    }
    return drew
  }

  private tick = (ts: number) => {
    this.raf = 0
    if (this.dead || this.hidden || this.offscreen) {
      this.lastTs = 0
      return
    }
    const elapsed = this.lastTs ? ts - this.lastTs : 0
    const dt = elapsed ? Math.min(0.05, elapsed / 1000) : 1 / 60
    this.lastTs = ts
    if (!this.paused && !this.manual) {
      this.now += dt
      this.update(dt)
    }
    let drew = false
    try {
      drew = this.render()
    } catch (e) {
      this.fail(String(e))
      return
    }
    const ready = this.r.isReadyCached()
    const more = !ready || (!this.paused && this.moving())
    if (drew && elapsed && more) this.govern(elapsed)
    if (more) this.raf = requestAnimationFrame(this.tick)
    else this.lastTs = 0
  }

  private wake() {
    if (this.raf || this.dead || this.hidden || this.offscreen) return
    this.raf = requestAnimationFrame(this.tick)
  }

  /** Lower the render scale when frames run long; never raise it again this visit. */
  private govern(ms: number) {
    this.recent.push(ms)
    if (this.recent.length > 240) this.recent.shift()
    this.frameTimes.push(ms)
    if (this.frameTimes.length < 45) return
    const sorted = this.frameTimes.sort((a, b) => a - b)
    const median = sorted[22]
    this.frameTimes = []
    if (median > 21 && this.dpr() > 1) {
      this.dprCap = Math.max(1, Math.round((this.dpr() - 0.25) * 4) / 4)
      this.applySize()
    }
  }

  private fail(reason: string) {
    if (this.dead) return
    this.dead = true
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.opts.onFail?.(reason)
  }

  private onLost = (e: Event) => {
    e.preventDefault()
    this.fail("context lost")
  }

  private onVisibility = () => {
    this.hidden = document.hidden
    this.lastTs = 0
    if (!this.hidden) this.wake()
  }
}
